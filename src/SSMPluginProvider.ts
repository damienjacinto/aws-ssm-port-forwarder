import * as vscode from "vscode";
import { StartSessionCommandOutput, StartSessionCommand, SSMClient, TerminateSessionCommand } from "@aws-sdk/client-ssm";
import { spawn, ChildProcess } from "child_process";
import { log, logError, isSessionAlreadyGone } from "./log";

export type StartSsmPlugin = (
  sessionResponse: StartSessionCommandOutput,
  profile: string,
  region: string,
  command: StartSessionCommand,
  client: SSMClient
) => Promise<string | undefined>;

const activeChildren = new Set<ChildProcess>();

/** Terminate every running session-manager-plugin child. Called on extension deactivate. */
export function disposeAllPlugins(): void {
  for (const child of activeChildren) {
    child.kill();
  }
  activeChildren.clear();
}

export function startSSMPluginAndWait(
  sessionResponse: StartSessionCommandOutput,
  profile: string,
  region: string,
  command: StartSessionCommand,
  client: SSMClient
): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const ssmPluginArgs: string[] = [
      JSON.stringify(sessionResponse),
      region,
      'StartSession',
      profile,
      JSON.stringify(command.input),
      `https://ssm.${region}.amazonaws.com`
    ];

    const sessionId = sessionResponse.SessionId;
    let settled = false;

    const settle = (fn: () => void) => {
      if (!settled) {
        settled = true;
        fn();
      }
    };

    const terminateRemoteSession = async () => {
      if (!sessionId) {
        return;
      }
      try {
        await client.send(new TerminateSessionCommand({ SessionId: sessionId }));
        log(`Closed session ${sessionId}`);
      } catch (err) {
        if (isSessionAlreadyGone(err)) {
          log(`Session ${sessionId} was already closed`);
          return;
        }
        logError(`Failed to terminate session ${sessionId}`, err);
      }
    };

    const child = spawn('session-manager-plugin', ssmPluginArgs);
    activeChildren.add(child);

    child.stdout?.on('data', (data: Buffer) => {
      const text = data.toString();
      log(text.trimEnd());
      vscode.commands.executeCommand('aspf.session-list.refresh', 'ssm_plugin_data');
      if (text.includes('Waiting for connections')) {
        settle(() => resolve(sessionId));
      }
    });

    child.stderr?.on('data', (data: Buffer) => {
      log(data.toString().trimEnd());
    });

    child.on('error', (err) => {
      logError('Failed to start SSM plugin', err);
      vscode.window.showErrorMessage(
        'Failed to start session-manager-plugin. Make sure it is installed and on your PATH.'
      );
      vscode.commands.executeCommand('aspf.session-list.refresh', 'ssm_plugin_error');
      activeChildren.delete(child);
      settle(() => reject(err instanceof Error ? err : new Error(String(err))));
    });

    child.on('exit', (code, signal) => {
      activeChildren.delete(child);
      log(`session-manager-plugin for ${sessionId} exited (code=${code ?? 'null'}, signal=${signal ?? 'null'})`);
      void terminateRemoteSession();
      vscode.commands.executeCommand('aspf.session-list.refresh', 'ssm_plugin_exit');
      settle(() => reject(new Error(
        `session-manager-plugin exited before the tunnel was ready (code=${code ?? 'null'})`
      )));
    });
  });
}
