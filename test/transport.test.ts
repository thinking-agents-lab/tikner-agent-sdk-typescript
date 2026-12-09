import { describe, expect, it } from "vitest";
import { SubprocessCLITransport } from "../src/subprocess.js";

describe("SubprocessCLITransport", () => {
  it("builds a one-shot command", () => {
    const transport = new SubprocessCLITransport(
      "What is 2+2?",
      {},
      "/usr/bin/tikner",
    );
    expect(transport.buildCommand()).toEqual([
      "--output-format",
      "stream-json",
      "--verbose",
      "--print",
      "What is 2+2?",
    ]);
  });

  it("maps SDK options to CLI arguments", () => {
    const transport = new SubprocessCLITransport(
      "test",
      {
        allowedTools: ["Read", "Write"],
        disallowedTools: ["Bash"],
        model: "claude-test",
        permissionMode: "acceptEdits",
        permissionPromptToolName: "Confirm",
        maxTurns: 5,
        maxThinkingTokens: 8000,
        continueConversation: true,
        resume: "session-123",
        sessionId: "request-456",
        systemPrompt: "Be helpful",
        mcpServers: { docs: { transport: ["npx", "docs-server"] } },
      },
      "/usr/bin/tikner",
    );

    const command = transport.buildCommand();
    expect(command).toContain("--allowedTools");
    expect(command).toContain("Read,Write");
    expect(command).toContain("--disallowedTools");
    expect(command).toContain("Bash");
    expect(command).toContain("--permission-mode");
    expect(command).toContain("acceptEdits");
    expect(command).toContain("--permission-prompt-tool");
    expect(command).toContain("Confirm");
    expect(command).toContain("--max-thinking-tokens");
    expect(command).toContain("8000");
    expect(command).toContain("--session-id");
    expect(command).toContain("request-456");
  });

  it("uses stream-json input for async prompts", async () => {
    async function* prompts(): AsyncGenerator<Record<string, unknown>> {
      yield { type: "user", message: { role: "user", content: "Hello" } };
    }

    const transport = new SubprocessCLITransport(
      prompts(),
      {},
      "/usr/bin/tikner",
      true,
    );
    const command = transport.buildCommand();
    expect(command).toContain("--input-format");
    expect(command).toContain("stream-json");
  });
});
