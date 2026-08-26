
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
import { Session, SessionKind } from "./types/session";
import { sort } from './utils';
import { ManagedInstance } from "./types/managedInstance";
import { InstanceBase } from "./types/instanceBase";
import { CredentialProvider } from "./AppStorage";
import { Scope } from "./types/scope";
import { StartSsmPlugin } from "./SSMPluginProvider";
import { logError } from "./log";

/** Derive the session kind from the tag we write into Reason, falling back to host/document heuristics. */
function resolveSessionKind(reason: string, documentName: string): SessionKind {
  const tagged = /^\[(rds|eks|host|port)\]/i.exec(reason);
  if (tagged) {
    return tagged[1].toLowerCase() as SessionKind;
  }
  const host = /->\s*([^\s:]+)/.exec(reason)?.[1] ?? '';
  if (/\.rds\./i.test(host)) {
    return 'rds';
  }
  if (/\.eks\./i.test(host)) {
    return 'eks';
  }
  return documentName === 'AWS-StartPortForwardingSessionToRemoteHost' ? 'host' : 'port';
}

export class SSMService {
  private client: SSMClient;
  private stsClient: STSClient;
  constructor(credentialProvider: CredentialProvider, private readonly scope: Scope) {
    this.client = new SSMClient({
      region: scope.region,
      credentials: credentialProvider
    });
    this.stsClient = new STSClient({
      region: scope.region,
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
        this.scope.profile,
        this.scope.region,
        resolveSessionKind(session.Reason || '', session.DocumentName || ''),
        TreeItemCollapsibleState.None
      ));
      const getLabel = (session: Session): string => session.label;
      return sort(sessionViewItems, getLabel);
    } catch (error) {
      logError(`Failed to list SSM sessions (${this.scope.profile} · ${this.scope.region})`, error);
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
        this.scope,
        TreeItemCollapsibleState.None
      ));
      const getLabel = (i: ManagedInstance): string => i.label;
      return sort(instanceItems, getLabel);
    } catch (error) {
      logError(`Failed to list managed instances (${this.scope.profile} · ${this.scope.region})`, error);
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
    startSSMPlugin: StartSsmPlugin
  ): Promise<void> {
    const command = new StartSessionCommand({
      DocumentName: 'AWS-StartPortForwardingSession',
      Target: target.instanceId,
      Reason: `[port] ${localPort} -> ${target.instanceId}:${remotePort}`,
      Parameters: {
        "portNumber": [remotePort],
        "localPortNumber": [localPort],
      }
    });
    const response = await this.client.send(command);
    await startSSMPlugin(response, this.scope.profile, this.scope.region, command, this.client);
  }

  async startRemotePortForwardingSession(
    target: InstanceBase,
    localPort: string,
    remotePort: string,
    remoteHost: string,
    startSSMPlugin: StartSsmPlugin,
    kind: SessionKind = 'host'
  ): Promise<void> {
    const command = new StartSessionCommand({
      DocumentName: 'AWS-StartPortForwardingSessionToRemoteHost',
      Target: target.instanceId,
      Reason: `[${kind}] ${localPort} -> ${remoteHost}:${remotePort}`,
      Parameters: {
        "host": [remoteHost],
        "portNumber": [remotePort],
        "localPortNumber": [localPort],
      }
    });
    const response = await this.client.send(command);
    await startSSMPlugin(response, this.scope.profile, this.scope.region, command, this.client);
  }
}
