"use client";

import { useEffect, useState } from "react";
import { GitBranch, Globe, RefreshCw, Trash2, FolderGit2 } from "lucide-react";
import { api, formatBytes, timeAgo } from "@/lib/api";
import type { Repository, Task } from "@/lib/types";
import { Badge, Button, Card, EmptyState, Input, Modal, StatusPill } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useWorkspace } from "@/lib/store";

export default function RepositoriesPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectOpen, setConnectOpen] = useState(false);
  const [indexTasks, setIndexTasks] = useState<Record<string, Task>>({});
  const toast = useToast();
  const nonce = useWorkspace((s) => s.connectModalNonce);

  async function refresh() {
    try {
      setRepos(await api.get<Repository[]>("/api/repositories"));
    } catch (e: any) {
      toast.toast("error", e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (nonce > 0) setConnectOpen(true);
  }, [nonce]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startIndex(repo: Repository) {
    try {
      await api.post(`/api/repositories/${repo.id}/index`);
      toast.toast("info", `Indexing started for ${repo.name}`);
      setTimeout(refresh, 600);
    } catch (e: any) {
      toast.toast("error", e.message);
    }
  }

  async function removeRepo(repo: Repository) {
    if (!confirm(`Disconnect and remove ${repo.owner}/${repo.name}? The local index will be deleted.`)) return;
    try {
      await api.del(`/api/repositories/${repo.id}`);
      toast.toast("info", `${repo.name} removed`);
      refresh();
    } catch (e: any) {
      toast.toast("error", e.message);
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Repositories</h1>
            <p className="text-xs text-txt-low mt-1">Connect public GitHub repositories. Private repos need GITHUB_TOKEN on the backend.</p>
          </div>
          <Button onClick={() => setConnectOpen(true)}>
            <Globe size={14} /> Connect repository
          </Button>
        </div>

        {loading ? (
          <div className="grid md:grid-cols-2 gap-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <Card key={i} className="h-44 animate-pulse opacity-50"><span /></Card>
            ))}
          </div>
        ) : repos.length === 0 ? (
          <Card>
            <EmptyState
              icon={<FolderGit2 size={20} />}
              title="No repositories connected"
              hint="Paste a GitHub URL to clone, parse and index a codebase â€” or sign in with the demo account to explore ShopFlow."
              action={<Button variant="outline" size="sm" className="mt-2" onClick={() => setConnectOpen(true)}>Connect your first repo</Button>}
            />
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {repos.map((r) => (
              <RepoCard key={r.id} repo={r} onIndex={() => startIndex(r)} onDelete={() => removeRepo(r)} />
            ))}
          </div>
        )}
      </div>

      <ConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} onConnected={refresh} />
    </div>
  );
}

function RepoCard({ repo, onIndex, onDelete }: { repo: Repository; onIndex: () => void; onDelete: () => void }) {
  const ov = repo.overview_json || {};
  return (
    <Card className="p-4 flex flex-col hover:border-edge-bright transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold truncate">{repo.name}</span>
            <StatusPill status={repo.status} />
            {repo.is_demo && <Badge tone="violet">demo</Badge>}
          </div>
          <div className="text-[11px] text-txt-low font-mono mt-0.5 truncate">{repo.owner}/{repo.name}</div>
        </div>
        <div className="flex gap-1 shrink-0">
          <Button variant="ghost" size="sm" onClick={onIndex} title="Re-index" disabled={repo.provider !== "github" && !repo.is_demo}>
            <RefreshCw size={13} />
          </Button>
          {!repo.is_demo && (
            <Button variant="ghost" size="sm" onClick={onDelete} title="Remove" className="hover:text-err">
              <Trash2 size={13} />
            </Button>
          )}
        </div>
      </div>

      {repo.description && <p className="text-[11.5px] text-txt-mid mt-2 line-clamp-2 leading-relaxed">{repo.description}</p>}

      <div className="flex flex-wrap gap-1.5 mt-3">
        {repo.primary_language && <Badge tone="cyan">{repo.primary_language}</Badge>}
        {ov.framework && ov.framework !== "Unknown" && <Badge tone="violet">{ov.framework}</Badge>}
        {ov.database && <Badge>{ov.database}</Badge>}
        {ov.testing && ov.testing !== "None detected" && <Badge tone="ok">{ov.testing.split(",")[0]}</Badge>}
      </div>

      <div className="mt-3 pt-3 border-t border-edge/40 grid grid-cols-3 gap-2 text-center text-[10px] text-txt-low">
        <div>
          <div className="text-txt-mid font-semibold text-xs tabular-nums">{repo.file_count || "â€”"}</div>files
        </div>
        <div>
          <div className="text-txt-mid font-semibold text-xs tabular-nums">{repo.size_bytes ? formatBytes(repo.size_bytes) : "â€”"}</div>indexed size
        </div>
        <div>
          <div className="text-txt-mid font-semibold text-xs">{timeAgo(repo.last_indexed_at)}</div>last index
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-txt-low font-mono">
        <GitBranch size={10} /> {repo.branch}
        {ov.api_routes_count ? <span className="ml-2">Â· {ov.api_routes_count} API routes detected</span> : null}
      </div>
    </Card>
  );
}

function ConnectModal({ open, onClose, onConnected }: { open: boolean; onClose: () => void; onConnected: () => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const repo = await api.post<Repository>("/api/repositories/connect", { url });
      toast.toast("success", `Connected ${repo.name} â€” cloning & indexing in the background`);
      setUrl("");
      onClose();
      onConnected();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Connect a GitHub repository">
      <form onSubmit={connect} className="space-y-4">
        <div>
          <label className="text-xs text-txt-mid mb-1 block">Repository URL or owner/name</label>
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/vercel/next.js"
            required
            autoFocus
          />
          <p className="mt-1.5 text-[10.5px] text-txt-low leading-relaxed">
            Public repositories only. The default branch is used automatically; you can re-index other branches after connecting.
          </p>
        </div>
        {error && <div className="rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-xs text-err">{error}</div>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Validating with GitHubâ€¦" : "Validate & connect"}
        </Button>
        <p className="text-[10px] text-txt-low text-center">
          The repo is cloned server-side, parsed into chunks, and embedded for retrieval.
        </p>
      </form>
    </Modal>
  );
}

