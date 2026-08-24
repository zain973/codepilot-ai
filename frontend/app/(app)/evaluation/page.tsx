"use client";

import { useEffect, useState } from "react";
import { Play, ShieldCheck } from "lucide-react";
import { api, timeAgo } from "@/lib/api";
import type { EvaluationRun, Repository } from "@/lib/types";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { useToast } from "@/components/toast";

export default function EvaluationPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState<string | null>(null);
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function refresh(rid: string) {
    try {
      const all = await api.get<EvaluationRun[]>(`/api/evaluation/runs?repository_id=${rid}`);
      setRuns(all);
    } catch (e: any) {
      toast.toast("error", e.message);
    }
  }

  useEffect(() => {
    api.get<Repository[]>("/api/repositories").then((r) => {
      setRepos(r);
      const ready = r.find((x) => x.status === "ready");
      if (ready) {
        setRepoId(ready.id);
        refresh(ready.id);
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runSuite() {
    if (!repoId) return;
    setBusy(true);
    try {
      await api.post("/api/evaluation/run", { repository_id: repoId });
      toast.toast("success", "Evaluation complete");
      refresh(repoId);
    } catch (e: any) {
      toast.toast("error", e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">RAG evaluation</h1>
          <p className="text-xs text-txt-low mt-1 leading-relaxed">
            Deterministic retrieval benchmarks over a fixed question suite. Measures relevance proxies, expected-file coverage and latency.
            Answer groundedness and citation accuracy are LLM-judged when a key is configured â€” this page never fakes those numbers.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={repoId || ""}
            onChange={(e) => {
              setRepoId(e.target.value);
              refresh(e.target.value);
            }}
            className="rounded-lg border border-edge bg-base-900/70 px-2.5 py-2 text-xs focus:border-cy/50 focus:outline-none"
          >
            <option value="" disabled>Select repository</option>
            {repos.filter((r) => r.status === "ready").map((r) => (
              <option key={r.id} value={r.id}>{r.owner}/{r.name}</option>
            ))}
          </select>
          <Button onClick={runSuite} disabled={busy || !repoId}>
            <Play size={13} /> {busy ? "Runningâ€¦" : "Run evaluation"}
          </Button>
        </div>

        {runs.length === 0 ? (
          <Card>
            <EmptyState
              icon={<ShieldCheck size={18} />}
              title="No evaluation runs yet"
              hint="Run the built-in suite to measure how well retrieval locates authentication, payments, orders and cart logic."
            />
          </Card>
        ) : (
          runs.map((run) => <RunCard key={run.id} run={run} />)
        )}
      </div>
    </div>
  );
}

function RunCard({ run }: { run: EvaluationRun }) {
  const summary = run.summary_json as any;
  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Badge tone="violet">{run.mode}</Badge>
          <span className="text-[11px] text-txt-low">{timeAgo(run.created_at)}</span>
        </div>
        <span className="text-[10.5px] font-mono text-txt-low">total {run.took_ms}ms</span>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <SummaryCell label="Avg relevance proxy" value={summary?.avg_retrieval_relevance} />
        <SummaryCell label="Expected coverage" value={summary ? `${Math.round((summary.expected_coverage_rate ?? 0) * 100)}%` : undefined} />
        <SummaryCell label="Avg latency" value={summary?.avg_latency_ms !== undefined ? `${summary.avg_latency_ms}ms` : undefined} />
      </div>

      <div className="overflow-x-auto rounded-lg border border-edge">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="bg-base-800/70 text-left text-txt-low">
              <th className="px-3 py-2 font-medium">Question</th>
              <th className="px-3 py-2 font-medium">Top file</th>
              <th className="px-3 py-2 font-medium">Score</th>
              <th className="px-3 py-2 font-medium">Coverage</th>
              <th className="px-3 py-2 font-medium">Latency</th>
            </tr>
          </thead>
          <tbody>
            {run.results_json.map((row, i) => (
              <tr key={i} className="border-t border-edge/60">
                <td className="px-3 py-2 text-txt-mid">{row.question}</td>
                <td className="px-3 py-2 font-mono text-cy truncate max-w-52">{row.top_files[0]?.path || "â€”"}</td>
                <td className="px-3 py-2 tabular-nums">{row.top_score.toFixed(2)}</td>
                <td className="px-3 py-2">
                  {row.expected_coverage >= 1 ? (
                    <span className="text-ok">hit</span>
                  ) : row.expected_coverage > 0 ? (
                    <span className="text-warn">partial</span>
                  ) : (
                    <span className="text-err">miss</span>
                  )}
                </td>
                <td className="px-3 py-2 tabular-nums text-txt-low">{row.latency_ms}ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {summary?.note && <p className="text-[10.5px] text-txt-low leading-relaxed">{summary.note}</p>}
    </Card>
  );
}

function SummaryCell({ label, value }: { label: string; value?: any }) {
  return (
    <div className="rounded-lg border border-edge/60 bg-base-800/30 p-3">
      <div className="text-lg font-bold tabular-nums">{value ?? "—"}</div>
      <div className="text-[9.5px] text-txt-low uppercase tracking-wide mt-0.5">{label}</div>
    </div>
  );
}

