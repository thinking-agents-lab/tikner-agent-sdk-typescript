import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { query } from "../src/query.js";
import { TiknerSDKClient } from "../src/client.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function createFakeTikner(
  script: string,
): Promise<{ directory: string; cliPath: string }> {
  const directory = await mkdtemp(join(tmpdir(), "tikner-sdk-test-"));
  temporaryDirectories.push(directory);
  const cliPath = join(directory, "tikner");
  await writeFile(cliPath, script, "utf8");
  await chmod(cliPath, 0o755);
  return { directory, cliPath };
}

describe("subprocess integration", () => {
  it("handles a JSON line split across stdout chunks", async () => {
    const fake = await createFakeTikner(`#!/usr/bin/env node
const line = JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "hello" }] } });
const split = Math.floor(line.length / 2);
process.stdout.write(line.slice(0, split));
setTimeout(() => process.stdout.write(line.slice(split) + "\\n"), 5);
`);

    const messages = [];
    for await (const message of query("say hi", { cliPath: fake.cliPath })) {
      messages.push(message);
    }

    expect(messages).toEqual([
      { type: "assistant", content: [{ type: "text", text: "hello" }] },
    ]);
  });

  it("opens streaming stdin and sends follow-up messages", async () => {
    const fake = await createFakeTikner(`#!/usr/bin/env node
const readline = require("node:readline");
const input = readline.createInterface({ input: process.stdin });
input.on("line", (line) => {
  const message = JSON.parse(line);
  process.stdout.write(JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: message.message.content }] } }) + "\\n");
});
input.on("close", () => {});
`);

    const client = new TiknerSDKClient({ cliPath: fake.cliPath });
    await client.connect();
    await client.sendMessage("follow up", "test-session");

    const messages = [];
    for await (const message of client.receiveMessages()) {
      messages.push(message);
      if (message.type === "assistant") break;
    }

    await client.disconnect();
    expect(messages).toEqual([
      { type: "assistant", content: [{ type: "text", text: "follow up" }] },
    ]);
  });
});
