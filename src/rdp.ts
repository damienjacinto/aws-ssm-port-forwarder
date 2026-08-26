import * as vscode from "vscode";

/**
 * RDP support boilerplate.
 *
 * The `aspf.rdp.*` settings are contributed in package.json but the launch flow
 * is not implemented yet. This module centralises config access and the platform
 * launch stub so the rest of the extension has a stable surface to call into.
 *
 * TODO: implement free-port selection within the configured range and the
 * platform RDP client launch (Windows: `mstsc`, macOS: Microsoft Remote Desktop).
 */

export interface RdpConfig {
  readonly enabled: boolean;
  readonly portRangeStart: number;
  readonly portRangeEnd: number;
}

export function getRdpConfig(): RdpConfig {
  const config = vscode.workspace.getConfiguration("aspf");
  return {
    enabled: config.get<boolean>("rdp.enabled", true),
    portRangeStart: config.get<number>("rdp.portRange.startNumber", 20000),
    portRangeEnd: config.get<number>("rdp.portRange.endNumber", 29999),
  };
}

export function isRdpSupportedPlatform(): boolean {
  return process.platform === "win32" || process.platform === "darwin";
}

/**
 * Picks a local port to use for an RDP port-forwarding session.
 * TODO: probe the configured range for a free port instead of returning the start.
 */
export function pickRdpLocalPort(config: RdpConfig = getRdpConfig()): number {
  return config.portRangeStart;
}

/**
 * Launches the platform RDP client against an already-forwarded local port.
 * TODO: implement.
 */
export async function launchRdpClient(_localPort: number): Promise<void> {
  throw new Error("RDP launch is not implemented yet.");
}
