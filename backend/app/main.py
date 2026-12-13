"""A QuantiMate API belépési pontja.

Indítás a `backend/` mappából:  uvicorn app.main:app --reload
"""

from contextlib import asynccontextmanager
import os
from pathlib import Path
import secrets

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.infrastructure.config.paths import BUNDLE_ROOT, is_frozen
from app.infrastructure.config.settings import Settings, get_settings
from app.presentation.api.middleware.error_handler import register_error_handlers
from app.presentation.api.v1.routers import alerts, experiments, forecasts, health, journal, news_context
from app.presentation.di.container import API_VERSION, build_container
from app.presentation.web_frontend import mount_frontend

API_PREFIX = "/api/v1"
SESSION_COOKIE = "qm_session"
SESSION_HEADER = "x-qm-token"
PUBLIC_API_PATHS = {f"{API_PREFIX}/health"}


def create_app(
    settings: Settings | None = None,
    *,
    hardened: bool | None = None,
    session_token: str | None = None,
    frontend_pak: Path | None = None,
    pak_key: bytes | None = None,
) -> FastAPI:
    """Factory Method: konfigurált FastAPI alkalmazást ad (tesztben saját beállítással)."""
    settings = settings or get_settings()
    is_hardened = is_frozen() if hardened is None else hardened

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.container = build_container(settings)
        yield

    doc_kwargs = {"docs_url": None, "redoc_url": None, "openapi_url": None} if is_hardened else {}
    app = FastAPI(title=settings.app_name, version=API_VERSION, lifespan=lifespan, **doc_kwargs)

    if is_hardened:
        token = session_token or os.environ.get("QM_SESSION_TOKEN") or secrets.token_urlsafe(32)
        app.state.session_token = token
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

        @app.middleware("http")
        async def require_local_session(request: Request, call_next):
            path = request.url.path
            if (path == API_PREFIX or path.startswith(f"{API_PREFIX}/")) and path not in PUBLIC_API_PATHS:
                supplied = request.headers.get(SESSION_HEADER) or request.cookies.get(SESSION_COOKIE) or ""
                if not secrets.compare_digest(supplied, token):
                    return JSONResponse(
                        status_code=401,
                        content={"error": {"code": "unauthorized", "message": "Hiányzó vagy érvénytelen munkamenet-token."}},
                    )
            return await call_next(request)

        @app.get("/__auth", include_in_schema=False)
        def establish_session(t: str = ""):
            if not secrets.compare_digest(t, token):
                return JSONResponse(
                    status_code=401,
                    content={"error": {"code": "unauthorized", "message": "Érvénytelen indítási token."}},
                )
            response = RedirectResponse(url="/", status_code=302)
            response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="strict", path="/")
            return response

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
    app.include_router(news_context.router, prefix=API_PREFIX)

    env_pak = os.environ.get("QM_FRONTEND_PAK")
    pak = frontend_pak or (Path(env_pak) if env_pak else (BUNDLE_ROOT / "frontend.pak" if is_hardened else None))
    if (pak is not None and pak.is_file()) or settings.frontend_dir:
        mount_frontend(app, settings.frontend_dir, pak_file=pak, pak_key=pak_key, block_docs=is_hardened)
    return app


app = create_app()
