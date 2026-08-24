from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import Settings
from app.core.security import create_access_token, hash_password, verify_password
from app.db.models import User
from app.db.session import get_session
from app.schemas.common import LoginIn, RegisterIn, TokenOut, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])

COOKIE_NAME = "cp_session"


def _set_cookie(response, token: str, settings: Settings) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=60 * 60 * 24 * 7,
        path="/",
    )


def _issue(user: User, settings: Settings) -> JSONResponse:
    token = create_access_token(user.id, settings)
    response = JSONResponse(TokenOut(user=UserOut.model_validate(user)).model_dump(mode="json"))
    _set_cookie(response, token, settings)
    return response


@router.post("/register", response_model=TokenOut)
async def register(body: RegisterIn, request: Request, session: AsyncSession = Depends(get_session)):
    settings: Settings = request.app.state.settings
    existing = (await session.execute(select(User).where(User.email == body.email.lower()))).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(email=body.email.lower(), name=body.name, hashed_password=hash_password(body.password))
    session.add(user)
    try:
        await session.commit()
    except IntegrityError:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    return _issue(user, settings)


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, request: Request, session: AsyncSession = Depends(get_session)):
    settings: Settings = request.app.state.settings
    user = (await session.execute(select(User).where(User.email == body.email.lower()))).scalar_one_or_none()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return _issue(user, settings)


@router.post("/demo", response_model=TokenOut)
async def demo_login(request: Request, session: AsyncSession = Depends(get_session)):
    settings: Settings = request.app.state.settings
    if not settings.demo_mode:
        raise HTTPException(status_code=404, detail="Demo mode is disabled")
    user = (await session.execute(select(User).where(User.email == settings.demo_email))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=503, detail="Demo workspace is still initializing — try again in a moment")
    return _issue(user, settings)


@router.post("/logout")
async def logout():
    response = JSONResponse({"ok": True})
    response.delete_cookie(COOKIE_NAME, path="/")
    return response


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return user
