import type {
  AssistantMessage,
  ContentBlock,
  Message,
  ResultMessage,
  SystemMessage,
  UserMessage,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseMessage(data: unknown): Message | null {
  if (!isRecord(data) || typeof data.type !== "string") return null;

  switch (data.type) {
    case "user": {
      if (!isRecord(data.message) || typeof data.message.content !== "string")
        return null;
      return {
        type: "user",
        content: data.message.content,
      } satisfies UserMessage;
    }
    case "assistant": {
      if (!isRecord(data.message) || !Array.isArray(data.message.content))
        return null;
      const blocks: ContentBlock[] = [];
      for (const value of data.message.content) {
        if (!isRecord(value) || typeof value.type !== "string") continue;
        if (value.type === "text" && typeof value.text === "string") {
          blocks.push({ type: "text", text: value.text });
        } else if (
          value.type === "tool_use" &&
          typeof value.id === "string" &&
          typeof value.name === "string" &&
          isRecord(value.input)
        ) {
          blocks.push({
            type: "tool_use",
            id: value.id,
            name: value.name,
            input: value.input,
          });
        } else if (
          value.type === "tool_result" &&
          typeof value.tool_use_id === "string"
        ) {
          blocks.push({
            type: "tool_result",
            toolUseId: value.tool_use_id,
            content:
              typeof value.content === "string" || value.content == null
                ? (value.content as string | null | undefined)
                : Array.isArray(value.content)
                  ? (value.content as Record<string, unknown>[])
                  : undefined,
            isError:
              typeof value.is_error === "boolean" ? value.is_error : undefined,
          });
        }
      }
      return { type: "assistant", content: blocks } satisfies AssistantMessage;
    }
    case "system": {
      return {
        type: "system",
        subtype: typeof data.subtype === "string" ? data.subtype : "",
        data,
      } satisfies SystemMessage;
    }
    case "result": {
      if (
        typeof data.duration_ms !== "number" ||
        typeof data.duration_api_ms !== "number" ||
        typeof data.is_error !== "boolean" ||
        typeof data.num_turns !== "number" ||
        typeof data.session_id !== "string"
      ) {
        return null;
      }
      return {
        type: "result",
        subtype: typeof data.subtype === "string" ? data.subtype : "",
        costUsd: typeof data.cost_usd === "number" ? data.cost_usd : 0,
        durationMs: data.duration_ms,
        durationApiMs: data.duration_api_ms,
        isError: data.is_error,
        numTurns: data.num_turns,
        sessionId: data.session_id,
        totalCostUsd:
          typeof data.total_cost === "number"
            ? data.total_cost
            : typeof data.total_cost_usd === "number"
              ? data.total_cost_usd
              : 0,
        usage: isRecord(data.usage) ? data.usage : undefined,
        result: typeof data.result === "string" ? data.result : undefined,
        tikner: isRecord(data.tikner) ? data.tikner : undefined,
      } satisfies ResultMessage;
    }
    default:
      return null;
  }
}
