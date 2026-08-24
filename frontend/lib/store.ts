import { create } from "zustand";
export interface ArtifactRef {
  kind: string;
  id?: string;
  title?: string;
  task_id?: string;
  files?: number;
  lines_added?: number;
  lines_removed?: number;
}

export interface LiveToolEvent {
  id: number;
  tool: string;
  args?: Record<string, string>;
  summary?: string;
  duration_ms?: number;
  preview?: Record<string, unknown>;
  running: boolean;
}

export interface SourceRef {
  path: string;
  start: number;
  end: number;
  snippet: string;
}

export type ContextTab = "overview" | "sources" | "artifacts" | "activity";

interface WorkspaceState {
  repos: import("./types").Repository[];
  repoId: string | null;
  conversationId: string | null;
  contextTab: ContextTab;
  sources: SourceRef[];
  artifacts: ArtifactRef[];
  activity: LiveToolEvent[];
  fileViewerPath: { path: string; start?: number; end?: number } | null;
  paletteOpen: boolean;
  connectModalNonce: number;

  setRepos: (repos: import("./types").Repository[]) => void;
  setRepoId: (id: string | null) => void;
  currentRepo: () => import("./types").Repository | null;
  setConversationId: (id: string | null) => void;
  setContextTab: (tab: ContextTab) => void;
  setSources: (s: SourceRef[]) => void;
  addArtifact: (a: ArtifactRef) => void;
  clearRunState: () => void;
  pushActivity: (e: Omit<LiveToolEvent, "id">) => number;
  updateActivity: (id: number, patch: Partial<LiveToolEvent>) => void;
  openFile: (path: string, start?: number, end?: number) => void;
  closeFile: () => void;
  setPaletteOpen: (open: boolean) => void;
  bumpConnectModal: () => void;
}

export interface ArtifactRef {
  kind: string;
  id?: string;
  title?: string;
  task_id?: string;
  files?: number;
  lines_added?: number;
  lines_removed?: number;
}

export const useWorkspace = create<WorkspaceState>((set, get) => ({
  repos: [],
  repoId: null,
  conversationId: null,
  contextTab: "overview",
  sources: [],
  artifacts: [],
  activity: [],
  fileViewerPath: null,
  paletteOpen: false,
  connectModalNonce: 0,

  setRepos: (repos) => set({ repos }),
  setRepoId: (repoId) => set({ repoId }),
  currentRepo: () => {
    const s = get();
    return s.repos.find((r) => r.id === s.repoId) || null;
  },
  setConversationId: (conversationId) => set({ conversationId }),
  setContextTab: (contextTab) => set({ contextTab }),
  setSources: (sources) => set({ sources, contextTab: sources.length ? "sources" : get().contextTab }),
  addArtifact: (artifact) => set((s) => ({ artifacts: [...s.artifacts, artifact], contextTab: "artifacts" })),
  clearRunState: () => set({ sources: [], artifacts: [], activity: [] }),
  pushActivity: (event) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    set((s) => ({ activity: [...s.activity, { ...event, id }], contextTab: "activity" }));
    return id;
  },
  updateActivity: (id, patch) =>
    set((s) => ({
      activity: s.activity.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    })),
  openFile: (path, start, end) => set({ fileViewerPath: { path, start, end } }),
  closeFile: () => set({ fileViewerPath: null }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  bumpConnectModal: () => set((s) => ({ connectModalNonce: s.connectModalNonce + 1 })),
}));

