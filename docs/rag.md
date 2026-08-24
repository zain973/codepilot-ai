# RAG Pipeline

```
Repository
  → File Discovery        (os.walk, ignore dirs, size/type caps)
  → File Filtering        (binary ext list, UTF-8 decode guard)
  → Hash Diff             (sha256 per file; unchanged files skipped — incremental indexing)
  → Code Parsing          (per-language declaration regexes: ts/tsx/js/py/go/rust/java/ruby)
  → Chunking              (function/class boundaries; sliding window fallback; oversized split)
  → Metadata Extraction   (symbols, language, path, line range, chunk id = sha1(repo:path:line))
  → Embeddings            (batched text-embedding-3-small via provider; optional)
  → Vector Store          (local persisted JSON+gzip store or Qdrant collection "chunks")
  → Lexical Index         (BM25Okapi over identifier-aware tokens; persisted gzip)
  → Semantic Retrieval    (query embed → cosine top-k, repo-filtered)
  → Context Ranking       (min-max normalized hybrid: BM25 .62 + vector .38, symbol/path boosts)
  → LLM                   (grounded system prompt with [file:start-end] context blocks)
  → Grounded Answer       (mandatory [[file:start-end]] citations → parsed & verified server-side)
```

## Why hybrid?

Pure vector search misses exact identifiers ("PaymentService"); pure keyword misses conceptual queries ("where do we charge customers?"). The combination covers both, and the engine label (`bm25` / `vector` / `hybrid`) is reported in every search response and observability event so retrieval mode is always visible.

## Tokenization details

`BM25Index` splits camelCase (`getUserById` → get user by id), snake_case and hyphenated identifiers, drops a small stopword list, and indexes both sub-tokens and the raw token. This is what makes code-aware lexical search effective without external analyzers.

## Metadata stored per chunk

| field | purpose |
|---|---|
| `path` | citation target + path-boost |
| `start_line`, `end_line` | precise citations, file viewer highlighting |
| `symbols` | symbol chips, boost matching, tool results |
| `language` | filters + syntax highlighting |
| `kind` | class/function/module/block provenance |

## Incremental indexing

A manifest maps every indexed file to its content hash. On re-index, unchanged files are skipped entirely (`files_skipped_unchanged` in the task result), stale chunks from deleted files are removed from the chunk store, vectors and BM25 are rebuilt from the merged set. Verified by unit test.

## Evaluation hooks

`POST /api/evaluation/run` executes a fixed question suite through the same retriever used in chat, reporting relevance proxies, expected-file coverage, latency and the engine used per question. See the Evaluation page.
