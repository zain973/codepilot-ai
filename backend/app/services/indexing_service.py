from __future__ import annotations

import asyncio
import time
import traceback
from pathlib import Path
from typing import Awaitable, Callable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.errors import NotFoundError
from app.db.models import Repository, Task
from app.rag.embeddings import get_embedding_provider
from app.rag.indexer import Indexer
from app.rag.vector_store import get_vector_store
from app.services.overview_service import build_overview


class TaskManager:
    def __init__(self) -> None:
        self._running: set[str] = set()

    def is_running(self, repo_id: str, kind: str = "index") -> bool:
        return f"{repo_id}:{kind}" in self._running


TASK_MANAGER = TaskManager()


async def _run_indexing(session_factory: async_sessionmaker[AsyncSession], settings: Settings, task_id: str, repo_id: str) -> None:
    started = time.perf_counter()
    try:
        async with session_factory() as session:
            repo = (await session.execute(select(Repository).where(Repository.id == repo_id))).scalar_one_or_none()
            if not repo:
                raise NotFoundError("Repository not found")
            task = await session.get(Task, task_id)
            if task:
                task.status = "running"
                task.stage = "Discovering files"
                task.progress = 5
                await session.commit()

        async def progress(pct: float) -> None:
            async with session_factory() as s:
                t = await s.get(Task, task_id)
                if t:
                    t.progress = min(round(pct, 1), 95.0)
                    await s.commit()

        vectors = get_vector_store(settings)
        embeddings = get_embedding_provider(settings)
        indexer = Indexer(settings, vectors, embeddings)
        stats = await indexer.index_repository(repo_id, repo.clone_path, progress=progress)

        if progress:
            await progress(90)
        overview = build_overview(repo.clone_path, {
            "description": repo.description,
            "language": repo.primary_language,
            "stars": repo.overview_json.get("stars", 0),
        })

        async with session_factory() as session:
            r = await session.get(Repository, repo_id)
            t = await session.get(Task, task_id)
            if r:
                first_lang = next(iter(stats["languages"]), "")
                r.status = "ready"
                from app.rag.indexer import discover_files

                r.file_count = len(discover_files(Path(r.clone_path)))
                r.size_bytes = stats["total_source_bytes"]
                r.languages_json = stats["languages"]
                r.primary_language = {"typescript": "TypeScript", "javascript": "JavaScript", "python": "Python"}.get(first_lang, first_lang.title())
                r.overview_json = overview
                from datetime import datetime, timezone

                r.last_indexed_at = datetime.now(timezone.utc)
            if t:
                t.status = "completed"
                t.progress = 100.0
                t.stage = "Ready"
                t.result_json = {**stats, "took_ms": int((time.perf_counter() - started) * 1000)}
            await session.commit()
    except Exception as e:
        traceback.print_exc()
        async with session_factory() as session:
            t = await session.get(Task, task_id)
            r = await session.get(Repository, repo_id)
            if t:
                t.status = "failed"
                t.error = f"{e.__class__.__name__}: {e}"
            if r:
                r.status = "error"
            await session.commit()
    finally:
        TASK_MANAGER._running.discard(f"{repo_id}:index")


def start_indexing(
    session_factory: async_sessionmaker[AsyncSession],
    settings: Settings,
    user_id: str,
    repo: Repository,
    force: bool = False,
) -> Task:
    key = f"{repo.id}:index"
    if key in TASK_MANAGER._running:
        raise RuntimeError("indexing_already_running")
    task = Task(user_id=user_id, repository_id=repo.id, type="index", title=f"Index {repo.name}", status="queued")

    async def _launch() -> None:
        async with session_factory() as session:
            session.add(task)
            await session.commit()
        TASK_MANAGER._running.add(key)
        await _run_indexing(session_factory, settings, task.id, repo.id)

    asyncio.get_running_loop().create_task(_launch())
    return task


async def index_now(
    session_factory: async_sessionmaker[AsyncSession],
    settings: Settings,
    repo_id: str,
    clone_path: str,
) -> dict:
    vectors = get_vector_store(settings)
    embeddings = get_embedding_provider(settings)
    indexer = Indexer(settings, vectors, embeddings)
    stats = await indexer.index_repository(repo_id, clone_path)
    overview = build_overview(clone_path, {})
    async with session_factory() as session:
        r = await session.get(Repository, repo_id)
        if r:
            first_lang = next(iter(stats["languages"]), "")
            r.status = "ready"
            from app.rag.indexer import discover_files

            r.file_count = len(discover_files(Path(r.clone_path)))
            r.size_bytes = stats["total_source_bytes"]
            r.languages_json = stats["languages"]
            r.primary_language = {"typescript": "TypeScript", "javascript": "JavaScript", "python": "Python"}.get(first_lang, first_lang.title())
            r.overview_json = overview
            from datetime import datetime, timezone

            r.last_indexed_at = datetime.now(timezone.utc)
            await session.commit()
    return stats
