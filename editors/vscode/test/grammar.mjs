// The TextMate grammar checked against the repository's yel: each of its regular expressions
// compiles (Oniguruma's, as VS Code's), and each .yel file is tokenized to its end with no rule left
// open there (a string, a declaration's parameters, a generic's arguments that never closed: what
// would colour the rest of a file wrong); but a file meant to fail, in an errors/ directory or one
// that "does not compile" (a string never ended is one's).
//
//   node editors/vscode/test/grammar.mjs [file.yel ...]    (npm test)
//
// With files: their tokens, a line each, their scopes (to look at what the grammar makes of them).

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import textmate from "vscode-textmate";
import oniguruma from "vscode-oniguruma";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const grammarPath = path.join(here, "../syntaxes/yel.tmLanguage.json");

await oniguruma.loadWASM(readFileSync(require.resolve("vscode-oniguruma/release/onig.wasm")).buffer);
const onigLib = {
	createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
	createOnigString: (text) => new oniguruma.OnigString(text),
};

// every regular expression, compiled on its own (a bad one is named, not just a failed load)
const raw = JSON.parse(readFileSync(grammarPath, "utf8"));
let bad = 0;
(function walk(node, where) {
	if (Array.isArray(node)) return node.forEach((item, i) => walk(item, `${where}[${i}]`));
	if (!node || typeof node !== "object") return;
	for (const key of ["match", "begin", "end"]) {
		if (typeof node[key] !== "string") continue;
		try {
			new oniguruma.OnigScanner([node[key]]).dispose();
		} catch (error) {
			bad++;
			console.log(`${where}.${key}: ${error.message}\n  ${node[key]}`);
		}
	}
	for (const [key, value] of Object.entries(node)) walk(value, `${where}.${key}`);
})(raw, "grammar");
if (bad) process.exit(1);

const registry = new textmate.Registry({
	onigLib: Promise.resolve(onigLib),
	loadGrammar: async (scope) =>
		scope === "source.yel" ? textmate.parseRawGrammar(readFileSync(grammarPath, "utf8"), grammarPath) : null,
});
const grammar = await registry.loadGrammar("source.yel");

/** a file's lines tokenized: each line's tokens, and the rule stack at its end */
function tokenize(text) {
	let stack = textmate.INITIAL;
	const lines = [];
	for (const line of text.split("\n")) {
		const result = grammar.tokenizeLine(line, stack);
		lines.push({ line, tokens: result.tokens });
		stack = result.ruleStack;
	}
	return { lines, stack };
}

const given = process.argv.slice(2);
if (given.length) {
	for (const file of given) {
		const { lines } = tokenize(readFileSync(file, "utf8"));
		lines.forEach(({ line, tokens }, n) => {
			for (const token of tokens) {
				const text = line.slice(token.startIndex, token.endIndex);
				if (!text.trim()) continue;
				console.log(`${n + 1}:${token.startIndex + 1}\t${JSON.stringify(text)}\t${token.scopes.slice(1).join(" ")}`);
			}
		});
	}
	process.exit(0);
}

const files = execFileSync("git", ["ls-files", "*.yel"], { cwd: root, encoding: "utf8" })
	.split("\n")
	.filter((file) => file && !file.startsWith("tests/errors/") && !file.includes("/errors/"));
let open = 0;
for (const file of files) {
	const text = readFileSync(path.join(root, file), "utf8");
	const { lines, stack } = tokenize(text);
	if (stack.depth > 1 && !text.includes("does not compile")) {
		open++;
		// where the rule left open began: the last line that ends with more rules open than it started with
		let opened = 0;
		let s = textmate.INITIAL;
		lines.forEach(({ line }, n) => {
			const before = s.depth;
			s = grammar.tokenizeLine(line, s).ruleStack;
			if (s.depth > before) opened = n;
		});
		console.log(`${file}:${opened + 1}: a rule still open at the end (depth ${stack.depth}): ${lines[opened].line.trim().slice(0, 100)}`);
	}
}
console.log(`${files.length} files, ${open} with a rule left open`);
process.exit(open ? 1 : 0);
