import * as vscode from "vscode";
import { SSMService } from './ssm';
import { Session } from "./types/session";
import { AppStorage } from "./AppStorage";
import { RefreshManager } from "./RefreshManager";
import { InstanceBase } from "./types/instanceBase";
import { RDSService } from "./rds";
import { startSSMPluginAndWait } from "./SSMPluginProvider";
import { reportError, isSessionAlreadyGone, log } from "./log";

export class SessionTreeProvider implements vscode.TreeDataProvider<Session>, vscode.Disposable {
  private readonly treeView: vscode.TreeView<Session>;
  private readonly disposables: vscode.Disposable[] = [];

  private _onDidChangeTreeData: vscode.EventEmitter<Session | undefined> = new vscode.EventEmitter<Session | undefined>();
  readonly onDidChangeTreeData: vscode.Event<Session | undefined> = this._onDidChangeTreeData.event;

  constructor(
    private readonly storage: AppStorage,
    private readonly refreshManager: RefreshManager
  ) {
    this.treeView = vscode.window.createTreeView('aspf.session-list', { treeDataProvider: this });
    this.disposables.push(
      this.treeView,
      this._onDidChangeTreeData,
      this.storage.onRegionSelectionChanged(() => this.refresh('region_update')),
      this.storage.onProfileSelectionChanged(() => this.refresh('profile_update')),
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

  public async terminateSession(session: Session): Promise<void> {
    const ssmService = this.getService();
    if (!ssmService) {
      return;
    }
    try {
      await ssmService.terminateSession(session.sessionId);
    } catch (err) {
      if (isSessionAlreadyGone(err)) {
        log(`Session ${session.sessionId} was already closed`);
      } else {
        reportError('Failed to terminate session', err);
      }
    } finally {
      this.refresh('session_terminated');
    }
  }

  public async startPortForwardingSession(target: InstanceBase): Promise<void> {
    try {
      const localPort = await this.promptPort('Enter local host port');
      if (!localPort) {
        return;
      }
      const remotePort = await this.promptPort('Enter instance port');
      if (!remotePort) {
        return;
      }

      const ssmService = this.getService();
      if (!ssmService) {
        return;
      }
      await ssmService.startPortForwardingSession(
        target,
        localPort,
        remotePort,
        this.storage.getCurrentProfileId() ?? '',
        startSSMPluginAndWait
      );
      this.refresh('session_started');
    } catch (err) {
      reportError('Failed to start port forwarding session', err);
    }
  }

  public async startRemotePortForwardingSession(target: InstanceBase): Promise<void> {
    try {
      const localPort = await this.promptPort('Enter local host port');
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

      const ssmService = this.getService();
      if (!ssmService) {
        return;
      }
      await ssmService.startRemotePortForwardingSession(
        target,
        localPort,
        remotePort,
        remoteHost,
        this.storage.getCurrentProfileId() ?? '',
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
  public async connectToRds(target: InstanceBase): Promise<void> {
    try {
      const currentProfile = this.storage.getCurrentProfileId();
      const currentRegion = this.storage.getCurrentRegion();
      if (!currentProfile || !currentRegion) {
        return;
      }

      const rdsService = new RDSService(this.storage.getCredentialProvider(), currentRegion);
      const databases = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Loading RDS databases…' },
        () => rdsService.listDatabases()
      );
      if (databases.length === 0) {
        vscode.window.showInformationMessage(`No reachable RDS databases found in ${currentRegion}.`);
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

      const localPort = await this.promptPort('Enter local host port', String(picked.db.port));
      if (!localPort) {
        return;
      }

      const ssmService = this.getService();
      if (!ssmService) {
        return;
      }
      await ssmService.startRemotePortForwardingSession(
        target,
        localPort,
        String(picked.db.port),
        picked.db.endpoint,
        currentProfile,
        startSSMPluginAndWait
      );
      this.refresh('session_started');
    } catch (err) {
      reportError('Failed to start RDS port forwarding session', err);
    }
  }

  getTreeItem(element: Session): vscode.TreeItem {
    return element;
  }

  getChildren(element?: Session | undefined): vscode.ProviderResult<Session[]> {
    if (element) {
      return Promise.resolve([]);
    }
    const ssmService = this.getService();
    return ssmService ? ssmService.listConnectedSessions() : Promise.resolve([]);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }

  private getService(): SSMService | undefined {
    const currentProfile = this.storage.getCurrentProfileId();
    const currentRegion = this.storage.getCurrentRegion();
    if (!currentProfile || !currentRegion) {
      return undefined;
    }
    return new SSMService(this.storage.getCredentialProvider(), currentRegion);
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
}
