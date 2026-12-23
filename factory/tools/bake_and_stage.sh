#!/bin/bash
# 構築済み GLB を game リポジトリの作業コピーへ入れ、板（lab の表示データ）を
# 焼き直し、変化したファイルを staging/ へ集める。公開（PR・マージ）は別手順。
#
# 必要なもの:
#   GAME_WT  game リポジトリの作業コピー（チェックアウト）のパス。
#            中に dive/lab/tools/bake-plates.mjs があること（game リポジトリ側の道具）。
#   このパッケージの out/ に構築済み GLB があること。
# 使い方:
#   GAME_WT=/path/to/game-wt IDS_FILE=ids.txt ./tools/bake_and_stage.sh
#   IDS_FILE は対象種 id を改行区切りで書いたファイル。
set -u
PKG="$(cd "$(dirname "$0")/.." && pwd)"
: "${GAME_WT:?GAME_WT に game リポジトリの作業コピーのパスを指定してください}"
: "${IDS_FILE:?IDS_FILE に対象種 id の一覧ファイルを指定してください}"
mkdir -p "$PKG/state" "$PKG/staging/dive/lab/plates" "$PKG/staging/dive/fish"
# 1) 現在の公開板の md5 を記録（変化検出用）
cd "$GAME_WT/dive/lab/plates" && md5sum *.json *.webp > "$PKG/state/plates-before.md5"
# 2) 新 GLB を作業コピーの dive/fish へ
cp "$PKG"/out/*.glb "$GAME_WT/dive/fish/"
# 3) 板の焼き直し（対象種のみ）
IDS=$(paste -sd, "$IDS_FILE")
cd "$GAME_WT/dive" && node lab/tools/bake-plates.mjs "$IDS" > "$PKG/state/bake.log" 2>&1
tail -3 "$PKG/state/bake.log"
# 4) 変化した板をステージング
cd "$GAME_WT/dive/lab/plates"
: > "$PKG/state/plates-changed.txt"
while read -r md5 f; do
  now=$(md5sum "$f" | cut -d' ' -f1)
  if [ "$now" != "$md5" ]; then cp "$f" "$PKG/staging/dive/lab/plates/"; echo "plate changed: $f" >> "$PKG/state/plates-changed.txt"; fi
done < "$PKG/state/plates-before.md5"
wc -l "$PKG/state/plates-changed.txt"
# 5) 新 GLB をステージング
for g in "$PKG"/out/*.glb; do cp "$g" "$PKG/staging/dive/fish/"; done
ls "$PKG/staging/dive/fish" | wc -l
# 6) ステージングした板の期待 md5 表（配信照合用）
cd "$PKG/staging/dive/lab/plates" && md5sum * > "$PKG/state/plates-expected.md5"
echo STAGING-DONE
