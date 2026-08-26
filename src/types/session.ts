import * as vscode from "vscode";
import { Scope } from "./scope";

export type SessionKind = 'rds' | 'eks' | 'host' | 'port';

const KIND_ICON: Record<SessionKind, string> = {
  rds: 'database',
  eks: 'cloud',
  host: 'globe',
  port: 'plug',
};

const KIND_LABEL: Record<SessionKind, string> = {
  rds: 'RDS',
  eks: 'EKS',
  host: 'Host',
  port: 'Port',
};

export class Session extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly sessionId: string,
    public readonly status: string,
    public readonly target: string,
    public readonly startDate: Date,
    public readonly documentName: string,
    public readonly reason: string,
    public readonly profile: string,
    public readonly region: string,
    public readonly kind: SessionKind,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState
  ) {
    super(label, collapsibleState);
    // Strip any "[rds] " tag from the stored reason and prefix a readable kind badge.
    const route = label.replace(/^\[(?:rds|eks|host|port)\]\s*/i, '');
    this.label = `${KIND_LABEL[kind]}  ${route}`;
    this.description = status;
    this.contextValue = 'session';
    this.iconPath = new vscode.ThemeIcon(
      KIND_ICON[kind],
      status === 'Connected' ? undefined : new vscode.ThemeColor('disabledForeground')
    );
    const hoverMessage = this.generateTooltip();
    this.tooltip = hoverMessage.value;
  }

  get scope(): Scope {
    return { profile: this.profile, region: this.region };
  }

  private generateTooltip() {
    // Not trusted: the fields below come from AWS API responses (instance names,
    // tags, session reasons) and must not be able to render command links.
    const hoverMessage = new vscode.MarkdownString();
    hoverMessage.appendMarkdown(`* Type: ${KIND_LABEL[this.kind]}\n`);
    hoverMessage.appendMarkdown(`* SessionId: ${this.sessionId}\n`);
    hoverMessage.appendMarkdown(`* Target: ${this.target}\n`);
    hoverMessage.appendMarkdown(`* Start Date: ${this.startDate.toString()}\n`);
    hoverMessage.appendMarkdown(`* Document Name: ${this.documentName}\n`);
    if (this.profile) {
      hoverMessage.appendMarkdown(`* Profile: ${this.profile}\n`);
    }
    hoverMessage.appendMarkdown(`* Region: ${this.region}\n`);
    return hoverMessage;
  }
}
