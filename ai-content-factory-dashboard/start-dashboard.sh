#!/usr/bin/env bash
# Start the local dashboard on http://127.0.0.1:8000 (macOS / Linux / WSL)
set -e
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then
  read -r -p "Create .venv here and install requirements.txt into it? [y/N] " ok
  [ "$ok" = "y" ] || [ "$ok" = "Y" ] || exit 1
  python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
fi
exec .venv/bin/python run.py "$@"
