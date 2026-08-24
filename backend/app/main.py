from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.gzip import GZipMiddleware

from app.api import auth, changesets, chat, conversations, evaluation, health, repositories, search, tasks
from app.core.config import Settings, get_settings
from app.core.errors import DomainError
from app.core.security import decode_access_token
from app.core.rate_limit import RateLimitMiddleware
from app.db.session import init_db, make_engine, make_session_factory

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logger = logging.getLogger("codepilot")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    settings.ensure_dirs()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        await init_db(app.state.engine)
        if app.state.settings.demo_mode:
            from app.services.seed_service import ensure_demo_workspace

            try:
                logger.info("Seeding demo workspace (ShopFlow)...")
                await ensure_demo_workspace(app.state.session_factory, app.state.settings)
            except Exception:
                logger.exception("Demo seeding failed")
        yield

    app = FastAPI(title=settings.app_name, version=settings.version, lifespan=lifespan)

    engine = make_engine(settings)
    app.state.engine = engine
    app.state.settings = settings
    app.state.session_factory = make_session_factory(engine)

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(repositories.router)
    app.include_router(conversations.router)
    app.include_router(chat.router)
    app.include_router(search.router)
    app.include_router(changesets.router)
    app.include_router(tasks.router)
    app.include_router(evaluation.router)

    origins = ["http://localhost:3000", "http://127.0.0.1:3000"]
    app.add_middleware(RateLimitMiddleware, general_limit=settings.rate_limit_general_per_min, agent_limit=settings.rate_limit_agent_per_min)
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    register_auth_middleware(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.exception_handler(DomainError)
    async def domain_error_handler(request: Request, exc: DomainError):
        return JSONResponse({"error": exc.message}, status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def unhandled_error_handler(request: Request, exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse({"error": "Something went wrong on our side. Please try again."}, status_code=500)

    return app


def register_auth_middleware(app: FastAPI) -> None:
    from starlette.middleware.base import BaseHTTPMiddleware

    class AuthMiddleware(BaseHTTPMiddleware):
        OPEN_PREFIXES = ("/api/auth/", "/health")

        async def dispatch(self, request, call_next):
            if request.method == "OPTIONS":
                return await call_next(request)
            path = request.url.path
            token_value = request.cookies.get("cp_session")
            if not token_value:
                header = request.headers.get("Authorization", "")
                if header.lower().startswith("bearer "):
                    token_value = header[7:]
            user = None
            if token_value:
                from sqlalchemy import select

                try:
                    user_id = decode_access_token(token_value, app.state.settings)
                    async with app.state.session_factory() as session:
                        user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
                except Exception:
                    user = None
            request.state.user = user
            is_open = any(path.startswith(p) for p in self.OPEN_PREFIXES) or not path.startswith("/api")
            if user is None and not is_open:
                return JSONResponse({"error": "Authentication required"}, status_code=401)
            return await call_next(request)

    app.add_middleware(AuthMiddleware)





from app.db.models import User  # noqa: E402


app = create_app()



