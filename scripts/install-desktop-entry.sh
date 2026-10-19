#!/usr/bin/env bash
# Builds a release binary (no installer) and adds Taskflow to the desktop's
# launcher with its own icon. On Wayland the launcher and taskbar find a
# window's icon through the desktop entry that matches its app id, which is
# "taskflow".
#
# The app was called Knipmes until 18 October 2026. Its launcher entry and its
# icons are removed once the new ones are in place, because the binary they
# pointed at no longer exists. Only files named for the old app are touched: the
# old data folder and the old keyring entry are the owner's to remove, and this
# script never goes near either.
#
# Usage: npm run desktop:install
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
app_id="taskflow"
old_app_id="knipmes"
data="${XDG_DATA_HOME:-$HOME/.local/share}"
binary="$root/src-tauri/target/release/taskflow"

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
Name=Taskflow
Comment=Desktop time tracker for tasks, routines and time blocks
Exec=$binary
Icon=$app_id
StartupWMClass=$app_id
Terminal=false
Categories=Development;
EOF

desktop-file-validate "$entry"

# The old launcher files go only once the new entry has been written and
# validated, so a failed build leaves the working launcher in place. The glob
# ends in the old app's own name, so no other icon can match it.
removed=0
for stale in "$data/applications/$old_app_id.desktop" "$data/icons/hicolor"/*/apps/"$old_app_id.png"; do
  if [ -e "$stale" ]; then
    rm -f "$stale"
    echo "Removed $stale"
    removed=$((removed + 1))
  fi
done

update-desktop-database "$data/applications" 2>/dev/null || true
gtk-update-icon-cache --ignore-theme-index "$data/icons/hicolor" 2>/dev/null || true

echo "Installed $entry"
echo "Removed $removed file(s) left over from $old_app_id"
