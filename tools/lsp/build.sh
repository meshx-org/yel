#!/bin/sh
# yel-lsp built: build/yel-lsp, the binary every editor's extension starts (editors/zed,
# editors/nvim, editors/vscode).
#
#   tools/lsp/build.sh
#
# YELC: the compiler that builds it (default build/yelc2: one that can include the compiler's own
# package, as yel-lsp does). CC: the C compiler (default cc).
set -eu
cd "$(dirname "$0")/../.."
YELC=${YELC:-build/yelc2}
CC=${CC:-cc}
LIBS="build/yel.o build/libuv.a -lm -lpthread"
if [ "$(uname -s)" = Linux ]; then LIBS="$LIBS -ldl -lrt"; fi
"$YELC" tools/lsp build/yel-lsp.c
$CC -O2 -Iruntime -Iruntime/libuv/include -c -o build/yel.o runtime/yel.c
$CC -O2 -Iruntime -Iruntime/libuv/include -o build/yel-lsp build/yel-lsp.c $LIBS
echo "built $(pwd)/build/yel-lsp"
