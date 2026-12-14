# Tikner Agent SDK

![Node.js 18+](https://img.shields.io/badge/Node.js-18%2B-brightgreen?style=flat-square)
[![npm](https://img.shields.io/npm/v/@thinking-agents-lab-ai/tikner-agent-sdk.svg?style=flat-square)](https://www.npmjs.com/package/@thinking-agents-lab-ai/tikner-agent-sdk)

TypeScript SDK for running [Tikner Code](https://github.com/thinking-agents-lab/tikner-code) as a local subprocess. The SDK follows Tikner 0.0.2's `stream-json` protocol and is compatible with Node.js 18 and later.

## Install

```bash
npm install -g @thinking-agents-lab-ai/tikner-code@beta
npm install @thinking-agents-lab-ai/tikner-agent-sdk@beta
```

Tikner reaches the model through Tikner's proxy. Set `LITELLM_API_BASE` and `LITELLM_API_KEY`, or run `tikner login` once:

```bash
export LITELLM_API_BASE="https://your-litellm-proxy.example"
export LITELLM_API_KEY="your-key"
# or

tikner login
```

## One-shot query

```typescript
import { query } from "@thinking-agents-lab-ai/tikner-agent-sdk";

for await (const message of query("Create an Azure private storage account", {
  cwd: "/path/to/repository",
  permissionMode: "acceptEdits",
})) {
  if (message.type === "assistant") {
    for (const block of message.content) {
      if (block.type === "text") console.log(block.text);
    }
  } else if (message.type === "result") {
    console.log(`Finished in ${message.durationMs}ms`);
  }
}
```

## Interactive client

```typescript
import { TiknerSDKClient } from "@thinking-agents-lab-ai/tikner-agent-sdk";

await using client = new TiknerSDKClient({
  cwd: "/path/to/repository",
  permissionMode: "acceptEdits",
});

await client.connect("Review this repository's infrastructure");

for await (const message of client.receiveResponse()) {
  if (message.type === "assistant") console.log(message.content);
}

await client.sendMessage("Now add private endpoints");
for await (const message of client.receiveResponse()) {
  if (message.type === "result") console.log(message.tikner);
}
```

The `await using` syntax requires a runtime and TypeScript configuration that support explicit resource management. You can also call `await client.disconnect()` directly.

## Streaming input

```typescript
async function* prompts(): AsyncGenerator<Record<string, unknown>> {
  yield {
    type: "user",
    message: { role: "user", content: "Plan a private storage account" },
    parent_tool_use_id: null,
    session_id: "storage-session",
  };
  yield {
    type: "user",
    message: { role: "user", content: "Include a private endpoint" },
    parent_tool_use_id: null,
    session_id: "storage-session",
  };
}

for await (const message of query(prompts(), { permissionMode: "plan" })) {
  console.log(message);
}
```

## Permission modes

- `default`: prompt for dangerous operations.
- `acceptEdits`: automatically approve file edits.
- `auto`: allow Tikner's automatic workflow.
- `bypassPermissions`: bypass permission prompts. Use only in a controlled environment.
- `dontAsk`: do not ask permission.
- `plan`: planning and validation only.

Only `acceptEdits`, `auto`, and `bypassPermissions` allow Tikner to write files. `default`, `dontAsk`, and `plan` do not.

## Options

| Option                     | CLI equivalent                   |
| -------------------------- | -------------------------------- |
| `allowedTools`             | `--allowedTools`                 |
| `disallowedTools`          | `--disallowedTools`              |
| `permissionMode`           | `--permission-mode`              |
| `permissionPromptToolName` | `--permission-prompt-tool`       |
| `systemPrompt`             | `--system-prompt`                |
| `appendSystemPrompt`       | `--append-system-prompt`         |
| `mcpServers`               | `--mcp-config`                   |
| `model`                    | `--model`                        |
| `cwd`                      | Tikner process working directory |
| `continueConversation`     | `--continue`                     |
| `resume`                   | `--resume`                       |
| `sessionId`                | `--session-id`                   |
| `maxTurns`                 | `--max-turns`                    |
| `cliPath`                  | Explicit Tikner executable path  |

## Errors

- `TiknerSDKError`
- `CLIConnectionError`
- `CLINotFoundError`
- `ProcessError`
- `CLIJSONDecodeError`

## Development

```bash
npm install
npm test
npm run lint
npm run typecheck
npm run build
```
