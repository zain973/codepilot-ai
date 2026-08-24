"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bug,
  FolderGit2,
  GitPullRequest,
  ListTodo,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api, formatBytes, timeAgo } from "@/lib/api";
import type { Conversation, EvaluationRun, Repository, Task } from "@/lib/types";
import { Badge, Card, EmptyState, Skeleton, StatusPill } from "@/components/ui";

interface ObsSummary {
  total_events: number;
  events_by_type: Record<string, number>;
  avg_latency_by_type: Record<string, number>;
}

export default function DashboardPage() {
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [obs, setObs] = useState<ObsSummary | null>(null);
  const [evals, setEvals] = useState<EvaluationRun[]>([]);

  useEffect(() => {
    api.get<Repository[]>("/api/repositories").then(setRepos).catch(() => setRepos([]));
    api.get<Task[]>("/api/tasks?limit=6").then(setTasks).catch(() => {});
    api.get<Conversation[]>("/api/conversations").then((c) => setConversations(c.slice(0, 5))).catch(() => {});
    api.get<ObsSummary>("/api/observability/summary").then(setObs).catch(() => {});
    api.get<EvaluationRun[]>("/api/evaluation/runs").then((r) => setEvals(r.slice(0, 3))).catch(() => {});
  }, []);

  const indexed = repos?.filter((r) => r.status === "ready").length ?? 0;
  const activeTasks = tasks.filter((t) => t.status === "running" || t.status === "queued").length;
  const llmCalls = obs?.events_by_type?.llm_call ?? 0;
  const avgLatency = obs?.avg_latency_by_type?.llm_call;

  const stats = [
    { label: "Repositories", value: repos?.length ?? "â€”", icon: FolderGit2, sub: `${indexed} indexed` },
    { label: "AI Tasks", value: tasks.length ? `${tasks.length}+` : "0", icon: ListTodo, sub: `${activeTasks} active` },
    { label: "LLM Calls", value: llmCalls || (obs ? 0 : "â€”"), icon: Sparkles, sub: avgLatency ? `~${avgLatency}ms avg` : "no data yet" },
    { label: "Conversations", value: conversations.length || "â€”", icon: MessageSquare, sub: "recent activity" },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-6xl mx-auto p-6 space-y-7">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-xs text-txt-low mt-1">Repository health, AI activity and recent work at a glance.</p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((s, i) => (
            <Card key={s.label} className="p-4 relative overflow-hidden card-hover top-glow group">
              <div className={`absolute -right-6 -top-6 w-20 h-20 rounded-full blur-2xl transition-opacity ${i % 2 === 0 ? "bg-cy/10 group-hover:bg-cy/20" : "bg-vi/10 group-hover:bg-vi/20"}`} />
              <div className="flex items-center justify-between relative">
                <span className="text-[10.5px] uppercase tracking-[.14em] text-txt-low font-semibold">{s.label}</span>
                <span className={`rounded-lg border border-edge p-1.5 ${i % 2 === 0 ? "bg-cy/10 text-cy" : "bg-vi/10 text-vi"}`}>
                  <s.icon size={13} />
                </span>
              </div>
              <div className="mt-3 text-[26px] leading-none font-bold tabular-nums tracking-tight">{s.value}</div>
              <div className="text-[11px] text-txt-low mt-2">{s.sub}</div>
            </Card>
          ))}
        </div>

        <div className="grid lg:grid-cols-2 gap-5">
          {/* Repositories */}
          <Card className="p-4">
            <SectionHeader title="Repositories" href="/repositories" />
            {repos === null ? (
              <SkeletonList />
            ) : repos.length === 0 ? (
              <EmptyState icon={<FolderGit2 size={18} />} title="No repositories yet" hint="Connect a public GitHub repository to get started." />
            ) : (
              <div className="space-y-2.5">
                {repos.slice(0, 4).map((r) => (
                  <Link key={r.id} href="/workspace" className="flex items-center gap-3 rounded-lg border border-edge/60 bg-base-800/30 px-3 py-2.5 hover:border-cy/40 transition-colors">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium truncate">{r.owner}/{r.name}</div>
                      <div className="text-[10.5px] text-txt-low font-mono">
                        {r.branch} Â· {r.primary_language || "unknown"} Â· {r.file_count || "?"} files{r.size_bytes ? ` Â· ${formatBytes(r.size_bytes)}` : ""}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <StatusPill status={r.status} />
                      <div className="text-[9.5px] text-txt-low">indexed {timeAgo(r.last_indexed_at)}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Recent conversations */}
          <Card className="p-4">
            <SectionHeader title="Recent conversations" href="/workspace" />
            {conversations.length === 0 ? (
              <EmptyState icon={<MessageSquare size={18} />} title="Nothing yet" hint="Start a conversation in the AI workspace." />
            ) : (
              <div className="space-y-2">
                {conversations.map((c) => (
                  <Link key={c.id} href="/workspace" className="block rounded-lg px-3 py-2 border border-transparent hover:border-edge hover:bg-base-800/40 transition-colors">
                    <div className="text-[12.5px] text-txt-mid truncate">{c.title}</div>
                    <div className="text-[10px] text-txt-low mt-0.5">{timeAgo(c.updated_at)}</div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Active tasks */}
          <Card className="p-4">
            <SectionHeader title="AI tasks & indexing" href="/tasks" />
            {tasks.length === 0 ? (
              <EmptyState icon={<ListTodo size={18} />} title="No tasks recorded" hint="Indexing runs and plan approvals show up here." />
            ) : (
              <div className="space-y-2.5">
                {tasks.slice(0, 4).map((t) => (
                  <div key={t.id} className="rounded-lg border border-edge/60 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium truncate">{t.title}</span>
                      <StatusPill status={t.status} />
                    </div>
                    {(t.status === "running" || t.status === "queued") && (
                      <div className="mt-2 h-1 rounded bg-base-700 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-cy to-vi transition-all" style={{ width: `${t.progress}%` }} />
                      </div>
                    )}
                    <div className="text-[10px] text-txt-low mt-1">{t.stage || t.error || t.type}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Observability + evaluation */}
          <Card className="p-4 space-y-4">
            <div>
              <SectionHeader title="System health" href="/settings" hideLink />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <MiniStat label="Retrievals" value={obs?.events_by_type?.retrieval ?? 0} icon={<Activity size={13} />} />
              <MiniStat label="LLM calls" value={llmCalls} icon={<Sparkles size={13} />} />
              <MiniStat label="Avg LLM latency" value={avgLatency ? `${avgLatency}ms` : "â€”"} icon={<Activity size={13} />} />
              <MiniStat label="Eval runs" value={evals.length} icon={<ShieldCheck size={13} />} />
            </div>
            {evals[0]?.summary_json && (
              <div className="rounded-lg border border-vi/25 bg-vi/5 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-medium text-vi">Latest RAG evaluation</span>
                  <Badge tone="violet">{evals[0].mode}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <MetricCell label="relevance" value={(evals[0].summary_json as any).avg_retrieval_relevance} />
                  <MetricCell label="coverage" value={(evals[0].summary_json as any).expected_coverage_rate} />
                  <MetricCell label="latency" value={`${(evals[0].summary_json as any).avg_latency_ms}ms`} />
                </div>
                <Link href="/evaluation" className="block mt-2.5 text-[10.5px] text-cy hover:underline text-right">View evaluation â†’</Link>
              </div>
            )}
          </Card>
        </div>

        {/* Quick actions */}
        <div className="flex flex-wrap gap-3">
          <QuickAction href="/search" icon={<Bug size={13} className="text-warn" />} label="Investigate a bug in code search" />
          <QuickAction href="/repositories" icon={<FolderGit2 size={13} className="text-cy" />} label="Connect a repository" />
          <QuickAction href="/evaluation" icon={<ShieldCheck size={13} className="text-ok" />} label="Run RAG evaluation suite" />
          <QuickAction href="/prs" icon={<GitPullRequest size={13} className="text-vi" />} label="Draft a pull request" />
        </div>
      </div>
    </div>
  );
}

function MetricCell({ label, value }: { label: string; value: any }) {
  return (
    <div>
      <div className="text-sm font-bold tabular-nums">{value ?? "â€”"}</div>
      <div className="text-[9px] text-txt-low uppercase tracking-wide">{label}</div>
    </div>
  );
}

function MiniStat({ label, value, icon }: { label: string; value: any; icon: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-edge/50 bg-base-800/30 p-3">
      <div className="flex items-center gap-1.5 text-txt-low text-[10px] uppercase tracking-wide">{icon}{label}</div>
      <div className="text-lg font-bold tabular-nums mt-1">{value}</div>
    </div>
  );
}

function SectionHeader({ title, href, hideLink }: { title: string; href: string; hideLink?: boolean }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-[13px] font-semibold">{title}</h2>
      {!hideLink && <Link href={href} className="text-[11px] text-cy hover:underline">View all â†’</Link>}
    </div>
  );
}

function QuickAction({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-xl border border-edge bg-base-800/40 px-4 py-2.5 text-xs text-txt-mid hover:border-cy/40 hover:text-txt-hi transition-colors">
      {icon} {label}
    </Link>
  );
}

function SkeletonList() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
    </div>
  );
}


