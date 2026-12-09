import { describe, expect, it } from "vitest";
import { parseMessage } from "../src/messageParser.js";

describe("parseMessage", () => {
  it("parses text and tool blocks", () => {
    const message = parseMessage({
      type: "assistant",
      message: {
        role: "assistant",
        content: [
          { type: "text", text: "Reviewing" },
          {
            type: "tool_use",
            id: "tool-1",
            name: "Read",
            input: { file_path: "README.md" },
          },
          {
            type: "tool_result",
            tool_use_id: "tool-1",
            content: "contents",
            is_error: false,
          },
        ],
      },
    });

    expect(message).toEqual({
      type: "assistant",
      content: [
        { type: "text", text: "Reviewing" },
        {
          type: "tool_use",
          id: "tool-1",
          name: "Read",
          input: { file_path: "README.md" },
        },
        {
          type: "tool_result",
          toolUseId: "tool-1",
          content: "contents",
          isError: false,
        },
      ],
    });
  });

  it("parses result fields including tikner", () => {
    const message = parseMessage({
      type: "result",
      subtype: "success",
      cost_usd: 0.01,
      duration_ms: 1500,
      duration_api_ms: 1200,
      is_error: false,
      num_turns: 2,
      session_id: "session-123",
      total_cost: 0.02,
      result: "Done",
      tikner: { mode: "infrastructure" },
    });

    expect(message).toMatchObject({
      type: "result",
      costUsd: 0.01,
      durationMs: 1500,
      sessionId: "session-123",
      totalCostUsd: 0.02,
      result: "Done",
      tikner: { mode: "infrastructure" },
    });
  });

  it("ignores unknown types", () => {
    expect(parseMessage({ type: "progress", status: "working" })).toBeNull();
  });
});
