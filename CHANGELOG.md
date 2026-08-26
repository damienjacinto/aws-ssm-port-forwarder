# Change Log

All notable changes to the "aws-ssm-port-forwarder" extension are documented in
this file. See [Keep a Changelog](http://keepachangelog.com/).

## [Unreleased]

### Added

- **Connect to RDS Database…** command: pick an existing RDS instance or Aurora
  cluster endpoint and port-forward to it through an SSM-managed jump host. The
  local port is editable per run and defaults to the `aspf.rds.localPort`
  setting (9001).
- **Connect to EKS Cluster…** command: pick an EKS cluster and port-forward to
  its Kubernetes API server through an SSM-managed jump host. The local port is
  editable per run and defaults to the `aspf.eks.localPort` setting (9444).

- **Terminate All Sessions** action in the Sessions view `…` menu: closes every
  active Session Manager session after a confirmation prompt.

- **Multiple profiles / regions** at once: **Add Profile / Region** replaces the
  single-selection *Configure Profile* / *Configure Region* commands. The
  Instances and Sessions views now group content by profile, tunnels can run
  against several accounts simultaneously, and **Terminate All Sessions** spans
  every added profile. A previously configured single profile/region is migrated
  automatically.

### Changed

- Sessions view rows now show a type badge (RDS / EKS / Host / Port) and a
  distinct icon per connection type, and are grouped by type.

### Fixed

- Starting a tunnel on a local port that is already in use now fails fast with a
  clear "port … is already in use" message instead of a generic plugin error,
  and no orphaned SSM session is left behind.

## [1.1.0] - 2026-08-26

### Added

- Instances view listing running EC2 instances and online SSM managed instances,
  with a text filter.
- Sessions view listing active Session Manager sessions, with terminate support
  and a one-minute auto-refresh while the view is visible.
- **Connect to Port…** command (`AWS-StartPortForwardingSession`).
- **Connect to Remote Host…** command
  (`AWS-StartPortForwardingSessionToRemoteHost`).
- Profile and region pickers backed by the AWS shared config files.
- "AWS SSM Port Forwarder" output channel for plugin output and errors.

### Fixed

- `Connect to Port…` is now registered and functional (it was contributed and
  shown in the context menu but never wired up).
- `session-manager-plugin` failures no longer hang the session start; child
  processes are terminated on extension shutdown.
- Command errors are logged and surfaced instead of being swallowed.
- Instance listing no longer fails silently when one AWS call errors.
- Port inputs are validated as integers in the 1–65535 range.

### Security

- Instance and session tooltips are no longer trusted Markdown, so
  AWS-provided strings (tags, names, reasons) cannot render command links.
