-- yel2 in Neovim: how yel-lsp is found and started (lsp/yel_lsp.lua, and ftplugin/yel.lua before
-- Neovim 0.11).

local M = {}

-- where a project's root is: its repository's, else the directory of a build.yel
M.root_markers = { ".git", "build.yel" }

-- a file's path if it is readable
local function readable(path)
  return path and vim.fn.filereadable(path) == 1 and path or nil
end

--- yel-lsp's command, as Zed's and VS Code's extensions find it: yel-lsp on the PATH, else the
--- root's build/yel-lsp; its argument the root's runtime/prelude.yel where it has one (the yel2
--- repository), else none (yel-lsp's default: YEL_HOME's prelude, or the one beside its binary).
--- A command of your own: vim.lsp.config("yel_lsp", { cmd = { "/path/to/yel-lsp", "/path/to/prelude.yel" } })
--- @param root string|nil
--- @return string[]
function M.server_cmd(root)
  local binary = vim.fn.exepath("yel-lsp")
  if binary == "" then
    binary = root and vim.fn.executable(root .. "/build/yel-lsp") == 1 and root .. "/build/yel-lsp" or "yel-lsp"
  end
  local cmd = { binary }
  local prelude = root and readable(root .. "/runtime/prelude.yel")
  if prelude then
    table.insert(cmd, prelude)
  end
  return cmd
end

--- a buffer's project root
--- @param bufnr integer|nil
--- @return string|nil
function M.root(bufnr)
  return vim.fs.root(bufnr or 0, M.root_markers)
end

return M
