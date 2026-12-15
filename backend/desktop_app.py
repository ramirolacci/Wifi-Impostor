import os
import socket
import sys
import threading
import time
import urllib.request
from pathlib import Path

import uvicorn
import webview


def _configure_frozen_paths() -> None:
    """Adjust config paths when running inside a PyInstaller bundle."""
    import app.config as cfg

    if getattr(sys, "frozen", False):
        bundle_dir = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        cfg.FRONTEND_DIST_DIR = bundle_dir / "frontend_dist"

        local_app_data = Path(os.environ.get("LOCALAPPDATA", Path.home()))
        app_data_dir = local_app_data / "WiFi Impostor"
        app_data_dir.mkdir(parents=True, exist_ok=True)
        cfg.DATA_DIR = app_data_dir
        cfg.DB_PATH = app_data_dir / "wifi_impostor.db"


def _find_free_port(preferred: int = 8765) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", preferred)) != 0:
            return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _wait_for_server(url: str, timeout_s: float = 10.0) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.15)


def main() -> None:
    _configure_frozen_paths()

    from app.main import app  # Imported after paths are configured

    port = _find_free_port(8765)
    url = f"http://127.0.0.1:{port}"

    server_config = uvicorn.Config(
        app,
        host="127.0.0.1",
        port=port,
        log_level="warning",
        access_log=False,
    )
    server = uvicorn.Server(server_config)

    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    _wait_for_server(url)

    icon_path = None
    if getattr(sys, "frozen", False):
        candidate = Path(getattr(sys, "_MEIPASS", "")) / "frontend_dist" / "favicon.ico"
        if candidate.is_file():
            icon_path = str(candidate)
    else:
        candidate = Path(__file__).resolve().parent.parent / "frontend" / "public" / "favicon.ico"
        if candidate.is_file():
            icon_path = str(candidate)

    webview.create_window(
        "WiFi Impostor — Monitor de Red e Intrusos",
        url,
        width=1280,
        height=820,
        min_size=(960, 640),
    )
    webview.start(icon=icon_path)
    server.should_exit = True


if __name__ == "__main__":
    main()
