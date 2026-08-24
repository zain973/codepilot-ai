from __future__ import annotations

import pytest

from app.core.config import Settings


@pytest.fixture
def test_settings(tmp_path) -> Settings:
    settings = Settings(
        data_dir=tmp_path / "data",
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'data' / 'test.db').as_posix()}",
        demo_mode=False,
        secret_key="test-secret-key-for-ci",
    )
    settings.ensure_dirs()
    return settings
