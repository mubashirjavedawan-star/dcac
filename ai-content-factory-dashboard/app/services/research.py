"""Trend discovery from permitted sources only:
- public RSS/Atom feeds (tech news, AI news, emerging tech) — configurable list
- YouTube Data API v3 (official; needs your API key)
- TikTok / Instagram: no public trend API for this use, so they work from links/notes you add manually.
No scraping of private platform data."""
from __future__ import annotations

import html
import re
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

from .. import db, settings_store
from . import http

MODULES = {
    "ai_news": {"label": "AI News", "kind": "rss"},
    "tech_news": {"label": "Technology News", "kind": "rss"},
    "emerging": {"label": "Emerging Technology", "kind": "rss"},
    "youtube": {"label": "YouTube", "kind": "api"},
    "tiktok": {"label": "TikTok", "kind": "manual"},
    "instagram": {"label": "Instagram", "kind": "manual"},
}

INTEREST_WORDS = ["robot", "space", "mars", "moon", "phone", "brain", "chip", "battery", "car", "quantum", "chatgpt",
                  "claude", "gemini", "openai", "nasa", "humanoid", "drone", "medical", "cancer", "energy", "fusion",
                  "solar", "pakistan", "india", "smartphone", "apple", "google", "tesla", "neuralink", "game"]
POTENTIAL_WORDS = ["first", "new", "record", "breakthrough", "discover", "invent", "world", "fastest", "largest",
                   "smallest", "secret", "future", "revolution", "launch", "unveil", "can now", "beats", "replaces"]
TRUSTED = ["mit.edu", "nature.com", "science.org", "nasa.gov", "ieee.org", "sciencedaily.com", "arstechnica.com",
           "theverge.com", "techcrunch.com", "newscientist.com", "reuters.com", "bbc.", "wired.com", "youtube.com"]


def _text(el, *names):
    for n in names:
        found = el.find(n)
        if found is not None and (found.text or "").strip():
            return found.text.strip()
        for child in el:
            if child.tag.split("}")[-1] == n and (child.text or "").strip():
                return child.text.strip()
    return ""


def _clean(s: str, limit: int = 600) -> str:
    s = re.sub(r"<[^>]+>", " ", html.unescape(s or ""))
    return re.sub(r"\s+", " ", s).strip()[:limit]


def _date(s: str):
    if not s:
        return None
    try:
        d = parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def parse_feed(data: bytes, source: str) -> list[dict]:
    root = ET.fromstring(data)
    items = []
    entries = [e for e in root.iter() if e.tag.split("}")[-1] in ("item", "entry")]
    for e in entries:
        link = _text(e, "link")
        if not link:
            for child in e:
                if child.tag.split("}")[-1] == "link" and child.get("href"):
                    link = child.get("href")
                    break
        d = _date(_text(e, "pubDate", "published", "updated", "date"))
        items.append({"title": _clean(_text(e, "title"), 300), "url": link, "source": source,
                      "summary": _clean(_text(e, "description", "summary", "content")),
                      "published_at": d.isoformat() if d else None})
    return [i for i in items if i["title"]]


def fetch_rss(module: str, settings: dict, deadline: float, errors: list) -> list[dict]:
    out = []
    for url in settings["rss_feeds"].get(module, []):
        if time.time() > deadline:
            errors.append(f"{module}: research time limit reached before {url}")
            break
        try:
            source = re.sub(r"^https?://(www\.)?", "", url).split("/")[0]
            items = parse_feed(http.get(url, timeout=20), source)[: int(settings.get("max_items_per_feed", 15))]
            for i in items:
                i["module"] = module
            out += items
        except Exception as e:  # noqa: BLE001
            errors.append(f"{module}: {url} — {e}")
    return out


def fetch_youtube(settings: dict, errors: list) -> list[dict]:
    yt = settings_store.get("integrations")["youtube"]
    if not yt.get("api_key"):
        errors.append("youtube: Not connected (add a YouTube Data API key in Settings → Integrations)")
        return []
    after = (datetime.now(timezone.utc) - timedelta(days=int(settings.get("freshness_days", 7)))).strftime("%Y-%m-%dT%H:%M:%SZ")
    q = " | ".join(settings["keywords"][:5])
    try:
        data = http.get_json("https://www.googleapis.com/youtube/v3/search", params={
            "part": "snippet", "type": "video", "order": "viewCount", "maxResults": 15, "q": q,
            "publishedAfter": after, "regionCode": settings.get("region") or "PK",
            "relevanceLanguage": settings.get("language") or "ur", "key": yt["api_key"]})
    except Exception as e:  # noqa: BLE001
        errors.append(f"youtube: API error — {e}")
        return []
    out = []
    for it in data.get("items", []):
        sn = it.get("snippet", {})
        vid = it.get("id", {}).get("videoId")
        out.append({"module": "youtube", "title": html.unescape(sn.get("title", "")), "source": sn.get("channelTitle"),
                    "url": f"https://www.youtube.com/watch?v={vid}" if vid else None,
                    "summary": _clean(sn.get("description", "")), "published_at": sn.get("publishedAt")})
    return out


def _tokens(s: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", (s or "").lower()) if len(w) > 3}


def score(item: dict, settings: dict, past_titles: list[set]) -> dict:
    text = f"{item['title']} {item.get('summary', '')}".lower()
    kws = [k.lower() for k in settings["keywords"]]
    hits = sum(1 for k in kws if re.search(r"\b" + re.escape(k) + r"\b", text))
    relevance = min(10, 3 + hits * 2.5) if hits else 2
    if any(re.search(r"\b" + re.escape(x.lower()) + r"\b", text) for x in settings.get("exclude_keywords", [])):
        relevance = max(0, relevance - 6)   # off-niche / political / sensitive: push down, never silently delete
    d = _date(item.get("published_at") or "")
    if d:
        age_days = max(0, (datetime.now(timezone.utc) - d).total_seconds() / 86400)
        recency = max(0, 10 - age_days * (10 / max(1, int(settings.get("freshness_days", 7)))))
    else:
        recency = 3 if not item.get("manual") else 6
    interest = min(10, 3 + 2 * sum(1 for w in INTEREST_WORDS if w in text))
    potential = min(10, 3 + 2 * sum(1 for w in POTENTIAL_WORDS if w in text))
    url = (item.get("url") or "").lower()
    evidence = 9 if any(t in url for t in TRUSTED) else (6 if url else 2)
    toks = _tokens(item["title"])
    overlap = max((len(toks & p) / max(1, len(toks)) for p in past_titles), default=0)
    originality = round(10 * (1 - overlap), 1)
    s = {"relevance": round(relevance, 1), "recency": round(recency, 1), "audience_interest": interest,
         "content_potential": potential, "evidence": evidence, "originality": originality}
    weights = {"relevance": .25, "recency": .15, "audience_interest": .2, "content_potential": .15,
               "evidence": .15, "originality": .1}
    total = round(sum(s[k] * w for k, w in weights.items()), 2)
    return {"scores": s, "total": total}


def explain(item: dict) -> str:
    s = item["scores"]
    best = sorted(s.items(), key=lambda kv: -kv[1])[:2]
    weak = min(s.items(), key=lambda kv: kv[1])
    return (f"Strong on {best[0][0].replace('_', ' ')} ({best[0][1]}) and {best[1][0].replace('_', ' ')} ({best[1][1]}); "
            f"weakest: {weak[0].replace('_', ' ')} ({weak[1]}). Source: {item.get('source') or 'manual'}.")


def manual_items(modules: list[str]) -> list[dict]:
    rows = db.query("SELECT * FROM research_items WHERE manual=1 AND run_id IS NULL AND module IN (%s)"
                    % ",".join("?" * len(modules)), modules) if modules else []
    return [{**r, "manual": True} for r in rows]


def past_titles() -> list[set]:
    return [_tokens(r["title"]) for r in db.query("SELECT title FROM productions")]
