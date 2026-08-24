"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ListTodo } from "lucide-react";
import { api, timeAgo } from "@/lib/api";
import type { Task } from "@/lib/types";
import { Badge, Button, Card, EmptyState, StatusPill } from "@/components/ui";
import { useToast } from "@/components/toast";

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const toast = useToast();

  async function refresh() {
    try {
      setTasks(await api.get<Task[]>("/api/tasks?limit=60"));
    } catch (e: any) {
      toast.toast("error", e.message);
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function approve(task: Task, decision: boolean) {
    try {
      await api.post(`/api/plans/${task.id}/approve`, { decision });
      if (decision) toast.toast("success", "Plan approved — open the workspace and choose 'Generate tests' or ask to implement it via a new run with action 'implement'.");
      else toast.toast("info", "Plan rejected");
      refresh();
    } catch (e: any) {
      toast.toast("error", e.message);
    }
  }

  const pending = tasks.filter((t) => t.status === "awaiting_approval");

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto p-6 space-y-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">AI tasks</h1>
          <p className="text-xs text-txt-low mt-1">Background indexing jobs, implementation plans awaiting approval, and other agent activity.</p>
        </div>

        {pending.length > 0 && (
          <Card className="p-4 border-warn/30">
            <h2 className="text-[13px] font-semibold text-warn mb-3">Awaiting your approval</h2>
            <div className="space-y-3">
              {pending.map((t) => (
                <div key={t.id} className="rounded-lg border border-edge bg-base-900/50 p-3.5">
                  <div className="text-sm font-medium">{(t.result_json?.plan as any)?.title || t.title}</div>
                  {(t.result_json?.plan as any)?.summary && (
                    <p className="text-xs text-txt-mid mt-1 leading-relaxed">{(t.result_json as any).plan.summary}</p>
                  )}
                  {Array.isArray((t.result_json as any)?.plan?.steps) && (
                    <ol className="mt-2 space-y-1 list-decimal list-inside text-[11.5px] text-txt-mid marker:text-cy/70">
                      {(t.result_json as any).plan.steps.map((s: any, i: number) => (
                        <li key={i}>{s.title || s.description}</li>
                      ))}
                    </ol>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <Badge tone="violet">complexity: {(t.result_json as any)?.plan?.estimated_complexity || "?"}</Badge>
                    <div className="flex-1" />
                    <Button size="sm" onClick={() => approve(t, true)}>Approve plan</Button>
                    <Button size="sm" variant="danger" onClick={() => approve(t, false)}>Reject</Button>
                    <Link href="/workspace"><Button size="sm" variant="outline">Open workspace</Button></Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {tasks.length === 0 ? (
          <Card>
            <EmptyState icon={<ListTodo size={18} />} title="No tasks yet" hint="Repository indexing and agent planning runs are tracked here." />
          </Card>
        ) : (
          <div className="space-y-2.5">
            {tasks.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TaskRow({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const running = task.status === "running" || task.status === "queued";
  return (
    <Card className="p-3.5 cursor-pointer hover:border-edge-bright transition-colors" >
      <div className="flex items-center gap-3" onClick={() => setOpen(!open)}>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium truncate">{task.title}</div>
          <div className="text-[10.5px] text-txt-low mt-0.5">{timeAgo(task.created_at)} · {task.type}</div>
        </div>
        <StatusPill status={task.status} />
      </div>
      {running && (
        <div className="mt-2.5 h-1 rounded bg-base-700 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-cy to-vi transition-all duration-500" style={{ width: `${Math.max(task.progress, 4)}%` }} />
        </div>
      )}
      {!running && (task.stage || task.error) && (
        <div className={`text-[11px] mt-1.5 ${task.error ? "text-err" : "text-txt-low"}`}>{task.error || task.stage}</div>
      )}
      {open && Object.keys(task.result_json).length > 0 && (
        <pre className="mt-3 rounded-lg bg-base-950/80 border border-edge p-3 text-[10.5px] font-mono text-txt-mid overflow-x-auto max-h-56 overflow-y-auto">
          {JSON.stringify(task.result_json, null, 2)}
        </pre>
      )}
    </Card>
  );
}
