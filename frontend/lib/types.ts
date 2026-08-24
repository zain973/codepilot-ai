export interface User {
  id: string;
  email: string;
  name: string;
  is_demo: boolean;
  created_at: string;
}

export interface Repository {
  id: string;
  provider: string;
  owner: string;
  name: string;
  url: string;
  branch: string;
  status: "connected" | "cloning" | "indexing" | "ready" | "error";
  primary_language: string;
  file_count: number;
  size_bytes: number;
  languages_json: Record<string, number>;
  overview_json: RepoOverview & { error?: string };
  description: string;
  is_demo: boolean;
  last_indexed_at: string | null;
  created_at: string;
}

export interface RepoOverview {
  framework?: string;
  language?: string;
  database?: string;
  authentication?: string;
  testing?: string;
  architecture?: string;
  entry_points?: string[];
  api_routes_count?: number;
  api_routes_sample?: { method: string; path: string; file: string; line: number }[];
  env_variables?: string[];
  test_files?: number;
  important_directories?: string[];
  languages?: { language: string; percent: number }[];
}

export interface Conversation {
  id: string;
  repository_id: string;
  title: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Citation {
  path: string;
  start: number;
  end: number;
  snippet: string;
}

export interface ToolTraceItem {
  tool: string;
  args: Record<string, string>;
  summary: string;
}

export interface MessageMeta {
  citations?: Citation[];
  tool_trace?: ToolTraceItem[];
  confidence?: Confidence;
  usage?: Usage;
  artifacts?: { kind: string; id?: string; title?: string; files?: number; lines_added?: number; lines_removed?: number }[];
  action?: string;
  error?: boolean;
}

export interface Confidence {
  level: "High" | "Medium" | "Low";
  evidence_count: number;
  note: string;
}

export interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  took_ms?: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta_json: MessageMeta;
  created_at: string;
}

export interface Task {
  id: string;
  repository_id: string | null;
  type: string;
  title: string;
  status: string;
  progress: number;
  stage: string;
  result_json: Record<string, unknown>;
  error: string;
  requires_approval: boolean;
  approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChangesetFile {
  path: string;
  action: string;
  new_content?: string | null;
  diff: string;
  lines_added: number;
  lines_removed: number;
  description?: string;
}

export interface ChangesetSummary {
  id: string;
  repository_id: string;
  kind: string;
  title: string;
  summary: string;
  status: string;
  lines_added: number;
  lines_removed: number;
  source_task_id: string | null;
  created_at: string;
}

export interface Changeset extends ChangesetSummary {
  files_json: ChangesetFile[];
}

export interface PRDraft {
  id: string;
  repository_id: string;
  title: string;
  body_markdown: string;
  status: string;
  github_pr_url: string;
  changeset_ids_json: string[];
  created_at: string;
}

export interface SearchHit {
  path: string;
  language: string;
  start_line: number;
  end_line: number;
  symbols: string[];
  snippet: string;
  score: number;
}

export interface SearchResponseData {
  results: SearchHit[];
  engine: string;
  took_ms: number;
}

export interface EvaluationResultRow {
  question: string;
  expected_path_keywords: string[];
  top_files: { path: string; score: number }[];
  retrieval_relevance_proxy: number;
  top_score: number;
  expected_coverage: number;
  latency_ms: number;
  engine: string;
}

export interface EvaluationRun {
  id: string;
  repository_id: string;
  mode: string;
  results_json: EvaluationResultRow[];
  summary_json: Record<string, unknown> & { questions?: number; avg_retrieval_relevance?: number; expected_coverage_rate?: number; avg_latency_ms?: number; note?: string };
  took_ms: number;
  created_at: string;
}

export interface HealthInfo {
  status: string;
  version: string;
  environment: string;
  providers: {
    llm: string;
    embeddings: string;
    vector_store: string;
    github_token: boolean;
  };
  demo_mode: boolean;
}

export type AgentAction = "chat" | "explain" | "bug" | "analyze_error" | "plan" | "implement" | "tests" | "pr";

export interface SSEEvent {
  event: string;
  data: any;
}

