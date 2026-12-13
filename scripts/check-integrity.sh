#!/usr/bin/env bash
# 共有ファイルの「古い版が残る・上書きされる」事故を防ぐ検査。PR を作る前・push の前に必ず通す。
#   bash scripts/check-integrity.sh          # 記録ファイルと main との同期
#   bash scripts/check-integrity.sh --build  # 上に加えて dive/play.html をソースから作り直して一致を確かめる
# 失敗したら直してから進む。通らないまま PR を作らない（CI でも同じ検査が走る）。
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
BASE=${BASE_REF:-origin/main}
fail=0
err() { echo "NG: $*" >&2; fail=1; }

git fetch -q origin main 2>/dev/null || echo "(fetch 失敗: ローカルの $BASE で検査)" >&2
git rev-parse -q --verify "$BASE" >/dev/null || { echo "$BASE がない" >&2; exit 2; }

# 1. 最新の main を取り込んでいるか
if ! git merge-base --is-ancestor "$BASE" HEAD; then
  err "$BASE の最新を取り込んでいない。git merge --no-edit $BASE をしてから、競合は「両方の変更を残す」で解く（play.html は手で直さず 3 を参照）"
fi

# 2. 共有の記録ファイルの番号
REC=("要確認事項.md" "ユーザ確認リスト.md")
ids() { # 行頭の項目番号（- X：／- **X：／## X（）を 1 行 1 個で出す
  grep -oE '^(- \*{0,2}|#{2,4} )[A-Za-z0-9]+(-[0-9A-Za-z]+)*\*{0,2}[：（(:]' | sed -E 's/^(- \*{0,2}|#{2,4} )//; s/\*{0,2}[：（(:]$//'
}
for f in "${REC[@]}"; do
  [ -f "$f" ] || continue
  # 2a. main にある番号が消えていないか（追記専用。消す・振り直す・書き換えるは禁止）
  if git cat-file -e "$BASE:$f" 2>/dev/null; then
    gone=$(comm -23 <(git show "$BASE:$f" | ids | sort -u) <(ids < "$f" | sort -u))
    [ -n "$gone" ] && err "$f: main にある番号が消えている（振り直し・削除は禁止。古い版で上書きした可能性）: $(echo $gone | tr '\n' ' ')"
  fi
  # 2b. 番号の重複（既存の重複は scripts/known-duplicate-ids.txt に凍結。新しい重複だけを落とす）
  dup=$(ids < "$f" | sort | uniq -d | while read -r i; do grep -qxF "$f $i" scripts/known-duplicate-ids.txt 2>/dev/null || echo "$i"; done)
  [ -n "$dup" ] && err "$f: 番号が重複している（番号は『ブランチ名の末尾 6 文字-連番』で作ると衝突しない）: $(echo $dup | tr '\n' ' ')"
  # 2c. 競合マーカーの残り
  grep -nE '^(<<<<<<< |>>>>>>> |=======$)' "$f" >/dev/null && err "$f: 競合マーカーが残っている"
done
grep -rlE '^(<<<<<<< |>>>>>>> )' --include='*.ts' --include='*.md' --include='*.cjs' --include='*.mjs' --include='*.mts' --include='*.json' . 2>/dev/null | grep -v node_modules | grep -v '^./dive/fish/' | while read -r f; do
  case "$f" in ./CLAUDE.md|./dive/CLAUDE.md) continue;; esac  # 競合マーカーの説明を書いた文書
  echo "NG: $f: 競合マーカーが残っている" >&2
done | grep -q . && fail=1

# 3. 生成物（dive/play.html）はソースから作り直した結果と一致すること
if [ "${1:-}" = "--build" ]; then
  ( cd dive && npm ci --no-audit --no-fund >/dev/null 2>&1 && npm run artifact >/dev/null 2>&1 ) || err "dive のビルドに失敗"
  if [ -f dive/dist/play.html ]; then
    cmp -s dive/dist/play.html dive/play.html || err "dive/play.html がソースと食い違う。cp dive/dist/play.html dive/play.html でコミットし直す"
  fi
  git diff --quiet -- dive/src/life/photoManifest.gen.ts dive/src/world/floraManifest.gen.ts || err "自動生成の目録（*.gen.ts）が古い。ビルド後の差分をコミットする"
fi

[ $fail -eq 0 ] && echo "OK: 共有ファイルの整合を確認した" || { echo "→ 直してからもう一度実行する" >&2; exit 1; }
