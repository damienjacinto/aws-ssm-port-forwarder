import * as vscode from "vscode";
import { listProfiles, isValidProfile } from "./ProfileManager";
import { AppStorage } from "./AppStorage";
import { reportError } from "./log";

export class ProfileCommandProvider {
  constructor(private readonly storage: AppStorage) { }

  public async configureProfile(): Promise<void> {
    try {
      const profiles = await listProfiles();
      const selectedProfile = await vscode.window.showQuickPick(profiles, {
        title: "Select an AWS profile",
      });
      if (!selectedProfile) {
        return;
      }
      if (await isValidProfile(selectedProfile)) {
        await this.storage.setCurrentProfileId(selectedProfile);
      } else {
        vscode.window.showErrorMessage('Selected profile is not valid. Please check your AWS configuration.');
      }
    } catch (err) {
      reportError('Failed to configure profile', err);
    }
  }
}
