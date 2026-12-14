#!/bin/bash
# 全種撮影を、20 種ごとにブラウザを起動し直して最後まで回す。使い方: bash scripts/run-audit-photo-shots.sh <shard 例 0/3>
cd "$(dirname "$0")/.."
for n in $(seq 1 60); do
  out=$(node scripts/audit-photo-shots.cjs --shard="$1" --limit=20 2>&1); echo "$out"
  echo "$out" | grep -q '^\(HI\|FAIL\) ' || break
done
