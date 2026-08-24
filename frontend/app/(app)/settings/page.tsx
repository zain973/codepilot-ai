"use client";

import { useEffect, useState } from "react";
import { KeyRound, LogOut, Server, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import type { HealthInfo, User } from "@/lib/types";
import { Badge, Button, Card } from "@/components/ui";
import { useToast } from "@/components/toast";

export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const toast = useToast();

  useEffect(() => {
    api.get<User>("/api/auth/me").then(setUser).catch(() => {});
    api.get<HealthInfo>("/health").then(setHealth).catch(() => {});
  }, []);

  const providerRows: { label: string; value: string; ok: boolean | null }[] = health
    ? [
        { label: "LLM provider", value: health.providers.llm, ok: !health.providers.llm.startsWith("not-configured") },
        { label: "Embeddings", value: health.providers.embeddings, ok: !health.providers.embeddings.includes("bm25-only") },
        { label: "Vector store", value: health.providers.vector_store, ok: true },
        { label: "GitHub token", value: health.providers.github_token ? "configured" : "not set (public repos only)", ok: health.providers.github_token },
      ]
    : [];

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          <p className="text-xs text-txt-low mt-1">Account and backend provider configuration.</p>
        </div>

        <Card className="p-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cy/25 to-vi/25 border border-edge flex items-center justify-center text-lg font-bold">
              {(user?.name || user?.email || "?").charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-semibold">{user?.name || "—"}</div>
              <div className="text-xs text-txt-low">{user?.email}</div>
            </div>
            {user?.is_demo && <Badge tone="violet" className="ml-auto">demo account</Badge>}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => api.post("/api/auth/logout").then(() => (window.location.href = "/login"))}
          >
            <LogOut size={12} /> Sign out
          </Button>
        </Card>

        <Card className="p-4 space-y-3.5">
          <h2 className="text-[13px] font-semibold flex items-center gap-2"><Server size={13} className="text-cy" /> Backend providers</h2>
          {providerRows.length === 0 && <div className="text-xs text-txt-low">Backend unreachable — is the API running?</div>}
          {providerRows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 rounded-lg border border-edge/50 px-3 py-2.5">
              <span className="text-xs text-txt-mid">{row.label}</span>
              <span className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-txt-low max-w-56 truncate">{row.value}</span>
                {row.ok ? (
                  <ShieldCheck size={13} className="text-ok shrink-0" />
                ) : row.ok === false ? (
                  <KeyRound size={13} className="text-warn shrink-0" />
                ) : null}
              </span>
            </div>
          ))}
          {health && !health.providers.llm.startsWith("not") === false && (
            <p className="text-[10.5px] text-txt-low leading-relaxed border-l-2 border-warn/40 pl-2.5">
              Generation features (answers, plans, patches) require an LLM key on the backend:
              set <code className="font-mono text-cy">OPENAI_API_KEY</code> or{" "}
              <code className="font-mono text-cy">ANTHROPIC_API_KEY</code> in <code className="font-mono">backend/.env</code>.
              Search & retrieval work without it.
            </p>
          )}
        </Card>

        <Card className="p-4 space-y-2">
          <h2 className="text-[13px] font-semibold flex items-center gap-2"><ShieldCheck size={13} className="text-ok" /> Security</h2>
          <ul className="text-[11.5px] text-txt-mid space-y-1.5 list-disc list-inside marker:text-cy/60 leading-relaxed">
            <li>Sessions use httpOnly JWT cookies; passwords are hashed with scrypt.</li>
            <li>Secrets live only in backend environment variables — never in prompts or responses.</li>
            <li>Repository data is isolated per user; file access is path-traversal protected.</li>
            <li>All AI endpoints are rate-limited independently of general traffic.</li>
          </ul>
        </Card>

        {health && (
          <div className="text-center font-mono text-[10px] text-txt-low">
            CodePilot AI v{health.version} · env: {health.environment}
            <Button variant="ghost" size="sm" className="ml-3" onClick={() => api.get("/health").then(() => toast.toast("success", "Backend healthy"))}>
              ping /health
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
