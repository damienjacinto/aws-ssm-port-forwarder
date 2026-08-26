import { loadSharedConfigFiles } from "@aws-sdk/shared-ini-file-loader";
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { logError } from "./log";

// GetCallerIdentity is a global operation; any region works. This keeps profile
// validation independent of whether the profile itself declares a region.
const VALIDATION_REGION = 'us-east-1';

export async function listProfiles(): Promise<string[]> {
  const configs = await loadSharedConfigFiles({ ignoreCache: true });
  return Object.keys({
    ...configs.configFile,
    ...configs.credentialsFile,
  });
}

export async function isValidProfile(profile: string): Promise<boolean> {
  try {
    const credentialProvider = fromNodeProviderChain({ profile, ignoreCache: true });
    const stsClient = new STSClient({ credentials: credentialProvider, region: VALIDATION_REGION });
    const response = await stsClient.send(new GetCallerIdentityCommand({}));
    return response.Account !== undefined;
  } catch (err) {
    logError(`Profile "${profile}" failed validation`, err);
    return false;
  }
}
