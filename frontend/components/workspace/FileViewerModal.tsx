"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/store";
import { Modal } from "@/components/ui";

interface FileData {
  path: string;
  language: string;
  content: string;
  total_lines: number;
}

export function FileViewerModal() {
  const target = useWorkspace((s) => s.fileViewerPath);
  const closeFile = useWorkspace((s) => s.closeFile);
  const [file, setFile] = useState<FileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const repoId = useWorkspace((s) => s.repoId);

  useEffect(() => {
    if (!target || !repoId) return;
    setLoading(true);
    setError(null);
    api
      .get<FileData>(`/api/repositories/${repoId}/files?path=${encodeURIComponent(target.path)}`)
      .then(setFile)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [target, repoId]);

  if (!target) return null;

  const lines = file ? file.content.split("\n") : [];
  const highlightStart = target.start ?? 0;
  const highlightEnd = target.end ?? 0;

  return (
    <Modal open onClose={closeFile} wide title={<span className="font-mono text-xs text-txt-mid">{target.path}</span>}>
      {loading && <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-4 w-full" />)}</div>}
      {error && <div className="text-sm text-err">{error}</div>}
      {file && (
        <div>
          <div className="text-[11px] text-txt-low mb-2">
            {file.language} · {file.total_lines} lines
          </div>
          <div className="rounded-lg border border-edge bg-base-950/80 overflow-x-auto">
            <pre className={`font-mono text-[12px] leading-[1.6] p-3`}>
              {lines.map((line, i) => {
                const n = i + 1;
                const highlighted = n >= highlightStart && n <= highlightEnd && highlightEnd > 0;
                return (
                  <div
                    key={n}
                    id={highlighted && n === highlightStart ? "highlight-anchor" : undefined}
                    className={
                      highlighted
                        ? "bg-vi/15 border-l-2 border-vi -ml-1 pl-2"
                        : "border-l-2 border-transparent -ml-1 pl-2"
                    }
                  >
                    <span className="inline-block w-10 select-none text-right mr-3 text-txt-low/60 tabular-nums">{n}</span>
                    <span className="text-txt-mid whitespace-pre-wrap">{line || " "}</span>
                  </div>
                );
              })}
            </pre>
          </div>
        </div>
      )}
    </Modal>
  );
}
