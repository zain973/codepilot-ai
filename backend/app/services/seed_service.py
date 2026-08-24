from __future__ import annotations

import shutil
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.security import hash_password
from app.db.models import Repository, User
from app.services.indexing_service import index_now

DEMO_REPO_SOURCE = Path(__file__).resolve().parent.parent / "demo_repos" / "shopflow"


async def ensure_demo_workspace(session_factory: async_sessionmaker[AsyncSession], settings: Settings) -> None:
    async with session_factory() as session:
        existing = (await session.execute(select(User).where(User.email == settings.demo_email))).scalar_one_or_none()
        if not existing:
            user = User(email=settings.demo_email, name="Demo Engineer", hashed_password=hash_password(settings.demo_password), is_demo=True)
            session.add(user)
            await session.commit()
        demo_repo = (
            await session.execute(
                select(Repository).where(Repository.is_demo.is_(True)).limit(1)
            )
        ).scalar_one_or_none()

    if demo_repo:
        return
    async with session_factory() as session:
        user = (await session.execute(select(User).where(User.email == settings.demo_email))).scalar_one()
        repo = Repository(
            user_id=user.id,
            provider="demo",
            owner="codepilot",
            name="ShopFlow",
            url="https://github.com/codepilot-demo/shopflow",
            branch="main",
            status="connected",
            description="Demo full-stack e-commerce application bundled with CodePilot AI",
            is_demo=True,
        )
        session.add(repo)
        await session.commit()

        target = settings.repos_dir / f"demo-{repo.id}"
        if DEMO_REPO_SOURCE.exists():
            shutil.copytree(DEMO_REPO_SOURCE, target)
        else:
            target.mkdir(parents=True, exist_ok=True)
        repo.clone_path = str(target)
        await session.commit()
        repo_id, clone_path = repo.id, str(target)

    try:
        await index_now(session_factory, settings, repo_id, clone_path)
    except Exception:
        import traceback

        traceback.print_exc()
