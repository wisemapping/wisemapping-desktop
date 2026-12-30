#!/usr/bin/env bash
# Leaves wisemapping-frontend, which this app is built from, next to this repository and with its
# dependencies. An existing checkout is used as it is: its branch and its changes are not touched.
# Without one, it is cloned at the branch, tag or commit of FRONTEND_REF, or of the file frontend.ref.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
frontend="$(dirname "$root")/wisemapping-frontend"
ref="${FRONTEND_REF:-$(cat "$root/frontend.ref")}"

if [ ! -d "$frontend" ]; then
    echo "Cloning wisemapping-frontend at $ref"
    git init --quiet "$frontend"
    git -C "$frontend" fetch --quiet --depth 1 "${FRONTEND_URL:-https://github.com/wisemapping/wisemapping-frontend.git}" "$ref"
    git -C "$frontend" checkout --quiet --detach FETCH_HEAD
fi
echo "wisemapping-frontend is at $(git -C "$frontend" rev-parse HEAD)"

# Its own Yarn (the "packageManager" of its package.json), and not the one of this repository.
if ! command -v corepack > /dev/null; then
    echo "corepack is needed: npm install --global corepack" >&2
    exit 1
fi
cd "$frontend"
HUSKY=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack yarn install --immutable
