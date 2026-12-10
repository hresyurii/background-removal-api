#!/bin/sh
# Build the .mcpb bundle (a zip: manifest.json at the root, the server under server/).
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
out="${1:-$root/dist/hres-mcp.mcpb}"
case "$out" in /*) ;; *) out="$PWD/$out" ;; esac # zip runs inside the staging folder
stage=$(mktemp -d)
mkdir -p "$stage/server" "$(dirname "$out")"
cp "$root/mcp/bundle/manifest.json" "$root/LICENSE" "$stage/"
cp "$root/mcp/src/server.cjs" "$root/mcp/src/client.cjs" "$stage/server/"
rm -f "$out"
(cd "$stage" && zip -q -X -r "$out" manifest.json LICENSE server)
rm -rf "$stage"
echo "$out"
