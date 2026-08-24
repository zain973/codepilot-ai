from __future__ import annotations

import re
from dataclasses import dataclass, field

LANGUAGE_BY_EXT: dict[str, str] = {
    ".ts": "typescript", ".tsx": "typescript", ".js": "javascript", ".jsx": "javascript",
    ".mjs": "javascript", ".cjs": "javascript", ".py": "python", ".rb": "ruby",
    ".go": "go", ".rs": "rust", ".java": "java", ".kt": "kotlin", ".swift": "swift",
    ".cs": "csharp", ".cpp": "cpp", ".cc": "cpp", ".hpp": "cpp", ".h": "c",
    ".c": "c", ".php": "php", ".sql": "sql", ".sh": "shell", ".bash": "shell",
    ".yml": "yaml", ".yaml": "yaml", ".json": "json", ".toml": "toml",
    ".md": "markdown", ".css": "css", ".scss": "scss", ".html": "html",
    ".vue": "vue", ".svelte": "svelte", ".prisma": "prisma", ".tf": "terraform",
}

DECL_PATTERNS: dict[str, list[re.Pattern]] = {
    "typescript": [
        re.compile(r"^(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(async\s+)?(function\*?|class|interface|type|enum|const|let)\s+([A-Za-z_$][\w$]*)"),
    ],
    "javascript": [
        re.compile(r"^(?:export\s+)?(?:default\s+)?(async\s+)?(function\*?|class)\s+([A-Za-z_$][\w$]*)"),
        re.compile(r"^(?:export\s+)?(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\(|function)"),
    ],
    "python": [
        re.compile(r"^(async\s+)?def\s+([A-Za-z_]\w*)"),
        re.compile(r"^class\s+([A-Za-z_]\w*)"),
    ],
    "go": [re.compile(r"^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)"), re.compile(r"^type\s+([A-Za-z_]\w*)\s+")],
    "rust": [re.compile(r"^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)"), re.compile(r"^\s*(?:pub\s+)?(?:struct|enum|trait)\s+([A-Za-z_]\w*)")],
    "java": [re.compile(r"^\s*(?:public|private|protected)?\s*(?:final\s+)?(?:abstract\s+)?(class|interface|enum)\s+(\w+)")],
    "ruby": [re.compile(r"^\s*def\s+([\w.?!=]+)"), re.compile(r"^\s*(class|module)\s+(\w+)")],
}

CODE_EXTS = set(DECL_PATTERNS.keys()) | {".jsx", ".tsx", ".cc", ".hpp"}

IGNORE_DIRS = {
    ".git", "node_modules", "__pycache__", ".venv", "venv", "env", ".next", "dist",
    "build", "out", ".turbo", ".cache", "coverage", ".pytest_cache", ".mypy_cache",
    "vendor", "target", ".idea", ".vscode", ".gradle", "bin", "obj", "*.egg-info",
}

BINARY_EXTS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".pdf", ".zip", ".gz",
    ".tar", ".rar", ".7z", ".exe", ".dll", ".so", ".dylib", ".woff", ".woff2",
    ".ttf", ".otf", ".eot", ".mp4", ".mp3", ".wav", ".mov", ".avi", ".sqlite",
    ".db", ".pyc", ".class", ".jar", ".wasm", ".lock",
}


@dataclass
class SourceFile:
    path: str
    ext: str
    language: str
    size: int


@dataclass
class Chunk:
    id: str
    repo_id: str
    path: str
    language: str
    start_line: int
    end_line: int
    content: str
    symbols: list[str] = field(default_factory=list)
    kind: str = "block"

    def to_meta(self) -> dict:
        return {
            "path": self.path,
            "language": self.language,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "symbols": self.symbols,
            "kind": self.kind,
        }


def detect_language(path: str) -> tuple[str, str]:
    lower = path.lower()
    for ext, lang in LANGUAGE_BY_EXT.items():
        if lower.endswith(ext):
            return ext, lang
    return "", "text"


def is_binary_ext(ext: str) -> bool:
    return ext in BINARY_EXTS


def _decl_kind(lang: str, line: str) -> tuple[str, str] | None:
    pats = DECL_PATTERNS.get(lang)
    if not pats:
        return None
    for pat in pats:
        m = pat.match(line)
        if m:
            groups = [g for g in m.groups() if g]
            keyword = next((g for g in groups if g in {"function", "class", "interface", "type", "enum", "const", "let", "def", "struct", "trait", "module"}), "")
            name = groups[-1] if groups else ""
            if not name:
                return None
            return (keyword or "def", name)
    return None


def split_source(text: str, lang: str, max_lines: int = 120, min_lines: int = 4) -> list[tuple[int, int, str, str]]:
    lines = text.splitlines()
    if not lines:
        return []
    decls: list[tuple[int, str, str]] = []
    for i, line in enumerate(lines):
        d = _decl_kind(lang, line)
        if d:
            decls.append((i, d[0], d[1]))
    segments: list[tuple[int, int, str, str]] = []
    if decls and len(lines) > 4:
        bounds = [i for i, _, _ in decls] + [len(lines)]
        for idx, (start, kind, name) in enumerate(decls):
            end = bounds[idx + 1]
            seg_lines = lines[start:end]
            while len(seg_lines) > max_lines:
                cut = start + max_lines
                segments.append((start, cut, kind, name))
                start, seg_lines = cut, lines[cut:end]
                kind, name = kind + "-cont", name
            if len(seg_lines) >= 1:
                segments.append((start, end, kind, name))
        covered = set()
        for s, e, _, _ in segments:
            covered.update(range(s, e))
        preamble_end = decls[0][0]
        if preamble_end >= min_lines:
            segments.insert(0, (0, preamble_end, "module", ""))
    else:
        step = max_lines
        for s in range(0, len(lines), step):
            e = min(s + step, len(lines))
            segments.append((s, e, "block", ""))
    merged: list[tuple[int, int, str, str]] = []
    for seg in segments:
        if merged and (seg[1] - seg[0]) < 3 and not seg[3]:
            ps, pe, pk, pn = merged[-1]
            merged[-1] = (ps, seg[1], pk, pn)
        else:
            merged.append(seg)
    return [(s, e, k, n) for s, e, k, n in merged if e > s]


def extract_symbols(text: str, lang: str) -> list[str]:
    syms: list[str] = []
    for line in text.splitlines():
        d = _decl_kind(lang, line)
        if d and d[1]:
            syms.append(d[1])
    seen: set[str] = set()
    out: list[str] = []
    for s in syms:
        if s not in seen:
            seen.add(s)
            out.append(s)
    return out[:40]
