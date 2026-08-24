from __future__ import annotations

from typing import Protocol, Sequence

from app.core.config import Settings


class EmbeddingProvider(Protocol):
    name: str

    async def embed_documents(self, texts: Sequence[str]) -> list[list[float]] | None: ...
    async def embed_query(self, text: str) -> list[float] | None: ...


class NullEmbeddings:
    name = "none"

    async def embed_documents(self, texts: Sequence[str]) -> list[list[float]] | None:
        return None

    async def embed_query(self, text: str) -> list[float] | None:
        return None


class OpenAIEmbeddings:
    name: str

    def __init__(self, api_key: str, model: str, base_url: str = ""):
        from openai import AsyncOpenAI

        self._client = AsyncOpenAI(api_key=api_key, base_url=base_url or None)
        self.model = model
        self.name = f"openai:{model}"

    async def _embed(self, inputs: list[str]) -> list[list[float]]:
        out: list[list[float]] = []
        batch = 96
        for i in range(0, len(inputs), batch):
            resp = await self._client.embeddings.create(model=self.model, input=inputs[i:i + batch])
            out.extend([d.embedding for d in resp.data])
        return out

    async def embed_documents(self, texts: Sequence[str]) -> list[list[float]] | None:
        if not texts:
            return []
        try:
            return await self._embed(list(texts))
        except Exception:
            return None

    async def embed_query(self, text: str) -> list[float] | None:
        try:
            res = await self._embed([text])
            return res[0]
        except Exception:
            return None


def get_embedding_provider(settings: Settings) -> EmbeddingProvider:
    effective = settings.embeddings_effective
    if not effective:
        return NullEmbeddings()
    return OpenAIEmbeddings(settings.openai_api_key, settings.embedding_model, settings.openai_base_url)
