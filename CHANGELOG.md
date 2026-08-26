# Change Log

All notable changes to the "aws-ssm-port-forwarder" extension are documented in
this file. See [Keep a Changelog](http://keepachangelog.com/).

## [Unreleased]

### Added

- **Connect to RDS Database…** command: pick an existing RDS instance or Aurora
  cluster endpoint and port-forward to it through an SSM-managed jump host.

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
