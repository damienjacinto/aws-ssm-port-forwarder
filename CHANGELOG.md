# Change Log

All notable changes to the "aws-ssm-port-forwarder" extension are documented in
this file. See [Keep a Changelog](http://keepachangelog.com/).

## [Unreleased]

## [1.0.0]

### Added

- Instances view listing running EC2 instances and online SSM managed instances,
  with a text filter.
- Sessions view listing active Session Manager sessions, with terminate support
  and a one-minute auto-refresh while visible.
- **Connect to Port…** command (`AWS-StartPortForwardingSession`).
- **Connect to Remote Host…** command
  (`AWS-StartPortForwardingSessionToRemoteHost`).
- Profile and region pickers backed by the AWS shared config files.
- "AWS SSM Port Forwarder" output channel for plugin output and errors.
