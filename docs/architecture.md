# Architecture

## High-level system

```mermaid
flowchart TB
    subgraph Client
        B[Browser]
    end
    subgraph FE[Next.js frontend :3000]
        LP[Landing / Login]
        WS[Workspace · Search · Repos · PRs · Eval]
        RP[Next rewrites /api/* → backend]
    end
    subgraph BE[FastAPI backend :8000]
        MW[Auth · RateLimit · CORS · SecurityHeaders middleware]
        ROUTERS[API routers]
        SVC[Services: indexing · overview · changesets · eval · observability]
        AGENTR[AgentRunner]
        TOOLBX[Toolbox]
        RAGM[RAG: indexer · retriever · BM25 · embeddings]
    end
    subgraph Storage
        SDB[(SQLite / PostgreSQL)]
        FS[(data/repos working trees)]
        IDX[(data/indexes chunks+BM25+vectors)]
        QD[(Qdrant optional)]
    end
    EXT[LLM provider · GitHub API]

    B --> LP & WS
    WS -->|"fetch /api (same-origin)"| RP --> MW --> ROUTERS
    ROUTERS --> SVC
    ROUTERS --> AGENTR
    AGENTR <--> EXT
    AGENTR --> TOOLBX --> RAGM
    SVC --> RAGM
    RAGM --> IDX
    RAGM --> QD
    ROUTERS --> SDB
    SVC --> SDB
    FS -.working tree.-> TOOLBX
```

## Request flows

### Chat (SSE)

```mermaid
sequenceDiagram
    participant UI as Workspace
    participant API as POST /api/chat/stream
    participant A as AgentRunner
    participant R as Retriever
    participant L as LLM
    participant T as Toolbox

    UI->>API: message + action + repo/conversation
    API-->>UI: SSE meta(conversation_id)
    API->>A: run()
    A->>R: hybrid search(query, k=8)
    R-->>A: chunks + engine label
    A-->>UI: SSE status(retrieval_done)
    A->>L: chat(messages, tools)
    loop tool steps (max 8)
        L-->>A: tool_calls
        A-->>UI: SSE tool_start / tool_end
        A->>T: execute server-side
        T-->>A: JSON result
    end
    L-->>A: final text + citations
    A->>API: persist message, artifacts, events
    API-->>UI: SSE citations · artifact · done(confidence, usage)
```

### Repository indexing

```mermaid
sequenceDiagram
    participant UI
    participant API
    participant W as background task
    participant I as Indexer
    participant G as GitHub

    UI->>API: POST /repositories/connect {url}
    API->>G: GET /repos/{owner}/{repo}
    G-->>API: metadata (default_branch…)
    API-->>UI: repository(status=connected)
    API->>W: git clone --depth 1
    W->>I: index_repository()
    I->>I: discover → filter → hash-diff → chunk → symbols
    I->>I: embed batches (if provider) → upsert vectors
    I->>I: rebuild BM25 + manifest
    W-->>UI: repo.status=ready (+overview JSON)
```

## Data model

`users · repositories · conversations · messages · tasks · changesets · pr_drafts · evaluation_runs · ai_events`

Key relationships: a user owns repositories; conversations belong to a (user, repository); agent runs persist `messages` with rich `meta_json` (citations, tool trace, confidence, usage); generated code becomes `changesets` (status proposed → applied/rejected) and plans become `tasks` requiring approval.

## Design principles

1. **Provider abstraction** — `LLMProvider` (OpenAI-compatible + Anthropic) and `EmbeddingProvider` interfaces; swapping vendors is an env-var change.
2. **Honest degradation** — every missing integration has an explicit, surfaced fallback state rather than simulated success.
3. **Human-in-the-loop** — the write path ends at *proposed*, never *applied*.
4. **Per-app settings** — configuration lives on `app.state.settings`, injected everywhere; tests spin up isolated app instances.
