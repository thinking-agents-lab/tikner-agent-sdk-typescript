export type PermissionMode =
  "default" | "acceptEdits" | "auto" | "bypassPermissions" | "dontAsk" | "plan";

export interface McpServerConfig {
  transport: string[];
  env?: Record<string, unknown>;
}

export interface TiknerCodeOptions {
  allowedTools?: string[];
  maxThinkingTokens?: number;
  systemPrompt?: string;
  appendSystemPrompt?: string;
  mcpTools?: string[];
  mcpServers?: Record<string, McpServerConfig>;
  permissionMode?: PermissionMode;
  continueConversation?: boolean;
  resume?: string;
  sessionId?: string;
  maxTurns?: number;
  disallowedTools?: string[];
  model?: string;
  permissionPromptToolName?: string;
  cwd?: string;
  cliPath?: string;
}

export interface TextBlock {
  type: "text";
  text: string;
}

export interface ToolUseBlock {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultBlock {
  type: "tool_result";
  toolUseId: string;
  content?: string | Record<string, unknown>[] | null;
  isError?: boolean;
}

export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;

export interface UserMessage {
  type: "user";
  content: string;
}

export interface AssistantMessage {
  type: "assistant";
  content: ContentBlock[];
}

export interface SystemMessage {
  type: "system";
  subtype: string;
  data: Record<string, unknown>;
}

export interface TiknerResultBlock {
  [key: string]: unknown;
}

export interface ResultMessage {
  type: "result";
  subtype: string;
  costUsd: number;
  durationMs: number;
  durationApiMs: number;
  isError: boolean;
  numTurns: number;
  sessionId: string;
  totalCostUsd: number;
  usage?: Record<string, unknown>;
  result?: string;
  tikner?: TiknerResultBlock;
}

export type Message =
  UserMessage | AssistantMessage | SystemMessage | ResultMessage;

export interface StreamUserMessage {
  type: "user";
  message: { role: "user"; content: string };
  parent_tool_use_id: null;
  session_id: string;
}

export type Prompt = string | AsyncIterable<Record<string, unknown>>;
