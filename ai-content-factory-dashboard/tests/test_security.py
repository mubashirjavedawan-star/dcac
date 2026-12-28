from app import config


def test_bind_is_localhost_only():
    assert config.HOST == "127.0.0.1"


def test_write_without_token_is_rejected(client):
    r = client.post("/api/research/run", json={}, headers={"X-CF-Token": "wrong"})
    assert r.status_code == 403


def test_foreign_host_rejected(client):
    r = client.get("/api/overview", headers={"Host": "evil.example:8000"})
    assert r.status_code == 403


def test_foreign_origin_rejected(client):
    r = client.post("/api/ideas", json={"title": "x"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_token_is_embedded_in_page_and_secrets_are_masked(client):
    from app import security
    assert security.TOKEN in client.get("/").text
    client.put("/api/settings/integrations", json={"youtube": {"api_key": "SECRET123", "channel_id": "UC1"}})
    s = client.get("/api/settings").json()["settings"]["integrations"]["youtube"]
    assert s["api_key"] != "SECRET123" and s["channel_id"] == "UC1"
    # sending the mask back keeps the real secret
    client.put("/api/settings/integrations", json={"youtube": {"api_key": s["api_key"], "channel_id": "UC1"}})
    from app import settings_store
    assert settings_store.get("integrations")["youtube"]["api_key"] == "SECRET123"
    client.put("/api/settings/integrations", json={"youtube": {"api_key": "", "channel_id": ""}})
