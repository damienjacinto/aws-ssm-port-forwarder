
import { EC2Client, DescribeInstancesCommand } from '@aws-sdk/client-ec2';
import { EC2Instance } from "./types/ec2Instance";
import { TreeItemCollapsibleState } from "vscode";
import { sort } from './utils';
import { CredentialProvider } from './AppStorage';
import { Scope } from './types/scope';
import { reportError } from './log';

export class EC2Service {
  private client: EC2Client;
  constructor(credentialProvider: CredentialProvider, private readonly scope: Scope) {
    this.client = new EC2Client({
      credentials: credentialProvider,
      region: scope.region
    });
  }

  async listEC2Instances(): Promise<EC2Instance[]> {
    try {
      const command = new DescribeInstancesCommand({
        Filters: [
          { Name: 'instance-state-name', Values: ['running'] }
        ]
      });
      const response = await this.client.send(command);
      // Process the response to obtain the EC2 instances
      const instances = response.Reservations?.flatMap(
        (reservation) => reservation.Instances ?? []
      ) ?? [];
      const instanceItems = instances.map(instance => {
        const nameTag = instance.Tags?.find(tag => tag.Key === 'Name');
        return new EC2Instance(
          nameTag?.Value || instance.InstanceId || '',
          instance.State?.Name || '',
          instance.InstanceId || '',
          instance.Platform || instance.PlatformDetails || '',
          instance.PrivateIpAddress || '',
          instance.PublicIpAddress || '',
          this.scope,
          TreeItemCollapsibleState.None
        );
      });
      const getLabel = (i: EC2Instance): string => i.label;
      return sort(instanceItems, getLabel);
    } catch (error) {
      reportError(`Failed to list EC2 instances (${this.scope.profile} · ${this.scope.region})`, error);
      return [];
    }
  }
}
