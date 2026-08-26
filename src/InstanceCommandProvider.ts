import * as vscode from "vscode";
import { AppStorage } from "./AppStorage";
import { reportError } from "./log";

export class InstanceCommandProvider {
  constructor(private readonly storage: AppStorage) { }

  public async configureFilter(): Promise<void> {
    try {
      const oldFilter = this.storage.getCurrentInstanceFilter() || '';
      const filter = await vscode.window.showInputBox({
        prompt: 'Enter filter text for instances (leave empty to clear)',
        placeHolder: 'e.g. i-1234, Name, tag, etc.',
        value: oldFilter
      });
      if (filter === undefined) {
        return; // cancelled – leave the existing filter untouched
      }
      const trimmed = filter.trim();
      await this.storage.setCurrentInstanceFilter(trimmed);
      await vscode.commands.executeCommand('setContext', 'aspf.instance.filter-filled', trimmed.length > 0);
    } catch (err) {
      reportError('Failed to set instance filter', err);
    }
  }
}
