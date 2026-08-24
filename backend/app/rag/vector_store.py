from __future__ import annotations

import gzip
import json
import math
from pathlib import Path
from typing import Any, Protocol

from app.core.errors import ConfigError


class VectorStore(Protocol):
    name: str

    async def upsert(self, collection: str, ids: list[str], vectors: list[list[float]], metas: list[dict]) -> None: ...
    async def search(self, collection: str, query_vector: list[float], k: int, repo_id: str) -> list[tuple[str, float, dict]]: ...
    async def delete_repo(self, collection: str, repo_id: str) -> None: ...


class LocalVectorStore:
    name = "local"

    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, collection: str) -> Path:
        return self.root / f"{collection}.json.gz"

    def _load(self, collection: str) -> dict[str, dict]:
        p = self._path(collection)
        if not p.exists():
            return {}
        with gzip.open(p, "rt", encoding="utf-8") as f:
            return json.load(f)

    def _save(self, collection: str, data: dict[str, dict]) -> None:
        tmp = self._path(collection).with_suffix(".tmp")
        with gzip.open(tmp, "wt", encoding="utf-8") as f:
            json.dump(data, f)
        tmp.replace(self._path(collection))

    async def upsert(self, collection: str, ids: list[str], vectors: list[list[float]], metas: list[dict]) -> None:
        data = self._load(collection)
        for i, vid in enumerate(ids):
            data[vid] = {"vector": vectors[i], "meta": metas[i]}
        self._save(collection, data)

    async def search(self, collection: str, query_vector: list[float], k: int, repo_id: str) -> list[tuple[str, float, dict]]:
        data = self._load(collection)
        q = query_vector
        qnorm = math.sqrt(sum(x * x for x in q)) or 1.0
        scored: list[tuple[str, float]] = []
        for pid, entry in data.items():
            meta = entry["meta"]
            if meta.get("repo_id") != repo_id:
                continue
            v = entry["vector"]
            num = sum(a * b for a, b in zip(q, v))
            vnorm = math.sqrt(sum(x * x for x in v)) or 1.0
            scored.append((pid, num / (qnorm * vnorm)))
        scored.sort(key=lambda x: x[1], reverse=True)
        return [(pid, s, data[pid]["meta"]) for pid, s in scored[:k]]

    async def delete_repo(self, collection: str, repo_id: str) -> None:
        data = self._load(collection)
        keep = {k: v for k, v in data.items() if v["meta"].get("repo_id") != repo_id}
        self._save(collection, keep)


class QdrantVectorStore:
    name = "qdrant"

    def __init__(self, url: str, api_key: str, prefix: str):
        from qdrant_client import AsyncQdrantClient, models

        self.models = models
        self.client = AsyncQdrantClient(url=url, api_key=api_key or None, timeout=30)
        self.prefix = prefix

    async def _ensure(self, collection: str, size: int) -> str:
        name = f"{self.prefix}_{collection}"
        if not await self.client.collection_exists(name):
            await self.client.create_collection(
                collection_name=name,
                vectors_config=self.models.VectorParams(size=size, distance=self.models.Distance.COSINE),
            )
        return name

    async def upsert(self, collection: str, ids: list[str], vectors: list[list[float]], metas: list[dict]) -> None:
        name = await self._ensure(collection, len(vectors[0]))
        points = [
            self.models.PointStruct(id=_uuid_from(cid), vector=vectors[i], payload={**metas[i], "cid": cid})
            for i, cid in enumerate(ids)
        ]
        await self.client.upsert(collection_name=name, points=points, wait=True)

    async def search(self, collection: str, query_vector: list[float], k: int, repo_id: str) -> list[tuple[str, float, dict]]:
        name = f"{self.prefix}_{collection}"
        if not await self.client.collection_exists(name):
            return []
        flt = self.models.Filter(must=[self.models.FieldCondition(key="repo_id", match=self.models.MatchValue(value=repo_id))])
        res = await self.client.query_points(collection_name=name, query=query_vector, limit=k, query_filter=flt, with_payload=True)
        return [(p.payload.get("cid", ""), p.score, {**p.payload}) for p in res.points]

    async def delete_repo(self, collection: str, repo_id: str) -> None:
        name = f"{self.prefix}_{collection}"
        if not await self.client.collection_exists(name):
            return
        flt = self.models.Filter(must=[self.models.FieldCondition(key="repo_id", match=self.models.MatchValue(value=repo_id))])
        await self.client.delete(collection_name=name, points_selector=self.models.FilterSelector(filter=flt))


def get_vector_store(settings: Settings) -> VectorStore:
    if settings.qdrant_url:
        try:
            return QdrantVectorStore(settings.qdrant_url, settings.qdrant_api_key, settings.qdrant_collection_prefix)
        except Exception as e:
            raise ConfigError(f"Failed to connect to Qdrant at {settings.qdrant_url}: {e}") from e
    return LocalVectorStore(settings.indexes_dir / "vectors")


def _uuid_from(cid: str) -> Any:
    import uuid

    return uuid.uuid5(uuid.NAMESPACE_URL, cid)


def cosine(a: list[float], b: list[float]) -> float:
    num = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(x * x for x in b)) or 1.0
    return num / (na * nb)


def normalize_scores(pairs: list[tuple[str, float]]) -> list[tuple[str, float]]:
    if not pairs:
        return []
    scores = [s for _, s in pairs]
    lo, hi = min(scores), max(scores)
    if hi - lo < 1e-9:
        return [(i, 1.0) for i, _ in pairs]
    return [(i, (s - lo) / (hi - lo)) for i, s in pairs]
