from __future__ import annotations

import hashlib
import os
from collections import Counter
from pathlib import Path

from app.core.config import Settings
from app.rag.chunker import chunk_file, embed_text_for_index
from app.rag.embeddings import EmbeddingProvider, NullEmbeddings
from app.rag.languages import IGNORE_DIRS, detect_language, is_binary_ext
from app.rag.retriever import RepoIndex
from app.rag.vector_store import VectorStore


def discover_files(root: Path) -> list[Path]:
    files: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = Path(dirpath).relative_to(root)
        parts = set(rel_dir.parts)
        if parts & {d for d in IGNORE_DIRS if not d.startswith("*")}:
            dirnames[:] = []
            continue
        dirnames[:] = [d for d in dirnames if d not in IGNORE_DIRS]
        for fn in filenames:
            files.append(Path(dirpath) / fn)
    return files


def file_hash(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(65536), b""):
            h.update(block)
    return h.hexdigest()


class Indexer:
    def __init__(self, settings: Settings, vectors: VectorStore, embeddings: EmbeddingProvider | None = None):
        self.settings = settings
        self.vectors = vectors
        self.embeddings = embeddings or NullEmbeddings()

    async def index_repository(self, repo_id: str, clone_path: str, progress=None) -> dict:
        root = Path(clone_path)
        if not root.exists():
            raise FileNotFoundError(f"Repository working tree missing at {clone_path}")
        index = RepoIndex(self.settings.indexes_dir / repo_id)
        manifest = index.load_manifest()
        new_manifest = dict(manifest)
        all_files = discover_files(root)
        stats: Counter = Counter()
        languages: Counter = Counter()
        total_bytes = 0

        pending_chunks: list[dict] = []
        existing_chunks = index.load_chunks()

        for i, fpath in enumerate(all_files):
            rel = fpath.relative_to(root).as_posix()
            ext = fpath.suffix.lower()
            try:
                size = fpath.stat().st_size
            except OSError:
                continue
            if is_binary_ext(ext) or size > self.settings.max_file_bytes:
                continue
            try:
                text = fpath.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            sha = hashlib.sha256(text.encode("utf-8")).hexdigest()
            _, lang = detect_language(rel)
            languages[lang] += max(size, 1)
            total_bytes += size
            prev = manifest.get("files", {}).get(rel)
            if prev and prev.get("sha") == sha:
                stats["skipped"] += 1
                continue
            chunks = chunk_file(repo_id, rel, text, lang)
            for c in chunks:
                existing_chunks.pop(c.id, None)
                pending_chunks.append({
                    "id": c.id,
                    "content": c.content,
                    "meta": {**c.to_meta(), "repo_id": repo_id},
                    "embed_input": embed_text_for_index(c),
                })
            new_manifest.setdefault("files", {})[rel] = {"sha": sha, "chunks": len(chunks)}
            stats["parsed"] += 1
            if progress and i % 25 == 0:
                await progress(10 + 60 * i / max(len(all_files), 1))

        removed_ids = [cid for cid, ch in existing_chunks.items() if ch["meta"].get("repo_id") == repo_id]
        stale_paths = set(manifest.get("files", {}).keys()) - set(new_manifest.get("files", {}).keys())
        for cid in [cid for cid, ch in existing_chunks.items() if ch["meta"]["path"] in stale_paths]:
            removed_ids.append(cid)

        embedded_count = 0
        batch = self.settings.index_batch_size
        for s in range(0, len(pending_chunks), batch):
            group = pending_chunks[s:s + batch]
            vecs = await self.embeddings.embed_documents([g["embed_input"] for g in group])
            if vecs:
                await self.vectors.upsert("chunks", [g["id"] for g in group], vecs, [g["meta"] for g in group])
                embedded_count += len(group)
            if progress:
                await progress(70 + 20 * s / max(len(pending_chunks), 1))

        merged = dict(existing_chunks)
        for g in pending_chunks:
            merged[g["id"]] = {"content": g["content"], "meta": g["meta"]}
        for rid in set(removed_ids):
            merged.pop(rid, None)

        ids = list(merged.keys())
        texts = [" ".join(m["content"].split()[:400]) + " " + m["meta"]["path"] for m in (merged[i] for i in ids)]
        from app.rag.bm25 import BM25Index

        bm25 = BM25Index.build(ids, texts)
        index.save_chunks(merged)
        index.save_bm25(bm25)
        new_manifest["embedded"] = embedded_count
        index.save_manifest(new_manifest)

        total_lang = sum(languages.values()) or 1
        lang_share = {k: round(v * 100 / total_lang, 1) for k, v in languages.most_common()}
        return {
            "files_parsed": stats["parsed"],
            "files_skipped_unchanged": stats["skipped"],
            "chunks_total": len(merged),
            "chunks_embedded_this_run": embedded_count,
            "embedding_provider": self.embeddings.name,
            "languages": lang_share,
            "total_source_bytes": total_bytes,
        }
