"""Small in-memory sliding-window rate limiter (single process; no extra infrastructure)."""

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


class RateLimiter:
    def __init__(self, limit_per_minute: int) -> None:
        self.limit = limit_per_minute
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        hits = self._hits[key]
        while hits and now - hits[0] > 60:
            hits.popleft()
        if len(hits) >= self.limit:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Too many verification requests. Wait a minute and try again.",
                headers={"Retry-After": "60"},
            )
        hits.append(now)


def client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"
