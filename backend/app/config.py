from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "wifi_impostor.db"
FRONTEND_DIST_DIR = PROJECT_ROOT / "frontend" / "dist"

APP_HOST = "127.0.0.1"
APP_PORT = 8765

EXTERNAL_PING_TARGETS = ("1.1.1.1", "8.8.8.8")
PING_TIMEOUT_MS = 1000
SCAN_PING_TIMEOUT_MS = 350
SCAN_CONCURRENCY = 64
