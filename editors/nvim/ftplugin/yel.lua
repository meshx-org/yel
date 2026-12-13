-- yel2's buffers: 4 spaces, // comments, kebab-case names one word, the Tree-sitter grammar's
-- highlighting and (with nvim-treesitter) indentation. Its folds (queries/yel/folds.scm), wanted:
-- vim.wo.foldmethod = "expr"; vim.wo.foldexpr = "v:lua.vim.treesitter.foldexpr()".
if vim.b.did_ftplugin then
  return
end
vim.b.did_ftplugin = true

vim.bo.expandtab = true
vim.bo.shiftwidth = 4
vim.bo.tabstop = 4
vim.bo.softtabstop = 4
vim.bo.commentstring = "// %s"
vim.bo.comments = "://"
vim.opt_local.iskeyword:append("-")
vim.b.undo_ftplugin = "setlocal expandtab< shiftwidth< tabstop< softtabstop< commentstring< comments< iskeyword< indentexpr< smartindent<"

-- the grammar: parser/yel.so (build.sh), or nvim-treesitter's
if pcall(vim.treesitter.start) then
  local ok, nts = pcall(require, "nvim-treesitter")
  if ok and type(nts.indentexpr) == "function" then
    vim.bo.indentexpr = "v:lua.require'nvim-treesitter'.indentexpr()"
  elseif vim.fn.exists("*nvim_treesitter#indent") == 1 then
    vim.bo.indentexpr = "nvim_treesitter#indent()"
  else
    vim.bo.smartindent = true
  end
else
  vim.bo.smartindent = true
end

-- the language server, before Neovim 0.11 (which starts it from lsp/yel_lsp.lua)
if vim.g.yel_lsp ~= false and vim.fn.has("nvim-0.11") == 0 then
  local yel = require("yel")
  local root = yel.root(0)
  vim.lsp.start({ name = "yel_lsp", cmd = yel.server_cmd(root), root_dir = root })
end
