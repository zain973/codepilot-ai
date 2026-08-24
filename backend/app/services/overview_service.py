from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from app.rag.languages import IGNORE_DIRS, detect_language


def build_overview(clone_path: str, repo_meta: dict) -> dict:
    root = Path(clone_path)
    if not root.exists():
        return {}
    files = _walk(root)
    languages: dict[str, int] = {}
    total_bytes = 0
    routes: list[dict] = []
    entry_points: list[str] = []
    env_keys: list[str] = []
    test_files = 0

    manifests = _read_manifests(root)

    for path in files:
        rel = path.relative_to(root).as_posix()
        ext = path.suffix.lower()
        size = _safe_size(path)
        total_bytes += size
        _, lang = detect_language(rel)
        if lang != "text":
            languages[lang] = languages.get(lang, 0) + size
        if "test" in rel.lower() or rel.startswith("tests/"):
            test_files += 1
        if ext in {".py", ".ts", ".tsx", ".js", ".jsx", ".go"} and size <= 150_000:
            try:
                text = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            routes.extend(_extract_routes(rel, text))
        if rel in {"main.py", "app.py", "manage.py", "server.ts", "server.js", "index.ts", "index.js"} or rel.endswith(("/main.py", "/server.ts")):
            entry_points.append(rel)

    env_example = root / ".env.example"
    if env_example.exists():
        for line in env_example.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                name = line.split("=", 1)[0].strip()
                if re.match(r"^[A-Z][A-Z0-9_]+$", name):
                    env_keys.append(name)

    langs_sorted = sorted(languages.items(), key=lambda kv: kv[1], reverse=True)
    total_lang = sum(languages.values()) or 1
    primary_language = repo_meta.get("language") or (langs_sorted[0][0].title() if langs_sorted else "")
    language_share = [
        {"language": k, "percent": round(v * 100 / total_lang, 1)} for k, v in langs_sorted[:8]
    ]
    frameworks = _detect_frameworks(manifests, primary_language.lower())
    database = _detect_database(manifests, env_keys, files, root)
    auth = _detect_auth(files, root)
    testing = _detect_testing(manifests, files)
    package_manager = _detect_package_manager(root)

    important_dirs = _important_dirs(files, root)

    architecture = []
    if any(f.startswith(("web/", "src/", "app/", "pages/", "components/")) for f in [p.relative_to(root).as_posix() for p in files]):
        pass
    frontend = any(k in ("react", "vue", "next", "svelte") for k in frameworks)
    backend = any(k in ("express", "fastapi", "flask", "django", "nest", "fastify") for k in frameworks) or any(
        p.name in ("main.py", "server.ts") for p in files
    )
    if frontend:
        architecture.append("Frontend")
    if backend:
        architecture.append("API")
    if database:
        architecture.append("Database")

    return {
        "framework": ", ".join(frameworks[:3]).title() if frameworks else "Unknown",
        "frameworks": frameworks,
        "language": primary_language,
        "languages": language_share,
        "database": database,
        "authentication": auth,
        "testing": testing,
        "package_manager": package_manager,
        "architecture": " + ".join(architecture) if architecture else "Application",
        "entry_points": sorted(set(entry_points))[:10],
        "api_routes_count": len(routes),
        "api_routes_sample": routes[:40],
        "env_variables": env_keys[:30],
        "test_files": test_files,
        "important_directories": important_dirs,
        "file_tree": _file_tree(root, depth=3),
        "description": repo_meta.get("description", ""),
        "stars": repo_meta.get("stars", 0),
    }


def _walk(root: Path) -> list[Path]:
    out: list[Path] = []
    skip_dirs = {d for d in IGNORE_DIRS if not d.startswith("*")}
    import os

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in skip_dirs]
        for fn in filenames:
            out.append(Path(dirpath) / fn)
    return out


def _safe_size(p: Path) -> int:
    try:
        return p.stat().st_size
    except OSError:
        return 0


def _read_json(path: Path) -> Any | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _read_manifests(root: Path) -> dict[str, Any]:
    manifests: dict[str, Any] = {}
    pkg = _read_json(root / "package.json")
    if pkg:
        manifests["package.json"] = pkg
    req = root / "requirements.txt"
    if req.exists():
        manifests["requirements.txt"] = req.read_text(encoding="utf-8", errors="ignore").splitlines()
    pyproject_toml = root / "pyproject.toml"
    if pyproject_toml.exists():
        manifests["pyproject.toml"] = pyproject_toml.read_text(encoding="utf-8", errors="ignore")
    go_mod = root / "go.mod"
    if go_mod.exists():
        manifests["go.mod"] = go_mod.read_text(encoding="utf-8", errors="ignore")
    cargo = root / "Cargo.toml"
    if cargo.exists():
        manifests["Cargo.toml"] = cargo.read_text(encoding="utf-8", errors="ignore")
    compose = _read_json(root / "docker-compose.yml")
    if compose is None:
        compose = _read_json(root / "docker-compose.yaml")
    if compose:
        manifests["compose"] = compose
    return manifests


def _all_deps(manifests: dict[str, Any]) -> set[str]:
    deps: set[str] = set()
    pkg = manifests.get("package.json") or {}
    deps |= set((pkg.get("dependencies") or {}).keys())
    deps |= set((pkg.get("devDependencies") or {}).keys())
    reqs = manifests.get("requirements.txt") or []
    for line in reqs:
        name = re.split(r"[<>=~!\[]", line.strip())[0].strip().lower()
        if name:
            deps.add(name.replace("_", "-"))
    for key in ("go.mod", "Cargo.toml"):
        content = manifests.get(key)
        if isinstance(content, str):
            for m in re.finditer(r"^[\t ]*(?:[\w\-./]+ )?([\w\-./]+)\s+v?[\d.]", content, re.M):
                deps.add(m.group(1).lower())
    return deps


def _detect_frameworks(manifests: dict, primary: str) -> list[str]:
    deps = _all_deps(manifests)
    found = []
    mapping = {
        "next": ["next"], "react": ["react", "react-dom"], "vue": ["vue"],
        "svelte": ["svelte"], "angular": ["@angular/core"],
        "express": ["express"], "fastify": ["fastify"], "nest": ["@nestjs/core"],
        "fastapi": ["fastapi"], "flask": ["flask"], "django": ["django"],
        "prisma": ["prisma", "@prisma/client"], "typeorm": ["typeorm"],
        "tailwindcss": ["tailwindcss"], "graphql": ["graphql", "apollo-server", "@apollo/server"],
        "gin": ["gin-gonic/gin"], "fiber": ["gofiber/fiber"],
    }
    for framework, keys in mapping.items():
        if any(k in deps for k in keys):
            found.append(framework)
    if not found and "fastapi" in str(manifests.get("pyproject.toml", "")):
        found.append("fastapi")
    return found


def _detect_database(manifests: dict, env_keys: list[str], files: list[Path], root: Path) -> str:
    deps = _all_deps(manifests)
    env_blob = " ".join(env_keys).lower()
    if "pg" in env_blob or "postgres" in env_blob:
        return "PostgreSQL"
    if any(k in deps for k in ("psycopg2", "psycopg2-binary", "asyncpg", "pg", "postgres")):
        return "PostgreSQL"
    if any(k in deps for k in ("mysql2", "mysqlclient", "mariadb")):
        return "MySQL"
    if "mongoose" in deps or "mongodb" in env_blob or "mongo" in deps:
        return "MongoDB"
    if "redis" in deps or "redis" in env_blob:
        return "Redis"
    if "prisma" in deps or "sqlite3" in deps or "better-sqlite3" in deps or "aiosqlite" in deps:
        schema_files = [f for f in files if f.suffix in (".sql", ".db", ".sqlite")]
        if any("sqlite" in f.name.lower() for f in schema_files):
            return "SQLite"
        return "SQL (Prisma/ORM)"
    sql_files = [f for f in files if f.suffix == ".sql"]
    if sql_files:
        sample = ""
        try:
            sample = sql_files[0].read_text(encoding="utf-8", errors="ignore").lower()
        except OSError:
            pass
        if "postgres" in sample or "serial" in sample:
            return "PostgreSQL"
        return "SQL"
    return ""


def _detect_auth(files: list[Path], root: Path) -> str:
    hits: Counter_str = {}
    keywords = {
        "jwt": r"\bjwt\b|jsonwebtoken|jose",
        "oauth": r"\boauth|google-auth|passport-google",
        "passport": r"passport",
        "next-auth": r"next-auth",
        "bcrypt": r"bcrypt",
        "session": r"express-session|session\(",
    }
    checked = 0
    import os as _os

    skip_dirs = {d for d in IGNORE_DIRS if not d.startswith("*")}
    for dirpath, dirnames, filenames in _os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in skip_dirs]
        for fn in filenames:
            p = Path(dirpath) / fn
            if p.suffix.lower() not in (".ts", ".js", ".py", ".tsx", ".go"):
                continue
            try:
                if p.stat().st_size > 100_000:
                    continue
                text = p.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            checked += 1
            low = text.lower()
            for label, pat in keywords.items():
                if label not in hits and re.search(pat, low):
                    hits[label] = True
            if checked > 400:
                break
    order = ["next-auth", "oauth", "passport", "jwt", "session", "bcrypt"]
    found = [o for o in order if o in hits]
    return ", ".join(found[:3]).upper() if found else ""


class Counter_str(dict):
    pass


def _detect_testing(manifests: dict, files: list[Path]) -> str:
    deps = _all_deps(manifests)
    found = []
    for tool, keys in {
        "jest": ["jest"], "vitest": ["vitest"], "mocha": ["mocha"], "playwright": ["@playwright/test"],
        "cypress": ["cypress"], "pytest": ["pytest"], "unittest": [], "go-test": [], "cargo-test": [],
    }.items():
        if any(k in deps for k in keys):
            found.append(tool)
    names = [f.name.lower() for f in files]
    if "pytest" not in found and any(n in ("pytest.ini", "conftest.py") for n in names):
        found.append("pytest")
    if not found and any(n.endswith(".test.ts") or n.endswith(".test.js") or n == "conftest.py" for n in names):
        found.append("test-files-detected")
    return ", ".join(found[:4]) if found else "None detected"


def _detect_package_manager(root: Path) -> str:
    checks = [("pnpm-lock.yaml", "pnpm"), ("yarn.lock", "yarn"), ("bun.lockb", "bun"), ("package-lock.json", "npm"),
              ("poetry.lock", "poetry"), ("uv.lock", "uv"), ("Pipfile.lock", "pipenv"),
              ("requirements.txt", "pip"), ("go.sum", "go modules"), ("Cargo.lock", "cargo")]
    for fname, label in checks:
        if (root / fname).exists():
            return label
    return ""


ROUTE_PATTERNS = [
    re.compile(r"(?:router|app|server)\.(get|post|put|patch|delete|use)\(\s*['\"`]([^'\"`]+)['\"`]"),
    re.compile(r"@(?:router|app|blueprint)\.(get|post|put|patch|delete)\(\s*['\"`]([^'\"`]*)['\"`]"),
    re.compile(r"HandleFunc\(\s*[\"']([^\"']+)[\"']"),
]


def _extract_routes(rel: str, text: str) -> list[dict]:
    routes = []
    for pat in ROUTE_PATTERNS:
        for m in pat.finditer(text):
            method = m.group(1).upper()
            path = m.group(2)
            line_no = text[: m.start()].count("\n") + 1
            routes.append({"method": method, "path": path, "file": rel, "line": line_no})
            if len(routes) > 200:
                return routes
    return routes


def _important_dirs(files: list[Path], root: Path) -> list[str]:
    counts: dict[str, int] = {}
    for p in files[:5000]:
        parts = p.relative_to(root).parts
        top = "/".join(parts[:2]) if len(parts) > 1 else parts[0]
        if not top.startswith(".") and top not in ("node_modules",):
            counts[top] = counts.get(top, 0) + 1
    ranked = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)
    dirs = [k for k, v in ranked if v >= 2][:8]
    return dirs


def _file_tree(root: Path, depth: int = 3, max_entries: int = 300) -> list[dict]:
    result: list[dict] = []

    def rec(dir_path: Path, level: int, prefix: str) -> None:
        if level > depth or len(result) > max_entries:
            return
        try:
            entries = sorted(dir_path.iterdir(), key=lambda e: (e.is_file(), e.name.lower()))
        except OSError:
            return
        for e in entries:
            if len(result) > max_entries:
                return
            if e.name in IGNORE_DIRS or e.name.startswith(".git"):
                continue
            rel = e.relative_to(root).as_posix()
            node = {"name": e.name, "path": rel, "type": "dir" if e.is_dir() else "file"}
            result.append(node)
            if e.is_dir():
                rec(e, level + 1, prefix)
    rec(root, 1, "")
    return result
