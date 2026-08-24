from __future__ import annotations

import pytest

from app.rag.bm25 import tokenize, BM25Index
from app.rag.chunker import chunk_file
from app.rag.languages import detect_language


def test_tokenize_splits_camel_and_snake():
    tokens = tokenize("getUserById and user_service")
    assert "get" in tokens
    assert "user" in tokens
    assert "id" in tokens
    assert "service" in tokens


def test_bm25_ranks_relevant_doc_first():
    docs = [
        "payment processing with stripe payment intents",
        "user authentication jwt token refresh",
        "react product list component",
    ]
    index = BM25Index.build(["a", "b", "c"], docs)
    results = index.search("payment stripe", k=3)
    assert results[0][0] == "a"
    results2 = index.search("jwt auth", k=3)
    assert results2[0][0] == "b"


def test_chunk_file_respects_function_boundaries():
    source = '''import { pool } from "./db";

export class UserService {
  async find(id: string) {
    return pool.query("SELECT * FROM users WHERE id = $1", [id]);
  }
}

export function helper(x: number) {
  return x * 2;
}
'''
    chunks = chunk_file("repo1", "src/user.ts", source, "typescript")
    assert len(chunks) >= 2
    symbols = [s for c in chunks for s in c.symbols]
    assert any("UserService" in s for s in symbols)
    assert any("helper" in s for s in symbols)
    for c in chunks:
        assert c.start_line >= 1
        assert c.end_line >= c.start_line
        assert {**{'path': c.path, 'language': c.language, 'start_line': c.start_line, 'end_line': c.end_line}}["path"] == "src/user.ts"


def test_detect_language():
    assert detect_language("a/b/main.py")[1] == "python"
    assert detect_language("x.Component.tsx")[1] == "typescript"
    assert detect_language("README")[1] == "text"


