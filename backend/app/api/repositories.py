from __future__ import annotations

import shutil
from pathlib import Path

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import Settings
from app.core.errors import DomainError, NotFoundError, ValidationError
from app.db.models import Repository, User
from app.db.session import get_session
from app.schemas.common import ConnectRepoIn, RepositoryOut
from app.services.file_service import FileService
from app.services.github_service import GitHubService, parse_github_url

router = APIRouter(prefix="/api/repositories", tags=["repositories"])


@router.get("", response_model=list[RepositoryOut])
async def list_repositories(user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    rows = (
        await session.execute(select(Repository).where(Repository.user_id == user.id).order_by(Repository.created_at.desc()))
    ).scalars()
    return list(rows)


@router.post("/connect", response_model=RepositoryOut)
async def connect_repository(
    body: ConnectRepoIn,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    settings: Settings = request.app.state.settings
    owner, name = parse_github_url(body.url)
    gh = GitHubService(settings)
    meta = await gh.get_repo(owner, name)
    branch = body.branch or meta["default_branch"]

    existing = (
        await session.execute(
            select(Repository).where(
                Repository.user_id == user.id,
                Repository.owner == owner,
                Repository.name == name,
                Repository.branch == branch,
            )
        )
    ).scalar_one_or_none()
    if existing:
        return existing

    repo = Repository(
        user_id=user.id,
        provider="github",
        owner=owner,
        name=name,
        url=f"https://github.com/{owner}/{name}",
        branch=branch,
        status="connected",
        description=meta["description"],
        primary_language=meta["language"],
    )
    session.add(repo)
    await session.commit()

    from app.workers.clone import start_clone_and_index

    try:
        start_clone_and_index(session_factory=session.session_factory, settings=settings, repo=repo, token=settings.github_token)
    except RuntimeError:
        pass
    return repo


@router.get("/{repo_id}", response_model=RepositoryOut)
async def get_repository(repo_id: str, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    return await _owned_repo(session, user, repo_id)


@router.delete("/{repo_id}")
async def delete_repository(
    repo_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    settings: Settings = request.app.state.settings
    repo = await _owned_repo(session, user, repo_id)
    if repo.is_demo:
        raise ValidationError("The demo repository cannot be deleted")
    await session.delete(repo)
    await session.commit()
    for path in (settings.repos_dir / repo.id, settings.indexes_dir / repo.id):
        shutil.rmtree(path, ignore_errors=True)
    return {"ok": True}


@router.post("/{repo_id}/index")
async def index_repository(
    repo_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    settings: Settings = request.app.state.settings
    repo = await _owned_repo(session, user, repo_id)
    if not repo.clone_path or not Path(repo.clone_path).exists():
        raise DomainError(409, "Repository working tree is missing — reconnect the repository first.")
    from app.services.indexing_service import start_indexing

    try:
        task = start_indexing(session_factory=session.session_factory, settings=settings, user_id=user.id, repo=repo)
    except RuntimeError:
        raise DomainError(409, "Indexing is already running for this repository.")
    return {"task_id": task.id}


@router.get("/{repo_id}/overview")
async def repository_overview(repo_id: str, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    repo = await _owned_repo(session, user, repo_id)
    return repo.overview_json or {}


@router.get("/{repo_id}/branches")
async def list_branches(
    repo_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    repo = await _owned_repo(session, user, repo_id)
    gh = GitHubService(request.app.state.settings)
    return await gh.list_branches(repo.owner, repo.name)


@router.get("/{repo_id}/files")
async def read_file(
    repo_id: str,
    path: str,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    repo = await _owned_repo(session, user, repo_id)
    fs = FileService(request.app.state.settings)
    return fs.read_file(repo.clone_path, path)


@router.get("/{repo_id}/tree")
async def file_tree(
    repo_id: str,
    request: Request,
    path: str = "",
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    repo = await _owned_repo(session, user, repo_id)
    fs = FileService(request.app.state.settings)
    return fs.list_dir(repo.clone_path, path)


async def _owned_repo(session: AsyncSession, user: User, repo_id: str) -> Repository:
    repo = await session.get(Repository, repo_id)
    if not repo or repo.user_id != user.id:
        raise NotFoundError("Repository not found")
    return repo
