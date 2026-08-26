import {
  RDSClient,
  DescribeDBInstancesCommand,
  DescribeDBClustersCommand
} from "@aws-sdk/client-rds";
import { CredentialProvider } from "./AppStorage";
import { sort } from "./utils";
import { logError } from "./log";

export interface DatabaseEndpoint {
  /** Human-readable identifier shown in the picker. */
  readonly identifier: string;
  /** DNS endpoint reachable from the jump host. */
  readonly endpoint: string;
  readonly port: number;
  readonly engine: string;
  readonly kind: "instance" | "cluster";
}

export class RDSService {
  private client: RDSClient;
  constructor(credentialProvider: CredentialProvider, region: string) {
    this.client = new RDSClient({ region, credentials: credentialProvider });
  }

  /** Lists reachable RDS/Aurora endpoints in the region (clusters first, then instances). */
  async listDatabases(): Promise<DatabaseEndpoint[]> {
    const [clusters, instances] = await Promise.all([
      this.listClusters(),
      this.listInstances()
    ]);
    return sort([...clusters, ...instances], (d) => d.identifier);
  }

  private async listInstances(): Promise<DatabaseEndpoint[]> {
    try {
      const results: DatabaseEndpoint[] = [];
      let marker: string | undefined;
      do {
        const response = await this.client.send(new DescribeDBInstancesCommand({ Marker: marker }));
        for (const db of response.DBInstances ?? []) {
          const address = db.Endpoint?.Address;
          const port = db.Endpoint?.Port;
          if (address && port) {
            results.push({
              identifier: db.DBInstanceIdentifier ?? address,
              endpoint: address,
              port,
              engine: db.Engine ?? "",
              kind: "instance"
            });
          }
        }
        marker = response.Marker;
      } while (marker);
      return results;
    } catch (err) {
      logError("Failed to list RDS instances", err);
      return [];
    }
  }

  private async listClusters(): Promise<DatabaseEndpoint[]> {
    try {
      const results: DatabaseEndpoint[] = [];
      let marker: string | undefined;
      do {
        const response = await this.client.send(new DescribeDBClustersCommand({ Marker: marker }));
        for (const cluster of response.DBClusters ?? []) {
          const id = cluster.DBClusterIdentifier;
          const port = cluster.Port;
          if (cluster.Endpoint && port) {
            results.push({
              identifier: id ? `${id} (writer)` : cluster.Endpoint,
              endpoint: cluster.Endpoint,
              port,
              engine: cluster.Engine ?? "",
              kind: "cluster"
            });
          }
          if (cluster.ReaderEndpoint && port && cluster.ReaderEndpoint !== cluster.Endpoint) {
            results.push({
              identifier: id ? `${id} (reader)` : cluster.ReaderEndpoint,
              endpoint: cluster.ReaderEndpoint,
              port,
              engine: cluster.Engine ?? "",
              kind: "cluster"
            });
          }
        }
        marker = response.Marker;
      } while (marker);
      return results;
    } catch (err) {
      logError("Failed to list RDS clusters", err);
      return [];
    }
  }
}
