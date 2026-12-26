"""MongoDB connection management and index setup."""

from __future__ import annotations

import logging
from typing import Optional

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import get_settings

logger = logging.getLogger(__name__)


class MongoManager:
    """Manages PyMongo client lifecycle and collection access."""

    def __init__(self) -> None:
        self._client: Optional[MongoClient] = None
        self._db: Optional[Database] = None

    def connect(self) -> Database:
        """Initialize MongoClient and ensure required indexes."""
        if self._client is not None and self._db is not None:
            return self._db

        settings = get_settings()
        self._client = MongoClient(
            settings.MONGODB_URI,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
        )
        self._db = self._client[settings.MONGODB_DB_NAME]
        self.ensure_indexes()
        return self._db

    def get_db(self) -> Database:
        """Return active Database instance, connecting lazily if needed."""
        if self._db is None:
            return self.connect()
        return self._db

    def get_logs_collection(self) -> Collection:
        """Return the primary call_logs collection."""
        settings = get_settings()
        return self.get_db()[settings.MONGODB_COLLECTION]

    def get_settings_collection(self) -> Collection:
        """Return the runtime app_settings collection."""
        return self.get_db()["app_settings"]

    def ensure_indexes(self) -> None:
        """Create indexes on call_logs for fast filtering and analytics."""
        if self._db is None:
            return
        settings = get_settings()
        collection = self._db[settings.MONGODB_COLLECTION]
        try:
            collection.create_index(
                [("request_id", ASCENDING)],
                unique=True,
                partialFilterExpression={"request_id": {"$type": "string"}},
                name="idx_request_id_unique",
            )
            collection.create_index([("timestamp", DESCENDING)], name="idx_timestamp_desc")
            collection.create_index([("provider", ASCENDING)], name="idx_provider")
            collection.create_index([("status", ASCENDING)], name="idx_status")
            collection.create_index(
                [("provider", ASCENDING), ("timestamp", DESCENDING)],
                name="idx_provider_timestamp",
            )
            collection.create_index(
                [("status", ASCENDING), ("timestamp", DESCENDING)],
                name="idx_status_timestamp",
            )
            logger.info("Verified MongoDB indexes on %s.%s", settings.MONGODB_DB_NAME, settings.MONGODB_COLLECTION)
        except PyMongoError as exc:
            logger.warning("Failed to create MongoDB indexes during init: %s", exc)

    def ping(self) -> tuple[bool, Optional[str]]:
        """Check MongoDB reachability."""
        try:
            db = self.get_db()
            db.command("ping")
            return True, None
        except PyMongoError as exc:
            return False, str(exc)

    def close(self) -> None:
        """Close the MongoClient cleanly."""
        if self._client is not None:
            self._client.close()
            self._client = None
            self._db = None


mongo_manager = MongoManager()


def get_logs_collection() -> Collection:
    """FastAPI dependency helper returning call_logs collection."""
    return mongo_manager.get_logs_collection()
