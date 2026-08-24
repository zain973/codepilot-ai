"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";
import { Button, Card, Input } from "@/components/ui";
import { Logo } from "@/components/Logo";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const demoHint = params.get("demo") === "1";

  useEffect(() => {
    api
      .get<User>("/api/auth/me")
      .then(() => router.replace("/dashboard"))
      .catch(() => {});
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "register") {
        await api.post<{ user: User }>("/api/auth/register", { email, password, name });
      } else {
        await api.post<{ user: User }>("/api/auth/login", { email, password });
      }
      router.replace("/workspace");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin() {
    setBusy(true);
    setError(null);
    try {
      await api.post("/api/auth/demo");
      router.replace("/workspace");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Demo unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="w-full max-w-sm p-7 top-glow relative">
      <h1 className="text-[22px] font-bold tracking-tight">
        {mode === "login" ? "Welcome back" : "Create your account"}
      </h1>
      <p className="mt-1.5 text-xs text-txt-low">Sign in to open your AI engineering workspace.</p>

      <form onSubmit={submit} className="mt-6 space-y-3.5">
        {mode === "register" && (
          <div>
            <label className="text-xs text-txt-mid mb-1.5 block">Name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" required />
          </div>
        )}
        <div>
          <label className="text-xs text-txt-mid mb-1.5 block">Email</label>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="dev@example.com" required />
        </div>
        <div>
          <label className="text-xs text-txt-mid mb-1.5 block">Password</label>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "register" ? "min. 8 characters" : "••••••••"}
            minLength={mode === "register" ? 8 : undefined}
            required
          />
        </div>
        {error && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
            <div className="rounded-lg border border-err/35 bg-err/10 px-3 py-2 text-xs text-err">{error}</div>
          </motion.div>
        )}
        <Button type="submit" className="w-full !py-2.5" size="lg" disabled={busy}>
          {busy ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Working…
            </>
          ) : (
            <>
              {mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={14} />
            </>
          )}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-[11px] text-txt-low">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent via-edge to-transparent" /> or{" "}
        <span className="h-px flex-1 bg-gradient-to-r from-edge to-transparent" />
      </div>

      {demoHint && !error && (
        <div className="mb-3 rounded-lg border border-cy/25 bg-cy/[.06] px-3 py-2 text-[11px] text-cy leading-relaxed">
          Instant access — the ShopFlow repository is pre-indexed and ready.
        </div>
      )}
      <Button variant="outline" className="w-full group" onClick={demoLogin} disabled={busy}>
        <Sparkles size={13} className="text-cy group-hover:scale-110 transition-transform" />
        Try the demo workspace →
      </Button>
      <p className="mt-2.5 text-center text-[10.5px] text-txt-low leading-relaxed">
        Pre-indexed ShopFlow e-commerce repo included — no setup needed.
      </p>

      <button
        onClick={() => setMode(mode === "login" ? "register" : "login")}
        className="mt-5 w-full text-center text-xs text-txt-low hover:text-cy transition-colors"
      >
        {mode === "login" ? "No account yet? Register" : "Already have an account? Sign in"}
      </button>
    </Card>
  );
}

import { motion } from "framer-motion";

export default function LoginPage() {
  return (
    <main className="min-h-screen grid lg:grid-cols-2 relative overflow-hidden">
      <div className="orb absolute top-24 left-[28%] w-[420px] h-[420px] bg-vi/12 hidden lg:block" />
      <div className="hidden lg:flex flex-col justify-between p-10 border-r border-edge/50 bg-base-900/30 relative">
        <Link href="/" className="flex items-center gap-2.5 w-fit">
          <Logo size={22} />
          <span className="font-semibold tracking-tight">CodePilot AI</span>
        </Link>
        <div className="max-w-md relative">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}>
            <h2 className="text-4xl font-bold leading-[1.12] tracking-tight text-balance">
              Understand. <span className="gradient-text">Build. Debug. Ship.</span>
            </h2>
            <p className="mt-5 text-sm text-txt-mid leading-relaxed">
              Your workspace connects directly to repositories, indexes them into a hybrid retrieval engine,
              and gives an engineering agent real tools — code search, file reads, git diffs, test runs.
            </p>
            <ul className="mt-9 space-y-4">
              {[
                ["01", "Connect a public GitHub repo or open the demo"],
                ["02", "Index it — parsing, chunking, embeddings"],
                ["03", "Ask anything. Every answer cites files & lines."],
              ].map(([n, t], i) => (
                <motion.li
                  key={n}
                  initial={{ opacity: 0, x: -14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: .25 + i * .15 }}
                  className="flex gap-3.5 text-sm text-txt-mid"
                >
                  <span className="font-mono text-cy/80 text-xs pt-0.5">{n}</span> {t}
                </motion.li>
              ))}
            </ul>
          </motion.div>
        </div>
        <div className="text-[11px] text-txt-low font-mono flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-ok pulse-dot" />
          GET /health · providers: llm · embeddings · vector store
        </div>
      </div>
      <div className="flex items-center justify-center p-6 pt-20 lg:pt-6">
        <Suspense fallback={<div className="skeleton w-full max-w-sm h-96 rounded-2xl" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
