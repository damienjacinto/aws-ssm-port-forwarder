import * as vscode from "vscode";
import { EC2Service } from "./ec2";
import { SSMService } from "./ssm";
import { EC2InstanceTreeItem } from "./types/ec2Instance";
import { InstanceBase } from "./types/instanceBase";
import { ProfileItem, ProfileTreeItem } from "./types/profile";
import { AppStorage } from "./AppStorage";

const validIcon = 'pass-filled';

export class ProfileTreeProvider implements vscode.TreeDataProvider<ProfileItem | ProfileTreeItem>, vscode.Disposable {
  private readonly disposables: vscode.Disposable[] = [];
  private _filter: string = '';

  private _onDidChangeTreeData: vscode.EventEmitter<ProfileItem | undefined> = new vscode.EventEmitter<ProfileItem | undefined>();
  readonly onDidChangeTreeData: vscode.Event<ProfileItem | undefined> = this._onDidChangeTreeData.event;

  constructor(private readonly storage: AppStorage) {
    this._filter = this.storage.getCurrentInstanceFilter() || '';
    this.disposables.push(
      this._onDidChangeTreeData,
      this.storage.onRegionSelectionChanged(() => this.refresh()),
      this.storage.onProfileSelectionChanged(() => this.refresh()),
      this.storage.onInstanceFilterChanged(() => {
        this._filter = this.storage.getCurrentInstanceFilter() || '';
        this.refresh();
      })
    );
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  getTreeItem(element: ProfileItem): vscode.TreeItem | Thenable<vscode.TreeItem> {
    if (element instanceof vscode.TreeItem) {
      return element;
    }
    return new vscode.TreeItem(element.label);
  }

  getChildren(element?: ProfileItem | undefined): vscode.ProviderResult<(ProfileItem | ProfileTreeItem)[]> {
    if (element) {
      if (element instanceof ProfileTreeItem) {
        return Promise.resolve(element.children as unknown as (ProfileItem | ProfileTreeItem)[]);
      }
      return Promise.resolve([]);
    }
    const currentProfile = this.storage.getCurrentProfileId();
    const currentRegion = this.storage.getCurrentRegion();
    if (currentProfile && currentRegion) {
      return this.getProfileTree(currentProfile, currentRegion);
    }
    return Promise.resolve([]);
  }

  private async getProfileTree(profile: string, region: string): Promise<(ProfileItem | ProfileTreeItem)[]> {
    const instanceTree = await this.getInstanceTree(region);
    let label = `Profile: ${profile}, region: ${region}`;
    const filter = this.storage.getCurrentInstanceFilter();
    if (filter && filter.trim() !== '') {
      label += ` (filter: "${filter}")`;
    }
    return [new ProfileTreeItem(label, "", "account", validIcon, instanceTree)];
  }

  private async getInstanceTree(region: string): Promise<(InstanceBase | EC2InstanceTreeItem)[]> {
    const credentialProvider = this.storage.getCredentialProvider();
    const ec2Service = new EC2Service(credentialProvider, region);
    const ssmService = new SSMService(credentialProvider, region);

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
      return [new EC2InstanceTreeItem(`No running instances found in region ${region}`)];
    }
    return allInstances;
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
