-- 0001_init.sql — initial schema
-- Note: the backend auto-creates this schema via SQLAlchemy metadata
-- (app/db/session.py:init_db). These scripts exist for ops teams that
-- prefer explicit, reviewable migrations against managed PostgreSQL.

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(32) PRIMARY KEY,
    email VARCHAR(320) UNIQUE NOT NULL,
    name VARCHAR(120) DEFAULT '',
    hashed_password VARCHAR(256) NOT NULL,
    is_demo BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS repositories (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(20) DEFAULT 'github',
    owner VARCHAR(200) DEFAULT '',
    name VARCHAR(200) NOT NULL,
    url TEXT DEFAULT '',
    branch VARCHAR(200) DEFAULT 'main',
    status VARCHAR(30) DEFAULT 'connected',
    clone_path TEXT DEFAULT '',
    primary_language VARCHAR(60) DEFAULT '',
    file_count INTEGER DEFAULT 0,
    size_bytes INTEGER DEFAULT 0,
    languages_json JSONB DEFAULT '{}',
    overview_json JSONB DEFAULT '{}',
    description TEXT DEFAULT '',
    is_demo BOOLEAN DEFAULT FALSE,
    last_indexed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_repos_user ON repositories(user_id);

CREATE TABLE IF NOT EXISTS conversations (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    repository_id VARCHAR(32) NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    title VARCHAR(300) DEFAULT 'New conversation',
    pinned BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
    id VARCHAR(32) PRIMARY KEY,
    conversation_id VARCHAR(32) NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL,
    content TEXT DEFAULT '',
    meta_json JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    repository_id VARCHAR(32) REFERENCES repositories(id) ON DELETE CASCADE,
    type VARCHAR(40) NOT NULL,
    title VARCHAR(300) DEFAULT '',
    status VARCHAR(30) DEFAULT 'queued',
    progress REAL DEFAULT 0,
    stage VARCHAR(120) DEFAULT '',
    result_json JSONB DEFAULT '{}',
    error TEXT DEFAULT '',
    requires_approval BOOLEAN DEFAULT FALSE,
    approved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS changesets (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    repository_id VARCHAR(32) NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    kind VARCHAR(30) DEFAULT 'code',
    title VARCHAR(300) DEFAULT '',
    summary TEXT DEFAULT '',
    files_json JSONB DEFAULT '[]',
    status VARCHAR(30) DEFAULT 'proposed',
    lines_added INTEGER DEFAULT 0,
    lines_removed INTEGER DEFAULT 0,
    source_task_id VARCHAR(32),
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pr_drafts (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    repository_id VARCHAR(32) NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    title VARCHAR(300) DEFAULT '',
    body_markdown TEXT DEFAULT '',
    changeset_ids_json JSONB DEFAULT '[]',
    status VARCHAR(30) DEFAULT 'draft',
    github_pr_url TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS evaluation_runs (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    repository_id VARCHAR(32) NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    mode VARCHAR(30) DEFAULT 'retrieval_only',
    results_json JSONB DEFAULT '[]',
    summary_json JSONB DEFAULT '{}',
    took_ms INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_events (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(32),
    repository_id VARCHAR(32),
    type VARCHAR(50) NOT NULL,
    latency_ms INTEGER DEFAULT 0,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    payload_json JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT now()
);
