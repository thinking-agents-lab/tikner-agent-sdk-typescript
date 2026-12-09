export class TiknerSDKError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TiknerSDKError";
  }
}

export class CLIConnectionError extends TiknerSDKError {
  constructor(message: string) {
    super(message);
    this.name = "CLIConnectionError";
  }
}

export class CLINotFoundError extends CLIConnectionError {
  readonly cliPath?: string;

  constructor(message = "Tikner Code not found", cliPath?: string) {
    super(cliPath ? `${message}: ${cliPath}` : message);
    this.name = "CLINotFoundError";
    this.cliPath = cliPath;
  }
}

export class ProcessError extends TiknerSDKError {
  readonly exitCode?: number;
  readonly stderr?: string;

  constructor(message: string, exitCode?: number, stderr?: string) {
    let fullMessage = message;
    if (exitCode !== undefined) fullMessage += ` (exit code: ${exitCode})`;
    if (stderr) fullMessage += `\nError output: ${stderr}`;
    super(fullMessage);
    this.name = "ProcessError";
    this.exitCode = exitCode;
    this.stderr = stderr;
  }
}

export class CLIJSONDecodeError extends TiknerSDKError {
  readonly line: string;
  readonly originalError: unknown;

  constructor(line: string, originalError: unknown) {
    super(
      `Failed to decode JSON: ${line.slice(0, 100)}${line.length > 100 ? "..." : ""}`,
    );
    this.name = "CLIJSONDecodeError";
    this.line = line;
    this.originalError = originalError;
  }
}
