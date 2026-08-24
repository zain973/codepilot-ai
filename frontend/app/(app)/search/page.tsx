"use client";

import { useEffect, useState } from "react";
import { FileCode2, Search as SearchIcon, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Repository, SearchResponseData } from "@/lib/types";
import { Badge, Button, Card, EmptyState, Input, Skeleton } from "@/components/ui";
import { useWorkspace } from "@/lib/store";

export default function SearchPage() {
  const { repos, setRepos, repoId, setRepoId } = useWorkspace();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResponseData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openFile = useWorkspace((s) => s.openFile);
  const router = useRouter();

  useEffect(() => {
    if (repos.length === 0) {
      api.get<Repository[]>("/api/repositories").then(setRepos).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = repos.find((r) => r.id === repoId);
  const readyRepos = repos.filter((r) => r.status === "ready");

  async function run(q?: string) {
    const searchQuery = q ?? query;
    if (!repoId || !searchQuery.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await api.post<SearchResponseData>("/api/search", { repository_id: repoId, query: searchQuery, k: 12 }));
    } catch (e: any) {
      setError(e.message);
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto p-6 space-y-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Natural language code search</h1>
          <p className="text-xs text-txt-low mt-1">Hybrid retrieval: BM25 keyword matching + semantic embeddings when configured.</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={repoId || ""}
            onChange={(e) => setRepoId(e.target.value)}
            className="rounded-lg border border-edge bg-base-900/70 px-2.5 py-2 text-xs focus:border-cy/50 focus:outline-none"
          >
            <option value="" disabled>Select repository</option>
            {readyRepos.map((r) => (
              <option key={r.id} value={r.id}>{r.owner}/{r.name}</option>
            ))}
          </select>
          {current?.overview_json?.framework && <Badge tone="violet">{current.overview_json.framework}</Badge>}
        </div>

        <div className="flex gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()}
            placeholder="e.g. Where is JWT authentication handled?"
            className="font-mono text-[13px]"
          />
          <Button onClick={() => run()} disabled={busy || !repoId || !query.trim()}>
            <SearchIcon size={14} /> {busy ? "Searching…" : "Search"}
          </Button>
        </div>

        {error && <div className="rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-xs text-err">{error}</div>}

        {!result && !busy && !error && (
          <Card className="p-6">
            <EmptyState
              icon={<SearchIcon size={18} />}
              title="Search across your indexed codebase"
              hint="Try questions like 'find all database queries' or 'where are payments processed'. Results rank by relevance with file and line references."
            />
          </Card>
        )}

        {busy && (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
          </div>
        )}

        {result && (
          <>
            <div className="flex items-center justify-between text-[11px] text-txt-low">
              <span>{result.results.length} results</span>
              <span className="font-mono">engine: {result.engine} · {result.took_ms}ms</span>
            </div>
            <div className="space-y-3">
              {result.results.map((hit, i) => (
                <ResultCard key={i} hit={hit} onOpen={() => openFile(hit.path, hit.start_line, hit.end_line)} onAsk={() => router.push("/workspace")} />
              ))}
              {result.results.length === 0 && (
                <EmptyState icon={<FileCode2 size={18} />} title="No matching code found" hint="Try different wording — the engine matches identifiers and concepts." />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ResultCard({ hit, onOpen, onAsk }: { hit: SearchResponseData["results"][0]; onOpen: () => void; onAsk: () => void }) {
  return (
    <Card className="p-4 hover:border-cy/30 transition-colors">
      <div className="flex items-center gap-2 mb-2.5">
        <button onClick={onOpen} className="flex items-center gap-1.5 font-mono text-[12px] text-cy hover:underline min-w-0">
          <FileCode2 size={12} /> <span className="truncate">{hit.path}</span>
          <span className="text-txt-low">:{hit.start_line}-{hit.end_line}</span>
        </button>
        <div className="flex-1" />
        <Badge tone={(hit.score > 0.7 ? "ok" : hit.score > 0.4 ? "warn" : "neutral") as never}>
          {(hit.score * 100).toFixed(0)}% match
        </Badge>
      </div>
      <div className="rounded-lg border border-edge/60 bg-base-950/70 overflow-x-auto">
        <pre className="p-3 text-[11px] font-mono text-txt-mid leading-relaxed max-h-44 overflow-y-auto">{hit.snippet}</pre>
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        {hit.symbols.slice(0, 5).map((s) => (
          <Badge key={s}>{s}</Badge>
        ))}
        <div className="flex-1" />
        <Button variant="ghost" size="sm" onClick={onAsk}>
          <Sparkles size={11} /> Ask AI about this
        </Button>
      </div>
    </Card>
  );
}
