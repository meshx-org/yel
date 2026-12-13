#!/bin/sh
# yel2's grammar for Neovim: editors/tree-sitter-yel's parser (generated, committed) compiled to
# parser/yel.so here, where Neovim finds it with this directory on the runtimepath; and yel-lsp
# built (build/yel-lsp: tools/lsp/build.sh).
#
#   editors/nvim/build.sh            the parser and yel-lsp
#   editors/nvim/build.sh grammar    the parser alone
#
# CC: the C compiler (default cc). YELC: the compiler that builds yel-lsp (default build/yelc2).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
CC=${CC:-cc}

src="$root/editors/tree-sitter-yel/src"
mkdir -p "$here/parser"
$CC -O2 -shared -fPIC -std=c11 -I"$src" -o "$here/parser/yel.so" "$src/parser.c" "$src/scanner.c"
echo "built $here/parser/yel.so"

# yel-lsp
if [ "${1:-}" != grammar ]; then
	"$root/tools/lsp/build.sh"
fi
