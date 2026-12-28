"""The specialist agents. Each handler receives a JobContext with structured input and returns structured output."""
from __future__ import annotations

import json
import re
import time
from urllib.parse import quote_plus

from .. import activity, db, settings_store
from ..jobs import register
from ..services import http, llm, research, video
from .base import ask_json

# ------------------------------------------------------------------ Research Agent
def research_run(ctx):
    inp = ctx.input
    s = settings_store.get("research")
    reuse_today = inp.get("reuse_today", False)
    if reuse_today:
        today = db.now()[:10]
        run = db.one("SELECT * FROM research_runs WHERE status='completed' AND substr(started_at,1,10)=? "
                     "ORDER BY id DESC LIMIT 1", (today,))
        if run:
            picks = db.query("SELECT * FROM research_items WHERE run_id=? AND top_pick=1 ORDER BY total_score DESC", (run["id"],))
            if picks:
                return {"run_id": run["id"], "reused": True, "top": picks, "errors": []}
    only = inp.get("module")
    modules = [m for m, on in s["modules"].items() if on and (not only or m == only)]
    run_id = db.insert("research_runs", {"job_id": ctx.job["id"], "status": "running", "settings": s,
                                         "started_at": db.now()})
    deadline = time.time() + 60 * float(s.get("duration_minutes") or 30)
    errors: list[str] = []
    items: list[dict] = []
    for m in modules:
        ctx.check()
        kind = research.MODULES[m]["kind"]
        if kind == "rss":
            items += research.fetch_rss(m, s, deadline, errors)
        elif kind == "api":
            items += research.fetch_youtube(s, errors)
    manual = research.manual_items(modules)
    items += manual
    past = research.past_titles()
    seen = set()
    scored = []
    for it in items:
        key = (it.get("url") or it["title"]).lower()
        if key in seen:
            continue
        seen.add(key)
        sc = research.score(it, s, past)
        scored.append({**it, "scores": sc["scores"], "total_score": sc["total"]})
    scored.sort(key=lambda x: -x["total_score"])
    n = int(s.get("topics_to_return") or 5)
    top = scored[:n]
    provider = "heuristic"
    if top:
        try:
            shortlist = [{"i": i, "title": x["title"], "summary": x.get("summary", "")[:300], "url": x.get("url"),
                          "scores": x["scores"]} for i, x in enumerate(scored[:15])]
            ranked, provider = ask_json("research",
                f"Rank these candidate topics for a 30–60 s Urdu short about AI/technology. Pick the best {n}. "
                f"Return a JSON array of objects {{\"i\": index, \"explanation\": \"why (1–2 sentences, English)\"}}.\n"
                + json.dumps(shortlist, ensure_ascii=False), ctx)
            chosen = []
            for r in ranked if isinstance(ranked, list) else []:
                if isinstance(r, dict) and isinstance(r.get("i"), int) and 0 <= r["i"] < len(shortlist):
                    item = scored[r["i"]]
                    item["explanation"] = r.get("explanation")
                    if item not in chosen:
                        chosen.append(item)
            if chosen:
                top = chosen[:n]
            else:
                provider = "heuristic"
        except llm.LLMUnavailable as e:
            errors.append(f"Claude ranking skipped: {e}")
    for it in top:
        it.setdefault("explanation", None)
        if not it["explanation"]:
            it["explanation"] = research.explain(it)
    for it in scored:
        is_top = it in top
        if it.get("manual") and it.get("id"):
            db.update("research_items", "id=?", (it["id"],), {"run_id": run_id, "scores": it["scores"],
                      "total_score": it["total_score"], "top_pick": int(is_top), "explanation": it.get("explanation")})
        else:
            it["id"] = db.insert("research_items", {
                "run_id": run_id, "module": it["module"], "title": it["title"], "url": it.get("url"),
                "source": it.get("source"), "published_at": it.get("published_at"), "summary": it.get("summary"),
                "scores": it["scores"], "total_score": it["total_score"], "explanation": it.get("explanation"),
                "top_pick": int(is_top), "created_at": db.now()})
    summary = (f"{len(scored)} items from {len(modules)} module(s); top {len(top)} selected "
               f"({'ranked by Claude' if provider != 'heuristic' else 'heuristic ranking'}).")
    db.update("research_runs", "id=?", (run_id,), {"status": "completed", "finished_at": db.now(), "summary": summary,
                                                   "errors": errors})
    activity.log("research_completed", summary, agent_key="research", details={"run_id": run_id, "errors": errors})
    top_rows = [db.one("SELECT * FROM research_items WHERE id=?", (t["id"],)) for t in top]
    return {"run_id": run_id, "top": top_rows, "errors": errors, "ranking": provider, "total_found": len(scored)}


# ------------------------------------------------------------------ Fact Checker
def _source_text(url: str | None) -> str:
    if not url:
        return ""
    try:
        raw = http.get(url, timeout=20).decode("utf-8", "ignore")
        raw = re.sub(r"(?is)<(script|style).*?</\1>", " ", raw)
        return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", raw))[:7000]
    except Exception as e:  # noqa: BLE001
        return f"(Could not fetch source: {e})"


def fact_check(ctx):
    t = ctx.input["topic"]
    evidence = _source_text(t.get("url"))
    data, provider = ask_json("fact_checker",
        "Fact-check this topic before we write a video about it.\n"
        f"Topic: {t.get('title')}\nSummary: {t.get('summary')}\nSource URL: {t.get('url')}\n"
        f"Source text (may be truncated):\n{evidence}\n\n"
        "Return JSON: {\"verdict\": \"approved\" | \"rejected\", \"summary\": str, "
        "\"claims\": [{\"claim\": str, \"status\": \"verified\"|\"unverified\"|\"false\", \"source\": str}], "
        "\"safe_angle\": str}", ctx)
    if data.get("verdict") not in ("approved", "rejected"):
        raise RuntimeError("Fact checker returned no verdict")
    data["provider"] = provider
    return data


# ------------------------------------------------------------------ Script Writer
def write_script(ctx):
    t, fc = ctx.input["topic"], ctx.input.get("fact_check", {})
    v = settings_store.get("video")
    fb = ctx.input.get("feedback")
    verified = [c for c in fc.get("claims", []) if c.get("status") == "verified"]
    data, provider = ask_json("script_writer",
        f"Write the script for a {v['min_seconds']}–{v['max_seconds']} second vertical video in Urdu.\n"
        f"Topic: {t.get('title')}\nSource: {t.get('url')}\nVerified facts: {json.dumps(verified, ensure_ascii=False)}\n"
        f"Fact checker notes: {fc.get('summary')} {fc.get('safe_angle', '')}\n"
        + (f"Previous script: {json.dumps(ctx.input.get('previous_script'), ensure_ascii=False)}\n"
           f"User feedback to apply: {fb}\n" if fb else "")
        + "Return JSON: {\"title\": str, \"hook\": str (Urdu), \"scenes\": [{\"narration\": str (Urdu), "
          "\"on_screen_text\": str}], \"cta\": str (Urdu), \"estimated_seconds\": int}", ctx)
    if not data.get("scenes"):
        raise RuntimeError("Script has no scenes")
    full = " ".join([data.get("hook", "")] + [s.get("narration", "") for s in data["scenes"]] + [data.get("cta", "")])
    data["full_text"] = full.strip()
    data["word_count"] = len(full.split())
    data["provider"] = provider
    return data


# ------------------------------------------------------------------ Visual Director
def _search_links(terms: list[str]) -> dict:
    q = quote_plus(" ".join(terms[:3]))
    return {"pexels": f"https://www.pexels.com/search/videos/{q}/",
            "pixabay": f"https://pixabay.com/videos/search/{q}/",
            "nasa": f"https://images.nasa.gov/search?q={q}&media=video"}


def visual_plan(ctx):
    script = ctx.input["script"]
    fb = ctx.input.get("feedback")
    target = int(script.get("estimated_seconds") or 45)
    try:
        data, provider = ask_json("visual_director",
            "Create the visual plan (shot list) for this approved Urdu script. Real, relevant footage only — "
            "no generic AI imagery, no slideshow feel. Prefer free-licence libraries (Pexels, Pixabay, NASA) or official "
            f"press footage. Total length about {target} s.\nScript: {json.dumps(script, ensure_ascii=False)}\n"
            + (f"User feedback: {fb}\n" if fb else "")
            + "Return JSON: {\"style\": str, \"music\": str (mood + licence-safe source), \"scenes\": [{\"scene\": int, "
              "\"duration\": number, \"shot\": str, \"search_terms\": [str], \"source\": str, \"motion\": str, "
              "\"typography\": str}]}", ctx)
    except llm.LLMUnavailable:
        provider = "template (Claude unavailable)"
        per = round(target / max(1, len(script["scenes"])), 1)
        data = {"style": "Real footage, clean bold Urdu captions, subtle zoom", "music": "Calm electronic, royalty-free",
                "scenes": [{"scene": i + 1, "duration": per, "shot": s.get("on_screen_text") or s["narration"][:60],
                            "search_terms": [w for w in (s.get("on_screen_text") or "technology").split()][:3] or ["technology"],
                            "source": "Pexels / Pixabay", "motion": "slow push-in", "typography": "caption bottom third"}
                           for i, s in enumerate(script["scenes"])]}
    for i, sc in enumerate(data.get("scenes", [])):
        sc["scene"] = i + 1
        sc["file"] = f"scene{i + 1:02d}"
        sc["search_links"] = _search_links(sc.get("search_terms") or ["technology"])
    data["provider"] = provider
    data["instructions"] = ("Download the footage you choose (check its licence), then upload each clip as "
                            "sceneNN.mp4/.mov/.jpg/.png on the production page. Optional: music.mp3 (+ licence note), "
                            "sfx_transition.mp3.")
    return data


def collect_assets(ctx):
    pid = ctx.job["production_id"]
    plan = ctx.input["visual_plan"]
    folder = video.assets_dir(pid)
    found, missing = [], []
    for sc in plan["scenes"]:
        f = video.find_asset(folder, sc["file"])
        (found if f else missing).append({"scene": sc["scene"], "file": sc["file"], "path": str(f) if f else None})
    if missing:
        names = ", ".join(m["file"] for m in missing)
        raise RuntimeError(f"Missing footage for {len(missing)} scene(s): {names}. Upload them on the production page, then Retry.")
    music = video.find_asset(folder, "music")
    return {"assets": found, "music": str(music) if music else None,
            "music_licence": (folder / "music_licence.txt").read_text("utf-8") if (folder / "music_licence.txt").exists() else None}


# ------------------------------------------------------------------ Video Editor
def voice_generation(ctx):
    pid = ctx.job["production_id"]
    folder = video.assets_dir(pid)
    vo = video.find_asset(folder, "voiceover")
    script = ctx.input["script"]
    voice = settings_store.get("integrations")["voice"]
    if not vo and voice.get("provider") == "command" and voice.get("command"):
        txt = folder / "voiceover_text.txt"
        txt.write_text(script["full_text"], "utf-8")
        out = folder / "voiceover.wav"
        video.run_voice_command(voice["command"], txt, out)
        vo = out
    if not vo:
        (folder / "voiceover_text.txt").write_text(script["full_text"], "utf-8")
        raise RuntimeError("No voiceover yet. Record or generate the Urdu voiceover (text saved as voiceover_text.txt), "
                           "upload it as voiceover.mp3/.wav on the production page, then Retry. "
                           "Or configure a local voice command in Settings → Integrations.")
    dur = video.probe(vo).get("duration") or 0
    if dur <= 0:
        raise RuntimeError("Voiceover file has no audio duration")
    v = settings_store.get("video")
    warn = None
    if not (v["min_seconds"] - 2 <= dur <= v["max_seconds"]):
        warn = f"Voiceover is {dur:.1f}s; target is {v['min_seconds']}–{v['max_seconds']}s."
    return {"voiceover": str(vo), "duration": dur, "warning": warn}


def video_editing(ctx):
    pid = ctx.job["production_id"]
    out = video.render(pid, ctx.input["script"], ctx.input["visual_plan"], ctx.input["assets"],
                       ctx.input["voice"], cancel_check=ctx.cancelled)
    activity.log("video_rendered", f"Video rendered for production #{pid}", agent_key="video_editor",
                 production_id=pid, details=out)
    return out


# ------------------------------------------------------------------ Quality Control
def quality_control(ctx):
    v = settings_store.get("video")
    path = ctx.input["render"]["path"]
    info = video.probe(path)
    checks = [
        {"check": "Resolution 1080×1920", "ok": info.get("width") == v["width"] and info.get("height") == v["height"],
         "value": f"{info.get('width')}×{info.get('height')}"},
        {"check": f"{v['fps']} FPS", "ok": abs((info.get("fps") or 0) - v["fps"]) < 0.5, "value": info.get("fps")},
        {"check": f"Duration {v['min_seconds']}–{v['max_seconds']} s",
         "ok": v["min_seconds"] - 1 <= (info.get("duration") or 0) <= v["max_seconds"] + 1, "value": info.get("duration")},
        {"check": "Has audio", "ok": bool(info.get("has_audio")), "value": info.get("audio_codec")},
        {"check": "H.264 video", "ok": info.get("video_codec") == "h264", "value": info.get("video_codec")},
    ]
    review = None
    try:
        review, _ = ask_json("quality_control",
            "Review this Urdu short-video script for clarity, hook strength, factual caution and pacing. "
            f"Script: {json.dumps(ctx.input['script'], ensure_ascii=False)}\n"
            "Return JSON {\"score\": 1-10, \"notes\": [str]}", ctx)
    except (llm.LLMUnavailable, RuntimeError) as e:
        review = {"notes": [f"Editorial review skipped: {e}"]}
    passed = all(c["ok"] for c in checks)
    result = {"passed": passed, "checks": checks, "probe": info, "review": review}
    if not passed:
        bad = "; ".join(f"{c['check']} (got {c['value']})" for c in checks if not c["ok"])
        raise RuntimeError(f"Quality control failed: {bad}")
    return result


# ------------------------------------------------------------------ SEO Manager
def publishing_prep(ctx):
    script = ctx.input["script"]
    fb = ctx.input.get("feedback")
    tags = settings_store.get("research")["hashtags"]
    try:
        data, provider = ask_json("seo_manager",
            "Prepare publishing metadata (for MANUAL upload — do not claim anything is published) for TikTok, "
            f"YouTube Shorts and Instagram Reels.\nScript: {json.dumps(script, ensure_ascii=False)}\n"
            f"Sources: {ctx.input.get('topic', {}).get('url')}\nBrand hashtags: {tags}\n"
            + (f"User feedback: {fb}\n" if fb else "")
            + "Return JSON: {\"tiktok\": {\"caption\": str, \"hashtags\": [str]}, \"youtube\": {\"title\": str, "
              "\"description\": str, \"tags\": [str]}, \"instagram\": {\"caption\": str, \"hashtags\": [str]}}", ctx)
    except llm.LLMUnavailable:
        provider = "template (Claude unavailable)"
        title = (script.get("hook") or script.get("title") or "")[:90]
        src = ctx.input.get("topic", {}).get("url") or ""
        data = {"tiktok": {"caption": title, "hashtags": tags[:5]},
                "youtube": {"title": (title + " #Shorts")[:100], "description": f"{script.get('full_text', '')}\n\nSource: {src}",
                            "tags": [t.lstrip('#') for t in tags]},
                "instagram": {"caption": f"{title}\n\n{script.get('cta', '')}", "hashtags": tags}}
    data["provider"] = provider
    data["note"] = "Prepared for manual publishing. Nothing has been uploaded."
    return data


def register_all():
    register("research.run", research_run)
    register("fact_checker.fact_check", fact_check)
    register("script_writer.write_script", write_script)
    register("visual_director.visual_plan", visual_plan)
    register("visual_director.collect_assets", collect_assets)
    register("video_editor.voice_generation", voice_generation)
    register("video_editor.video_editing", video_editing)
    register("quality_control.check", quality_control)
    register("seo_manager.publishing_prep", publishing_prep)
