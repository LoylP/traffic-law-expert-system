"""DELETE /history/sessions* on a temporary database (no models, no network)."""

import asyncio
import json

import pytest

from src.api import app as api
from src.db.history_store import QueryHistoryDB


def call(method: str, path: str) -> tuple[int, dict]:
    """One request through the ASGI app, without the startup (lifespan) step."""
    messages: list[dict] = []
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "",
        "query_string": b"",
        "headers": [],
        "client": ("test", 0),
        "server": ("test", 80),
    }

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    asyncio.run(api.app(scope, receive, send))
    status = next(m["status"] for m in messages if m["type"] == "http.response.start")
    body = b"".join(m.get("body", b"") for m in messages if m["type"] == "http.response.body")
    return status, json.loads(body)


@pytest.fixture
def db(tmp_path):
    store = QueryHistoryDB(tmp_path / "history.db")
    for session_id in ("s1", "s1", "s2"):
        store.insert_history("consult", "câu hỏi", None, 1, [{"session_id": session_id}])
    store.insert_history("hybrid", "tra cứu", None, 5, [{"session_id": "s1"}])
    store.insert_history("llm", "tra cứu", None, 0, [])
    api.app.state.history_db = store
    yield store
    del api.app.state.history_db


def kinds(store: QueryHistoryDB) -> list[tuple[str, str | None]]:
    return sorted(
        (item["api_type"], item["results"][0]["session_id"] if item["results"] else None)
        for item in store.get_history(limit=100)
    )


@pytest.mark.parametrize("value", [None, "false", "0", ""])
@pytest.mark.parametrize("path", ["/history/sessions", "/history/sessions/s1"])
def test_delete_forbidden_unless_enabled(db, monkeypatch, value, path):
    if value is None:
        monkeypatch.delenv("ALLOW_HISTORY_DELETE", raising=False)
    else:
        monkeypatch.setenv("ALLOW_HISTORY_DELETE", value)
    before = kinds(db)

    status, _ = call("DELETE", path)

    assert status == 403
    assert kinds(db) == before


@pytest.mark.parametrize("value", ["false", "true"])
def test_config_reports_switch(monkeypatch, value):
    monkeypatch.setenv("ALLOW_HISTORY_DELETE", value)
    assert call("GET", "/config") == (200, {"allow_history_delete": value == "true"})


def test_delete_one_session(db, monkeypatch):
    monkeypatch.setenv("ALLOW_HISTORY_DELETE", "true")

    assert call("DELETE", "/history/sessions/s1") == (200, {"success": True, "deleted": 2})
    assert kinds(db) == [("consult", "s2"), ("hybrid", "s1"), ("llm", None)]
    # Repeating the request is harmless.
    assert call("DELETE", "/history/sessions/s1") == (200, {"success": True, "deleted": 0})


def test_delete_all_sessions_keeps_search_records(db, monkeypatch):
    monkeypatch.setenv("ALLOW_HISTORY_DELETE", "true")

    assert call("DELETE", "/history/sessions") == (200, {"success": True, "deleted": 3})
    assert kinds(db) == [("hybrid", "s1"), ("llm", None)]
