import * as assert from 'assert';
import * as vscode from 'vscode';

const EXTENSION_ID = 'damienjacinto.aws-ssm-port-forwarder';

const EXPECTED_COMMANDS = [
  'aspf.addScope',
  'aspf.removeScope',
  'aspf.ec2-instances.refresh',
  'aspf.session-list.refresh',
  'aspf.session-list.terminateAll',
  'aspf.connectPortForward',
  'aspf.connectRemotePortForward',
  'aspf.connectRds',
  'aspf.connectEks',
  'aspf.terminateSession',
  'aspf.instance.filter',
  'aspf.instance.filter-filled',
];

suite('AWS SSM Port Forwarder', () => {
  test('activates without throwing', async () => {
    const ext = vscode.extensions.getExtension(EXTENSION_ID);
    assert.ok(ext, `extension ${EXTENSION_ID} should be installed`);
    await ext!.activate();
    assert.strictEqual(ext!.isActive, true);
  });

  test('registers every contributed command', async () => {
    const ext = vscode.extensions.getExtension(EXTENSION_ID);
    await ext!.activate();
    const commands = await vscode.commands.getCommands(true);
    for (const id of EXPECTED_COMMANDS) {
      assert.ok(commands.includes(id), `command ${id} should be registered`);
    }
  });
});
