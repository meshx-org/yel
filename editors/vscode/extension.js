// yel2 in VS Code: starts yel-lsp (tools/lsp), the compiler's errors as diagnostics, formatting as
// yelc --fmt does, definitions, references, hover, completion, the outline and rename. The
// highlighting is the TextMate grammar's (syntaxes/yel.tmLanguage.json).

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");
const { LanguageClient } = require("vscode-languageclient/node");

/** @type {LanguageClient | undefined} */
let client;

/**
 * An executable's path on the PATH, or undefined.
 * @param {string} name
 */
function which(name) {
	const extensions = process.platform === "win32" ? (process.env.PATHEXT || ".EXE").split(";") : [""];
	for (const dir of (process.env.PATH || "").split(path.delimiter)) {
		if (!dir) continue;
		for (const extension of extensions) {
			const candidate = path.join(dir, name + extension);
			try {
				fs.accessSync(candidate, fs.constants.X_OK);
				if (fs.statSync(candidate).isFile()) return candidate;
			} catch {
				// not here
			}
		}
	}
	return undefined;
}

/**
 * yel-lsp's command, as Zed's extension finds it: the binary the settings name (yel.server.path),
 * else yel-lsp on the PATH, else a workspace folder's build/yel-lsp; its argument the runtime's
 * prelude, the settings' (yel.server.arguments), else a workspace folder's runtime/prelude.yel
 * where it has one (the yel2 repository), else none (yel-lsp's default).
 */
function serverCommand() {
	const settings = vscode.workspace.getConfiguration("yel.server");
	const folders = (vscode.workspace.workspaceFolders || []).filter((folder) => folder.uri.scheme === "file");
	const inFolder = (/** @type {string} */ relative) =>
		folders.map((folder) => path.join(folder.uri.fsPath, relative)).find((candidate) => fs.existsSync(candidate));

	let command = settings.get("path") || which("yel-lsp") || inFolder(path.join("build", "yel-lsp"));
	if (!command) return undefined;
	if (command.startsWith("~/")) command = path.join(require("node:os").homedir(), command.slice(2));

	/** @type {string[] | null | undefined} */
	let args = settings.get("arguments");
	if (!Array.isArray(args)) {
		const prelude = inFolder(path.join("runtime", "prelude.yel"));
		args = prelude ? [prelude] : [];
	}
	return { command, args };
}

async function start() {
	const server = serverCommand();
	if (!server) {
		const choice = await vscode.window.showWarningMessage(
			"yel-lsp not found: set yel.server.path, put yel-lsp on the PATH, or build it (tools/lsp/build.sh builds build/yel-lsp).",
			"Open Settings",
		);
		if (choice === "Open Settings") vscode.commands.executeCommand("workbench.action.openSettings", "yel.server");
		return;
	}
	const cwd = vscode.workspace.workspaceFolders?.find((folder) => folder.uri.scheme === "file")?.uri.fsPath;
	client = new LanguageClient(
		"yel",
		"Yel",
		{ command: server.command, args: server.args, options: { cwd } },
		{
			// (files on disk: yel-lsp reads a document's package from its path)
			documentSelector: [{ scheme: "file", language: "yel" }],
			outputChannelName: "Yel",
		},
	);
	await client.start();
}

async function stop() {
	if (!client) return;
	const stopping = client;
	client = undefined;
	await stopping.stop();
}

/** @param {vscode.ExtensionContext} context */
async function activate(context) {
	context.subscriptions.push(
		vscode.commands.registerCommand("yel.restartServer", async () => {
			await stop();
			await start();
		}),
		vscode.workspace.onDidChangeConfiguration(async (event) => {
			if (event.affectsConfiguration("yel.server")) {
				await stop();
				await start();
			}
		}),
	);
	await start();
}

function deactivate() {
	return stop();
}

module.exports = { activate, deactivate };
