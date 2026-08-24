"use client";

import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { FileCode2 } from "lucide-react";
import { useWorkspace } from "@/lib/store";

const CITATION_RE = /\[\[([^\]:\]]+):(\d+)-(\d+)\]\]/g;

export function transformCitations(markdown: string): string {
  return markdown.replace(CITATION_RE, (_m, path, start, end) => `[${start}](cite://${path}:${start}-${end})`);
}

export const Markdown = memo(function Markdown({ content }: { content: string }) {
  return (
    <div className="markdown-body text-[13.5px]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={{
          a: ({ href, children }) => {
            if (href && href.startsWith("cite://")) {
              return <CitationLink href={href}>{children}</CitationLink>;
            }
            return (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {transformCitations(content)}
      </ReactMarkdown>
    </div>
  );
});

function CitationLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  const openFile = useWorkspace((s) => s.openFile);
  if (!href) return null;
  const rest = href.slice("cite://".length);
  const lastColon = rest.lastIndexOf(":");
  const path = rest.slice(0, lastColon);
  const [startStr, endStr] = rest.slice(lastColon + 1).split("-");
  return (
    <button
      onClick={() => openFile(path, Number(startStr), Number(endStr))}
      className="inline-flex items-center gap-0.5 rounded-md border border-vi/40 bg-vi/10 px-1.5 py-px text-[10.5px] font-mono text-vi hover:bg-vi/25 transition-colors align-baseline mx-0.5"
      title={`Open ${path}:${startStr}-${endStr}`}
    >
      <FileCode2 size={10} />
      {path.split("/").pop()}:{startStr}
    </button>
  );
}
