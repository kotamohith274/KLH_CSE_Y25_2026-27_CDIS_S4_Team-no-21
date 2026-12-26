"""FastAPI application entrypoint for CloudLLM Monitor."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.database import mongo_manager
from app.routes import analytics, health, logs, playground, settings as settings_routes
from app.services.monitoring.logger import configure_logging

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize MongoDB connection on startup and close cleanly on shutdown."""
    try:
        mongo_manager.connect()
        logger.info("MongoDB initialization complete.")
    except Exception as exc:
        logger.warning("MongoDB connection deferred or unavailable on startup: %s", exc)
    yield
    mongo_manager.close()


app_settings = get_settings()

app = FastAPI(
    title=app_settings.APP_NAME,
    description="Cloud-Based Generative AI Monitoring, Observability and Cost Optimization Platform",
    version=app_settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(playground.router)
app.include_router(analytics.router)
app.include_router(logs.router)
app.include_router(settings_routes.router)


@app.get("/")
def root():
    """Root metadata endpoint or SPA entrypoint when bundled with static assets."""
    static_index = Path(__file__).resolve().parent.parent / "static" / "index.html"
    if static_index.exists():
        return FileResponse(static_index)
    return {
        "service": app_settings.APP_NAME,
        "version": app_settings.APP_VERSION,
        "docs_url": "/docs",
        "health_url": "/api/health",
    }


_static_dir = Path(__file__).resolve().parent.parent / "static"
if _static_dir.exists():
    _assets_dir = _static_dir / "assets"
    if _assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        if full_path.startswith("api"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        return FileResponse(_static_dir / "index.html")
