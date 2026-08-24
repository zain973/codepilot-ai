"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, GitPullRequest, RotateCcw, X } from "lucide-react";
import { api, timeAgo } from "@/lib/api";
import type { Changeset, PRDraft, Repository } from "@/lib/types";
import { Badge, Button, Card, EmptyState, Input, StatusPill } from "@/components/ui";
import { DiffViewer } from "@/components/workspace/DiffViewer";
import { useToast } from "@/components/toast";
import { useWorkspace } from "@/lib/store";

export default function PRsPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState<string | null>(null);
  const [changesets, setChangesets] = useState<Changeset[]>([]);
  const [drafts, setDrafts] = useState<PRDraft[]>([]);
  const toast = useToast();

  const loadForRepo = useCallback(async (rid: string) => {
    try {
      const [cs, prs] = await Promise.all([
        api.get<Changeset[]>(`/api/changesets?repository_id=${rid}`),
        api.get<PRDraft[]>(`/api/prs?repository_id=${rid}`),
      ]);
      setChangesets(cs);
      setDrafts(prs);
    } catch (e: any) {
      toast.toast("error", e.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.get<Repository[]>("/api/repositories").then((r) => {
      setRepos(r);
      const ready = r.find((x) => x.status === "ready");
      if (ready) {
        setRepoId(ready.id);
        loadForRepo(ready.id);
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto p-6 space-y-7">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Changes & pull requests</h1>
          <p className="text-xs text-txt-low mt-1">
            The agent never modifies files silently. Every proposed change lands here as a reviewable diff.
          </p>
        </div>

        <select
          value={repoId || ""}
          onChange={(e) => {
            setRepoId(e.target.value);
            if (e.target.value) loadForRepo(e.target.value);
          }}
          className="rounded-lg border border-edge bg-base-900/70 px-2.5 py-2 text-xs focus:border-cy/50 focus:outline-none"
        >
          <option value="" disabled>Select repository</option>
          {repos.filter((r) => r.status === "ready").map((r) => (
            <option key={r.id} value={r.id}>{r.owner}/{r.name}</option>
          ))}
        </select>

        <section className="space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2"><RotateCcw size={13} className="text-warn" /> Proposed changesets</h2>
          {changesets.length === 0 ? (
            <Card><EmptyState icon={<GitPullRequest size={18} />} title="No proposed changes yet" hint="Run bug investigation or code generation in the workspace â€” proposed diffs will appear here for review." /></Card>
          ) : (
            changesets.map((cs) => <ChangesetCard key={cs.id} cs={cs} onChanged={() => repoId && loadForRepo(repoId)} />)
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2"><GitPullRequest size={13} className="text-vi" /> PR drafts</h2>
          {drafts.length === 0 ? (
            <Card><EmptyState icon={<GitPullRequest size={18} />} title="No PR drafts yet" hint="Use the workspace 'Draft PR' action to generate a grounded description from your changes." /></Card>
          ) : (
            drafts.map((d) => <PRDraftCard key={d.id} draft={d} repoOwnerName={(() => { const r = repos.find((x) => x.id === d.repository_id); return r ? `${r.owner}/${r.name}` : ""; })()} isDemo={!!repos.find((x) => x.id === d.repository_id)?.is_demo} />)
          )}
        </section>
      </div>
    </div>
  );
}

function ChangesetCard({ cs, onChanged }: { cs: Changeset; onChanged: () => void }) {
  const [detail, setDetail] = useState<Changeset | null>(null);
  const [openFileIdx, setOpenFileIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const openFile = useWorkspace((s) => s.openFile);

  async function expand() {
    if (detail) return setOpenFileIdx(-1), setDetail(null);
    try {
      setDetail(await api.get<Changeset>(`/api/changesets/${cs.id}`));
      setOpenFileIdx(0);
    } catch (e: any) {
      toast.toast("error", e.message);
    }
  }

  async function act(action: "apply" | "reject") {
    setBusy(true);
    try {
      await api.post(`/api/changesets/${cs.id}/${action}`);
      toast.toast(action === "apply" ? "success" : "info", action === "apply" ? "Changes applied to the working copy. Re-index to query the updated code." : "Changes rejected");
      onChanged();
    } catch (e: any) {
      toast.toast("error", e.message);
    } finally {
      setBusy(false);
    }
  }

  const file = detail?.files_json?.[openFileIdx];

  return (
    <Card className="p-4 hover:border-edge-bright transition-colors">
      <div className="flex items-start justify-between gap-3 cursor-pointer" onClick={expand}>
        <div className="min-w-0">
          <div className="text-[13px] font-medium truncate">{cs.title}</div>
          <div className="text-[10.5px] text-txt-low mt-0.5">{timeAgo(cs.created_at)} Â· {cs.kind}</div>
        </div>
        <StatusPill status={cs.status} />
      </div>
      <div className="flex items-center gap-3 mt-2 text-[11px] font-mono">
        <span className="text-ok">+{cs.lines_added}</span>
        <span className="text-err">âˆ’{cs.lines_removed}</span>
      </div>

      {detail && file && (
        <div className="mt-3 space-y-2">
          <div className="flex gap-1.5 flex-wrap">
            {detail.files_json.map((f, i) => (
              <button
                key={i}
                onClick={(e) => { e.stopPropagation(); setOpenFileIdx(i); }}
                className={`rounded-md px-2 py-1 text-[10px] font-mono border transition-colors ${
                  i === openFileIdx ? "border-cy/40 bg-cy/10 text-cy" : "border-edge text-txt-low hover:text-txt-mid"
                }`}
              >
                {f.path.split("/").pop()}
              </button>
            ))}
          </div>
          <DiffViewer diff={file.diff} />
          {file.new_content && (
            <Button variant="ghost" size="sm" onClick={() => openFile(file.path)}>
              Open current file
            </Button>
          )}
        </div>
      )}

      {cs.status === "proposed" && (
        <div className="flex gap-2 mt-3">
          <Button size="sm" onClick={(e) => { e.stopPropagation(); act("apply"); }} disabled={busy}>
            <Check size={12} /> Apply changes
          </Button>
          <Button size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); act("reject"); }} disabled={busy}>
            <X size={12} /> Reject
          </Button>
        </div>
      )}
    </Card>
  );
}

function PRDraftCard({ draft, repoOwnerName, isDemo }: { draft: PRDraft; repoOwnerName: string; isDemo: boolean }) {
  const [copied, setCopied] = useState(false);
  const [head, setHead] = useState("");
  const [base, setBase] = useState("main");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function copyMarkdown() {
    await navigator.clipboard.writeText(`## ${draft.title}\n\n${draft.body_markdown}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function createOnGithub() {
    setBusy(true);
    try {
      const res = await api.post<{ url: string }>(`/api/prs/${draft.id}/create`, { head, base });
      toast.toast("success", `PR created: ${res.url}`);
    } catch (e: any) {
      toast.toast("error", e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="font-medium text-[13px] truncate">{draft.title}</div>
        <StatusPill status={draft.status} />
      </div>
      <pre className="rounded-lg border border-edge bg-base-950/70 p-3.5 text-[11.5px] font-mono whitespace-pre-wrap text-txt-mid leading-relaxed max-h-72 overflow-y-auto">
        {draft.body_markdown}
      </pre>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={copyMarkdown}>
          {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />} Copy markdown
        </Button>
        {!isDemo && (
          <>
            <Input value={head} onChange={(e) => setHead(e.target.value)} placeholder="head branch" className="w-36 h-8 text-xs" />
            <Input value={base} onChange={(e) => setBase(e.target.value)} placeholder="base branch" className="w-28 h-8 text-xs" />
            <Button size="sm" onClick={createOnGithub} disabled={busy || !head.trim()} className="bg-vi/20 border border-vi/40 text-vi hover:bg-vi/30">
              Create on GitHub
            </Button>
          </>
        )}
        {isDemo && <Badge>demo repository â€” local sandbox only</Badge>}
        {repoOwnerName && !isDemo && <span className="text-[10px] text-txt-low font-mono">{repoOwnerName}</span>}
      </div>
    </Card>
  );
}

