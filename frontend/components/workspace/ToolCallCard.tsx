"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileText,
  FolderTree,
  GitBranch,
  Loader2,
  PlayCircle,
  ScanSearch,
  Wrench,
} from "lucide-react";
import type { LiveToolEvent } from "@/lib/store";

const TOOL_META: Record<string, { icon: typeof Wrench; tint: string }> = {
  search_repository: { icon: ScanSearch, tint: "text-cy" },
  read_file: { icon: FileText, tint: "text-sky-300" },
  get_repository_structure: { icon: FolderTree, tint: "text-vi" },
  git_diff: { icon: GitBranch, tint: "text-warn" },
  run_tests: { icon: PlayCircle, tint: "text-ok" },
};

export function ToolCallCard({ event }: { event: LiveToolEvent }) {
  const [open, setOpen] = useState(false);
  const meta = TOOL_META[event.tool] || { icon: Wrench, tint: "text-txt-low" };
  const Icon = meta.icon;
  return (
    <div className="rounded-xl border border-edge/70 bg-base-900/60 overflow-hidden text-xs card-hover">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-base-800/50 transition-colors text-left"
      >
        {event.running ? (
          <Loader2 size={13} className="text-cy animate-spin shrink-0" />
        ) : (
          <span className="w-4 h-4 grid place-items-center rounded-full bg-ok/15 text-ok shrink-0 text-[9px]">✓</span>
        )}
        <Icon size={12.5} className={`${meta.tint} shrink-0`} />
        <span className="font-mono text-cy/90">{event.tool}</span>
        <span className="flex-1 truncate text-txt-mid">
          {event.summary || (event.running ? "running…" : "done")}
        </span>
        {event.duration_ms !== undefined && (
          <span className="text-txt-low tabular-nums font-mono">{event.duration_ms}ms</span>
        )}
        {open ? <ChevronDown size={13} className="text-txt-low" /> : <ChevronRight size={13} className="text-txt-low" />}
      </button>
      {open && (
        <div className="border-t border-edge/60 px-3.5 py-3 space-y-2.5 bg-base-950/60">
          {event.args && Object.keys(event.args).length > 0 && (
            <div>
              <div className="text-[9.5px] uppercase tracking-[.14em] text-txt-low mb-1">Arguments</div>
              <pre className="rounded-lg bg-base-900 border border-edge/50 p-2.5 font-mono text-[11px] text-txt-mid overflow-x-auto">
                {JSON.stringify(event.args, null, 2)}
              </pre>
            </div>
          )}
          {event.preview && (
            <div>
              <div className="text-[9.5px] uppercase tracking-[.14em] text-txt-low mb-1">Result preview</div>
              <pre className="rounded-lg bg-base-900 border border-edge/50 p-2.5 font-mono text-[11px] text-txt-mid overflow-x-auto max-h-44 overflow-y-auto">
                {JSON.stringify(event.preview, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
