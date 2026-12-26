"""Pytest fixtures and test database isolation."""

from __future__ import annotations

import os
from typing import Generator

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import mongo_manager


@pytest.fixture()
def isolated_test_db(monkeypatch) -> Generator:
    """Point backend at an isolated MongoDB test database and drop it after each test."""
    test_db_name = "llm_monitoring_test"
    monkeypatch.setenv("MONGODB_DB_NAME", test_db_name)
    get_settings.cache_clear()
    mongo_manager.close()
    db = mongo_manager.connect()
    db[get_settings().MONGODB_COLLECTION].delete_many({})
    db["app_settings"].delete_many({})

    yield db

    try:
        client = mongo_manager._client or mongo_manager.connect().client
        client.drop_database(test_db_name)
    finally:
        mongo_manager.close()
        get_settings.cache_clear()


@pytest.fixture()
def api_client(isolated_test_db) -> Generator[TestClient, None, None]:
    """FastAPI TestClient backed by isolated_test_db."""
    from app.main import app

    with TestClient(app) as client:
        yield client
