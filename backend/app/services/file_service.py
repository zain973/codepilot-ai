from __future__ import annotations

from pathlib import Path

from app.core.config import Settings
from app.core.errors import NotFoundError, ValidationError


class FileService:
    def __init__(self, settings: Settings):
        self.settings = settings

    def resolve(self, clone_path: str, rel_path: str) -> Path:
        root = Path(clone_path).resolve()
        target = (root / rel_path).resolve()
        if not str(target).startswith(str(root)):
            raise ValidationError("Invalid file path")
        return target

    def read_file(self, clone_path: str, rel_path: str) -> dict:
        p = self.resolve(clone_path, rel_path)
        if not p.exists() or not p.is_file():
            raise NotFoundError(f"File '{rel_path}' not found")
        try:
            text = p.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            raise ValidationError(f"File '{rel_path}' is binary or unreadable")
        from app.rag.languages import detect_language

        _, lang = detect_language(rel_path)
        lines = text.splitlines()
        if len(lines) > 3000:
            lines = lines[:3000]
            text = "\n".join(lines)
        return {"path": rel_path, "language": lang, "content": text, "total_lines": len(p.read_text(encoding='utf-8', errors='ignore').splitlines())}

    def list_dir(self, clone_path: str, rel_path: str = "") -> list[dict]:
        base = self.resolve(clone_path, rel_path or ".")
        if not base.exists():
            raise NotFoundError("Directory not found")
        out = []
        for e in sorted(base.iterdir(), key=lambda x: (x.is_file(), x.name.lower())):
            if e.name in {".git", "node_modules", ".next", "dist", "__pycache__"}:
                continue
            out.append({"name": e.name, "path": e.relative_to(Path(clone_path)).as_posix(), "type": "dir" if e.is_dir() else "file"})
        return out
