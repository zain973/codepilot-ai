from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import asyncio

from sqlalchemy.ext.asyncio import async_sessionmaker, AsyncSession

from app.core.config import Settings
from app.db.models import Repository


def start_clone_and_index(session_factory: async_sessionmaker[AsyncSession], settings: Settings, repo: Repository, token: str = "") -> None:
    async def _work() -> None:
        target = settings.repos_dir / repo.id
        url = repo.url
        if token:
            url = repo.url.replace("https://", f"https://{token}@")
        args = ["git", "clone", "--depth", "1", "--branch", repo.branch, url, str(target)]
        if not token:
            pass
        try:
            proc = await asyncio.create_subprocess_exec(
                *args,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            _, stderr = await proc.communicate()
            ok = proc.returncode == 0
            err = stderr.decode(errors="ignore")[-400:]
        except FileNotFoundError:
            ok, err = False, "git is not available on the server"

        from app.services.indexing_service import index_now

        async with session_factory() as session:
            r = await session.get(Repository, repo.id)
            if not r:
                return
            if ok:
                r.clone_path = str(target)
                await session.commit()
            else:
                r.status = "error"
                r.description = (r.description or "") + f" [clone failed: {err}]"
                await session.commit()
                return

        try:
            await index_now(session_factory, settings, repo.id, str(target))
        except Exception as e:
            import traceback

            traceback.print_exc()
            async with session_factory() as session:
                r = await session.get(Repository, repo.id)
                if r:
                    r.status = "error"
                    r.overview_json = {"error": str(e)[:300]}
                    await session.commit()

    asyncio.get_running_loop().create_task(_work())
