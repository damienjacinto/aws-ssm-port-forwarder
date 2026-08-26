import * as vscode from "vscode";

let channel: vscode.OutputChannel | undefined;

export function initLog(context: vscode.ExtensionContext): void {
  channel = vscode.window.createOutputChannel("AWS SSM Port Forwarder");
  context.subscriptions.push(channel);
}

export function log(message: string): void {
  channel?.appendLine(message);
  console.log(message);
}

export function logError(context: string, err: unknown): void {
  const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
  channel?.appendLine(`[error] ${context}: ${detail}`);
  console.error(`${context}:`, err);
}

/** Log the error and surface it to the user as an error notification. */
export function reportError(context: string, err: unknown): void {
  logError(context, err);
  const message = err instanceof Error ? err.message : String(err);
  vscode.window.showErrorMessage(`${context}: ${message}`);
}

/**
 * True when a TerminateSession call failed only because the session was already
 * gone. session-manager-plugin terminates its own session on a clean exit, so
 * the extension's follow-up cleanup routinely races into this.
 */
export function isSessionAlreadyGone(err: unknown): boolean {
  return err instanceof Error && err.name === "ValidationException";
}
