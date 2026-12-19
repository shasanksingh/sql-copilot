"""Start a loopback-only API with disposable accounts for browser isolation tests."""
from pathlib import Path
import json
import os
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
runtime = Path(os.environ["SQL_COPILOT_RUNTIME_DIR"]).resolve()
assert runtime.is_relative_to(ROOT / ".runtime" / "account-isolation"), "Use the dedicated disposable test runtime"
runtime.mkdir(parents=True, exist_ok=True)
catalog = runtime / "private-catalog.json"
catalog.write_text(json.dumps({"tables": [{
    "name": "private_isolation_demo",
    "purpose": "Synthetic administrator-only table for browser isolation tests",
    "columns": [{"name": "demo_id", "data_type": "INTEGER", "is_pk": True}],
}]}), encoding="utf-8")
os.environ["PRIVATE_SCHEMA_FILE"] = str(catalog)

from backend.app import auth_store  # noqa: E402
import uvicorn  # noqa: E402

auth_store.bootstrap_admin("Isolation Admin", "isolation-admin@example.invalid", "IsolationBrowser1!")
for name, email in [("Isolation Alice", "isolation-alice@example.invalid"), ("Isolation Bob", "isolation-bob@example.invalid"), ("SQL Copilot Demo", "showcase@example.invalid")]:
    if not auth_store.get_user_by_email(email):
        auth_store.create_user(name, email, "IsolationBrowser1!")

uvicorn.run("backend.main:asgi_app", host="127.0.0.1", port=5100, log_level="warning")
