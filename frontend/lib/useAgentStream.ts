"use client";

import { useRef, useCallback } from "react";
import { streamAgentRun } from "@/lib/api";
import type { AgentAction, Message } from "@/lib/types";
import { useWorkspace, type ArtifactRef } from "@/lib/store";

interface StreamCallbacks {
  onStatus: (message: string) => void;
  onToken: (text: string) => void;
  onDone: (meta: { conversation_id: string; message_id?: string; usage?: Record<string, number>; confidence?: Record<string, unknown> }) => void;
  onError: (message: string) => void;
}

export function useAgentStream() {
  const liveTextRef = useRef("");
  const {
    pushActivity,
    updateActivity,
    setSources,
    addArtifact,
    setConversationId,
  } = useWorkspace();

  const run = useCallback(
    async (
      body: { repository_id: string; conversation_id: string | null; action: AgentAction; message?: string; path?: string; symbol?: string; error_output?: string; goal?: string; plan_task_id?: string },
      assistantMessageId: string,
      appendToMessage: (id: string, patch: Partial<Message>) => void,
      cb: StreamCallbacks
    ) => {
      useWorkspace.getState().clearRunState();
      liveTextRef.current = "";

      const handleEvent = (event: string, data: any) => {
        if (event === "meta") {
          if (data.conversation_id) setConversationId(data.conversation_id);
          return;
        }
        if (event === "status") {
          cb.onStatus(data.message);
          return;
        }
        if (event === "token") {
          liveTextRef.current += data.text;
          appendToMessage(assistantMessageId, { content: liveTextRef.current });
          return;
        }
        if (event === "tool_start") {
          const id = pushActivity({ tool: data.tool, args: data.args, running: true });
          (handleEvent as any)._lastTool = id;
          return;
        }
        if (event === "tool_end") {
          const id = (handleEvent as any)._lastTool;
          if (id !== undefined) updateActivity(id, { running: false, summary: data.summary, duration_ms: data.duration_ms, preview: data.preview });
          return;
        }
        if (event === "citations") {
          setSources((data.sources || []).filter((s: any) => s && s.path));
          return;
        }
        if (event === "artifact") {
          addArtifact(data as ArtifactRef);
          return;
        }
        if (event === "done") {
          appendToMessage(assistantMessageId, {
            meta_json: {
              citations: (useWorkspace.getState().sources),
              confidence: data.confidence,
              usage: data.usage,
            },
          });
          cb.onDone(data);
          return;
        }
        if (event === "error") {
          cb.onError(data.message);
        }
      };

      try {
        await streamAgentRun(body, ({ event, data }) => handleEvent(event, data));
      } catch (e: any) {
        cb.onError(e.message);
      }
    },
    [pushActivity, updateActivity, setSources, addArtifact, setConversationId]
  );

  return run;
}
