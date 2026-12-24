# dive/ — BLUE DEPTHS（構成メモ）

ルートの `CLAUDE.md` の共通ルールが前提。ここは dive 固有の情報だけを置く。

検証コマンド: `cd dive && npm install && npm run artifact`（ビルドを含む）

公開版: 遊ぶのは GitHub Pages 版（`play.html`）。アーティファクト版は更新しない（2026-12-06 本人決定。手順はスキル `publish-artifact`）。

### dive/ — BLUE DEPTHS（Three.js + TypeScript + Vite、port 5190）

ボートから潜って生き物（600 種）を撮影し図鑑を埋める。写真の評価と売上、装備とタンク強化、ストーリー 7 章、特別な光景（実績）、拾い物、潜水中の依頼、銛漁としおさい亭（食堂・ウニの選別・ふぐ調理師試験）、昼夜とナイトダイブ、多数のエリア。
説明: `dive/README.md`、設計: `dive/DESIGN.md`。

| ファイル | 役割 |
| --- | --- |
| `src/game/Game.ts` | ゲーム本体（約 1800 行）。セーブ、ボート画面、潜水ループ、テストフック `__THREE_GAME_TEST_HOOKS__` |
| `src/game/photoScore.ts` | 撮影の評価と値段 `PHOTO`、ショップ `SHOP`、タンク強化 `AIR_TANK` |
| `src/game/story.ts` / `scenes.ts` | ストーリーの章・チュートリアル・特別な光景の定義と演出 |
| `src/game/missions.ts` | 潜水中の依頼（ウニ漁・ごみ拾い・撮影依頼・カメラ探し…）`MISSION`・`URCHINS` |
| `src/game/finds.ts` | 海底の拾い物 |
| `src/game/fishing.ts` / `kitchen.ts` / `kitchenGames.ts` / `gearModels.ts` | 銛漁のルールとペナルティ、食堂、食堂のミニゲーム、銛・水中銃のモデル |
| `src/life/species*.ts` | 生き物の定義（`species.ts` が型と集約。2〜12 は追加分：魚・無脊椎・流氷・哺乳類と古生物・遺跡と洞窟・海藻の森・ふぐ） |
| `src/life/creatures.ts` | 生き物の行動（くらし・警戒・群れ・攻撃的な個体） |
| `src/life/models.ts` / `paint.ts` | 手続きモデルと体の模様 |
| `src/life/mammals.ts` | 海生哺乳類の専用の体 `buildCetacean`（クジラ・イルカ・シャチ・ジュゴン）・`buildPinniped`（アザラシ・アシカ・オットセイ・トド・ラッコ）。種の体は `FishShape.cet` / `.pin` で指定。塗りは `paint.ts` の `paintMammal`・`MAM_LOOK` |
| `src/life/sharks.ts` | サメの専用の体 `buildShark`（25 種。ジンベエザメ・ヨゴレ・ツマジロ・ツマグロ・ギンザメは (123) P-1 で追加）。種の指定は `SHARK_SPEC`（id → `SharkSpec`：頭の型・尾の型・鰓孔の数・模様）を `species.ts` の `applySharkBodies()` が `FishShape.shark` に付ける。水平のひれの色は画像の下端の「ひれの帯」。塗りの仕上げは `paint.ts` の `paintSharkExtras` |
| `src/life/eels.ts` | ウツボ・ウナギ・ウミヘビ・リボン型の専用の体 `buildEel`（15 種）。種の指定は `EEL_SPEC`（id → `EelSpec`）を `species.ts` の `applyEelBodies()` が `FishShape.eel` に付ける。口・歯の塗りは `paintEelExtras` |
| `src/life/oddfish.ts` | 特別な形の魚の専用の体 `buildOdd`（M-6、27 種）：`seahorse`（タツノオトシゴ・ハナタツ・ヒポカンパス。曲線に沿って曲げた管）・`pipe`（ヨウジウオ 3・ヤガラ 2・ヘコアユ）・`puffer`（フグ・ハリセンボン）・`box`（ハコフグ・コンゴウフグ）・`angler`（アンコウ 4）。種の指定は `ODD_SPEC`（id → `OddSpec`）を `species.ts` の `applyOddBodies()` が `FishShape.odd` に付ける。体は自由な大きさで組んでから長さ 1 へ一様にそろえる（`FishLayout.odd`）。泳ぎは `swim.ts` の型 `seahorse` |
| `src/life/crustaceans.ts` | 甲殻類の専用の体 3 系統（M-4）：`buildCrab`（カニ 15 種＋シオマネキ）・`buildLobster`（エビ 9 種）・`buildIsopod`（グソクムシ・三葉虫・ムカデエビ）。種の振り分けと数値は `CRUST_SPEC`（id → 系統と指定）。`creatures.ts` の `buildGeometry`（kind `lobster`／`isopod`）が `buildCrust(id, kind, detail)` を呼ぶ。目は画像の左下隅の暗い小片（`paintCrustMarks`）。`models.ts` の `buildCrustacean` はエビ（shrimp）だけ |
| `src/life/cephalopods.ts` | イカ・タコの型ごとの体（M-5）：`buildSquid`（イカ 7 種）・`buildOctopus`（タコ 5 種＋メンダコ・コウモリダコ）。種の指定は `CEPH_SPEC`（id → 型と数値）。`creatures.ts` の `buildGeometry`（kind `squid`／`octopus`／`dumbo`）が `buildCephalopod(id, kind, detail)` を呼ぶ。目は画像の左下隅の暗い小片（`paintCephMarks`）。`models.ts` の旧 `buildSquid`・`buildOctopus` は削除済み |
| `src/life/bodykit.ts` | 固有の体（M-1〜M-8）が共通で使う部品の入口（`mammals.ts` の管・肢などの再輸出のみ）。撮影は `scripts/shot-species.cjs`、計測は `scripts/probe-shapes.cjs`（共通部 `lib-shapes.cjs`）、テストフック `showcaseView`・`hudVisible` |
| `src/life/fishGroups.ts` | (109) 普通の魚 399 種のグループ（MF-0）。`FISH_GROUPS`（21 グループ：既定値と下位プランの一覧。1 グループ 1 塊）・`PLAN_GROUP`・`PLAN_COPIES`（分類のずれを直す新しい下位プラン 33 個＝元のプランの写し）・`layerBody`（`species2.ts` の `sh()` が使う：グループの既定 → プラン → 種の上書き）。体の型 `GroupedShape`（MF-F から `FishShape` の別名。`grp` は `FishShape` の欄）。検査は `scripts/fish-geometry-hash.mts`（全種のジオメトリの要約値・L0／L1・生成時間。node）・`fish-groups-list.mts --check`・`probe-fish-groups.cjs`（`--refs` で MF-R の参照の輪郭 `docs/ref/outline-groups.json` と §7.3 の 8 項目を測る）。`probe-shapes`・`probe-123-judge`・`shot-species` は `--group=KS --rep` でグループ単位に使える。MF-1 でハタ型 HA の既定（口・唇・目・頭の長さ）を入れた（設計 §8.7） |
| `src/life/taBodies.ts` | (109) MF-2 タイ・イサキ・フエダイ型（TA）の種ごとの上書き `TA_SPEC`（id → 体高・額・吻・尾柄・尾・背びれ・口）。`species.ts` の `applyTaBodies()` が重ねる。型は下位プラン（`species2.ts`）、P-3 の 8 種を保つ元の値は `TA_KEEP` |
| `src/life/beBodies.ts` | (109) MF-3 ベラ・ブダイ型（BE）の種ごとの上書き `BE_SPEC`（id → 体高・額のこぶ・吻・尾柄・尾・背びれ・口）。`species.ts` の `applyBeBodies()` が重ねる。型は下位プラン（`species2.ts` の wrasse・bigwrasse・parrot）、P-4 の 4 種を保つ元の値は `BE_KEEP` |
| `src/life/eyes.ts` | (109) MF-E 目の共通の作り：指定 `EyeSpec`／`EyeDef`（`FishShape.eye`。書かない種は今の `eyes`・`eyeT` の読み替え）・`buildEye`（角膜＋眼窩の縁）・`drawEyeDisc`（虹彩・瞳孔）・画像の隅の目の見本（サメ・ウミガメ・エイ。`EYE_SWATCH`）。`buildFish`・`sharks.ts`・`mammals.ts`（`mamEye`）・`turtles.ts`・`rays.ts` が呼ぶ。光の映り込みは `creatures.ts` のシェーダの目の分岐。検査は `fish-geometry-hash.mts --noeye`・`shot-species.cjs --views=eye`。設計は `docs/DESIGN-FISH-GROUPS.md` §8 |
| `scripts/outline-to-e1.mts` | (109) MF-F E1 `outline`（上下別の輪郭）の点列を参照の輪郭 `docs/ref/outline-groups.json` から作る道具（`<種の id> [--ref= --n= --smooth= --w --json]`）。`FishShape` の拡張 `outline`・`mouthSpec`・`tailSpec`・背・しりびれの `notch`/`edge`/`ray`・`pect.kind`/`y`・`adipose`・`freeRays` は `models.ts` の `buildFish`（設計 `docs/DESIGN-FISH-GROUPS.md` §8.6） |
| `src/life/fishParts.ts` | (123) 種の目印の部品（吻の剣 `bill`・角 `horn`・舵びれ `clavus`・唇 `lips`・くちばし `beak`・小離鰭 `finlets`）。`FishShape.parts` で数値指定し、`buildFish` v2 が同じジオメトリに足す。`beak` の色は `paint.ts` が画像の右上隅に塗る |
| `src/world/layout.ts` | 世界の座標とエリア配置（z が沖方向）、沈没船・噴出孔など。川（`RIVER_PATH`）・滝・海外の川魚の「大淵」（`OBUCHI`・`obuchiAt`）も |
| `src/world/terrain.ts` / `flora.ts` / `scatter.ts` / `colliders.ts` / `surface.ts` | 地形チャンク、サンゴ・海藻、インスタンス配置、当たり判定、足元の高さ |
| `src/render/labwater/`・`src/world/areaEnv.ts` | エリア移植 PR-1：lab の水の描画（光学・集光模様・後処理の霧と光の筋・ボケ）と、エリアごとの水の値 `AREA_ENV`。`?labwater=1` のときだけ有効（既定は従来）。確認は `scripts/probe-labwater.cjs`。設計は `docs/AREA-PORT-PLAN.md` |
| `src/world/volumes.ts`・`volumeTerrain.ts`・`volumeMove.ts`・`sdfTiles.ts`・`sdfMath.ts` | エリア移植 PR-2：立体区画（庇・横穴・アーチなど高さ場で表せない地形）。登録所・距離場のメッシュ・距離場での当たり判定。`?sdfdemo=1` の検査用区画は `demoVolume.ts`、確認は `scripts/probe-volume.cjs`。設計は `docs/AREA-PORT-PLAN.md` §6 |
| `src/world/areaPlace.ts`・`areaHeight.ts`・`areaVolume.ts` | エリア移植 PR-3：lab のエリアの配置表（箱＋接続帯）と、高さ場／立体区画を重みで混ぜて差し込む仕組み。検査は `npx tsx scripts/check-area-place.mts [--list]`。設計は `docs/AREA-PORT-PLAN.md` §7 |
| `src/world/labAreas.ts` | エリア移植 PR-4：lab のエリアの build 関数をそのまま呼んで世界の配置表の場所へ置く。**潜るときに、そのダイブポイントのエリアだけ作り（`ensure`／`areaKeysForPoint`）、ほかは外す**（起動時に全部作ると実機が固まる＝2026-12-23）。既定は有効、`?labareas=0` で従来、`=lagoon,reef` で一部。組み込み済みは `LAB_AREA_DEFS`。設計は `docs/AREA-PORT-PLAN.md` §8 |
| `src/world/areaGame.ts`・`offshoreArea.ts` | エリア移植 PR-6：組み込んだエリアでのダイブポイント・宝箱・スポットの置き直し、深海の名目水深（650〜850 m の表示）、lab に無い沖の新規エリア。洞窟はブルーホールの横穴の先に置く。検査は `scripts/probe-areas.cjs` |
| `src/world/areaHomes.ts` | エリア移植 PR-7：組み込んだ箱の中の昔の魚の住みか点を捨て、lab の床・岩から種別の点（サンゴ・海草・洞窟・川・河口など）を作り直す。確認の撮影は `scripts/probe-shots.cjs`（`--shots='名前:x,z,yaw,pitch[,dy[,y]];…'`） |
| `src/world/environment.ts` | 水中の霧・深度による光・水面・光芒・マリンスノー |
| `src/render/underwater.ts` / `textures.ts` / `baked.ts` | 水中シェーダの共通部分、手続きテクスチャ、焼いたテクスチャと PBR |
| `src/ui/minimap.ts` | ミニマップと海図 |
| `src/ui/finder.ts` | ホームの「ダイブ」→ 行き先の選択への演出 `FinderFx`（ファインダーの角＋暗転、canvas）。数値は `FINDER` |
| `src/ui/diveLog.ts` | 潜る前のローディング `DiveLog`（ダイブログの帳面。最低の長さと準備完了の両方を待つ）。数値は `DIVE_LOG`、編集長のひとこと `EDITOR_TIPS` |
| `src/ui/transit.ts` | 夜明けの演出 `Dawn`・ボートで向かう演出 `BoatTravel`（海図の上を走る 2D。航路 `ROUTES`/`Route`。描画は `Minimap.buildRouteScene`＋`drawRouteFrame`）。数値は `DAWN`・`TRAVEL`・`PORT` |
| `src/core/input.ts` / `audio.ts` | 入力、水中の音 |
| `src/core/bgm.ts` / `bgmDive.ts` | BGM（タイトル・メニュー 5 曲＝`MENU_SONGS`、既定は G12「深い青のうねり」＝`mkG`（和音の進行・旋律の型・伴奏の層から 32 小節を組む）、しおさい亭 1 曲、潜水中は `bgmDive.ts` の `DIVE_AREAS`（12 エリアとも採用曲 1 曲。旋律は 8 小節ずつ書き下ろし `ma`/`mb`、拍子は 3・4・5・6/8・7/8）。曲は今いる場所の `zoneAt`（沖はドロップオフ）で決め、境目は `Game.ts` の `bgmAreaNow()`（新しい場所に 1.5 秒いてから）＋ `BGM_AREA_FADE`（前の曲 4 秒で消え、次の曲 4.5 秒で入る）で交差させる。エリアごとの音量は設定（デバッグ用）→ `Bgm.setTrim`（1 曲ずつ動機・展開の計画・拍子・伴奏／ベース／打楽器の型を手で決めた `Rec`。音色は G11〜G13 由来の 6 系統＋冷たい音・洞窟・ギターなど 6 系統の `FAM`。波の音・泡・イルカのような滑る音なし）。`Game.ts` の `diveSongOf`＝エリアの 1 曲、音量の調整の保存は `blue-depths-bgm-dive-vol-<エリア>`）。曲は 1 小節ずつ組み立てる（合成音＋ `bgm/samples/` の楽器サンプル。出典は `bgm/CREDITS.md`）。`Game.ts` の `syncBgm()`（場面に合わせた切り替え）・`kitchenTransition()`（しおさい亭の出入りのローディング）・`bgmHold`（演出がフェードを自分で指揮するとき）。検査は `scripts/probe-bgm.cjs` |
| `scripts/` | テクスチャの前処理（Python）、`make-artifact.mjs`。(123) の写真の板の仕組みは P-6 で撤去済み |
| `src/life/labFish.ts` | lab で「ok」になった種を本編でも lab の描画で出す（種の一覧 `ENTRIES`）。`creatures.ts` の `assembleLab`・`writeLabSwim`、ひれの透けは `render/labwater/pipeline.ts` の `fins()`。lab の水の描画（既定）の時だけ |
| `src/life/photoGlb.ts` / `photoModels.ts` / `photoManifest.gen.ts`・`fish/` | 写真風の魚（GLB の読み取りと変換、取得と状態、自動生成の目録）。目録は `scripts/gen-photo-manifest.mjs`（`npm run build` が実行。手で編集しない）、変換の確認は `scripts/probe-photo-glb.mts`。モデルを足したら `play.html` も作り直す |
| `src/world/floraGlb.ts` / `floraModels.ts` / `floraManifest.gen.ts`・`flora/` | 景色側（サンゴ・海藻・イソギンチャクなど）の GLB 受け入れ。`Flora.loadModels()` がスロットごとに置き物を差し替え、取れなければ手続き生成のまま。規約・スロット一覧は `flora/README.md`、目録は `scripts/gen-flora-manifest.mjs`（`npm run manifest` が実行）、仮 GLB は `scripts/make-flora-test-glb.mjs`。`?flora=0` で無効化 |
| `scripts/probe-123-outline.cjs` / `probe-123-judge.cjs` ・`docs/ref/` | (123) 写真の魚 30 種の作り直しの合否の道具（写真の元画像を読む `photo-ref-123.py` は P-6 で画像ごと消した。輪郭のデータは `docs/ref/photo-outline-123.json` に残る）。outline＝輪郭の重なり・上からの幅・色差（`docs/ref/photo-outline-123.json` が参照）、judge＝撮影の判定と点数が前後で同じか（`--baseline=docs/ref/123-baseline.json`、`--load` で最悪の場面）。設計は `docs/DESIGN-123.md` |
