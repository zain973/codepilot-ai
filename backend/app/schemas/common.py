from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserOut(ORMModel):
    id: str
    email: str
    name: str
    is_demo: bool
    created_at: datetime


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(default="", max_length=120)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenOut(BaseModel):
    user: UserOut


class RepositoryOut(ORMModel):
    id: str
    provider: str
    owner: str
    name: str
    url: str
    branch: str
    status: str
    primary_language: str
    file_count: int
    size_bytes: int
    languages_json: dict[str, float]
    overview_json: dict[str, Any]
    description: str
    is_demo: bool
    last_indexed_at: datetime | None = None
    created_at: datetime


class ConnectRepoIn(BaseModel):
    url: str = Field(min_length=3, max_length=500)
    branch: str | None = Field(default=None, max_length=200)


class ConversationOut(ORMModel):
    id: str
    repository_id: str
    title: str
    pinned: bool
    created_at: datetime
    updated_at: datetime


class ConversationCreateIn(BaseModel):
    repository_id: str
    title: str | None = Field(default=None, max_length=300)


class ConversationUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    pinned: bool | None = None


class MessageOut(ORMModel):
    id: str
    role: str
    content: str
    meta_json: dict[str, Any]
    created_at: datetime


class SearchRequest(BaseModel):
    repository_id: str
    query: str = Field(min_length=2, max_length=500)
    k: int = Field(default=10, ge=1, le=30)


class SearchResultItem(BaseModel):
    path: str
    language: str
    start_line: int
    end_line: int
    symbols: list[str]
    snippet: str
    score: float


class SearchResponse(BaseModel):
    results: list[SearchResultItem]
    engine: str
    took_ms: int


class AgentAction(str):
    pass


class AgentRunIn(BaseModel):
    repository_id: str
    conversation_id: str | None = None
    action: str = "chat"
    message: str = Field(default="", max_length=8000)
    path: str | None = None
    symbol: str | None = None
    error_output: str | None = Field(default=None, max_length=12000)
    goal: str | None = Field(default=None, max_length=4000)
    plan_task_id: str | None = None


class TaskOut(ORMModel):
    id: str
    repository_id: str | None
    type: str
    title: str
    status: str
    progress: float
    stage: str
    result_json: dict[str, Any]
    error: str
    requires_approval: bool
    approved: bool
    created_at: datetime
    updated_at: datetime


class ChangesetFile(BaseModel):
    path: str
    action: str
    description: str = ""
    diff: str
    lines_added: int = 0
    lines_removed: int = 0


class ChangesetOut(ORMModel):
    id: str
    repository_id: str
    kind: str
    title: str
    summary: str
    status: str
    lines_added: int
    lines_removed: int
    source_task_id: str | None = None
    created_at: datetime

    @classmethod
    def with_files(cls, cs) -> "ChangesetOut":
        data = cls.model_validate(cs)
        return data


class ChangesetDetail(ChangesetOut):
    files_json: list[dict[str, Any]]


class PRDraftOut(ORMModel):
    id: str
    repository_id: str
    title: str
    body_markdown: str
    status: str
    github_pr_url: str
    changeset_ids_json: list[str]
    created_at: datetime


class CreatePRIn(BaseModel):
    head: str = Field(min_length=1, max_length=200)
    base: str = Field(default="main", max_length=200)


class EvaluationRunOut(ORMModel):
    id: str
    repository_id: str
    mode: str
    results_json: list[dict[str, Any]]
    summary_json: dict[str, Any]
    took_ms: int
    created_at: datetime
