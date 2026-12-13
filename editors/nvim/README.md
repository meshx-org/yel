# yel2 for Neovim

A plugin directory for Neovim 0.10+ (0.11+ for the language server's `vim.lsp.config`):

- **Highlighting** by the Tree-sitter grammar ([`../tree-sitter-yel`](../tree-sitter-yel)):
  [`queries/yel/highlights.scm`](queries/yel/highlights.scm) is Zed's, in Neovim's capture names.
  Folds ([`folds.scm`](queries/yel/folds.scm)) and, with nvim-treesitter installed, indentation
  ([`indents.scm`](queries/yel/indents.scm)).
- **The language server**, `yel-lsp` ([`tools/lsp`](../../tools/lsp)): diagnostics, formatting,
  definitions, references, highlights, hover, completion, the outline, signature help and rename
  (see [Zed's README](../zed/README.md) for what each does).
- The filetype (`*.yel`), 4 spaces, `// %s` comments (`gc`), and kebab-case names as one word
  (`*`, `w`).

## Install

```sh
editors/nvim/build.sh
```

It compiles the grammar's parser to `editors/nvim/parser/yel.so` (the generated `parser.c` is
committed: a C compiler is all it needs) and builds `build/yel-lsp` ([`tools/lsp/build.sh`](../../tools/lsp/build.sh); `YELC`, default
`build/yelc2`). `editors/nvim/build.sh grammar` builds the
parser alone.

Then put the directory on the runtimepath. With lazy.nvim:

```lua
{ dir = "~/path/to/yel2/editors/nvim", build = "./build.sh grammar", lazy = false }
```

or with no plugin manager, in `init.lua`:

```lua
vim.opt.runtimepath:prepend("~/path/to/yel2/editors/nvim")
```

The plugin turns on Tree-sitter highlighting for yel buffers itself. If you use nvim-treesitter you
don't need to `:TSInstall` anything: Neovim finds `parser/yel.so` on the runtimepath.

## The server

`yel-lsp` starts for yel buffers (`vim.lsp.enable("yel_lsp")`, from [`plugin/yel.lua`](plugin/yel.lua)).
Its command is `yel-lsp` on the `PATH`, else the project's `build/yel-lsp`; in the yel2 repository
it is given the repository's `runtime/prelude.yel`. The project's root is the nearest directory
with a `.git`, else a `build.yel`. Elsewhere, name the binary and the prelude:

```lua
vim.lsp.config("yel_lsp", {
  cmd = { "/path/to/yel2/build/yel-lsp", "/path/to/yel2/runtime/prelude.yel" },
})
```

To stop the plugin starting the server, set `vim.g.yel_lsp = false` before it loads.

Folds are not turned on for you. To use the grammar's:

```lua
vim.api.nvim_create_autocmd("FileType", {
  pattern = "yel",
  callback = function()
    vim.wo[0][0].foldmethod = "expr"
    vim.wo[0][0].foldexpr = "v:lua.vim.treesitter.foldexpr()"
  end,
})
```

## Keeping it in step

`highlights.scm` follows [Zed's](../zed/languages/yel/highlights.scm), and both follow the grammar.
After a change to the grammar, run `editors/nvim/build.sh grammar` again (and `:edit` the buffer).
`tree-sitter query` checks that a query's nodes and fields exist in the grammar:

```sh
cd editors/tree-sitter-yel && npx tree-sitter query ../nvim/queries/yel/highlights.scm ../../examples/todo/todo.yel
```
