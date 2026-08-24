from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
async def health():
    settings = get_settings()
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.version,
        "environment": settings.environment,
        "providers": {
            "llm": _llm_label(settings),
            "embeddings": settings.embeddings_effective or "bm25-only (no embedding provider configured)",
            "vector_store": "qdrant" if settings.qdrant_url else "local",
            "github_token": bool(settings.github_token),
        },
        "demo_mode": settings.demo_mode,
    }


def _llm_label(s) -> str:
    if s.openai_api_key:
        return f"openai-compatible:{s.openai_model}"
    if s.anthropic_api_key:
        return f"anthropic:{s.anthropic_model}"
    return "not-configured"
