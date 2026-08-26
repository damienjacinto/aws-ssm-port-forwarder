import {
  EKSClient,
  ListClustersCommand,
  DescribeClusterCommand
} from "@aws-sdk/client-eks";
import { CredentialProvider } from "./AppStorage";
import { sort } from "./utils";
import { logError } from "./log";

export interface ClusterEndpoint {
  /** Cluster name, shown in the picker. */
  readonly name: string;
  /** Kubernetes API server host reachable from the jump host (no scheme). */
  readonly endpoint: string;
  readonly port: number;
  readonly version: string;
  readonly status: string;
}

export class EKSService {
  private client: EKSClient;
  constructor(credentialProvider: CredentialProvider, region: string) {
    this.client = new EKSClient({ region, credentials: credentialProvider });
  }

  /** Lists EKS clusters in the region with their API server endpoints. */
  async listClusters(): Promise<ClusterEndpoint[]> {
    try {
      const names: string[] = [];
      let nextToken: string | undefined;
      do {
        const response = await this.client.send(new ListClustersCommand({ nextToken }));
        names.push(...(response.clusters ?? []));
        nextToken = response.nextToken;
      } while (nextToken);

      const clusters = await Promise.all(names.map((name) => this.describeCluster(name)));
      return sort(
        clusters.filter((c): c is ClusterEndpoint => c !== undefined),
        (c) => c.name
      );
    } catch (err) {
      logError("Failed to list EKS clusters", err);
      return [];
    }
  }

  private async describeCluster(name: string): Promise<ClusterEndpoint | undefined> {
    try {
      const response = await this.client.send(new DescribeClusterCommand({ name }));
      const endpoint = response.cluster?.endpoint;
      if (!endpoint) {
        return undefined;
      }
      const url = new URL(endpoint);
      return {
        name,
        endpoint: url.hostname,
        port: url.port ? Number(url.port) : 443,
        version: response.cluster?.version ?? "",
        status: response.cluster?.status ?? ""
      };
    } catch (err) {
      logError(`Failed to describe EKS cluster ${name}`, err);
      return undefined;
    }
  }
}
