from __future__ import annotations

import difflib
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, ValidationError
from app.db.models import Changeset, PullRequestDraft, Repository


class ChangesetService:
    def __init__(self, settings):
        self.settings = settings

    def _resolve(self, clone_path: str, rel: str) -> Path:
        root = Path(clone_path).resolve()
        target = (root / rel).resolve()
        if not str(target).startswith(str(root)):
            raise ValidationError("Invalid file path in changeset")
        return target

    def compute_diff(self, clone_path: str, file_change: dict) -> dict:
        path = file_change["path"]
        action = file_change.get("action", "update")
        new_content = file_change.get("new_content")
        target = self._resolve(clone_path, path)
        old_content = ""
        exists = target.exists() and target.is_file()
        if action == "create" and exists:
            raise ValidationError(f"Cannot create '{path}' — it already exists")
        if action == "delete" and not exists:
            raise ValidationError(f"Cannot delete '{path}' — it does not exist")
        if exists:
            old_content = target.read_text(encoding="utf-8", errors="ignore")
        if action == "delete":
            new_content = ""
        elif new_content is None:
            raise ValidationError(f"Changeset for '{path}' must include new_content or be a delete")
        diff = "".join(
            difflib.unified_diff(
                old_content.splitlines(keepends=True),
                new_content.splitlines(keepends=True),
                fromfile=f"a/{path}",
                tofile=f"b/{path}",
            )
        )
        added = sum(1 for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++"))
        removed = sum(1 for l in diff.splitlines() if l.startswith("-") and not l.startswith("---"))
        return {
            "path": path,
            "action": action,
            "new_content": None if action == "delete" else new_content,
            "diff": diff,
            "lines_added": added,
            "lines_removed": removed,
        }

    def enrich_changeset(self, clone_path: str, files: list[dict]) -> tuple[list[dict], int, int]:
        computed = []
        total_added = 0
        total_removed = 0
        for fc in files:
            c = self.compute_diff(clone_path, fc)
            computed.append(c)
            total_added += c["lines_added"]
            total_removed += c["lines_removed"]
        return computed, total_added, total_removed

    async def create(self, session: AsyncSession, user_id: str, repo: Repository, kind: str, title: str, summary: str, files: list[dict], source_task_id: str | None = None) -> Changeset:
        computed, added, removed = self.enrich_changeset(repo.clone_path, files)
        cs = Changeset(
            user_id=user_id,
            repository_id=repo.id,
            kind=kind,
            title=title,
            summary=summary,
            files_json=computed,
            lines_added=added,
            lines_removed=removed,
            source_task_id=source_task_id,
        )
        session.add(cs)
        await session.commit()
        return cs

    async def list_for_repo(self, session: AsyncSession, repository_id: str) -> list[Changeset]:
        res = await session.execute(
            select(Changeset).where(Changeset.repository_id == repository_id).order_by(Changeset.created_at.desc())
        )
        return list(res.scalars())

    async def get(self, session: AsyncSession, user_id: str, changeset_id: str) -> Changeset:
        cs = await session.get(Changeset, changeset_id)
        if not cs or cs.user_id != user_id:
            raise NotFoundError("Changeset not found")
        return cs

    async def apply(self, session: AsyncSession, user_id: str, changeset_id: str) -> Changeset:
        cs = await self.get(session, user_id, changeset_id)
        if cs.status != "proposed":
            raise ValidationError(f"Changeset is already {cs.status}")
        repo = await session.get(Repository, cs.repository_id)
        for fc in cs.files_json:
            target = self._resolve(repo.clone_path, fc["path"])
            if fc["action"] == "delete":
                if target.exists():
                    target.unlink()
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(fc["new_content"], encoding="utf-8")
        cs.status = "applied"
        await session.commit()
        return cs

    async def reject(self, session: AsyncSession, user_id: str, changeset_id: str) -> Changeset:
        cs = await self.get(session, user_id, changeset_id)
        if cs.status != "proposed":
            raise ValidationError(f"Changeset is already {cs.status}")
        cs.status = "rejected"
        await session.commit()
        return cs


class PRService:
    async def create_draft(self, session: AsyncSession, user_id: str, repository_id: str, title: str, body_markdown: str, changeset_ids: list[str] | None = None) -> PullRequestDraft:
        draft = PullRequestDraft(user_id=user_id, repository_id=repository_id, title=title, body_markdown=body_markdown, changeset_ids_json=changeset_ids or [])
        session.add(draft)
        await session.commit()
        return draft

    async def list_for_repo(self, session: AsyncSession, repository_id: str) -> list[PullRequestDraft]:
        res = await session.execute(select(PullRequestDraft).where(PullRequestDraft.repository_id == repository_id).order_by(PullRequestDraft.created_at.desc()))
        return list(res.scalars())

    async def get(self, session: AsyncSession, user_id: str, pr_id: str) -> PullRequestDraft:
        pr = await session.get(PullRequestDraft, pr_id)
        if not pr or pr.user_id != user_id:
            raise NotFoundError("PR draft not found")
        return pr
