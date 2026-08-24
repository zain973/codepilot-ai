# CodePilot AI

**Your AI Engineering Copilot — Understand. Build. Debug. Ship.**

CodePilot AI is a full-stack platform that indexes entire repositories into a hybrid retrieval engine and gives an engineering agent real tools: code search, file reads, git diffs, test runs, and structured change proposals. Every answer is grounded in your actual code with file-and-line citations.

> This is not a chat wrapper. It is a RAG + agentic system with repository indexing, tool calling, evaluation, observability, and human-in-the-loop change review.

---

## Screens

| Landing | Workspace |
|---|---|
| Hero with animated pipeline (Repository → Understanding → RAG → Agent → Tools → Implementation), feature grid | Three-panel IDE layout: conversations · streaming chat with live tool traces · context panel with sources, artifacts, activity |

Other surfaces: **Dashboard** (stats + activity), **Repositories** (connect/index), **Code Search** (natural language), **AI Tasks** (indexing + plan approval), **Changes & PRs** (reviewable diffs), **Evaluation**, **Settings** (provider status). `⌘K` opens the command palette everywhere.

---

## Features

- **Repository understanding** — languages, frameworks, database, auth stack, testing tools, entry points, API routes, env variable names, important directories
- **Real RAG pipeline** — language-aware chunking → metadata extraction → embeddings (optional) → vector store → hybrid retrieval (BM25 + vectors)
- **Agentic loop with tool calling** — search, read files, repo structure, git diff, run tests; every call streamed to the UI
- **Streaming answers with citations** — `[[file.ts:42-91]]` rendered as clickable chips that open the file at those lines
- **Bug investigation / error analysis / implementation plans / test generation / PR drafting** — each a distinct agent action
- **Human-approved changes only** — generated code lands as *proposed changesets* with server-computed diffs; "Apply" writes to the sandboxed working copy, never silently
- **Persistent conversations** per repository with rename/pin/delete/search
- **RAG evaluation suite** — deterministic retrieval benchmarks (relevance proxy, expected-file coverage, latency); LLM-judged metrics when a key is configured
- **Observability** — retrieval/LLM latencies, token usage, event history (`GET /api/observability/summary`)
- **Security** — scrypt password hashing, httpOnly JWT cookies, path-traversal protection, per-user repository isolation, layered rate limits, security headers
- **Demo mode** — a realistic e-commerce repo (**ShopFlow**) ships bundled and pre-indexes on first boot. Zero setup for reviewers.

---

## Architecture

```mermaid
flowchart LR
    subgraph Frontend [Next.js 14 · TypeScript]
        UI[Workspace UI]
    end
    subgraph Backend [FastAPI]
        API[REST + SSE APIs]
        AGENT[Agent Runner]
        RAG[RAG Engine]
        TOOLS[Toolbox]
    end
    DB[(SQLite / PostgreSQL)]
    VS[(Local store / Qdrant)]
    LLM[OpenAI-compatible / Anthropic]
    GH[GitHub API]

    UI -->|HTTP/SSE via rewrites| API
    API --> AGENT --> LLM
    AGENT --> TOOLS --> RAG
    RAG -->|vectors| VS
    RAG -->|chunks + BM25| DB
    API <--> DB
    API --> GH
```

Full diagrams: [`docs/architecture.md`](docs/architecture.md) · pipeline details: [`docs/rag.md`](docs/rag.md) · agent design: [`docs/agent.md`](docs/agent.md) · endpoints: [`docs/api.md`](docs/api.md)

---

## Tech Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 14 (App Router), TypeScript strict, Tailwind CSS, Framer Motion, Zustand, react-markdown |
| Backend | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2 (async) |
| AI | Provider abstraction: OpenAI-compatible SDK + Anthropic SDK behind one interface |
| Retrieval | Pure-Python BM25Okapi + pluggable dense embeddings; local persisted vector store or Qdrant |
| Database | SQLite (dev default) or PostgreSQL via `DATABASE_URL` |
| Infra | Docker Compose: frontend + backend + Postgres |

---

## System Design Highlights

**RAG pipeline** — files are filtered by type/size, split on top-level declaration boundaries (functions/classes/types) with sliding-window fallback, tagged with symbols and line ranges, embedded in batches when a provider is configured, and always indexed lexically (BM25 over camelCase/snake_case-aware tokenization). Hybrid scores are normalized and combined (BM25 0.62 / vector 0.38) with symbol/path boosts.

**Agent loop** — a ReAct-style cycle: retrieve top-k chunks as mandatory grounding context → LLM with tool schemas → execute chosen tools server-side → feed results back → synthesize answer with mandatory inline citations. Structured artifacts (`artifact:plan`, `artifact:file`, `artifact:pr` fenced JSON blocks) are parsed, validated, and persisted as reviewable objects — never applied silently.

**Confidence** — an explicitly *estimated* label (High/Medium/Low) derived from evidence count and relevance scores. The UI states it is not a mathematical probability.

---

## Local Development

```bash
# 1. Backend
cd backend
python -m venv .venv
.venv\Scripts\activate            # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
copy ..\.env.example .env         # add OPENAI_API_KEY or ANTHROPIC_API_KEY
uvicorn app.main:app --port 8000  # demo workspace seeds itself here

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                       # proxies /api/* -> :8000 automatically

# 3. Tests
cd backend
pytest ../tests -q
```

Open http://localhost:3000 → **Try the demo workspace** → ask *"How does authentication work?"*

---

## Environment Variables

See [.env.example](.env.example). Required for generation: one of `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`. Everything else degrades gracefully and honestly:

| Missing | Behavior |
|---|---|
| LLM key | Search, indexing, overview, citations work. Generation endpoints return a clear config error. |
| Embeddings key | BM25-only lexical retrieval (flagged in `/health`, search results, eval runs). |
| Qdrant | Built-in local persisted vector store. |
| GITHUB_TOKEN | Public repos fully supported; PR creation disabled. |

---

## Deployment

```bash
docker compose -f docker/docker-compose.yml up --build
```

- **Frontend → Vercel**: set `BACKEND_URL` to your backend URL at build time.
- **Backend → Render/Railway/Fly**: single container from `docker/Dockerfile.backend`; set `DATABASE_URL` to managed Postgres, optionally `QDRANT_URL` to Qdrant Cloud.
- Health check: `GET /health` returns provider status.
- Production hardening: set `SECRET_KEY`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`.

---

## Testing

```bash
cd backend && pytest ../tests -q     # 10 tests: chunker, BM25, indexing,
                                     # incremental skip, overview detection,
                                     # auth flow, API integration, RAG roundtrip
```

---

## Demo Prompts (ShopFlow)

- How does authentication work?
- Where is payment processing implemented?
- Find potential security issues.
- Why might checkout fail?
- Generate tests for the order service.
- Create a plan to add Google OAuth.
- Explain the database architecture.
- Find duplicated logic.

The demo repo contains seeded, realistic defects (expired-token 500s, a pre-commit charge race, duplicated discount rules) so these prompts produce genuinely interesting grounded analyses.

---

## Known Limitations

- Private repos require `GITHUB_TOKEN`; no GitHub OAuth app flow yet.
- Symbol extraction is regex-based (not tree-sitter); exotic syntax may chunk imperfectly.
- Test execution requires dependencies installed in the working copy; it reports honestly otherwise.
- Evaluation measures retrieval deterministically; LLM-judged groundedness requires a configured provider.
- Single-node background indexing (no Celery/queue); fine for repos up to a few thousand files.

## Future Improvements

- GitHub OAuth + webhooks for auto-reindex on push
- Tree-sitter parsers for precise symbol graphs & cross-file references
- pgvector/Qdrant hybrid scoring with rerankers (cross-encoder)
- Celery workers + incremental watch mode
- Multi-tenant RBAC, audit log export
- Inline diff editor for editing proposed changes before applying
