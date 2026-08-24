from __future__ import annotations

import gzip
import json
from dataclasses import dataclass, field
from pathlib import Path

from app.rag.bm25 import BM25Index
from app.rag.embeddings import EmbeddingProvider
from app.rag.vector_store import VectorStore, normalize_scores


@dataclass
class RetrievedChunk:
    id: str
    path: str
    language: str
    start_line: int
    end_line: int
    content: str
    symbols: list[str]
    score: float
    sources: list[str] = field(default_factory=list)


class RepoIndex:
    def __init__(self, index_dir: Path):
        self.index_dir = index_dir

    def exists(self) -> bool:
        return (self.index_dir / "chunks.json").exists()

    def load_chunks(self) -> dict[str, dict]:
        p = self.index_dir / "chunks.json"
        if not p.exists():
            return {}
        return json.loads(p.read_text(encoding="utf-8"))

    def save_chunks(self, chunks: dict[str, dict]) -> None:
        self.index_dir.mkdir(parents=True, exist_ok=True)
        (self.index_dir / "chunks.json").write_text(json.dumps(chunks), encoding="utf-8")

    def load_bm25(self) -> BM25Index | None:
        p = self.index_dir / "bm25.json.gz"
        if not p.exists():
            return None
        with gzip.open(p, "rt", encoding="utf-8") as f:
            return BM25Index.from_state(json.load(f))

    def save_bm25(self, idx: BM25Index) -> None:
        self.index_dir.mkdir(parents=True, exist_ok=True)
        with gzip.open(self.index_dir / "bm25.json.gz", "wt", encoding="utf-8") as f:
            json.dump(idx.to_state(), f)

    def load_manifest(self) -> dict:
        p = self.index_dir / "manifest.json"
        if not p.exists():
            return {}
        return json.loads(p.read_text(encoding="utf-8"))

    def save_manifest(self, m: dict) -> None:
        self.index_dir.mkdir(parents=True, exist_ok=True)
        (self.index_dir / "manifest.json").write_text(json.dumps(m), encoding="utf-8")


class Retriever:
    def __init__(self, index: RepoIndex, vectors: VectorStore, embeddings: EmbeddingProvider):
        self.index = index
        self.vectors = vectors
        self.embeddings = embeddings

    async def search(
        self,
        repo_id: str,
        query: str,
        k: int = 8,
        path_filter: str | None = None,
        language_filter: str | None = None,
    ) -> tuple[list[RetrievedChunk], str]:
        chunks = self.index.load_chunks()
        if not chunks:
            return [], "empty"
        engines: list[str] = []
        combined: dict[str, float] = {}

        bm25 = self.index.load_bm25()
        if bm25:
            hits = bm25.search(query, k=max(k * 4, 24))
            norm = normalize_scores([(i, s) for i, s in hits])
            for cid, s in norm:
                combined[cid] = combined.get(cid, 0.0) + 0.62 * s
            engines.append("bm25")

        qv = await self.embeddings.embed_query(query)
        if qv is not None:
            vec_hits = await self.vectors.search("chunks", qv, k=max(k * 3, 18), repo_id=repo_id)
            norm_v = normalize_scores([(i, s) for i, s, _ in vec_hits])
            meta_by_id = {cid: c for cid, c in vec_hits}
            for cid, s in norm_v:
                combined[cid] = combined.get(cid, 0.0) + 0.38 * s
                _ = meta_by_id
            engines.append(f"vector:{self.embeddings.name}")

        if not combined:
            return [], "|".join(engines) or "none"

        q_lower = query.lower()
        results: list[RetrievedChunk] = []
        for cid, score in combined.items():
            ch = chunks.get(cid)
            if not ch:
                continue
            meta = ch["meta"]
            if path_filter and path_filter.lower() not in meta["path"].lower():
                continue
            if language_filter and meta.get("language") != language_filter:
                continue
            boosted = score
            sym_blob = " ".join(meta.get("symbols", [])).lower()
            for word in q_lower.split():
                if len(word) > 2 and any(word in s.lower() for s in meta.get("symbols", [])):
                    boosted *= 1.12
                    break
                if len(word) > 3 and word in meta["path"].lower():
                    boosted *= 1.06
                    break
            _ = sym_blob
            results.append(RetrievedChunk(
                id=cid,
                path=meta["path"],
                language=meta["language"],
                start_line=meta["start_line"],
                end_line=meta["end_line"],
                content=ch["content"],
                symbols=meta.get("symbols", []),
                score=min(boosted, 1.0),
            ))
        results.sort(key=lambda r: r.score, reverse=True)
        top = results[:k]
        engine = "+".join(engines) if engines else "bm25-only"
        _ = engine
        label = "hybrid" if len(engines) > 1 else ("vector" if any(e.startswith("vector") for e in engines) else "bm25")
        return top, label

    async def keyword_search(self, repo_id: str, query: str, k: int = 12) -> list[RetrievedChunk]:
        results, _ = await self.search(repo_id, query, k=k)
        seen_paths: set[tuple[str, int]] = set()
        deduped: list[RetrievedChunk] = []
        for r in results:
            key = (r.path, r.start_line)
            if key in seen_paths:
                continue
            seen_paths.add(key)
            deduped.append(r)
        return deduped


def build_context_block(chunks: list[RetrievedChunk], max_chars: int = 14_000) -> str:
    parts: list[str] = []
    used = 0
    for c in chunks:
        block = (
            f"[{c.path}:{c.start_line}-{c.end_line}]\n"
            f"```{c.language}\n{c.content}\n```"
        )
        if used + len(block) > max_chars:
            break
        parts.append(block)
        used += len(block)
    return "\n\n".join(parts)
