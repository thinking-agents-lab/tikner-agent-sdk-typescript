export const __version__ = "0.0.2";

export { TiknerSDKClient } from "./client.js";
export { query } from "./query.js";
export { parseMessage } from "./messageParser.js";
export {
  CLIConnectionError,
  CLIJSONDecodeError,
  CLINotFoundError,
  ProcessError,
  TiknerSDKError,
} from "./errors.js";
export type {
  AssistantMessage,
  ContentBlock,
  McpServerConfig,
  Message,
  PermissionMode,
  Prompt,
  ResultMessage,
  StreamUserMessage,
  SystemMessage,
  TextBlock,
  TiknerCodeOptions,
  TiknerResultBlock,
  ToolResultBlock,
  ToolUseBlock,
  UserMessage,
} from "./types.js";
