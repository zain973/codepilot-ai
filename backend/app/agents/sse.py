from __future__ import annotations

import asyncio
import json
from typing import Any, AsyncIterator


def sse_event(event: str, data: dict | list | str) -> str:
    payload = json.dumps(data, default=str) if not isinstance(data, str) else data
    return f"event: {event}\ndata: {payload}\n\n"


class SSEEmitter:
    def __init__(self) -> None:
        self._queue: asyncio.Queue = asyncio.Queue()

    async def emit(self, event: str, data: Any) -> None:
        await self._queue.put(sse_event(event, data))

    def emit_nowait(self, event: str, data: Any) -> None:
        self._queue.put_nowait(sse_event(event, data))

    async def close(self) -> None:
        await self._queue.put(None)

    async def stream(self) -> AsyncIterator[str]:
        while True:
            item = await self._queue.get()
            if item is None:
                break
            yield item
