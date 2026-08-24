from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import Settings
from app.db.models import Repository, User
from app.db.session import get_session
from app.schemas.common import ChangesetDetail, ChangesetOut, CreatePRIn, PRDraftOut
from app.services.changeset_service import ChangesetService, PRService
from app.services.github_service import GitHubService

router = APIRouter(prefix="/api", tags=["changesets"])


@router.get("/changesets", response_model=list[ChangesetOut])
async def list_changesets(repository_id: str, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    repo = await session.get(Repository, repository_id)
    if not repo or repo.user_id != user.id:
        raise HTTPException(status_code=404, detail="Repository not found")
    return await ChangesetService(None).list_for_repo(session, repository_id)


@router.get("/changesets/{changeset_id}", response_model=ChangesetDetail)
async def get_changeset(changeset_id: str, request: Request, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    cs = await ChangesetService(request.app.state.settings).get(session, user.id, changeset_id)
    return cs


@router.post("/changesets/{changeset_id}/apply", response_model=ChangesetDetail)
async def apply_changeset(changeset_id: str, request: Request, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    cs = await ChangesetService(request.app.state.settings).apply(session, user.id, changeset_id)
    return cs


@router.post("/changesets/{changeset_id}/reject", response_model=ChangesetDetail)
async def reject_changeset(changeset_id: str, request: Request, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    cs = await ChangesetService(request.app.state.settings).reject(session, user.id, changeset_id)
    return cs


@router.get("/prs", response_model=list[PRDraftOut])
async def list_pr_drafts(repository_id: str, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    repo = await session.get(Repository, repository_id)
    if not repo or repo.user_id != user.id:
        raise HTTPException(status_code=404, detail="Repository not found")
    return await PRService().list_for_repo(session, repository_id)


@router.post("/prs/{pr_id}/create")
async def create_pr(pr_id: str, body: CreatePRIn, request: Request, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    settings: Settings = request.app.state.settings
    draft = await PRService().get(session, user.id, pr_id)
    repo = await session.get(Repository, draft.repository_id)
    if not repo or repo.owner == "":
        raise HTTPException(status_code=400, detail="This repository does not have a connected GitHub remote (demo repositories are local sandboxes).")
    gh = GitHubService(settings)
    result = await gh.create_pull_request(repo.owner, repo.name, head=body.head, base=body.base, title=draft.title, body=draft.body_markdown)
    draft.github_pr_url = result.get("url", "")
    draft.status = "created"
    await session.commit()
    return {"ok": True, "url": draft.github_pr_url}
