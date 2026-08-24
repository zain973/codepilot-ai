# Agent Architecture

## Actions

The same runner powers all workflows via an `action` parameter, each with a dedicated system prompt and tool allowlist:

| action | purpose | artifacts produced |
|---|---|---|
| `chat` | grounded Q&A | citations |
| `explain` | deep code explanation (file/symbol injected as context) | citations |
| `bug` | structured investigation: symptom → evidence → root cause → fix + patch + regression tests | changeset |
| `analyze_error` | stack-trace mapping to real files | changeset |
| `plan` | implementation plan only — no code | plan task (awaiting approval) |
| `implement` | executes an *approved* plan into complete files | changeset |
| `tests` | unit tests matching project framework/conventions | changeset(kind=tests) |
| `pr` | PR title + markdown body from real diffs | pr_draft |

## The loop

```
system prompt  = base(action rules)
               + repository digest (framework/db/auth/testing from overview)
               + retrieved context blocks [file:start-end]   ← mandatory grounding
               + extra context (pasted error / approved plan / target file)

history        = last 10 persisted messages (conversation memory)

repeat up to agent_max_steps (8):
    result = provider.chat(messages, tools=allowlist, stream=True)
    if tool_calls: execute each via Toolbox; append results; continue
    else: final text
```

## Tool calling

Tools are plain server-side functions with JSON-schema definitions translated per-provider (OpenAI function calling / Anthropic tool use):

- `search_repository(query, k)` — hybrid retrieval
- `read_file(path, start_line?, end_line?)` — numbered window reads
- `get_repository_structure()` — cached overview digest
- `git_diff()` — uncommitted diff of the sandboxed working tree (bug/error actions)
- `run_tests(command)` — allowlisted commands (`npm test`, `pytest`, …), 120s timeout, honest failure reporting

Every call emits `tool_start` / `tool_end` SSE events with duration and a result preview — the UI shows exactly what the agent did. No hidden chain-of-thought is exposed; only concise summaries.

## Structured artifacts

Models emit fenced JSON blocks:

- **```artifact:file** — `{path, action(create|update), new_content}`. The server computes the authoritative unified diff itself (difflib against the working copy) so the UI never displays model-invented diffs. Content becomes a `changesets` row with status `proposed`.
- **```artifact:plan** — steps/affected files/complexity/risks → stored on a task requiring explicit approval.
- **```artifact:pr** — `{title, body_markdown}` → `pr_drafts`.

Malformed artifact JSON is skipped with the surrounding prose preserved — generation never silently claims success.

## Citations & confidence

Citations use inline `[[path:start-end]]`. The backend parses them, verifies they resolve to real indexed content, attaches snippets, strips them from display text, and re-emits them as structured `citations` events (rendered as clickable chips). Confidence is a labeled estimate computed from evidence count × relevance score, with its caveat shown in the UI.

## Provider abstraction

`LLMProvider.chat(messages, tools, on_token)` is implemented by:

- `OpenAICompatProvider` — any OpenAI-compatible API (`OPENAI_BASE_URL` for gateways/Ollama)
- `AnthropicProvider` — native streaming with tool-use block assembly

Both normalize tool-call deltas, usage accounting, and errors into one shape. Adding a provider = one subclass.
