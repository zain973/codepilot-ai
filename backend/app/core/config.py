from __future__ import annotations

import os
import secrets
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

APP_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "CodePilot AI"
    version: str = "1.0.0"
    environment: str = "development"
    secret_key: str = ""
    access_token_expire_minutes: int = 60 * 24 * 7

    data_dir: Path = APP_ROOT / "data"
    database_url: str = ""

    rate_limit_general_per_min: int = 240
    rate_limit_agent_per_min: int = 30

    llm_provider: str = "auto"
    openai_api_key: str = ""
    openai_base_url: str = ""
    openai_model: str = "gpt-4o-mini"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-latest"
    llm_temperature: float = 0.2
    llm_max_tokens: int = 4096
    agent_max_steps: int = 8

    embedding_provider: str = "auto"
    embedding_model: str = "text-embedding-3-small"

    qdrant_url: str = ""
    qdrant_api_key: str = ""
    qdrant_collection_prefix: str = "codepilot"

    github_token: str = ""
    github_api_base: str = "https://api.github.com"

    demo_mode: bool = True
    demo_email: str = "demo@codepilot.ai"
    demo_password: str = "demo1234"

    max_file_bytes: int = 200_000
    index_batch_size: int = 64

    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    def model_post_init(self, __context) -> None:
        if not self.secret_key:
            self.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
        if not self.database_url:
            self.database_url = f"sqlite+aiosqlite:///{(self.data_dir / 'codepilot.db').as_posix()}"

    @property
    def repos_dir(self) -> Path:
        return self.data_dir / "repos"

    @property
    def indexes_dir(self) -> Path:
        return self.data_dir / "indexes"

    def repo_index(self, repo_id: str) -> Path:
        return self.indexes_dir / repo_id

    def ensure_dirs(self) -> None:
        for p in (self.data_dir, self.repos_dir, self.indexes_dir):
            p.mkdir(parents=True, exist_ok=True)

    @property
    def llm_configured(self) -> bool:
        return bool(self.openai_api_key or self.anthropic_api_key)

    @property
    def embeddings_effective(self) -> str | None:
        prov = self.embedding_provider.lower()
        if prov == "none":
            return None
        if prov == "openai" or prov == "auto":
            if self.openai_api_key:
                return f"openai:{self.embedding_model}"
        return None


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.ensure_dirs()
    return s

