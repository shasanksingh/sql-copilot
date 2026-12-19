from __future__ import annotations

import importlib
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

from agentic.enterprise_copilot import AgentTelemetryAgent
from backend.auth import AuthStore


class _FakeProvider:
    def metrics(self) -> dict[str, object]:
        return {
            "success_rate": 0,
            "fallback_rate": 0,
            "repair_attempts": 0,
        }

    def health_check(self, *, deep: bool = False) -> dict[str, object]:
        return {
            "provider": "nvidia",
            "model": "openai/gpt-oss-20b",
            "configured": True,
            "available": True,
            "status": "ready",
        }


def test_dashboard_and_prometheus_metrics_use_distinct_routes() -> None:
    app_module = importlib.import_module("backend.app")
    app_module.app.config.update(TESTING=True)
    client = app_module.app.test_client()

    dashboard_rules = [
        rule for rule in app_module.app.url_map.iter_rules() if rule.rule == "/metrics"
    ]
    observability_rules = [
        rule
        for rule in app_module.app.url_map.iter_rules()
        if rule.rule == "/observability/metrics"
    ]

    assert [rule.endpoint for rule in dashboard_rules] == ["metrics_api"]
    assert [rule.endpoint for rule in observability_rules] == ["observability_metrics_api"]
    assert client.get("/metrics").status_code == 401

    prometheus = client.get("/observability/metrics")
    assert prometheus.status_code == 200
    assert "text/plain" in prometheus.content_type
    assert b"sql_copilot_query_requests_total" in prometheus.data


def test_feedback_metrics_filters_selected_range(tmp_path: Path, monkeypatch) -> None:
    app_module = importlib.import_module("backend.app")
    db_path = tmp_path / "feedback.sqlite"
    app_module.ensure_feedback_table(db_path)
    now = datetime.now(timezone.utc)

    with sqlite3.connect(db_path) as conn:
        conn.executemany(
            """
            INSERT INTO agent_feedback (
                query, generated_sql, reward, execution_time, validation_status, timestamp
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                ("old", "SELECT 1;", 1, 0.1, "Valid", (now - timedelta(days=45)).isoformat()),
                ("recent", "SELECT 2;", 1, 0.2, "Valid", (now - timedelta(days=2)).isoformat()),
            ],
        )

    monkeypatch.setattr(app_module, "FEEDBACK_DB_PATH", str(db_path))
    monkeypatch.setattr(app_module, "LLM_PROVIDER_CLIENT", _FakeProvider())

    metrics = app_module.load_feedback_metrics(days=30, range_key="month")

    assert metrics["range"]["key"] == "month"
    assert metrics["total"] == 1
    assert [point["query"] for point in metrics["trend"]] == ["recent"]


def test_admin_metrics_include_isolated_private_activity(tmp_path: Path, monkeypatch) -> None:
    app_module = importlib.import_module("backend.app")
    public_db = tmp_path / "public-feedback.sqlite"
    private_db = tmp_path / "private-feedback.sqlite"
    app_module.ensure_feedback_table(public_db)
    now = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(public_db) as conn:
        conn.execute(
            """
            INSERT INTO agent_feedback (
                query, generated_sql, reward, execution_time, validation_status, timestamp
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            ("public query", "SELECT * FROM clients;", 1, 0.2, "Valid", now),
        )

    coverage = {
        key: {"missing": []}
        for key in ("intent", "entity", "column", "aggregation", "join")
    }
    AgentTelemetryAgent(private_db).record(
        "confidential admin query",
        True,
        {
            "overall": 96,
            "intent": 98,
            "entity": 95,
            "join": 92,
            "column": 97,
            "aggregation": 94,
            "semantic": 100,
            "planner_confidence": 95,
            "validator_confidence": 100,
            "coverage_confidence": 96,
        },
        coverage,
        {"provider": "local", "model": "confidential-planner", "stages": [{"latency_ms": 30}]},
        "ENTERPRISE",
    )

    monkeypatch.setattr(app_module, "FEEDBACK_DB_PATH", str(public_db))
    monkeypatch.setattr(app_module, "PRIVATE_FEEDBACK_DB_PATH", str(private_db))
    monkeypatch.setattr(app_module, "LLM_PROVIDER_CLIENT", _FakeProvider())

    public_metrics = app_module.load_feedback_metrics(scope="public")
    assert [point["query"] for point in public_metrics["trend"]] == ["public query"]
    assert public_metrics["admin_activity"]["private_events"] == 0

    admin_metrics = app_module.load_feedback_metrics(scope="all")
    assert admin_metrics["total"] == 2
    assert {point["query"] for point in admin_metrics["trend"]} == {
        "public query",
        "confidential admin query",
    }
    private_point = next(
        point for point in admin_metrics["trend"]
        if point["query"] == "confidential admin query"
    )
    assert private_point["visibility"] == "confidential"
    assert admin_metrics["admin_activity"]["private_events"] == 1

    store = AuthStore(tmp_path / "auth.sqlite")
    store.create_user("Regular User", "user@example.com", "RegularPass1")
    store.bootstrap_admin("Administrator", "admin@example.com", "AdministratorPass1")
    monkeypatch.setattr(app_module, "auth_store", store)
    app_module.app.config.update(TESTING=True)

    user_client = app_module.app.test_client()
    assert user_client.post(
        "/auth/login",
        json={"email": "user@example.com", "password": "RegularPass1"},
    ).status_code == 200
    user_payload = user_client.get("/metrics?range=all&scope=private").get_json()
    assert user_payload["access_scope"] == "public"
    assert all(point.get("visibility") != "confidential" for point in user_payload["trend"])

    admin_client = app_module.app.test_client()
    assert admin_client.post(
        "/auth/login",
        json={"email": "admin@example.com", "password": "AdministratorPass1"},
    ).status_code == 200
    admin_payload = admin_client.get("/metrics?range=all&scope=all").get_json()
    assert admin_payload["access_scope"] == "all"
    assert any(point.get("visibility") == "confidential" for point in admin_payload["trend"])


def test_regular_user_metrics_are_scoped_to_own_user_id(tmp_path: Path, monkeypatch) -> None:
    app_module = importlib.import_module("backend.app")
    public_db = tmp_path / "public-feedback.sqlite"
    private_db = tmp_path / "private-feedback.sqlite"
    app_module.ensure_feedback_table(public_db)
    store = AuthStore(tmp_path / "auth.sqlite")
    alice = store.create_user("Alice", "alice@example.com", "AlicePass1")
    bob = store.create_user("Bob", "bob@example.com", "BobPass123")
    store.bootstrap_admin("Admin", "admin2@example.com", "AdminPass1")

    now = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(public_db) as conn:
        conn.execute(
            "INSERT INTO agent_feedback (query, generated_sql, reward, execution_time, validation_status, timestamp, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("alice query", "SELECT * FROM clients;", 1, 0.1, "Valid", now, alice["id"]),
        )
        conn.execute(
            "INSERT INTO agent_feedback (query, generated_sql, reward, execution_time, validation_status, timestamp, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("bob query", "SELECT * FROM projects;", 1, 0.2, "Valid", now, bob["id"]),
        )

    monkeypatch.setattr(app_module, "FEEDBACK_DB_PATH", str(public_db))
    monkeypatch.setattr(app_module, "PRIVATE_FEEDBACK_DB_PATH", str(private_db))
    monkeypatch.setattr(app_module, "LLM_PROVIDER_CLIENT", _FakeProvider())
    monkeypatch.setattr(app_module, "auth_store", store)
    app_module.app.config.update(TESTING=True)

    alice_client = app_module.app.test_client()
    assert alice_client.post("/auth/login", json={"email": "alice@example.com", "password": "AlicePass1"}).status_code == 200
    alice_payload = alice_client.get("/metrics?range=all&scope=all").get_json()
    assert alice_payload["user_scoped"] is True
    assert [point["query"] for point in alice_payload["trend"]] == ["alice query"]

    admin_client = app_module.app.test_client()
    assert admin_client.post("/auth/login", json={"email": "admin2@example.com", "password": "AdminPass1"}).status_code == 200
    admin_all = admin_client.get("/metrics?range=all&scope=all").get_json()
    assert admin_all["user_scoped"] is False
    assert {point["query"] for point in admin_all["trend"]} == {"alice query", "bob query"}
    admin_mine = admin_client.get("/metrics?range=all&scope=mine").get_json()
    assert admin_mine["user_scoped"] is True
    assert admin_mine["trend"] == []
