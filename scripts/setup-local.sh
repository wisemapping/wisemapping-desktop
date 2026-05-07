#!/bin/bash
# Setup script for local development with wisemapping-frontend.
# Compiles, packs, and installs @wisemapping/{web2d,mindplot,editor} from
# ../wisemapping-frontend without modifying package.json.

set -e

echo "🚀 Setting up WiseMapping Mobile with local frontend packages..."

if [ ! -d "../wisemapping-frontend" ]; then
    echo "❌ Error: wisemapping-frontend not found at ../wisemapping-frontend"
    exit 1
fi

FRONTEND_DIR="$(cd ../wisemapping-frontend && pwd)"
MOBILE_DIR="$(pwd)"

if [ "${SKIP_FRONTEND_BUILD:-0}" != "1" ]; then
    echo "🔨 Compiling wisemapping-frontend packages..."
    cd "$FRONTEND_DIR"
    yarn lerna run build --scope @wisemapping/editor --scope @wisemapping/mindplot --scope @wisemapping/web2d --include-dependencies
else
    echo "⏭  SKIP_FRONTEND_BUILD=1 — skipping frontend build, using existing dist/."
    cd "$FRONTEND_DIR"
fi

echo "📦 Packing packages..."
cd "$FRONTEND_DIR/packages/web2d" && yarn pack --filename wisemapping-web2d.tgz
WEB2D_PACK="$(pwd)/wisemapping-web2d.tgz"

cd "$FRONTEND_DIR/packages/mindplot" && yarn pack --filename wisemapping-mindplot.tgz
MINDPLOT_PACK="$(pwd)/wisemapping-mindplot.tgz"

cd "$FRONTEND_DIR/packages/editor" && yarn pack --filename wisemapping-editor.tgz
EDITOR_PACK="$(pwd)/wisemapping-editor.tgz"

echo "📥 Installing into mobile..."
cd "$MOBILE_DIR"
rm -f package-lock.json
rm -rf node_modules/.vite

# yarn 1.x cannot install local tarballs without registry lookup; use npm.
npm install --legacy-peer-deps --no-save
npm install --legacy-peer-deps --no-save "$WEB2D_PACK" "$MINDPLOT_PACK" "$EDITOR_PACK"

echo "✅ Done. Run 'npm run dev' to start the renderer in a browser."
