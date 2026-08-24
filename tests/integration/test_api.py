from __future__ import annotations

import contextlib
import shutil
from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.db.session import init_db, make_engine, make_session_factory
from app.main import create_app


@pytest_asyncio.fixture
async def app(test_settings: Settings):
    application = create_app(test_settings)
    await init_db(application.state.engine)
    return application


@pytest_asyncio.fixture
async def client(app):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest.mark.asyncio
async def test_health(client: AsyncClient):
    resp = await client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "providers" in body


@pytest.mark.asyncio
async def test_auth_register_login_and_me(client: AsyncClient):
    resp = await client.post(
        "/api/auth/register",
        json={"email": "dev@example.com", "password": "supersecret1", "name": "Dev"},
    )
    assert resp.status_code == 200
    assert resp.json()["user"]["email"] == "dev@example.com"

    me = await client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == "dev@example.com"

    login = await client.post(
        "/api/auth/login", json={"email": "dev@example.com", "password": "supersecret1"}
    )
    assert login.status_code == 200

    bad = await client.post("/api/auth/login", json={"email": "dev@example.com", "password": "wrong-pass"})
    assert bad.status_code == 401

    anon = AsyncClient(transport=ASGITransport(app=client._transport.app), base_url="http://test")
    denied = await anon.get("/api/repositories")
    assert denied.status_code == 401
    await anon.aclose()


def session_factory_for(settings: Settings):
    return make_session_factory(make_engine(settings))


@pytest.mark.asyncio
async def test_demo_repo_index_search(client: AsyncClient, test_settings: Settings):
    demo_src = Path(__file__).resolve().parents[2] / "backend" / "app" / "demo_repos" / "shopflow"
    target = test_settings.repos_dir / "shopflow-test"
    if not target.exists():
        shutil.copytree(demo_src, target)

    register = await client.post(
        "/api/auth/register", json={"email": "demo2@example.com", "password": "supersecret1", "name": "D"}
    )
    user_id = register.json()["user"]["id"]

    from app.db.models import Repository

    factory = session_factory_for(test_settings)
    async with factory() as session:
        repo = Repository(user_id=user_id, provider="demo", owner="codepilot", name="ShopFlow", branch="main", clone_path=str(target), status="connected")
        session.add(repo)
        await session.commit()
        repo_id = repo.id

    from app.services.indexing_service import index_now

    stats = await index_now(factory, test_settings, repo_id, str(target))
    assert stats["chunks_total"] > 0

    repos = await client.get("/api/repositories")
    listing = repos.json()
    match = [r for r in listing if r["id"] == repo_id][0]
    assert match["status"] == "ready"
    assert "express" in match["overview_json"]["framework"].lower()

    search = await client.post(
        "/api/search",
        json={"repository_id": repo_id, "query": "where is payment processed and charged?", "k": 5},
    )
    assert search.status_code == 200
    results = search.json()["results"]
    assert len(results) > 0
    assert any("payment" in r["path"].lower() for r in results)

    files = await client.get(
        f"/api/repositories/{repo_id}/files", params={"path": "server/src/services/PaymentService.ts"}
    )
    assert files.status_code == 200
    assert "PaymentService" in files.json()["content"]

    traversal = await client.get(
        f"/api/repositories/{repo_id}/files", params={"path": "../../../etc/passwd"}
    )
    assert traversal.status_code in (400, 404, 422)
