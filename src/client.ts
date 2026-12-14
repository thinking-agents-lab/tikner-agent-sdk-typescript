import { CLIConnectionError } from "./errors.js";
import { parseMessage } from "./messageParser.js";
import { SubprocessCLITransport } from "./subprocess.js";
import type { Message, Prompt, TiknerCodeOptions } from "./types.js";

export class TiknerSDKClient implements AsyncDisposable {
  readonly options: TiknerCodeOptions;
  private transport?: SubprocessCLITransport;

  constructor(options: TiknerCodeOptions = {}) {
    this.options = options;
  }

  async connect(prompt?: Prompt): Promise<void> {
    async function* emptyStream(): AsyncGenerator<Record<string, unknown>> {}

    this.transport = new SubprocessCLITransport(
      prompt === undefined ? emptyStream() : prompt,
      this.options,
      this.options.cliPath,
    );
    await this.transport.connect();

    if (typeof prompt === "string") await this.sendMessage(prompt);
  }

  async *receiveMessages(): AsyncGenerator<Message> {
    if (!this.transport)
      throw new CLIConnectionError("Not connected. Call connect() first.");

    for await (const data of this.transport.receiveMessages()) {
      const message = parseMessage(data);
      if (message) yield message;
    }
  }

  async sendMessage(
    prompt: string | AsyncIterable<Record<string, unknown>>,
    sessionId = "default",
  ): Promise<void> {
    if (!this.transport)
      throw new CLIConnectionError("Not connected. Call connect() first.");

    if (typeof prompt === "string") {
      await this.transport.sendRequest(
        [
          {
            type: "user",
            message: { role: "user", content: prompt },
            parent_tool_use_id: null,
            session_id: sessionId,
          },
        ],
        { session_id: sessionId },
      );
      return;
    }

    const messages: Record<string, unknown>[] = [];
    for await (const message of prompt) {
      messages.push(
        "session_id" in message
          ? message
          : { ...message, session_id: sessionId },
      );
    }
    if (messages.length)
      await this.transport.sendRequest(messages, { session_id: sessionId });
  }

  async interrupt(): Promise<void> {
    if (!this.transport)
      throw new CLIConnectionError("Not connected. Call connect() first.");
    await this.transport.interrupt();
  }

  async *receiveResponse(): AsyncGenerator<Message> {
    for await (const message of this.receiveMessages()) {
      yield message;
      if (message.type === "result") return;
    }
  }

  async disconnect(): Promise<void> {
    if (this.transport) await this.transport.disconnect();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.disconnect();
  }
}
