"""Start the dashboard on http://127.0.0.1:8000 (localhost only)."""
import os
import sys
import threading
import webbrowser

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import uvicorn  # noqa: E402

from app import config  # noqa: E402

if __name__ == "__main__":
    url = f"http://{config.HOST}:{config.PORT}"
    if "--no-browser" not in sys.argv:
        threading.Timer(1.5, lambda: webbrowser.open(url)).start()
    print(f"AI Content Factory → {url}  (Ctrl+C to stop)")
    uvicorn.run("app.main:app", host=config.HOST, port=config.PORT, log_level="warning", workers=1)
