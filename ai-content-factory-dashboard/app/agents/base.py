"""Shared helpers for agents: their stored instructions + Claude calls with a JSON contract."""
from __future__ import annotations

import json

from .. import db, settings_store
from ..services import llm


def agent_row(key: str) -> dict:
    return db.one("SELECT * FROM agents WHERE key=?", (key,)) or {}


def system_prompt(key: str) -> str:
    a = agent_row(key)
    brand = settings_store.get("brand")
    content = settings_store.get("content")
    return (f"You are the {a.get('name')} of an Urdu AI & technology short-video studio.\n"
            f"Responsibilities: {a.get('description')}\nInstructions: {a.get('instructions')}\n"
            f"Brand voice: {brand.get('brand_voice')}\nAudience: {content.get('audience')}\n"
            f"Extra settings: {json.dumps(a.get('config') or {}, ensure_ascii=False)}\n"
            "Never invent facts, statistics, sources or platform numbers. If you are unsure, say so.")


def ask_json(key: str, prompt: str, ctx=None):
    """Ask Claude as this agent and parse JSON. Raises llm.LLMUnavailable if Claude is not available."""
    res = llm.complete(system_prompt(key), [{"role": "user", "content": prompt}],
                       cancel_check=ctx.cancelled if ctx else None)
    try:
        return llm.extract_json(res["text"]), res["provider"]
    except ValueError as e:
        raise RuntimeError(f"{key}: Claude reply was not valid JSON. First 300 chars: {res['text'][:300]}") from e
