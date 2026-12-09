import { query, TiknerSDKClient } from "../src/index.js";

async function oneShot(): Promise<void> {
  for await (const message of query("Explain this infrastructure repository", {
    permissionMode: "plan",
  })) {
    if (message.type === "assistant") {
      for (const block of message.content) {
        if (block.type === "text") console.log(block.text);
      }
    }
  }
}

async function interactive(): Promise<void> {
  const client = new TiknerSDKClient({ permissionMode: "acceptEdits" });
  await client.connect("Review the Terraform files");

  for await (const message of client.receiveResponse()) {
    if (message.type === "result") {
      console.log(message.tikner);
    }
  }

  await client.disconnect();
}

await oneShot();
await interactive();
