import * as vscode from 'vscode';
import { AppStorage } from './AppStorage';
import { RefreshManager } from './RefreshManager';
import { SessionTreeProvider } from './SessionTreeProvider';
import { ProfileCommandProvider } from './ProfileCommandProvider';
import { ProfileTreeProvider } from './ProfileTreeProvider';
import { InstanceCommandProvider } from './InstanceCommandProvider';
import { Session } from './types/session';
import { InstanceBase } from './types/instanceBase';
import { ScopeTreeItem } from './types/scope';
import { initLog } from './log';
import { disposeAllPlugins } from './SSMPluginProvider';

export function activate(context: vscode.ExtensionContext) {
	initLog(context);

	const appStorage = new AppStorage(context.globalState);

	vscode.commands.executeCommand(
		'setContext',
		'aspf.instance.filter-filled',
		(appStorage.getCurrentInstanceFilter() || '').length > 0
	);

	const instanceCommandProvider = new InstanceCommandProvider(appStorage);
	const profileCommandProvider = new ProfileCommandProvider(appStorage);

	const profileListViewProvider = new ProfileTreeProvider(appStorage);
	const refreshManager = new RefreshManager();
	const sessionListViewProvider = new SessionTreeProvider(appStorage, refreshManager);

	context.subscriptions.push(
		refreshManager,
		profileListViewProvider,
		sessionListViewProvider,
		vscode.window.registerTreeDataProvider('aspf.instance-list', profileListViewProvider),
		vscode.commands.registerCommand('aspf.instance.filter', () => instanceCommandProvider.configureFilter()),
		vscode.commands.registerCommand('aspf.instance.filter-filled', () => instanceCommandProvider.configureFilter()),
		vscode.commands.registerCommand('aspf.addScope', () => profileCommandProvider.addScope()),
		vscode.commands.registerCommand('aspf.removeScope', (node?: ScopeTreeItem) => profileCommandProvider.removeScope(node)),
		vscode.commands.registerCommand('aspf.ec2-instances.refresh', () => profileListViewProvider.refresh()),
		vscode.commands.registerCommand('aspf.session-list.refresh', (eventName?: string) => sessionListViewProvider.refresh(eventName)),
		vscode.commands.registerCommand('aspf.connectPortForward', (node: InstanceBase) => sessionListViewProvider.startPortForwardingSession(node)),
		vscode.commands.registerCommand('aspf.connectRemotePortForward', (node: InstanceBase) => sessionListViewProvider.startRemotePortForwardingSession(node)),
		vscode.commands.registerCommand('aspf.connectRds', (node: InstanceBase) => sessionListViewProvider.connectToRds(node)),
		vscode.commands.registerCommand('aspf.connectEks', (node: InstanceBase) => sessionListViewProvider.connectToEks(node)),
		vscode.commands.registerCommand('aspf.terminateSession', (node: Session) => sessionListViewProvider.terminateSession(node)),
		vscode.commands.registerCommand('aspf.session-list.terminateAll', () => sessionListViewProvider.terminateAllSessions()),
	);
}

// This method is called when your extension is deactivated
export function deactivate() {
	disposeAllPlugins();
}
