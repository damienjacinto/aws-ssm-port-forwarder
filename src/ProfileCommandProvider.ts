import * as vscode from "vscode";
import { listProfiles, isValidProfile } from "./ProfileManager";
import { AppStorage } from "./AppStorage";
import { ScopeTreeItem } from "./types/scope";
import { reportError } from "./log";

export class ProfileCommandProvider {
  constructor(private readonly storage: AppStorage) { }

  /** Add one or more (profile, region) scopes to the views. */
  public async addScope(): Promise<void> {
    try {
      const profiles = await listProfiles();
      if (profiles.length === 0) {
        vscode.window.showErrorMessage('No AWS profiles found in ~/.aws/config or ~/.aws/credentials.');
        return;
      }
      const profile = await vscode.window.showQuickPick(profiles, {
        title: "Select an AWS profile to add",
      });
      if (!profile) {
        return;
      }
      const valid = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `Validating ${profile}…` },
        () => isValidProfile(profile)
      );
      if (!valid) {
        vscode.window.showErrorMessage(`Profile "${profile}" is not valid. Check your AWS configuration.`);
        return;
      }
      const regions = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `Loading regions for ${profile}…` },
        () => this.storage.getRegions(profile)
      );
      const picked = await vscode.window.showQuickPick(regions, {
        title: `Select region(s) for ${profile}`,
        canPickMany: true,
      });
      if (!picked || picked.length === 0) {
        return;
      }
      for (const region of picked) {
        await this.storage.addScope({ profile, region });
      }
    } catch (err) {
      reportError('Failed to add profile', err);
    }
  }

  public async removeScope(node?: ScopeTreeItem): Promise<void> {
    try {
      let scope = node?.scope;
      if (!scope) {
        const scopes = this.storage.listScopes();
        const picked = await vscode.window.showQuickPick(
          scopes.map(s => ({ label: `${s.profile} · ${s.region}`, scope: s })),
          { title: 'Remove which profile / region?' }
        );
        scope = picked?.scope;
      }
      if (scope) {
        await this.storage.removeScope(scope);
      }
    } catch (err) {
      reportError('Failed to remove profile', err);
    }
  }
}
