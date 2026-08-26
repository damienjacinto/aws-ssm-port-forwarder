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
