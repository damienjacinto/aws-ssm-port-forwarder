import * as vscode from "vscode";

/** A (profile, region) pair the user has added to the views. */
export interface Scope {
  readonly profile: string;
  readonly region: string;
}

export function scopeId(scope: Scope): string {
  return `${scope.profile}::${scope.region}`;
}

export function scopeLabel(scope: Scope): string {
  return `${scope.profile} · ${scope.region}`;
}

/** Collapsible group row shown at the root of the Instances and Sessions views. */
export class ScopeTreeItem extends vscode.TreeItem {
  constructor(public readonly scope: Scope) {
    super(scopeLabel(scope), vscode.TreeItemCollapsibleState.Expanded);
    this.contextValue = 'scope';
    this.iconPath = new vscode.ThemeIcon('account');
    this.id = scopeId(scope);
  }
}
