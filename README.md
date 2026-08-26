# AWS SSM Port Forwarder

A VS Code extension that manages [AWS Systems Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html)
port-forwarding sessions from the editor. Browse your EC2 and SSM managed
instances, start local or remote port-forwarding tunnels, and terminate sessions
without leaving VS Code.

## Features

- **Multiple profiles/regions at once** – add any number of
  profile + region pairs; the Instances and Sessions views group everything
  by profile, and tunnels can run against several AWS accounts simultaneously.
- **Instances view** – lists running EC2 instances and online SSM managed
  instances per added profile/region, with a text filter.
- **Sessions view** – lists your active Session Manager sessions per profile and
  lets you terminate one or all of them. Auto-refreshes once a minute while
  visible.
- **Connect to Port…** – `AWS-StartPortForwardingSession`: forward a local port
  to a port on the instance itself.
- **Connect to Remote Host…** – `AWS-StartPortForwardingSessionToRemoteHost`:
  forward a local port to an arbitrary `host:port` reachable from the instance.
- **Connect to RDS Database…** – pick an existing RDS instance or Aurora
  cluster endpoint and jump to it through the selected instance; the endpoint
  and port are discovered automatically.
- **Connect to EKS Cluster…** – pick an EKS cluster and jump to its Kubernetes
  API server through the selected instance; the endpoint is discovered
  automatically and the local port defaults to 443.

## Requirements

- AWS credentials configured in `~/.aws/config` / `~/.aws/credentials`
  (named profiles, SSO, etc.).
- The [`session-manager-plugin`](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html)
  binary installed and available on your `PATH`.
- For the RDS or EKS jump, an SSM-managed instance ("jump host") with network
  access to the database or cluster endpoint.
- IAM permissions for `ec2:DescribeInstances`, `ec2:DescribeRegions`,
  `ssm:DescribeInstanceInformation`, `ssm:DescribeSessions`,
  `ssm:StartSession`, `ssm:TerminateSession`, `sts:GetCallerIdentity`; for the
  RDS jump `rds:DescribeDBInstances` and `rds:DescribeDBClusters`; and for the
  EKS jump `eks:ListClusters` and `eks:DescribeCluster`.

## Usage

1. Open the **AWS Session Manager** view container in the activity bar.
2. Click **Add Profile / Region** (`+` in the Instances view title bar) and pick
   a profile then one or more regions. Repeat to add more. Remove one via the
   right-click menu on a profile row.
3. Right-click an instance and choose **Connect to Port…**,
   **Connect to Remote Host…**, **Connect to RDS Database…**, or
   **Connect to EKS Cluster…**, then enter the local port (for RDS/EKS, pick
   the target first and confirm the port).
4. Manage running tunnels from the **Sessions** view; **Terminate Session**
   from the context menu, or **Terminate All Sessions** from the view's `…` menu.

Plugin output and errors are written to the **AWS SSM Port Forwarder** output
channel.

## Extension settings

| Setting | Default | Description |
| --- | --- | --- |
| `aspf.rdp.enabled` | `true` | Enable Microsoft Remote Desktop usage (Windows/macOS). *Not implemented yet.* |
| `aspf.rdp.portRange.startNumber` | `20000` | Start of the local port range used for RDP forwarding. |
| `aspf.rdp.portRange.endNumber` | `29999` | End of the local port range used for RDP forwarding. |
| `aspf.rds.localPort` | `9001` | Localhost port pre-filled when starting an RDS tunnel (still editable per run). |
| `aspf.eks.localPort` | `9444` | Localhost port pre-filled when starting an EKS tunnel (still editable per run). Match it to your kubeconfig `server:` URL. |

## Development

```sh
npm install
npm run compile      # type-check, lint, bundle
npm run watch        # incremental build
npm test             # integration tests via @vscode/test-cli
```

Press <kbd>F5</kbd> to launch an Extension Development Host.

## License

[MIT](LICENSE)
