"use client";

import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

type ButtonVariant = "primary" | "ghost" | "outline" | "danger" | "subtle";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-r from-cy-dim via-cy/80 to-vi/70 text-base-950 font-semibold hover:brightness-110 shadow-glow disabled:opacity-50",
  ghost: "text-txt-mid hover:text-txt-hi hover:bg-base-700/60",
  outline: "border border-edge text-txt-mid hover:border-edge-bright hover:text-txt-hi bg-base-800/40",
  danger: "bg-err/15 border border-err/40 text-err hover:bg-err/25",
  subtle: "bg-base-700/50 text-txt-mid hover:bg-base-600 hover:text-txt-hi",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", ...props },
  ref
) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-cy/40 disabled:cursor-not-allowed",
        size === "sm" && "px-2.5 py-1.5 text-xs",
        size === "md" && "px-3.5 py-2 text-sm",
        size === "lg" && "px-5 py-2.5 text-sm",
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
});

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("glass rounded-xl shadow-panel", className)}>{children}</div>;
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "cyan" | "violet" | "ok" | "warn" | "err";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "border-edge text-txt-mid bg-base-800/60",
    cyan: "border-cy/30 text-cy bg-cy/10",
    violet: "border-vi/30 text-vi bg-vi/10",
    ok: "border-ok/30 text-ok bg-ok/10",
    warn: "border-warn/30 text-warn bg-warn/10",
    err: "border-err/30 text-err bg-err/10",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium tracking-wide", tones[tone], className)}>
      {children}
    </span>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(
        "w-full rounded-lg border border-edge bg-base-900/70 px-3 py-2 text-sm text-txt-hi placeholder:text-txt-low focus:border-cy/50 focus:outline-none focus:ring-1 focus:ring-cy/30 transition-colors",
        className
      )}
      {...props}
    />
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-lg border border-edge bg-base-900/70 px-3 py-2 text-sm text-txt-hi placeholder:text-txt-low focus:border-cy/50 focus:outline-none focus:ring-1 focus:ring-cy/30 transition-colors resize-none",
        className
      )}
      {...props}
    />
  );
});

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-lg", className)} />;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] px-4" role="dialog">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          "relative w-full glass rounded-2xl shadow-panel animate-in",
          wide ? "max-w-3xl" : "max-w-md"
        )}
      >
        <div className="flex items-center justify-between border-b border-edge/70 px-5 py-3.5">
          <div className="text-sm font-semibold">{title}</div>
          <button onClick={onClose} className="text-txt-low hover:text-txt-hi transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center gap-3">
      <div className="rounded-2xl border border-edge bg-base-800/50 p-3.5 text-txt-low">{icon}</div>
      <div className="text-sm font-medium">{title}</div>
      {hint && <div className="max-w-xs text-xs text-txt-low leading-relaxed">{hint}</div>}
      {action}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, { tone: "ok" | "cyan" | "warn" | "err" | "neutral"; label: string }> = {
    ready: { tone: "ok", label: "ready" },
    indexing: { tone: "cyan", label: "indexing" },
    cloning: { tone: "cyan", label: "cloning" },
    connected: { tone: "warn", label: "connected" },
    error: { tone: "err", label: "error" },
    completed: { tone: "ok", label: "completed" },
    running: { tone: "cyan", label: "running" },
    queued: { tone: "warn", label: "queued" },
    failed: { tone: "err", label: "failed" },
    proposed: { tone: "warn", label: "proposed" },
    applied: { tone: "ok", label: "applied" },
    rejected: { tone: "err", label: "rejected" },
    approved: { tone: "ok", label: "approved" },
    awaiting_approval: { tone: "warn", label: "needs approval" },
    draft: { tone: "warn", label: "draft" },
    created: { tone: "ok", label: "created" },
    retrieval_only: { tone: "violet" as never, label: status },
  };
  const info = map[status] || { tone: "neutral" as const, label: status };
  return <Badge tone={info.tone}>{info.label}</Badge>;
}
