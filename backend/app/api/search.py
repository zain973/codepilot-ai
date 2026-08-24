from __future__ import annotations

import time

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import Settings
from app.db.models import Repository, User
from app.db.session import get_session
from app.rag.embeddings import get_embedding_provider
from app.rag.retriever import Retriever
from app.rag.vector_store import get_vector_store
from app.schemas.common import SearchRequest, SearchResponse, SearchResultItem

router = APIRouter(prefix="/api/search", tags=["search"])


@router.post("", response_model=SearchResponse)
async def search(body: SearchRequest, request: Request, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    started = time.perf_counter()
    settings: Settings = request.app.state.settings
    repo = await session.get(Repository, body.repository_id)
    if not repo or repo.user_id != user.id:
        raise HTTPException(status_code=404, detail="Repository not found")
    if repo.status != "ready":
        raise HTTPException(status_code=409, detail=f"Repository is not indexed yet (status: {repo.status})")

    retriever = Retriever(
        _index_for(repo, settings),
        get_vector_store(settings),
        get_embedding_provider(settings),
    )
    chunks, engine = await retriever.search(repo.id, body.query, k=body.k)
    took_ms = int((time.perf_counter() - started) * 1000)
    results = [
        SearchResultItem(
            path=c.path,
            language=c.language,
            start_line=c.start_line,
            end_line=c.end_line,
            symbols=c.symbols[:6],
            snippet=c.content[:1200],
            score=round(c.score, 3),
        )
        for c in chunks
    ]
    return SearchResponse(results=results, engine=engine, took_ms=took_ms)


def _index_for(repo: Repository, settings):
    from pathlib import Path

    from app.rag.retriever import RepoIndex

    return RepoIndex(Path(settings.indexes_dir) / repo.id)



