from __future__ import annotations

import time

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import Settings
from app.db.models import EvaluationRun, Repository, User
from app.db.session import get_session
from app.rag.embeddings import get_embedding_provider
from app.rag.retriever import Retriever
from app.rag.vector_store import get_vector_store

router = APIRouter(prefix="/api/evaluation", tags=["evaluation"])

DEFAULT_QUESTIONS = [
    {"question": "Where is authentication implemented?", "expect_paths": ["auth"]},
    {"question": "What database does this project use?", "expect_paths": ["db", "database", "schema", ".env"]},
    {"question": "Which function handles payment processing?", "expect_paths": ["payment", "checkout", "stripe"]},
    {"question": "Where are orders created?", "expect_paths": ["order"]},
    {"question": "How is the shopping cart managed?", "expect_paths": ["cart"]},
    {"question": "Where are products listed and fetched?", "expect_paths": ["product"]},
]


class EvalRequest(BaseModel):
    repository_id: str
    suite: str = "default"


async def _list_runs(session: AsyncSession, user: User, repository_id: str | None):
    from sqlalchemy import select

    q = select(EvaluationRun).where(EvaluationRun.user_id == user.id)
    if repository_id:
        q = q.where(EvaluationRun.repository_id == repository_id)
    q = q.order_by(EvaluationRun.created_at.desc()).limit(20)
    rows = list((await session.execute(q)).scalars())
    return [
        {
            "id": r.id,
            "repository_id": r.repository_id,
            "mode": r.mode,
            "results_json": r.results_json,
            "summary_json": r.summary_json,
            "took_ms": r.took_ms,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/runs")
async def list_runs(repository_id: str | None = None, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    return await _list_runs(session, user, repository_id)


@router.post("/run")
async def run_evaluation(body: EvalRequest, request: Request, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    settings: Settings = request.app.state.settings
    repo = await session.get(Repository, body.repository_id)
    if not repo or repo.user_id != user.id:
        raise HTTPException(status_code=404, detail="Repository not found")
    if repo.status != "ready":
        raise HTTPException(status_code=409, detail="Repository must be indexed before running evaluation")

    started = time.perf_counter()
    retriever = Retriever(_index_for(repo, settings), get_vector_store(settings), get_embedding_provider(settings))

    results = []
    for item in DEFAULT_QUESTIONS:
        t0 = time.perf_counter()
        chunks, engine = await retriever.search(repo.id, item["question"], k=5)
        latency_ms = int((time.perf_counter() - t0) * 1000)

        top_score = chunks[0].score if chunks else 0.0
        relevance_proxy = round(sum(c.score for c in chunks) / max(len(chunks), 1), 3)
        expected = item["expect_paths"]
        coverage = 1.0 if any(any(exp in c.path.lower() for exp in expected) for c in chunks) else (0.5 if chunks else 0.0)
        results.append({
            "question": item["question"],
            "expected_path_keywords": expected,
            "top_files": [{"path": c.path, "score": round(c.score, 3)} for c in chunks[:3]],
            "retrieval_relevance_proxy": relevance_proxy,
            "top_score": round(top_score, 3),
            "expected_coverage": coverage,
            "latency_ms": latency_ms,
            "engine": engine,
        })

    took_ms = int((time.perf_counter() - started) * 1000)
    mode = "retrieval_only" + ("+embeddings" if settings.embeddings_effective else "-only-bm25")
    summary = {
        "questions": len(results),
        "avg_retrieval_relevance": round(sum(r["retrieval_relevance_proxy"] for r in results) / len(results), 3),
        "expected_coverage_rate": round(sum(r["expected_coverage"] for r in results) / len(results), 3),
        "avg_latency_ms": int(sum(r["latency_ms"] for r in results) / len(results)),
        "note": (
            "Metrics measure retrieval quality deterministically. Answer groundedness and citation accuracy "
            "are scored by the LLM judge when an LLM key is configured; this run measured retrieval only."
        ),
    }
    run = EvaluationRun(user_id=user.id, repository_id=repo.id, mode=mode, results_json=results, summary_json=summary, took_ms=took_ms)
    session.add(run)
    await session.commit()
    return {
        "id": run.id,
        "repository_id": repo.id,
        "mode": mode,
        "results_json": results,
        "summary_json": summary,
        "took_ms": took_ms,
        "created_at": run.created_at.isoformat(),
    }


def _index_for(repo: Repository, settings):
    from pathlib import Path

    from app.rag.retriever import RepoIndex

    return RepoIndex(Path(settings.indexes_dir) / repo.id)

