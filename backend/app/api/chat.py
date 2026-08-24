from __future__ import annotations

import asyncio
import json
import traceback

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.agents.graph import AgentRunner
from app.agents.sse import SSEEmitter
from app.api.deps import get_current_user
from app.core.config import Settings
from app.db.models import Conversation, Message, Repository, Task, User
from app.db.session import get_session
from app.schemas.common import AgentRunIn

router = APIRouter(prefix="/api", tags=["agent"])

ACTION_LABELS = {
    "chat": "Answering question",
    "explain": "Explaining code",
    "search_answer": "Summarizing search",
    "bug": "Investigating bug",
    "analyze_error": "Analyzing error",
    "plan": "Creating implementation plan",
    "implement": "Implementing approved plan",
    "tests": "Generating tests",
    "pr": "Drafting pull request",
}


@router.post("/chat/stream")
async def chat_stream(
    body: AgentRunIn,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    settings: Settings = request.app.state.settings
    session_factory: async_sessionmaker = request.app.state.session_factory
    repo = await session.get(Repository, body.repository_id)
    if not repo or repo.user_id != user.id:
        raise HTTPException(status_code=404, detail="Repository not found")
    if repo.status != "ready":
        raise HTTPException(status_code=409, detail=f"Repository is not indexed yet (status: {repo.status}). Index it first.")

    action = body.action if body.action in ACTION_LABELS else "chat"
    message = body.message.strip()
    extra_context = ""
    task_id: str | None = None

    if action == "explain":
        if not body.path:
            raise HTTPException(status_code=422, detail="Explain requires a file path")
        symbol_part = f", symbol '{body.symbol}'" if body.symbol else ""
        message = f"Explain the code in `{body.path}`{symbol_part} in depth."
        try:
            from pathlib import Path as P

            content = (P(repo.clone_path) / body.path).read_text(encoding="utf-8", errors="ignore")
            lines = content.splitlines()
            lo = max(0, len(lines) - 400)
            extra_context = (
                f"Full target file `{body.path}` (last {len(lines) - lo} lines shown):\n```\n"
                + "\n".join(lines[lo:])
                + "\n```"
            )
        except OSError:
            pass
    elif action == "bug":
        if not message:
            raise HTTPException(status_code=422, detail="Describe the bug to investigate")
        if body.error_output:
            extra_context = f"Pasted error/test output:\n```\n{body.error_output[:8000]}\n```"
    elif action == "analyze_error":
        if not body.error_output:
            raise HTTPException(status_code=422, detail="Paste the error output or failing test log")
        message = message or "Analyze this error and propose a fix."
        extra_context = f"Error output:\n```\n{body.error_output[:9000]}\n```"
    elif action == "plan":
        message = body.goal or message
        if not message:
            raise HTTPException(status_code=422, detail="Describe the feature or change to plan")
    elif action == "implement":
        plan_payload = None
        if body.plan_task_id:
            task = await session.get(Task, body.plan_task_id)
            if task and task.user_id == user.id and task.result_json.get("plan"):
                plan_payload = task.result_json["plan"]
                task_id = task.id
                extra_context = "The user APPROVED this implementation plan. Implement exactly it:\n" + json.dumps(plan_payload, indent=1)
        message = message or "Implement the approved plan."
        if plan_payload is None:
            raise HTTPException(status_code=404, detail="Approved plan not found for implement action")
    elif action == "tests":
        message = body.goal or body.message or "Generate unit tests for the relevant service."
    elif action == "pr":
        message = body.goal or message or "Generate a pull request description for the current proposed changes."

    conversation: Conversation | None = None
    if body.conversation_id:
        conversation = await session.get(Conversation, body.conversation_id)
        if not conversation or conversation.user_id != user.id:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        title_src = message or ACTION_LABELS[action]
        title = title_src[:80] + ("..." if len(title_src) > 80 else "")
        conversation = Conversation(user_id=user.id, repository_id=repo.id, title=title)
        session.add(conversation)
        await session.commit()

    history_rows = (
        await session.execute(
            select(Message).where(Message.conversation_id == conversation.id).order_by(Message.created_at.asc()).limit(60)
        )
    ).scalars()
    history_list = list(history_rows)

    user_msg = Message(conversation_id=conversation.id, role="user", content=message)
    session.add(user_msg)
    await session.commit()

    emitter = SSEEmitter()
    runner = AgentRunner(session_factory, settings)

    async def work():
        try:
            await emitter.emit("meta", {"conversation_id": conversation.id})
            await emitter.emit("status", {"stage": "start", "message": ACTION_LABELS[action]})
            output = await runner.run(emitter, repo, action, message or "Proceed.", history_list, extra_context=extra_context)
            persisted = await runner.persist_artifacts(repo, user.id, action, output, task_id=task_id)
            for art in persisted:
                await emitter.emit("artifact", art)
            await emitter.emit("citations", {"sources": [c.to_dict() for c in output.citations]})
            async with session_factory() as s:
                assistant_msg = Message(
                    conversation_id=conversation.id,
                    role="assistant",
                    content=output.text,
                    meta_json={
                        "citations": [c.to_dict() for c in output.citations],
                        "tool_trace": output.tool_trace,
                        "confidence": output.confidence,
                        "usage": output.usage,
                        "artifacts": persisted,
                        "action": action,
                    },
                )
                s.add(assistant_msg)
                conv = await s.get(Conversation, conversation.id)
                if conv:
                    from datetime import datetime, timezone

                    conv.updated_at = datetime.now(timezone.utc)
                await s.commit()
                done_message_id = assistant_msg.id
            await emitter.emit("done", {
                "conversation_id": conversation.id,
                "message_id": done_message_id,
                "usage": output.usage,
                "confidence": output.confidence,
            })
        except Exception as e:
            traceback.print_exc()
            friendly = str(e)[:500]
            kind = "config_error" if "No LLM provider is configured" in friendly else "error"
            await emitter.emit("error", {"message": friendly, "kind": kind})
            try:
                async with session_factory() as s:
                    s.add(Message(conversation_id=conversation.id, role="assistant", content=f"_Generation failed: {friendly[:300]}_", meta_json={"error": True}))
                    await s.commit()
            except Exception:
                pass
        finally:
            await emitter.close()

    async def stream():
        work_task = asyncio.ensure_future(work())
        async for chunk in emitter.stream():
            yield chunk
        await work_task

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


