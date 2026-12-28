"""End-to-end: research → approvals → agents → real FFmpeg render → QC → publishing prep."""
import shutil
import subprocess

import pytest

from app import db
from app.services import research, video

FAKE_ITEMS = [
    {"module": "ai_news", "title": "New AI robot learns to cook in one day", "url": "https://techcrunch.com/robot",
     "source": "techcrunch.com", "summary": "A humanoid robot breakthrough", "published_at": None},
    {"module": "emerging", "title": "Quantum chip breaks speed record", "url": "https://spectrum.ieee.org/q",
     "source": "spectrum.ieee.org", "summary": "First quantum chip", "published_at": None},
    {"module": "tech_news", "title": "Election results and war politics", "url": "https://x.org/p",
     "source": "x.org", "summary": "politics", "published_at": None},
]


@pytest.fixture(autouse=True)
def offline_research(monkeypatch):
    monkeypatch.setattr(research, "fetch_rss", lambda m, s, d, e: [dict(i) for i in FAKE_ITEMS if i["module"] == m])
    monkeypatch.setattr("app.agents.workers._source_text", lambda url: "source text")


def stage(c, pid, key):
    return next(s for s in c.get(f"/api/productions/{pid}").json()["stages"] if s["stage_key"] == key)


def pending(c, pid):
    return [a for a in c.get("/api/approvals").json() if a["production_id"] == pid]


def make_assets(pid, tmp_path):
    ff = shutil.which("ffmpeg")
    run = lambda *a: subprocess.run([ff, "-y", "-loglevel", "error", *a], check=True)  # noqa: E731
    run("-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=25", "-t", "6", str(tmp_path / "scene01.mp4"))
    run("-f", "lavfi", "-i", "color=c=#3b2a7a:size=1080x1080", "-frames:v", "1", str(tmp_path / "scene02.png"))
    run("-f", "lavfi", "-i", "sine=frequency=330:duration=32", str(tmp_path / "voiceover.wav"))
    return [tmp_path / "scene01.mp4", tmp_path / "scene02.png", tmp_path / "voiceover.wav"]


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="FFmpeg needed")
def test_full_pipeline(client, drain, tmp_path):
    pid = client.post("/api/productions", json={}).json()["id"]
    drain()
    assert stage(client, pid, "research")["status"] == "completed"
    ap = pending(client, pid)
    assert len(ap) == 1 and ap[0]["kind"] == "topic"
    titles = [c["title"] for c in ap[0]["payload"]["candidates"]]
    assert titles[-1].startswith("Election")            # off-niche item is ranked last
    # topic approval needs an explicit choice
    assert client.post(f"/api/approvals/{ap[0]['id']}", json={"decision": "approved"}).status_code == 400
    client.post(f"/api/approvals/{ap[0]['id']}", json={"decision": "approved", "selection": 0})
    drain()
    assert stage(client, pid, "fact_check")["output"]["verdict"] == "approved"
    assert stage(client, pid, "script_writing")["status"] == "completed"
    # never skips the script approval
    assert stage(client, pid, "visual_planning")["status"] == "pending"
    ap = pending(client, pid)[0]
    assert ap["kind"] == "script"
    # request changes → script writer re-runs with the feedback
    client.post(f"/api/approvals/{ap['id']}", json={"decision": "changes_requested", "note": "Stronger hook"})
    job = db.one("SELECT * FROM jobs WHERE type='script_writer.write_script' ORDER BY id DESC LIMIT 1")
    assert job["input"]["feedback"] == "Stronger hook" and job["input"]["previous_script"]
    drain()
    ap = pending(client, pid)[0]
    assert ap["kind"] == "script"
    client.post(f"/api/approvals/{ap['id']}", json={"decision": "approved"})
    drain()
    vp = stage(client, pid, "visual_planning")
    assert vp["status"] == "awaiting_approval" and len(vp["output"]["scenes"]) == 2
    ap = pending(client, pid)[0]
    assert ap["kind"] == "visual_plan"
    client.post(f"/api/approvals/{ap['id']}", json={"decision": "approved"})
    drain()
    ac = stage(client, pid, "asset_collection")
    assert ac["status"] == "failed" and "scene01" in ac["error"]
    assert stage(client, pid, "video_editing")["status"] == "pending"   # nothing rendered without assets
    for f in make_assets(pid, tmp_path):
        r = client.post(f"/api/productions/{pid}/assets", files={"file": (f.name, f.read_bytes())})
        assert r.status_code == 200, r.text
    assert client.post(f"/api/productions/{pid}/assets", files={"file": ("evil.exe", b"x")}).status_code == 400
    client.post(f"/api/stages/{ac['id']}/retry")
    drain()
    qc = stage(client, pid, "quality_control")
    assert qc["status"] == "completed", qc["error"]
    info = video.probe(stage(client, pid, "video_editing")["output"]["path"])
    assert (info["width"], info["height"], info["fps"]) == (1080, 1920, 30) and info["has_audio"]
    assert 30 <= info["duration"] <= 60
    assert stage(client, pid, "final_preview")["status"] == "completed"
    assert client.get(f"/api/productions/{pid}/video").status_code == 200
    ap = pending(client, pid)[0]
    assert ap["kind"] == "final_video"
    client.post(f"/api/approvals/{ap['id']}", json={"decision": "approved"})
    drain()
    ap = pending(client, pid)[0]
    assert ap["kind"] == "publishing"
    client.post(f"/api/approvals/{ap['id']}", json={"decision": "approved", "note": "ok"})
    p = client.get(f"/api/productions/{pid}").json()
    assert p["status"] == "completed"
    kinds = [a["kind"] for a in client.get("/api/approvals?status=all").json() if a["production_id"] == pid and a["status"] == "approved"]
    assert set(kinds) == {"topic", "script", "visual_plan", "final_video", "publishing"}
    # structured agent communication was recorded
    assert db.scalar("SELECT COUNT(*) FROM agent_messages WHERE kind='result' AND from_agent='fact_checker'") >= 1
    o = client.get("/api/overview").json()
    assert o["videos"]["produced"] >= 1


def test_fact_check_rejection_and_reselect(client, drain, monkeypatch):
    from app.services import llm
    orig = llm._fake_reply
    monkeypatch.setattr(llm, "_fake_reply", lambda s, p: '{"verdict":"rejected","summary":"No evidence","claims":[]}'
                        if "fact-check" in p.lower() else orig(s, p))
    pid = client.post("/api/productions", json={}).json()["id"]
    drain()
    ap = pending(client, pid)[0]
    client.post(f"/api/approvals/{ap['id']}", json={"decision": "approved", "selection": 1})
    drain()
    fc = stage(client, pid, "fact_check")
    assert fc["status"] == "rejected" and "No evidence" in fc["error"]
    assert stage(client, pid, "script_writing")["status"] == "pending"
    client.post(f"/api/productions/{pid}/action/back_to_topic")
    assert pending(client, pid)[0]["kind"] == "topic"
    client.post(f"/api/productions/{pid}/action/cancel")
    assert client.get(f"/api/productions/{pid}").json()["status"] == "cancelled"


def test_claude_unavailable_blocks_fact_check(client, drain, monkeypatch):
    from app.services import llm
    monkeypatch.setattr(llm, "status", lambda force=False: {"available": False, "provider": None, "detail": "not logged in"})
    pid = client.post("/api/productions", json={}).json()["id"]
    drain()
    ap = pending(client, pid)[0]
    client.post(f"/api/approvals/{ap['id']}", json={"decision": "approved", "selection": 0})
    drain()
    fc = stage(client, pid, "fact_check")
    assert fc["status"] == "failed" and "not logged in" in fc["error"]
    agent = client.get("/api/agents/fact_checker").json()
    assert agent["status"] == "error"
    client.post("/api/agents/fact_checker/clear_error")
    client.post(f"/api/productions/{pid}/action/cancel")


def test_pause_stop_controls(client, drain):
    client.post("/api/agents/research/pause")
    jid = client.post("/api/research/run", json={}).json()["job_id"]
    drain()
    assert db.scalar("SELECT status FROM jobs WHERE id=?", (jid,)) == "queued"   # paused agent: job waits
    assert client.get("/api/agents/research").json()["status"] == "paused"
    client.post(f"/api/jobs/{jid}/stop")
    assert db.scalar("SELECT status FROM jobs WHERE id=?", (jid,)) == "cancelled"
    client.post("/api/agents/research/resume")
    assert client.get("/api/agents/research").json()["status"] in ("idle", "error")


def test_activity_log_filters(client):
    r = client.get("/api/activity?type=approval_decided").json()
    assert r["items"] and all(i["type"] == "approval_decided" for i in r["items"])
