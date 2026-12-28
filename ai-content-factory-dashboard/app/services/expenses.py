"""Subscription + expense maths. Amounts are kept per currency — nothing is converted automatically."""
from __future__ import annotations

import calendar
from collections import defaultdict
from datetime import date, timedelta

from .. import db, settings_store
from ..defaults import PLATFORMS

CYCLE_MONTHS = {"weekly": 12 / 52, "monthly": 1, "quarterly": 3, "yearly": 12}


def monthly_equiv(sub: dict) -> float:
    return float(sub["price"]) / CYCLE_MONTHS.get(sub["billing_cycle"], 1)


def next_renewal(sub: dict, today: date | None = None) -> str | None:
    if not sub.get("renewal_date"):
        return None
    today = today or date.today()
    try:
        d = date.fromisoformat(sub["renewal_date"][:10])
    except ValueError:
        return None
    for _ in range(600):
        if d >= today:
            break
        if sub["billing_cycle"] == "weekly":
            d += timedelta(days=7)
        else:
            months = 12 if sub["billing_cycle"] == "yearly" else (3 if sub["billing_cycle"] == "quarterly" else 1)
            y, m = divmod(d.month - 1 + months, 12)
            day = min(d.day, calendar.monthrange(d.year + y, m + 1)[1])
            d = date(d.year + y, m + 1, day)
    return d.isoformat()


def _active_in_month(sub: dict, y: int, m: int) -> bool:
    start = date(y, m, 1)
    end = date(y, m, calendar.monthrange(y, m)[1])
    began = sub.get("started_at") or sub.get("created_at")
    if began and date.fromisoformat(began[:10]) > end:
        return False
    if sub["status"] == "cancelled":
        c = sub.get("cancelled_at")
        if not c or date.fromisoformat(c[:10]) < start:
            return False
    return True


def videos_produced(since: str | None = None) -> int:
    sql = "SELECT COUNT(DISTINCT s.production_id) FROM stages s WHERE s.stage_key='video_editing' AND s.status='completed'"
    if since:
        return db.scalar(sql + " AND s.completed_at>=?", (since,)) or 0
    return db.scalar(sql) or 0


def summary(today: date | None = None) -> dict:
    today = today or date.today()
    subs = db.query("SELECT * FROM subscriptions ORDER BY name")
    exps = db.query("SELECT * FROM expenses ORDER BY date DESC")
    cur = settings_store.get("general").get("currency", "USD")
    remind = int(settings_store.get("subscriptions").get("renewal_reminder_days") or 7)
    month_start = today.replace(day=1).isoformat()

    monthly = defaultdict(float)
    by_cat = defaultdict(lambda: defaultdict(float))
    for s in subs:
        s["monthly_equivalent"] = round(monthly_equiv(s), 2)
        s["next_renewal"] = next_renewal(s, today)
        if s["status"] == "active":
            monthly[s["currency"]] += s["monthly_equivalent"]
            by_cat[s["currency"]][s["category"]] += s["monthly_equivalent"]
    this_month_once = defaultdict(float)
    total_once = defaultdict(float)
    for e in exps:
        total_once[e["currency"]] += e["amount"]
        if e["date"] >= month_start:
            this_month_once[e["currency"]] += e["amount"]
            by_cat[e["currency"]][e["category"]] += e["amount"]

    vids_month = videos_produced(month_start)
    vids_all = videos_produced()
    currencies = sorted(set(monthly) | set(total_once) | {cur})
    cost_per_video = {}
    for c in currencies:
        spend = monthly[c] + this_month_once[c]
        cost_per_video[c] = round(spend / vids_month, 2) if vids_month else None

    # per platform: tagged costs go to that platform, "all" costs are split equally across the 3 platforms
    per_platform = {c: {p: 0.0 for p in PLATFORMS} for c in currencies}
    for s in subs:
        if s["status"] != "active":
            continue
        targets = [s["platform"]] if s["platform"] in PLATFORMS else PLATFORMS
        for p in targets:
            per_platform[s["currency"]][p] += s["monthly_equivalent"] / len(targets)
    for e in exps:
        if e["date"] < month_start:
            continue
        targets = [e["platform"]] if e.get("platform") in PLATFORMS else PLATFORMS
        for p in targets:
            per_platform[e["currency"]][p] += e["amount"] / len(targets)

    # production cost: expenses linked to a production + its share of that month's subscriptions
    productions = []
    for p in db.query("SELECT id, title, created_at FROM productions ORDER BY id DESC LIMIT 50"):
        direct = defaultdict(float)
        for e in exps:
            if e.get("production_id") == p["id"]:
                direct[e["currency"]] += e["amount"]
        productions.append({"id": p["id"], "title": p["title"], "direct_costs": dict(direct)})

    months = []
    y, m = today.year, today.month
    for _ in range(6):
        key = f"{y:04d}-{m:02d}"
        row = {"month": key, "subscriptions": defaultdict(float), "one_time": defaultdict(float)}
        for s in subs:
            if _active_in_month(s, y, m):
                row["subscriptions"][s["currency"]] += monthly_equiv(s)
        for e in exps:
            if e["date"][:7] == key:
                row["one_time"][e["currency"]] += e["amount"]
        row = {"month": key, "subscriptions": {k: round(v, 2) for k, v in row["subscriptions"].items()},
               "one_time": {k: round(v, 2) for k, v in row["one_time"].items()}}
        months.append(row)
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    months.reverse()

    reminders = []
    for s in subs:
        if s["status"] == "active" and s["next_renewal"]:
            days = (date.fromisoformat(s["next_renewal"]) - today).days
            if days <= remind:
                reminders.append({"id": s["id"], "name": s["name"], "date": s["next_renewal"], "days": days,
                                  "price": s["price"], "currency": s["currency"]})
    return {
        "currency": cur, "currencies": currencies,
        "monthly_total": {c: round(monthly[c] + this_month_once[c], 2) for c in currencies},
        "monthly_subscriptions": {c: round(monthly[c], 2) for c in currencies},
        "this_month_one_time": {c: round(this_month_once[c], 2) for c in currencies},
        "annual_subscriptions": {c: round(monthly[c] * 12, 2) for c in currencies},
        "total_one_time_all_time": {c: round(total_once[c], 2) for c in currencies},
        "videos_this_month": vids_month, "videos_all_time": vids_all,
        "cost_per_video": cost_per_video,
        "per_platform": {c: {p: round(v, 2) for p, v in d.items()} for c, d in per_platform.items()},
        "by_category": {c: {k: round(v, 2) for k, v in d.items()} for c, d in by_cat.items()},
        "months": months, "reminders": sorted(reminders, key=lambda r: r["days"]),
        "subscriptions": subs, "expenses": exps[:200], "productions": productions,
        "notes": ["Costs are shown per currency; no automatic conversion.",
                  "Costs not tagged to one platform are split equally across TikTok, YouTube and Instagram.",
                  "Cost per video = this month's subscriptions + this month's one-time expenses ÷ videos rendered this month.",
                  "Subscription prices are what you enter — there is no automatic billing access."],
    }
