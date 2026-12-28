@echo off
REM ==== AI Content Factory - start the local dashboard (http://127.0.0.1:8000) ====
setlocal
cd /d "%~dp0"

where py >nul 2>nul && (set "PY=py -3") || (set "PY=python")

if not exist ".venv\Scripts\python.exe" (
  echo.
  echo First run: a private Python environment will be created in this folder ^(.venv^)
  echo and these packages installed into it: fastapi, uvicorn, python-multipart, pytest, httpx.
  echo Nothing is installed system-wide.
  choice /M "Continue"
  if errorlevel 2 exit /b 1
  %PY% -m venv .venv || (echo Python 3.10+ is required: https://www.python.org/downloads/ & pause & exit /b 1)
  ".venv\Scripts\python.exe" -m pip install --upgrade pip >nul
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt || (echo Package install failed. & pause & exit /b 1)
)

where ffmpeg >nul 2>nul || echo [warning] FFmpeg not found on PATH - video rendering will be disabled. Install: winget install Gyan.FFmpeg
where claude >nul 2>nul || echo [warning] Claude Code CLI not found on PATH - AI features show "Claude unavailable".

echo Starting AI Content Factory on http://127.0.0.1:8000  (close this window to stop)
".venv\Scripts\python.exe" run.py
pause
