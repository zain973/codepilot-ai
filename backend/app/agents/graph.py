from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass, field

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.agents.prompts import build_system_prompt
from app.agents.provider import ChatResult, LLMProvider, get_provider
from app.agents.tools import Toolbox, tool_schemas
from app.core.config import Settings
from app.core.errors import ConfigError
from app.db.models import Message, Repository
from app.rag.embeddings import get_embedding_provider
from app.rag.retriever import Retriever, build_context_block
from app.rag.vector_store import get_vector_store
from app.services.changeset_service import ChangesetService
from app.services.observability_service import ObservabilityService, timed

CITATION_RE = re.compile(r"\[\[([^\]:\]]+):(\d+)-(\d+)\]\]")
ARTIFACT_RE = re.compile(r"```artifact:(file|plan|pr)\s*\n(.*?)```", re.DOTALL)


@dataclass
class Citation:
    path: str
    start: int
    end: int
    snippet: str = ""

    def to_dict(self) -> dict:
        return {"path": self.path, "start": self.start, "end": self.end, "snippet": self.snippet[:280]}


@dataclass
class AgentRunOutput:
    text: str = ""
    citations: list[Citation] = field(default_factory=list)
    artifacts: list[dict] = field(default_factory=list)
    tool_trace: list[dict] = field(default_factory=list)
    usage: dict = field(default_factory=dict)
    confidence: dict = field(default_factory=dict)


def parse_citations(text: str) -> list[Citation]:
    seen: set[tuple] = set()
    out: list[Citation] = []
    for m in CITATION_RE.finditer(text):
        key = (m.group(1), int(m.group(2)), int(m.group(3)))
        if key in seen:
            continue
        seen.add(key)
        out.append(Citation(path=key[0], start=key[1], end=key[2]))
    return out


def parse_artifacts(text: str) -> list[dict]:
    out: list[dict] = []
    for m in ARTIFACT_RE.finditer(text):
        kind = m.group(1)
        body = m.group(2).strip()
        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            continue
        out.append({"kind": kind, "payload": payload})
    return out


def strip_artifacts(text: str) -> str:
    return ARTIFACT_RE.sub("", text).strip()


class AgentRunner:
    def __init__(self, session_factory: async_sessionmaker[AsyncSession], settings: Settings):
        self.session_factory = session_factory
        self.settings = settings
        self.observability = ObservabilityService()

    def _confidence(self, chunks, citations: list[Citation]) -> dict:
        n_evidence = len(chunks)
        avg_score = sum(c.score for c in chunks) / max(len(chunks), 1)
        if n_evidence >= 5 and avg_score >= 0.45 and len(citations) >= 2:
            level = "High"
        elif n_evidence >= 2:
            level = "Medium"
        else:
            level = "Low"
        return {
            "level": level,
            "evidence_count": n_evidence,
            "note": "Estimated confidence based on the amount and relevance of retrieved evidence â€” not a mathematical probability.",
        }

    async def run(
        self,
        emitter,
        repo: Repository,
        action: str,
        user_message: str,
        history: list[Message],
        extra_context: str = "",
    ) -> AgentRunOutput:
        output = AgentRunOutput()
        started_total = timed()
        provider: LLMProvider = get_provider(self.settings)

        await emitter.emit("status", {"stage": "retrieval", "message": "Searching repository for relevant code..."})
        t_retr = timed()
        vectors = get_vector_store(self.settings)
        retriever = Retriever(_index_for(repo, self.settings), vectors, get_embedding_provider(self.settings))
        chunks, engine = await retriever.search(repo.id, f"{action} {user_message}", k=8)
        await emitter.emit("status", {
            "stage": "retrieval_done",
            "message": f"Retrieved {len(chunks)} code chunks ({engine}) in {t_retr()}ms",
            "engine": engine,
        })
        async with self.session_factory() as s:
            await self.observability.record(s, type="retrieval", repository_id=repo.id, latency_ms=t_retr(), payload={"engine": engine, "chunks": len(chunks)})

        context_block = build_context_block(chunks)
        system_prompt = build_system_prompt(action, repo.name, repo.overview_json or {}, context_block, extra_context)

        toolbox = Toolbox(repo.clone_path, retriever, repo.id, self.settings)
        messages: list[dict] = [{"role": "system", "content": system_prompt}]
        for m in history[-10:]:
            if m.role in ("user", "assistant") and m.content.strip():
                messages.append({"role": m.role, "content": m.content[:6000]})
        messages.append({"role": "user", "content": user_message})

        tools = tool_schemas(action)
        step = 0
        result: ChatResult | None = None
        while step < self.settings.agent_max_steps:
            step += 1
            await emitter.emit("status", {"stage": "llm", "message": "Thinking..." if step == 1 else "Continuing analysis..."})
            t_llm = timed()

            async def on_token(text: str) -> None:
                await emitter.emit("token", {"text": text})

            result = await provider.chat(messages, tools=tools, on_token=on_token)
            async with self.session_factory() as s:
                await self.observability.record(
                    s, type="llm_call", repository_id=repo.id,
                    latency_ms=t_llm(), prompt_tokens=result.prompt_tokens, completion_tokens=result.completion_tokens,
                    payload={"step": step, "provider": provider.name},
                )
            output.usage["prompt_tokens"] = output.usage.get("prompt_tokens", 0) + result.prompt_tokens
            output.usage["completion_tokens"] = output.usage.get("completion_tokens", 0) + result.completion_tokens

            if not result.tool_calls:
                output.text = result.text
                break

            assistant_msg: dict = {"role": "assistant", "content": result.text or None}
            assistant_msg["tool_calls"] = [
                {"id": tc.id, "type": "function", "function": {"name": tc.name, "arguments": json.dumps(tc.arguments)}}
                for tc in result.tool_calls
            ]
            messages.append({k: v for k, v in assistant_msg.items() if v is not None})

            for tc in result.tool_calls:
                await emitter.emit("tool_start", {"tool": tc.name, "args": {k: str(v)[:120] for k, v in tc.arguments.items()}})
                t_tool = timed()
                res = await toolbox.call(tc.name, tc.arguments)
                summary = toolbox.executed[-1]["summary"] if toolbox.executed else "done"
                await emitter.emit("tool_end", {"tool": tc.name, "summary": summary, "duration_ms": t_tool(), "preview": _preview(res)})
                tool_msg: dict = {"role": "tool", "tool_call_id": getattr(tc, "id", None), "name": tc.name}
                if provider.name.startswith("anthropic"):
                    content_blob = f"Tool {tc.name} returned: {json.dumps(res, default=str)[:9000]}"
                    if messages[-1].get("role") != "assistant":
                        pass
                    messages.append({"role": "user", "content": [{"type": "tool_result", "tool_use_id": tc.id, "content": content_blob}]})
                else:
                    tool_msg["content"] = json.dumps(res, default=str)[:9000]
                    messages.append(tool_msg)
            if result.stop_reason == "end_turn" and not result.tool_calls:
                output.text = result.text
                break
        else:
            output.text = (result.text if result else "")

        raw_text = output.text or ""
        output.artifacts = parse_artifacts(raw_text)
        display_text = strip_artifacts(raw_text)
        output.citations = parse_citations(display_text)

        for c in output.citations:
            match = next((ch for ch in chunks if ch.path == c.path), None)
            c.snippet = (match.content if match and match.start_line <= c.end_line and match.end_line >= c.start_line else "") or _read_snippet(repo.clone_path, c.path, c.start, min(c.end, c.start + 30))
        output.tool_trace = toolbox.executed
        output.confidence = self._confidence(chunks, output.citations)
        output.text = display_text
        output.usage["took_ms"] = started_total()
        return output

    async def persist_artifacts(self, repo: Repository, user_id: str, action: str, output: AgentRunOutput, task_id: str | None) -> list[dict]:
        from app.db.models import Task

        persisted: list[dict] = []
        async with self.session_factory() as session:
            cs_service = ChangesetService(self.settings)
            file_blocks = [a for a in output.artifacts if a["kind"] == "file"]
            if file_blocks:
                files = []
                for a in file_blocks:
                    p = a["payload"]
                    if isinstance(p, dict) and p.get("path") and p.get("new_content"):
                        files.append({"path": p["path"], "action": p.get("action", "create"), "new_content": p["new_content"]})
                if files:
                    title = next((a["payload"].get("title") or a["payload"].get("description", "") for a in reversed(output.artifacts)), "")[:200] or f"{action} changes"
                    cs = await cs_service.create(session, user_id, repo, kind="tests" if action == "tests" else "code", title=str(title)[:200], summary=output.text[:1000], files=files, source_task_id=task_id)
                    persisted.append({"kind": "changeset", "id": cs.id, "title": cs.title, "files": len(files), "lines_added": cs.lines_added, "lines_removed": cs.lines_removed})
            plan_block = next((a for a in output.artifacts if a["kind"] == "plan"), None)
            if plan_block and task_id:
                task = await session.get(Task, task_id)
                if task:
                    task.result_json = {"plan": plan_block["payload"]}
                    task.status = "awaiting_approval"
                    task.requires_approval = True
                    task.stage = "Plan ready for review"
                    await session.commit()
                persisted.append({"kind": "plan", "task_id": task_id})
            pr_block = next((a for a in output.artifacts if a["kind"] == "pr"), None)
            if pr_block and isinstance(pr_block["payload"], dict):
                from app.services.changeset_service import PRService

                draft = await PRService().create_draft(
                    session, user_id, repo.id,
                    title=str(pr_block["payload"].get("title", ""))[:300],
                    body_markdown=str(pr_block["payload"].get("body_markdown", "")),
                )
                persisted.append({"kind": "pr_draft", "id": draft.id, "title": draft.title})
        return persisted


def _index_for(repo: Repository, settings: Settings):
    from pathlib import Path

    from app.rag.retriever import RepoIndex

    return RepoIndex(Path(settings.indexes_dir) / repo.id)


def _preview(res: dict) -> dict:
    out = {}
    for k, v in list(res.items())[:6]:
        if isinstance(v, str):
            out[k] = v[:160]
        elif isinstance(v, list):
            out[k] = v[:3]
        else:
            out[k] = v
    return out


def _read_snippet(clone_path: str, rel_path: str, start: int, end: int) -> str:
    from pathlib import Path

    try:
        text = (Path(clone_path) / rel_path).read_text(encoding="utf-8")
        lines = text.splitlines()[max(start - 1, 0):end]
        return "\n".join(lines)
    except Exception:
        return ""

