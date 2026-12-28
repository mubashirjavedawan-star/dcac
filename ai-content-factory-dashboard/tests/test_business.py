from datetime import date


def test_no_fake_analytics(client):
    o = client.get("/api/overview").json()
    assert o["social"]["views"] is None and o["social"]["followers"] is None
    assert o["social"]["has_data"] is False
    for p in ("tiktok", "instagram", "youtube"):
        assert o["social"]["platforms"][p]["status"] == "not_connected"


def test_manual_and_csv_metrics(client):
    r = client.post("/api/analytics/video", json={"platform": "tiktok", "video_ref": "https://tiktok.com/v/1",
                                                  "views": "1,200", "likes": 100, "comments": 10, "shares": 5})
    assert r.status_code == 200
    csv = "platform,video_ref,title,views,likes,comments,shares\ntiktok,https://tiktok.com/v/1,First,1500,120,12,6\nbadplatform,x,y,1,1,1,1\n"
    r = client.post("/api/analytics/import/videos", files={"file": ("m.csv", csv, "text/csv")}).json()
    assert r["imported"] == 1 and len(r["errors"]) == 1
    s = client.get("/api/analytics/tiktok").json()["summary"]
    assert s["views"] == 1500          # latest snapshot of the same video, not double counted
    assert s["engagement_rate"] == round(100 * (120 + 12 + 6) / 1500, 2)
    client.post("/api/analytics/account", json={"platform": "tiktok", "followers": 900})
    assert client.get("/api/overview").json()["social"]["followers"] == 900


def test_expenses_maths(client):
    client.post("/api/subscriptions", json={"name": "Claude Pro", "category": "Claude subscription", "price": 20,
                                            "billing_cycle": "monthly", "renewal_date": date.today().isoformat()})
    client.post("/api/subscriptions", json={"name": "Editor", "category": "Video tools", "price": 120,
                                            "billing_cycle": "yearly", "platform": "youtube"})
    client.post("/api/subscriptions", json={"name": "Old", "category": "Software", "price": 50, "status": "cancelled"})
    client.post("/api/expenses", json={"date": date.today().isoformat(), "description": "Clip", "category": "Stock footage",
                                       "amount": 9, "currency": "usd"})
    s = client.get("/api/expenses").json()
    assert s["monthly_subscriptions"]["USD"] == 30.0          # 20 + 120/12, cancelled excluded
    assert s["annual_subscriptions"]["USD"] == 360.0
    assert s["monthly_total"]["USD"] == 39.0
    assert s["cost_per_video"]["USD"] is None                  # no rendered video yet → no fake number
    assert abs(sum(s["per_platform"]["USD"].values()) - 39.0) < 0.05
    assert s["per_platform"]["USD"]["youtube"] > s["per_platform"]["USD"]["tiktok"]
    assert any(r["name"] == "Claude Pro" for r in s["reminders"])
    assert client.post("/api/subscriptions", json={"name": "x", "category": "y", "price": 1, "billing_cycle": "daily"}).status_code == 400


def test_chat_history_persists(client):
    r = client.post("/api/chat", json={"message": "hello"}).json()
    assert r["provider"] == "fake-test"
    r = client.post("/api/chat", json={"message": "status?", "agent": "research"}).json()
    assert client.get("/api/chat").json()["messages"][-1]["role"] == "assistant"
    assert len(client.get("/api/chat?agent=research").json()["messages"]) == 2


def test_chat_offline_fallback(client, monkeypatch):
    monkeypatch.setenv("CF_FAKE_LLM", "0")
    from app.services import llm
    monkeypatch.setattr(llm, "status", lambda force=False: {"available": False, "provider": None, "detail": "test offline"})
    r = client.post("/api/chat", json={"message": "Show me the monthly expenses"}).json()
    assert r["provider"] == "offline" and "Claude unavailable" in r["reply"] and "Monthly total" in r["reply"]


def test_scheduler_prevents_duplicates(client):
    from datetime import datetime
    from app import db, scheduler, settings_store
    s = settings_store.get("schedule")
    s.update(automation_enabled=True, research_time="09:00", production_time="23:59", daily_video_target=1)
    settings_store.save("schedule", s)
    t = datetime(2030, 1, 7, 9, 30)
    first = scheduler.tick(t)
    second = scheduler.tick(t)
    assert "research" in first and "research" not in second
    assert db.scalar("SELECT COUNT(*) FROM jobs WHERE schedule_key='research:2030-01-07'") == 1
    s["automation_enabled"] = False
    settings_store.save("schedule", s)
    assert "research" not in scheduler.tick(datetime(2030, 1, 8, 10, 0))
    db.execute("DELETE FROM jobs WHERE schedule_key LIKE 'research:2030%'")


def test_ideas_and_gaps(client):
    i = client.post("/api/ideas", json={"title": "Quantum phones", "category": "Future Technology"}).json()
    hooks = client.post(f"/api/ideas/{i['id']}/hooks").json()["hooks"]
    assert len(hooks) == 3
    gaps = client.get("/api/ideas").json()["gaps"]
    assert {g["category"] for g in gaps} >= {"Future Technology", "Technology Facts"}
