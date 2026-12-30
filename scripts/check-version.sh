#!/usr/bin/env bash
# The version of the app is that of package.json. Checks that the other files that have one say the
# same and, with an argument, that it is the one of a tag.
set -euo pipefail
cd "$(dirname "$0")/.."

version="$(sed -nE 's/^    "version": "(.*)",$/\1/p' package.json)"
fail() {
    echo "$1, but the version of package.json is $version" >&2
    exit 1
}
grep -qx "version = \"$version\"" src-tauri/Cargo.toml || fail "src-tauri/Cargo.toml has another version"
if [ $# -gt 0 ] && [ "$1" != "v$version" ]; then fail "The tag is $1"; fi
echo "$version"
