from __future__ import annotations

import logging

logger = logging.getLogger("codepilot")


class DomainError(Exception):
    def __init__(self, status_code: int, message: str, details: dict | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.details = details or {}


class ConfigError(DomainError):
    def __init__(self, message: str):
        super().__init__(status_code=503, message=message)


class NotFoundError(DomainError):
    def __init__(self, message: str = "Resource not found"):
        super().__init__(status_code=404, message=message)


class ValidationError(DomainError):
    def __init__(self, message: str):
        super().__init__(status_code=422, message=message)


class RateLimitError(DomainError):
    def __init__(self, message: str = "Rate limit exceeded. Please slow down."):
        super().__init__(status_code=429, message=message)
