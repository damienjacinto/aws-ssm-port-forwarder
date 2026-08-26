import * as vscode from "vscode";
import { EC2InstanceTreeItem } from "./ec2Instance";
import { InstanceBase } from "./instanceBase";

export class ProfileItem implements vscode.QuickPickItem {
  constructor(
    public readonly label: string,
  ) {
    this.label = label;
  }
}

export class ProfileTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly status?: string,
    public readonly iconName?: string,
    public readonly iconColor?: string,
    public readonly children: (InstanceBase | EC2InstanceTreeItem)[] = []
  ) {
    super(label, vscode.TreeItemCollapsibleState.Expanded);
    this.description = status;
    if (iconName) {
      this.iconPath = new vscode.ThemeIcon(iconName, new vscode.ThemeColor(iconColor || ''));
    }
    this.children = children;
  }
}
