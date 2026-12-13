-- yel2's language server, started for yel buffers (Neovim 0.11+: lsp/yel_lsp.lua; before it
-- ftplugin/yel.lua starts it). Not wanted: vim.g.yel_lsp = false before this runs.
if vim.g.loaded_yel then
  return
end
vim.g.loaded_yel = true

if vim.g.yel_lsp ~= false and vim.fn.has("nvim-0.11") == 1 then
  vim.lsp.enable("yel_lsp")
end
