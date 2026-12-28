"""Analytics, subscriptions/expenses, chat."""
from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

from .. import activity, db
from ..defaults import PLATFORMS
from ..services import analytics, chat, expenses

router = APIRouter(prefix="/api")


# ------------------------------------------------------------------ analytics
@router.get("/analytics")
def analytics_all():
    t = analytics.totals()
    return {**t, "growth": {p: analytics.growth(p) for p in PLATFORMS}}


@router.get("/analytics/{platform}")
def analytics_platform(platform: str):
    if platform not in PLATFORMS:
        raise HTTPException(404, "Unknown platform")
    return {"summary": analytics.platform_summary(platform), "videos": analytics.latest_videos(platform),
            "growth": analytics.growth(platform, 90),
            "history": db.query("SELECT * FROM video_metrics WHERE platform=? ORDER BY captured_at DESC LIMIT 300", (platform,))}


@router.post("/analytics/video")
def add_video(body: dict):
    try:
        vid = analytics.add_video_metric(body)
    except (ValueError, TypeError) as e:
        raise HTTPException(400, str(e)) from None
    activity.log("metrics_added", f"Manual metrics added for {body.get('platform')} video")
    return {"id": vid}


@router.post("/analytics/account")
def add_account(body: dict):
    try:
        aid = analytics.add_account_metric(body)
    except (ValueError, TypeError) as e:
        raise HTTPException(400, str(e)) from None
    activity.log("metrics_added", f"Manual account metrics added for {body.get('platform')}")
    return {"id": aid}


@router.delete("/analytics/video/{vid}")
def del_video(vid: int):
    db.execute("DELETE FROM video_metrics WHERE id=?", (vid,))
    return {"ok": True}


@router.post("/analytics/import/{kind}")
async def import_csv(kind: str, file: UploadFile = File(...)):
    if kind not in ("videos", "account"):
        raise HTTPException(400, "kind must be videos or account")
    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(400, "CSV must be UTF-8") from None
    return analytics.import_csv(text, kind)


@router.post("/analytics/sync/youtube")
def sync_youtube():
    try:
        return analytics.sync_youtube()
    except ValueError as e:
        raise HTTPException(400, str(e)) from None
    except Exception as e:  # noqa: BLE001
        activity.log("error", f"YouTube sync failed: {e}", "error")
        raise HTTPException(502, f"YouTube API error: {e}") from None


# ------------------------------------------------------------------ expenses
@router.get("/expenses")
def expenses_summary():
    return expenses.summary()


class SubIn(BaseModel):
    name: str
    category: str
    price: float
    currency: str = "USD"
    billing_cycle: str = "monthly"
    renewal_date: str | None = None
    status: str = "active"
    platform: str = "all"
    notes: str | None = None
    started_at: str | None = None


def _validate_sub(b: SubIn):
    if b.billing_cycle not in expenses.CYCLE_MONTHS:
        raise HTTPException(400, "billing_cycle must be weekly, monthly, quarterly or yearly")
    if b.status not in ("active", "cancelled"):
        raise HTTPException(400, "status must be active or cancelled")
    if b.price < 0:
        raise HTTPException(400, "price cannot be negative")


@router.post("/subscriptions")
def add_sub(b: SubIn):
    _validate_sub(b)
    sid = db.insert("subscriptions", {**b.model_dump(), "currency": b.currency.upper(),
                                      "started_at": b.started_at or db.now()[:10], "created_at": db.now()})
    activity.log("expense_added", f"Subscription added: {b.name} {b.price} {b.currency}/{b.billing_cycle}")
    return db.one("SELECT * FROM subscriptions WHERE id=?", (sid,))


@router.put("/subscriptions/{sid}")
def edit_sub(sid: int, b: SubIn):
    _validate_sub(b)
    old = db.one("SELECT * FROM subscriptions WHERE id=?", (sid,))
    if not old:
        raise HTTPException(404, "Not found")
    data = {**b.model_dump(), "currency": b.currency.upper()}
    data["started_at"] = b.started_at or old.get("started_at")
    if b.status == "cancelled" and old["status"] != "cancelled":
        data["cancelled_at"] = db.now()[:10]
    if b.status == "active":
        data["cancelled_at"] = None
    db.update("subscriptions", "id=?", (sid,), data)
    activity.log("expense_updated", f"Subscription updated: {b.name}")
    return db.one("SELECT * FROM subscriptions WHERE id=?", (sid,))


@router.delete("/subscriptions/{sid}")
def del_sub(sid: int):
    db.execute("DELETE FROM subscriptions WHERE id=?", (sid,))
    return {"ok": True}


class ExpIn(BaseModel):
    date: str
    description: str
    category: str
    amount: float
    currency: str = "USD"
    production_id: int | None = None
    platform: str | None = None
    notes: str | None = None


@router.post("/expenses")
def add_exp(b: ExpIn):
    if b.amount < 0:
        raise HTTPException(400, "amount cannot be negative")
    eid = db.insert("expenses", {**b.model_dump(), "currency": b.currency.upper(), "created_at": db.now()})
    activity.log("expense_added", f"Expense added: {b.description} {b.amount} {b.currency}",
                 production_id=b.production_id)
    return db.one("SELECT * FROM expenses WHERE id=?", (eid,))


@router.delete("/expenses/{eid}")
def del_exp(eid: int):
    db.execute("DELETE FROM expenses WHERE id=?", (eid,))
    return {"ok": True}


# ------------------------------------------------------------------ chat
@router.get("/chat")
def chat_history(agent: str | None = None):
    return {"messages": chat.history(agent or None)}


class ChatIn(BaseModel):
    message: str
    agent: str | None = None


@router.post("/chat")
def chat_send(b: ChatIn):
    if not b.message.strip():
        raise HTTPException(400, "Empty message")
    if b.agent and not db.one("SELECT key FROM agents WHERE key=?", (b.agent,)):
        raise HTTPException(404, "Unknown agent")
    return chat.send(b.agent or None, b.message.strip())


@router.delete("/chat")
def chat_clear(agent: str | None = None):
    chat.clear(agent or None)
    return {"ok": True}
