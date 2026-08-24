from __future__ import annotations

import subprocess
from pathlib import Path

from app.core.errors import ValidationError
from app.rag.retriever import Retriever
from app.services.file_service import FileService

TEST_COMMAND_ALLOWLIST = {
    "npm test": ["npm", "test"],
    "npm run test": ["npm", "run", "test"],
    "vitest": ["npx", "vitest", "run"],
    "pytest": ["pytest"],
}


def tool_schemas(action: str) -> list[dict]:
    base = [
        {
            "name": "search_repository",
            "description": "Hybrid semantic + keyword search over the indexed repository. Returns relevant code chunks with file paths and line numbers.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Natural language or keyword query"},
                    "k": {"type": "integer", "description": "Number of results (default 8, max 20)"},
                },
                "required": ["query"],
            },
        },
        {
            "name": "read_file",
            "description": "Read a file from the repository working tree, optionally limited to a line range. Prefer search_repository first.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Repository-relative file path"},
                    "start_line": {"type": "integer"},
                    "end_line": {"type": "integer"},
                },
                "required": ["path"],
            },
        },
        {
            "name": "get_repository_structure",
            "description": "Get the repository overview: languages, frameworks, architecture summary and important directories.",
            "parameters": {"type": "object", "properties": {}},
        },
    ]
    if action in ("bug", "analyze_error"):
        base.append({
            "name": "git_diff",
            "description": "Get the current uncommitted diff of the repository working tree.",
            "parameters": {"type": "object", "properties": {}},
        })
    if action == "tests":
        base.append({
            "name": "run_tests",
            "description": "Run the project's test suite (allowlisted commands only) inside the repository working copy.",
            "parameters": {"type": "object", "properties": {"command": {"type": "string", "enum": sorted(TEST_COMMAND_ALLOWLIST.keys())}}},
        })
    return base


class Toolbox:
    def __init__(self, clone_path: str, retriever: Retriever, repo_id: str, settings):
        self.settings = settings
        self.clone_path = clone_path
        self.retriever = retriever
        self.repo_id = repo_id
        self.file_service = FileService(settings)
        self.executed: list[dict] = []

    def _log(self, name: str, args: dict, summary: str) -> None:
        self.executed.append({"tool": name, "args": {k: v for k, v in list(args.items())[:3]}, "summary": summary})

    async def call(self, name: str, args: dict) -> dict:
        try:
            if name == "search_repository":
                return await self._search(args)
            if name == "read_file":
                return await self._read_file(args)
            if name == "get_repository_structure":
                return await self._structure()
            if name == "git_diff":
                return await self._git_diff()
            if name == "run_tests":
                return await self._run_tests(args)
            raise ValidationError(f"Unknown tool '{name}'")
        except Exception as e:
            self._log(name, args, f"error: {e}")
            return {"ok": False, "error": str(e)[:300]}

    async def _search(self, args: dict) -> dict:
        query = str(args.get("query", ""))[:400]
        k = min(int(args.get("k", 8) or 8), 20)
        chunks, engine = await self.retriever.search(self.repo_id, query, k=k)
        self._log("search_repository", {"query": query}, f"Found {len(chunks)} relevant files ({engine})")
        return {
            "ok": True,
            "engine": engine,
            "results": [
                {
                    "path": c.path,
                    "lines": [c.start_line, c.end_line],
                    "symbols": c.symbols[:5],
                    "score": round(c.score, 3),
                    "content": c.content[:1800],
                }
                for c in chunks
            ],
        }

    async def _read_file(self, args: dict) -> dict:
        path = str(args.get("path", ""))
        info = self.file_service.read_file(self.clone_path, path)
        lines = info["content"].splitlines()
        start = int(args.get("start_line", 1) or 1)
        end = int(args.get("end_line", 0) or 0)
        start = max(1, start)
        end = end if end >= start else min(len(lines), start + 250)
        window = lines[start - 1:end]
        numbered = "\n".join(f"{i:>5} | {l}" for i, l in enumerate(window, start=start))
        self._log("read_file", {"path": path}, f"Read {path} lines {start}-{end} of {len(lines)}")
        return {"ok": True, "path": path, "total_lines": len(lines), "window": [start, end], "content": numbered[:9000]}

    async def _structure(self) -> dict:
        overview = {}
        manifest_path = Path(self.clone_path).parent
        ov_path = None
        for candidate in Path(self.clone_path).glob(".codepilot_overview.json"):
            ov_path = candidate
            break
        _ = manifest_path
        if ov_path:
            import json

            overview = json.loads(ov_path.read_text(encoding="utf-8"))
        self._log("get_repository_structure", {}, "Retrieved repository structure")
        compact = {
            "framework": overview.get("framework"),
            "language": overview.get("language"),
            "database": overview.get("database"),
            "testing": overview.get("testing"),
            "architecture": overview.get("architecture"),
            "important_directories": overview.get("important_directories"),
        }
        return {"ok": True, "overview": {k: v for k, v in compact.items() if v}}

    async def _git_diff(self) -> dict:
        try:
            proc = subprocess.run(
                ["git", "-C", self.clone_path, "diff"], capture_output=True, text=True, timeout=15,
            )
            diff = proc.stdout or ""
        except Exception as e:
            diff = ""
            err = str(e)
        else:
            err = ""
        self._log("git_diff", {}, f"Git diff: {len(diff.splitlines())} changed lines" if diff else "No uncommitted changes")
        return {"ok": True, "has_changes": bool(diff), "diff": diff[:8000], "note": err}

    async def _run_tests(self, args: dict) -> dict:
        command = str(args.get("command") or self._detect_test_command())
        argv = TEST_COMMAND_ALLOWLIST.get(command)
        if not argv:
            return {"ok": False, "error": f"Command not allowlisted: {command}"}
        has_node_modules = (Path(self.clone_path) / "node_modules").exists()
        if argv[0] in ("npm", "npx") and not has_node_modules:
            self._log("run_tests", {"command": command}, "Dependencies not installed â€” install to enable test runs")
            return {"ok": False, "error": "node_modules is not installed in the sandboxed working copy. Run 'npm install' there first.", "hint": "Test generation still works; running tests requires installed dependencies."}
        try:
            proc = subprocess.run(argv, cwd=self.clone_path, capture_output=True, text=True, timeout=120, shell=False)
            output = (proc.stdout + "\n" + proc.stderr)[-8000:]
        except subprocess.TimeoutExpired:
            output = "Test run timed out after 120s"
            proc = None
        except FileNotFoundError as e:
            output = f"{e}: runtime unavailable in this environment"
            proc = None
        passed = proc.returncode == 0 if proc else False
        self._log("run_tests", {"command": command}, f"Tests {'passed' if passed else 'failed/errored'}")
        return {"ok": True, "command": command, "exit_code": proc.returncode if proc else None, "passed": passed, "output": output}

