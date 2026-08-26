import * as vscode from 'vscode';

const pollingIntervalMs = 60 * 1000; // One minute

export class RefreshManager extends vscode.Disposable {
  private readonly autoRefreshDisposables: vscode.Disposable[] = [];
  private readonly emitter: vscode.EventEmitter<string> = new vscode.EventEmitter<string>();
  public readonly onTimedEvent: vscode.Event<string> = this.emitter.event;

  public constructor() {
    super(() => vscode.Disposable.from(...this.autoRefreshDisposables).dispose());
    this.setupRefreshOnInterval();
  }

  private setupRefreshOnInterval(): void {
    const timer = setInterval(() => this.emitter.fire('auto_session_list_update'), pollingIntervalMs);
    this.autoRefreshDisposables.push(
      new vscode.Disposable(() => clearInterval(timer)),
      this.emitter
    );
  }
}
