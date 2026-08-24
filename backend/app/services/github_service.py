from __future__ import annotations

import re
from urllib.parse import urlparse

import httpx

from app.core.config import Settings
from app.core.errors import DomainError

REPO_RE = re.compile(r"^(?:/?)(?P<owner>[\w.\-]+)/(?P<repo>[\w.\-]+?)(?:\.git)?/?$")


def parse_github_url(url: str) -> tuple[str, str]:
    url = url.strip()
    if "github.com" in url:
        parsed = urlparse(url if url.startswith("http") else f"https://{url}")
        parts = [p for p in parsed.path.split("/") if p]
        if len(parts) >= 2:
            m = REPO_RE.match("/".join(parts[:2]))
            if m:
                return m.group("owner"), m.group("repo")
    m = REPO_RE.match(url)
    if m:
        return m.group("owner"), m.group("repo")
    raise DomainError(422, "Could not parse a GitHub repository from that URL. Use https://github.com/owner/repo")


class GitHubService:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        if settings.github_token:
            self._headers["Authorization"] = f"Bearer {settings.github_token}"

    async def get_repo(self, owner: str, repo: str) -> dict:
        url = f"{self.settings.github_api_base}/repos/{owner}/{repo}"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                resp = await client.get(url, headers=self._headers, follow_redirects=True)
        except httpx.HTTPError as e:
            raise DomainError(502, f"GitHub API unreachable: {e.__class__.__name__}") from e
        if resp.status_code == 404:
            raise DomainError(404, f"Repository '{owner}/{repo}' not found. It may be private (private repos need GITHUB_TOKEN).")
        if resp.status_code == 403 and resp.headers.get("x-ratelimit-remaining") == "0":
            raise DomainError(429, "GitHub API rate limit reached. Configure GITHUB_TOKEN to raise the limit.")
        if resp.status_code != 200:
            raise DomainError(resp.status_code, f"GitHub API error ({resp.status_code}).")
        data = resp.json()
        return {
            "full_name": data["full_name"],
            "description": data.get("description") or "",
            "default_branch": data.get("default_branch") or "main",
            "language": data.get("language") or "",
            "size_kb": data.get("size") or 0,
            "stars": data.get("stargazers_count") or 0,
            "private": bool(data.get("private")),
        }

    async def list_branches(self, owner: str, repo: str) -> list[str]:
        url = f"{self.settings.github_api_base}/repos/{owner}/{repo}/branches?per_page=100"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                resp = await client.get(url, headers=self._headers)
        except httpx.HTTPError as e:
            raise DomainError(502, f"GitHub API unreachable: {e.__class__.__name__}") from e
        if resp.status_code != 200:
            return []
        return [b["name"] for b in resp.json()][:100]

    async def create_pull_request(self, owner: str, repo: str, head: str, base: str, title: str, body: str) -> dict:
        if not self.settings.github_token:
            raise DomainError(400, "Creating PRs requires GITHUB_TOKEN in the backend environment.")
        url = f"{self.settings.github_api_base}/repos/{owner}/{repo}/pulls"
        payload = {"title": title, "body": body, "head": head, "base": base}
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(url, headers=self._headers, json=payload)
        except httpx.HTTPError as e:
            raise DomainError(502, f"GitHub API unreachable: {e.__class__.__name__}") from e
        if resp.status_code not in (201, 422):
            detail = resp.json().get("message", "") if resp.headers.get("content-type", "").startswith("application/json") else ""
            raise DomainError(resp.status_code, f"PR creation failed: {detail or resp.status_code}")
        data = resp.json()
        if resp.status_code == 422:
            raise DomainError(422, data.get("errors", [{}])[0].get("message", "PR already exists or branch invalid"))
        return {"url": data.get("html_url", ""), "number": data.get("number")}
