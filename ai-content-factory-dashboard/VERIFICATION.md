# Verification report

Run in a Linux cloud container (Python 3.13, FastAPI 0.169, FFmpeg 6.1, headless Chromium). The app has
**not** been run on your Windows PC yet; see "Not verified" below.

## Automated tests: `pytest tests`: 19 passed

| Area | What is checked |
|---|---|
| Security | binds to 127.0.0.1; writes without token → 403; foreign Host → 403; foreign Origin → 403; API key masked in the UI and kept when the mask is sent back |
| No fake data | overview shows `None` / "Not connected" for every social metric with no data |
| Analytics | manual entry, CSV import (bad rows reported), latest snapshot not double-counted, engagement rate, followers |
| Expenses | monthly equivalent (yearly ÷ 12), cancelled excluded, annual, one-time, per-platform split, cost per video is *empty* with 0 videos, renewal reminder, invalid billing cycle rejected |
| Chat | history persisted per conversation (main + agent); offline fallback answers expenses from the DB when Claude is unavailable |
| Scheduler | same day/time ticked twice → exactly one research job (unique schedule key); paused automation enqueues nothing |
| Ideas | hooks generation, content gaps per category |
| **Full workflow** | research → topic approval (requires an explicit choice) → fact check → script → *script approval not skipped* → request-changes re-runs the Script Writer with your note and previous script → visual plan gate → asset collection **fails until footage is uploaded** (and rejects bad file names) → retry → voice → **real FFmpeg render** → QC → preview → final approval → publishing gate → production completed; all 5 approval kinds recorded; agent messages recorded |
| Render output | probed: **1080×1920, 30 fps, H.264, audio present, 30–60 s** |
| Fact-check rejection | stage *rejected* with reasons, script not started, "choose another topic" reopens topic selection, cancel works |
| Claude unavailable | fact-check fails with the real reason, agent shows *error*, production blocked (never skipped) |
| Pause / stop | paused agent's job waits in the queue; stopping a queued job cancels it |
| Claude Code provider | stand-in `claude` script: JSON parsing, stdin prompt, auth-error detection → "needs authentication", re-check clears it |

A guard in `tests/conftest.py` fails any test that tries to start the real Claude CLI or API.

## Manual checks (live server + headless browser)

- **All pages load without JavaScript errors:** Overview, Agents, Chat, Research (7 tabs), Workflow board and detail, Approvals, Ideas (3 tabs), Analytics (4 tabs), Expenses, Scheduler, Activity, Settings (13 tabs).
- **Live research:** against the public RSS feeds it returned 102 real items from 6 modules, and the top 5 opened a Topic Selection approval. This led to the added `exclude_keywords` setting that pushes political and off-niche stories down.
- **Claude turned off:** the Fact Check stage showed the error and offered a Retry button.
- **Chat offline mode:** chat answered "Why did the Fact Checker reject…" and "Show me the monthly expenses" from the database, labelled *offline*.

## Not verified (needs your PC)

- **Windows itself:** `start-dashboard.bat`, `install-into-project.ps1` and Windows paths are untested.
- **Your Claude Code login:** real calls through your CLI were not made. The JSON contract was tested with a stand-in script.
- **Urdu caption shaping:** not checked visually, because no Nastaliq font was installed here. It depends on the Urdu font on your PC and on your FFmpeg build including libass, which the Gyan builds do.
- **Real footage, voiceover and timing:** only synthetic test clips and a test tone were used.
- **Live API syncs:** YouTube Data API calls were not made (no key). TikTok and Instagram APIs are not implemented and show "Not connected".
