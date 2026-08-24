"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/lib/store";
import { Modal } from "@/components/ui";

interface Command {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

export function CommandPalette() {
  const open = useWorkspace((s) => s.paletteOpen);
  const setOpen = useWorkspace((s) => s.setPaletteOpen);
  const bumpConnectModal = useWorkspace((s) => s.bumpConnectModal);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useWorkspace.getState().paletteOpen);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  const commands: Command[] = useMemo(() => {
    const nav = (href: string) => () => {
      setOpen(false);
      router.push(href);
    };
    return [
      { id: "search", label: "Search Repository", hint: "natural language code search", run: nav("/search") },
      { id: "new-chat", label: "New Conversation", hint: "AI workspace", run: nav("/workspace") },
      { id: "connect", label: "Connect Repository", hint: "public GitHub URL", run: () => { bumpConnectModal(); setOpen(false); router.push("/repositories"); } },
      { id: "dashboard", label: "Open Dashboard", run: nav("/dashboard") },
      { id: "repos", label: "Manage Repositories", hint: "index · analyze", run: nav("/repositories") },
      { id: "tasks", label: "View AI Tasks", hint: "indexing · plans", run: nav("/tasks") },
      { id: "prs", label: "Pull Requests", hint: "drafts & creation", run: nav("/prs") },
      { id: "settings", label: "Open Settings", run: nav("/settings") },
      { id: "eval", label: "Run Evaluation Suite", hint: "RAG quality metrics", run: nav("/evaluation") },
    ];
  }, [router, setOpen, bumpConnectModal]);

  const filtered = commands.filter(
    (c) => c.label.toLowerCase().includes(query.toLowerCase()) || c.hint?.toLowerCase().includes(query.toLowerCase())
  );

  if (!open) return null;

  return (
    <Modal open onClose={() => setOpen(false)} title={<span className="text-txt-mid">Command palette</span>}>
      <input
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setSelected(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setSelected((s) => Math.min(s + 1, filtered.length - 1));
          if (e.key === "ArrowUp") setSelected((s) => Math.max(s - 1, 0));
          if (e.key === "Enter" && filtered[selected]) {
            filtered[selected].run();
            setQuery("");
          }
        }}
        placeholder="Type a command…"
        className="w-full rounded-lg border border-edge bg-base-900/80 px-3.5 py-2.5 text-sm focus:border-cy/50 focus:outline-none"
      />
      <div className="mt-3 space-y-0.5 max-h-72 overflow-y-auto">
        {filtered.map((c, i) => (
          <button
            key={c.id}
            onClick={() => {
              c.run();
              setQuery("");
            }}
            onMouseEnter={() => setSelected(i)}
            className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
              i === selected ? "bg-cy/10 text-cy" : "text-txt-mid hover:bg-base-700/40"
            }`}
          >
            <span>{c.label}</span>
            {c.hint && <span className="text-[11px] text-txt-low">{c.hint}</span>}
          </button>
        ))}
        {filtered.length === 0 && <div className="px-3 py-6 text-center text-xs text-txt-low">No matching commands</div>}
      </div>
    </Modal>
  );
}
