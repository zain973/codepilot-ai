from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import AsyncIterator, Awaitable, Callable

from app.core.config import Settings
from app.core.errors import ConfigError


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: dict


@dataclass
class ChatResult:
    text: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)
    prompt_tokens: int = 0
    completion_tokens: int = 0
    stop_reason: str = "end_turn"


TokenCallback = Callable[[str], Awaitable[None]]


class LLMProvider:
    name: str = "base"

    async def chat(
        self,
        messages: list[dict],
        tools: list[dict] | None = None,
        on_token: TokenCallback | None = None,
    ) -> ChatResult:
        raise NotImplementedError


def _estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


class OpenAICompatProvider(LLMProvider):
    def __init__(self, api_key: str, model: str, base_url: str = "", temperature: float = 0.2, max_tokens: int = 4096):
        from openai import AsyncOpenAI

        self.client = AsyncOpenAI(api_key=api_key, base_url=base_url or None)
        self.model = model
        self.temperature = temperature
        self.max_tokens = max_tokens
        self.name = f"openai:{model}"

    async def chat(self, messages, tools=None, on_token=None) -> ChatResult:
        result = ChatResult()
        kwargs: dict = {
            "model": self.model,
            "messages": messages,
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
            "stream": True,
            "stream_options": {"include_usage": True},
        }
        if tools:
            kwargs["tools"] = [{"type": "function", "function": t} for t in tools]
        try:
            stream = await self.client.chat.completions.create(**kwargs)
        except Exception as e:
            raise ConfigError(_friendly_llm_error(e)) from e
        tool_buffers: dict[int, dict] = {}
        async for chunk in stream:
            if getattr(chunk, "usage", None):
                result.prompt_tokens = chunk.usage.prompt_tokens or 0
                result.completion_tokens = chunk.usage.completion_tokens or 0
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            fr = chunk.choices[0].finish_reason
            if fr:
                result.stop_reason = fr
            if delta is None:
                continue
            if delta.content:
                result.text += delta.content
                if on_token:
                    await on_token(delta.content)
            for tc in delta.tool_calls or []:
                slot = tool_buffers.setdefault(tc.index, {"id": "", "name": "", "args": ""})
                if tc.id:
                    slot["id"] = tc.id
                if tc.function and tc.function.name:
                    slot["name"] += tc.function.name
                if tc.function and tc.function.arguments:
                    slot["args"] += tc.function.arguments
        for idx in sorted(tool_buffers):
            b = tool_buffers[idx]
            try:
                args = json.loads(b["args"]) if b["args"] else {}
            except json.JSONDecodeError:
                args = {}
            result.tool_calls.append(ToolCall(id=b["id"] or f"call_{idx}", name=b["name"], arguments=args))
        if not result.prompt_tokens:
            result.prompt_tokens = sum(_estimate_tokens(str(m.get("content", ""))) for m in messages)
        if not result.completion_tokens:
            result.completion_tokens = _estimate_tokens(result.text)
        return result


class AnthropicProvider(LLMProvider):
    def __init__(self, api_key: str, model: str, temperature: float = 0.2, max_tokens: int = 4096):
        from anthropic import AsyncAnthropic

        self.client = AsyncAnthropic(api_key=api_key)
        self.model = model
        self.temperature = temperature
        self.max_tokens = max_tokens
        self.name = f"anthropic:{model}"

    @staticmethod
    def _split_system(messages: list[dict]) -> tuple[str, list[dict]]:
        system_parts = [m["content"] for m in messages if m.get("role") == "system"]
        rest = [m for m in messages if m.get("role") != "system"]
        return "\n\n".join(system_parts), rest

    async def chat(self, messages, tools=None, on_token=None) -> ChatResult:
        result = ChatResult()
        system, conv = self._split_system(messages)
        api_tools = []
        for t in (tools or []):
            api_tools.append({
                "name": t["name"],
                "description": t.get("description", ""),
                "input_schema": {"type": "object", **t.get("parameters", {"properties": {}})},
            })
        try:
            async with self.client.messages.stream(
                model=self.model,
                system=system,
                messages=[{"role": m["role"], "content": m.get("content", "")} for m in conv if m["role"] in ("user", "assistant")],
                tools=api_tools,
                temperature=self.temperature,
                max_tokens=self.max_tokens,
            ) as stream:
                current_tool: dict | None = None
                async for event in stream:
                    etype = event.type
                    if etype == "content_block_start" and event.content_block.type == "tool_use":
                        current_tool = {"id": event.content_block.id, "name": event.content_block.name, "args": ""}
                    elif etype == "content_block_delta":
                        d = event.delta
                        if d.type == "text_delta":
                            result.text += d.text
                            if on_token:
                                await on_token(d.text)
                        elif d.type == "input_json_delta" and current_tool is not None:
                            current_tool["args"] += d.partial_json
                    elif etype == "content_block_stop":
                        if current_tool is not None:
                            try:
                                args = json.loads(current_tool["args"]) if current_tool["args"] else {}
                            except json.JSONDecodeError:
                                args = {}
                            result.tool_calls.append(ToolCall(id=current_tool["id"], name=current_tool["name"], arguments=args))
                            current_tool = None
                final = await stream.get_final_message()
                result.stop_reason = final.stop_reason or "end_turn"
                if final.usage:
                    result.prompt_tokens = final.usage.input_tokens
                    result.completion_tokens = final.usage.output_tokens
        except Exception as e:
            raise ConfigError(_friendly_llm_error(e)) from e
        return result


def _extract_api_detail(e: Exception) -> str:
    body = getattr(e, "body", None)
    if isinstance(body, dict):
        err = body.get("error")
        if isinstance(err, dict):
            return str(err.get("message", ""))[:300]
        if err:
            return str(err)[:300]
    message = getattr(e, "message", "") or str(e)
    return str(message)[:300]


def _friendly_llm_error(e: Exception) -> str:
    detail = _extract_api_detail(e)
    lowered = detail.lower()
    if "credit balance" in lowered or "no credits remaining" in lowered or "insufficient_quota" in lowered or "quota" in lowered and "exceed" not in lowered:
        return (
            "Your LLM provider account has no credits remaining. Add credits in the provider's "
            "billing console (platform.openai.com or console.anthropic.com), then try again."
        )
    if "invalid x-api-key" in lowered or "authentication" in lowered or "unauthorized" in lowered or "invalid api key" in lowered:
        return "LLM provider rejected the API key. Double-check ANTHROPIC_API_KEY / OPENAI_API_KEY."
    if "rate limit" in lowered:
        return "LLM provider rate limit hit. Wait a moment and try again."
    if "not_found" in lowered or ("model" in lowered and "not" in lowered):
        return f"LLM model not available for this account: {detail}"
    base = detail or e.__class__.__name__
    return f"LLM request failed: {base}"


def get_provider(settings: Settings) -> LLMProvider:
    pref = settings.llm_provider.lower()
    if settings.openai_api_key and pref in ("auto", "openai", "openai_compatible"):
        return OpenAICompatProvider(settings.openai_api_key, settings.openai_model, settings.openai_base_url, settings.llm_temperature, settings.llm_max_tokens)
    if settings.anthropic_api_key and pref in ("auto", "anthropic"):
        return AnthropicProvider(settings.anthropic_api_key, settings.anthropic_model, settings.llm_temperature, settings.llm_max_tokens)
    raise ConfigError(
        "No LLM provider is configured. Generation features require an LLM key â€” set OPENAI_API_KEY "
        "(or ANTHROPIC_API_KEY, or OPENAI_API_KEY + OPENAI_BASE_URL for any OpenAI-compatible endpoint)."
    )


