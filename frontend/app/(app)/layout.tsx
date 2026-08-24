"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  BotMessageSquare,
  FileSearch,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  ListTodo,
  Settings as SettingsIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { useWorkspace } from "@/lib/store";
import { CommandPalette } from "@/components/CommandPalette";
import { FileViewerModal } from "@/components/workspace/FileViewerModal";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/workspace", label: "AI Workspace", icon: BotMessageSquare },
  { href: "/repositories", label: "Repositories", icon: FolderGit2 },
  { href: "/search", label: "Code Search", icon: FileSearch },
  { href: "/tasks", label: "AI Tasks", icon: ListTodo },
  { href: "/prs", label: "Pull Requests", icon: GitPullRequest },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    api
      .get<User>("/api/auth/me")
      .catch(() => router.replace("/login"));
  }, [router]);

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-14 lg:w-52 shrink-0 border-r border-edge/60 bg-base-900/40 backdrop-blur flex flex-col">
        <Link href="/" className="flex items-center gap-2.5 px-3.5 h-14 border-b border-edge/50">
          <LogoSmall />
          <span className="hidden lg:block font-semibold text-sm tracking-tight">CodePilot AI</span>
        </Link>
        <nav className="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-all duration-200 group ${
                  active
                    ? "text-cy bg-gradient-to-r from-cy/[.14] to-vi/[.08] border border-cy/25 shadow-[0_0_20px_-8px_rgba(56,189,248,.45)]"
                    : "text-txt-mid hover:text-txt-hi hover:bg-base-700/40 border border-transparent"
                }`}
              >
                {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-gradient-to-b from-cy to-vi" />}
                <item.icon size={16} className={`shrink-0 transition-transform group-hover:scale-110 ${active ? "text-cy" : ""}`} />
                <span className="hidden lg:block font-medium">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-2 border-t border-edge/50">
          <button
            onClick={() => api.post("/api/auth/logout").then(() => router.replace("/login"))}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] text-txt-low hover:text-err hover:bg-err/5 transition-colors"
            title="Sign out"
          >
            <LogOutIcon />
            <span className="hidden lg:block">Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 shrink-0 border-b border-edge/50 bg-base-900/30 backdrop-blur flex items-center justify-between px-4">
          <div className="text-xs font-mono text-txt-low truncate">
            {pathname.replace(/^\//, "").split("/")[0] || "dashboard"}
          </div>
          <button
            onClick={() => useWorkspace.getState().setPaletteOpen(true)}
            className="flex items-center gap-2 rounded-lg border border-edge bg-base-800/50 px-2.5 py-1 text-xs text-txt-low hover:border-edge-bright hover:text-txt-mid transition-colors"
          >
            <SearchGlyph /> Search or run a command
            <kbd className="rounded border border-edge bg-base-900 px-1.5 py-0.5 text-[10px] font-sans">âŒ˜K</kbd>
          </button>
        </header>
        <main className="flex-1 min-h-0">{children}</main>
      </div>

      <CommandPalette />
      <FileViewerModal />
    </div>
  );
}

function LogoSmall() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="lgs" x1="0" y1="0" x2="24" y2="24">
          <stop stopColor="#22d3ee" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" stroke="url(#lgs)" strokeWidth="2" />
      <path d="M9 8.5L5.5 12L9 15.5M15 8.5L18.5 12L15 15.5" stroke="url(#lgs)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LogOutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
    </svg>
  );
}

function SearchGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" strokeLinecap="round" />
    </svg>
  );
}



