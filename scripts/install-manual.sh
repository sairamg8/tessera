#!/usr/bin/env bash
set -euo pipefail

# Manual installer for Tessera Flow (works on any Linux distro with Node.js >= 20)
APP_NAME="tessera-flow"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PREFIX="${TESSERA_PREFIX:-$HOME/.local}"
INSTALL_DIR="$PREFIX/share/$APP_NAME"
BIN_DIR="$PREFIX/bin"
APPS_DIR="$HOME/.local/share/applications"
ICON_DIR="$HOME/.local/share/icons/hicolor/scalable/apps"

echo "Installing Tessera Flow from: $SRC_DIR"
echo "Install prefix: $PREFIX"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js is required (>= 20). Install Node.js and retry." >&2
  exit 1
fi

cd "$SRC_DIR"
if [ ! -d "$SRC_DIR/node_modules" ]; then
  echo "Installing dependencies..."
  npm install --no-audit --no-fund
fi

if [ ! -d "$SRC_DIR/apps/web/dist" ] || [ ! -d "$SRC_DIR/packages/core/dist" ]; then
  echo "Building packages..."
  npm run build
fi

mkdir -p "$INSTALL_DIR" "$BIN_DIR" "$APPS_DIR" "$ICON_DIR"
rm -rf "$INSTALL_DIR/packages" "$INSTALL_DIR/apps"
mkdir -p "$INSTALL_DIR/packages/core" "$INSTALL_DIR/apps/web"

cp "$SRC_DIR/package.json" "$INSTALL_DIR/"
cp -R "$SRC_DIR/packages/core/dist" "$INSTALL_DIR/packages/core/"
cp "$SRC_DIR/packages/core/package.json" "$INSTALL_DIR/packages/core/"
cp -R "$SRC_DIR/apps/web/dist" "$INSTALL_DIR/apps/web/"
cp -R "$SRC_DIR/apps/web/server" "$INSTALL_DIR/apps/web/"
cp "$SRC_DIR/apps/web/package.json" "$INSTALL_DIR/apps/web/"
cp "$SRC_DIR/apps/web/public/icon.svg" "$ICON_DIR/$APP_NAME.svg"

cat > "$BIN_DIR/$APP_NAME" <<EOF
#!/usr/bin/env bash
set -euo pipefail
PORT="\${TESSERA_PORT:-4173}"
HOST="\${TESSERA_HOST:-127.0.0.1}"
URL="http://\$HOST:\$PORT"

if command -v curl >/dev/null 2>&1 && curl -fsS "\$URL/api/oauth/google/status" >/dev/null 2>&1; then
  exec xdg-open "\$URL"
fi

PORT="\$PORT" HOST="\$HOST" nohup node "$INSTALL_DIR/apps/web/server/prodServer.mjs" >/tmp/tessera-flow.log 2>&1 &
SERVER_PID=\$!
sleep 0.6
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "\$URL" >/dev/null 2>&1 || true
fi
wait \$SERVER_PID
EOF
chmod +x "$BIN_DIR/$APP_NAME"

cat > "$APPS_DIR/$APP_NAME.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Tessera Flow
Comment=Offline-first spatial workspace, Kanban/table, Excalidraw whiteboard & Focus studio
Exec=$BIN_DIR/$APP_NAME
Icon=$APP_NAME
Terminal=false
Categories=Office;Utility;ProjectManagement;
EOF

echo ""
echo "Tessera Flow installed!"
echo "  Launcher : $BIN_DIR/$APP_NAME"
echo "  Desktop  : $APPS_DIR/$APP_NAME.desktop"
echo "Make sure $BIN_DIR is in your PATH, or launch 'Tessera Flow' from your app menu."
