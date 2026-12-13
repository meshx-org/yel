# yel2 for VS Code

- **Highlighting** by a TextMate grammar ([`syntaxes/yel.tmLanguage.json`](syntaxes/yel.tmLanguage.json)).
  VS Code doesn't use Tree-sitter, so this grammar follows the compiler (`compiler/lexer.yel`,
  `compiler/grammar.yel`) with regular expressions. It covers comments; strings, C templates and
  multiline strings with their `{expr}` interpolations; chars; regex literals (where the lexer
  starts one); numbers and tuple fields (`t.0.1`); and keywords, with a contextual keyword read as
  a name where it is one (`module: func`, `x.type`). It colours declarations' names, closures'
  parameters, and types where something declares one (parameters, fields, lets, results, casts,
  and the built-in generics' arguments: `<` after any other name is a comparison). Views are read
  as the compiler reads them: a view's or a widget's fields, then its element, whose items are
  attributes, text, elements, `if` and `for`.
- **The language server**, `yel-lsp` ([`tools/lsp`](../../tools/lsp)): diagnostics, formatting,
  definitions, references, highlights, hover, completion, the outline, signature help and rename
  (see [Zed's README](../zed/README.md) for what each does).
- Brackets, `//` comments (Ctrl+/), 4 spaces, and kebab-case names as one word.

## Install (from the repository)

```sh
tools/lsp/build.sh             # builds build/yel-lsp
cd editors/vscode
npm install
npx vsce package               # yel-0.1.0.vsix
code --install-extension yel-0.1.0.vsix
```

To work on it instead, open `editors/vscode` in VS Code and press F5: an Extension Development Host
starts with the extension loaded.

## The server

The extension starts `yel-lsp` from `yel.server.path`. If that is unset, it uses `yel-lsp` on the
`PATH`, else the workspace folder's `build/yel-lsp`. Its argument is `yel.server.arguments`. If
that is unset, the extension passes the workspace folder's `runtime/prelude.yel` where there is one
(the yel2 repository), else nothing, and `yel-lsp` finds its own prelude. Elsewhere, set both:

```json
{
  "yel.server.path": "/path/to/yel2/build/yel-lsp",
  "yel.server.arguments": ["/path/to/yel2/runtime/prelude.yel"]
}
```

**Yel: Restart Language Server** restarts it (after a rebuild, say). Changing a `yel.server.*`
setting restarts it too. `"yel.trace.server": "verbose"` logs the messages in the Yel output
channel.

## The grammar

`syntaxes/yel.tmLanguage.json` is generated: edit
[`syntaxes/yel.tmLanguage.mjs`](syntaxes/yel.tmLanguage.mjs), then

```sh
npm run grammar   # writes syntaxes/yel.tmLanguage.json
npm test          # every regex compiles; every .yel in the repository tokenizes with no rule left open
node test/grammar.mjs file.yel   # each token of a file and its scopes
```

The test fails when a string, a parameter list or a generic's `<…>` is still open at the end of a
file, which would colour the rest of that file wrong. It skips files meant to fail.
