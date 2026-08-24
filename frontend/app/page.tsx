"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bug,
  ChevronRight,
  FileSearch,
  GitPullRequest,
  Github,
  ListChecks,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  TestTube2,
  Zap,
} from "lucide-react";
import { Logo } from "@/components/Logo";

const PIPELINE_STEPS = [
  { label: "Repository", icon: Github, detail: "clone · parse · filter" },
  { label: "Code Understanding", icon: ScanSearch, detail: "symbols · languages · structure" },
  { label: "RAG Engine", icon: FileSearch, detail: "chunk · embed · hybrid retrieval" },
  { label: "AI Agent", icon: Sparkles, detail: "reasoning · planning · memory" },
  { label: "Tools", icon: Zap, detail: "search · read · diff · test" },
  { label: "Implementation", icon: GitPullRequest, detail: "patches · tests · PRs" },
];

const FEATURES = [
  {
    icon: ScanSearch,
    title: "Codebase Intelligence",
    body: "Repos are parsed into language-aware chunks with symbols and line numbers, then indexed for hybrid retrieval. Answers cite your actual code — never guesses.",
    accent: "from-cy/25 to-cy/5 text-cy",
  },
  {
    icon: Bug,
    title: "AI Debugging",
    body: "Paste an error or describe a symptom. The agent traces failures through your code, cites the exact lines, and proposes patches with regression tests.",
    accent: "from-err/25 to-err/5 text-err",
  },
  {
    icon: Sparkles,
    title: "Agentic Development",
    body: "A reasoning loop decides which tools to call — search, read files, git diffs, run tests — then synthesizes grounded answers. Every step is visible.",
    accent: "from-vi/25 to-vi/5 text-vi",
  },
  {
    icon: FileSearch,
    title: "Intelligent Code Search",
    body: "Ask “where is JWT validated?” or “find all database queries.” BM25 + vector retrieval ranks relevant code with transparent relevance scores.",
    accent: "from-sky-400/25 to-sky-400/5 text-sky-300",
  },
  {
    icon: TestTube2,
    title: "Test Generation",
    body: "Unit tests that match your framework and conventions — happy paths, boundaries, invalid input, auth failures and error branches.",
    accent: "from-ok/25 to-ok/5 text-ok",
  },
  {
    icon: ListChecks,
    title: "GitHub Integration",
    body: "Connect public repos by URL, index in seconds, review proposed changes as real diffs, draft PR descriptions ready to ship.",
    accent: "from-warn/25 to-warn/5 text-warn",
  },
];

const STACK = ["TypeScript", "Python", "React", "Next.js", "FastAPI", "Express", "Go", "PostgreSQL", "Prisma", "Jest"];

export default function LandingPage() {
  return (
    <main className="relative min-h-screen overflow-x-hidden">
      {/* ambient orbs */}
      <div className="orb absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[420px] bg-vi/14" />
      <div className="orb absolute top-[38rem] -left-52 w-[460px] h-[460px] bg-cy/10 float-slow" />
      <div className="orb absolute top-[80rem] -right-40 w-[420px] h-[420px] bg-indigo-500/10" />
      <div className="absolute inset-x-0 top-0 h-[820px] grid-bg pointer-events-none" />

      <nav className="fixed top-0 inset-x-0 z-40 border-b border-edge/40 bg-base-950/60 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <Logo size={22} />
            <span className="font-semibold tracking-tight text-[15px]">CodePilot AI</span>
            <Badge>beta</Badge>
          </Link>
          <div className="hidden md:flex items-center gap-6 text-[13px] text-txt-mid">
            <a href="#features" className="hover:text-txt-hi transition-colors">Features</a>
            <a href="#pipeline" className="hover:text-txt-hi transition-colors">How it works</a>
            <a href="#demo" className="hover:text-txt-hi transition-colors">Demo</a>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="text-sm text-txt-mid hover:text-txt-hi transition-colors px-3 py-1.5">
              Sign in
            </Link>
            <Link
              href="/login?demo=1"
              className="group relative inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-base-950 bg-gradient-to-r from-cy via-cy to-vi hover:brightness-110 shadow-glow transition-all active:scale-[.97]"
            >
              Launch demo
              <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
        </div>
      </nav>

      {/* ─────────────────────────── HERO ─────────────────────────── */}
      <section className="relative pt-40 pb-28 px-6">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.05fr_.95fr] gap-16 items-center">
          <motion.div initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-cy/25 bg-cy/[.07] px-3.5 py-1.5 text-xs text-cy mb-7">
              <span className="w-1.5 h-1.5 rounded-full bg-ok pulse-dot" />
              RAG over your real repository — citations on every answer
            </div>
            <h1 className="text-5xl sm:text-6xl xl:text-[4.4rem] font-bold tracking-tight leading-[1.03] text-balance">
              Your AI<br /><span className="gradient-text">Software Engineer.</span>
            </h1>
            <p className="mt-7 text-lg text-txt-mid leading-relaxed max-w-xl">
              Understand entire codebases, investigate bugs, generate implementation plans, write tests, and ship better software with an intelligent engineering agent.
            </p>
            <p className="mt-3 text-sm font-medium tracking-wide text-txt-low uppercase">
              Understand · Build · Debug · Ship
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                href="/login?demo=1"
                className="group inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cy via-cy to-vi px-7 py-3.5 text-sm font-semibold text-base-950 shadow-glow hover:brightness-110 hover:shadow-[0_0_36px_-6px_rgba(56,189,248,.45)] transition-all active:scale-[.98]"
              >
                Open Workspace <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link
                href="/repositories"
                className="inline-flex items-center gap-2 rounded-2xl border border-edge-bright/70 bg-base-800/40 backdrop-blur px-6 py-3.5 text-sm font-medium text-txt-mid hover:border-cy/40 hover:text-txt-hi transition-all"
              >
                <Github size={16} /> Connect GitHub
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-txt-low font-mono">
              <span className="flex items-center gap-1.5"><ShieldCheck size={12} className="text-ok" /> httpOnly sessions</span>
              <span className="flex items-center gap-1.5"><Zap size={12} className="text-warn" /> streaming SSE responses</span>
              <span className="flex items-center gap-1.5"><FileSearch size={12} className="text-vi" /> hybrid BM25 + vector</span>
            </div>
          </motion.div>

          <PipelineVisualization />
        </div>

        {/* stack marquee */}
        <div className="max-w-6xl mx-auto mt-24 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 26, repeat: Infinity, ease: "linear" }}
            className="flex gap-10 w-max text-[13px] font-mono text-txt-low"
          >
            {[...STACK, ...STACK].map((s, i) => (
              <span key={i} className="whitespace-nowrap flex items-center gap-2">
                <span className="w-1 h-1 rounded-full bg-cy/50" /> {s}
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ────────────────────── PIPELINE (anchor) ────────────────────── */}
      <section id="pipeline" className="px-6 py-24 border-t border-edge/30 relative">
        <div className="orb absolute top-20 right-0 w-[380px] h-[380px] bg-vi/10" />
        <div className="max-w-6xl mx-auto relative">
          <SectionHeading
            kicker="How it works"
            title="From raw repository to grounded answer"
            sub="Six stages, fully observable. Watch every retrieval, tool call and decision live in the workspace."
          />
          <PipelineStepsGrid />
        </div>
      </section>

      {/* ─────────────────────────── FEATURES ─────────────────────────── */}
      <section id="features" className="px-6 py-24 border-t border-edge/30">
        <div className="max-w-6xl mx-auto">
          <SectionHeading
            kicker="Capabilities"
            title="An engineering platform, not a chatbot"
            sub="Repository indexing, hybrid retrieval, agentic tool calling, human-approved changes and evaluation — engineered end to end."
          />
          <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-70px" }}
                transition={{ duration: .5, delay: (i % 3) * .08 }}
                className="glass card-hover rounded-2xl p-6 group"
              >
                <div className={`inline-flex rounded-xl bg-gradient-to-br ${f.accent} border border-edge p-2.5 mb-5`}>
                  <f.icon size={18} />
                </div>
                <h3 className="font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2.5 text-sm text-txt-mid leading-relaxed">{f.body}</p>
                <div className="mt-4 h-px bg-gradient-to-r from-edge to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────────────────────── DEMO ─────────────────────────── */}
      <section id="demo" className="px-6 pb-32 pt-6">
        <div className="max-w-6xl mx-auto glass-strong top-glow rounded-3xl p-10 lg:p-14 relative overflow-hidden">
          <div className="orb absolute -top-28 -right-24 w-96 h-96 bg-vi/20" />
          <div className="relative grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-ok/30 bg-ok/10 px-3 py-1 text-[11px] text-ok mb-5 font-medium tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-ok" /> PRE-INDEXED · NO SIGNUP FRICTION
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                Meet <span className="gradient-text">ShopFlow</span>, your first codebase
              </h2>
              <p className="mt-5 text-txt-mid leading-relaxed">
                A realistic full-stack e-commerce app ships bundled with CodePilot AI. Hunt down its seeded bugs,
                explore auth flows, plan Google OAuth — with every answer citing exact files and lines.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-txt-mid">
                {[
                  "Why does checkout double-charge on retry?",
                  "Where is JWT refresh handled?",
                  "Find duplicated discount logic",
                  "Generate tests for the payment service",
                ].map((q) => (
                  <li key={q} className="flex items-center gap-2.5">
                    <ChevronRight size={14} className="text-cy shrink-0" /> {q}
                  </li>
                ))}
              </ul>
              <Link
                href="/login?demo=1"
                className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cy via-cy to-vi px-7 py-3.5 text-sm font-semibold text-base-950 shadow-glow hover:brightness-110 transition-all active:scale-[.98]"
              >
                Open the demo workspace <ArrowRight size={16} />
              </Link>
            </div>
            <AgentTraceCard />
          </div>
        </div>
      </section>

      <footer className="border-t border-edge/40 px-6 py-10 relative">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-txt-low">
          <div className="flex items-center gap-2.5">
            <Logo size={16} /> CodePilot AI — Understand. Build. Debug. Ship.
          </div>
          <div className="font-mono text-[11px]">
            Next.js · FastAPI · Hybrid RAG · Agentic tools · Qdrant-ready
          </div>
        </div>
      </footer>
    </main>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-md border border-vi/35 bg-vi/10 px-1.5 py-0.5 text-[9.5px] font-bold tracking-[.14em] text-vi uppercase">
      {children}
    </span>
  );
}

function SectionHeading({ kicker, title, sub }: { kicker: string; title: string; sub: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: .55 }}
      className="text-center max-w-2xl mx-auto"
    >
      <div className="text-[11px] font-bold tracking-[.22em] uppercase text-cy mb-4">{kicker}</div>
      <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-balance">{title}</h2>
      <p className="mt-4 text-txt-mid leading-relaxed">{sub}</p>
    </motion.div>
  );
}

function AgentTraceCard() {
  const lines = [
    { t: "✓", c: "ok", txt: "Searching repository…", d: 0 },
    { t: "✓", c: "ok", txt: "Found 8 relevant files", d: .5 },
    { t: "✓", c: "ok", txt: "Reading PaymentService.ts…", d: 1 },
    { t: "✓", c: "ok", txt: "Checking checkout transaction…", d: 1.5 },
    { t: "→", c: "warn", txt: "Charge occurs before order insert (SHOP-412)", d: 2 },
  ] as const;
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, rotateX: 6 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true }}
      transition={{ duration: .7, delay: .15 }}
      className="rounded-2xl border border-edge bg-base-950/90 shadow-panel overflow-hidden"
    >
      <div className="flex items-center gap-2 px-4 py-3 border-b border-edge/70 bg-base-900/70">
        <span className="w-3 h-3 rounded-full bg-err/70" />
        <span className="w-3 h-3 rounded-full bg-warn/70" />
        <span className="w-3 h-3 rounded-full bg-ok/70" />
        <span className="ml-3 text-[11px] font-mono text-txt-low">codepilot — bug investigation</span>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] font-mono text-cy">
          <span className="w-1.5 h-1.5 rounded-full bg-cy animate-pulse-soft" /> streaming
        </span>
      </div>
      <div className="p-5 font-mono text-[12px] space-y-2">
        {lines.map((l) => (
          <motion.div
            key={l.txt}
            initial={{ opacity: 0, x: -10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ delay: l.d + .3, duration: .4 }}
            className={`flex gap-2.5 ${l.c === "warn" ? "text-warn" : "text-ok"}`}
          >
            <span>{l.t}</span>
            <span className={l.c === "warn" ? "" : "text-txt-mid"}>{l.txt}</span>
          </motion.div>
        ))}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 2.7, duration: .5 }}
          className="pt-3 pl-6 text-txt-mid leading-relaxed border-l-2 border-vi/40"
        >
          The retry loop re-executes <span className="text-cy">paymentIntents.create()</span> without an
          idempotency key — a transient failure after charge commits causes a{" "}
          <span className="text-warn">double charge</span>.{" "}
          <button className="inline-flex items-center gap-1 rounded border border-vi/40 bg-vi/10 px-1.5 py-px text-[10px] text-vi align-baseline">
            OrderService.ts:47
          </button>
        </motion.div>
      </div>
    </motion.div>
  );
}

function PipelineVisualization() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: .96, y: 18 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: .85, delay: .3 }}
      className="relative"
    >
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-cy/10 via-transparent to-vi/10 blur-xl" />
      <div className="glass-strong top-glow rounded-3xl p-6 sm:p-7 relative space-y-0 shadow-panel">
        {PIPELINE_STEPS.map((step, i) => (
          <div key={step.label}>
            <motion.div
              initial={{ opacity: 0, x: 22 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: .5 + i * .17, duration: .5, type: "spring", stiffness: 120 }}
              className="flex items-center gap-4 rounded-2xl border border-edge/80 bg-base-900/80 px-4 py-3 card-hover"
            >
              <div className={`rounded-xl p-2 border ${i === 3 ? "border-vi/40 bg-gradient-to-br from-vi/25 to-vi/5" : "border-edge bg-gradient-to-br from-cy/15 to-vi/10"}`}>
                <step.icon size={16} className={i === 3 ? "text-vi" : "text-cy"} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-medium">{step.label}</div>
                <div className="text-[10.5px] font-mono text-txt-low truncate">{step.detail}</div>
              </div>
              <StepIndex n={i + 1} highlight={i === 3} />
            </motion.div>
            {i < PIPELINE_STEPS.length - 1 && (
              <svg width="100%" height="24" viewBox="0 0 200 24" preserveAspectRatio="none" className="my-0.5 ml-9">
                <line x1="10" y1="0" x2="10" y2="24" stroke="#33456f" strokeWidth="1.5" strokeDasharray="4 4" className="animate-dash-flow" />
              </svg>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function StepIndex({ n, highlight }: { n: number; highlight?: boolean }) {
  return (
    <span
      className={`shrink-0 w-6 h-6 grid place-items-center rounded-lg border text-[10.5px] font-bold tabular-nums ${
        highlight ? "border-vi/50 bg-vi/15 text-vi" : "border-edge bg-base-800/70 text-txt-low"
      }`}
    >
      {n}
    </span>
  );
}

function PipelineStepsGrid() {
  return (
    <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-5">
      {PIPELINE_STEPS.map((s, i) => (
        <motion.div
          key={s.label}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: .5, delay: i * .06 }}
          className="glass card-hover rounded-2xl p-5 flex gap-4"
        >
          <div className="rounded-xl border border-edge bg-gradient-to-br from-cy/15 to-vi/10 p-2.5 h-fit shrink-0">
            <s.icon size={17} className="text-cy" />
          </div>
          <div>
            <div className="font-semibold text-sm flex items-center gap-2">
              <span className="text-txt-low font-mono text-[10px]">0{i + 1}</span> {s.label}
            </div>
            <div className="text-xs text-txt-low font-mono mt-1">{s.detail}</div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

