# API Reference

Base URL: `/api` (auth via httpOnly `cp_session` JWT cookie, or `Authorization: Bearer`).
Errors: `{"error": "message"}` with 4xx/5xx. Unauthenticated non-auth routes → 401.

## Health
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | status + provider config (llm/embeddings/vector/github) |

## Auth
| Method | Path | Body |
|---|---|---|
| POST | `/api/auth/register` | `{email, password(min8), name?}` |
| POST | `/api/auth/login` | `{email, password}` |
| POST | `/api/auth/demo` | — (demo mode only) |
| POST | `/api/auth/logout` | — |
| GET | `/api/auth/me` | → user |

## Repositories
| Method | Path | Notes |
|---|---|---|
| GET | `/api/repositories` | list owned repos |
| POST | `/api/repositories/connect` | `{url}` public GitHub URL; clones + indexes in background |
| GET | `/api/repositories/{id}` | detail incl. overview |
| DELETE | `/api/repositories/{id}` | removes record, working tree, index |
| POST | `/api/repositories/{id}/index` | re-index (incremental) → `{task_id}` |
| GET | `/api/repositories/{id}/overview` | detected stack JSON |
| GET | `/api/repositories/{id}/branches` | from GitHub API |
| GET | `/api/repositories/{id}/files?path=` | file content (traversal-safe) |
| GET | `/api/repositories/{id}/tree?path=` | directory listing |

## Conversations & chat
| Method | Path | Notes |
|---|---|---|
| GET | `/api/conversations?repository_id=` | pinned-first |
| POST | `/api/conversations` | `{repository_id, title?}` |
| PATCH | `/api/conversations/{id}` | `{title?, pinned?}` |
| DELETE | `/api/conversations/{id}` | cascades messages |
| GET | `/api/conversations/{id}/messages` | ordered history |
| POST | `/api/chat/stream` | SSE. Body: `{repository_id, conversation_id?, action, message?, path?, symbol?, error_output?, goal?, plan_task_id?}` |

### SSE events
`meta` · `status` · `tool_start` · `tool_end(summary,duration_ms,preview)` · `token` · `citations(sources[])` · `artifact(changeset|plan|pr_draft)` · `done(conversation_id, message_id, usage, confidence)` · `error(kind)`

## Search & analysis
| Method | Path | Body |
|---|---|---|
| POST | `/api/search` | `{repository_id, query, k≤30}` → ranked chunks w/ scores + engine |

## Changesets & PRs
| Method | Path | Notes |
|---|---|---|
| GET | `/api/changesets?repository_id=` | proposed/applied/rejected |
| GET | `/api/changesets/{id}` | incl. per-file unified diffs |
| POST | `/api/changesets/{id}/apply` | writes to sandboxed working copy |
| POST | `/api/changesets/{id}/reject` | — |
| GET | `/api/prs?repository_id=` | drafts |
| POST | `/api/prs/{id}/create` | `{head, base}` real PR via GitHub API (requires GITHUB_TOKEN) |

## Tasks & plans
| Method | Path | Notes |
|---|---|---|
| GET | `/api/tasks` / `/api/tasks/{id}` | indexing jobs, plan tasks |
| POST | `/api/plans/{task_id}/approve` | `{decision: bool}` |

## Evaluation & observability
| Method | Path | Notes |
|---|---|---|
| POST | `/api/evaluation/run` | fixed suite → metrics |
| GET | `/api/evaluation/runs?repository_id=` | history |
| GET | `/api/observability/summary` | counts, avg latencies by type, token usage window, recent events |

Rate limits: general `240/min`, agent endpoints `30/min` per client IP (configurable).
