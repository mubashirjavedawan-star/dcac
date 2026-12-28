"""Social analytics from real records only: official API syncs, manual entries and CSV imports.
Nothing is estimated or invented. Each number carries where it came from."""
from __future__ import annotations

import csv
import io
from datetime import date, timedelta

from .. import activity, db, settings_store
from ..defaults import PLATFORMS
from . import http

VIDEO_FIELDS = ["views", "likes", "comments", "shares", "reach"]
ACCOUNT_FIELDS = ["followers", "total_views", "total_likes", "total_comments", "total_shares", "reach"]


def platform_status(p: str) -> dict:
    row = db.one("SELECT * FROM platforms WHERE platform=?", (p,)) or {}
    has_manual = bool(db.scalar("SELECT COUNT(*) FROM video_metrics WHERE platform=?", (p,)) or
                      db.scalar("SELECT COUNT(*) FROM account_metrics WHERE platform=?", (p,)))
    if p == "youtube":
        yt = settings_store.get("integrations")["youtube"]
        api = "connected" if (yt.get("api_key") and yt.get("channel_id")) else "not_connected"
        need = "YouTube Data API v3 key + your channel ID (Google Cloud Console → APIs → YouTube Data API v3)."
    elif p == "tiktok":
        api, need = "not_connected", ("TikTok's Display API needs a registered TikTok developer app and OAuth approval "
                                      "of your account. Until then use manual entry or CSV export from TikTok Studio.")
    else:
        api, need = "not_connected", ("Instagram Graph API needs a Professional (Business/Creator) account linked to a "
                                      "Facebook Page and a Meta developer app. Until then use manual entry or CSV.")
    return {"platform": p, "api": api, "requirements": need, "has_data": has_manual,
            "last_sync": row.get("last_sync"), "handle": row.get("handle")}


def latest_videos(platform: str | None = None) -> list[dict]:
    where = "WHERE vm.platform=?" if platform else ""
    params = (platform,) if platform else ()
    return db.query(f"""SELECT vm.* FROM video_metrics vm
        JOIN (SELECT MAX(id) mid FROM video_metrics GROUP BY platform, video_ref) l ON l.mid=vm.id
        {where} ORDER BY vm.published_at DESC, vm.id DESC""", params)


def latest_account(platform: str) -> dict | None:
    return db.one("SELECT * FROM account_metrics WHERE platform=? ORDER BY date DESC, id DESC LIMIT 1", (platform,))


def platform_summary(p: str) -> dict:
    vids = latest_videos(p)
    acct = latest_account(p)
    tot = {f: sum((v.get(f) or 0) for v in vids) for f in VIDEO_FIELDS}
    has_video = bool(vids)
    views = (acct or {}).get("total_views") if acct and acct.get("total_views") is not None else (tot["views"] if has_video else None)
    likes = tot["likes"] if has_video else (acct or {}).get("total_likes")
    comments = tot["comments"] if has_video else (acct or {}).get("total_comments")
    shares = tot["shares"] if has_video else (acct or {}).get("total_shares")
    eng = round(100 * (likes + comments + shares) / views, 2) if views and likes is not None and comments is not None and shares is not None else None
    return {"platform": p, "status": platform_status(p), "followers": (acct or {}).get("followers"),
            "views": views, "likes": likes, "comments": comments, "shares": shares,
            "reach": (acct or {}).get("reach") if acct and acct.get("reach") is not None else (tot["reach"] if has_video else None),
            "engagement_rate": eng, "videos": len(vids),
            "sources": sorted({v["source"] for v in vids} | ({acct["source"]} if acct else set())),
            "has_demo": any(v.get("is_demo") for v in vids) or bool(acct and acct.get("is_demo"))}


def growth(p: str, days: int = 28) -> list[dict]:
    since = (date.today() - timedelta(days=days)).isoformat()
    return db.query("SELECT date, followers, total_views, reach, source FROM account_metrics "
                    "WHERE platform=? AND date>=? ORDER BY date", (p, since))


def totals() -> dict:
    per = {p: platform_summary(p) for p in PLATFORMS}

    def s(f):
        vals = [per[p][f] for p in PLATFORMS if per[p][f] is not None]
        return sum(vals) if vals else None
    return {"platforms": per, "views": s("views"), "likes": s("likes"), "comments": s("comments"),
            "shares": s("shares"), "followers": s("followers"),
            "has_data": any(per[p]["status"]["has_data"] for p in PLATFORMS)}


def _int(v):
    if v in (None, ""):
        return None
    return int(float(str(v).replace(",", "")))


def add_video_metric(d: dict, source: str = "manual") -> int:
    if d.get("platform") not in PLATFORMS:
        raise ValueError("platform must be tiktok, youtube or instagram")
    if not d.get("video_ref"):
        raise ValueError("video_ref (video URL or ID) is required")
    return db.insert("video_metrics", {
        "platform": d["platform"], "production_id": d.get("production_id") or None, "video_ref": d["video_ref"],
        "title": d.get("title"), "published_at": d.get("published_at"),
        **{f: _int(d.get(f)) for f in VIDEO_FIELDS},
        "captured_at": d.get("captured_at") or db.now(), "source": source, "is_demo": 0})


def add_account_metric(d: dict, source: str = "manual") -> int:
    if d.get("platform") not in PLATFORMS:
        raise ValueError("platform must be tiktok, youtube or instagram")
    day = d.get("date") or date.today().isoformat()
    db.execute("DELETE FROM account_metrics WHERE platform=? AND date=? AND source=?", (d["platform"], day, source))
    return db.insert("account_metrics", {"platform": d["platform"], "date": day,
                                         **{f: _int(d.get(f)) for f in ACCOUNT_FIELDS},
                                         "source": source, "is_demo": 0, "created_at": db.now()})


def import_csv(text: str, kind: str) -> dict:
    reader = csv.DictReader(io.StringIO(text))
    ok, errors = 0, []
    for i, row in enumerate(reader, start=2):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        try:
            (add_video_metric if kind == "videos" else add_account_metric)(row, source="csv")
            ok += 1
        except (ValueError, TypeError) as e:
            errors.append(f"line {i}: {e}")
    activity.log("metrics_imported", f"CSV import ({kind}): {ok} rows, {len(errors)} errors", details={"errors": errors[:20]})
    return {"imported": ok, "errors": errors}


def sync_youtube() -> dict:
    yt = settings_store.get("integrations")["youtube"]
    if not (yt.get("api_key") and yt.get("channel_id")):
        raise ValueError("YouTube is not connected: add API key and channel ID in Settings → Integrations")
    key, cid = yt["api_key"], yt["channel_id"]
    ch = http.get_json("https://www.googleapis.com/youtube/v3/channels",
                       params={"part": "statistics,contentDetails,snippet", "id": cid, "key": key})
    if not ch.get("items"):
        raise ValueError("Channel not found — check the channel ID")
    item = ch["items"][0]
    st = item["statistics"]
    add_account_metric({"platform": "youtube", "followers": None if st.get("hiddenSubscriberCount") else st.get("subscriberCount"),
                        "total_views": st.get("viewCount")}, source="youtube_api")
    uploads = item["contentDetails"]["relatedPlaylists"]["uploads"]
    pl = http.get_json("https://www.googleapis.com/youtube/v3/playlistItems",
                       params={"part": "contentDetails", "playlistId": uploads, "maxResults": 50, "key": key})
    ids = [i["contentDetails"]["videoId"] for i in pl.get("items", [])]
    n = 0
    if ids:
        vs = http.get_json("https://www.googleapis.com/youtube/v3/videos",
                           params={"part": "statistics,snippet", "id": ",".join(ids), "key": key})
        for v in vs.get("items", []):
            s = v.get("statistics", {})
            add_video_metric({"platform": "youtube", "video_ref": f"https://youtu.be/{v['id']}",
                              "title": v["snippet"]["title"], "published_at": v["snippet"]["publishedAt"],
                              "views": s.get("viewCount"), "likes": s.get("likeCount"),
                              "comments": s.get("commentCount")}, source="youtube_api")
            n += 1
    db.execute("INSERT INTO platforms(platform,connected,handle,last_sync) VALUES('youtube',1,?,?) "
               "ON CONFLICT(platform) DO UPDATE SET connected=1, handle=excluded.handle, last_sync=excluded.last_sync",
               (item["snippet"]["title"], db.now()))
    activity.log("metrics_synced", f"YouTube synced: {n} videos")
    return {"videos": n, "channel": item["snippet"]["title"]}
