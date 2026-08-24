from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import Task, User
from app.db.session import get_session
from app.schemas.common import TaskOut

router = APIRouter(prefix="/api", tags=["tasks"])


@router.get("/tasks", response_model=list[TaskOut])
async def list_tasks(repository_id: str | None = None, limit: int = 50, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    q = select(Task).where(Task.user_id == user.id)
    if repository_id:
        q = q.where(Task.repository_id == repository_id)
    q = q.order_by(Task.created_at.desc()).limit(min(limit, 100))
    return list((await session.execute(q)).scalars())


@router.get("/tasks/{task_id}", response_model=TaskOut)
async def get_task(task_id: str, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    task = await session.get(Task, task_id)
    if not task or task.user_id != user.id:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


class ApproveIn(BaseModel):
    decision: bool


@router.post("/plans/{task_id}/approve", response_model=TaskOut)
async def approve_plan(task_id: str, body: ApproveIn, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    task = await session.get(Task, task_id)
    if not task or task.user_id != user.id:
        raise HTTPException(status_code=404, detail="Plan not found")
    if not task.requires_approval:
        raise HTTPException(status_code=409, detail="This task does not require approval")
    task.approved = body.decision
    task.status = "approved" if body.decision else "rejected"
    await session.commit()
    return task


@router.get("/evaluation/runs")
async def list_eval_runs(repository_id: str | None = None, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    from sqlalchemy.ext.asyncio import AsyncSession as _S

    from app.api.evaluation import _list_runs

    return await _list_runs(session, user, repository_id)


@router.get("/observability/summary")
async def observability_summary(user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    from app.services.observability_service import ObservabilityService

    return await ObservabilityService().summary(session)
