"use client";

import { useMemo } from "react";

interface DiffLine {
  type: "add" | "remove" | "context" | "meta";
  text: string;
}

export function parseDiff(diff: string): DiffLine[] {
  return diff.split("\n").map((line) => {
    if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("@@") || line.startsWith("diff ") || line.startsWith("index ")) {
      return { type: "meta", text: line };
    }
    if (line.startsWith("+")) return { type: "add", text: line };
    if (line.startsWith("-")) return { type: "remove", text: line };
    return { type: "context", text: line };
  });
}

export function DiffViewer({ diff, compact }: { diff: string; compact?: boolean }) {
  const lines = useMemo(() => parseDiff(diff), [diff]);
  if (!diff.trim()) return <div className="text-xs text-txt-low italic p-2">No changes</div>;
  return (
    <div className="rounded-lg border border-edge overflow-hidden bg-base-950/80">
      <div className={`font-mono ${compact ? "text-[11px]" : "text-[12px]"} leading-[1.55]`}>
        {lines.map((l, i) => (
          <div
            key={i}
            className={
              l.type === "add"
                ? "bg-ok/10 text-ok px-3 whitespace-pre-wrap break-all"
                : l.type === "remove"
                ? "bg-err/10 text-err px-3 whitespace-pre-wrap break-all"
                : l.type === "meta"
                ? "bg-base-800/70 text-vi/90 px-3 select-none"
                : "text-txt-mid px-3 whitespace-pre-wrap break-all"
            }
          >
            {l.text || " "}
          </div>
        ))}
      </div>
    </div>
  );
}
