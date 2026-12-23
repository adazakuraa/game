#!/usr/bin/env bash
# 構築済み GLB を game リポジトリの作業コピーへ入れ、板（lab の表示データ）を
# 焼き直し、板と GLB を staging/ へ集める。公開（PR・マージ）は別手順。
#
# 必要なもの:
#   GAME_WT  game リポジトリの作業コピーのパス（dive/lab/tools/bake-plates.mjs があること。
#            dive/ で npm ci 済みであること。playwright は Node から require できること）。
#   このパッケージの out/ に対象種の構築済み GLB があること。
# 使い方:
#   GAME_WT=/path/to/game-wt IDS_FILE=ids.txt bash tools/bake_and_stage.sh
#   IDS_FILE は対象種 id を改行区切りで書いたファイル。
# 出力:
#   staging/                  アップロードするファイル（実行のたびに作り直す）
#   state/glb-expected.md5    staging の GLB の md5（配信照合用）
#   state/plates-expected.md5 staging の板の md5（配信照合用）
# どれかの種の焼き直しに失敗したら、0 以外で終わる。
set -euo pipefail
PKG="$(cd "$(dirname "$0")/.." && pwd)"
: "${GAME_WT:?GAME_WT に game リポジトリの作業コピーのパスを指定してください}"
: "${IDS_FILE:?IDS_FILE に対象種 id の一覧ファイルを指定してください}"
mapfile -t IDS < <(tr -d '\r' < "$IDS_FILE" | sed '/^[[:space:]]*$/d')
[ "${#IDS[@]}" -gt 0 ] || { echo "NG: IDS_FILE が空です" >&2; exit 1; }
for id in "${IDS[@]}"; do
  [ -f "$PKG/out/$id.glb" ] || { echo "NG: out/$id.glb がありません（先に構築する）" >&2; exit 1; }
done
[ -f "$GAME_WT/dive/lab/tools/bake-plates.mjs" ] || { echo "NG: GAME_WT に bake-plates.mjs がありません" >&2; exit 1; }
[ -d "$GAME_WT/dive/node_modules" ] || { echo "NG: $GAME_WT/dive で npm ci を先に実行してください" >&2; exit 1; }

rm -rf "$PKG/staging" "$PKG/state/glb-expected.md5" "$PKG/state/plates-expected.md5"
mkdir -p "$PKG/state" "$PKG/staging/dive/lab/plates" "$PKG/staging/dive/fish"
# 1) 対象種の GLB だけを作業コピーと staging へ（out/ に残る前回分は混ぜない）
for id in "${IDS[@]}"; do
  for f in "$id.glb" "${id}_lo.glb"; do
    [ -f "$PKG/out/$f" ] || continue
    cp "$PKG/out/$f" "$GAME_WT/dive/fish/"
    cp "$PKG/out/$f" "$PKG/staging/dive/fish/"
  done
done
# 2) 板の焼き直し（対象種のみ）。bake-plates は種の失敗でも 0 で終わるので NG 行を見る
list=$(IFS=,; echo "${IDS[*]}")
if ! (cd "$GAME_WT/dive" && node lab/tools/bake-plates.mjs "$list") > "$PKG/state/bake.log" 2>&1 \
   || grep -q '^NG ' "$PKG/state/bake.log"; then
  cat "$PKG/state/bake.log" >&2
  echo "NG: 板の焼き直しに失敗しました" >&2
  exit 1
fi
tail -n 3 "$PKG/state/bake.log"
# 3) 公開中（作業コピーの HEAD）と違う板をステージング
: > "$PKG/state/plates-changed.txt"
for id in "${IDS[@]}"; do
  for f in "$id.json" "$id.webp"; do
    p="dive/lab/plates/$f"
    if [ "$(git -C "$GAME_WT" rev-parse -q --verify "HEAD:$p" || true)" != "$(git -C "$GAME_WT" hash-object "$p")" ]; then
      cp "$GAME_WT/$p" "$PKG/staging/dive/lab/plates/"
      echo "plate changed: $f" >> "$PKG/state/plates-changed.txt"
    fi
  done
done
wc -l < "$PKG/state/plates-changed.txt"
# 4) 配信照合用の md5 表（実際にアップロードするファイルから作る）
(cd "$PKG/staging/dive/fish" && md5sum -- *.glb) > "$PKG/state/glb-expected.md5"
(cd "$PKG/staging/dive/lab/plates" && find . -type f -printf '%f\0' | xargs -0 -r md5sum --) > "$PKG/state/plates-expected.md5"
echo STAGING-DONE
