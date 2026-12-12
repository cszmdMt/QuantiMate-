"""A QuantiMate API belépési pontja.

Indítás a `backend/` mappából:  uvicorn app.main:app --reload
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.infrastructure.config.settings import Settings, get_settings
from app.presentation.api.middleware.error_handler import register_error_handlers
from app.presentation.api.v1.routers import alerts, experiments, forecasts, health, journal
from app.presentation.di.container import API_VERSION, build_container
from app.presentation.web_frontend import mount_frontend

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    """Factory Method: konfigurált FastAPI alkalmazást ad (tesztben saját beállítással)."""
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.container = build_container(settings)
        yield

    app = FastAPI(title=settings.app_name, version=API_VERSION, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["*"],
    )
    register_error_handlers(app)
    app.include_router(health.router, prefix=API_PREFIX)
    app.include_router(experiments.router, prefix=API_PREFIX)
    app.include_router(journal.router, prefix=API_PREFIX)
    app.include_router(alerts.router, prefix=API_PREFIX)
    app.include_router(forecasts.router, prefix=API_PREFIX)
    if settings.frontend_dir:
        mount_frontend(app, settings.frontend_dir)  # utoljára: az API-útvonalak elsőbbséget élveznek
    return app


app = create_app()
