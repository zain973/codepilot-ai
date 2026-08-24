from __future__ import annotations

import hashlib

from app.rag.languages import Chunk, extract_symbols, split_source


def chunk_file(repo_id: str, path: str, text: str, language: str) -> list[Chunk]:
    segments = split_source(text, language)
    chunks: list[Chunk] = []
    for start, end, kind, name in segments:
        content = "\n".join(text.splitlines()[start:end]).strip("\n")
        if not content.strip():
            continue
        if len(content) > 12_000:
            sub = split_source(content, language, max_lines=80)
            if len(sub) <= 1:
                pieces = [content[i:i + 8_000] for i in range(0, len(content), 7_500)]
                for j, piece in enumerate(pieces):
                    cid = _cid(repo_id, path, start, j)
                    chunks.append(Chunk(cid, repo_id, path, language, start + 1, end, piece, [], kind))
            else:
                for j, (s2, e2, k2, n2) in enumerate(sub):
                    c2 = "\n".join(content.splitlines()[s2:e2])
                    if not c2.strip():
                        continue
                    chunks.append(Chunk(_cid(repo_id, path, s2 + start, j), repo_id, path, language, s2 + start + 1, s2 + start + e2, c2, extract_symbols(c2, language), k2))
            continue
        symbols = ([name] if name else []) or extract_symbols(content, language)
        chunks.append(Chunk(_cid(repo_id, path, start), repo_id, path, language, start + 1, end, content, symbols[:10], kind))
    return chunks


def _cid(repo_id: str, path: str, line: int, part: int = 0) -> str:
    h = hashlib.sha1(f"{repo_id}:{path}:{line}:{part}".encode()).hexdigest()[:20]
    return h


def embed_text_for_index(chunk: Chunk) -> str:
    header = f"file: {chunk.path}"
    if chunk.symbols:
        header += f" | symbols: {', '.join(chunk.symbols[:5])}"
    return f"{header}\n{chunk.content}"
