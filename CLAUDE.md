# CLAUDE.md — このリポジトリで作業する AI へ

ブラウザゲーム集。オーナーが普段遊ぶのは **GitHub Pages 版**（2026-12-06 本人決定。dive は https://adazakuraa.github.io/game/dive/play.html ）。**dive のアーティファクト版は不要で、今後更新しない。**
コードの正は `main`（2026-11-22 に全セッション用ブランチを統合済み）。セッションの作業ブランチは監督役（Muse）が PR で `main` に統合するので、セッション側はマージしない。
ただし未統合のセッション用ブランチが残っていることはある。作業を始める前に、必ず下の「1. 作業の始め方」を読むこと。

返答・コミットメッセージ・ドキュメント・ゲーム内の文言は **日本語**（既存コミットには英語もあるが、新規は日本語でよい）。

---

## 0. ゲーム一覧と最新ブランチ（2026-11-22 時点）

| フォルダ | タイトル | アーティファクト URL | 最新コードのブランチ | `main` との関係 |
| --- | --- | --- | --- | --- |
| `climb/` | DEATH ZONE 8000（高所登山） | https://claude.ai/artifact/Y6AmowkXBB8HND5EP9osHX | `main` | main に統合済み（2026-11-22、PR #11。キャンプ・犬・遺品・評価・コジオスコのチュートリアルなど） |
| `racing/` | APEX LINE（GT・ラリー・ロードバイク） | https://claude.ai/artifact/UB1cbzTRiNqA9dTLkbRodb | `main` | main に統合済み（2026-11-22、PR #10・#12。ラリー・バイク・ガレージ・ドリフト・性能パーツ・金メダル基準の難易度・ジャンプ着地のカメラ・CPUコーナー最終調整など） |
| `dive/` | BLUE DEPTHS（ダイビング図鑑） | https://claude.ai/artifact/WFpZNDxWq6nFYMsetBYKjk （**更新停止**。遊ぶのは GitHub Pages 版） | `main` | main に統合済み（2026-11-22、PR #10。ナイトダイブのリスク・水中ライト・夜専用種と光景・ウミガメ追従・1ダイブ1種1回の売上・海面の見え方など） |
| `kanken/` | 漢検ランダム漢字 | （未公開） | `main` | 同じ |
| このドキュメント | README.md / CLAUDE.md / scripts/ | — | `main` | 統合済み |

**この表は古くなる**。実際の最新は次のコマンドで確かめる（フォルダごとに、最新コミットを含むリモートブランチを表示）：

```bash
bash scripts/latest-branches.sh            # climb racing dive kanken CLAUDE.md
bash scripts/latest-branches.sh climb      # 1 つだけ
```

---

## 1. 作業の始め方（毎回）

0. 触るゲームの `IMPROVEMENT_TRACKER.md`（そのゲームのフォルダ内）を読む。**作業依頼の正はトラッカー**で、依頼内容・条件・数値は要約したり削ったりしない。進捗メモや前セッションの引き継ぎがあれば（`RESUME.md` 等）あわせて読む。
1. セッションには専用の作業ブランチ（`ccr-xxxxxxxx-xxxxxx`）が割り当てられている。コミットとプッシュはそこだけに行う。`main` や他のセッションのブランチには push しない。
2. 触るゲームの**最新ブランチを自分の作業ブランチにマージ**してから始める：
   ```bash
   bash scripts/latest-branches.sh <フォルダ>
   git fetch origin <最新ブランチ>
   git merge --no-edit FETCH_HEAD
   ```
   - ゲームごとにフォルダが分かれているので、別のゲームの最新ブランチ同士をマージしても普通は衝突しない。
   - README.md / CLAUDE.md が最新のブランチも一緒にマージしておくと、ドキュメントも最新になる。
3. 古い `main` のまま作業すると、すでに公開版に入っている機能を消してしまう。**必ず最新ブランチの上で作業すること。**
4. 変更を始める前に、そのゲームのビルドが通ることを確認する（検証コマンドは各ゲームフォルダの `CLAUDE.md` に記載）。最初から壊れている場合は、その旨を報告してから作業に入る。
5. プルリクエストは頼まれない限り作らない。マージもしない（統合は監督役が行う）。

## 2. 作業の終わり方（毎回）

1. 動作確認（ビルドが通る・ブラウザで起動して画面が出る。Playwright と Chromium はクラウド環境に入っている）。
2. コミットして自分の作業ブランチに push。
3. **公開版を更新する**（スキル `publish-artifact` の手順で）。**dive は GitHub Pages 版（`dive/play.html`）だけを更新し、アーティファクトは更新しない。** 他のゲームは従来どおりアーティファクトを更新する。
4. そのゲームの `README.md`（遊び方・仕組み）を変更内容に合わせて直す。設計上の判断は `DESIGN.md` に。
5. トラッカーの進捗を更新してコミットする。作業が未完のまま終わる場合は、現状・残り・注意点を引き継ぎメモ（`RESUME.md` 等、そのゲームのフォルダ内）に残す。設計文書を作った場合は、セッションを終える前に必ずコミットする（未コミットの文書は次のセッションから見えない）。
6. この CLAUDE.md の「0. ゲーム一覧と最新ブランチ」の表は、統合状態やアーティファクト URL が変わった時だけ直す（毎セッション書き換えない）。新しいゲームを足したら表と「4. ゲームごとの構成」に追記する。

## 3. アーティファクトの公開

**dive は例外**：遊ぶ版は GitHub Pages 版で、アーティファクトは更新しない。

公開手順（作り方・publish のしかた・注意点）はスキル `publish-artifact`（`.claude/skills/publish-artifact/SKILL.md`）に分離した。アーティファクトを更新するときはそちらに従う。各ゲームの URL は「0. ゲーム一覧」の表にある。

## 4. ゲームごとの構成

共通の方針：
- **スマホのタッチ操作が主**、PC（キーボード・マウス）も対応。縦横どちらでも崩れないように。
- **アセットは手続き生成**（モデル・テクスチャ・音は Web Audio で合成）。例外は dive の Poly Haven CC0 の PBR テクスチャ（`dive/src/assets/tex/CREDITS.md` に出典。(123) P-6 で写真の板は全廃した。2026-12 から dive の生き物は写真風の 3D モデル（画像生成→Blender の GLB、`dive/fish/`）へ段階的に置き換える方針。手続き生成は読み込み前と失敗時の表示として残す。設計は `dive/docs/PHOTO-MODEL-INTEGRATION-DESIGN.md`）。有料素材・外部 API は使わない。
- ゲーム性の調整は「桜井政博のゲーム作るには」の原則（[kociden/sakurai-skill](https://github.com/kociden/sakurai-skill)）を参考にしていて、各 `README.md` / `DESIGN.md` に「原則 → 問題 → 直したこと」の形で記録している。新しい調整も同じ形で追記する。
- 制作の流れは [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills)（director / gameplay-systems / aaa-graphics-builder / game-ui-designer / qa-release）を参考にしている。
- シミュレーション（数値・ルール）と描画（Three.js）を分ける。調整値は定数オブジェクトにまとめる（例: dive `PHOTO` / `SHOP`、racing `DIFFICULTY` / `DRIFT`）。
- セーブは `localStorage`（公開 URL ごとに別保存）。キー: climb `dz8000-expedition-v1`、dive `blue-depths-save-v1`、racing `apexline.*`（`js/store.js`）。セーブ形式を変えるときは旧データからの移行か、キーの版を上げること（遊んでいるデータが消えないように）。

### ゲームごとの構成

各ゲームのファイル構成は、そのフォルダの `CLAUDE.md` に分離した（`climb/CLAUDE.md`、`racing/CLAUDE.md`、`dive/CLAUDE.md`、`kanken/CLAUDE.md`）。作業するゲームの分だけ読むこと。

## 5. 新しいゲームを足すとき

- リポジトリ直下に新しいフォルダを作る（他のゲームのフォルダは触らない）。
- アーティファクトで動くように：外部 CDN を使わない、1 ファイルにまとめられるか（Vite なら climb/dive の `make-artifact.mjs` を流用）、複数ファイルで公開できる構成にする。
- フォルダに `README.md`（遊び方・操作表・仕組み）と `CLAUDE.md`（構成メモ）を置き、このファイルの表とリポジトリ直下の `README.md` の表に追記する。公開手順はスキル `publish-artifact` に従う。
---

## 6. トークンとモデルの使い方

- 単純な実装・修正・調査は Sonnet を優先する。Opus は複雑な設計、難易度の高い問題分析、大規模な変更に限る。
- 依頼された機能に必要な最小限の変更に留め、既存の実装や共通処理を優先的に再利用する。不要なリファクタリングはしない。
- 完了時は「変更ファイル・変更内容・テスト結果・未解決事項」を簡潔にまとめて報告する。コード全体を回答に貼らない。
- トークン節約を理由に、実装の正確性・既存機能との互換性・セキュリティ・必要なテスト・重要な仕様の確認を犠牲にしない。不確実な状態での実装や、必要な調査・検証の省略で節約しないこと。
