# AI Content Factory — local management dashboard

A local web app for running an Urdu AI & technology short-video business
(TikTok, YouTube Shorts, Instagram Reels, 1080×1920 · 30 fps · 30–60 s) from one dashboard.

- **Backend:** Python, FastAPI and SQLite, with one sequential job worker and a scheduler thread.
- **Frontend:** plain HTML, CSS and JS. No Node.js and no CDN, so it works offline.
- **Address:** **http://127.0.0.1:8000** only. The server never listens on your network.

## 1. Install (Windows)

**Requirements**

| Requirement | Why | How |
|---|---|---|
| Python 3.10+ | runs the app | https://www.python.org/downloads/ (tick "Add to PATH") |
| FFmpeg | video rendering + QC | `winget install Gyan.FFmpeg` (then reopen the terminal) |
| Claude Code CLI, signed in | research ranking, fact checking, scripts, chat | you already have it; check with `claude --version` |
| Urdu font | correct Nastaliq captions | install **Noto Nastaliq Urdu** (free, Google Fonts) or Jameel Noori Nastaleeq |

**Put it in your project without touching existing files**

```powershell
# from this folder:
powershell -ExecutionPolicy Bypass -File scripts\install-into-project.ps1
```

This does two things:
1. **Backs up first.** It zips `C:\Users\DELL\Documents\AI-Content-Factory` next to the project, and makes a git checkpoint if it's a git repo.
2. **Copies the app in as a new folder.** It copies the dashboard to `AI-Content-Factory\dashboard\`, and stops without changing anything if that folder already exists.

**Start**

Double-click **`start-dashboard.bat`**. On the first run it asks before creating a private `.venv` in this folder and installing `requirements.txt` into it (FastAPI, Uvicorn, python-multipart, pytest, httpx). Your browser then opens http://127.0.0.1:8000.

## 2. First-run checklist

1. **Settings → Claude:** the System card should show *Claude Code CLI* as available. If it says *needs authentication*, open a terminal, run `claude`, sign in, then reopen Settings.
2. **Settings → Brand / Content / Language / Video:** fill in your channel name and check the caption font name.
3. **Subscriptions & Costs:** add your Claude subscription and any other tools.
4. **Research:** press **Run research**.
5. **Approval Center:** pick a topic. The workflow then runs agent by agent and waits for you at every gate.
6. **Scheduler:** when you're happy, turn on automation. It is **paused by default**.

## 3. How the workflow runs

```
Research ─▶ Topic Selection* ─▶ Fact Check ─▶ Script ─▶ Script Approval* ─▶ Visual Plan (+approval*)
  ─▶ Asset Collection ─▶ Voice ─▶ Video Editing (FFmpeg) ─▶ Quality Control ─▶ Final Preview
  ─▶ User Approval* ─▶ Publishing Preparation (+approval*)          * = waits for you, never skipped
```

**Agents and the orchestrator**
- The **Master Orchestrator** turns each stage into a job with a structured JSON input. It stores each agent's JSON output on that stage, then builds the next agent's input from those outputs.
- Every task and result is recorded in `agent_messages`. You can see them under Agent → *Inputs & outputs*.
- **One job runs at a time**, so Claude calls and FFmpeg renders never compete for your i7 / 16 GB RAM / T1000.
- An agent shows **Running** only while its job is executing in the worker.

**Your decisions at each gate**
- **Approve:** the workflow continues to the next stage.
- **Request changes:** your note is sent to the agent that produced the work, and that stage runs again.
- **Reject:** the production is blocked. Every decision is stored in `approvals`.

**Fact Checker rejections:** the production shows the reasons, and **Choose another topic** reopens topic selection with the same research.

**Footage, voice and music**
- **Nothing is downloaded or bought automatically.** The Visual Director gives each scene search links (Pexels, Pixabay, NASA). You pick licensed clips and upload them as `scene01.mp4`, `scene02.mov`…, plus `voiceover.mp3/.wav`.
- **Music is optional:** `music.mp3` plus a licence note, and `sfx_transition.mp3`.
- **Retry:** if files are missing, Asset Collection fails with the list of what's needed. Press **Retry** after uploading.
- **Voice:** record or generate the Urdu voiceover yourself (the text is saved as `voiceover_text.txt`). Or set a **local voice command** in Settings → Integrations. No paid voice service is used.

**Rendering:** 1080×1920, 30 fps, H.264, AAC audio and loudness normalised. Each scene is cropped to fill the frame, with cross-fade transitions. Photos get a slow push-in. Urdu captions are RTL via libass. The QC agent checks resolution, fps, duration and audio before you see the preview.

## 4. Data honesty

**Social numbers**
- Every number comes from an official API sync, your manual entry or a CSV import.
- Empty data shows **"Not connected"** or **"No data"**, never a zero or an estimate.
- Each value is labelled with its source.

**Platform connections**
- **YouTube:** official YouTube Data API v3. Add an API key and channel ID in Settings → Integrations, then press *Sync now*.
- **TikTok:** the Display API needs a registered developer app and OAuth approval. Until then, use manual entry or the CSV export from TikTok Studio.
- **Instagram:** the Graph API needs a Professional account linked to a Facebook Page plus a Meta app. Until then, use manual entry or CSV.
- **Research:** TikTok and Instagram trends work from links and notes you add. Nothing is scraped.

**Costs**
- Costs are stored per currency and never converted.
- Prices are what you enter. There is no billing-account access.

**Publishing:** nothing is ever published or uploaded. Publishing Preparation only writes titles, captions and hashtags for you to copy.

## 5. Claude

**Default: Claude Code CLI**
- Uses your existing **Claude Code** login (`claude -p --output-format json`), from an empty working folder.
- File, shell and edit tools are disabled for these calls. Web search is off unless you enable it in Settings → Claude.
- If Claude is unavailable or needs sign-in, the dashboard says so. Chat then answers status, research and cost questions straight from the database, labelled *offline*.

**Optional: Anthropic API.** A Claude subscription does **not** include API access. To use the API instead:

```
pip install anthropic
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Then pick `anthropic_api` in Settings → Claude.
- **Default model:** `claude-opus-5-6`, with server-side refusal fallback on. That model requires 30-day data retention on your API account.
- **Secrets:** keys are read server-side from the environment and never reach the browser.

## 6. Security

- **Network:** the app binds to `127.0.0.1` only, and requests with any other `Host` header are rejected (DNS-rebinding protection).
- **Writes:** every write needs a random per-run token embedded in the dashboard page, and foreign `Origin` headers are rejected. Other websites in your browser cannot control the app.
- **Browser hardening:** strict Content-Security-Policy, no CORS, no third-party scripts.
- **Stored keys:** API keys in Settings are stored in your local SQLite file and masked in the UI.

## 7. Files

```
start-dashboard.bat        start (Windows)          start-dashboard.sh   start (macOS/Linux)
run.py                     uvicorn on 127.0.0.1:8000
app/
  main.py  security.py     FastAPI app, localhost protection
  db.py  settings_store.py defaults.py   SQLite schema, settings, agent + stage definitions
  jobs.py  scheduler.py    sequential job queue, duplicate-safe scheduler
  agents/orchestrator.py   workflow state machine and approval gates
  agents/workers.py        the 7 specialist agents
  services/                llm (Claude), research, video (FFmpeg), analytics, expenses, ideas, chat, backup
  routes/                  REST API
static/                    dashboard (index.html, css/, js/pages/*)
tests/                     pytest suite (fake Claude; real FFmpeg render)
data/                      created on first run: factory.db, productions/<id>/assets|render, backups/
```

**Backups:** a daily automatic backup goes to `data/backups/` (last 14 kept), and Settings → Backup has *Back up now*. To restore, stop the app and copy a backup over `data/factory.db`.

**Tests:** `scripts\run-tests.bat` (or `.venv\Scripts\python -m pytest -q tests`). The tests never call real Claude.

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| "Claude unavailable — not found on PATH" | Set the full path in Settings → Claude (e.g. `%APPDATA%\npm\claude.cmd`) |
| "needs authentication" | run `claude` in a terminal, sign in, then open Settings (re-checks) |
| Captions show boxes | install the Urdu font named in Settings → Video → caption font, restart |
| "FFmpeg not found" | `winget install Gyan.FFmpeg`, reopen the terminal, restart the dashboard |
| A job was interrupted when you closed the app | it is marked failed on next start — press **Retry** on that stage |
| PC feels slow while rendering | Settings → Video: `ffmpeg_threads` 2–4, `preset` faster |
