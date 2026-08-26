import * as vscode from "vscode";

import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { RegionService } from "./regions";
import { Scope, scopeId } from "./types/scope";

const scopesKey = 'aspf.scopes';
const regionsKeyPrefix = 'aspf.regions:';
const currentInstanceFilterKey = 'aspf.currentInstanceFilter';

// Legacy single-selection keys (pre multi-profile); migrated on first run.
const legacyProfileKey = 'aspf.currentProfileId';
const legacyRegionKey = 'aspf.currentRegion';

export type CredentialProvider = ReturnType<typeof fromNodeProviderChain>;

export class AppStorage {
  private readonly credentialProviders = new Map<string, CredentialProvider>();

  public constructor(private readonly memento: vscode.Memento) {
    this.migrateLegacySelection();
  }

  private migrateLegacySelection(): void {
    if (this.memento.get(scopesKey) !== undefined) {
      return;
    }
    const profile = this.memento.get<string>(legacyProfileKey);
    const region = this.memento.get<string>(legacyRegionKey);
    if (profile && region) {
      void this.memento.update(scopesKey, [{ profile, region }]);
    }
  }

  /** One cached credential provider per profile. */
  public getCredentialProvider(profile: string): CredentialProvider {
    let provider = this.credentialProviders.get(profile);
    if (!provider) {
      provider = fromNodeProviderChain({ profile });
      this.credentialProviders.set(profile, provider);
    }
    return provider;
  }

  // Scopes
  private scopesEmitter = new vscode.EventEmitter<void>();
  public readonly onScopesChanged: vscode.Event<void> = this.scopesEmitter.event;

  public listScopes(): Scope[] {
    const scopes = this.memento.get<Scope[]>(scopesKey);
    if (scopes) {
      return scopes;
    }
    // Fall back to the legacy single selection until migration persists (see constructor).
    const profile = this.memento.get<string>(legacyProfileKey);
    const region = this.memento.get<string>(legacyRegionKey);
    return profile && region ? [{ profile, region }] : [];
  }
  public hasScopes(): boolean {
    return this.listScopes().length > 0;
  }
  public async addScope(scope: Scope): Promise<void> {
    const scopes = this.listScopes();
    if (scopes.some(s => scopeId(s) === scopeId(scope))) {
      return;
    }
    await this.memento.update(scopesKey, [...scopes, scope]);
    this.scopesEmitter.fire();
  }
  public async removeScope(scope: Scope): Promise<void> {
    const scopes = this.listScopes().filter(s => scopeId(s) !== scopeId(scope));
    await this.memento.update(scopesKey, scopes);
    this.scopesEmitter.fire();
  }

  // Regions (cached per profile)
  public async getRegions(profile: string): Promise<string[]> {
    const key = regionsKeyPrefix + profile;
    let regions = this.memento.get<string[]>(key, []);
    if (regions.length === 0) {
      regions = await new RegionService(this.getCredentialProvider(profile)).getRegions();
      await this.memento.update(key, regions);
    }
    return regions;
  }

  // Instance filter (global across scopes)
  private filterEmitter: vscode.EventEmitter<string> = new vscode.EventEmitter<string>();
  public readonly onInstanceFilterChanged: vscode.Event<string> = this.filterEmitter.event;

  public getCurrentInstanceFilter(): string | undefined {
    return this.memento.get<string>(currentInstanceFilterKey);
  }
  public async setCurrentInstanceFilter(filter: string | undefined): Promise<void> {
    await this.memento.update(currentInstanceFilterKey, filter);
    this.filterEmitter.fire('instance_filter_update');
  }
}
