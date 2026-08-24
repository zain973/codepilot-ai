from __future__ import annotations

from fastapi import Depends, HTTPException, Request
from fastapi.security.utils import get_authorization_scheme_param

from app.core.security import AuthError, decode_access_token
from app.db.models import User


async def get_current_user(request: Request) -> User:
    user = getattr(request.state, "user", None)
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


def auth_token_from_request(request: Request) -> str | None:
    cookie = request.cookies.get("cp_session")
    if cookie:
        return cookie
    authorization = request.headers.get("Authorization")
    scheme, param = get_authorization_scheme_param(authorization)
    if scheme.lower() == "bearer":
        return param
    return None


def register_auth_middleware(app) -> None:
    from starlette.middleware.base import BaseHTTPMiddleware

    class AuthMiddleware(BaseHTTPMiddleware):
        OPEN_PATHS = {"/health", "/openapi.json", "/docs", "/redoc", "/docs/oauth2-redirect"}

        async def dispatch(self, request, call_next):
            path = request.url.path
            if path in self.OPEN_PATHS or not path.startswith("/api"):
                request.state.user = None
                return await call_next(request)

            token = auth_token_from_request(request)
            db = request.app.state.session_factory
            if token:
                try:
                    user_id = decode_access_token(token, request.app.state.settings)
                    from sqlalchemy import select

                    async with db() as session:
                        user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
                        request.state.user = user
                except (AuthError, Exception):
                    request.state.user = None
            else:
                request.state.user = None

            if request.state.user is None and not (
                path.startswith("/api/auth")
            ):
                from fastapi.responses import JSONResponse

                return JSONResponse({"error": "Authentication required"}, status_code=401)
            return await call_next(request)

    app.add_middleware(AuthMiddleware)
