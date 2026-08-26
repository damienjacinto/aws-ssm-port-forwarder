
import {
  SSMClient,
  DescribeSessionsCommand,
  TerminateSessionCommand,
  StartSessionCommand,
  DescribeInstanceInformationCommand,
  InstanceInformation
} from '@aws-sdk/client-ssm';
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { TreeItemCollapsibleState } from "vscode";
import { Session } from "./types/session";
import { sort } from './utils';
import { ManagedInstance } from "./types/managedInstance";
import { InstanceBase } from "./types/instanceBase";
import { CredentialProvider } from "./AppStorage";
import { StartSsmPlugin } from "./SSMPluginProvider";
import { logError } from "./log";

export class SSMService {
  private client: SSMClient;
  private stsClient: STSClient;
  constructor(credentialProvider: CredentialProvider, private region: string) {
    this.client = new SSMClient({
      region: region,
      credentials: credentialProvider
    });
    this.stsClient = new STSClient({
      region: region,
      credentials: credentialProvider
    });
  }

  async listConnectedSessions(): Promise<Session[]> {
    try {
      const stsResponse = await this.stsClient.send(new GetCallerIdentityCommand());
      // DescribeSessions' Owner filter matches the caller ARN. For assumed roles
      // that is the `.../assumed-role/Role/session` form, which is exactly what
      // GetCallerIdentity returns, so the filter lines up in practice.
      const command = new DescribeSessionsCommand({
        State: 'Active',
        Filters: stsResponse.Arn
          ? [{ key: 'Owner', value: stsResponse.Arn }]
          : undefined
      });
      const response = await this.client.send(command);
      const sessions = response.Sessions ?? [];
      const sessionViewItems = sessions.map(session => new Session(
        session.Reason || session.SessionId || '',
        session.SessionId || '',
        session.Status || '',
        session.Target || '',
        session.StartDate || new Date(),
        session.DocumentName || '',
        session.Reason || '',
        '', // profile not tracked here
        this.region,
        TreeItemCollapsibleState.None
      ));
      const getLabel = (session: Session): string => session.label;
      return sort(sessionViewItems, getLabel);
    } catch (error) {
      logError('Failed to list SSM sessions', error);
      return [];
    }
  }

  async listManagedInstances(): Promise<ManagedInstance[]> {
    try {
      let nextToken: string | undefined;
      let allInstances: InstanceInformation[] = [];

      do {
        const command = new DescribeInstanceInformationCommand({
          Filters: [
            { Key: "ResourceType", Values: ["ManagedInstance"] },
            { Key: "PingStatus", Values: ["Online"] }
          ],
          NextToken: nextToken
        });

        const response = await this.client.send(command);
        allInstances = allInstances.concat(response.InstanceInformationList ?? []);
        nextToken = response.NextToken;
      } while (nextToken);

      const instanceItems = allInstances.map(instance => new ManagedInstance(
        instance.Name || instance.InstanceId || '',
        instance.PingStatus || '',
        instance.InstanceId || '',
        instance.PlatformType || '',
        instance.IPAddress || '',
        TreeItemCollapsibleState.None
      ));
      const getLabel = (i: ManagedInstance): string => i.label;
      return sort(instanceItems, getLabel);
    } catch (error) {
      logError('Failed to list managed instances', error);
      return [];
    }
  }

  async terminateSession(sessionId: string): Promise<void> {
    await this.client.send(new TerminateSessionCommand({ SessionId: sessionId }));
  }

  async startPortForwardingSession(
    target: InstanceBase,
    localPort: string,
    remotePort: string,
    profile: string,
    startSSMPlugin: StartSsmPlugin
  ): Promise<void> {
    const command = new StartSessionCommand({
      DocumentName: 'AWS-StartPortForwardingSession',
      Target: target.instanceId,
      Reason: `${localPort} -> ${target.instanceId}:${remotePort}`,
      Parameters: {
        "portNumber": [remotePort],
        "localPortNumber": [localPort],
      }
    });
    const response = await this.client.send(command);
    await startSSMPlugin(response, profile, this.region, command, this.client);
  }

  async startRemotePortForwardingSession(
    target: InstanceBase,
    localPort: string,
    remotePort: string,
    remoteHost: string,
    profile: string,
    startSSMPlugin: StartSsmPlugin
  ): Promise<void> {
    const command = new StartSessionCommand({
      DocumentName: 'AWS-StartPortForwardingSessionToRemoteHost',
      Target: target.instanceId,
      Reason: `${localPort} -> ${remoteHost}:${remotePort}`,
      Parameters: {
        "host": [remoteHost],
        "portNumber": [remotePort],
        "localPortNumber": [localPort],
      }
    });
    const response = await this.client.send(command);
    await startSSMPlugin(response, profile, this.region, command, this.client);
  }
}
