"""Main assistant + per-agent chats. History is stored in SQLite. Claude gets a compact, factual snapshot
of the database so answers are grounded; when Claude is unavailable, common questions are answered
directly from the database and clearly labelled as offline answers."""
from __future__ import annotations

import json

from .. import db
from ..agents.base import system_prompt
from . import analytics, expenses, llm


def snapshot() -> dict:
    prods = db.query("SELECT id, title, status, current_stage, updated_at FROM productions ORDER BY id DESC LIMIT 8")
    stg = {p["id"]: [{"stage": s["name"], "status": s["status"], "error": s["error"]}
                     for s in db.query("SELECT name,status,error FROM stages WHERE production_id=? ORDER BY position", (p["id"],))]
           for p in prods[:3]}
    run = db.one("SELECT * FROM research_runs ORDER BY id DESC LIMIT 1")
    top = db.query("SELECT title, url, total_score, explanation, module FROM research_items WHERE run_id=? AND top_pick=1 "
                   "ORDER BY total_score DESC", (run["id"],)) if run else []
    rejections = db.query("SELECT p.id, p.title, s.output FROM stages s JOIN productions p ON p.id=s.production_id "
                          "WHERE s.stage_key='fact_check' AND s.status='rejected' ORDER BY s.id DESC LIMIT 3")
    exp = expenses.summary()
    t = analytics.totals()
    return {
        "today": db.now()[:10],
        "productions": prods, "recent_stages": stg,
        "latest_research": {"run": {k: run[k] for k in ("id", "status", "summary", "started_at")} if run else None, "top": top},
        "fact_check_rejections": [{"production": r["id"], "title": r["title"],
                                   "summary": (r["output"] or {}).get("summary"),
                                   "claims": (r["output"] or {}).get("claims")} for r in rejections],
        "pending_approvals": db.query("SELECT id, title, production_id FROM approvals WHERE status='pending'"),
        "expenses": {k: exp[k] for k in ("monthly_total", "monthly_subscriptions", "this_month_one_time",
                                         "annual_subscriptions", "cost_per_video", "videos_this_month", "reminders")},
        "analytics": {"views": t["views"], "likes": t["likes"], "followers": t["followers"], "has_data": t["has_data"]},
        "running_jobs": db.query("SELECT id, type, agent_key FROM jobs WHERE status IN ('queued','running')"),
    }


def _offline_answer(q: str, snap: dict) -> str | None:
    ql = q.lower()
    if "reject" in ql:
        if not snap["fact_check_rejections"]:
            return "The Fact Checker has not rejected any topic."
        return "\n".join(f"#{r['production']} {r['title']}: {r['summary']}" for r in snap["fact_check_rejections"])
    if any(w in ql for w in ("expense", "cost", "spend", "subscription", "خرچ")):
        e = snap["expenses"]

        def m(d):
            return ", ".join(f"{v:,.2f} {c}" for c, v in d.items() if v is not None) or "none"
        cpv = m(e["cost_per_video"]) if any(v is not None for v in e["cost_per_video"].values()) else "no videos rendered this month"
        return (f"Monthly total: {m(e['monthly_total'])} (subscriptions {m(e['monthly_subscriptions'])}, one-time this month "
                f"{m(e['this_month_one_time'])}).\nAnnual subscriptions: {m(e['annual_subscriptions'])}.\n"
                f"Videos this month: {e['videos_this_month']}. Cost per video: {cpv}.")
    if any(w in ql for w in ("research", "trend", "topic")):
        r = snap["latest_research"]
        if not r["run"]:
            return "No research has been run yet."
        lines = [f"Latest research #{r['run']['id']} ({r['run']['status']}): {r['run']['summary']}"]
        lines += [f"• {t['title']} — score {t['total_score']} ({t['url']})" for t in r["top"]]
        return "\n".join(lines)
    if any(w in ql for w in ("status", "production", "progress", "pipeline")):
        if not snap["productions"]:
            return "No productions yet."
        return "\n".join(f"#{p['id']} {p['title']} — {p['status']}, stage: {p['current_stage']}" for p in snap["productions"])
    return None


def conversation(agent_key: str | None) -> dict:
    if agent_key:
        c = db.one("SELECT * FROM conversations WHERE agent_key=? ORDER BY id LIMIT 1", (agent_key,))
    else:
        c = db.one("SELECT * FROM conversations WHERE agent_key IS NULL ORDER BY id LIMIT 1")
    if not c:
        cid = db.insert("conversations", {"agent_key": agent_key, "title": agent_key or "Main assistant",
                                          "created_at": db.now()})
        c = db.one("SELECT * FROM conversations WHERE id=?", (cid,))
    return c


def history(agent_key: str | None, limit: int = 200) -> list[dict]:
    c = conversation(agent_key)
    return db.query("SELECT * FROM chat_messages WHERE conversation_id=? ORDER BY id DESC LIMIT ?", (c["id"], limit))[::-1]


def clear(agent_key: str | None):
    c = conversation(agent_key)
    db.execute("DELETE FROM chat_messages WHERE conversation_id=?", (c["id"],))


def agent_context(agent_key: str) -> dict:
    jobs = db.query("SELECT id, type, status, error, input, output, finished_at FROM jobs WHERE agent_key=? "
                    "ORDER BY id DESC LIMIT 3", (agent_key,))
    for j in jobs:
        for k in ("input", "output"):
            j[k] = json.dumps(j[k], ensure_ascii=False)[:2500] if j[k] else None
    return {"recent_tasks": jobs}


def send(agent_key: str | None, text: str) -> dict:
    c = conversation(agent_key)
    db.insert("chat_messages", {"conversation_id": c["id"], "role": "user", "content": text, "created_at": db.now()})
    past = history(agent_key, 20)
    snap = snapshot()
    if agent_key:
        system = system_prompt(agent_key) + ("\nYou are chatting with the studio owner about your work. "
                 "Answer in the language they use (Urdu or English). Use only the facts below.\n"
                 f"Studio snapshot: {json.dumps(snap, ensure_ascii=False, default=str)[:12000]}\n"
                 f"Your recent tasks: {json.dumps(agent_context(agent_key), ensure_ascii=False, default=str)[:8000]}")
    else:
        system = ("You are the main assistant of the owner's AI Content Factory (Urdu AI/tech shorts for TikTok, "
                  "YouTube Shorts, Instagram Reels). Answer in the owner's language. Use ONLY the database snapshot "
                  "below for facts about status, research, costs and analytics; if something is not in it, say "
                  "it is not available. You can suggest hooks, improve scripts and explain decisions.\n"
                  f"Database snapshot: {json.dumps(snap, ensure_ascii=False, default=str)[:16000]}")
    msgs = [{"role": m["role"], "content": m["content"]} for m in past if m["role"] in ("user", "assistant")]
    try:
        res = llm.complete(system, msgs)
        reply, provider = res["text"], res["provider"]
    except llm.LLMUnavailable as e:
        offline = _offline_answer(text, snap)
        provider = "offline"
        reply = (f"⚠ Claude unavailable — {e}\n\n" +
                 (f"Answer from the database:\n{offline}" if offline else
                  "I can only answer status, research, rejection and expense questions from the database while Claude is unavailable."))
    db.insert("chat_messages", {"conversation_id": c["id"], "role": "assistant", "content": reply,
                                "provider": provider, "created_at": db.now()})
    return {"reply": reply, "provider": provider}
