import * as vscode from "vscode";
import { createServer } from "net";
import { SSMService } from './ssm';
import { Session } from "./types/session";
import { AppStorage } from "./AppStorage";
import { RefreshManager } from "./RefreshManager";
import { InstanceBase } from "./types/instanceBase";
import { Scope, ScopeTreeItem } from "./types/scope";
import { RDSService } from "./rds";
import { EKSService } from "./eks";
import { startSSMPluginAndWait } from "./SSMPluginProvider";
import { reportError, isSessionAlreadyGone, log } from "./log";

/**
 * Localhost port pre-filled for a tunnel. The value comes entirely from the
 * `aspf.<service>.localPort` setting (its default is declared in package.json,
 * not here); returns undefined only if the setting is somehow absent.
 */
function localPortDefault(service: 'rds' | 'eks'): string | undefined {
  const configured = vscode.workspace.getConfiguration('aspf').get<number>(`${service}.localPort`);
  return typeof configured === 'number' ? String(configured) : undefined;
}

type Node = ScopeTreeItem | Session;

export class SessionTreeProvider implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private readonly treeView: vscode.TreeView<Node>;
  private readonly disposables: vscode.Disposable[] = [];

  private _onDidChangeTreeData: vscode.EventEmitter<Node | undefined> = new vscode.EventEmitter<Node | undefined>();
  readonly onDidChangeTreeData: vscode.Event<Node | undefined> = this._onDidChangeTreeData.event;

  constructor(
    private readonly storage: AppStorage,
    private readonly refreshManager: RefreshManager
  ) {
    this.treeView = vscode.window.createTreeView('aspf.session-list', { treeDataProvider: this });
    this.disposables.push(
      this.treeView,
      this._onDidChangeTreeData,
      this.storage.onScopesChanged(() => this.refresh('scopes_changed')),
      this.refreshManager.onTimedEvent(() => {
        // Skip the periodic poll when the view isn't visible to avoid needless API calls.
        if (this.treeView.visible) {
          this.refresh('auto_session_list_update');
        }
      })
    );
  }

  public refresh(_eventName?: string): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  public async terminateSession(session?: Session): Promise<void> {
    // Invoked from the row context menu (node passed) but can also fire without
    // one (palette/keybinding/overflow menu); fall back to the tree selection.
    const target = session ?? this.treeView.selection.find((n): n is Session => n instanceof Session);
    if (!target?.sessionId) {
      vscode.window.showWarningMessage('Select a session in the Sessions view to terminate.');
      return;
    }
    try {
      await this.serviceFor(target.scope).terminateSession(target.sessionId);
    } catch (err) {
      if (isSessionAlreadyGone(err)) {
        log(`Session ${target.sessionId} was already closed`);
      } else {
        reportError('Failed to terminate session', err);
      }
    } finally {
      this.refresh('session_terminated');
    }
  }

  public async terminateAllSessions(): Promise<void> {
    const scopes = this.storage.listScopes();
    if (scopes.length === 0) {
      return;
    }
    const perScope = await Promise.all(
      scopes.map(async scope => ({ scope, sessions: await this.serviceFor(scope).listConnectedSessions() }))
    );
    const total = perScope.reduce((n, s) => n + s.sessions.length, 0);
    if (total === 0) {
      vscode.window.showInformationMessage('No active sessions to terminate.');
      return;
    }
    const plural = total === 1 ? '' : 's';
    const choice = await vscode.window.showWarningMessage(
      `Terminate all ${total} active session${plural} across ${scopes.length} profile${scopes.length === 1 ? '' : 's'}?`,
      { modal: true },
      'Terminate All'
    );
    if (choice !== 'Terminate All') {
      return;
    }
    try {
      const results = await Promise.allSettled(
        perScope.flatMap(({ scope, sessions }) => {
          const service = this.serviceFor(scope);
          return sessions.map(s => service.terminateSession(s.sessionId));
        })
      );
      const failures = results.filter(
        (r): r is PromiseRejectedResult => r.status === 'rejected' && !isSessionAlreadyGone(r.reason)
      );
      if (failures.length > 0) {
        reportError(`Failed to terminate ${failures.length} of ${total} session${plural}`, failures[0].reason);
      } else {
        vscode.window.showInformationMessage(`Terminated ${total} session${plural}.`);
      }
    } finally {
      this.refresh('sessions_terminated_all');
    }
  }

  public async startPortForwardingSession(target?: InstanceBase): Promise<void> {
    if (!target?.instanceId) {
      return;
    }
    try {
      const localPort = await this.promptLocalPort();
      if (!localPort) {
        return;
      }
      const remotePort = await this.promptPort('Enter instance port');
      if (!remotePort) {
        return;
      }
      await this.serviceFor(target.scope).startPortForwardingSession(
        target,
        localPort,
        remotePort,
        startSSMPluginAndWait
      );
      this.refresh('session_started');
    } catch (err) {
      reportError('Failed to start port forwarding session', err);
    }
  }

  public async startRemotePortForwardingSession(target?: InstanceBase): Promise<void> {
    if (!target?.instanceId) {
      return;
    }
    try {
      const localPort = await this.promptLocalPort();
      if (!localPort) {
        return;
      }

      const remoteHost = await vscode.window.showInputBox({ prompt: 'Enter remote host' });
      if (!remoteHost) {
        return;
      }

      const remotePort = await this.promptPort('Enter remote host port');
      if (!remotePort) {
        return;
      }
      await this.serviceFor(target.scope).startRemotePortForwardingSession(
        target,
        localPort,
        remotePort,
        remoteHost,
        startSSMPluginAndWait
      );
      this.refresh('session_started');
    } catch (err) {
      reportError('Failed to start remote port forwarding session', err);
    }
  }

  /**
   * Port-forwards a local port to an existing RDS/Aurora endpoint through
   * `target`, which must be an SSM-managed instance with network access to the
   * database (a "jump host").
   */
  public async connectToRds(target?: InstanceBase): Promise<void> {
    if (!target?.instanceId) {
      return;
    }
    try {
      const { profile, region } = target.scope;
      const rdsService = new RDSService(this.storage.getCredentialProvider(profile), region);
      const databases = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Loading RDS databases…' },
        () => rdsService.listDatabases()
      );
      if (databases.length === 0) {
        vscode.window.showInformationMessage(`No reachable RDS databases found in ${region}.`);
        return;
      }

      const picked = await vscode.window.showQuickPick(
        databases.map(db => ({
          label: db.identifier,
          description: `${db.endpoint}:${db.port}`,
          detail: db.engine,
          db
        })),
        {
          title: `Select an RDS database to reach via ${target.label}`,
          matchOnDescription: true,
          matchOnDetail: true
        }
      );
      if (!picked) {
        return;
      }

      // Editable per run; default comes from `aspf.rds.localPort`.
      const localPort = await this.promptLocalPort(localPortDefault('rds'));
      if (!localPort) {
        return;
      }
      await this.serviceFor(target.scope).startRemotePortForwardingSession(
        target,
        localPort,
        String(picked.db.port),
        picked.db.endpoint,
        startSSMPluginAndWait,
        'rds'
      );
      this.refresh('session_started');
    } catch (err) {
      reportError('Failed to start RDS port forwarding session', err);
    }
  }

  /**
   * Port-forwards a local port to an EKS cluster's Kubernetes API server through
   * `target`, an SSM-managed instance with network access to the cluster
   * endpoint (a "jump host").
   */
  public async connectToEks(target?: InstanceBase): Promise<void> {
    if (!target?.instanceId) {
      return;
    }
    try {
      const { profile, region } = target.scope;
      const eksService = new EKSService(this.storage.getCredentialProvider(profile), region);
      const clusters = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Loading EKS clusters…' },
        () => eksService.listClusters()
      );
      if (clusters.length === 0) {
        vscode.window.showInformationMessage(`No EKS clusters found in ${region}.`);
        return;
      }

      const picked = await vscode.window.showQuickPick(
        clusters.map(cluster => ({
          label: cluster.name,
          description: `${cluster.endpoint}:${cluster.port}`,
          detail: [cluster.version && `v${cluster.version}`, cluster.status].filter(Boolean).join(' · '),
          cluster
        })),
        {
          title: `Select an EKS cluster to reach via ${target.label}`,
          matchOnDescription: true,
          matchOnDetail: true
        }
      );
      if (!picked) {
        return;
      }

      // The API server always listens on 443 remotely; default the *local* port
      // to an unprivileged one (binding 443 locally needs root). Editable per run,
      // and the default is configurable via `aspf.eks.localPort`.
      const localPort = await this.promptLocalPort(localPortDefault('eks'));
      if (!localPort) {
        return;
      }
      await this.serviceFor(target.scope).startRemotePortForwardingSession(
        target,
        localPort,
        String(picked.cluster.port),
        picked.cluster.endpoint,
        startSSMPluginAndWait,
        'eks'
      );
      this.refresh('session_started');
      vscode.window.showInformationMessage(
        `EKS tunnel to ${picked.cluster.name} is up. Set your kubeconfig server to https://localhost:${localPort}`
      );
    } catch (err) {
      reportError('Failed to start EKS port forwarding session', err);
    }
  }

  getTreeItem(element: Node): vscode.TreeItem {
    return element;
  }

  getChildren(element?: Node): vscode.ProviderResult<Node[]> {
    if (!element) {
      return this.storage.listScopes().map(scope => new ScopeTreeItem(scope));
    }
    if (element instanceof ScopeTreeItem) {
      return this.serviceFor(element.scope).listConnectedSessions();
    }
    return [];
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }

  private serviceFor(scope: Scope): SSMService {
    return new SSMService(this.storage.getCredentialProvider(scope.profile), scope);
  }

  private async promptPort(prompt: string, defaultValue?: string): Promise<string | undefined> {
    const value = await vscode.window.showInputBox({
      prompt,
      value: defaultValue,
      placeHolder: defaultValue ?? '22',
      validateInput: (port: string) => {
        const n = Number(port);
        return Number.isInteger(n) && n >= 1 && n <= 65535
          ? undefined
          : 'Enter a port number between 1 and 65535';
      }
    });
    return value?.trim() || undefined;
  }

  /** Prompts for a local port and rejects it up front if something is already listening on it. */
  private async promptLocalPort(defaultValue?: string): Promise<string | undefined> {
    const port = await this.promptPort('Enter local host port', defaultValue);
    if (!port) {
      return undefined;
    }
    if (!(await isLocalPortFree(port))) {
      vscode.window.showErrorMessage(
        `Local port ${port} is already in use. Close whatever is using it or choose another port.`
      );
      return undefined;
    }
    return port;
  }
}

/** Resolves false when a TCP listener on 127.0.0.1:<port> can't be opened (port taken). */
function isLocalPortFree(port: string): Promise<boolean> {
  return new Promise(resolve => {
    const tester = createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => tester.close(() => resolve(true)));
    tester.listen(Number(port), '127.0.0.1');
  });
}
