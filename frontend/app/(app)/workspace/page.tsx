"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Bug,
  ChevronDown,
  CreditCard,
  FileCode2,
  GitPullRequest,
  KeyRound,
  ListChecks,
  MessageSquarePlus,
  Pin,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  SquareCode,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAgentStream } from "@/lib/useAgentStream";
import { useWorkspace, type ArtifactRef } from "@/lib/store";
import type { AgentAction, Citation, Conversation, Message, Repository, Task } from "@/lib/types";
import { Badge, Button, Card, EmptyState, Skeleton, StatusPill, Textarea } from "@/components/ui";
import { useToast } from "@/components/toast";
import { Markdown } from "@/components/markdown/Markdown";
import { ToolCallCard } from "@/components/workspace/ToolCallCard";
import { DiffViewer } from "@/components/workspace/DiffViewer";
import { cn } from "@/lib/utils";

const DEMO_PROMPTS = [
  "How does authentication work?",
  "Where is payment processing implemented?",
  "Find potential security issues.",
  "Why might checkout fail?",
];

const PROMPT_ICONS = [
  <KeyRound size={13} key="k" />,
  <CreditCard size={13} key="c" />,
  <ShieldAlert size={13} key="s" />,
  <Bug size={13} key="b" />,
];

const ACTIONS: { action: AgentAction; label: string; icon: typeof Bug; needsInput: "message" | "goal" | "error" }[] = [
  { action: "chat", label: "Ask", icon: MessageSquarePlus, needsInput: "message" },
  { action: "bug", label: "Investigate bug", icon: Bug, needsInput: "message" },
  { action: "plan", label: "Plan feature", icon: ListChecks, needsInput: "goal" },
  { action: "tests", label: "Generate tests", icon: SquareCode, needsInput: "goal" },
  { action: "pr", label: "Draft PR", icon: GitPullRequest, needsInput: "goal" },
];

export default function WorkspacePage() {
  const {
    repos,
    setRepos,
    repoId,
    setRepoId,
    conversationId,
    setConversationId,
    contextTab,
    setContextTab,
    sources,
    artifacts,
    activity,
  } = useWorkspace();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [action, setAction] = useState<AgentAction>("chat");
  const [streaming, setStreaming] = useState(false);
  const [statusLine, setStatusLine] = useState<string | null>(null);
  const [errorLine, setErrorLine] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const runAgent = useAgentStream();

  useEffect(() => {
    api.get<Repository[]>("/api/repositories").then((r) => {
      setRepos(r);
      if (!repoId && r.length > 0) {
        const ready = r.find((x) => x.status === "ready") || r[0];
        setRepoId(ready.id);
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadConversations = useCallback(async (rid: string) => {
    const list = await api.get<Conversation[]>(`/api/conversations?repository_id=${rid}`);
    setConversations(list);
  }, []);

  useEffect(() => {
    if (!repoId) return;
    loadConversations(repoId).catch(() => {});
    setMessages([]);
    setConversationId(null);
  }, [repoId, loadConversations, setConversationId]);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    api.get<Message[]>(`/api/conversations/${conversationId}/messages`).then(setMessages).catch(() => {});
  }, [conversationId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, activity, statusLine]);

  const appendToMessage = useCallback((id: string, patch: Partial<Message>) => {
    setMessages((msgs) => msgs.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);

  async function send(text?: string, forcedAction?: AgentAction) {
    const repo = useWorkspace.getState().repos.find((r) => r.id === useWorkspace.getState().repoId);
    if (!repo || streaming) return;
    const content = text ?? input;
    const activeAction = forcedAction ?? action;
    if (!content.trim() && activeAction !== "pr") return;
    setErrorLine(null);

    const placeholderId = `local-${Date.now()}`;
    setMessages((m) => [
      ...m,
      { id: `u-${placeholderId}`, role: "user", content, meta_json: {}, created_at: new Date().toISOString() },
      { id: placeholderId, role: "assistant", content: "", meta_json: {}, created_at: new Date().toISOString() },
    ]);
    setInput("");
    useWorkspace.getState().clearRunState();
    setStreaming(true);
    setStatusLine("Connecting…");

    await runAgent(
      {
        repository_id: repo.id,
        conversation_id: useWorkspace.getState().conversationId,
        action: activeAction,
        message: content,
        goal: content,
      },
      placeholderId,
      appendToMessage,
      {
        onStatus: setStatusLine,
        onToken: () => {},
        onDone: () => {
          setStatusLine(null);
          setStreaming(false);
          const rid = useWorkspace.getState().repoId; if (rid) loadConversations(rid).catch(() => {});
        },
        onError: (msg) => {
          setStatusLine(null);
          setStreaming(false);
          setErrorLine(msg);
          appendToMessage(placeholderId, { meta_json: { error: true } });
        },
      }
    );
  }

  const currentRepo = repos.find((r) => r.id === repoId);

  return (
    <div className="flex h-full min-h-0">
      {/* Conversation rail */}
      <div className="w-56 shrink-0 border-r border-edge/50 flex flex-col bg-base-900/20">
        <div className="p-2.5">
          <Button variant="subtle" size="sm" className="w-full justify-start" onClick={() => { setConversationId(null); setMessages([]); }}>
            <MessageSquarePlus size={14} /> New conversation
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {conversations.map((c) => (
            <ConversationItem
              key={c.id}
              conv={c}
              active={c.id === conversationId}
              onSelect={() => setConversationId(c.id)}
              onChanged={() => repoId && loadConversations(repoId)}
            />
          ))}
        </div>
      </div>

      {/* Center chat */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Repo header */}
        <div className="h-11 shrink-0 border-b border-edge/40 px-4 flex items-center gap-3">
          <RepoSelector />
          {currentRepo?.overview_json?.framework && (
            <Badge tone="violet">{currentRepo.overview_json.framework}</Badge>
          )}
          {currentRepo?.overview_json?.database && <Badge>{currentRepo.overview_json.database}</Badge>}
          <div className="flex-1" />
          {currentRepo && <StatusPill status={currentRepo.status} />}
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
          {messages.length === 0 && !streaming && (
            <div className="max-w-2xl mx-auto pt-8 pb-4">
              <div className="flex flex-col items-center text-center">
                <motion.div
                  initial={{ opacity: 0, scale: .8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: .5 }}
                  className="relative mb-5"
                >
                  <div className="orb absolute inset-0 bg-cy/25 scale-[1.8]" />
                  <div className="relative w-16 h-16 rounded-2xl border border-edge-bright/70 bg-gradient-to-br from-cy/20 to-vi/20 grid place-items-center float-slow">
                    <Sparkles size={24} className="text-cy" />
                  </div>
                </motion.div>
                <h2 className="text-xl font-bold tracking-tight">
                  Ask your codebase <span className="gradient-text">anything</span>
                </h2>
                <p className="mt-2 text-[13px] text-txt-mid max-w-md leading-relaxed">
                  Every answer is grounded in retrieved code and cites exact files and lines. Pick a starter or type below.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 mt-8">
                {DEMO_PROMPTS.map((p, i) => (
                  <motion.button
                    key={p}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: .15 + i * .07 }}
                    onClick={() => send(p)}
                    className="group glass card-hover rounded-xl px-4 py-3.5 text-left"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 rounded-lg border border-edge bg-base-800/80 p-1.5 text-cy group-hover:border-cy/40 transition-colors">
                        {PROMPT_ICONS[i % PROMPT_ICONS.length]}
                      </span>
                      <span className="flex-1">
                        <span className="block text-[13px] text-txt-mid group-hover:text-txt-hi transition-colors leading-snug">{p}</span>
                        <span className="mt-1 block text-[10px] font-mono text-txt-low opacity-0 group-hover:opacity-100 transition-opacity">
                          click to run ↵
                        </span>
                      </span>
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[78%] rounded-2xl rounded-br-md bg-gradient-to-br from-cy/[.16] to-vi/[.14] border border-edge-bright/60 px-4 py-2.5 text-[13.5px] whitespace-pre-wrap shadow-panel">
                  {m.content}
                </div>
              </div>
            ) : (
              <AssistantMessage
                key={m.id}
                message={m}
                isPlaceholder={!m.content && !m.meta_json.error}
                statusLine={i === messages.length - 1 ? statusLine : null}
                toolEvents={i === messages.length - 1 ? activity : []}
                errorLine={i === messages.length - 1 ? errorLine : null}
              />
            )
          )}
        </div>

        {/* Composer */}
        <div className="shrink-0 border-t border-edge/40 p-3 bg-base-900/30 backdrop-blur-sm">
          <div className="glass ring-focus rounded-2xl p-3 transition-all duration-300 max-w-4xl mx-auto">
            <div className="flex items-center gap-1 mb-2.5 flex-wrap">
              {ACTIONS.map((a) => (
                <button
                  key={a.action}
                  onClick={() => setAction(a.action)}
                  disabled={streaming}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-all border",
                    action === a.action
                      ? "border-cy/45 bg-cy/[.12] text-cy shadow-[0_0_18px_-6px_rgba(56,189,248,.5)]"
                      : "border-transparent text-txt-low hover:text-txt-mid hover:bg-base-700/40"
                  )}
                >
                  <a.icon size={12} /> {a.label}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2.5">
              <Textarea
                rows={Math.min(4, Math.max(1, input.split("\n").length))}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={
                  action === "bug"
                    ? "e.g. The login endpoint returns 500 when the user has an expired token"
                    : action === "plan"
                    ? "e.g. Add Google OAuth authentication"
                    : action === "tests"
                    ? "e.g. Generate tests for the order service"
                    : action === "pr"
                    ? "Describe the change set for this PR draft (optional)"
                    : "Ask about the repository…"
                }
                className="border-0 bg-transparent focus:ring-0 px-1.5 py-1.5 max-h-32 text-[13.5px]"
                disabled={streaming}
              />
              <button
                onClick={() => send()}
                disabled={streaming || (!input.trim() && action !== "pr")}
                className="mb-0.5 shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cy via-cy to-vi px-4 h-9 text-xs font-semibold text-base-950 shadow-glow hover:brightness-110 active:scale-[.96] transition-all disabled:opacity-40 disabled:saturate-50"
              >
                {streaming ? (
                  <>
                    <span className="w-3 h-3 rounded-full border-2 border-base-950/70 border-t-transparent animate-spin" />
                    Running…
                  </>
                ) : (
                  <>
                    <Send size={13} /> Run
                    <kbd className="hidden sm:inline-block ml-1 rounded bg-black/20 px-1 py-0.5 text-[9px]">↵</kbd>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Context panel */}
      <ContextPanel
        repo={currentRepo || null}
        tab={contextTab}
        setTab={setContextTab}
        sources={sources}
        artifacts={artifacts}
        activity={activity}
        streaming={streaming}
      />
    </div>
  );
}

function AssistantMessage({
  message,
  statusLine,
  toolEvents,
  errorLine,
  isPlaceholder,
}: {
  message: Message;
  statusLine: string | null;
  toolEvents: any[];
  errorLine: string | null;
  isPlaceholder: boolean;
}) {
  return (
    <div className="flex gap-3.5">
      <div className="mt-0.5 shrink-0 w-8 h-8 rounded-xl bg-gradient-to-br from-cy/30 to-vi/30 border border-edge-bright/70 grid place-items-center shadow-[0_0_16px_-4px_rgba(56,189,248,.4)]">
        <Sparkles size={14} className="text-cy" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="text-[12px] font-semibold text-txt-hi">CodePilot</span>
          <span className="rounded-md border border-vi/30 bg-vi/10 px-1.5 py-px text-[9px] font-mono text-vi uppercase tracking-wider">agent</span>
        </div>

        {toolEvents.length > 0 && <div className="space-y-1.5 mb-3">{toolEvents.map((ev) => <ToolCallCard key={ev.id} event={ev} />)}</div>}

        {statusLine && !message.content && (
          <div className="inline-flex items-center gap-2 text-xs text-cy rounded-full border border-cy/25 bg-cy/[.06] px-3 py-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-cy animate-pulse-soft" /> {statusLine}
          </div>
        )}

        {message.content && (
          <>
            <Markdown content={message.content} />
            <MessageFooter message={message} />
          </>
        )}

        {isPlaceholder && !statusLine && !errorLine && (
          <div className="space-y-2 mt-1">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        )}

        {errorLine && (
          <div className="rounded-xl border border-err/25 bg-err/[.07] px-4 py-3 text-xs text-err mt-1 whitespace-pre-wrap leading-relaxed">{errorLine}</div>
        )}
      </div>
    </div>
  );
}

function MessageFooter({ message }: { message: Message }) {
  const meta = message.meta_json;
  if (!meta.confidence && !meta.usage) return null;
  const tone = meta.confidence?.level === "High" ? "ok" : meta.confidence?.level === "Medium" ? "warn" : "err";
  return (
    <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-edge/40 flex-wrap">
      {meta.confidence && (
        <Badge tone={tone as never}>
          confidence {meta.confidence.level} · {meta.confidence.evidence_count} evidence chunks
        </Badge>
      )}
      {meta.usage?.took_ms !== undefined && <span className="text-[10px] text-txt-low tabular-nums font-mono">{meta.usage.took_ms}ms</span>}
      {meta.usage?.prompt_tokens ? (
        <span className="text-[10px] text-txt-low tabular-nums font-mono">
          {meta.usage.prompt_tokens}+{meta.usage.completion_tokens ?? "?"} tok
        </span>
      ) : null}
    </div>
  );
}

function ConversationItem({
  conv,
  active,
  onSelect,
  onChanged,
}: {
  conv: Conversation;
  active: boolean;
  onSelect: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  async function togglePin(e: React.MouseEvent) {
    e.stopPropagation();
    await api.patch(`/api/conversations/${conv.id}`, { pinned: !conv.pinned });
    onChanged();
  }
  async function remove(e: React.MouseEvent) {
    e.stopPropagation();
    await api.del(`/api/conversations/${conv.id}`);
    toast.toast("info", "Conversation deleted");
    onChanged();
  }
  return (
    <button
      onClick={onSelect}
      className={cn(
        "group w-full text-left rounded-lg px-2.5 py-2 transition-colors border",
        active ? "bg-vi/10 border-vi/25" : "border-transparent hover:bg-base-700/40"
      )}
    >
      <div className={cn("text-[12px] truncate leading-snug", active ? "text-vi" : "text-txt-mid")}>
        {conv.pinned && <Pin size={9} className="inline mr-1 -mt-0.5 text-warn" />}
        {conv.title}
      </div>
      <div className="flex items-center justify-between mt-1 opacity-60 group-hover:opacity-100">
        <span className="text-[10px] text-txt-low">{new Date(conv.updated_at).toLocaleDateString()}</span>
        <span className="flex gap-1.5">
          <PinIconBtn onClick={togglePin} active={conv.pinned} />
          <TrashIconBtn onClick={remove} />
        </span>
      </div>
    </button>
  );
}

function PinIconBtn({ onClick, active }: { onClick: (e: React.MouseEvent) => void; active: boolean }) {
  return (
    <span onClick={onClick} role="button" className={cn("hover:text-warn cursor-pointer", active ? "text-warn" : "text-txt-low")}>
      <Pin size={10} />
    </span>
  );
}
function TrashIconBtn({ onClick }: { onClick: (e: React.MouseEvent) => void }) {
  return (
    <span onClick={onClick} role="button" className="text-txt-low hover:text-err cursor-pointer">
      <Trash2 size={10} />
    </span>
  );
}

function RepoSelector() {
  const { repos, repoId, setRepoId } = useWorkspace();
  const [open, setOpen] = useState(false);
  const current = repos.find((r) => r.id === repoId);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg border border-edge bg-base-800/50 px-2.5 py-1 text-xs hover:border-edge-bright transition-colors"
      >
        <FileCode2 size={12} className="text-cy" />
        <span className="font-medium">{current ? `${current.owner}/${current.name}` : "No repository"}</span>
        <ChevronDown size={12} className="text-txt-low" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute z-40 top-8 left-0 w-64 glass rounded-xl shadow-panel p-1.5 space-y-0.5">
            {repos.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setRepoId(r.id);
                  setOpen(false);
                }}
                className={cn(
                  "w-full text-left rounded-lg px-2.5 py-2 text-xs hover:bg-base-700/50 transition-colors",
                  r.id === repoId && "bg-cy/10 text-cy"
                )}
              >
                <div className="font-medium truncate">{r.owner}/{r.name}</div>
                <div className="text-[10px] text-txt-low flex items-center gap-1.5 mt-0.5">
                  <span className={r.status === "ready" ? "text-ok" : r.status === "error" ? "text-err" : "text-warn"}>â—</span>
                  {r.branch} Â· {r.primary_language || "unknown"}
                </div>
              </button>
            ))}
            {repos.length === 0 && <div className="px-3 py-3 text-xs text-txt-low">Connect a repository first.</div>}
          </div>
        </>
      )}
    </div>
  );
}

const CONTEXT_TABS = [
  { id: "overview", label: "Overview" },
  { id: "sources", label: "Sources" },
  { id: "artifacts", label: "Artifacts" },
  { id: "activity", label: "Activity" },
] as const;

function ContextPanel({
  repo,
  tab,
  setTab,
  sources,
  artifacts,
  activity,
  streaming,
}: {
  repo: Repository | null;
  tab: string;
  setTab: (t: never) => void;
  sources: Citation[];
  artifacts: ArtifactRef[];
  activity: any[];
  streaming: boolean;
}) {
  return (
    <aside className="hidden xl:flex w-72 shrink-0 border-l border-edge/50 bg-base-900/20 flex-col">
      <div className="h-11 shrink-0 border-b border-edge/40 flex items-stretch px-1.5">
        {CONTEXT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as never)}
            className={cn(
              "px-2.5 text-[11px] font-medium relative",
              tab === t.id ? "text-cy" : "text-txt-low hover:text-txt-mid"
            )}
          >
            {t.label}
            {t.id === "sources" && sources.length > 0 && <CountDot n={sources.length} />}
            {tab === t.id && <span className="absolute bottom-0 inset-x-2 h-px bg-cy" />}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {tab === "overview" && <OverviewTab repo={repo} />}
        {tab === "sources" && <SourcesTab sources={sources} />}
        {tab === "artifacts" && <ArtifactsTab artifacts={artifacts} />}
        {tab === "activity" && <ActivityTab activity={activity} streaming={streaming} />}
      </div>
    </aside>
  );
}

function CountDot({ n }: { n: number }) {
  return <span className="ml-1 inline-flex items-center justify-center rounded-full bg-vi/20 text-vi text-[9px] w-3.5 h-3.5 align-middle">{n}</span>;
}

function OverviewTab({ repo }: { repo: Repository | null }) {
  if (!repo) return <div className="text-xs text-txt-low">No repository selected.</div>;
  if (repo.status !== "ready") return <div className="text-xs text-txt-low">Index this repository to build its overview.</div>;
  const ov = repo.overview_json || {};
  const rows = [
    ["Framework", ov.framework],
    ["Language", ov.language],
    ["Database", ov.database],
    ["Auth", ov.authentication],
    ["Testing", ov.testing],
    ["Architecture", ov.architecture],
  ].filter(([, v]) => v);
  return (
    <>
      <Card className="p-3.5 space-y-2">
        {rows.map(([k, v]) => (
          <div key={k as string} className="flex items-baseline justify-between gap-3 text-[11.5px]">
            <span className="text-txt-low shrink-0">{k}</span>
            <span className="text-right text-txt-mid font-medium truncate">{v as string}</span>
          </div>
        ))}
      </Card>
      {ov.languages && ov.languages.length > 0 && (
        <Card className="p-3.5 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-txt-low">Languages</div>
          {ov.languages.slice(0, 6).map((l) => (
            <div key={l.language}>
              <div className="flex justify-between text-[10.5px] text-txt-mid mb-0.5">
                <span>{l.language}</span>
                <span>{l.percent}%</span>
              </div>
              <div className="h-1 rounded bg-base-700 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-cy to-vi" style={{ width: `${l.percent}%` }} />
              </div>
            </div>
          ))}
        </Card>
      )}
      {ov.env_variables && ov.env_variables.length > 0 && (
        <Card className="p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-txt-low mb-2">Environment variables (.env.example)</div>
          <div className="flex flex-wrap gap-1">
            {ov.env_variables.slice(0, 12).map((v) => (
              <code key={v} className="rounded bg-base-800 border border-edge/60 px-1 py-0.5 text-[9.5px] font-mono text-txt-mid">{v}</code>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

function SourcesTab({ sources }: { sources: Citation[] }) {
  const openFile = useWorkspace((s) => s.openFile);
  if (sources.length === 0) return <div className="text-xs text-txt-low">Sources cited by the latest answer appear here.</div>;
  return (
    <>
      <div className="text-[10px] uppercase tracking-wider text-txt-low px-1">Evidence used ({sources.length})</div>
      {sources.map((s, i) => (
        <button
          key={i}
          onClick={() => openFile(s.path, s.start, s.end)}
          className="w-full text-left rounded-lg border border-edge bg-base-800/40 p-2.5 hover:border-vi/40 transition-colors group"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-vi">
            <FileCode2 size={11} />
            <span className="truncate flex-1">{s.path}</span>
          </div>
          <div className="text-[10px] text-txt-low mt-0.5">Lines {s.start}–{s.end}</div>
          {s.snippet && (
            <pre className="mt-1.5 rounded bg-base-950/70 p-2 text-[10px] font-mono text-txt-mid max-h-16 overflow-hidden leading-snug">
              {s.snippet.split("\n").slice(0, 4).join("\n")}
            </pre>
          )}
        </button>
      ))}
    </>
  );
}

function ArtifactsTab({ artifacts }: { artifacts: ArtifactRef[] }) {
  if (artifacts.length === 0)
    return <div className="text-xs text-txt-low">Plans, proposed changesets and PR drafts generated during this session appear here.</div>;
  return (
    <>
      {artifacts.map((a, i) => (
        <Card key={i} className="p-3 space-y-1.5">
          <div className="flex items-center gap-2">
            <Badge tone={a.kind === "plan" ? "cyan" : a.kind === "pr_draft" ? "violet" : "warn"}>
              {a.kind.replace("_", " ")}
            </Badge>
            {a.lines_added !== undefined && (
              <span className="text-[10px] font-mono">
                <span className="text-ok">+{a.lines_added}</span> <span className="text-err">âˆ’{a.lines_removed}</span>
              </span>
            )}
          </div>
          {a.title && <div className="text-xs font-medium truncate">{a.title}</div>}
          {a.files !== undefined && <div className="text-[10px] text-txt-low">{a.files} file(s) proposed</div>}
        </Card>
      ))}
      <Button variant="outline" size="sm" className="w-full" onClick={() => (window.location.href = "/prs")}>
        Review & apply changes
      </Button>
    </>
  );
}

function ActivityTab({ activity, streaming }: { activity: any[]; streaming: boolean }) {
  if (activity.length === 0)
    return <div className="text-xs text-txt-low">Tool executions (searches, file reads, diffs, test runs) are traced here.</div>;
  return (
    <>
      {activity.map((ev) => <ToolCallCard key={ev.id} event={ev} />)}
      {streaming && <div className="text-[10px] text-cy animate-pulse-soft pl-1">agent working…</div>}
    </>
  );
}




