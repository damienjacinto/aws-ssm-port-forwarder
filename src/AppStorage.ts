import * as vscode from "vscode";

import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { RegionService } from "./regions";

const currentProfilesKey = 'aspf.currentProfileId';
const regionsKey = 'aspf.regions';
const currentRegionsKey = 'aspf.currentRegion';
const currentInstanceFilterKey = 'aspf.currentInstanceFilter';

export type CredentialProvider = ReturnType<typeof fromNodeProviderChain>;

export class AppStorage {
  private credentialProvider: CredentialProvider | undefined = undefined;
  public constructor(private readonly memento: vscode.Memento) {

  }

  public getCredentialProvider(): CredentialProvider {
    if (this.credentialProvider) {
      return this.credentialProvider;
    }
    this.credentialProvider = fromNodeProviderChain({ profile: this.getCurrentProfileId() });
    return this.credentialProvider;
  }

  // Profile
  private profileEmitter: vscode.EventEmitter<string> = new vscode.EventEmitter<string>();
  public readonly onProfileSelectionChanged: vscode.Event<string> = this.profileEmitter.event;

  // Region
  private regionEmitter: vscode.EventEmitter<string> = new vscode.EventEmitter<string>();
  public readonly onRegionSelectionChanged: vscode.Event<string> = this.regionEmitter.event;

  // Instance Filter
  private filterEmitter: vscode.EventEmitter<string> = new vscode.EventEmitter<string>();
  public readonly onInstanceFilterChanged: vscode.Event<string> = this.filterEmitter.event;

  // Profile methods
  public getCurrentProfileId(): string | undefined {
    return this.memento.get<string>(currentProfilesKey);
  }
  public async setCurrentProfileId(id: string | undefined): Promise<void> {
    await this.memento.update(currentProfilesKey, id);
    this.credentialProvider = undefined;
    this.profileEmitter.fire('profile_update');
  }

  // Region methods
  public getCurrentRegion(): string | undefined {
    return this.memento.get<string>(currentRegionsKey);
  }
  public async setCurrentRegion(id: string | undefined): Promise<void> {
    await this.memento.update(currentRegionsKey, id);
    this.credentialProvider = undefined;
    this.regionEmitter.fire('region_update');
  }
  public async getRegions(): Promise<string[]> {
    let storedRegions = this.memento.get<string[]>(regionsKey, []);
    if (!storedRegions || storedRegions.length === 0) {
      const credentialProvider = this.getCredentialProvider();
      const regionService = new RegionService(credentialProvider);
      storedRegions = await regionService.getRegions();
      await this.updateRegionData(storedRegions);
    }
    return storedRegions;
  }
  private async updateRegionData(regions: string[]) {
    await this.memento.update(regionsKey, regions);
  }

  // Instance Filter methods
  public getCurrentInstanceFilter(): string | undefined {
    return this.memento.get<string>(currentInstanceFilterKey);
  }
  public async setCurrentInstanceFilter(filter: string | undefined): Promise<void> {
    await this.memento.update(currentInstanceFilterKey, filter);
    this.filterEmitter.fire('instance_filter_update');
  }
}
