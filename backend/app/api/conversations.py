from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import Conversation, Message, User
from app.db.session import get_session
from app.schemas.common import ConversationCreateIn, ConversationOut, ConversationUpdateIn, MessageOut

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


@router.get("", response_model=list[ConversationOut])
async def list_conversations(repository_id: str | None = None, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    q = select(Conversation).where(Conversation.user_id == user.id)
    if repository_id:
        q = q.where(Conversation.repository_id == repository_id)
    q = q.order_by(Conversation.pinned.desc(), Conversation.updated_at.desc())
    return list((await session.execute(q)).scalars())


@router.post("", response_model=ConversationOut)
async def create_conversation(body: ConversationCreateIn, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    conv = Conversation(user_id=user.id, repository_id=body.repository_id, title=body.title or "New conversation")
    session.add(conv)
    await session.commit()
    return conv


@router.patch("/{conversation_id}", response_model=ConversationOut)
async def update_conversation(conversation_id: str, body: ConversationUpdateIn, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    conv = await _owned(session, user, conversation_id)
    if body.title is not None:
        conv.title = body.title
    if body.pinned is not None:
        conv.pinned = body.pinned
    await session.commit()
    return conv


@router.delete("/{conversation_id}")
async def delete_conversation(conversation_id: str, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    conv = await _owned(session, user, conversation_id)
    await session.delete(conv)
    await session.commit()
    return {"ok": True}


@router.get("/{conversation_id}/messages", response_model=list[MessageOut])
async def get_messages(conversation_id: str, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    await _owned(session, user, conversation_id)
    rows = (
        await session.execute(
            select(Message).where(Message.conversation_id == conversation_id).order_by(Message.created_at.asc()).limit(400)
        )
    ).scalars()
    return list(rows)


async def _owned(session: AsyncSession, user: User, conversation_id: str) -> Conversation:
    conv = await session.get(Conversation, conversation_id)
    if not conv or conv.user_id != user.id:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conv
