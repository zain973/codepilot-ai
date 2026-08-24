from __future__ import annotations

import time
from collections import defaultdict

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AIEvent


class ObservabilityService:
    async def record(
        self,
        session: AsyncSession,
        type: str,
        user_id: str | None = None,
        repository_id: str | None = None,
        latency_ms: int = 0,
        prompt_tokens: int = 0,
        completion_tokens: int = 0,
        payload: dict | None = None,
    ) -> None:
        session.add(AIEvent(
            user_id=user_id,
            repository_id=repository_id,
            type=type,
            latency_ms=int(latency_ms),
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            payload_json=payload or {},
        ))
        await session.commit()

    async def summary(self, session: AsyncSession, limit: int = 500) -> dict:
        total = (await session.execute(select(func.count(AIEvent.id)))).scalar() or 0
        rows = (
            await session.execute(
                select(AIEvent).order_by(AIEvent.id.desc()).limit(limit)
            )
        ).scalars()
        by_type_count: dict[str, int] = defaultdict(int)
        by_type_latency: dict[str, list[int]] = defaultdict(list)
        tokens_in = 0
        tokens_out = 0
        events_out = []
        for e in rows:
            by_type_count[e.type] += 1
            if e.latency_ms:
                by_type_latency[e.type].append(e.latency_ms)
            tokens_in += e.prompt_tokens
            tokens_out += e.completion_tokens
            if len(events_out) < 60:
                events_out.append({
                    "id": e.id,
                    "type": e.type,
                    "latency_ms": e.latency_ms,
                    "prompt_tokens": e.prompt_tokens,
                    "completion_tokens": e.completion_tokens,
                    "payload": e.payload_json,
                    "created_at": e.created_at.isoformat(),
                })
        avg_latency = {t: int(sum(v) / len(v)) for t, v in by_type_latency.items()}
        return {
            "total_events": total,
            "events_by_type": dict(by_type_count),
            "avg_latency_by_type": avg_latency,
            "tokens_last_n": {"prompt": tokens_in, "completion": tokens_out, "window": limit},
            "recent_events": list(reversed(events_out)),
        }


def timed():
    start = time.perf_counter()

    def ms() -> int:
        return int((time.perf_counter() - start) * 1000)

    return ms
