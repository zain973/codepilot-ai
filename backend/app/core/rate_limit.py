from __future__ import annotations

import time

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.errors import RateLimitError


class SlidingWindow:
    __slots__ = ("events",)

    def __init__(self) -> None:
        self.events: list[float] = []

    def hit(self, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        cutoff = now - window
        self.events = [t for t in self.events if t > cutoff]
        if len(self.events) >= limit:
            return False
        self.events.append(now)
        return True


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, general_limit: int, agent_limit: int):
        super().__init__(app)
        self.general_limit = general_limit
        self.agent_limit = agent_limit
        self.buckets: dict[str, SlidingWindow] = {}

    def _bucket(self, key: str) -> SlidingWindow:
        b = self.buckets.get(key)
        if b is None:
            b = SlidingWindow()
            if len(self.buckets) > 10_000:
                self.buckets.clear()
            self.buckets[key] = b
        return b

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        path = request.url.path
        if request.method == "OPTIONS":
            return await call_next(request)
        client = request.client.host if request.client else "anonymous"
        is_agent = "/agent" in path or "/chat/stream" in path or "/evaluation/run" in path
        limit = self.agent_limit if is_agent else self.general_limit
        bucket = self._bucket(f"{client}:{'agent' if is_agent else 'gen'}")
        if not bucket.hit(limit):
            err = RateLimitError()
            return JSONResponse({"error": err.message}, status_code=429)
        return await call_next(request)
