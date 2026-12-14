import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { homedir } from "node:os";
import readline from "node:readline";
import {
  CLIConnectionError,
  CLIJSONDecodeError,
  CLINotFoundError,
  ProcessError,
} from "./errors.js";
import type { Prompt, TiknerCodeOptions } from "./types.js";

interface QueueItem {
  value?: Record<string, unknown>;
  error?: Error;
  done?: boolean;
}

export class SubprocessCLITransport {
  private process?: ChildProcessWithoutNullStreams;
  private readonly prompt: Prompt;
  private readonly options: TiknerCodeOptions;
  private readonly cliPath: string;
  private readonly closeStdinAfterPrompt: boolean;
  private readonly isStreaming: boolean;
  private stderr = "";
  private ended = false;
  private queue: QueueItem[] = [];
  private waiters: Array<(item: QueueItem) => void> = [];

  constructor(
    prompt: Prompt,
    options: TiknerCodeOptions = {},
    cliPath?: string,
    closeStdinAfterPrompt = false,
  ) {
    this.prompt = prompt;
    this.options = options;
    this.isStreaming = typeof prompt !== "string";
    this.closeStdinAfterPrompt = closeStdinAfterPrompt;
    this.cliPath = cliPath ?? options.cliPath ?? this.findCLI();
  }

  private findCLI(): string {
    const pathValue = process.env.PATH ?? "";
    for (const directory of pathValue.split(delimiter)) {
      for (const name of process.platform === "win32"
        ? ["tikner.exe", "tikner.cmd", "tikner"]
        : ["tikner"]) {
        const candidate = join(directory, name);
        if (existsSync(candidate)) return candidate;
      }
    }

    const candidates =
      process.platform === "win32"
        ? [join(homedir(), "AppData", "Roaming", "npm", "tikner.cmd")]
        : [
            join(homedir(), ".npm-global", "bin", "tikner"),
            "/usr/local/bin/tikner",
            join(homedir(), ".local", "bin", "tikner"),
            join(homedir(), "node_modules", ".bin", "tikner"),
            join(homedir(), ".yarn", "bin", "tikner"),
          ];

    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate;
    }

    throw new CLINotFoundError(
      "Tikner Code not found. Install with:\n  npm install -g @thinking-agents-lab-ai/tikner-code\n\nOr specify options.cliPath.",
    );
  }

  buildCommand(): string[] {
    const command = ["--output-format", "stream-json", "--verbose"];

    if (this.options.systemPrompt)
      command.push("--system-prompt", this.options.systemPrompt);
    if (this.options.appendSystemPrompt)
      command.push("--append-system-prompt", this.options.appendSystemPrompt);
    if (this.options.allowedTools?.length)
      command.push("--allowedTools", this.options.allowedTools.join(","));
    if (this.options.maxThinkingTokens)
      command.push(
        "--max-thinking-tokens",
        String(this.options.maxThinkingTokens),
      );
    if (this.options.maxTurns)
      command.push("--max-turns", String(this.options.maxTurns));
    if (this.options.disallowedTools?.length)
      command.push("--disallowedTools", this.options.disallowedTools.join(","));
    if (this.options.model) command.push("--model", this.options.model);
    if (this.options.permissionPromptToolName) {
      command.push(
        "--permission-prompt-tool",
        this.options.permissionPromptToolName,
      );
    }
    if (this.options.permissionMode)
      command.push("--permission-mode", this.options.permissionMode);
    if (this.options.continueConversation) command.push("--continue");
    if (this.options.resume) command.push("--resume", this.options.resume);
    if (this.options.sessionId)
      command.push("--session-id", this.options.sessionId);
    if (this.options.mcpServers) {
      command.push(
        "--mcp-config",
        JSON.stringify({ mcpServers: this.options.mcpServers }),
      );
    }

    if (this.isStreaming) {
      command.push("--input-format", "stream-json");
    } else if (typeof this.prompt === "string") {
      command.push("--print", this.prompt);
    }
    return command;
  }

  async connect(): Promise<void> {
    if (this.process) return;

    try {
      this.process = spawn(this.cliPath, this.buildCommand(), {
        cwd: this.options.cwd,
        env: {
          ...process.env,
          TIKNER_CODE_ENTRYPOINT: this.closeStdinAfterPrompt
            ? "sdk-ts"
            : "sdk-ts-client",
        },
        stdio: [this.isStreaming ? "pipe" : "ignore", "pipe", "pipe"],
      }) as ChildProcessWithoutNullStreams;
    } catch (error) {
      throw new CLIConnectionError(
        `Failed to start Tikner Code: ${String(error)}`,
      );
    }

    this.process.on("error", (error) => {
      this.push({
        error: new CLIConnectionError(
          `Failed to start Tikner Code: ${error.message}`,
        ),
      });
    });

    this.process.stderr.setEncoding("utf8");
    this.process.stderr.on("data", (chunk: string) => {
      this.stderr += chunk;
    });

    const lines = readline.createInterface({
      input: this.process.stdout,
      crlfDelay: Infinity,
    });

    lines.on("line", (line) => {
      this.parseLine(line);
    });

    this.process.stdout.on("end", () => {
      // readline reports the complete newline-delimited stream.
      // The close handler below resolves normal completion.
    });

    this.process.on("close", (code) => {
      this.ended = true;
      if (code !== null && code !== 0) {
        this.push({
          error: new ProcessError(
            "Tikner Code process failed",
            code,
            this.stderr.trim() || undefined,
          ),
        });
      }
      this.push({ done: true });
    });

    if (this.isStreaming) {
      void this.writeInitialPrompt();
    }
  }

  private parseLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const value = JSON.parse(trimmed) as Record<string, unknown>;
      this.push({ value });
    } catch (error) {
      this.push({ error: new CLIJSONDecodeError(trimmed, error) });
    }
  }

  private async writeInitialPrompt(): Promise<void> {
    if (typeof this.prompt === "string") return;
    try {
      for await (const message of this.prompt) {
        await this.sendRequest([message], {
          session_id:
            typeof message.session_id === "string"
              ? message.session_id
              : "default",
        });
      }
      if (this.closeStdinAfterPrompt) this.process?.stdin.end();
    } catch (error) {
      this.push({
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }

  async sendRequest(
    messages: Record<string, unknown>[],
    control?: Record<string, unknown>,
  ): Promise<void> {
    if (!this.process || this.process.stdin.destroyed) {
      throw new CLIConnectionError("Not connected. Call connect() first.");
    }

    for (const message of messages) {
      const payload = control ? { ...message, ...control } : message;
      await new Promise<void>((resolve, reject) => {
        this.process!.stdin.write(`${JSON.stringify(payload)}\n`, (error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }
  }

  async interrupt(): Promise<void> {
    if (!this.process)
      throw new CLIConnectionError("Not connected. Call connect() first.");
    if (this.process.pid) this.process.kill("SIGINT");
  }

  receiveMessages(): AsyncIterable<Record<string, unknown>> {
    const queue = this;
    return {
      [Symbol.asyncIterator]() {
        return {
          async next(): Promise<IteratorResult<Record<string, unknown>>> {
            if (queue.queue.length) {
              const item = queue.queue.shift();
              if (item?.error) throw item.error;
              if (item?.done) return { done: true, value: undefined };
              if (item?.value) return { done: false, value: item.value };
            }
            if (queue.ended) return { done: true, value: undefined };

            const item = await new Promise<QueueItem>((resolve) =>
              queue.waiters.push(resolve),
            );
            if (item.error) throw item.error;
            if (item.done) return { done: true, value: undefined };
            if (item.value) return { done: false, value: item.value };
            return { done: true, value: undefined };
          },
        };
      },
    };
  }

  private push(item: QueueItem): void {
    const waiter = this.waiters.shift();
    if (waiter) waiter(item);
    else this.queue.push(item);
  }

  async disconnect(): Promise<void> {
    if (!this.process) return;

    if (this.process.exitCode === null) {
      this.process.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        if (this.process?.exitCode !== null) resolve();
        else this.process?.once("close", () => resolve());
      });
    }
    this.process = undefined;
  }

  isConnected(): boolean {
    return this.process !== undefined && this.process.exitCode === null;
  }

  getCliPath(): string {
    return this.cliPath;
  }
}
