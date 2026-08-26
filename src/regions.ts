
import { EC2Client, DescribeRegionsCommand } from '@aws-sdk/client-ec2';
import { sort } from './utils';
import { CredentialProvider } from './AppStorage';

// DescribeRegions still needs a region to sign/route the request even though the
// result is global. This is only used to bootstrap the region picker before the
// user has chosen one.
const BOOTSTRAP_REGION = 'us-east-1';

export class RegionService {
  private client: EC2Client;
  constructor(credentialProvider: CredentialProvider) {
    this.client = new EC2Client({
      credentials: credentialProvider,
      region: BOOTSTRAP_REGION
    });
  }

  async getRegions(): Promise<string[]> {
    const command = new DescribeRegionsCommand({});
    const response = await this.client.send(command);
    const regions = (response.Regions?.map((region) => region.RegionName).filter((r): r is string => typeof r === 'string')) || [];
    const getSortField = (r: string): string => r;
    return sort(regions, getSortField);
  }
}
