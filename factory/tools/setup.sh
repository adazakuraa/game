#!/usr/bin/env bash
# 工場の道具を入れる（Linux x64・root）。何度実行してもよい。
# Blender 4.5.0（公式版・sha256 照合）を /opt に置いて PATH の blender にし、QA 用の Python 部品を入れる。
# download.blender.org への接続許可が必要。PyPI の bpy は形がわずかにずれるので代わりにしない。
set -euo pipefail
DIR=/opt/blender-4.5.0-linux-x64
SHA=1188b95cc12321c770b631939f7c25a096910b6f884a990bf9c0f62d52b38aec
if [ ! -x "$DIR/blender" ]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  curl -sS --fail --retry 3 -m 600 -o "$tmp/blender.tar.xz" \
    https://download.blender.org/release/Blender4.5/blender-4.5.0-linux-x64.tar.xz
  echo "$SHA  $tmp/blender.tar.xz" | sha256sum -c --quiet
  tar -xJf "$tmp/blender.tar.xz" -C "$tmp"
  mv "$tmp/blender-4.5.0-linux-x64" "$DIR"
fi
ln -sf "$DIR/blender" /usr/local/bin/blender
python3 -c 'import numpy, PIL, scipy' 2>/dev/null ||
  python3 -m pip install -q --break-system-packages numpy pillow scipy
blender --version | head -1
