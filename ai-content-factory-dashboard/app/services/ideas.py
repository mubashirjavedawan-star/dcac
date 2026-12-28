"""Idea library, content gaps, performance by category and the weekly calendar."""
from __future__ import annotations

import json
from collections import Counter, defaultdict
from datetime import date, timedelta

from .. import db, settings_store
from . import llm
from ..agents.base import system_prompt


def gaps() -> list[dict]:
    cats = settings_store.get("content")["categories"]
    made = Counter(p["category"] for p in db.query("SELECT category FROM productions WHERE status!='cancelled'") if p["category"])
    planned = Counter(i["category"] for i in db.query("SELECT category FROM ideas WHERE status IN ('new','planned')") if i["category"])
    out = [{"category": c, "produced": made.get(c, 0), "in_library": planned.get(c, 0)} for c in cats]
    out.sort(key=lambda r: (r["produced"], r["in_library"]))
    for r in out:
        r["gap"] = r["produced"] == 0 or r["produced"] < max((x["produced"] for x in out), default=0) / 2
    return out


def performance() -> list[dict]:
    """Average views per category, from your own recorded video metrics linked to productions."""
    from .analytics import latest_videos
    agg = defaultdict(list)
    for v in latest_videos():
        if v.get("production_id") and v.get("views") is not None:
            p = db.one("SELECT category FROM productions WHERE id=?", (v["production_id"],))
            agg[(p or {}).get("category") or "Uncategorised"].append(v["views"])
    return sorted([{"category": k, "videos": len(v), "avg_views": round(sum(v) / len(v)), "best": max(v)}
                   for k, v in agg.items()], key=lambda r: -r["avg_views"])


def calendar(start: date | None = None) -> dict:
    start = start or (date.today() - timedelta(days=date.today().weekday()))
    days = [(start + timedelta(days=i)).isoformat() for i in range(7)]
    ideas = db.query("SELECT * FROM ideas WHERE planned_date BETWEEN ? AND ?", (days[0], days[-1]))
    prods = db.query("SELECT id, title, status, substr(created_at,1,10) d FROM productions WHERE substr(created_at,1,10) BETWEEN ? AND ?",
                     (days[0], days[-1]))
    return {"week_start": days[0], "days": [{"date": d, "ideas": [i for i in ideas if i["planned_date"] == d],
                                              "productions": [p for p in prods if p["d"] == d]} for d in days]}


def generate_hooks(idea_id: int) -> list[str]:
    idea = db.one("SELECT * FROM ideas WHERE id=?", (idea_id,))
    if not idea:
        raise ValueError("Idea not found")
    res = llm.complete(system_prompt("script_writer"), [{"role": "user", "content":
        f"Write 5 different scroll-stopping Urdu hooks (first 2 seconds) for a short about: {idea['title']}. "
        f"Notes: {idea.get('notes') or ''}. No clickbait the video can't deliver. Return a JSON array of strings."}])
    hooks = llm.extract_json(res["text"])
    if not isinstance(hooks, list):
        raise ValueError("Claude did not return a list of hooks")
    merged = list(dict.fromkeys((idea.get("hooks") or []) + [str(h) for h in hooks]))
    db.update("ideas", "id=?", (idea_id,), {"hooks": merged})
    return merged


def suggest(n: int = 5) -> list[dict]:
    recent = db.query("SELECT title, url, total_score FROM research_items ORDER BY id DESC LIMIT 25")
    done = [p["title"] for p in db.query("SELECT title FROM productions ORDER BY id DESC LIMIT 30")]
    res = llm.complete(system_prompt("research"), [{"role": "user", "content":
        f"Suggest {n} new Urdu short-video topics for AI/future tech/tech facts. Fill these content gaps: "
        f"{json.dumps(gaps(), ensure_ascii=False)}. Avoid repeating: {done}. Recent research: "
        f"{json.dumps(recent, ensure_ascii=False)}. Performance by category: {json.dumps(performance())}. "
        "Return JSON array of {\"title\", \"category\" (one of the gap categories), \"hook\" (Urdu), "
        "\"format\" (e.g. myth-vs-fact, countdown, explainer), \"potential\" (1-10), \"why\"}."}])
    items = llm.extract_json(res["text"])
    created = []
    for it in items if isinstance(items, list) else []:
        if not isinstance(it, dict) or not it.get("title"):
            continue
        iid = db.insert("ideas", {"title": it["title"], "category": it.get("category"),
                                  "hooks": [it["hook"]] if it.get("hook") else [],
                                  "notes": f"Format: {it.get('format', '')}. {it.get('why', '')}",
                                  "score": it.get("potential"), "status": "new", "created_at": db.now()})
        created.append(db.one("SELECT * FROM ideas WHERE id=?", (iid,)))
    return created
