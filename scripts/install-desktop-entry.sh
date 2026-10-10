#!/usr/bin/env bash
# Builds a release binary (no installer) and adds Knipmes to the desktop's
# launcher with its K icon. On Wayland the launcher and taskbar find a window's
# icon through the desktop entry that matches its app id, which is "knipmes".
#
# Usage: npm run desktop:install
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
app_id="knipmes"
data="${XDG_DATA_HOME:-$HOME/.local/share}"
binary="$root/src-tauri/target/release/knipmes"

npm --prefix "$root" run tauri build -- --no-bundle

for size in 32x32 64x64 128x128; do
  mkdir -p "$data/icons/hicolor/$size/apps"
  cp "$root/src-tauri/icons/$size.png" "$data/icons/hicolor/$size/apps/$app_id.png"
done
mkdir -p "$data/icons/hicolor/256x256/apps"
cp "$root/src-tauri/icons/128x128@2x.png" "$data/icons/hicolor/256x256/apps/$app_id.png"

mkdir -p "$data/applications"
entry="$data/applications/$app_id.desktop"
cat > "$entry" <<EOF
[Desktop Entry]
Type=Application
Name=Knipmes
Comment=Handy utilities and developer tools
Exec=$binary
Icon=$app_id
StartupWMClass=$app_id
Terminal=false
Categories=Development;
EOF

desktop-file-validate "$entry"
update-desktop-database "$data/applications" 2>/dev/null || true
gtk-update-icon-cache --ignore-theme-index "$data/icons/hicolor" 2>/dev/null || true

echo "Installed $entry"
