import * as vscode from "vscode";
import { AppStorage } from "./AppStorage";
import { reportError } from "./log";

export class RegionCommandProvider {
  constructor(private readonly storage: AppStorage) { }

  public async configureRegion(): Promise<void> {
    try {
      const currentProfile = this.storage.getCurrentProfileId();
      if (!currentProfile) {
        vscode.window.showErrorMessage('Select a valid profile first.');
        return;
      }
      const regionNames = await this.storage.getRegions();
      const selectedRegion = await vscode.window.showQuickPick(regionNames, {
        title: "Select an AWS region",
      });
      if (selectedRegion) {
        await this.storage.setCurrentRegion(selectedRegion);
      }
    } catch (err) {
      reportError('Failed to configure region', err);
    }
  }
}
