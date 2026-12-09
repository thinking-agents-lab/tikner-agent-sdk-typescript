import { parseMessage } from "./messageParser.js";
import { SubprocessCLITransport } from "./subprocess.js";
import type { Message, Prompt, TiknerCodeOptions } from "./types.js";

export async function* query(
  prompt: Prompt,
  options: TiknerCodeOptions = {},
): AsyncGenerator<Message> {
  const transport = new SubprocessCLITransport(
    prompt,
    options,
    options.cliPath,
    typeof prompt !== "string",
  );

  try {
    await transport.connect();
    for await (const data of transport.receiveMessages()) {
      const message = parseMessage(data);
      if (message) yield message;
    }
  } finally {
    await transport.disconnect();
  }
}
