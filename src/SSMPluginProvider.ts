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
    const params = command.input.Parameters ?? {};
    const localPort = params.localPortNumber?.[0] ?? '?';
    const remotePort = params.portNumber?.[0] ?? '?';
    const remoteHost = params.host?.[0] ?? command.input.Target ?? '?';
    const route = `localhost:${localPort} -> ${remoteHost}:${remotePort}`;
    let settled = false;
    let recentOutput = '';
    const remember = (text: string) => { recentOutput = (recentOutput + text).slice(-2000); };

    log(`Starting port forward via ${command.input.Target} (${route})${sessionId ? `, session ${sessionId}` : ''}`);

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
      remember(text);
      log(text.trimEnd());
      vscode.commands.executeCommand('aspf.session-list.refresh', 'ssm_plugin_data');
      if (text.includes('Waiting for connections')) {
        log(`Tunnel ready (${route})`);
        settle(() => resolve(sessionId));
      }
    });

    child.stderr?.on('data', (data: Buffer) => {
      const text = data.toString();
      remember(text);
      log(text.trimEnd());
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
      log(`session-manager-plugin for ${sessionId} (${route}) exited (code=${code ?? 'null'}, signal=${signal ?? 'null'})`);
      void terminateRemoteSession();
      vscode.commands.executeCommand('aspf.session-list.refresh', 'ssm_plugin_exit');
      const portInUse = /address already in use|bind:|EADDRINUSE|in use|already been used/i.test(recentOutput);
      settle(() => reject(new Error(
        portInUse
          ? `Local port ${localPort} is already in use.`
          : `session-manager-plugin exited before the tunnel was ready (code=${code ?? 'null'})`
      )));
    });
  });
}
