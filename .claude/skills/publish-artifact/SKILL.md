---
name: publish-artifact
description: Publish the playable version of a game in this repository. dive is published to GitHub Pages only (dive/play.html; its claude.ai artifact is no longer updated); climb, racing and kanken use claude.ai artifacts. Use at the end of a session after committing and pushing.
---

# 公開版の更新

## dive（GitHub Pages 版だけ）

遊ぶ版は https://adazakuraa.github.io/game/dive/play.html 。**アーティファクトは更新しない**（2026-12-06 本人決定）。

1. `cd dive && npm install && npm run artifact`（ビルド。`dist/artifact.html` は検証用で公開しない）
2. `node scripts/make-artifact.mjs dist dist/play.html --page`（`meta charset` と `meta viewport` が付く）
3. `dist/play.html` を `dive/play.html` にコピーしてコミットする。`main` に入ると Pages に反映される。
4. 先に `git merge --no-edit origin/main` で最新の `main` を取り込み、`bash scripts/check-integrity.sh --build`（play.html がソースと一致するか）を通してから push する（ルート CLAUDE.md「7. 共有ファイルの扱い」）。

## climb・racing・kanken（アーティファクト）

- 新しい URL は作らない。「0. ゲーム一覧」の表にある既存の URL を `url` に渡して上書きする。
- 別の会話で作ったアーティファクトなので、先に `Artifact` の `action: "read"` で読んでから publish する（読まずに publish すると拒否される）。

## 手順

| ゲーム | 作り方 | 公開のしかた |
| --- | --- | --- |
| climb | `cd climb && npm install && npm run build && node scripts/make-artifact.mjs dist dist/artifact.html` | `dist/artifact.html` を 1 ファイルで publish（JS/CSS をインライン化済み） |
| racing | ビルドなし | **複数ファイル**で publish：`file_path` = `racing/index.html`、`files` に `style.css`・`js/**/*.js`・`vendor/three.module.min.js`・`vendor/Sky.js` を同じ相対パスで渡す（今の公開版もこの 34 ファイル構成）。`index.html` の importmap が `./vendor/three.module.min.js` を指している |
| kanken | ビルドなし | 公開するなら `kanken/index.html` ＋ `files` に `kanji-data.js`・`kanji-detail.json`（詳細は `fetch('kanji-detail.json')` で遅延読み込み） |

- `dist/` は `.gitignore` 済み。コミットしない。
- 外部 CDN は使っていない（three は npm か `racing/vendor/` 同梱）。アーティファクトでもそのまま動く。
