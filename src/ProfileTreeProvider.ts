import * as vscode from "vscode";
import { EC2Service } from "./ec2";
import { SSMService } from "./ssm";
import { EC2InstanceTreeItem } from "./types/ec2Instance";
import { InstanceBase } from "./types/instanceBase";
import { Scope, ScopeTreeItem } from "./types/scope";
import { AppStorage } from "./AppStorage";

type Node = ScopeTreeItem | InstanceBase | EC2InstanceTreeItem;

export class ProfileTreeProvider implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private readonly disposables: vscode.Disposable[] = [];
  private _filter: string = '';

  private _onDidChangeTreeData: vscode.EventEmitter<Node | undefined> = new vscode.EventEmitter<Node | undefined>();
  readonly onDidChangeTreeData: vscode.Event<Node | undefined> = this._onDidChangeTreeData.event;

  constructor(private readonly storage: AppStorage) {
    this._filter = this.storage.getCurrentInstanceFilter() || '';
    this.disposables.push(
      this._onDidChangeTreeData,
      this.storage.onScopesChanged(() => this.refresh()),
      this.storage.onInstanceFilterChanged(() => {
        this._filter = this.storage.getCurrentInstanceFilter() || '';
        this.refresh();
      })
    );
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  getTreeItem(element: Node): vscode.TreeItem {
    return element;
  }

  getChildren(element?: Node): vscode.ProviderResult<Node[]> {
    if (!element) {
      const filter = this._filter.trim();
      return this.storage.listScopes().map(scope => {
        const item = new ScopeTreeItem(scope);
        if (filter !== '') {
          item.description = `filter: "${filter}"`;
        }
        return item;
      });
    }
    if (element instanceof ScopeTreeItem) {
      return this.getInstanceTree(element.scope);
    }
    return [];
  }

  private async getInstanceTree(scope: Scope): Promise<(InstanceBase | EC2InstanceTreeItem)[]> {
    const credentialProvider = this.storage.getCredentialProvider(scope.profile);
    const ec2Service = new EC2Service(credentialProvider, scope);
    const ssmService = new SSMService(credentialProvider, scope);

    const [instances, managedInstances] = await Promise.all([
      ec2Service.listEC2Instances(),
      ssmService.listManagedInstances()
    ]);

    let allInstances: InstanceBase[] = [...instances, ...managedInstances];
    const filter = this._filter.trim().toLowerCase();
    if (filter !== '') {
      allInstances = allInstances.filter(inst =>
        inst.label.toLowerCase().includes(filter) ||
        inst.instanceId.toLowerCase().includes(filter) ||
        inst.status.toLowerCase().includes(filter)
      );
    }

    if (allInstances.length === 0) {
      return [new EC2InstanceTreeItem(`No running instances in ${scope.region}`)];
    }
    return allInstances;
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
