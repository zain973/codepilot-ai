from __future__ import annotations

import pytest

from app.rag.indexer import Indexer
from app.rag.retriever import RepoIndex, Retriever
from app.rag.vector_store import LocalVectorStore
from app.services.overview_service import build_overview


@pytest.fixture
def sample_repo(tmp_path):
    root = tmp_path / "repo"
    (root / "src").mkdir(parents=True)
    (root / "server" / "auth").mkdir(parents=True)
    (root / "tests").mkdir(parents=True)
    (root / "package.json").write_text(
        '{"dependencies": {"express": "^4", "pg": "^8", "jsonwebtoken": "^9"}, "devDependencies": {"vitest": "^1"}}',
        encoding="utf-8",
    )
    (root / ".env.example").write_text("DATABASE_URL=\nJWT_SECRET=\n", encoding="utf-8")
    (root / "sql").mkdir()
    (root / "sql" / "schema.sql").write_text("CREATE TABLE users (id serial);", encoding="utf-8")
    (root / "server" / "auth" / "AuthService.ts").write_text(
        '''import jwt from "jsonwebtoken";

export class AuthService {
  async login(email: string, password: string) {
    return true;
  }

  async refresh(token: string) {
    return false;
  }
}
''',
        encoding="utf-8",
    )
    (root / "src" / "payment.ts").write_text(
        '''export function processPayment(amountCents: number) {
  if (amountCents <= 0) throw new Error("bad amount");
  return { charged: amountCents };
}
''',
        encoding="utf-8",
    )
    (root / "tests" / "payment.test.ts").write_text(
        'test("charges positive amounts", () => {});', encoding="utf-8"
    )
    return root


@pytest.mark.asyncio
async def test_indexer_and_retriever_roundtrip(tmp_path, sample_repo, test_settings):
    vectors = LocalVectorStore(tmp_path / "vectors")
    indexer = Indexer(test_settings, vectors)
    stats = await indexer.index_repository("repoX", str(sample_repo))

    assert stats["files_parsed"] >= 4
    assert stats["chunks_total"] > 0
    assert "typescript" in stats["languages"]

    retriever = Retriever(RepoIndex(test_settings.repo_index("repoX")), vectors, indexer.embeddings)
    chunks, engine = await retriever.search("repoX", "authentication login jwt", k=3)
    assert len(chunks) > 0
    assert any("auth" in c.path.lower() or "login" in c.content.lower() for c in chunks)

    chunks2, _ = await retriever.search("repoX", "processPayment charge", k=3)
    assert any("payment" in c.path.lower() for c in chunks2)


@pytest.mark.asyncio
async def test_incremental_indexing_skips_unchanged(tmp_path, sample_repo, test_settings):
    vectors = LocalVectorStore(tmp_path / "vectors")
    indexer = Indexer(test_settings, vectors)
    await indexer.index_repository("repoY", str(sample_repo))
    second = await indexer.index_repository("repoY", str(sample_repo))
    assert second["files_parsed"] == 0
    assert second["files_skipped_unchanged"] >= 4


def test_overview_detection(sample_repo):
    overview = build_overview(str(sample_repo), {})
    deps_blob = overview["frameworks"]
    assert "express" in deps_blob
    assert overview["database"] in ("PostgreSQL", "SQL (Prisma/ORM)", "SQL")
    assert "jwt" in (overview["authentication"] or "").lower()
    assert overview["test_files"] >= 1

