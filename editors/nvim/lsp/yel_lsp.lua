-- yel-lsp (tools/lsp): the compiler's errors as diagnostics, formatting as yelc --fmt does,
-- definitions, references, highlights, hover, completion, the outline, signature help and rename.
-- Neovim 0.11+ reads this as vim.lsp.config("yel_lsp"); plugin/yel.lua enables it.

local yel = require("yel")

---@type vim.lsp.Config
return {
  -- the command found when the server starts, from its project's root (yel.server_cmd)
  cmd = function(dispatchers, config)
    local root = config and config.root_dir or yel.root(0)
    return vim.lsp.rpc.start(yel.server_cmd(root), dispatchers, { cwd = root })
  end,
  filetypes = { "yel" },
  root_markers = yel.root_markers,
}
