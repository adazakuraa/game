## 追加依頼 (126)(128)(129) 依頼の表示と時間制限・夜の暗転・実績説明（`muse/fix-batch6-a`、2026-11-29、**実装済み**）
- **(126)**：潜水中の依頼（`missions.ts`）から、状態を知らせる表示と時間制限を外した。距離で変わる周期トースト（「近づいている…」「まだ遠い」「すぐ近く」など。落とし物・宝探し・救出）、依頼の表示（#mission）の残り秒・「金色の円の中へ」・残り時間のバーを撤去。`Active` の `t`／`time` と `MISSION.*.time` を削除し、時間切れの分岐も削除（終わらなければ潜水が終わるまで残る）。開始時の案内文から「◯秒以内に」を落とした。残したもの：目的の文と進み具合（個数・種類数・読み取り%・網切り%）、救出の「網を切ろう」の案内、依頼の返事待ち（15 秒）。報酬はもともと固定で変更なし。テストフック `urchinInfo().time` は null を返すよう変更。判断は要確認事項 IS・IS-1（時間制限の廃止は「戻せる決定」）。
- **(128)**：しおさい亭の「夜にする」にも朝と同じ暗転を付けた。`Dawn.playNight`（`transit.ts`。本体は `run` に共通化し札は「☾ 夜」）を新設し、`KitchenHost.dusk` → `Game.playDusk` で呼ぶ。時計の切り替えと画面更新は真っ暗になった時点、「日が暮れた」のトーストは明けた後。店は開いたまま（朝と違いボート画面へ戻さない）。
- **(129)**：編集長が実績（アルバム）を説明する台本（旧 `albumLines` と `ALBUM_NOTE_TEXT`）を削除し、`nextTalk` の 'album' の段も外した。アルバムの画面・「実績解除！」の知らせ・既読の印 'album'（旧セーブ移行用）は残した。
- **検証**：新しい `scripts/probe-batch6-a.cjs` 13/13、`probe-fix4-questboard.cjs` 13/13、`probe-fix2-f5.cjs` 27/27（E 節を (129) の新仕様に書き換え。初回は A 節のクリックが VM 負荷で時間切れし、再実行で全通過）。`play.html` 再ビルド済み。地形・セーブ形式は変更なし。


## (109) の訂正：普通の魚をグループごとの共通の体に：設計（`claude/lucid-babbage-3sjqvs`、2026-11-29、**設計のみ・実装はまだ**）
- **何か**：ユーザーの訂正「全部の魚共通ってよりは、同じような分類で同じような形の魚は共通のを使ってもいいってくらいの意味合いだった」「たとえばハタ系なら一緒、みたいなね？」。(109) の設計で対象外にした普通の魚（要確認事項 GM）も、分類・形の似たグループごとに共通の体を持たせる。設計は `docs/DESIGN-FISH-GROUPS.md`、判断は要確認事項 II〜IQ（GM は改訂）。**コード・`play.html` は変えていない**。
- **調べて分かったこと**：①`kind: 'fish'` 488 種のうち普通の魚は 399 種（写真の硬骨魚 24 を含む。専用の体 39・M-3 の 15・M-6 の 27・グループ外 8 を除く）。②体のプランが形だけで決まっていて分類とずれる種が多い（メバル類が `snapper`、タラ・シーラカンスが `grouper`、ダンゴウオ類・マツカサウオが `puffer`、ゴンズイ・ソコダラが `rattail`、ペンギンが `tuna`）。③`buildFish` は背と腹が同じ輪郭の式で、断面の指数は頭から尾まで一定（頭は横幅の倍率 `headW` だけ）なので、円盤から突き出る口・菱形・平たい頭は数値では作れない。④ネムリブカは `SHARK_SPEC` に無く `buildFish` で作っている。
- **設計**：21 グループ（HA ハタ・TA タイ・BE ベラ・CH 円盤形・SZ スズメダイ・KS カサゴ／コチ・HZ ハゼ・NZ ニザダイ・KW カワハギ・AJ アジ・SB サバ／マグロ・TM カマス／ボラ・ME 大目・HN ハナダイ・IW イワシ・DT ダツ・SN ヒメジ・KO コイ・SK サケ・TR タラ・SH 深海魚）。新しい builder は作らず、グループの既定値の表 `life/fishGroups.ts`（グループの既定 → プラン → 種の上書き）と、`buildFish` の省略可の拡張 2 つ（E1 上下別の輪郭 `outline`・E2 頭の断面 `head`）。
- **手順**：MF-0 仕組み（見た目の変化なし・399 種に記号）→ MF-1 ハタ・MF-2 タイ・MF-3 ベラ・MF-4 円盤形＋E1・MF-5 スズメダイ・MF-6 カサゴ＋E2・MF-7 ハゼ・MF-8 ニザダイ＋カワハギ・MF-9 回遊魚・MF-10 大目＋ハナダイ・MF-11 イワシ＋ダツ＋ヒメジ・MF-12 淡水と冷水・MF-13 深海魚と残り。
- **注意**：(123) の A／B／C は作業の束で、体の型はこのグループが正。P-3〜P-5 は種の上書きだけ直し、プランの既定は変えない。同じグループの P と MF は同時に進めず P が先（IL）。M-6 にヤガラ・ヘコアユ 3 種を足す提案、`puffer` プランのフグ目でない 6 種は MF へ（IM）。`models.ts` を触る MF-4・MF-6・MF-7 は M-6・P-2 と同時にしない。
- **次の一手**：MF-0（M-3・P-1・P-2 と並行可）。

## 追加依頼 (123) 写真の魚 30 種の作り直し：P-0 下準備（`claude/modest-hawking-0rx4c1`、2026-11-29、**P-0 実装済み。P-1〜P-6 は未着手**）
- **何か**：設計 `docs/DESIGN-123.md` の手順 P-0。作り直し（P-1〜）の前後を数字で比べる道具と基準を作った。**生き物の見た目・`heightAt`・セーブ形式は変えていない。**
- **やったこと**：①`shot-species.cjs` は main では衝突の印が解消済み（`node --check` OK、直す作業なし）②`src/life/photoProfiles.ts` を 1 種 1 行に（内容は同じ。`photo_fish.py` の書き出しも同じ形に）③`docs/ref/photo-outline-123.json`（30 種の輪郭 40 列・aspect・背/体側/腹の平均色。`scripts/photo-ref-123.py` で生成。**写真 webp を消す前に作った参照データ**）④`scripts/probe-123-outline.cjs`（IoU 胴≥0.85・外形≥0.75、上からの幅 W±10%、色差 ΔE≤15。`--report` で測定のみ）、`scripts/probe-123-judge.cjs`（9 か所×30 種の `findTarget`＋点数が基準と完全一致か。`--baseline`、`--load`）。`Game.ts` のテストフックに `evalShot` を 1 つ追加（ID）⑤30 種の前の撮影：一覧画像 `docs/screenshots/123-{S,X,A,B,C}-before.png`（横・上・前）⑥基準 `docs/ref/123-baseline.json`（`judge`＝270 件、`outlineNoPhoto`＝写真を外した版の出発点、`phase8`・`texmem`＝今の描画の量）。
- **わかったこと**：写真を外すだけでも撮影の判定は **270 件すべて完全一致**（設計 §5.1 のとおり）。一方、輪郭は写真を外しただけでは 30 種とも IoU の条件（胴 0.85）に届かない（胴 0〜0.78）ので、P-1〜P-5 の作り込みが要る。単一 HTML は今 3,608KB、写真を外すと 2,746KB。ラベルは設計の HA〜HK が要確認事項では HQ〜IA（P-0 の判断は IC〜IH）。
- **使い方（P-1〜P-5）**：`npm run artifact` → `node scripts/probe-123-outline.cjs <id…>`（作り直した種が合格するまで）→ `node scripts/probe-123-judge.cjs --baseline=docs/ref/123-baseline.json`（全 30 種、`FAIL` が 0）→ `shot-species.cjs <id:reef …> --tag=after`。写真の種は **`reef` で全部出る**（8 場所を探すより早い）。撮影・プローブの重い処理は 1 回 1〜10 分かかる（SwiftShader）。
- **次の一手**：P-1（サメ・軟骨魚 5 種）と P-2（`fishParts.ts` ＋特別な形 3 種）を並行してよい。各手順で写真の資産（webp・`photoProfiles.ts` の行・`photo_fish_picks.json` の塊・`CREDITS.md` の行）はその手順で作り直した種の分だけ消す。写真の仕組み（`photoFish.ts`・`buildPhotoFish` など）は P-6 で消す（HY）。
- **注意**：`123-baseline.json` の `judge` は今の main（写真の板）の値。`hR`・L0 距離は作り直しで変わる（記録だけで判定ではない）。

# RESUME — dive（BLUE DEPTHS）引き継ぎメモ

## 修正バッチ4 F4-6 (90) 画面の上の文言の重なり（`muse/fix-toplane`、2026-11-29、**実装済み**）
- **何か**：(90)「何かのトリガーで画面の上に出る文言が、既にある他の文言に被ることが多い」。FD の案 A（上の列を JS で積む）を実装。判断は要確認事項 IR〜IR-3。**地形（`heightAt`）・セーブ形式は触っていない**。
- **上の列**：新設 `ui/topLane.ts` の `TopLane`＋定数 `TOPLANE`。対象は `#mission`・`#coach`・`#scene-banner`・`#map-found`・`#talk-mini`・`#toast`（優先度の順）。表示中の物だけを上から順に下端＋6px へ `style.top` で置く。再配置は MutationObserver（class・style・中身）＋ResizeObserver＋画面リサイズのときだけ。列の始まり：ボート画面は `.home-bar` の下端＋6px、縦画面（幅 560px 以下）は `#hud-tl` の下端＋6px、横画面は 10px＋safe-area（safe-area は測り用の要素で実測）。`styles.css` の `#app:has(...)` のずらし規則は全廃し、各要素の縦画面の `top` 個別指定も外した（幅などの指定は残置）。位置の変化は `transition: top 0.18s`。設計にあった `#help` は (114) で廃止済みのため対象なし（IR-1 に対象外の洗い出しあり）。
- **45% の扱い**：列（トースト込み）が画面の高さの 45% を超えるときは、トーストだけを「保留」（visibility:hidden＋`data-lane-hold`）にして空きを待つ。保留中は表示時間を数えない（IR-2）。
- **撮影の結果**：縦画面で列の下端が `#discover` の定位置（200px）より下がったら、列の下端＋6px へ下げる。収まったら inline の top を消して定位置に戻す（IR-1）。
- **トーストの待ち行列**：`Game.toast` を書き換え（`toastTimer` は廃止）。表示中＋待ち行列を持ち、1 件は最低 `TOPLANE.toastMin`（1.2 秒）、指定が長いときは指定どおり。`danger` は表示中を取り替えて割り込む（取り替えられた分は戻さない）。同じ文の連続は 1 つに（表示中なら数え直し、行列にあれば足さない）。待ち行列は最大 3 で古い物から捨てる。タップで閉じると次が出る。浮上の演出に入るときは全部消す（`clearToasts`）。
- **プローブ**：新規 `scripts/probe-fix4-toplane.cjs` **20/20 PASS**（縦 390×844 で依頼＋光景＋新しいマップ＋小型吹き出し＋トーストが重ならない・順序・始まりが HUD 下端＋6px・保留にならない／discover が列の下へ下がり空で定位置に戻る／横 844×390 で重ならず始まり 10px／小さい縦 360×640 でコーチ→小型吹き出し→トースト／待ち行列の順序・最低 1.2 秒・同じ文の統合・danger の割り込み・最大 3・出終わると消える／ページエラーなし）。位置の測定は transition/animation を切って最終位置で、トーストの時間は `updateToasts(dt)` を直接呼んで進める（ポーズ中でもループが実時間で進めるため、一連の操作は 1 回の evaluate で同期に終える作り）。初回実行は T7（discover の復帰）だけ FAIL：列が空でも「始まり＋gap」が定位置より下だと下げ判定になっていた TopLane 側の不具合と切り分け、下端は「置いた要素があるときだけ」持つよう直して再実行し全 PASS。撮影 `docs/screenshots/fix4-toplane-{portrait,landscape}.png`。回帰：`probe-fix4-questboard.cjs` **13/13 PASS**。`probe-fix4-f3.cjs` は夜明けの待ち（15 秒）で 3 回とも別の箇所が時間切れになったが、切り分けの結果、変更起因ではない：main（a9e0b1b）では同プローブが 22/22 PASS し、本ブランチでも C 節の流れ（しおさい亭で寝る→夜明け→朝のひとこと）だけを切り出した診断では、クリックから名目どおりの時間で正しい文の吹き出しが開くことを 2 回確認した。同プローブの夜明けは setTimeout の連鎖で、この VM ではコマもタイマーも大きく遅れる（プローブ自身の注記どおり）ため、15 秒の窓が負荷で割れたものと判断した。
- **次の一手**：親エージェント側で PR 化・マージ（push はこのブランチではしていない）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 F4-6」。残るバッチ4は F4-7（仕上げ）のみ。

## 追加依頼 (124)(125) 掲示板の説明と依頼の現場の吹き出し（`muse/fix-questboard`、2026-11-29、**実装済み**）
- **何か**：(124)「掲示板の説明多い。黄色い円が出る、くらいでいい」。 (125)「実際に黄色い円の中に入ったら、画面がちょっと止まって依頼者からメッセージが吹き出しで来てほしい。クリア時もお礼のメッセージが吹き出しで」。判断は要確認事項 HP〜HP-4。**地形（`heightAt`）・セーブ形式は触っていない**。
- **(124)**：`game/talks.ts` の `boardLines` を 3 段→2 段に。第 3 段「受けた依頼の場所は、潜ったときマップに金色の円で出る。」を落とし、第 2 段を「やってみたい依頼を受けてごらん。受けた依頼の場所には、黄色い円が出るよ。」にした（円の呼び方はユーザーの言葉に合わせて「黄色い円」）。話者（女将さん）・指す先・`boardSeen` フック・解放条件は従来どおり。掲示板パネル内の案内文は台本ではないので残した。
- **(125) 入り口**：`Game.checkQuestCut`（updateDiver の `missions.update`＋`questCheck` の直後）→ `questCut` 状態。tick で `updateDiver` の代わりに `updateQuestCut` を進める（ズームイン (116改) と同じ方式。エア・潜水時間・時計・依頼の残り時間は進まない）。発動は `activeQuest` のある依頼で `missions.active.inside`（現場の円の中）が初めて true になったとき。長さ `QUESTCUT.sec`＝2.6 秒、吹き出し 5 秒。潜水ごとに依頼 1 回（`questCutFor`、潜り始めに消去）。台本／小型吹き出しの表示中・攻撃直後（揺れ）・タコに掴まれている間は割り込まず、空いてから出す。浮上・潜水終了で打ち切り（`cancelQuestCut`）。
- **(125) お礼**：`completeQuest`（成功時にだけ呼ばれる）の末尾で、潜水中かつ台本の最中でなければ依頼者のお礼を小型吹き出しで出す。停止はしない。失敗・時間切れでは出ない。
- **文と話者**：文は `game/quests.ts` の `questArriveLine`／`questThanksLine`（種類＝依頼者と、対象の生き物名で変える。依頼は動的生成なので種類単位が粒度）。話者名は小型吹き出しに足した名前の上書き（`ui/talk.ts` の `MiniLine.name`）で依頼者名（漁協・町内会・観光客のダイバー・骨董屋・海洋研究所・月刊うみなか 編集部）を出し、顔は `gen` の似顔を流用。対象外：photo／survey（円がないのでお礼だけ）、海で自動発生する出来事（ウミガメ救出など）。
- **プローブ**：新規 `scripts/probe-fix4-questboard.cjs` **13/13 PASS**（台本 2 段・「黄色い円」だけ・女将さんのまま・円に入ると停止・停止中は潜水時間が進まない・町内会の吹き出しと文・ごみ拾いの達成・お礼の吹き出し・依頼の消去と達成数・ページエラーなし）。初回実行は B10〜B12（ごみ拾いの達成）が落ちたが、診断プローブで切り分け：拾う処理自体は正常で、この VM の低フレームレート（1 コマ数秒）に対してプローブの固定待ち 600ms が足りず、取れる前に次の場所へ移動していた。条件待ち（取れたことを待つ）に直して再実行し全 PASS。回帰：`scripts/probe-fix2-f5.cjs` は旧台本前提（「「受ける」」「金色の円」の待ち）だったので D を新仕様に書き換え、**27/27 PASS**（D1〜D3：掲示板を指す→「黄色い円」で受けるボタンを指す→実際に受けて boardIntro が畳まれる）。その他の節（shopOpen・tankUp・album・kitchen・bait・(114)・移行）も全 PASS、ページエラー 0。
- **次の一手**：親エージェント側で PR 化・マージ（push はこのブランチではしていない）。実機で見てほしい点は `ユーザ確認リスト.md` の「追加依頼 (124)(125)」。
## 追加依頼 (123) 写真の魚 30 種を手続きの立体モデルに：設計（`claude/upbeat-darwin-2wpjpg`、2026-11-29、**設計のみ・実装はまだ**）
- **何か**：(123)「写真の魚は全部、他の魚と同じように手続きの立体モデルに作り直してほしい」。対象は写真の板で描いている 30 種（サメ 4・ギンザメ・硬骨魚 25）。設計は `docs/DESIGN-123.md`、判断は要確認事項 HQ〜IA。**コード・`play.html` は変えていない**。
- **調べて分かったこと**：①30 種とも手続きの体の指定（体のプラン・`SHARK_SPEC`）と塗りをすでに持っていて、`buildMesh` が写真を先に選ぶので一度も使われていない（C-1 のアカシュモクザメと同じ）。②写真を外した一時ビルドの実測：単一 HTML 3,603 → 2,741KB、L0 1,586〜3,212・L1 272〜320（今の写真の板は 2,240 で L1 なし）。③撮影の判定（`findTarget`・`photoScore`）は体の形・`hR` を読まない（位置・向き・`a.s` だけ）。`probe-shapes` の前後の違い 7/90 は配置の乱数。④写真を外しただけでは、バショウカジキの剣・テングハギの角・マンボウの舵びれ・ギンザメの鞭の尾が出ない（`docs/screenshots/123-design-photo-vs-procedural.jpg`）。⑤**最新の `main` の `scripts/shot-species.cjs` に統合時の衝突の印が残っていて動かない**（HQ。P-0 で直す）。
- **手順**：P-0 下準備（衝突の印・`photoProfiles.ts` を 1 種 1 行に・参照の輪郭と色 `docs/ref/photo-outline-123.json`・プローブ `probe-123-outline.cjs`／`probe-123-judge.cjs`・基準値）→ P-1 サメ 5（`sharks.ts`）∥ P-2 部品 `life/fishParts.ts`＋バショウカジキ・テングハギ・マンボウ → P-3 タイ型 8 ∥ P-4 ハタ・ベラ型 7 ∥ P-5 回遊魚 7 → P-6 写真の仕組みの撤去。
- **注意**：新しい builder は作らない（HR）。サメの L0 は 3.2k で判定（HU、ツマグロ 3,036）。既存の図鑑の写真は撮り直さない（HX）。写真の仕組みは P-6 まで残す（HY）。`buildFish` を M-6 と同時に触らない（IA）。
- **次の一手**：P-0。

## 新機能 M-1 (109) ウミガメの固有の体（`claude/gracious-franklin-pk81ud`、2026-11-29、**実装済み**）
- **何か**：設計 `docs/DESIGN-106-109.md` §4.4 の M-1。ウミガメ 4 種（アオ `turtle`・アカ `akaumigame`・タイマイ `taimai`・オサガメ `osagame`）を専用の体 `buildSeaTurtle(spec)`（`life/turtles.ts` 新設、`models.ts` の旧 `buildTurtle` は削除）に置き換えた。判断は要確認事項 HL〜HO。**地形（`heightAt`）・セーブ形式・当たり判定・撮影の判定は変えていない**。
- **作ったもの**：断面の輪の列で作る甲羅＋腹甲の閉じた体（涙形・低いドーム・タイマイの縁の鋸歯・オサガメの縦の稜 7 本）、頭と首（種ごとのくちばし・首のしわ・目）、レンズ断面の翼形の前ひれ（`aFlap` は付け根 0→先 1）と舵形の後ひれ。種の指定は `TURTLE_SPEC`（id → `TurtleSpec`）。塗りの線は `paintTurtleMarks`（`creatures.ts` が `def.paint` の後に呼ぶ）。UV は旧と同じ割り当て。新しいシェーダ・泳ぎの型・テクスチャは足していない。
- **計測**（`probe-shapes`、前→後）：L0 748→アオ・アカ 1,416／タイマイ 1,848／オサガメ 2,184（上限 2,500／4,500）、L1 212→392（≤400）、生成 2ms→約 2.6ms。撮影の fit は前後で同じ（0.71/1/1。タイマイ 1/1/1）。`probe-phase8-baseline`（前後を同じ VM で取り直し）：サンゴ礁 101→101 呼び出し・308k→311k 三角形、他の地点も配置の乱数の揺れの範囲（予算の内側）。前後の写真は `docs/screenshots/m1-before-*`／`m1-after-*`（4 種×横・上・前・斜め）、計測の JSON は `m1-shapes-before.json`／`m1-shapes.json`。
- **直した既存の不具合**：`main` の `scripts/shot-species.cjs` に衝突マーカーが残っていて動かなかった（C-1 との統合のとき）。M-0 の版に戻した。使い方：`node scripts/shot-species.cjs turtle akaumigame --tag=m1-after`（`--artifact=` で変更前のビルドを指定）。
- **注意**：`probe-phase10` はチュートリアルの `noCurious` やウミガメ救助の項目が変更前から FAIL（RESUME の B-1 の項に既出。変更前のビルドでも同じ結果を確認）。
- **次の一手**：M-2（エイ `buildBatoid`・カレイ、`life/rays.ts`）。C-1・A-1・B-1 は別 PR で統合済みか確認のこと。実機で見てほしい点は `ユーザ確認リスト.md` の「新機能 M-1 (109)」。
## 新機能 M-2 (109) エイ・カレイ／ヒラメの固有の体（`claude/admiring-cerf-qrz9c0`、2026-11-29、**実装済み**）
- **何か**：設計 `docs/DESIGN-106-109.md` §4.4 の M-2。エイ 8 種（アカエイ・ヤッコエイ・オニイトマキエイ・マダラトビエイ・ガンギエイ・マダラエイ・ウシバナトビエイ・コウモリエイ）とカレイ・ヒラメ 2 種（ヒラメ・マガレイ）を専用の体 `buildBatoid(shape, spec, detail, size)`（`life/rays.ts` 新設、`models.ts` の `buildRay` を置き換え）に。判断は要確認事項 IB〜IB-6。**地形（`heightAt`）・セーブ形式・当たり判定は変えていない**。
- **作ったもの**：5 型（`BatoidType`）：トビエイ（突き出た丸い頭・とがって後ろへ反った翼・長い鞭の尾と棘・尾の根元の背びれ）／マンタ（前に広い頭・頭鰭 2 枚・とがった翼）／アカエイ型（丸い円盤・尾の棘・下の襞・背の小突起）／ガンギエイ（菱形・とがった吻・尾の背びれ 2 つ）／カレイ（縁を一周する背びれ・しりびれの膜、片側に寄った 2 つの目、尾びれの扇）。円盤は「輪郭×高さ×断面の冪」の 1 つの格子（上面・下面）、尾・ひれ・目などは小部品、全部を 1 つのジオメトリに。種の指定は `BATOID_SPEC`（id → 型・円さ・割れた吻・目の側・棘）。UV・`aFlap`・`aBend` は旧と同じ割り当て。`scripts/probe-shapes.cjs` は `kind: 'ray'` も専用の体として判定。
- **計測**（前→後）：L0 1,018〜1,170 → 1,087〜2,507（アカエイ 1,791・オニイトマキエイ 2,489・マダラトビエイ 2,477・マダラエイ 2,507・ヒラメ 1,663・マガレイ 1,087 ほか）、L1 234〜266 → 292〜325、生成 1.3〜2.5ms。`probe-shapes` 全項目 PASS（マガレイの撮影判定は変更前から出ない。ヤッコエイは配置の乱数で揺れる＝要確認事項 IB-6）。`probe-phase8-baseline`（前後）：サンゴ礁 99→97 呼び出し・311k→301k 三角形、岩場 60→61 呼び出し・83.5k→82.4k、沖・壁・ラグーンほか同等（生き物の描画呼び出しは増えず、配置の乱数の揺れの範囲）。単一 HTML 3,612KB。
- **前後の写真**：`docs/screenshots/m2-{before,after}-{stingray,manta,madaratobiei,gangiei,ushibanatobiei,yakkoei,flounder,magarei}-{side,top,front,oblique}.png`、計測 `m2-shapes.json`、基準 `m2-baseline-{before,after}.txt`。撮り方：`node scripts/shot-species.cjs stingray manta:wall madaratobiei:wall gangiei:cold ushibanatobiei:offshore yakkoei flounder magarei:cold --tag=m2-after --size=560x420 --dist=1.35`（場所の名前は `reef lagoon rocky wall offshore kelp ruins deep cold` のいずれか）。
- **注意**：①`main` に M-1 の RESUME・要確認事項（HL〜HO）・ユーザ確認リスト・トラッカーの追記が抜けていた（PR #103 のマージで落ちた）ので、この PR で戻した。②エイの寝ている砂地の配置は乱数で、`probe-shapes` の「出ない」が揺れる。
- **次の一手**：M-3（ウツボ・ウナギ・ウミヘビ・リボン型 `buildEel`、`life/eels.ts`）。実機で見てほしい点は `ユーザ確認リスト.md` の「新機能 M-2 (109)」。
## 追加依頼 (113) の追加指示：洞窟の奥にも本物の出口（`claude/practical-euler-nitaju`、2026-11-29、**実装済み**）
- **何か**：ユーザーの言葉「113は出口も出れるようにしてほしい。」(GU の「奥は岩でふさぐ」を覆した)。奥の部屋の先に出口を作り、洞内↔外を通り抜けられるようにした。判断は要確認事項 **HA〜HA-5**（HA に GU へのユーザーの回答と明記）。**`heightAt` を出口の範囲だけ変えた**（セーブ形式は触っていない）。
- **直したこと**：`world/layout.ts`：`CAVE_PATH` の末尾に 2 点（[-370.3,975.5,4.4]・[-385,985,3.9]）を足して通路を出口のたて穴まで延長。`CAVE_MAIN_N = 9`（床の深さ `t` の正規化はもとの点数のまま、延長部分は t=1 で止める＝もとの洞窟の床は不変）。`CAVE_EXIT`（たて穴：中心 (-385,985)・半径 8・底 -28）を `heightCore` に彫る（セノーテと同じ式）。口を `CaveMouthSpec`/`makeMouth` に一般化し、`CAVE_MOUTH`（入口）と `CAVE_EXIT_MOUTH`（出口）の 2 か所（`CAVE_MOUTHS`）に：`caveMouthPos/Arch/Frame` は省略可の引数、`caveMouthGLSL`（地形のアーチ切り抜き）と `caveMouthShade`（壁の暗さ）は両方。`caveRoofAt`・`caveClampRoofAt` に出口のたて穴を追加（入口側と同じ扱い。(99) の入口側は不変）。`world/flora.ts`：(113) の `ribPts`（帯を終点の先へ延ばしてふさぐ）を撤去し、通路の点 `pts` が出口まで続く。居場所・つらら（乱数を使う配置）は `mainPts`（もとの点）だけでこれまでと同じ並び、出口の通路のつららは別の乱数（7373）。口の枠（まぐさ・脇の岩）は `CAVE_MOUTHS` を回して 2 か所（入口分の乱数の並びは不変）。通路の暗さは入口側・出口側の両端から当てる（`max`）。`world/environment.ts`：海の雪の流れ `uMouth2` を足し、近いほうの口へ流す。
- **terrain-dump**（100,003 点、前後比較）：`heightAt` 45 点（x∈[-395,-361]・z∈[970,995]）、`surfaceTopAt`・`chartHeightAt` 各 35 点（x∈[-395,-376]・z∈[977,995]）が変化。それ以外は全点不変。
- **プローブ**：`scripts/probe-fix4-113b.cjs` **9/9 PASS**（洞内→出口→たて穴→外へ浮上／外→たて穴→口→奥の部屋／たて穴の縁を 16 方向×6 深さ×2 向きでまたぐ／入口側の出入り：いずれも 1 コマ 2m 以上跳ばない。最大 0.46m）。`probe-fix4-113.cjs`（奥の端へ押し続ける。出口を通り抜けるだけになった）3/3、`probe-fix4-f5-cave-exit.cjs`（(99)）4/4 PASS。撮影 `scripts/shot-cave-exit-door.cjs`（`docs/screenshots/fix4-113b-after-*`：奥の部屋から出口の通路・口・たて穴）、前後比較は `fix4-113-after-end-*`（(113) 最初の対応＝今回の前）と `fix4-113-exit-*`（今回）。
- **注意**：プローブで穴へ「入る」ときは、先に真下へ沈んでから進む（水平に進みながら沈むと壁に当たる。入口側のセノーテでも同じ。プローブの作りの問題で、ゲームの不具合ではない）。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「(113)」。

## 追加依頼 (115)(116改)(117) 写真スポット・光景の知らせ方（`muse/fix-spotzoom`、2026-11-29、**実装済み**）
- **何か**：(115) (104) の光の輪・光の柱を撤去。(116改) 近づいたらズームイン＋吹き出し（当初案の「ベストスポットへ移動して撮影イベント」はユーザーが差し替え）。(117) サンゴの根の写真スポットを削除。判断は要確認事項 GX〜GX-4。**地形（`heightAt`）・セーブ形式は触っていない**（既存セーブの移行 1 件のみ、下記）。
- **(115)**：`src/game/targetMarks.ts` を削除し、Game の保持・`scene.add`・毎フレームの更新・テストフック `targetMarks` を外した。照準を合わせたときの名前表示（`markLabel`）と、狙った生き物の名前への「特別な光景『◯◯』」の付記は残した。ミニマップと現場の円（F8）も残した。
- **(116改)**：`Game.checkSpotZoom`（潜水中 6 コマごと）→ `beginSpotZoom` → `updateSpotZoom`（浮上の演出と同じく tick で `updateDiver` の代わりに進める。エア・潜水時間・時計は演出中は進まない）。発動：未撮影のスポット（ポイント判明済み）／出現中の光景について、焦点・主役までの 3D 距離が 35m（`SPOTZOOM.dist`）以内。潜水ごとに各対象 1 回（`zoomShown`、潜り始めに消去）。チュートリアル中・台本／小型吹き出しの表示中・攻撃直後（揺れ）とタコに掴まれている間は出さない。演出は約 1.8 秒（寄る 0.45・保つ 0.9・戻る 0.45）、カメラ位置は動かさず向きを対象へ向けて視野を元の 0.45 倍に絞る。浮上が始まったら打ち切る。吹き出しは編集長で、文は対象ごとのデータ（`SpotDef.zoom`／`SCENES.zoom`、例「沈没船があるぞ」）。
- **(117)**：`spots.ts` から id 'reef' を削除。アルバムの一覧・撮影数は `SPOTS` から作るので自動で消える。既存セーブの `save.spots` に残る 'reef' は、読み込み時に存在しないスポット id を取り除く移行で掃除する（GX-4）。
- **プローブ**：新規 `scripts/probe-fix4-spotzoom.cjs` **13/13 PASS**（スポット一覧に reef がない・旧セーブの reef が読み込みで消える・targetMarks がない・遠くでは出ない・沈没船でズーム＋「沈没船があるぞ」＋視野が狭くなる・終わると視野が戻る・同じ対象に 2 回出ない・光景（ザトウクジラの親子）でもズーム＋吹き出し）。`scripts/probe-fix4-marks.cjs` は新仕様に書き換え **3/3 PASS**（輪・柱がないこと、照準の名前表示が残ること）。初回の spotzoom 実行は潜水開始の待ち（90 秒）が切れて落ちたが、この VM の移動演出が実時間で約 40 秒かかるための待ち不足と切り分け、待ちを 240 秒に延ばして再実行し全 PASS。
- **次の一手**：親エージェント側で PR 化・マージ（push はこのブランチではしていない）。実機で見てほしい点は `ユーザ確認リスト.md` の「追加依頼 (115)(116改)(117)」。

## 追加依頼 (122) マッコウクジラの光景を夜限定に（`muse/fix-122`、2026-11-29、**実装済み**）
- **何か**：(122)「マッコウクジラ寝てるのって夜だよね」。光景 whalesleep を昼の光景から夜限定に変えた。判断は要確認事項 GZ。**地形（`heightAt`）・セーブ形式は触っていない**。
- **直したこと**：`game/story.ts`：whalesleep に `night: true` を追加（抽選と章の出現は既存の夜判定に従う）。ヒント「沖の大海原・昼」→「沖の大海原・夜」、note の「昼のことだ」→「夜のことだ」。`game/journals.ts`：古い手記の「昼のことだ。」→「夜のことだ。」。desc・pay・chance・出現場所（dropoff）は変更なし。
- **影響**：第5章「眠る巨人」は夜のドロップオフで達成するようになる。(78) の運の光景の抽選の解放（whalesleep 撮影）も夜の潜水が前提になる。
- **検証**：ビルド通過。生成した play.html に `night: true` と「沖の大海原・夜」が whalesleep の定義に含まれることを確認。夜限定の仕組み自体は既存の夜の光景（mantanight 等）と同じ判定を使う。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「追加依頼 (122)」。


## (113) 水中洞窟の出口（`claude/fix4-caveexit`、2026-11-29、**実装済み**）。※ 奥の「岩でふさぐ」は上の追加指示で出口に置き換え済み
- **何か**：(113)「水中洞窟の出口がバグる。出口を、入り口と同様の地形にしておく。」(99) は天井判定の修正（PR #85）。こちらは出口側の見た目の地形。判断は要確認事項 GU。**`heightAt`・当たり判定・セーブ形式は触っていない**（`terrain-dump` 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` 全点不変）。
- **原因（撮影で確認）**：洞窟の通路の反対側＝奥の部屋（`CAVE_PATH` の終点 -362,970）で、見た目の帯（`flora.ts` の洞内の床・壁の帯と天井の帯）が終点の点でぶつ切れだった。地形メッシュは洞窟の溝を彫らない（F3-8）ので、終点の先は岩がなく、水のまま抜けて見えていた（天井の当たり判定は効いているので行けない）。セノーテ側の口（入り口）は F3-8 でアーチ・まぐさ・暗さ・流れを入れた所で、洞内から見ても問題なし。
- **直したこと**：`flora.ts`：帯用の `ribPts`（`pts` ＋終点の先へ 13 点・10.4m）を足し、洞内の帯と天井の帯だけに使った（`pts` 自体＝生き物の居場所・つらら・ガイド線は変更なし）。終点の先は heightAt に沿って岩の壁が立ち上がる。
- **プローブ**：`scripts/probe-fix4-113.cjs`（奥の端へ押し続けても 1 コマ 2m 以上跳ばない。heightAt 不変は terrain-dump で確認、出口の経路は probe-fix4-f5-cave-exit.cjs）と、撮影 `scripts/shot-cave-exit.cjs`（`docs/screenshots/fix4-113-*`）。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「(113)」。


## 新機能 A-1 (106) 獲物を運ぶ間はどのサメも襲う（`claude/impl-a1-shark`、2026-11-29、**実装済み**）
- **何か**：設計 `docs/DESIGN-106-109.md` §1 のとおり。判断は要確認事項 GB〜GH（設計どおり）と GR-1〜4（実装で足した）。**地形（`heightAt`）・セーブ形式は触っていない**（`talked` に `carryShark` の印だけ）。
- **直したこと**：`life/species.ts`：`SpeciesDef.carryAggro`・`CARRY_SHARK`（式の定数・除外 id・プランクトン食・上限 2・段の境界 3.5m）・`applyCarryAggro()`（対象 23 種に自動で付ける）、`SHARKISH` をここへ移して export。`life/creatures.ts`：`carrying`／`setCarrying()`（false→true で `cAggro` を 1 回抽選）・`aggroOf()`・`carryOn()`（stage の種は対象外）・`carryBusy`（同時 2 頭）・攻撃の分岐を `aggroOf` で読む・`bloodIn` 対応・`static`／`crevice` の個体も攻撃中は泳ぐ処理へ・イベントに `carry`。`game/fishing.ts`：`repelTier(def, carrying)`。`game/Game.ts`：`carryAggroOn()`（毎フレームと突いた瞬間）・`carryTip()`（初回の吹き出し）・文言（警告・プランクトン食の体当たり）・`repelInfo`／`repelling` を `aggroOf` で読む。
- **プローブ**：新規 `scripts/probe-106.cjs`（36 項目）。回帰：`probe-phase11`・`probe-phase11-final`・`probe-fix3-f7`（結果は PR の報告）。
- **次の一手**：B-1（107）・C-1（108）。実機で見てほしい点は `ユーザ確認リスト.md` の「新機能 A-1 (106)」。

## 新機能 M-0 (109) 共通の道具（`claude/impl-m0-tools`、2026-11-29、**実装済み**）
- **何か**：設計 `docs/DESIGN-106-109.md` §4.4 の M-0。以後の M-1〜M-8（種群ごとの固有の体）の前提になる撮影・計測・共通部品の整備。判断は要確認事項 GV・GW。**生き物の見た目・地形（`heightAt`）・セーブ形式は変えていない**。
- **作ったもの**：①`Game.ts` のテストフック `showcaseView(id, az, el, dist, fresh)`（個体を開けた水中の 1 点に固定して向きは +z、カメラを周りに回す。az 0＝右側・90＝正面・180＝左側・−90＝後ろ、el＋で上から。真上・真下は頭が画面の上）と `hudVisible(v)`。既存の `showcase` は変えていない。②`scripts/shot-species.cjs`（横・上・前・斜め下の 4 方向、HUD なし。`id[:place]`、`--tag`・`--out`・`--views`・`--dist`）。③`scripts/probe-shapes.cjs`（L0／L1 三角形・生成時間・撮影の frac／fit を表と JSON に。専用の体だけ L0 上限＝0.4m 未満 1500／1.5m 未満 2500／以上 4500・L1 ≤ 400 かつ ≤ L0/2 を判定）。④共通部 `scripts/lib-shapes.cjs`（起動・種の出る場所の探索）。⑤`src/life/bodykit.ts`（`mammals.ts` の `tube`・`limb`・`capK`・`surfX`・`angles`・`sstep`・`pchip`・`clamp01`・`setUV`・`finishParts`・`eyeCap`・`MAM_PATCH` の再輸出のみ）。⑥予算の基準値 `docs/screenshots/m0-baseline.json`（`probe-phase8-baseline`：サンゴ礁 97 呼び出し・300k 三角形（生き物 10.5k）、岩場 64・89k、沖 11・7k ほか全 8 地点）。
- **使い方**：`npm run artifact` のあと、変更前の artifact を別に残し `node scripts/shot-species.cjs turtle:lagoon --tag=m1-before`、変更後に `--tag=m1-after`。計測は `node scripts/probe-shapes.cjs turtle:lagoon --out=docs/screenshots/m1-shapes.json`。
- **注意**：①`bluehole` へ移るとページ側で `isReady` の例外が出る（既存。この手順とは無関係）ので自動探索には入れていない。②生成時間 8ms は目安で、既存のサメ（イタチザメ 11ms）も超えるため WARN 表示（`--strict-ms` で FAIL）。③ウミガメの id は `turtle`（アオ）・`akaumigame` ほか。
- **次の一手**：M-1（ウミガメ `buildSeaTurtle`、`life/turtles.ts`）。C-1（108）・A-1（106）・B-1（107）は独立で未着手。実機で見てほしい点は `ユーザ確認リスト.md` の「新機能 M-0 (109)」（見た目は変わらないことの確認）。

## 新規依頼 (107) B-1 エラブウミヘビの接近（`claude/impl-b1-krait`、2026-11-29、**実装済み**）
- **何か**：設計 `docs/DESIGN-106-109.md` の B-1。判断は要確認事項 GI・GJ・GJ-1。**地形（`heightAt`）・セーブ形式は触っていない**。
- **直したこと**：`life/creatures.ts` に `APPROACH`（10m・10 秒・20m・90 秒・横 0.8m …）。`curiousStep` に数値の組 `C` と `baited` を渡せるようにし（`CURIOUS` と既定の動きは不変）、`def.approach`（`species.ts` の型、`species3.ts` のエラブウミヘビに `approach: {}`）の種は `{...CURIOUS, ...APPROACH, ...def.approach}` で動く。追従中は群れの速さの下限・体の追いつきの強さ・ゆらぎ停止・`collideBig` 除外。イベント `approach` で `Game.ts` が 1 ダイブ 1 回のトースト（`approachToldOnDive`）。テストフック `approachConsts()`。
- **設計との差**：追従中の速さの下限を 0.9→2.0m/s（GJ-1。0.9 では顔の前に着く前に離れる時間になる）。
- **プローブ**：新規 `scripts/probe-107.cjs`（`dist/play.html`、15/15）。イルカの 30 秒は `probe-phase10` の (4) が、チュートリアルの `noCurious` のまま（既存）だと FAIL する（ウミガメ救助の項目も既存の FAIL）ので、`g.creatures.noCurious = false` にして実行して PASS を確認。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「新規依頼 (107)」。残りの手順は A-1（106）・C-1（108）・M-0〜。

## 修正バッチ4 F4-105（`claude/fix4-ground`、2026-11-29、**実装済み**）
- **何か**：(105) ナマコ・ウニが岩や地面にめり込む。判断は要確認事項 GY-1〜3。**地形（`heightAt`）・セーブ形式は触っていない**。
- **原因**：Playwright で計測して確認。足元の高さ `surfaceFootAt` が足の下 5 点の**最小値**で、斜面・岩の縁では中心と高い側が表面の下に沈んでいた（変更前：ウニ・ナマコの約 9 割が 0.1〜0.5m 埋没、最大 1.4m）。モデルの原点はほぼ底面（ウニ -0.03s、ナマコ +0.02s）で、ずれはなかった。遠方の這うナマコは、最初に動かされるまで配置時の高さ（地形のみ）のままだった。
- **直したこと**：`world/surface.ts` に `surfaceRestAt`（中心＋輪＋向きの線の surfaceAt の最大値）。`life/creatures.ts` の `restY`（`inv` は最大値）・`crawlY`（体の向き q の前方で、向き 0.15rad か 10cm で置き直し）・配置時（spawn／relocate）にも這う底生を `restY` で置く。`game/missions.ts` のウニ漁の依頼用ウニも `surfaceRestAt`＋0.03。範囲：図鑑のウニ・ナマコ全種、ヒトデ・貝などの `inv`、這う底生。
- **プローブ**：新規 `scripts/probe-fix4-f105.cjs`（14 項目：5 エリアで沈み・浮きなし、依頼用ウニ）。回帰：`probe-fix2-f11` 15/15、`probe-fix3-f7` 19/19、`probe-fix2-f7`（PR の報告）。
- **注意**：遠方（約 40m 超）の這うナマコは、近づくまで動かされないので、probe は 40m 以内で見る。撮影の前後比較は `docs/screenshots/fix4-105-before/after-manamako.png`（修正前は地面の下で見えない）。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 F4-105」。
## 追加依頼 (114) 潜水中の操作説明の廃止（`muse/fix-noopsguide`、2026-11-29、**実装済み**）
- **何か**：ユーザーの言葉「チュートリアル以外でも潜ったときの操作説明出ることあるけどいらない。」チュートリアルの潜水（tutDive）以外の潜水中に表示される「操作説明」（操作方法の案内）をすべて出さないようにした。判断は要確認事項 GS。**地形（`heightAt`）・セーブ形式は触っていない**。
- **洗い出して止めたもの（操作説明）**：
  1. 潜水開始 1.8 秒後に出る道具の使い方の小型吹き出し群（旧 `ITEM_TIPS`：spear／torch／light／float／scooter／sonar／macro／wide／speargun／shield／compass／oldreg／goldfins）。`talks.ts` の `ITEM_TIPS`・`ITEM_ORDER` と `Game.itemTip`・`itemTips` を削除。
  2. 初めてのウニ漁のときに潜水中へ出る小型吹き出し（旧 `itemTip('urchin')`、Game の tick の呼び出しを削除）。
  3. 宝箱で道具を入手した 5.4 秒後に出る、その道具の使い方の小型吹き出し（呼び出しを削除）。
  4. 潜水開始時に一度だけ自動で出る操作の一覧 `#help`（ドラッグで移動・視点・▲▼・📷・銛ボタンの表）。要素（index.html）・CSS・自動表示・クリック処理を削除。手動で開く入口は元々なかった（GT-2）。
  5. ウミガメ救助の初回チュートリアル 3 段（旧 `rescueTip`：円の中にいる→ナイフのボタンをタップ→ついてくる）。`missions.ts` の呼び出し 3 か所と `Game.rescueTip`・`turtleTut` を削除し、`turtleHow` の印も付かなくなった。
- **残したもの（操作説明ではない、の判断つき）**：チュートリアルの潜水のコーチ `#coach`（ユーザーの指定どおり）。ボート／しおさい亭の F5 台本（shopOpen・tankUp・board・album・kitchen・bait・deepChart・nightRest・noLight・repHow＝潜水中ではない）。光景の手がかり・スポットの「見どころが近い…」・光景の告知（光景／クエストの情報）。撮影の失敗などのフィードバックと章の助言（自分の行動への反応）。依頼の説明・目的のトースト（ウニ漁の到着トースト＝目的＋点数＋毒針の危険警告、救助の距離の案内と「ナイフで網を切ろう」＝進行中の依頼の案内、GT-1）。ウミガメの［助ける］［今はやめる］の選択（イベントの対話）。手記を拾ったときの小型吹き出し（物語の情報）。危険の警告（サメ・エアなど）すべて。
- **移行**：`loadSave` の移行は従来どおり `item:<id>` の印を付ける（`ITEM_TIP_IDS`＝旧 `ITEM_TIPS` のキー一覧だけを残した）。表示には使われないので無害で、F5 の他の台本の使用済み判定を変えないため（GT-3）。既存セーブで印が立っていても不具合は出ない。
- **プローブ**：新規 `scripts/probe-114.cjs`（通常の潜水で操作説明が出ない・印も付かない・`#help` がない／初めてのウニ漁でも出ない／チュートリアルの潜水ではコーチが出る）8/8。書き換え：`probe-fix2-f5` の H 節（新仕様）27/27、`probe-fix2-f7` の C5、`probe-fix2-f8` の D7〜D10、`probe-fix3-f5` の B 節（B3・B6・B7 が (114) の確認）。この VM のヘッドレス Chromium が極端に遅い時間帯で、変更範囲外の待ち時間・フレーム依存の項目が落ちた（f7 の 9 件は main でも同じく FAIL＝環境要因と切り分け済み。f8 の D7〜D10 は［助ける］後の開始待ちが main でも 20 秒で切れて到達できず、未検証。D2 の失敗は「断った印が次の tick で立つ」レースと計測で確認済み）。
- **次の一手**：親エージェント側で PR 化・マージ（push はこのブランチではしていない）。実機で見てほしい点は `ユーザ確認リスト.md` の「追加依頼 (114)」。
## (111)(112)(118)〜(121) フグ試験の文言と教本（`muse/fix4-fugu3`、2026-11-29、**実装済み**）
- **何か**：(111) 教本の注記削除、(112) 腕前の説明を取得したときに添える（→ (120) で取り消し）、(118) 実技の説明文の打ち切り、(119) 飛ぶ文字の演出の削除、(120) 結果画面は点数と結果だけ、(121) 教本を文章形式に。判断は要確認事項 GS・GS-1・GS-2。**地形（`heightAt`）・セーブ形式は触っていない**。
- **直したこと**：`kitchenGames.ts`：教本（学科）の注記（`mg-note`）を丸ごと削除し、教本全体を `.fg-prose` の文章形式に書き換え（学科＝毒の知識 4 段落、実技＝図の番号で部位を指す 2 段落。部位の毒の有無の対応は不変）。実技の説明文は「はじけ（スワイプか、下のボタン）」までで打ち切り、それ以降（か所数・秒数・得点・0点の説明）を削除。実技で部位を弾いたときに文字が飛ぶ演出（`#fg-chip` の要素と処理、`.fg-chip` の CSS）を削除（「よし」のポップと判定の音は残した）。`kitchen.ts`：合否の結果画面から感想文（note）・注文が届いた知らせ・残り秒・不合格の理由文・再受験の案内を外し、合否＋`fuguBreakdown` の数字＋免許カード（腕前の表示）だけにした。ふぐ料理の注文が届く処理そのものは不変。
- **プローブ**：`scripts/probe-fix3-f9.cjs` の期待値を新仕様に書き換え（A3b・A3c・A4・B2b・B3b・C2・C3b・C5）。この VM では本物のプローブがクリックとスクリーンショットの待ちで落ちるため、検証用にその 2 点だけを置き換えた写しで実行し **27/28 PASS**。唯一の FAIL は C9（ゆっくり合格で「上」）：仕分けの操作に実時間がかかり制限時間内に終わらず「並」になったもので、腕前の境界そのものは D1（`fuguGradeOf` の境界）で PASS。変更範囲外の環境要因。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「(111)(118)〜(121) フグ試験の文言と教本」。
## 修正バッチ4 F4-3（`claude/fix4-f3`、2026-11-29、**実装済み**）
- **何か**：(87)(88)。設計は `docs/FIX-BATCH-4-DESIGN.md` の F4-3、判断は要確認事項 FC・FC-1。**地形（`heightAt`）・セーブ形式は触っていない**。
- **(87)** `ui/transit.ts` の `DAWN.talkDelay = 0.7`。`Game.playDawn`：演出が終わってから `talkDelay` 待ち、そのあと `dawning=false`・`dawnDone` を解決（待つ間は `dawning` のままなので他の吹き出しは割り込まない）。台本フック `afterDawn`（`playTalk` の hooks）：`dawnDone` を待つ（無ければ `talkDelay` だけ待つ）。`NIGHT_REST` の最後の段は `pre: 'afterDawn'`。`ui/talk.ts` の `next()` は `pre` を待つ間、枠を隠す。
- **(88)** `talks.ts` の `NIGHT_OKAMI` と `Game.nextTalk` の該当行・`renderStory` の古いコメントを削除（旧セーブの `talked.nightOkami` は無害）。`talks.ts` に `NIGHT_NO_LIGHT`（全文）。`Game.startDive` の夜ブロックはトーストをやめ、`talk.showMini('okami', NIGHT_NO_LIGHT, 3.5, '#open-kitchen')`（表示中は出し直さない）。
- **プローブ**：新規 `scripts/probe-fix4-f3.cjs`。`probe-fix3-f3.cjs` の A 節（nightOkami）を「出ないこと」に書き換え。回帰の結果は PR の報告を参照。
- **次の一手**：F4-5（海図ゲート）→ F4-6（上の文言の重なり。ボート画面の小型吹き出し位置はそこで整える）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 F4-3」。

## 新規依頼 (108) C-1（`claude/impl-c1-hammer`、2026-11-29、**実装済み**）
- **何か**：アカシュモクザメを写真なしの手続きの体で作り直し。設計は `docs/DESIGN-106-109.md` §3、判断は要確認事項 GK・GK-1〜4。**地形（`heightAt`）・セーブ形式は触っていない**。
- **直したこと**：`hammerhead.webp`・`photoProfiles.ts` の行・picks・CREDITS の行を削除（写真 31→30 種）。`sharks.ts`：頭翼の板を作り直し（`plate` に `edgePow`・`plateHalf`、UV は上面＝背・下面＝腹）、`SharkSpec.tipOnly`。`paint.ts`：`tipOnly` を見て背びれ・尾びれの先を塗らない。`species.ts`：ひれ・色の調整。L0 3,228・L1 348、撮影の判定は前後同じ。
- **道具**：新規 `scripts/shot-species.cjs`（4 方向の撮影。(109) M-0 はこれを引き継ぐ）。前後の写真は `docs/screenshots/108-hammerhead-{before,after}-{side,top,front,below}.png`。
- **省いたもの**：鼻孔の溝の線（GK-2）。胸びれの上面も先が黒い（GK-3）。
- **次の一手**：A-1（106）・B-1（107）・M-0（109）。実機で見てほしい点は `ユーザ確認リスト.md` の「新規依頼 (108) C-1」。

## 不具合 110（`claude/fix4-bug110`、2026-11-29、**実装済み**）
- **何か**：潜水中の編集長の小型吹き出しの「スキップ ▶▶」を押すと図鑑が開く。判断は要確認事項 GR。**地形（`heightAt`）・セーブ形式は触っていない**。
- **原因（Playwright の実タッチで再現）**：`ui/talk.ts` のスキップは、マルチタッチ対策（F3-5）で `pointerup` の時点で吹き出しを消していた。消えた後にブラウザが出す互換の `click` は、指を離した位置の「下にある要素」に落ちる。縦向きでは吹き出し（top 118px〜）のスキップの右側が HUD の図鑑ボタン（`#dex-chip`）と重なるため、そこを押すと図鑑が開いた（390x844・360x640 で再現。横向きは重ならない）。
- **直したこと**：`ui/talk.ts` のみ。スキップの `pointerup` で押した位置と時刻を覚え、`TALK.swallowMs`（600ms）以内・`TALK.swallowPx`（48px）以内に来る次の `click` を `document` の捕捉フェーズで止める（`stopPropagation`＋`preventDefault`）。`pointerup` で閉じる動作は残した。本文タップで次の段へ・最後で閉じる、図鑑ボタン自体の開閉は変えていない。
- **プローブ**：新規 `scripts/probe-fix4-bug110.cjs`（`dist/play.html` を指定。`artifact.html` は viewport 指定がなく 980px 幅で描くのでタッチの位置が合わない）。スキップと図鑑ボタンの重なりの中心を実タッチで押し、図鑑が開かないこと・本文タップで進む／閉じること・図鑑ボタンが開くことを縦横 6 サイズで確認（修正前は重なる 2 サイズで FAIL、修正後は全 PASS）。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「不具合 110」。
## 新機能 S-1 (98) ブイの撤去（`claude/surface-s1`、2026-11-29、**実装済み**）
- **何か**：設計 `docs/SURFACE-AND-TITLE-DESIGN.md` の S-1、判断は要確認事項 FW（暫定どおり採用）。**地形（`heightAt`）・セーブ形式は触っていない**。
- **直したこと**：`src/world/flora.ts` のブイのループ（球・ロープ・重りと当たり判定）を削除し、未使用になった `DIVE_POINTS` の import も外した。ブイを指す案内文・吹き出しは `src` にもなかった。`DIVE_POINTS`・地図のオレンジの点・錨は残した。
- **プローブ**：新規 `scripts/probe-surface-s1.cjs`（`PROBE_OLD=<旧 artifact>` を渡すと旧との比較：オレンジの面 11→0・ブイの球 11→0・当たり判定 17241→17211・`heightAt` と `DIVE_POINTS` が同一）7/7。回帰：`probe-fix4-spots`・`probe-fix2-f8`・`probe-fix4-f4`。
- **次の一手**：S-2（タイトル画面）／S-3（`DivePoint`→`DiveSite`）。実機で見てほしい点は `ユーザ確認リスト.md` の「新機能 S-1 (98)」。

## 修正バッチ4 (104)（`claude/fix4-spots` の続き、2026-11-29、**実装済み**）
- **何か**：(104) 写真スポットの被写体・光景の主役の目印。判断は要確認事項 FY・FY-1〜5。**地形・セーブ形式・ID は触っていない**。(103) の PR #82 は先にマージ済みなので、同じブランチの続きとして新しい PR。
- **直したこと**：新規 `game/targetMarks.ts`（`MARK`・`TargetMarks`：光の輪のスプライトと光の柱）。`Game.ts`：`updateTargetMarks()`（tick で毎コマ。ヒント済みの未撮影スポットの焦点・気配済みの光景の主役・産卵の柱）、`markLabel()`（レチクルにスポット名／粒子の光景名）、生き物の名前の行に「特別な光景『◯◯』」。テストフック `targetMarks()`・`markLabel()`。
- **プローブ**：新規 `scripts/probe-fix4-marks.cjs`（9 項目）。回帰は PR の報告。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 (104)」。

## 修正バッチ4 F4-5（`claude/fix4-f5`、2026-11-29、**実装済み**）
- **何か**：(81)(99)。設計は `docs/FIX-BATCH-4-DESIGN.md` の F4-5、判断は要確認事項 EZ・FG-1〜4。**地形（`heightAt`）・セーブ形式は触っていない**。
- **(81)**：`ui/minimap.ts` の `refreshFog`・`view` を削除（地図は常に `chart`）。`life/creatures.ts` に `gate: { zone, inside }`（潜る前に Game が設定）と `gated()`。`reshuffle`・遠い群れの再配置・`nightFall`・`relocate` の置き先でゲートの内側を出さない／選ばない。`Game.ts` の `gateBlocked(x, z, w0 = GATE.edge)`（`GATE.soft` の版を `inside` に使う）。`layout.ts` の `GATE.text` →「海流が強くて、この先へは行けない」。
- **(99)**：原因は天井の判定（`Game.ts` の天井の帯）がセノーテの穴の斜面（通路から外れた所）にも効き、1 コマで最大 16m 水深 1.8m へ飛ばしていたこと。`layout.ts` に `caveClampRoofAt` を足して Game の天井の判定だけが使う（`caveRoofAt` は不変＝置き物は同じ）。さらに、天井の中へ横から入ったときは押し出さず前の位置へ戻す（壁）。
- **プローブ**：新規 `scripts/probe-fix4-f5.cjs`（A 海図なし／B 海図あり／C 中から潜り始め／D 地図）、`scripts/probe-fix4-f5-cave-exit.cjs`（`updateDiver` を固定 dt で直接回す再現＝描画が遅くても決まった結果。変更前は 42 件で最大 16.2m 跳んだ）。旧プローブ `probe-fix2-f6`・`probe-fix2-f6-ui` の霧・文言の項目を書き換え。回帰の結果は PR の報告を参照。
- **次の一手**：F4-6（画面の上の文言が重ならないように）。F4-1〜F4-3 が並行で進んでいる場合は、RESUME・トラッカー・確認リストの競合を取り込んでからマージ。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 F4-5」。

## 新規依頼 (106)〜(109) の設計（`claude/design-106-109`、2026-11-29、**設計のみ・実装はまだ**）
- **何か**：(106) 獲物を運んでいる間はどのサメも襲う／(107) エラブウミヘビが約 10 秒近寄る／(108) アカシュモクザメを写真なしで作り直す／(109) 種群ごとの固有の体。設計は `docs/DESIGN-106-109.md`、判断は要確認事項 GB〜GQ。**コード・`play.html` は変えていない**。
- **調べて分かったこと**：①攻撃の流れは `creatures.ts` 2021 行〜（警告→周回→突進→命中／シールド→退く）で、運搬中は `Game.diveCatch.length > 0`。②好奇心は `curiousStep`（群れ単位）で `CURIOUS` は全種共通の定数。`def.curious` は餌・置き場所にも効く。③**アカシュモクザメは写真テクスチャで描かれていて、`sharks.ts` の hammer 頭は一度も使われていない**（`buildMesh` が写真を先に選ぶ）。違和感の原因は斜め下からの写真を板にしたこと（横から頭翼が前へ突き出た棒、上・前からは薄い板）。`probe-fix2-f12b` ONLY=hammerhead で撮影して確認。④全 655 種の棚卸し（`play.html` から定義を読み出し）：魚 488（写真 31・サメの専用 20・哺乳類 14）、無脊椎の inv 66、ウミウシ 27（1 つの形）、甲殻類 27（1 関数 3 旗）、クラゲ 17、エイ・カレイ 10、イカ 7、タコ 7、ウミガメ 4。
- **手順**：A-1（106）・B-1（107）・C-1（108）は独立。(109) は M-0（撮影と計測の道具）→ M-1 ウミガメ → M-2 エイ・カレイ → M-3 ウツボ・ウナギ・ウミヘビ → M-4 甲殻類 → M-5 イカ・タコ → M-6 特別な形の魚 → M-7 ウミウシ → M-8 クラゲ型と残り。おすすめは C-1 → A-1 → B-1 → M-0〜。
- **注意**：(106) の追い払いの段は既存の CL（手銛ではサメに効かない）に合わせた（GG）。(107) はエラブウミヘビに `curious: true` を付けず、新しい欄 `approach` で数値だけ上書きする（GI）。(109) は 1 種＝1 InstancedMesh・L0／L1 の三角形の上限・新しいシェーダ 0 を守る（GN）。`showcase` のテストフックは視線の先に置くだけで撮影に向かない（M-0 で `showcaseView` を足す）。
- **次の一手**：C-1 か A-1 から実装。

## 修正バッチ4 追修正：ふぐ試験（`claude/fix4-fugu2`、2026-11-29、**実装済み**）
- **何か**：(100)(101)(102)（トラッカー (64) の追修正）。判断は要確認事項 EE-7〜10。**地形・セーブ形式は触っていない**（`fuguGrade` は従来どおり）。
- **直したこと**：`fishing.ts`：`FUGU_EXAM` から `quizMiss` を外し `quizPt:10・partPt:6・timePt:22・passScore:70・gradeMult{top1.5,good1.25,ok1}` を追加、`fuguScore`（合計点）・`fuguMult`、`marketPrice` に腕前の引数。`kitchenGames.ts`：教本から試験の進め方・皿／缶の表記を削除（毒なし／毒あり）、`runFuguExam` は足切りをやめ最後まで進めて合計点で判定、`fuguBreakdown`（結果の内訳）。`kitchen.ts`：説明文・免許の欄に「腕前が高いほど売値・注文報酬が上がる」、`rewardOf`（ふぐ注文の報酬に倍率）、売値・朝の市場卸しに腕前。テストフック `fuguScore`・`fuguMarket`。
- **プローブ**：新規 `scripts/probe-fix4-fugu2.cjs`（合計点の境界 68/69/70、倍率、注文報酬、教本と欄の文言、UI の内訳）。`probe-fix3-f9.cjs` の合否の期待値を新方式に書き換え。
- **次の一手**：実機で配点・合格ラインの感触を確認（`ユーザ確認リスト.md` の「修正バッチ4 追修正」）。

## 修正バッチ4 (103)（`claude/fix4-spots`、2026-11-29、**実装済み**）
- **何か**：(103) 写真スポット・光景をエントリーから 40m 以上離す。判断は要確認事項 GA・GA-1〜6。**地形（`heightAt`）・セーブ形式・ID は触っていない**。
- **直したこと**：`game/spots.ts` に `SPOT_MIN_FROM_ENTRY = 40`。`SPOTS` の `lagoon` (-14,95)・`reef` (15,250)・`cenote` は円の中心だけ洞窟の通路の奥 (-304,884) に移し、焦点 `fx/fz` は穴のまま。`game/scenes.ts` の `SCENE_AT.spawning` を (-100,240) に、運の光景の置き場所を 40〜65m に。テストフック `spots()` に `cx/cz/point`、`sceneFixed()` を追加（足しただけ）。
- **プローブ**：新規 `scripts/probe-fix4-spots.cjs`（全 13 スポット・固定の光景 4 つが 40m 以上、ID 不変、移動先の地形、運の光景 1800 個の最短距離、実際に撮れるか）。`probe-fix2-f8` はラグーン座標を前提にしていた 2 か所（A7・A9 のテレポート先）を新座標に合わせた。回帰：`probe-fix2-f8` 54/54・`probe-fix4-f4` 8/8・`probe-phase9` 84/84。`probe-fix2-f6` は既存の 2 FAIL（依頼の置き場所。(103) と無関係）。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 (103)」。セノーテは通路の奥から振り返って撮る形（GA-3）。

## 修正バッチ4 (94)（`claude/fix4-boat`、2026-11-29、**実装済み**）
- **何か**：(94)。エリア移動の演出（F3-6）のボートの見た目。判断は要確認事項 FX。**地形・セーブ形式は触っていない**。
- **原因（Playwright で撮影して確認）**：ボートは 3D ではなく海図の 2D キャンバス描画。長さ約 22px の白いペンタゴン 1 つで家のマークに見えた。影・舳先波がなく、航跡は点の散らばり、走った跡の太い白線がペンの線に見えた。
- **直したこと**：`ui/minimap.ts` の `drawRouteFrame` のみ。クルーザーの上面図（船体・赤いふちどり・甲板・キャビン・窓・橙の印）を 1.5 倍で、影・舳先のしぶき・V字に開く泡の航跡・ゆるいロール。走った跡は細く淡く。毎コマ増える描画は図形の数十個。撮影用 `scripts/shot-boat.cjs`（`docs/screenshots/fix4-boat-before.png`・`-after.png`）。
- **プローブ**：回帰 `probe-fix3-f6`・`probe-fix2-f8`・`probe-fix3-f5`（結果は PR の報告）。
- **次の一手**：実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 (94)」。

## 修正バッチ4 F4-4（`claude/fix4-f4`、2026-11-29、**実装済み**）
- **何か**：(78)。設計は `docs/FIX-BATCH-4-DESIGN.md` の F4-4、判断は要確認事項 EX。**地形・セーブ形式は触っていない**。
- **直したこと**：`Game.ts` の `beginDive`：運の光景の抽選は `save.scenes.whalesleep` があるときだけ（章の光景は従来どおり。写真スポット・宝箱の手記は対象外。旧セーブで撮った光景は消さない）。`story.ts` に `Chapter.afterPraise`（第 5 章のみ）、`talks.ts` の `praiseLines` が褒め言葉の後・「受け取る」の前に足す。`albumLines` の 1 段目を「マッコウクジラの写真は実績に残っているよ。見てみよう。」に。テストフック `divePoint(id)` を追加。
- **プローブ**：新規 `scripts/probe-fix4-f4.cjs`（8 項目：whalesleep なし／旧セーブで 5 エリア×6 回 `Math.random=0` でも光景 0・あり／章の光景・第 5 章の一言・album・第 6 章 spawning）。回帰：`probe-fix2-f8`・`probe-fix3-f3` は FAIL なし。`probe-fix2-f6` の依頼の置き場所 2 項目（n=0）は、変更前の `main` でも同じく FAIL（今回の変更とは無関係の既存の問題）。
- **次の一手**：F4-5（海図ゲート）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 F4-4」。F4-1 が並行で進んでいる場合は、RESUME・トラッカー・確認リストの競合を取り込んでからマージ。

## 修正バッチ3 F3-9（`claude/fix3-f9`、2026-11-29、**実装済み**）
- **何か**：(64)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-9、判断は要確認事項 EE・EE-1〜6。**地形は触っていない**。セーブは足すだけ（`fuguGrade?: 'top'|'good'|'ok'`・`fuguBook?: true`、どちらも省略可）。
- **直したこと**：`fishing.ts` の `FUGU_EXAM` に `quizMiss:1, practicalSec:24, gradeTop:12, gradeGood:6`、`fuguGradeOf`・`betterGrade`・`fuguOrder`・`FUGU_GRADE_NAME`。`kitchenGames.ts`：`runFuguBook`（教本 2 ページ）、`runFuguExam`（源さんの案内→学科 3 問・1 ミス可→実技：フグの絵の部位を左＝皿／右＝毒の缶へはじく・24 秒・1 ミスか時間切れで不合格→残り秒で腕前）。`kitchen.ts`：行のボタン（教本を読む／受験する／腕前を上げる）、`askExam`（未読の初回は女将さんが確認）、初合格の日にふぐの注文を足す、免許証のカード。`core/audio.ts` の `knife`。`styles.css` に `.mg-say`・`.fg-*`。テストフック `fuguGrade(left)`。
- **プローブ**：新規 `scripts/probe-fix3-f9.cjs`。回帰は結果を PR の報告に。
- **次の一手**：F3-10（予備）・F3-11（仕上げ：トラッカー 28 項目の状態、`probe-fix3.cjs` にまとめる、README/DESIGN）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-9」。
## 修正バッチ4 F4-1（`muse/fix4-f1`、2026-11-29、**実装済み**）
- **何か**：(77)(80)(82)(84)(85)(86)(89)(91)(92)＋設計外のユーザー追加指示 (93)(95)。設計は `docs/FIX-BATCH-4-DESIGN.md` の F4-1、判断は要確認事項 EW・FB・FE・FF と FZ-1〜4（実装中の判断）。**地形・セーブ形式は触っていない**。このステップは Muse がローカルで実装した（push・マージは親側でコネクタ経由）。
- **(77)** `Game.ts` に `freshSave()` を切り出し、`loadSave` の新規分岐と `debug.ts` の「リセット」が共用（リセットは `save.ui` だけ残す従来仕様のまま）。`exploreCheck` は `visited` に足して保存したあと、`tutDive` なら音・バナーを出さずに return（次の潜水でも出ない）。
- **(80)(82)(89)(91)** 文言と CSS：`.sc-enjoy` は 16px・太さ 800・margin 4px 0 2px。手記タブの空表示は「まだ手記を拾っていない。」だけ。`.sc-hint`（文と CSS）を削除（カードタップで聞き直せる機能は残る）。写真スポットの見出しは `.al-sec`（上に 22px・border-top・padding-top 14px）、見出しの `<small>` と未撮影スポットの ¥ 表記を削除（報酬の支払いは不変）。
- **(84)(85)(86)** `talks.ts`：`shopOpenLines(afford=false)` は 3 段で終わる（afford=true は不変）。`baitLines` は誘導 2 段＋`#k-bait` を指す女将さん「餌の種類に応じた魚が寄ってくるよ。」で終わる（afford は無視。買わせない）。`ITEM_ORDER` から 'bait' を外し `ITEM_TIPS.bait` を削除（潜水中の餌説明なし。買ったときのトーストは残る）。`NIGHT_REST` は 4 段（「今日の写真、全部買い取ったよ」の段を削除）。
- **(92)** `canSurface()` は水面近く（y > -1.6）だけ（ADS の分岐も同じ条件だったので一本化。挙動不変）。一時停止の「浮上して終了」は `surfaceAnywhere()` のまま（フロート・ADS で出る）。
- **(93)** 浮上の演出を作り替え：`ui/transit.ts` の `ASCENT = { sec: 1.9, fadeFrom: 0.35, skipOut: 0.2 }`。演出の間ずっと上がり続け、`#fade` の inline opacity で暗転する（白い光と空・船尾の 2D 絵 `#ascent-sky` は削除）。タップで飛ばせる・エアと時間が進まない性質は維持。終わりには inline の暗転を掃除する `stopAscentFx()` を使う。
- **(95)** `#hb-bell`（index.html のボタン・Game.ts のリスナ・バッジ参照）を削除。「今やること」カードのタップ（onTodoTap）は残る。
- **プローブ**：新規 `scripts/probe-fix4-f1.cjs`（19 項目、全通過）。既存の書き換え：`probe-fix2-f4`（A4〜A6）・`probe-fix2-f5`（B・G・H6）・`probe-fix3-f3`（A10・A11・C11）・`probe-fix3-f5`（C3・C4・C9 を新仕様に、(92) の D1・D2 を追加）。回帰の結果は PR の報告を参照。
- **次の一手**：F4-2（ドックの下げ方と、しおさい亭の ✕ 復活）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 F4-1」。

## 修正バッチ4 F4-2（`claude/fix4-f2`、2026-11-29、**実装済み**）
- **何か**：(79) ボート画面のドックを下へ、(83) しおさい亭を見出し右の✕に戻す（修正バッチ3 (51) の覆し。要確認事項 FA の暫定どおり）。**地形・セーブ形式は触っていない**。
- **直したこと**：`styles.css`：縦画面の `#title` の下余白を `max(6px, safe-b)` に（横画面 `max-height:620px` は対象外。ドックの高さ 60px 以上は不変）。`index.html`：`#k-close` を `.k-head` の右端の✕（`btn sec icon-only`・`aria-label="閉じる"`）に戻し、下の `.k-go` ボタンと CSS・`kitchen.ts` の文言切り替えを削除。`.k-head` は `nowrap`・gap 8px（折り返すと✕が 2 段目に落ちたため）、評判は 12.5px。
- **空の枠**：3 タブを撮って確認。✕に戻した後は見える空の `.k-list`／`.k-buff` はなし（`:empty` の追加は不要だった）。
- **プローブ**：新規 `scripts/probe-fix4-f2.cjs`（13 項目）。`probe-fix3-f3` の (51) の項目（A5・B 系の下ボタン・B6・B8・B9）を✕の仕様に書き換え、69/69 PASS。チュートリアルの吹き出しは画面上部でドックに重ならないことを 390×844 で確認。
- **次の一手**：F4-3（F4-1・F4-2 の後）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ4 F4-2」。

## 修正バッチ3 F3-8（`claude/fix3-f8`、2026-11-29、**実装済み**）
- **何か**：(59)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-8、判断は要確認事項 EC・EC-1〜7。**`heightAt`（当たり判定）は触っていない**。見た目の地形（`surfaceTopAt`・海図）は口の周りの 11 点だけ変わった（`terrain-dump` 前後比較、それ以外 0）。セーブ形式は変えていない。
- **原因**：Playwright で変更前を撮影して確認（`docs/screenshots/fix3-f8-orig-*.png`）。縁（rc=11）で溝を彫る範囲が切れ、口に縦の壁ができていた。
- **直したこと**：`world/layout.ts` に `CAVE_MOUTH`・`caveMouthArch`・`caveMouthPos`・`caveMouthShade`・`caveMouthGLSL`（`MODE === 0` のときだけ溝を彫る）。`world/terrain.ts` の地形シェーダが口の内側を `discard`（メッシュのセルを抜くと壁が垂直でギザギザの歯が残ったため。EC-2）と、口の周りの色を暗く焼く。`world/flora.ts`：洞窟の床・天井を `caveMat`（頂点色＝暗さ。`render/underwater.ts` の `darkFog`）に、帯の始まりを口まで延長、まぐさ・縁の岩、鍾乳石の暗さ。`world/environment.ts`：マリンスノーの `uMouth`。
- **プローブ**：新規 `scripts/probe-fix3-f8.cjs`（7 項目）、撮影用 `scripts/shot-cave-mouth.cjs`（`docs/screenshots/fix3-f8-before/orig/after-*.png`）。回帰：`probe-fix2-f6`・`probe-phase9`・`probe-phase5e`・`probe-phase5`（結果は PR の報告を参照）。
- **注意**：テストの撮影は夜でなく昼のまま。セノーテのスポット「光のカーテン」の光芒が口の手前に重なって明るい台形に見えることがある（元からある演出）。
- **次の一手**：F3-9（ふぐ調理師試験の作り直し）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-8」。

## 修正バッチ3 F3-7（`claude/fix3-f7`、2026-11-29、**実装済み**）
- **何か**：(72)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-7（案 b）、判断は要確認事項 EI（実装中の細かい判断は EI-1〜5）。**地形・セーブ形式は触っていない**。
- **直したこと**：`life/species.ts` に `SpeciesDef.urchin`（`{ edible, pts, sting, text }`）と印の表 `URCHIN_PICK`（ムラサキ・キタムラサキ・パープル 1 点、バフン 2 点、ガンガゼ -10・ラッパ -14・パイプ -8）。`life/creatures.ts` に `urchinTarget`（前方 reach 内で一番近い図鑑のウニ）と `pluck`（`taken` を立てる＝次のダイブの `reshuffle` で戻る）。`game/missions.ts` に `wildOk`（ウニ漁中・円の中）・`pryWild`・`wildLeft`（個体ごとの突いた回数は `wildPried`、`end` で破棄）。`game/Game.ts` に `pryWild`（依頼のウニ `pryIdx` が近くになければ判定）、ボタンの表示・突く処理・開始トーストの案内。テストフック `wildUrchins`・`faceWild`・`urchinInfo.pryWild`。
- **プローブ**：新規 `scripts/probe-fix3-f7.cjs`（19 項目：印 7 種・普通のダイブでは取れない・カメラでは反応しない・1 点・2 点・刺さる 3 種・円の外・達成に数える・次のダイブで戻る）。回帰は `probe-fix2-f7`（ウニ漁）。
- **注意**：プローブは依頼用のウニと他の図鑑のウニをあらかじめ片付け、対象の個体を円の中の円周上に置く。ダイバーは地形に押されて位置がずれることがあるので、`aim` が場所を変えて置き直す（ゲームの不具合ではない）。
- **次の一手**：F3-8（水中洞窟の入り口）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-7」。

## 修正バッチ3 F3-6（`claude/fix3-f6`、2026-11-29、**実装済み**）
- **何か**：(65)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-6（案 A）、判断は要確認事項 EF・FG。**地形・セーブ形式は触っていない**。
- **原因**：Playwright で計測して推定どおりと確認。走り出して約 0.7 秒で `beginDive` が同期で 530ms（CPU 4 倍遅で 2.5 秒）止まり、ボートが固まっていた（走る間のコマ数 3〜4・最長間隔 700〜880ms）。演出の間も後ろの 3D 画面を毎コマ更新・描画していた。
- **直したこと**：`ui/transit.ts` に `ROUTES`・`Route`・`routeFor`（港から。河口・川だけ経由点）・`TRAVEL` の前後の数値・`travelEase`。`BoatTravel.play` は 暗転＋「出航」の札→明ける→走る→「到着」の札→暗転、の段階で進み、`onPrepare`（`beginDive`）は最後の真っ暗なコマの次に呼ぶ。`ui/minimap.ts` の `drawRoute` を `buildRouteScene`（背景を 1 回）と `drawRouteFrame`（毎コマはボート・航跡・輪だけ）に分割。`Game.ts` は `from` を港に、`tick` で演出中（`traveling` かつ `state !== 'diving'`）は 3D の更新と描画を止める。`core/audio.ts` に `horn`・`anchor`。`index.html` に `#tv-card`。
- **結果**：走る間の最長コマ間隔 17ms（CPU 4 倍遅、変更前 700〜880ms）。`beginDive` の呼び出しは約 3.8 秒（到着後の暗転）。
- **プローブ**：新規 `scripts/probe-fix3-f6.cjs`（22 項目。12 の行き先すべてで 1m 刻みの陸判定・港から出発・札・飛ばす・ウニ漁・コマ間隔）。`scripts/probe-fix3-f6-measure.cjs` は変更前後の計測用。
- **次の一手**：修正バッチ3 は F3-7 以降（ウニ漁の図鑑のウニ、洞窟の入り口、…）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-6」。

## 修正バッチ3 F3-5（`claude/fix3-f5`、2026-11-29、**実装済み**）
- **何か**：(68)(69)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-5、判断は要確認事項 EG・EV。**地形・セーブ形式は触っていない**。
- **(69)** `ui/talk.ts` に `TALK = { miniSec: 4.5, miniSecNext: 4 }`、小型吹き出しの `.tk-mini-skip`（`pointerup`＋click で `hideMini`）。`#help` に ✕（`#help-x`）とタップで閉じる・5 秒・画面の上 22%。`#toast` はタップで消える（`.show` のときだけ `pointer-events: auto`）。
- **(68)** `ui/transit.ts` の `ASCENT`。`Game.ts` の `beginAscent` / `updateAscent` / `finishAscent`（`this.ascent`）。入り口は浮上ボタン・`abort`・`consume('surface')`・ウニ漁の `missions.onEnd`。`tick` は `ascent` 中は `updateDiver`・`updateHud` を呼ばない（エア・時間が進まない）。`#ascent-tap`（タップで飛ばす）・`#ascent-sky`（空と船尾の SVG）・`#fade.white`。`core/audio.ts` の `ascent(ads)`。結果画面は `#result` のフェード（`--res-in`）。
- **プローブ**：新規 `scripts/probe-fix3-f5.cjs`（21 項目、全通過）。回帰：`probe-fix2-f7`・`probe-fix3-f2`・`probe-fix3-f4`（結果は PR の報告を参照）。
- **注意**：テストフック `finishUrchin` は演出なしで終える（従来どおり）。夜の浮上のあと `startDive` は夜で断られるので、プローブでは `save.clock` を戻す。
- **次の一手**：F3-6（ボートで向かう演出の作り直し）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-5」。

## 修正バッチ3 F3-4（`claude/fix3-f4`、2026-11-29、**実装済み**）
- **何か**：(70)(71)(74)(75)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-4、判断は要確認事項 EH・EK・EU。**地形・セーブ形式は触っていない**。
- **(70)** `Game.ts` の `VIEW`・`viewFov(aspect)`（`resize` から）。390×844 で 85.1°（横 46.0°）、360×800 は 86° で頭打ち、768×1024 は 74°、横画面 64°。撮影の閾値は据え置き（同じ距離の fill は約 0.82 倍）。
- **(71)(75)** `minimap.ts` の `MINIMAP = { span: 100, sizePortrait: 112 }`、縁の外の依頼・スポットの円は縁の三角の印。`index.html` に `#hud-tl`（`#hud-depth` と `#minimap-btn` の入れ物）。`styles.css`：縦は column・横画面は row（ミニマップ 100px、高さ 480px 以下は 64px）。
- **(74)** `Game.bindFullscreen()`。ボタン `#fs-home`（ボート画面の上の帯・設定の左）と `#pause-fs`。`fullscreenEnabled`（と webkit 版）が false なら hidden のまま。`fullscreenchange` でアイコン・文言を切り替え。**公開版（GitHub Pages）の Chromium では fullscreenEnabled=true。claude.ai のアーティファクトの iframe 内は未確認（実機で確認してもらう）**。
- **プローブ**：新規 `scripts/probe-fix3-f4.cjs`（19 項目）。回帰：`probe-fix2-f4`・`f5`・`probe-fix3-f2` は通過。
- **次の一手**：F3-5（説明のスキップと浮上の演出）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-4」。

## 修正バッチ3 F3-3（`claude/fix3-f3`、2026-11-29、**実装済み**）
- **何か**：(51)(54)(56)(63)(73)(76)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-3、判断は要確認事項 ET。**地形は触っていない**。セーブ形式は `shopOn` を 1 つ足しただけ（読み込みで旧セーブから一度だけ決める）。
- **(51)** `index.html`：✕ を消し、`.k-body` の下に `#k-close.k-go`（sticky・下に付く）。文言は `kitchen.ts` の `render`（夜でライトなしは「ボートに戻る」）。クリック処理（朝待ちの夜明け）は `Game.ts` のまま。
- **(54)** `renderStory` の `td-alert` を削除。`talks.ts` の `NIGHT_OKAMI`、`nextTalk` の③（nightRest の後・noLight の前、`day >= 2`、`visitRest` を立てる）。
- **(56)** `renderDaytime` の `dt-inn` を削除。`NIGHT_REST` の 3 段目は `#open-kitchen`。ドックのバッジは夜（手銛あり＋ライトなしも）で「休む」。
- **(63)** `updateShopOn()`・`lock('open-shop', !shopOn)`・押したときのトースト。`shopOpenLines` を作り直し。`tankUp` は `shopOn` が条件。`debug.ts` の全解禁・全装備で `shopOn`。
- **(73)** `Kitchen` の host に `served`。`Game.afterServe()` が初回だけ `repHow`（`repHowLines`）。`unlockNames(lv)`（kitchen.ts）で開く物の名前を作り、Lv が上がった pop の 2 行目にも出す。
- **(76)** `#k-status` を削除し、見出しに `#k-rep`（評判だけ。手銛なしは非表示。Lv が上がると最後の星 `.st-new` が 0.6 秒光る）。評判は 6 段（`FISHING.repLevels`）。
- **プローブ**：新規 `scripts/probe-fix3-f3.cjs`（69 項目）。既存の `probe-fix2-f3`・`f4`・`f5`・`f6-ui`・`probe-phase4`（k-status → k-rep）を新しい流れに合わせて直した。`probe-phase4` は main でも別の項目（イルカ・暗所）が元から落ちる。
- **次の一手**：F3-4（潜水中の見え方と画面の切り替え）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-3」。

## 修正バッチ3 F3-2（`claude/fix3-f2`、2026-11-29、**実装済み**）
- **何か**：(49)(53)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-2、判断は要確認事項 DX・DY・EO・ES。**地形は触っていない**。セーブ形式は変えていない（新しいゲームの初期値が `discovered/visited: ['lagoon','reef']` になっただけ）。
- **(49)** `story.ts` に `TUTORIAL_POINT = 'reef'`・`TUTORIAL_AIR`（深さの項 3m で頭打ち・0.4 倍）。`Game.ts` の `fresh` 分岐・初期セーブ・エアの式。`PROLOGUE`・第 1 章の `intro`/`goal` を「サンゴ礁」へ。
- **(53)** `Game.ts` の `tutDive`（`beginDive` で `!save.tutorial && !ads`）と `eventsAllowed()`（tutDive とウニ漁）。止めたもの：光景の抽選と章の光景・初回のウミガメ・宝箱（`Chests.clear()`）・光景の気配と円・写真スポット（`updateEvents`・`spotMarks`）・潜水中の依頼・好奇心の追従（`creatures.noCurious`）。
- **プローブ**：新規 `scripts/probe-fix3-f2.cjs`（8 項目）。
- **次の一手**：F3-3（夜・しおさい亭・ショップの流れと吹き出し）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-2」。

## 修正バッチ3 F3-1（`claude/fix3-f1`、2026-11-28、**実装済み**）
- **何か**：(50)(52)(55)(57)(58)(60)(61)(62)(66)(67)。設計は `docs/FIX-BATCH-3-DESIGN.md` の F3-1、判断は要確認事項 EB・EM・EA と新規の EO〜ER。**地形は触っていない**。セーブ形式は変えていない（項目の追加もなし）。
- **(50)** `index.html` の `#open-settings` を塗りの 8 枚歯（`fill-rule: evenodd` で中心を抜く）に。最初に 44px を 3 倍で撮って「輪郭だけで細く、他のアイコンと揃っていない」のを確認（`docs/screenshots/fix3-f1-gear.png` は直したあと）。
- **(52)** `story.ts` の `PROLOGUE`（4 枚）。`Game.ts` の `showProloguePage`／`prologueNext`、`#pr-go`（次へ▶／最後だけ「潜りはじめる」）・枠のタップ・`#pr-skip`・`#pr-dots`。第 1 章の `intro`（編集長の吹き出しで使う）は変更なし。**「浅瀬ラグーン」のまま（EO。F3-2 で「サンゴ礁」へ）**。
- **(55)** `TUTORIAL` 最終段の文言。判定の数値は不変。一時停止の説明（`pause-note`）の 1.6m は残した（実際の判定の説明のため）。
- **(57)** `openDex` が `#dex-count` とエリア見出しの `<small>` を出す（`pending` も数える＝ER）。テストフックに `speciesIds` を追加。
- **(58)** `SHOP` の `need` と並び（ワイド 85・リブリーザー 95・フロート 100）、`talks.ts` の `ITEM_ORDER`（フロートを `wide` の後ろへ）。
- **(60)** ボートの `td-next` と結果画面の既定の文を削除（EP：「買える！」も一緒に）。`nextGoal()` は廃止。ショップ内の「あと◯種」・ボートの「買える」バッジ・「入荷した！」の知らせは残した。
- **(61)** `renderShop` は水中ライトを持つまで強化の行を出さない。`announceStock`・結果画面の `stockedNow`/`affordable` は `req` を満たした物だけ（EQ）。
- **(62)** `#k-shop-empty` を要素ごと削除。**(66)** `renderStory` の `!ch` 分岐（`.sc-enjoy`）。**(67)** `renderQuests` の `q-inn` の行を削除。
- **プローブ**：新規 `scripts/probe-fix3-f1.cjs`。既存プローブは `#pr-go` ではなく `#pr-skip` でプロローグを閉じるように置き換えた（1 回の click で閉じる前提のため）。
- **次の一手**：F3-2（チュートリアルの場所とイベントを止める）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ3 F3-1」。

## 修正バッチ2 F13 仕上げ（`claude/fix2-f13`、2026-11-28、**実装済み**。修正バッチ2 はこれで完了）
- **何か**：トラッカーの 47 項目（(1)〜(48) から取り消しの (46) を除く）に状態と根拠を記入し `[x]` に。`README.md`（S の稼ぎの数字）・`DESIGN.md`（F2・F4・F5・F9・F10・F13）・`ユーザ確認リスト.md`（F13 の節＝通しで見てほしい点）を更新。**ゲームのコードは変えていない**（新規は `scripts/probe-fix2.cjs` のみ）。
- **プローブ**：`node scripts/probe-fix2.cjs dist/artifact.html [--only f1,f4]`（`PROBE_CHROME=/opt/pw-browsers/chromium`。全部で約 50 分、前面で 1 本ずつ）。F1〜F12b の 18 本は PASS 474・回帰 phase9 84/84・phase11-final 33/33・s8 エラー 0。**初回に落ちた f6（ゲート 3 件）・f8（C6）・f12b（nekozame の撮影判定）は再実行で通った（f8 は実行ごとに落ちる項目が違う）。ソフト描画の時間・乱数依存のゆらぎで、コードの不具合ではないと判断**。
- **地形**：`terrain-dump` を変更前（Phase 11 の `67634ae`）と今で比較、100,003 点が完全一致。
- **経済（要確認事項 DW）**：評価の乱数による試算（実機の計測ではない）。写真の稼ぎは平均 1.24〜1.30 倍。装備の価格は据え置き。実機で早すぎ・遅すぎなら価格か S の倍率を直す。
- **残り（Phase 12 以降）**：水中洞窟（セノーテ）の固有種の追加（DD）、テスト用デバッグ機能の削除（CU）。

## 修正バッチ2 F12b（`claude/fix2-f12b`、2026-11-28、**実装済み**）
- **何か**：(18) サメの専用の体。設計は `docs/FIX-BATCH-2-DESIGN.md` の F12、判断は要確認事項 DF・DV。**地形・セーブ形式は触っていない**。
- **対象は 20 種**：イタチザメ・ウバザメ・ヨシキリザメ・アオザメ・メガロドン・ニタリ・シロワニ・オオメジロザメ・ドチザメ・ヒョウモンザメ・ホーンシャーク・ネコザメ・オオセ・オオテンジクザメ・トラフザメ・カグラザメ・オンデンザメ・ダルマザメ・ヨロイザメ・ミツクリザメ。**写真テクスチャの 5 種（ジンベエザメ・アカシュモクザメ・ヨゴレ・ツマジロ・ツマグロ）は設計どおり対象外**（`photoFor` が先に写真を選ぶので体は使われない）。ただし体の指定（`SHARK_SPEC`）と頭の形（ジンベエの平たい頭・シュモクの頭翼）は作ってあり、写真の指定を外せばそのまま使える（写真を外した一時ビルドで見た目は確認済み）。
- **体**（`src/life/sharks.ts`）：`buildShark(spec, shape, detail, fixed?)`。`FishShape.shark`（`SharkSpec`）で指定、`species.ts` の `applySharkBodies()` が `SHARK_SPEC`（id → 指定）から付ける。`buildFish` と同じ約束（体長 1＝z −0.5…0.5、尾びれは後ろへはみ出す、横から見た投影の画像、`v2`）なので、種の `look` や `paintLook` がそのまま使える。①尾びれ 4 型（`hetero` 上葉が長い・`crescent` 半月形・`long` ニタリの細い長い上葉・`low` 低く長い）②頭 8 型（cone・whale・basking・hammer・broad・blunt・flat・goblin。体の高さ・幅の倍率と、頭翼・吻の刃は `plate()` の平らなレンズ板）③鰓孔 5 本（カグラザメは 6 本）：`tube` に追加した `ts`（輪切りの位置を指定）で鰓の範囲だけ細かく刻み、半径を溝状に凹ませる ④胸びれ：体の下側（体の下 42%）から水平に張り出す鎌形かパドル、腹びれ ⑤第 1・第 2 背びれ（後ろに反った三角）としりびれ ⑥模様。
- **水平のひれの色**（胸・腹びれ）：横から見ると体に重なるので、画像の下端 2〜14% の「ひれの帯」に UV を向けた（付け根→先で上から下）。`paint.ts` の `paintSharkExtras`（`creatures.ts` が種の塗りのあとに呼ぶ）がひれの色から先の色（白・黒）へのグラデーションを塗る。背びれ・しりびれ・尾びれの先、鰓孔の線、口、ジンベエの斑点の格子・イタチザメの縞もここ。ツマジロ・ヨゴレ・ツマグロの旧 `look.dorsal`/`tail`（ひれ全体を白・黒）は先だけにするため外した。
- **泳ぎ**：魚と同じ左右（`thunniform`/`subcarangiform`）のまま。`swim.ts` は触っていない。
- **確認**：`scripts/probe-fix2-f12b.cjs`（25 種：L0/L1 の三角形・泳ぎ・撮影の判定・GL エラー。写真の 5 種は三角形を見ない）。三角形 L0 1.6k → 3.0〜3.2k、L1 288 → 284〜316（1 頭 3〜6k の範囲、遠くは変わらず）。撮影の `reason`・`frac`・`fit`・`fill` を変更前の main と 20 種×3 距離で比べて同じ分布（差は配置の乱数による「見つからない」の揺れだけ。同じ main を 2 回流しても揺れる）。当たり判定・銛の射程は `def.size` から決まっていて体の形に依らない（`size × 0.45`）ので変更なし。
- **次の一手**：F13 仕上げ。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ2 F12b」。

## 修正バッチ2 F12a（`claude/fix2-f12a`、2026-11-28、**実装済み**）
- **何か**：(18) 海生哺乳類 14 種（設計書の 13 種＋ハナゴンドウ）の専用の体。設計は `docs/FIX-BATCH-2-DESIGN.md` の F12、判断は要確認事項 DF・DU。**地形・セーブ形式は触っていない**。
- **体**（`src/life/mammals.ts`）：`buildCetacean(spec, shape, detail, fixed?)`（kind: dolphin・orca・humpback・minke・blue・sperm・dugong、`beak`・`melon` の調整）と `buildPinniped`（seal・sealion・furseal・steller・otter）。体は「上・下・半幅・中心線」の曲線（`pchip`）から作るスーパー楕円の管 `tube`。ひれは `finGrid`（`limb()`）、背びれ・尾びれ・目・こぶ・ひげ・耳・爪を足す。体長 1 は尾びれの端まで（z = −0.5…0.5）。UV は横から見た投影、ひれ・肢・ひげ・尾びれは画像の左上隅の色見本（`MAM_PATCH`、limb・fluke・pale）に UV を向ける。ラッコは作ってから 180° 回して仰向け。L1 は同じ作りの粗い版で、画像の範囲は L0 の `layout` を `fixed` で渡して合わせる。
- **種の指定**：`FishShape.cet`／`.pin`（`models.ts`）。`tail: 'flukes'`・`bendY` は互換のため残してある（`fishing.ts` の銛の判定が見る）。`creatures.ts` の `fishGeometries` が分岐、`makeMaterial` は `MAMMAL` の定義と '-mm' のキー（うろこ・ひれの透け感なし、目だけ光沢）。species8（シャチ・マッコウ・トド・ゴマフ・キタオットセイ・ラッコ）・species.ts（ミナミハンドウ・ザトウ）・species6（ジュゴン）・species10（アシカ）・species11 の `nf('cet')`（ハシナガ・ハナゴンドウ・ミンク・シロナガス）を差し替え。
- **塗り**（`paint.ts`）：`paintMammal(p, look)` と `MAM_LOOK`（kind ごとの標準）。シャチの腹の白・目の斑・サドル、ザトウの腹の白、イルカのケープ、アザラシの斑点、ヒゲクジラの畝の筋など。
- **泳ぎ**（`swim.ts`）：`cetacean`・`pinniped` の型（BEND_Y の上下の波）。`SWIM.fMinMam` 0.12Hz（大きい体の尾の振りの下限）。`swimModeOf` は `cet`・`pin` を最優先で見る。
- **確認**：`scripts/probe-fix2-f12a.cjs`（14 種：専用の体・L0/L1 の三角形・上下の泳ぎ・撮影の判定・GL エラー）。同じプローブを変更前の main で流して比べた結果、撮影の frac・fit・fill・reason は同じ（`fit` は体の軸のサンプルで見た目の形に依らない。以前は尾が範囲の外にあった）。三角形は L0 808 → 1.8k〜4.5k、L1 256 → 約 300。
- **次の一手**：（F12b は実装済み）F13 仕上げ。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ2 F12a」。

## 修正バッチ2 F11（`claude/fix2-f11`、2026-11-28、**実装済み**）
- **何か**：(32) 天気限定の生き物と (48) 天気の視程。設計は `docs/FIX-BATCH-2-DESIGN.md` の F11、判断は要確認事項 DN・DT。セーブ形式は**変えていない**（天気は日付からの計算）。地形は触っていない。
- **種**（`species.ts` の `WEATHER_ONLY`、`SpeciesDef.weather`）：雨＝ヒメツバメウオ・ノコギリガザミ・ナマズ・ウナギ、荒天＝ヨシキリザメ・ソデイカ、曇り＝ユウレイクラゲ・ウシバナトビエイ（全部★2）。ヒントは「◯の日だけ現れる」付きに差し替え。
- **天気**（`weather.ts`）：`weatherMult` は対象外で 0・対象で 1.35。`weatherOf` は前から順に決めて覚える（雨は 6 日・荒天は 7 日来ていなければ当てる＝どの 7 日にも 1 回。副作用で荒天 約 18%・雨 約 25%）。`weatherMorning(day)` が女将さんの朝のひとこと（`kitchen.ts` の 2 か所）。視程は `FOG`（雨 1.25・荒天 1.5、曇りは 1.0）。
- **除外**：`quests.ts` の撮影・標識の候補、`kitchen.ts` の `pool`。
- **確認**：`scripts/probe-fix2-f11.cjs`（15 項目）。回帰は PR 本文。`area-fish-list.mjs` に「天気限定の種」の節を足し、`docs/AREA-FISH-LIST.md` を再生成した（F9 の鯨骨ぶんの古い数値も更新された）。テストフックに `weatherOfDay`・`weatherMorning` を足した。
- **次の一手**：F12a（大型生物の形・哺乳類）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ2 F11」。

## 修正バッチ2 F10（`claude/fix2-f10`、2026-11-28、**実装済み**）
- **何か**：(2) 川・河口の見た目。設計書の方針どおり（要確認事項 CX・DS）。セーブ形式・地形は変えていない（`terrain-dump` 10 万点の前後比較で差分 0）。
- **水の色**（`environment.ts`）：`ESTUARY_WEDGE.half` 2.0、`lower` [0.04,0.17,0.15,20]。`RIVER_WATER.down/up` を緑みの清流へ寄せて差を半分、`RIVER_WATER.depthAtt`（1/3）で川の中は深さの減衰を弱める（`riverK` でゾーン境を滑らかに）。
- **川底**（`southScenery.ts` の `planRiverBed()`＝専用乱数、`sunkenTreeGeometry`・`leafLitterGeometry`。`flora.ts` の F10 ブロック）：玉石＋岩盤の板（1 セット）、倒木 3 形、落ち葉、水草の 6 セット。当たり判定なし。既存の `planSouth` の配置・住みかは変わらない。
- **確認**：`probe-s7` の川の地点で呼び出し 36〜45・三角形 5.7 万〜12 万・エラー 0。`probe-phase9` ほかの回帰結果は PR 本文に記載。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ2 F10」。
- **次の一手**：F11（天気限定の生き物）。

最終更新: 2026-11-28（**修正バッチ2 F12b＝サメの専用の体 (18) を実装**。修正バッチ2 F12a＝海生哺乳類の専用の体 (18) を実装**。修正バッチ2 F11＝天気限定の生き物 (32)・天気の視程 (48) を実装**。修正バッチ2 F9＝深海の浮上・鯨骨生物群集 (30) を実装（ライト強化はユーザー決定で中止）**。修正バッチ2 F8＝潜水中のイベントの見せ方 (3)(4)(20)(22) を実装**。修正バッチ2 F7＝時間の進み方・移動の演出・ウニ漁と餌 (10)(17)(26)(29)(35)(36)(37)(40) を実装**。修正バッチ2 F6＝解放順・強力ライトのアップグレード・海図とゲート (24)・(30)の深海の場所を実装**。修正バッチ2 F5＝機能解放・新アイテムの操作チュートリアル (7)後半を実装**。修正バッチ2 F4＝吹き出しの基盤と編集長 (7)前半・(16) を実装**。修正バッチ2 F3b＝(45)(47) を実装**（(48) は記録のみ）。修正バッチ2 F3＝(15)(23)(28)(38)(39) を実装。修正バッチ2 F1b＝(41)〜(44) を実装。修正バッチ2 F1・F2 を実装。修正バッチ2の設計を追加。**Phase 11 完了**＝仕上げを `claude/phase11-final` で実施。攻撃・撃退は `claude/phase11-attack`（PR #44）、Phase 10・Phase 9 も完了。次は Phase 12（既存生物との照合・生物追加）。Phase 12 の手前で止めてユーザーの確認を待つ）

## 修正バッチ2 F9（`claude/fix2-f9`、2026-11-28、**実装済み**）
- **何か**：(30) の浮上と鯨骨生物群集。**「ライトを強く」（方針 2）はユーザー決定で中止**（`DEEP_LIGHT`・環境光の床・露出上限・輝度プローブはやらない。ライトは現行のまま）。要確認事項 DE に決定と暫定決定を記録。セーブ形式は**変えていない**。**地形は変えていない**（`terrain-dump.ts` 10 万点の前後比較で差分 0）。
- **浮上**（`Game.ts`）：`canSurface()` は ADS なら水深 1.6m より浅いときだけ。`surfaceAnywhere()`（一時停止の「浮上して終了」）は従来どおり ADS・フロートで出る。HUD の文言からウインチを削除。
- **鯨骨**：`src/world/whalefall.ts`（`WHALE` = (−32, 988)・yaw 0.262、頭骨・脊椎 36・肋骨 12 対・マット 64・房 90 のジオメトリと配置 `whaleLayout()`、住みか `whaleHomes()`、図鑑用モデル `buildOsedax`）。`flora.ts` に骨（`whalebone`）・マット（`whalemat`）の材質と 5 回の `add`（頭骨・脊椎・肋骨・マット・房。房は `tubeMat` で描く）、頭骨の当たり判定。
- **生き物**：`Region` に `'whale'`、`SpeciesDef.whale?: number`（最初のこの数の群れが鯨骨に住む）。`species14.ts` に新種 2（ホネクイハナムシ：kind `inv`・static・24 個体 8 群れ／ヌタウナギ：`rattail` 体型・5 個体 5 群れ）。`species.ts` の `WHALE_HOMES_OF`/`applyWhaleFall()` が既存の掃除屋 5 種（グソクムシ 3、ゴエモン 1〈2 群れに増〉、ソコダラ 1、カグラザメ・オンデンザメ 1〈2 頭・2 群れに増〉）に割り当て。`creatures.ts`：`pickHome` の鯨骨の分岐・`relocate` と `canRelocate` で鯨骨の群れを動かさない・static の置き位置のばらつきを 1.2m。
- **写真スポット**：`spots.ts` に `whalefall`（深海、¥1,200、光景ではない）。
- **確認**：`scripts/probe-fix2-f9.cjs`（14 項目）。回帰は PR 本文に記載。図鑑の総数は 2 増えた（デバッグ表示「0/655」）。
- **次の一手**：F10（川・河口の見た目）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ2 F9」。

## 修正バッチ2 F8（`claude/fix2-f8`、2026-11-28、**実装済み**）
- **何か**：(3)(4)(20)(22)。設計書の暫定値のまま採用（要確認事項 CV・DK・DL）。セーブ形式は**項目を足しただけ**（`journals?: { scene: SceneId; t: number }[]`。キー変更なし。`sceneHints` から読み込み時に作る・`sceneHints` も残す）。地形は触っていない。
- **(4) 写真スポットの円とヒント**（`spots.ts`・`Game.ts`）：`SPOT.hint`（45m）・`spotHintDist(s)`（45m と 円の半径＋10m の大きいほう）。`SpotDef.when?: { day?, weather? }` と `spotOpen(s, weather, night)`（条件つきは 4 か所：lagoon＝晴れの昼、kelp＝晴れか曇りの昼、cenote＝晴れの昼、waterfall＝晴れか曇り）。`Game.updateEvents()`（6 フレームごと）が、発見済み・未撮影・今の天気時間帯で開いているスポットに 45m 以内へ入ると `spotHinted` に足して小型吹き出し「◯◯の見どころが近い…」（吹き出しが出ていれば toast）。`spotMarks()` は `spotHinted` のものだけ。`spotShot()` は閉じているスポットを `spotInView(cam, open)` で除く（撮れない）。ウニ漁の間は出さない。
- **(4) 章の光景**：`sceneMarks()` は `scenes.sensed`（気配が出た）光景だけ（`stagedScene` の例外を外した）。章の光景が最初の 1 回は必ず出る決まり（`startDive`）は変えていない。潜り始めから 4 秒後に編集長の小型吹き出しで場所の手がかり（`scenes.ts` の `SCENE_CLUE`：whalesleep・spawning）。実績画面の「？？？」に「出会えるかは運しだい」。抽選確率（`SCENES[].chance`）は据え置き。
- **(20) 光景の帯**（`Game.announceScene`・`SCENE_SEE`、`#scene-banner`）：主役の個体（`Scenes.starPositions(id)`）が画面内（NDC 内）・25m 以内、または粒子の光景（`particlesInView`）。夜の光景は夜だけ。帯は金色の縁・3 秒・チャイム・小型吹き出し。初回の光景（`save.scenes` が空で `talked` に `sceneFirst` なし）だけ「これはすごい…！ 撮影しよう」。1 ダイブ 1 光景 1 回（`sceneAnnounced`）。CSS は依頼の表示・帯があるときに小型吹き出しを下へずらす。
- **(22) ウミガメ**（`missions.ts`・`Game.askTurtle`・`rescueTip`）：発生の抽選（60 秒後・10 秒ごと 5%・`restDives` はそのまま）が当たったら `MissionCtx.askRescue()`（Game が `paused = true` にして `talk.run` の選ぶ段「助ける」「今はやめる」、スキップは「やめる」扱い）。`rescueAsk`（none/asking/yes/no）で、yes なら `start('rescue')`・no なら `rescueDeclined`（そのダイブでは出ない。`newDive()` で戻る）。初回だけ（`talked` に `turtleHow`）`rescueTip(1〜3)` の小型吹き出し（円の中にいる／円に入って 1 段目から 6 秒後に「ナイフのボタン」／切れたら「ついてくる」）。`#mission` に class `rescue` とウミガメの SVG アイコン（`TURTLE_ICON`）。
- **(3) 手記**（`journals.ts`・`Game.ts`）：`JOURNALS`（16 光景×3 行）・`JOURNAL_END`。`openChest` は手記を拾ったら `save.journals` に追加・`journalQueue` に積んで小型吹き出し「古い手記の切れはしを拾った…（浮上してから読もう）」。`closeResult()`（と結果画面の「しおさい亭で料理する」）が `flushJournals()` で 1 枚ずつ `#journal`（紙の質感）を出し、終わったら元の流れ（夜明け・ボート画面）へ。実績画面に `.al-tabs`（光景・スポット／手記）。手記の一覧は拾った順、タップで `openJournal`（光景を撮っていれば「◎ ◯◯に出会えた」）。`talks.ts` の `ALBUM_NOTE_TEXT` は「拾った手記もここで読める。」に。`debug.ts` の「宝箱を戻す」は `journals` も空にする。
- **テストフック**：`spots` に `when`・`open` を足した。ほかは `game`（`__THREE_GAME_TEST_HOOKS__.game`）の private を直接見る。`Missions.forceRescueAsk = true` で次の更新にウミガメの確認を出せる。
- **確認**：`scripts/probe-fix2-f8.cjs`（54 項目：スポットの条件とヒント・章の光景の円と手がかり・帯・ウミガメの確認とチュートリアル・手記）。`probe-debug.cjs` の既知キーに `journals` を足した。回帰：`probe-fix2-f8` 54/54・`probe-fix2-f5` 30/30・`probe-fix2-f4` 29/29・`probe-phase9` 84/84・`probe-phase11-final` 33/33・`probe-s8`・`probe-debug`・`probe-fixes`・`probe-fix2-f7`・`probe-phase10`・`probe-phase11` は通過。`probe-phase5`（世界の端・ボートの表示・アルバムの行数・黄金のフィン）と `probe-phase6`（窒素酔い・ウニの数）は、F1・F3・F7 で仕様が変わった項目の古い期待値で失敗するが、**変更前の main でも同じ 7 件が同じ内容で失敗する**（今回の回帰ではない。`PROBE_CHROME` に headless shell を指定して実行）。
- **次の一手**：F9（深海）以降。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ2 F8」。

## 修正バッチ2 F7（`claude/fix2-f7`、2026-11-28、**実装済み**）
- **何か**：(10)(17)(26)(29)(35)(36)(37)(40)。設計書の暫定値のまま採用（要確認事項 CY・DJ・DO・DP）。セーブ形式は**項目を足していない**（キー変更なし）。地形は触っていない。
- **朝にする共通の処理**：`Kitchen.nextMorning()`（残りの魚を市場へ・日付 +1・時計 0・注文の作り直し・女将さんの朝のひとこと。画面は変えない）。寝る（`Kitchen.sleep()`）は `host.dawn(...)` → `Game.playDawn()`。夜に始めた潜水（`diveNight`、`beginDive` で記録。ウニ漁・深海・プロローグは除く）の後は `endDive` が `morningDue` を立て、`closeResult()`（`#res-ok`）で `playDawn(kitchen.nextMorning())`。結果画面の「しおさい亭で料理する」から入ったときは、しおさい亭を閉じたとき（`#k-close`）に朝にする（料理の前に魚が市場へ行かないように）。
- **夜明けの演出**（`ui/transit.ts` の `Dawn`・`DAWN`、`#dawn`）：暗転 0.6 秒 → 暗転の終わりで `onBlack`（しおさい亭を閉じて `toTitle()`・`#title` を一番上へ）→ 「◯日目の朝」＋天気（`WEATHER` の icon）を hold 1.2 秒 → 明け 0.5 秒。タップで暗転を済ませて 0.2 秒で明ける（早送りではカードを出さない）。そのあと女将さんの朝のひとことを吹き出し（`playTalk(null, …)`）で 1 段。台本の途中（`talking`）なら出さず、その台本が続く。掲示板の紹介の朝（`Morning.boardNew`）は天気だけ言って、`board` の台本（F5）に続ける。夜明けの間は `talkOk()` が false（`dawning`）。`boatAt` は朝で港（null）に戻る。
- **ボートで向かう演出**（`BoatTravel`・`TRAVEL`・`PORT`、`#travel`、`Minimap.drawRoute`、`Audio.travel`）：`startDive(dp, quick, prologue, instant)`。プロローグと `instant`（テストフック `setState`）は従来どおり暗転 650ms。それ以外は `travelUI.play(...)`：演出の 0.3 秒後（または飛ばしたとき）に `onPrepare` で `fade` を on にして `beginDive(...)`（旧 `startDive` の本体。生き物の生成・`warmShaders`）を始め、`warmShaders` と演出の両方が終わるまで `fade` を解かない。出発点は `boatAt ?? PORT`（ウニ漁は PORT）、長さは距離で 1.2〜2.0 秒（650m 以上で最大）、ウニ漁 1.0 秒。水深の表示は行き先の海底の高さ（`heightAt`）。**この環境のソフト描画（約 2.5fps）では、準備の間に演出が止まって見えるので、プローブの時間は緩めてある。実機の手触りは要確認**。
- **ウニ漁**（`missions.ts`）：`MISSION.urchin` に `nightMult`（1.5）・`cluster`・`glow`・`glowNight`・`glowMax`・`scarR`。`URCHINS` の数 24/10/6/5。`layUrchins()`：群れ 8 か所（中心は依頼の場所から半径 10.5m・互いに 5.5m 以上・水深 1.5m より深い所）、1 群れ 3〜6 個（45 個＝8 か所、7 か所では最大 42 で足りないため 8 固定）、とげ付きは 1 群れ 2 個まで、個体の広がり 1.5m。食み跡は `layScars()`（地面の高さに沿う 9×9 の格子の板・手続きテクスチャ・群れごとに回転）。縁の光は `rimMeshes`（裏面の少し大きい殻を加算合成、`updateGlow()` が 0.08 秒ごとに instanceColor を距離で決める。取れないウニも光る）。夜は `MissionCtx.night` で報酬 ×1.5・光る距離 4m。掲示板のウニ漁は `begin()` で夜なら ×1.5。
- **銛でウニ**（`Game.ts`）：`pryIdx` は `tool === 'spear'` のときだけ。銛の枝で `pryUrchin()` を `fireSpear()` より先に判定（リロードを使わない）。`urchinLoan`（手銛なし＋ウニ漁中）で `LOAN_SPEAR`（漁協のヤス）・持ち替えボタンを出す（`syncToolBtn()` が毎フレーム管理。ウニ漁が終わるとカメラに戻す）。借りた銛は魚の判定をしない（`spearT = null`・魚に向けて突くと「ウニ専用」）。初回は `ITEM_TIPS.urchin`（ゲンさんの小型吹き出し、`itemTip('urchin')` を 6 フレームごとに試す）。旧バール（`vmBar`）は使わない（`gearModels.buildBar` は未使用のまま残る）。
- **イベント停止**（(40)）：ウニ漁（しおさい亭）の潜水は光景の抽選・章の光景の配置をしない。ウニ漁の間（掲示板のも）は光景の気配のトースト・円を出さない。ウミガメの救助などは、依頼が進行中は発生しない既存の仕組み（`Missions.update` の `!this.active`）で止まる。
- **(37)**：`#mg` を `position: fixed`、`toTitle()` で `#title.scrollTop = 0`、`harvestResult()` で `kitchen.scrollTop = 0`・「店の仕事」タブへ。**変更前の main では、現行のタブ構成だと再現しなかった**（しおさい亭は開くたびに scrollTop 0。`scripts/probe-fix2-f7-scroll.cjs` を main の artifact で流すと、スクロールした状態で結果の箱が画面の外に出る潜在の不具合だけ FAIL）。実機でまだ「飛ぶ」なら状況を聞くこと。
- **餌**：`index.html` の見出し「釣具の棚：餌」を削除。`Kitchen.render()` は評判 `BAIT_LEVEL`（2）未満なら「買い物」タブを出さず、`buyBait` も止める。潜水中の餌ボタンは持っている数で出る（旧セーブは Lv1 でも使える）。
- **テストフック**（`__THREE_GAME_TEST_HOOKS__`）：`urchinInfo`・`faceUrchin`・`finishUrchin`・`transit`・`press`・`beginUrchin`・`missionReset`・`scenesInfo`・`me`。
- **確認**：`scripts/probe-fix2-f7.cjs`（夜明け・夜の潜水の後の朝・移動演出・ウニ漁・借りた銛・餌）、`probe-fix2-f7-scroll.cjs`（(37)、変更前後）、`probe-fix2-f7-count.cjs`（(35)、変更前後。結果は下）。**(35) の計測（変更前の main と変更後、昼・ライトなし・同じ手順で 12 回）**：開始地点（潜る位置）から 20m 以内のウニ 7.7 個 → 45 個（群れは 0 → 8 か所）、15m 以内の食べられるウニ 2.3 → 25.6 個、画面に映るウニ（距離の制限なし）3.9 → 10.0 個、画面に映る 15m 以内のウニ 0.1 → 3.6 個。
- **次の一手**：F8 は実装済み（上）。実機で見てほしい点は `ユーザ確認リスト.md` の「修正バッチ2 F7」。

## 修正バッチ2 F6（`claude/fix2-f6`、2026-11-28、**実装済み**）
- **何か**：(24) と (30) の「深海の場所」。設計書の暫定値のまま採用（要確認事項 DA〜DC）。**地形は変えていない**（`scripts/terrain-dump.ts` 10 万点の前後比較で差分 0）。
- **解放順**（`photoScore.ts` の `SHOP`）：ロングフィン 10 → 水中ライト（`torch`）20 → 海図：流氷（新規 `map_cold`、¥3,000）25 → フロート 30 → ドライスーツ 35 → 手銛 50 → マクロ 60 → 強力ライト（`light`）70 → 海図：ブルーホール 80 → リブリーザー 85 → ワイド 95 →（シールド 110・スクーター 120・探知機 135）→ 大気圧潜水服 150。`map_cave`・`map_deep` は削除。
- **強力ライトのアップグレード**：id `light`・`req: 'torch'` のまま。`ShopItem` に `upgrade`（強化の商品の id）・`iconUp`（強化済みのアイコン）を足し、`renderShop` が `light` を独立の枠にせず、水中ライトの枠（`.gear-cell`）の中の `button.gear-upg[data-buy="light"]` として出す（水中ライトが入荷前は出さない）。買うと `owned` に `light`、アイコンが `iconUp`、知らせは「水中ライトを強化した」。効果（`env.lightPower` 1.6・`beam`）は据え置き。`ITEM_TIPS.light` はそのまま使える（「強力ライトに強化した」）。
- **入荷は引っ込めない**：`stockGap` は、`announced`（入荷を知らせた）に入っている物は種数が増えても入荷済みのままにする（ドライスーツ 25→35 などで、見えていた物が消えないように）。
- **海図の入手元**：しおさい亭の話 Lv2（`fishing.ts` `STORY[1]`）を `map: 'cave'` に差し替え（文面もゲンさんの洞窟の話に）。第 4 章（`story.ts`）は `map` を外し報酬 ¥6,000→¥9,000・褒め言葉から洞窟の文を削った。`chartCandidates()` は `CHART_ONLY`（`GATE.areas` と `deep`）を除く（`probe-phase9` の期待値を 10→7 に直した）。深海は台本 `deepChart`（`talks.ts`。`has('ads')` かつ未見のボート画面。1 段目の `pre: 'grantDeep'` で `grantMap('deep')`＋`renderTitle()`、2 段目はダイブポイント `#points [data-dp="deep"]`（`renderTitle` が `data-dp` を付ける）を指す。押させない＝潜水が始まらないように `wait` は既定）。
- **ゲート**：`layout.ts` に `GATE`（`edge: 0.2`・`soft: 0.06`・トースト間隔 4 秒・文言）と `gateWeight(area, x, z)`（流氷＝`coldWeight`・ブルーホール＝`blueWeight`・洞窟＝`westWeight` の洞窟の帯だけ。遺跡は含まない）。`Game.gateStep(p)`（世界の端の押し返しの直前）：海図がない（`discovered` にない）エリアで、重みが `soft` 以上なら内向きの速度を弱め、`edge` 以上なら位置を縁まで押し戻して内向き速度を消し、トースト（`lastGateWarn`）。**開始地点がもうエリアの中にあるとき**（デバッグ）は `gateFree` でその潜水だけゲートしない。`gateBlocked(x, z)` は依頼の置き場所の確認用で、`MissionCtx.blocked`（任意）としてウニ・ごみ・救助・宝・カメラの置き場所を選び直す／プレイヤー位置にする（`missions.ts`）。掲示板の依頼（`quests.ts`）は発見済みのゾーンだけなので手を入れていない。
- **地図の霧**：`ui/minimap.ts` の `known` を getter/setter にし、海図のないゲートのエリアを暗い霧で塗った `view` を作る（`known` が変わったときだけ作り直し。隠すものがなければ `chart` そのもの）。ミニマップと大きい地図の両方が `view` を描く。
- **セーブの移行**（`loadSave`、読み込みのたびに冪等）：ゲートの 3 つは、そのエリアの生き物を撮っていれば発見済み／`story >= 2` なら洞窟を発見済み／`owned` に `ads` があれば深海を発見済みで `talked` に `deepChart`。セーブ形式は項目を足していない（キー変更なし）。
- **ゲート先の生き物（DD）**：ブルーホール（全体 11 種）を実際の遊び方（開始地点→穴の縁→穴の中を螺旋で水深 48m まで、120 秒、20m 以内に入った種）で測ると **11 種中 10 種＋ウミガメ（オオメジロザメだけ会えなかった）・視界内の個体は平均 43**。流氷（周回）44/49 種・平均 50、洞窟 12/13 種・平均 53（`scripts/probe-fix2-f6-encounters.cjs`）。足りているので**個体数は増やしていない**。浅い砂地（水深 6m）を歩くだけだと 0 種だが、ブルーホールの生き物は穴の縁と穴の中（水深 15〜55m）にいる設計どおり。**水中洞窟の固有の★3 追加（案 A）は Phase 12 の手順に乗せる（要確認事項 DD のまま。F6 では未実施）**。
- **テストフック・プローブ**：フック `gateWeight`・`gateBlocked` を追加。`scripts/probe-fix2-f6.cjs`（ゲート 3 エリア×3 方向×海図なし/あり・トースト・遺跡側が止まらない・依頼の置き場所の対照つき）、`probe-fix2-f6-ui.cjs`（解放順・強化の購入・移行・deepChart・拾い物の海図・地図の霧）、`probe-fix2-f6-encounters.cjs`（出会いの測定）。
- **回帰**：`probe-fix2-f4`（29/29）・`probe-fix2-f5`（30/30）・`probe-phase9`（84/84、期待値を直した 1 項目を含む）・`probe-phase11-final`・`probe-s8` の結果は PR 本文に記載。
- **次の一手**：F7（時間の進み方・移動の演出・ウニ漁と餌）。F9（深海の浮上・ライト・鯨骨生物群集）は、深海の場所の案内が F6 で済んでいる前提。**Phase 12 で水中洞窟の固有の★3（DD）**。`bait`（F5）の解放条件は F7 で餌の棚の条件と揃える。

## 修正バッチ2 F5（`claude/fix2-f5`、2026-11-28、**実装済み**）
- **何か**：(7) の後半。F4 の吹き出しの「操作させる」段で、機能の解放と新アイテムの使い方を実際に押させながら説明する。設計書の暫定値のまま採用（要確認事項 CZ）。
- **台本**（`src/game/talks.ts`）：`shopOpen`（ロングフィン入荷→ショップ→購入。お金が足りなければ「貯まったら買おう」で終わる）・`tankUp`（金額が足りたらショップ→タンク強化）・`board`（`boardOn` で未説明。掲示板→「受ける」→金色の円）・`album`（`scenes` が 1 つ以上）・`kitchen`（手銛があり `story<1`。しおさい亭→STORY[0] の文面→「注文」タブ→伝票）・`bait`（手銛＋評判 Lv2＋餌を持っていない。しおさい亭→「買い物」タブ→餌を買う）。`Game.nextTalk()` の ③に並べた（夜の休み方と同じ訪問では出さない＝`visitRest`）。
- **新アイテム `item:<id>`**：`ITEM_TIPS`（手銛・ライト・強力ライト・シグナルフロート・スクーター・魚群探知機・マクロ・ワイド・水中銃・シャークシールド・餌・宝箱の装備 3 種）。潜水開始 1.8 秒後（`itemTips`）に 1 回の潜水で 1 つ、`ITEM_ORDER` の順。小型吹き出し（`#talk-mini`、`#coach` と同じ場所・暗くしない）に 1〜2 段、対応ボタンに脈打つ輪（`#talk-mini-ring`、押せなくはしない）。宝箱の装備は結果カード（5 秒）の後（5.4 秒後）に 1 段。ロングフィン・ドライスーツ・クーラーは台本なし（購入のトーストだけ）。
- **`ui/talk.ts`**：小型版に `showMiniSeq`（複数段・タップか 6 秒で次へ・`onDone`）と `target`（輪）を追加。`showMini` は互換のまま。
- **既存プレイヤー**：セーブに `talkMig`（1＝移行済み）。読み込み時に 1 回、`dives>0 && tutorial` のセーブについて、もう使った機能の台本を `talked` に入れる（shopOpen＝何か買った／tankUp＝airLv≥1／board＝boardIntro／album＝scenes あり／kitchen＝手銛＋注文か話か評判／bait＝餌あり／`item:<id>`＝持っている物）。移行はメモリ上のみ（次の保存で書かれる）。
- **F8 への接続点**：`talks.ts` の `ALBUM_NOTE_TEXT`（今は空。手記の閲覧ができたら「手記もここで読める。」を入れる）。**F7 への接続点**：`bait` は今は「手銛＋評判 Lv2」で出す（餌の棚の解放条件が評判 Lv2 になれば、買える時と一致する）。F6 で強力ライトが「強化」になったら `ITEM_TIPS.light` の文面と条件を見直す。
- **セーブ形式**：`talkMig` を足しただけ（キー変更なし）。**地形**：触っていない。
- **確認**：新規 `scripts/probe-fix2-f5.cjs` 30/30（shopOpen 買える／足りない・tankUp・board・album・kitchen・bait を実際の押下で最後まで、指した所以外は押せない、`item:` の小型吹き出し・輪・2 段・一度きり、移行、新規セーブには印なし）。回帰：phase9 84/84、phase11-final 33/33、s8 エラー 0、fix2-f4 29/29、f1 30/30、f1b 8/8、f2 12/12、f3 22/22、f3b 13/13、debug 34/34（許可リストに `talkMig` を追加）、fixes 20/20。
- **注意**：プローブはこの環境では遅い（スウィフトシェーダ）ので、バックグラウンドで流して出力をファイルへ。小型吹き出しは 6 秒で自動的に進むので、プローブはクリックでなく `element.click()` を使う。
- **見てほしい点**：`ユーザ確認リスト.md` の「修正バッチ2 F5」。
- **次**：F6（解放順・強力ライトのアップグレード・海図とゲート）。

## 修正バッチ2 F4（`claude/fix2-f4`、2026-11-28、**実装済み**）
- **何か**：吹き出し（会話）の基盤と、編集長のセリフの吹き出し化。(7) の前半と (16)。設計書の F4 の暫定値のまま採用（要確認事項 CZ）。
- **新規**：`src/ui/talk.ts`（`TalkUI`：`run(lines, hooks)`→Promise、`emit`、`abort`、小型版 `showMini`。顔の似顔 SVG は `faceSvg`、句点分割 `splitText`）、`src/game/talks.ts`（台本。`introLines`・`praiseLines`・`claimLines`・`replayLines`・`NIGHT_REST`・`NO_LIGHT`・接続点の `TALK_F5_IDS`）、`scripts/probe-fix2-f4.cjs`（29 項目）。
- **変えた所**：`Game.ts`（セーブ `talked?: string[]`、`playTalk`・`pumpTalks`・`runTalks`・`nextTalk`・`talkOk`、`onTodoTap` を吹き出しに、`renderStory` を短い表示に、`advanceStory` は `clearedIdx` を積むだけ。`toTitle` で 1 訪問のカウントをリセット）、`styles.css`（末尾に F4 の節）。
- **仕組み**：段は「話（どこをタップしても次へ）」「選ぶ（`choices`。結果は Promise の `choice`）」「操作させる（`wait: 'click'`＋`target`。指した要素の周りだけ暗幕に穴＝`clip-path: polygon(evenodd…)` で指が通り、押したら次へ。見つからないまま約 1.5 秒で話に落ちて詰まらない）」。`pre` に hooks の名前（例 `closeKitchen`）。キューの順：①章の褒め言葉＋報酬 → ②次の章の依頼 → ③機能の解放（nightRest・noLight。F5 はここ）→ ④新アイテム（F5）。1 回のボート画面で最大 3 本、`toTitle` でリセット。
- **台本 ID**：`intro:<章>`・`praise:<章>`（褒め言葉→海図の受け渡し→「受け取る／あとで」）・`claim:<章>`（記録しない。カードのタップで出す）・`nightRest`・`noLight`。見終わる／スキップで `talked` に入る。途中でアプリを閉じたら記録されないので最初から。
- **既存プレイヤー**：`talked` が無く、もう潜った（`dives>0 && tutorial`）セーブは読み込み時に `['nightRest']` を入れる。章の依頼は `storyRead` で判定、褒め言葉はこの起動でクリアした章か受け取り待ちの章だけ。
- **章カード**：「第◯章 目標：…進み具合」と報酬だけ（依頼文・「了解」・クリア文は削除）。報酬の受け取りボタン（`[data-claim]`）と「Sを取るコツ」は残した。タップで今の依頼の吹き出しをもう一度（受け取り待ちがあればその「受け取る」）。
- **セーブ形式**：`talked` を足しただけ（キー変更なし）。**地形**：触っていない。
- **F5 への接続点**：`Game.nextTalk()` の「F5 の接続点」コメントの所に ③④ の台本を足す。`TALK_F5_IDS` に ID を列挙済み。潜水中の小型版は `game.talk.showMini(who, text, sec)`（F5 の `item:`・F8 で使う。F4 では呼び出し元なし）。
- **注意**：入荷のトースト（⑤）は従来どおり `renderTitle` で即出る（順番を待たない）。`probe-fix2-f4` の seed には `p1:1, p2:1` が要る（無いと旧セーブ移行で道具が入荷済みになる）。
- **確認**：`probe-fix2-f4` 29/29（夜の休み方を実際のタップで最後まで・穴の外は押せない・一度きり・スキップ・途中で閉じたら最初から・noLight・カードのタップ・小型版・横長）。回帰（この環境、前面で 1 本ずつ）：phase9 84/84、phase11-final 33/33、s8 エラー 0（104 呼び出し／316k 三角形）、fix2-f1 30/30、f1b 8/8、f2 12/12、f3 22/22、f3b 13/13、debug 34/34（許可リストに `talked` を追加）、fixes 20/20。
- **見てほしい点**：`ユーザ確認リスト.md` の「修正バッチ2 F4」。
- **次**：F5（機能解放・新アイテムの操作チュートリアル）。

## 修正バッチ2 F3 追加修整 F3b（`claude/fix2-f3b`、2026-11-28、**実装済み**）
- **何か**：F3 の実機確認で出た (45)(47)。(46)（スティックの動き）はユーザーの勘違いで取り消し＝転記も変更もしていない（F2 の `STICK` は不変）。(48)（雨・荒天で海の透明度を少し下げる。晴れ＝曇り＞雨＞荒天）はトラッカーに記録のみ、実装は F11。
- **変えた所**：(45) `index.html`（`#discover` に「図鑑へ」`#disc-dex`・「✕」`#disc-x`）、`styles.css`（`#discover` を右側＝空気ゲージの下 top 200px、横長（高さ 520px 以下）はコントロール列の左 right 124px・top 96px に。本体 `pointer-events: none`、`.disc-btn` だけ `auto`・36px 以上。写真 56×42・名前 14px。`pop` アニメの `translateX(-50%)` を除去）、`Game.ts`（ボタンのハンドラ。カード自体の click も残した＝プローブ・互換用）。(47) `world/environment.ts` の `wav()`。
- **(47) の原因**：水面は 1×1 分割の板 1 枚でテクスチャの繰り返しもない。格子の正体は `wav()` が `cos(p.x)` と `cos(p.y)` を別々に足した、軸に揃った波だったこと。斜めの方向（4 本、周波数は互いに無関係）＋位置のゆがみ（sin/cos 1 組）に置換。軸方向の縞の割合を数値で比較して 0.120→0.028。描画呼び出し・三角形は不変、三角関数の数も同程度（約 6）。§6.1 の予算内（probe-s8 は新旧とも 98〜112 呼び出し／303k〜320k 三角形の同じ範囲。390k が一度出たのは実行ごとのばらつき）。
- **セーブ形式**：変更なし。**地形**：触っていない（`terrain-dump.ts` の比較は不要）。
- **確認**：新規 `scripts/probe-fix2-f3b.cjs` 13/13（縦横。カードが右側・本体 none・ボタン 36px 以上・本体位置のタッチが操作面に届く・✕・図鑑へ）。回帰：probe-phase9 84/84、phase11-final 33/33、s8 エラー 0、fix2-f1 30/30、f1b 8/8、f2 12/12、f3 22/22、debug 34/34、fixes 20/20。
- **注意**：fix2-f2 は一度だけ (31) の 3 件が落ちた（dy −0.83）が、同じビルドの再実行で 12/12（旧ビルドも 12/12。スティックのコードは未変更なので一過性）。プローブは前面で 1 本ずつ、debug・fixes は 10 分近くかかる（`timeout` を長めに）。
- **見てほしい点**：`ユーザ確認リスト.md` の「修正バッチ2 F3 追加修整」。
- **次**：F4（吹き出しの基盤と編集長）。

## 修正バッチ2 F3（`claude/fix2-f3`、2026-11-28、**実装済み**）
- **何か**：ボート画面をホーム画面の型に（(23)(39)）、エリアの水深を外して生き物の影のアイコンに（(38)）、ショップの未入荷を影で（(15)）、しおさい亭を吹き出し＋時間ボタン＋3 タブに（(28)）。設計は `docs/FIX-BATCH-2-DESIGN.md` の F3、暫定値のまま採用（要確認事項 DM・DQ・DR）。
- **変えた所**：`index.html`（`#title` を状態の帯 `#home-bar`・`#story-card`（今やること）・`#points`（2 列）・ドック `#dock` に。`#daytime`・`#t-goal`・`#story-card`・`#points .pt .nm` などの id・class は既存プローブのために維持。デバッグ行は `details.dbg-fold` に入れた）。`src/ui/areaIcons.ts`（新規。12 エリアの影の SVG パス `AREA_ICONS` と `areaIconSvg`）。`src/world/layout.ts`（`DIVE_POINTS.sub` の先頭の水深を削除）。`src/game/Game.ts`（`renderStory`＝今やること、`renderTitle`＝カード・バッジ・ドックの鍵、`renderDaytime`＝状態の帯、`setBadge`、`onTodoTap`、`renderShop` の未入荷の影）。`src/game/kitchen.ts`（タブ `tab`・`seenWorkDay`、NEW／作れるバッジ、手銛前は「買い物」のみ）。`src/styles.css`（末尾に F3 の節。旧 `.pt`・`.hub`・`.daytime` などは削除）。
- **F4 への接続点**：`Game.onTodoTap()`（「今やること」カードと鈴のタップ。今は従来の章カードと同じ動き）を編集長の吹き出しを開く呼び出しに差し替える。しおさい亭の `#k-okami`（女将さんの吹き出し）も F4 の吹き出しの見た目に合わせる。
- **セーブ形式**：変更なし（キーも項目も）。
- **挙動の変更**：実績の「N / M」はバッジをやめ `#open-album` の `title` に。しおさい亭・掲示板は未解放でも `hidden` にせず `.locked`（鍵つき）にして、押すと案内の吹き出し（toast）。ボート画面の「次の入荷／目標」は「今やること」カードの下の行へ。
- **確認**：新規 `scripts/probe-fix2-f3.cjs` 22/22（390×844 の 4 項目・鍵つきドック・夜の案内・ショップの影・しおさい亭のタブとコントラスト・横長）。回帰：probe-phase9 84/84、phase11-final 33/33、fixes 20/20、fix2-f1 30/30、f1b 8/8、f2 12/12、debug 34/34（album バッジの確認先を `title` に更新）、s8 エラー 0。地形には触っていない。スクリーンショット：`docs/screenshots/fix2-f3-*.png`。
- **注意**：プローブはクラウドでは前面（フォアグラウンド）で実行すること（バックグラウンドだと待機中に進まない）。`probe-phase7.cjs` は `/tmp/probe-env` の playwright-core を前提にしていて、この環境では動かない（既存のまま）。
- **次**：F4（吹き出しの基盤と編集長）。

## 修正バッチ2 F1 追加修整 F1b（`claude/fix2-f1b`、2026-11-28、**実装済み**）
- **何か**：F1 の実機確認で出た (41)〜(44)。(40)（ウニ漁中は光景などのイベントを起こさない）はトラッカーに記録のみで、実装は F7。
- **変えた所**：`styles.css`（基準 px：シャッター 96→76.8・小画面 60→48、移動ボタン 58→43.5・小画面 46→44、一時停止ボタンも `--ctl-k` 連動で同寸、下限 44→36px、`#reticle.idle .c` 不透明度 0.22）、`Game.ts`（`UI_REBASE`、`loadSave` で旧 `ui` を 新倍率＝旧倍率×旧基準÷新基準 に換算して `ui.base = 2` の印、reticle の `idle` 切り替え）、`index.html`（左上はエリア名→水深の順）。
- **セーブ形式**：`ui` に `base?: number`。`base` が無い（<2）ui を一度だけ換算（0.8／0.75 → 1／1）。
- **確認**：新規 `scripts/probe-fix2-f1b.cjs` 8/8、`probe-fix2-f1`（数値の期待値を新基準に更新）30/30、`probe-phase9` 84/84、`probe-phase11-final` 33/33、`probe-s8` エラーなし。地形は触っていない。
- **注意**：下限を 36px にしたので、移動ボタンのスライダー 70% は約 36px（旧 44px 下限では 100% 未満が効かなかったため）。

## 修正バッチ2 F2（`claude/fix2-f2`、2026-11-28、**実装済み**）
- **何か**：潜水中の操作と置き物 3 件（(31)(11)(14)）。設計書の暫定値をそのまま採用。
- **変えた所**：`Game.ts`（`STICK`：スティックの前後は水平、|pitch| 50°〜70° で縦にも。テストフック `surfaceAt` を追加）、`world/flora.ts`（`PLACE`・`footMin()`：足元 5 点の最小値＋傾き×半径だけ埋める。巨大昆布の根元も。ボートの揺れ `update`、`placeBoat` で錨を置き直す）、`world/surface.ts`（`surfaceFootAt()`）、`game/missions.ts`・`life/creatures.ts`（ウニ・無脊椎は足元の最小値の側へ）、新規 `world/anchor.ts`（`BoatAnchor`・`ANCHOR`：錨綱と錨、2 メッシュ・102 三角形、ミニマップには出さない）。
- **セーブ形式**：変更なし。
- **確認**：`terrain-dump.ts` の前後比較（z ≥ -60 の 100,003 点）で `cmp` 一致（差分 0）。新規 `scripts/probe-float.cjs`（浮きの計測。0.15m 超が全体 1951→99 件、サンゴ類の大きな組は 521→26 など、ウニ漁のウニは 0 件）と `scripts/probe-fix2-f2.cjs`（12/12）。回帰：`probe-phase9` 84/84、`probe-phase11-final` 33/33、`probe-fix2-f1` 30/30、`probe-debug`、`probe-s8`。
- **残り**：浮きは 0 にはなっていない（サンゴのじゅうたんで最大 0.4m が 2% ほど）。深く埋めすぎるとサンゴが隠れるため `PLACE`（flora.ts）の `corner`・`tilt` で調整する。氷・昆布の冠などもともと底に付かない物は計測から別扱い（hover）。
- **次の一手**：F3（メニュー画面・ショップ・しおさい亭の見た目）。F4 の前。

## 修正バッチ2 F1（`claude/fix2-f1`、2026-11-28、**実装済み**）
- **何か**：表示・文言・数値の小さな直し 13 件（(1)(5)(6)(8)(9)(12)(13)(19)(21)(25)(27)(33)(34)）。設計書の暫定値をそのまま採用。
- **変えた所**：`styles.css`（HUD を一段小さく、`--shutter-k`・`--ctl-k`、エアの数字を flex 中央寄せ、点滅の廃止、設定画面）、`index.html`（設定画面・歯車ボタン・方位/最大水深の行と「図鑑を見る」の削除）、`Game.ts`（`AIR_WARN`・`NARCOSIS`・`UI_SCALE` の定数、`airWarnings()`、`dexDirect`、`bindSettings()`/`applyUi()`、セーブ `ui`）、`kitchen.ts`（`BOARD_DAY = 5`）、`chests.ts`（glint 削除）、`photoScore.ts`（S 70・A 55・B 40）、`story.ts`（ENDING）、`core/audio.ts`（`warn(strong)`）、`debug.ts`（リセットで `ui` を残す）。
- **セーブ形式**：`ui?: { shutter: number; ctl: number }` を足しただけ（キー `blue-depths-save-v1` はそのまま）。
- **確認**：`scripts/probe-fix2-f1.cjs`（新規）と既存プローブ。`probe-phase6`・`probe-phase7` は `/tmp/probe-env` の固定パスを使うため、この環境では起動しない（F1 とは無関係の既存の事情）。
- **次の一手**：F2（潜水中の操作と置き物 (11)(14)(31)）。

## 修正バッチ2の設計（`claude/fix-batch2-design`、2026-11-28、**設計のみ・実装はまだ**）
- **何か**：ユーザー実機確認の修整依頼 39 件（最初の 34 件＋同日の追加 (35)〜(39)）。原文はトラッカー末尾の「実機確認後の修整（2026-11-28 ユーザー実機確認）」に全件そのまま転記（状態はすべて未着手）。設計は `dive/docs/FIX-BATCH-2-DESIGN.md`（手順 F1〜F13、各手順に現行実装の確認結果と変更方針）。判断は要確認事項 CV〜DR。
- **次の一手**：F1（表示・文言・数値の小さな直し）から順に、手順ごとにブランチを切って実装。F4（吹き出しの基盤）は F5・F6・F7・F8 の前提。F3 は F4 の前（吹き出しが指す先の配置を先に決める）。
- **注意**：依頼文の「項目5（光景の確率化と円の表示条件）」は原文の (4)。(39) は「ボタンを減らす」ではなく「見やすさ」が目的（ユーザーの補足）。洞窟のレア種・鯨骨生物群集の新種は Phase 12 の照合手順で別ブランチ。

## テスト用デバッグ機能（`claude/debug-panel`、**完成版で削除する**。要確認事項 CU）
- **何か**：ボート画面の「デバッグ」行（進行度0にする／全部解禁済みにする／診断表示）の下に、折りたたみパネル「テスト用デバッグ」を追加。所持金（任意額・+10,000・+100,000）、図鑑の割合（0〜100%、図鑑の並びの先頭から発見済み／減らすと末尾から取り消し）、ストーリーの章（クリア数）、しおさい亭の評判（Lv1〜6）、装備（全部持つ／全部手放す）、マップ（全発見／ラグーンだけ）、宝箱・特別な光景・写真スポットの取得状態リセット、日数、時間帯（朝・昼・夕方・夜）。すべてボタン内 2 タップ確認で、実行するとセーブを書いてページを読み直す。**セーブ形式は変えていない**（既存の項目 `money`・`found`・`storyMain`・`storyRead`・`storyClaim`・`rep`・`story`・`owned`・`airLv`・`discovered`・`visited`・`chests`・`sceneHints`・`scenes`・`spots`・`day`・`clock` への書き込みだけ）。
- **置き場所**：コードは `src/game/debug.ts`（`installDebugPanel`）。接点は `src/game/Game.ts` の `DEBUG-PANEL:BEGIN`〜`END` の 2 か所（import と呼び出し）、`index.html` と `src/styles.css` の `DEBUG-PANEL:BEGIN`〜`END`。`Game.ts` の `Save` 型は debug.ts のために `export` した（外しても害はない）。`ui/diag.ts` はボタンがなくても動くようにした（`button` が null 可）。
- **除去手順**（完成版の前、ユーザーの指示を受けてから）：
  1. `src/game/debug.ts` を削除。
  2. `src/game/Game.ts` の `DEBUG-PANEL:BEGIN`〜`DEBUG-PANEL:END`（import 1 か所・`installDebugPanel(...)` 呼び出し 1 か所）をマーカーごと削除。
  3. `index.html` の `<!-- DEBUG-PANEL:BEGIN` 〜 `<!-- DEBUG-PANEL:END -->`（既存の「デバッグ」行を含む）を削除。
  4. `src/styles.css` の `/* DEBUG-PANEL:BEGIN` 〜 `/* DEBUG-PANEL:END */`（`.debug-row` を含む）を削除。
  5. （任意）`Game.ts` の `export type Save` を `type Save` に戻す。診断表示は `?diag` の URL でも出せるので、ボタンを消しても `ui/diag.ts` はそのまま動く。
  6. `scripts/probe-debug.cjs` を削除し、`probe-phase7.cjs`・`probe-phase11-final.cjs` の「reset-save／unlock-all」を使う項目を外す。`npm run artifact`・`probe-phase9`・`probe-s8` で回帰を確認し、`play.html` を再ビルド。
  7. 要確認事項 CU・トラッカーの「テスト用デバッグ機能」の節に「削除済み」と記す。
- **検証**：`scripts/probe-debug.cjs`（各操作がセーブとゲームの値に効くことを確認）、地形は `terrain-dump.ts` の前後比較で z ≥ -60 の 100,003 点が差分 0。
- **注意**：章を 0 にすると `dives` も 0 にする（第 1 章の条件が「ダイブ 1 回」のため）。章を下げても、条件を満たしていれば次の `advanceStory`（潜水後・ボート画面）でまた進む（図鑑・写真が条件を満たしているため）。章・評判を変えて確かめるときは、図鑑の割合などの条件もあわせて下げる。時間帯を夜にしてもライト（torch）がないと潜れない。評判・食堂は手銛（spear）を持っていないと出ない。

## Phase 11 の仕上げ（`claude/phase11-final`、`main` 1f06a73 から）— Phase 11 完了
- **チェック**：トラッカーの Phase 11 の 57 項目のうち 51 項目を確認してチェック。**未チェックの 6 項目は Phase 12 に依存**（サンゴ・ヤギの図鑑、サンゴ礁への種の偏り、照合・重複登録・幼魚成魚・生息環境）。Phase 10 (3)(4)・Phase 9 の項目は `probe-phase10` 12/12・`probe-phase9` 84/84 の再実行で回帰なし。根拠は各項目の注記（トラッカー）。
- **新規プローブ** `scripts/probe-phase11-final.cjs`（33 項目。Phase 1〜3 に専用プローブがなかったため）：新規開始・チュートリアルのコーチ（8 ステップ × 5 画面サイズ）・チュートリアル 3・順序・女将さんの段階的な話・夜／朝／ライトのボタン・編集長の報酬とコツ・掲示板・ショップ解放（45／60／30 種）・「？？？」・点滅なし・エア表示・フロート・全部解禁・リセット・マップ端・アルバム・固有魚 10 種・撃退の対象判定。
- **既存プローブの結果**（この環境で実行、`PROBE_CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome NODE_PATH=/opt/node-tools/node_modules`）：phase9 84/84、phase11 44/44、phase10 12/12、phase6 16/16、phase7 11/11、fixes 20/20、phase5d・5e 全 PASS、phase4-dark 全 PASS、s8 エラー 0（呼び出し 103／三角形 309k、テクスチャ 37.6／18.5 MB）。**変更前から落ちるもの（プローブ側の古さ）**：phase4 の暗所 2 件（専用の phase4-dark が通る）、phase5 の「マップ端のトースト」（テレポート直後にコールドトーストが上書き。実際の壁は新プローブで確認）・「アルバムの行数」（別のマップを先に訪れて増える）・「金のフィンの速さ」、phase5b／5c のトースト競合と浜（z=-58 は Phase 9 で浜の手前）。いずれもゲーム側の不具合ではない。
- **レビュー（reviewer＝Opus、読み取り専用）の判断**（詳細は要確認事項 CP〜CT）：bite・lethal は据え置き。撃退の窓に欠陥（水中銃×サメ・大物用×ダンクルオステウスは突進の開始時にもう窓の内側＝早押しでも成功）→ `FISHING.tools.*.repelReach`（手銛 2.2／水中銃 3／大物用 4m）に分離、ジャストを速さ×0.3 秒（上限 1.2m）に。威嚇中の撃退を禁止、HUD を撃退用の表示に、オキザヨリのライト消灯の同フレーム突進（`else` 抜け）を修正。シャークシールドはジャスト帯を全部含むのでジャストが取れない（CS、現行のまま）。残した点（CT）：タコ拘束中の lethal、撃退対象の優先、オキザヨリの窓。
- **コード変更**：`game/fishing.ts`（`repelReach`・`justSec`）、`game/Game.ts`（`repelInfo`・`repelling`・`tryRepel`・HUD）、`life/creatures.ts`（`else if` 1 か所）。`probe-phase11.cjs` の窓の距離を新しい値に合わせた。
- **地形は不変**：`scripts/terrain-dump.ts` の変更前後を `cmp` で比べ、z ≥ -60 の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0（一致）。
- **play.html**：`npm run artifact` → `node scripts/make-artifact.mjs dist dist/play.html --page`（`--page` 必須）で再ビルドして置き換え。GitHub Pages の反映は md5 で確認（PR 本文に記載）。
- **未確認**：実機の手触り（撃退の窓・ジャスト・メガロドンの一撃・綱切りモーション・イルカの追従）はユーザ確認リストの Phase 11 の節。
- 次の一手：Phase 12。Phase 12 の手前で止めてユーザーの確認を待つ。

## Phase 11 の「攻撃・撃退」（`claude/phase11-attack`、`main` 0059fa8 から）
- **bite の差別化・lethal・エアの床**：モンガラ 6／ゴマモンガラ 10／オキザヨリ 8／ツマジロ 25／ヨゴレ 35／オオメジロ 40／ダンクルオステウス 80（chance・range・speed は不変）。`SpeciesDef.aggro.lethal` をメガロドンに付け、ヒットで `air = 0` → 既存の `endDive('blackout')`（専用文案なし）。`Game.ts` の `handleEncounters` の aggro ヒットだけ床を 1 → 0 に。タコの grab・銛の haul の床 1 は維持。
- **撃退**：`Game.ts` の `tryRepel`（`fireSpear` の先頭から呼ぶ）。突進中（mode 2）の aggro 個体が対象で、体表換算距離（距離 − size×0.45）≤ 射程かつヒット判定距離（size×0.45＋0.55）に届く前なら撃退。成功で即 mode 3＋`Agent.repelT`（30 秒、ジャスト＝ヒット距離＋1.2m 以内は 90 秒）。`creatures.ts` の aggro 発動条件と `bloodIn` が `repelT` を見る。段階は `FISHING.tools.*.tier`（0/1/2）と `repelTier(def)`（lethal・rarity 4 のサメ＝2、ほかのサメ＝1、その他＝0）。段階不足は空振り＋ヒント、窓の外は空振り、いずれもリロードを消費。数値は `FISHING.repel`。水中銃・大物用水中銃のショップ説明に撃退を追記。
- **検証**：`terrain-dump.ts` の前後比較で z ≥ -60 の 100,003 点が `cmp` 一致（差分 0）。新規 `scripts/probe-phase11.cjs` 44/44（bite・lethal から blackout・床・段階別・窓・ジャスト・クールダウン実時間・シールド併用）。`probe-phase9`・`probe-s8` の結果は PR 本文に記載。
- **未確認・注意**：実機の突きやすさ（窓の広さ・ジャストの 1.2m）は未確認（体感で広すぎ・狭すぎなら `FISHING.repel` と各道具の `range` を調整）。撃退の窓は距離だけで判定し、命中率の乱数は使わない（要確認事項 CM）。territory の「威嚇中」（突進前の mode 2）も撃退の対象になる。プローブの注意：blackout の後は再潜水が通らないので、`probe-phase11` は blackout の確認を最後に置いてある。
- 次の一手：Phase 11 の残り（総合確認・バランス調整の各項目）。Phase 12 の手前で止めてユーザーの確認を待つ。

## Phase 10 の (3)(4)（`claude/phase10-34`、`main` 0055e12 から）
- **(3) ウミガメの綱切り**：タップ起点のナイフ動作は Phase 3 からあった（`startCut` → `cutTime` 1.8 秒・3 ストローク）。追加：①`missions.ts` に綱 3 本（海底の杭から甲羅へ。2 分割の細い円柱）。ストロークの中ほど（k = 0.5/3, 1.5/3, 2.5/3）で 1 本ずつ切れ、海底側は沈み・甲羅側ははね返って 0.8 秒で消える（`cutFx()`）。②`Game.ts` のナイフは、タップ直後に前へ突き出す（lunge）→ 画面を横切る大きな振り、綱が切れる瞬間にシェイク 0.22。`MISSION.rescue` の数値・条件（reach 2.4 m、報酬 3500、頻度 5%）は不変。
- **(4) イルカ**：コード変更なし。`CURIOUS = { startR 25, follow 30, leaveR 45, cooldown 120, side 5, away 60 }`（`creatures.ts`）。実測（`probe-phase10.cjs`、ダイバー静止 240 秒）：1 秒目にフォロー開始 → 31 秒目に離脱（30 秒）、周回角は最大 120°（延々回らない）、離脱後は 68 m まで離れ、クールダウン 120 秒の間は戻らない。240 秒で 1 エピソード・合計 30 秒。
- **検証**：`terrain-dump.ts` 変更前後で `cmp` 一致（z ≥ -60 の 100,003 点、heightAt・surfaceTopAt・chartHeightAt 差分 0）。`probe-phase9` 84/84、`probe-s8` 完走（エラーなし）、新規 `probe-phase10` 12/12。テストフックに `cutFx`・`curiousConsts` を追加。
- 次の一手：Phase 11（攻撃・撃退の実装＋総合確認）。Phase 12 の手前で止めてユーザーの確認を待つ。

## Phase 9 の進捗（S0〜S7 は `main` にマージ済み、S8 は `claude/phase9-s8` で PR・マージ。Phase 9 完了）
- **S8（仕上げ）実装済み**（ブランチ `claude/phase9-s8`、`main` 2cd57ba から）。**ソースは変えていない**（ドキュメントと `play.html` のみ）：`scripts/terrain-dump.ts` を Phase 8 完了 `c95dde2` と今の先端で比べ、`z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0（`cmp` 一致）。
  - トラッカーの Phase 9 の 9 項目を確認してチェックし、実機未確認の点（fps・見た目・出会い数）と後続への送りを注記。`要確認事項.md` に CH（mangrove の写真スポットの座標変更）、`ユーザ確認リスト.md` に Phase 9 の節（実機で見てほしい 6 点）、`README.md` にマップの説明、`DESIGN.md` に 2 項目を追記。`dive/play.html` は `npm run artifact` → `node scripts/make-artifact.mjs dist dist/play.html --page` で再ビルドして置き換え（`--page` を付けないとスマホで 980px 幅になる）。
  - プローブ：`probe-phase9` と `probe-s8` の結果は PR 本文に記載（回帰なし）。
  - 実機で見てほしい点：砂州の形・滝つぼの足元・河口の魚の配置・E1/R3 の fps・河口と川の見た目（`ユーザ確認リスト.md`）。
- **S7（性能計測）実装済み**（ブランチ `claude/phase9-s7`、`main` 0f056ca から。設計 §6・§7 S7）。**地形は変えていない**：`scripts/terrain-dump.ts` の変更前後を `cmp` で比べ、`z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0（完全一致）。`layout.ts` は触っていない。
  - **計測**（新規 `scripts/probe-s7.cjs`：地点ごとに新しいページで潜り、4 方向の最悪値。生き物を入れた状態。`SITES=E1,R3` で絞れる、`SEQ=1` で地点を順に移動する「渡り歩き」）。スマホ縦（390×844）、SwiftShader。**5 地点とも §6.1 の予算内**：

    | 地点 | 呼び出し（影なし／≤140） | 三角形（≤350k） | 影パス 呼び出し／三角形（≤35／≤100k） | 生き物 呼び出し／三角形（≤50／≤90k） | テクスチャ 全体／生き物（≤40／≤20 MB） | 生成済みの種（≤120） |
    | --- | --- | --- | --- | --- | --- | --- |
    | E1 マングローブ | 31 | 87.8k | 9 ／ 62.5k | 7 ／ 12.0k | 30.3 ／ 11.1 | 31 |
    | E2 河口 DP | 22 | 41.7k | 5 ／ 16.0k | 6 ／ 5.1k | 31.3 ／ 12.2 | 37 |
    | R1 下流の淵 | 32 | 39.1k | 9 ／ 22.3k | 8 ／ 5.0k | 31.2 ／ 12.0 | 38 |
    | R2 中流の瀬 | 38 | 52.4k | 10 ／ 40.2k | 9 ／ 11.1k | 31.1 ／ 12.0 | 39 |
    | R3 滝つぼ | 41 | 53.1k | 9 ／ 37.7k | 10 ／ 7.0k | 29.1 ／ 10.0 | 26 |
    | （参考）サンゴ礁 | 99 | 303k | 26 ／ 55.9k | 22 ／ 15.8k | 38.3 ／ 19.1 | 111 |

    河口・川はサンゴ礁より軽い（ジオメトリは植生が主で、三角形の最大は E1 の影パス 62.5k）。`probe-phase9` の予算項目（景色と地形だけ）も 84/84 のまま通る。
  - **テクスチャ容量の超過（S4 の 40.2／21.1 MB）の切り分け**：河口・川の地点そのもの（新しいページで潜る＝冷間）は 29〜31 MB／10〜12 MB で超過なし。超過は **「渡り歩き」で生成済みの種が溜まる**ことが原因だった。`evict()` は「90 秒離れた種」しか捨てないので、サンゴ礁 → 河口 → 川と移動すると前の地点の種が残り、変更前は 184 種・44.0 MB／24.8 MB まで膨らんだ（上限 120 種・予算 40／20 を超える）。また 320×160 の魚（0.4m 以上）が多い川の種で、120 種ちょうどでも生き物 20.2 MB と上限をわずかに超えた。**直し**（`game/render.ts` の `KEEP`、`life/creatures.ts`）：(1) 種のテクスチャの合計が `KEEP.texMB = 11`（アトラス 8 MB と合わせて 19 MB）を超えているときは、種数が 120 以下でも「10 秒離れた種」（`idleTexSec`）から捨てる（通常は 90 秒のまま）、(2) そのとき「見える前の種」の事前生成を止める。近くの種は捨てない。結果：渡り歩きの最大が 44.0／24.8 → 38.1／19.0 MB（サンゴ礁 → E1 → E2 → R1 → R2 → R3 → サンゴ礁）。見た目は変わらない（遠い種を早めに捨て、近づけば作り直す＝Phase 8 ⑥ の仕組み）。
  - **サンゴ礁だけ残る小さな超過**：サンゴ礁の密集地（`(0,-6,150)`）に 140 秒とどまると生き物 20.6 MB（全体 39.7）になることがある。見えている種は捨てられないため（変更前も 20.4）。冷間では 19.1。`probe-s8`（`setState('reef')`）は全体 38.6／生き物 19.5 MB。予算の 20 MB には 3% 届かない場合があるが、全体は 40 MB 以内。
  - **要確認事項 CF（大きい地図）**：世界が 860×1740 m（比率 0.49）なので、横長画面では全体が約 3 分の 1 の幅になる（`minimap.ts` の `drawBig`）。縦画面（スマホの主）は幅 390×高さ 844 で全体がほぼ画面いっぱい。**直し**：知っている行き先・ボート・自分を囲む範囲（200m の余白つき）に拡大する（全体表示より小さくならない、全部知っていれば従来の全体表示）。付随して、地図の点・ラベルの位置が描画した画像と同じ原点で計算されるようにした（以前は余白 `M` の分だけずれうる式だった）。全部知っているときの横長は幅が約 260px のまま（世界が縦長なので。回転や拡大縮小の操作は作っていない＝CF の暫定決定を継続、要確認事項に記載）。
  - **海図の生成時間**（変更前 = Phase 8 完了 `c95dde2` と同じ計り方、VM、各 5〜6 回）：変更前 281〜438 ms（中央値 327）→ 変更後 339〜464 ms（中央値 372）で **+14%**（予算 +25% 以内）。世界の画素数は +42%（158k → 239k の高さ格子、チャート 245k → 348k px）。対策：島の奥（z < −100 で x < 140 または x > 460）の高さ格子を 5 m（x < 100・> 500 は 10 m）で間引いてコピー（陸と水の判定が変わる点 0、高さの差は最大 1.0 m）、島のまだら模様のノイズを 5 m ごとに 1 回。起動時間（フック出現まで）は変更前 17〜19 s・変更後 17〜20 s で差なし（ヘッドレスの揺れの範囲）。
  - **プローブ**：`probe-phase9` 84/84、`probe-s8` 全項目（呼び出し 100／三角形 306k／影パス 26 コール・54k／テクスチャ 38.6・19.5 MB、ページエラー 0）。`probe-phase8` は変更前と同じ 5 件（deep の描画増加・潜水中のシェーダ増加・影の植生 30m・L2 の段・照準対象の L0）が落ち、ほかは通る。`④ 宝箱は 1 個 1 メッシュ` は期待が 10 個固定で S6（12 個）から落ちていたのでプローブ側を 12 に直した。新規：`scripts/probe-s7.cjs`（地点別の予算）、`scripts/probe-s7-boot.cjs`（起動と海図の生成時間）。
  - **未確認・注意**：実機の fps（ヘッドレス SwiftShader では 1 fps 前後で測れない）は S8 のユーザ確認リストに載せる（E1・R3）。`probe-phase7` はこの環境にモジュールパス（`/tmp/probe-env`）がなく未実行。
  - 次の一手：S8（仕上げ。README・DESIGN・トラッカーのチェックと注記・要確認事項 BN〜CD・ユーザ確認リスト・`dive/play.html` の再ビルド）。
- **S6（システム連携）実装済み**（ブランチ `claude/phase9-s6`、`main` 6f39ce6 から。設計 §5・§7 S6）。**地形は変えていない**：`scripts/terrain-dump.ts` の変更前後を `cmp` で比べ、`z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0（完全一致）。生き物の定義は変えていない。
  - **川の銛の禁止**：`Game.ts` の潜水ループで、川のゾーンにいる間は `btn-tool` を隠し、銛を持っていてもカメラへ戻す（`riverBan`）。川に入ったときにトースト「川では銛は使えない（川の漁は漁協の決まりで禁止）」を 1 潜水に 1 回。河口は海と同じ（ボタンが出る）。食堂の注文候補（`kitchen.ts` の `pool`）から `zone === 'river'` を除いた（河口は残る）。
  - **写真スポット 2**：`spots.ts` に `mangrove`「マングローブの根の迷路」（河口 ¥600）・`waterfall`「滝つぼの光の泡」（川 ¥800）。**設計の座標からのずれ**：mangrove は設計の `(228, -180, h1)` が陸（`heightAt` ≈ +2）だったので、マングローブの `Homes` が集まる水域の `(262, -192)`・`y -1` に変えた。waterfall は設計どおり `(222, -615, y -3)`。
  - **宝箱 2**：`chests.ts` に `c_estuary (318, -240)`・`c_river (268, -458)`（手記のヒント箱）。手記は自分のマップの光景を優先して指す（河口→`akameeyes`、川→`ayurun`）。
  - **特別な光景 2**：`story.ts` の `SCENES` に `akameeyes`「闇に光る赤い目」（河口・夜・アカメ 1・¥12,000）、`ayurun`「瀬を上るアユの群れ」（川・昼・アユ 40・¥9,000）（chance 0.2、手記つき）。`scenes.ts`：`SCENE_AT` に固定位置（河口の流木の山 `(318,-240)`、川の瀬 `(258,-420)`）、`update` に 2 つの動き（アカメは流木の陰に 1 匹、アユは瀬で上流を向いて群れる）を足した。既存の「初回 1/3」の仕組みはそのまま。
  - **宝箱・拾い物の海図**：拾い物の箱から出る海図の候補（`chartCandidates()`）を、生き物のいるマップ（`SPECIES` にそのゾーンの種がある）に限った。河口・川はどちらも種が入ったので候補に入る。
  - **依頼**：`quests.ts` — ごみ拾いに河口・川、`survey`・`photo` の候補ゾーンに河口・川、`placeIn` の水深を河口 −8〜−1.5・川 −6〜−1.2 に。`missions.ts`（潜水中）— 河口は `trash`×2、川は `trash`×1 を提案に足し、ごみの置き場所は河口・川では水深 −1.2 より深い所を選び直す。
  - **LORE 2 行**：`kitchen.ts` の `LORE` に女将さんの 2 行（図鑑 20 種・25 種で解放）。**海図の地名** `ZONE_LABELS` に河口 `(300,-160)`・川 `(262,-470)`。ボート画面のアイコンと色・`ZONE_ORDER`・`PROTECTED_EXACT`・`DIET_EXACT` は S4・S5 で済んでいた。
  - **S2 レビューの修正**：Low-1 `Game.ts`：逆らい泳ぎのエア増を「`zoneAt` が river のとき」にだけ適用（0.3 m/s の閾値をやめた。河口の 0.15 m/s には掛からない。川は流れが 0.2 m/s の淵でも掛かる）。Low-2 `environment.ts`：滝の foam を `zone === 'river'` の中でなく `riverDist().d < w` で見る形にした（滝つぼの縁で zoneAt が一瞬ずれても視程低下が消えない）。
  - **テストフック追加**：`riverDist`・`chartCandidates`・`orderPool`・`makeQuest(known, seed)`。`probe-phase9.cjs` に S6 の項目を追加（全 84 項目 PASS）：Low-1・Low-2、銛（河口で出る・川で隠れる・トースト・戻る）、食堂の注文、拾い物の海図、掲示板（河口・川の survey／photo／trash が出て、ごみの円が水の中）、写真スポット・宝箱・光景（水中・初回だけ払う・二度目は払わない・手記が自分のマップの光景を指す・光景が水中に出る）。
  - **未検証・注意**：実機の fps・見た目は未確認（S7・S8）。光景 2 つの見た目（アカメの目の光・アユの群れの向き）は同期キャプチャで見ていない。川の依頼の「円が水の中」はごみ拾いだけ確かめた（survey・photo の円は `dp` の位置）。
- **S5（川の生物）実装済み**（ブランチ `claude/phase9-s5`、`main` f30beb6 から。設計 §4.3・§4.5・§3.3・§7 S5）。**地形は変えていない**：`scripts/terrain-dump.ts` の変更前後を `cmp` で比べ、`z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0（完全一致）。河口の種（S4）・景色・Homes（S3）の定義は変えていない。
  - 川の 24 種（魚 19）：`species13.ts` の `ESTUARY_RIVER_SPECIES` に追加（`river()`＝川らしいヒント・生息の文言、`nightly()`＝`when: 'night'`）。魚 19：コイ・ゲンゴロウブナ・ニゴイ・ナマズ・ウナギ・ギギ（夜のみ）・ドジョウ・ニッポンバラタナゴ・メダカ・アユ・オイカワ・ウグイ・カワムツ・カマツカ・カワヨシノボリ・ヤマメ・イワナ・アブラハヤ・カジカ。魚以外 5：ミナミテナガエビ・モクズガニ・サワガニ・ドブガイ・オオサンショウウオ。住みかは全種が `Homes` の名前（`riverLow`／`riverSand`／`riverStones`／`riverRiffle`／`riverPool`／`riverUp`／`reed`）を `region` で直接指定。川の固有の魚（点の `zoneAt` で数えた 80% 基準）は 19（設計の目標どおり）、河口 14・ラグーン 22 と、すべて 10 種以上。
  - **体型 3 つ**：`species2.ts` の `B` に `carp`・`salmon`・`catfish`（`loach`＝ドジョウは `carp` の体高を 0.12 にした派生）。`FishShape` に `barbels`（ひげの対の数、口の両わきの細い板 2 三角形ずつ、L0 のみ）を追加。ナマズ・ギギ・コイ・ニゴイ・ドジョウが使う。三角形は全魚が上限以内（既存の生成魚の仕組みのまま。実測は 1,296〜1,730 で、体長 0.4m 以上のナマズ・コイ・ニゴイ・ウナギは 2,500 以内、0.4m 未満は 1,500 以内）。
  - **オオサンショウウオ（川のヌシ）**：`models.ts` に `buildSalamander()`（kind `inv`、平たい胴＋広い頭＋短い脚 4 本、約 430 三角形。設計の 1,100 に収まる。L1 は作らず L0 のみ）。rarity 3・体長 1.0m・`crevice`（滝つぼの岩の下に固定）。**保護対象**：`fishing.ts` の `PROTECTED_EXACT = new Set(['アカメ', 'オオサンショウウオ'])`（完全一致）。kind が `inv` のため `edibleInfo` が先に「銛で獲るものではない」を返していたので、`kind !== 'fish'` でも完全一致の保護種は `{ok:true, protected:true}` を返す 1 行を足した（持ち帰ると没収・罰金・評判減）。夜に岩の下から出て歩く動きは作っていない（設計 §4.3 の備考。必要なら S6 以降）。
  - **餌の完全一致**：`bait.ts` の `DIET_EXACT` に コイ・ゲンゴロウブナ・アユ＝海藻だんご、ナマズ・ウナギ＝魚の切り身（アカメは S4）を追加。部分一致の語の表には足していない（コイボウミウシ・チンアナゴ・フウセンウナギ・ヘコアユなどに当たらないことをプローブで確認）。
  - **魚が上流を向く処理（設計 §3.3）**：`creatures.ts` の `orient` に、川の `school`・`solo` の魚が止まり気味（速さ < 0.35）のとき `flowAt` の逆向き（上流）へ向く重み（0.6〜1.0。遅いほど強い）を足した。押し流しはしない。プローブ：止まった魚 114〜128 匹の向きと上流の角度が平均 26.9〜27.7°（要件 45° 以内）。
  - **アユの縄張り**：`aggro: { kind: 'territory', chance: 0.2, range: 2.2, bite: 0, speed: 1.6 }`。`bite: 0` は「体当たりの素振りだけ」で、`Game.ts` の `handleEncounters` が `bite === 0` のとき（charge＝トースト 1 つだけ、hit＝軽く押すだけ）エア減少・警報・「噛まれた」表示をしない。
  - **生き物エンジンの補強（S4 のしくみの延長）**：(1) `crevice` の種が河口・川の住みかのとき、サンゴ礁の割れ目ではなく自分の `Homes` の点に固定（ウナギ・ギギ・サンショウウオ）。(2) `reed` は河口と川の下流で共用なので、種は自分のゾーンの点だけを使う（`southHomes`）。川の種は川の最初の 12m と岸寄り 25% を避け、河口の種は川の口から 15m を避ける（群れが隣のゾーンへ泳ぎ出さないように）。(3) 川の群れの徘徊半径 20 → 9m。(4) 浅瀬の静止種・カニが水面から出る岩の上に乗らない（住みかの点へ戻す）、`relocate`／陣形の位置が岸にかからない、岸に乗った個体は即座に水へ戻す（S4 は dt×3 の緩やかな引き戻し）、岩の押し出しで水面上に持ち上げられない。(5) 川の静止種の位置の広がりを 1.2m に。水面上に出る岩の上になる場合は、住みかの周り 1〜3m で水中の面を探す `restSouth`、逃げる静止種はそういう岩・岸の手前で止まる。
  - 図鑑：`ZONE_ORDER` に `'river'` を `'estuary'` の次へ足した（設計 §5.1・BZ は S6 だが、S5 の「全種が図鑑に出る」のため。S4 の河口と同じ扱い）。
  - 検証：`scripts/probe-phase9.cjs` **74/74**（S0〜S4 の 62 項目＋S5 の 12 項目。最後のビルドで連続 6 回実行して毎回全項目パス。途中のビルドでは岸際・岩の上の個体で稀に落ちる揺れがあり、上の補強で直した）。S5 の項目：川 24 種・魚 19・河口 18 のまま／固有の魚（川 18・河口 14・ラグーン ≥ 10）／名前の重複なし／オオサンショウウオの保護と属性／完全一致の餌・保護（部分一致に当たらない）／アユの bite 0 とギギの夜のみ／全個体が水中・床の上（格子と実測の差 0.4m 許容）・川のゾーン内（70%。川幅 14〜22m で岸際は帯の外になる）／全種の三角形（魚 1,500／2,500・サンショウウオ 1,100・無脊椎 1,600）／上流向き（平均 45° 以内）／全 24 種が `findTarget` で撮影対象になる（8 方向から）／図鑑の「川」の見出しと 24 枚。S4 の項目も安定させた（口の近くのラグーン側 z > -100 を河口内とみなす、床との差の許容 0.4m＝格子と実測の差、撮影は 16 方向）。`probe-phase6` 16/16、`probe-fixes` 20/20、`probe-phase8` は変更前の `main`（同じ環境でビルドして比較）と同じ 5 件が落ちる（deep の描画増加・潜水中のシェーダ増加・影の植生 30m・L2 の段・照準対象の L0。いずれも S5 前から）。単一 HTML 3,445 KB。
  - **注意・未確認**：`probe-phase7` はこの環境のプローブ用モジュールパス（`/tmp/probe-env`）がなく実行できていない。川の 1 ダイブでの出会い数（count／groups の調整）は実機で見ていない。サンショウウオは岩の下に固定なので、昼は岩を回り込まないと見えない（設計どおり）。ナマズのひげは細いので遠目には見えない。
  - 次の一手：S6（システム連携：依頼・掲示板・川の銛の禁止・餌と保護の残り・写真スポット・宝箱・光景・LORE・ボート画面の色・`ZONE_LABELS`）。S5 で足した完全一致の表（`PROTECTED_EXACT`・`DIET_EXACT`）に S6 が足す。
- **S4（河口の生物）実装済み**（ブランチ `claude/phase9-s4`、`main` 20097cf から。設計 §4.1・§4.2・§5.4・§5.5・§7 S4）。**地形は変えていない**：`scripts/terrain-dump.ts` の変更前後を `cmp` で比べ、`z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0（完全一致）。景色・Homes（S3）は触っていない。川の種は入れていない（S5）。
  - 河口の 18 種（魚 14）：新種 16 を `src/life/species13.ts`（`ESTUARY_RIVER_SPECIES`。S5 が川の種をここに足す）、ボラ（→`estChannel`）とクロホシマンジュウダイ（→`mangrove`）は `species.ts` の `MAP_MOVES` でラグーンから移した（id は変えていない。ヒントは設計の文言）。魚 14：アカメ・マハゼ・トビハゼ・テッポウウオ・ゴマフエダイ・ミナミクロダイ・シマイサキ・ヒイラギ・サッパ・コノシロ・アナゴ（`when: 'night'`）・ヒメツバメウオ・ボラ・クロホシマンジュウダイ。魚以外 4：ノコギリガザミ・シオマネキ・ヤマトシジミ・マガキ。住みかは全種が `Homes` の名前（`estChannel`／`estFlat`／`mangrove`）を `region` で直接指定（`regionFor` の estuary 分岐は作らず、`fx`・`nf` に `region` を渡す方式。河口の矩形はほとんど陸のため）。`species11.ts` の `fx`・`nf`・`b` を export しただけで、既存の種は変えていない。
  - **ヌシのアカメ**：rarity 3、体長 1.0m、`snapper` 型を細長く、銀灰色、目は赤く光る（`mat.emissive` を新しい uniform `uEyeGlow` で **目（`aFin == 2`）だけ**に足す。`creatures.ts`、他の種は 0 で変化なし）。保護対象：`fishing.ts` に完全一致の集合 `PROTECTED_EXACT = new Set(['アカメ'])` を足して `edibleInfo` で見る（持ち帰ると没収・罰金・評判減）。餌：`bait.ts` に完全一致の表 `DIET_EXACT`（アカメ＝魚の切り身）。どちらも部分一致の正規表現・語の表には足していない（S5・S6 が同じ表に足す）。
  - シオマネキは左右非対称のはさみ（`buildCrustacean` に `fiddler` 引数、大はさみ 1 つ＋小はさみ 1 つ）。種の見た目は設計どおり（`carp` 等の型は川の種の S5）。
  - **生き物が岸に乗り上げない処理**（S4 で必要になった、設計に明記のなかった点）：`creatures.ts` で (1) 河口・川の住みか（`SOUTH_REGIONS`）の群れの目標が岸（`heightFast > -0.9`）に当たったら群れの住みか点に戻す、(2) z < -50 で個体が床 > -0.8（岸・干潟の陸）に流されたら群れの中心へ引き戻す、(3) 泳ぐ個体の初期位置を水中（y ≤ -0.5、床の上）に収める。z ≥ -50 の挙動は変わらない。
  - 図鑑：`ZONE_ORDER` に `'estuary'` を `'lagoon'` の次へ足した（設計 §5.1・BZ は S6 の担当だが、S4 の「全種が図鑑に出る」のために先に入れた。川は S6 で足す）。
  - テストフック：`Game.ts` に `edible(id)`（`edibleInfo` の結果）。
  - 検証：`scripts/probe-phase9.cjs` 62/62（S0〜S3 の 52 項目＋S4 の 10 項目：河口 18 種・魚 14、固有の魚（Phase 5 §6.1 と同じ数え方、群れの住みか点の `zoneAt` で 80%）が河口 14・ラグーン 21（23→21）、ボラ・クロホシの移動、アカメの仕様と保護・餌の完全一致、アナゴが夜だけ、全個体が水中・床の上・河口内（70% 以上）、18 種すべてが `findTarget` で撮影対象になる、図鑑に「河口」の 18 枚）。地形は `cmp` 一致。
  - **未検証・注意**：実機の fps・見た目（スマホ）は未確認（S7 で計る）。生き物を入れた後の予算（§6.1）は S7 で計る。種の見た目（体型・模様・目の光）は同期キャプチャで確認していない（S8 の目視）。保護・餌の完全一致は河口の種だけ（川の種は S5・S6）。クライアントの `ZONE_ORDER` に川はまだ無い（S6）。
  - 次の一手：S5（川の種 24、`carp`・`salmon`・`catfish` の型、`buildSalamander`、魚が上流を向く処理、アユの縄張り）。`species13.ts` の `ESTUARY_RIVER_SPECIES` に足し、完全一致の表（`DIET_EXACT`・`PROTECTED_EXACT`）に川の種（コイ・ゲンゴロウブナ・アユ・ナマズ・ウナギ・オオサンショウウオ）を足す。
- **S3（景色と Homes）マージ済み**（PR #37、ブランチ `claude/phase9-s3`、`main` bb98fb8 から。設計 §2.4・§2.5・§3.1・§3.5・§7 S3）。**地形は変えていない**：`scripts/terrain-dump.ts` の変更前後を `cmp` で比べ、`z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0。`layout.ts` への変更は `estuaryCentreX`・`estuaryHalfWidth` の 2 つの export だけ。
  - `src/world/southScenery.ts`（新規）：配置の計画 `planSouth()`（専用の乱数 `mulberry32(9009)`。既存の植生の配置は 1 つも動かない）と形 4 種。マングローブ `mangroveGeometry`（L0 560 三角形＝幹 8 角×4 段＋支柱根 10 本、L1 88＝根 4 本。頂点色：幹の茶・根元の藻の緑・根の 30% にマガキの白帯）、流木 `driftwoodGeometry`（120）、沈んだ舟 `sunkenBoatGeometry`（72）、ヨシ `reedGeometry`（8）。
  - 置いたもの：マングローブ 210 本（西岸の干潟、間隔 3.4〜4.8m。設計の目安 260 の −19%）／ヨシ 7,475 本（河口の東岸 40 束＋川の下流 25 束）／流木 75 本（河口の `DRIFTWOOD` の 12 か所＋川の下流 8 か所）／舟 1 隻（`(279,-372)`、淵の底 −3.4m。ダイブポイントの線から外した）／丸石 400 個（0.3〜1.2m、中流、浅い瀬ほど多い）／大岩 60 個（1.5〜4m、上流）／水草 500 株（中流、流れの向きに傾けた）。新しい画像は作っていない：マングローブ・流木・舟は岩の PBR＋頂点色の新材質 `mangrove`（シェーダは 1 本増える）、ヨシと水草は海草の葉（`grass`）の材質、丸石・大岩は岩礁の岩の形を縮尺違いで再利用。
  - 当たり判定：マングローブは幹だけ（円柱、支柱根とヨシは通り抜けられる）、流木と舟は球の列、大岩と 0.6m 超の丸石は円柱（`solid`）。**川の中心線から `0.3·半幅` ＋岩の半径の範囲には固い岩を置かない**（遊泳の通り道。プローブで確認）。ヨシ・水草は影を落とさない。
  - `Homes` に 10 本（`flora.ts` の `Homes` 型、`Region` 型、`creatures.ts` の `pickHome`）：`estChannel` 120・`estFlat` 160・`mangrove` 140・`reed` 160（河口 100＋川の下流 60）・`riverLow` 120・`riverRiffle` 120・`riverPool` 100・`riverUp` 80・`riverStones` 160・`riverSand` 100。**設計の表の個数にちょうど一致**。全点が水中（床 < -0.9m、y は床と -0.3m の間）で、`zoneAt` が所属ゾーン。
  - 設計から変えた点：(1) マングローブは 210 本（260 に届かない。間隔 6〜9m だと 260 本は置けず、3.4m まで詰めても西岸の干潟の広さで頭打ち）。(2) 水草は「ケルプのリボン」でなく海草の葉の材質（ケルプの葉は茶色で、川の水草に合わないため）。(3) 丸石は岩の `detail 3`（320 三角形）で遠景は `detail 1`（80）、大岩は `detail 4`（500）で遠景は `detail 2`（180）。遠景の比は 0.25〜0.36（probe-phase8 の ② が 0.42 以下を要求）。(4) ヨシの数は設計の 6,000 より多い（7,475、束の中の本数の上限で決まる）。
  - テストフック：`homesCount(name)`・`homesList(name)`（点の一覧）。`game.flora.south` に配置データ（マングローブ・ヨシ・流木・舟・丸石・大岩・水草）。
  - 検証：`scripts/probe-phase9.cjs` 52/52（S0〜S2 の 45 項目＋S3 の 7 項目：Homes 10 本の個数が ±30%、全点が水中、ゾーン、景色の個数と位置、舟の深さと遊泳路が空いていること、幹・大岩・流木のコライダーが押し出すこと、途中計測の予算）。予算の途中計測（景色と地形だけ、生き物なし）：E1 30 コール／76k 三角形（影パス 9 コール／62k）、E2 24／41k、R1 35／39k、R2 33／44k（影 7／27k）、R3 36／42k。いずれも §6.1 の範囲内。`probe-phase6` 16/16・`probe-phase7` 11/11。単一 HTML 3,422 KB。
  - **未検証・注意**：実機の fps（スマホ）は未確認（S7 で計る）。目視は同期キャプチャ（河口の根・流木・舟・川の瀬・滝つぼの岩）で確認し、マングローブの水面から上の幹は水中からは窓越しにしか見えない。河口の干潟の底が白い砂に見える（S1 の `bottomMaterial` の泥の色が出ていない可能性。S3 の範囲外、S8 の目視で確認）。S6 で拾い物の置き場所に `heightAt < -1.2` を足す（設計 §7.1）。
  - 次の一手：S4（河口の種）。S4 は `Region` に `estChannel` などをそのまま使える（`pickHome` は対応済み）。
- **S2（川の地形・水・流れ・滝）マージ済み**（PR #36、ブランチ `claude/phase9-s2`、S1 の先端 7229984 から。設計 §3・§7 S2）。`layout.ts`：`RIVER_PATH`（設計の 9 点＋滝つぼの終点 `[216,-631,9,7]`）、`riverDist`（半幅・水深・位置 t・下流向き接線）、`riverWeight`、`riverCarve`（断面 `-D(1-(d/w)^2)^0.7`、土手は 3m で +2.4m）、滝の崖 `cliffAt`（`WATERFALL = {x:215, z:-635, h:6}`、長さ 4m の傾斜で +6.5m）を `southTerrain` に `min`／`max` 合成（`z ≥ -60` は不変）。`zoneAt` の river、`bottomMaterial`（下流＝砂と泥／中流＝砂利と小石／上流＝岩）、`flowAt(x, z, out, y?)`（`v = 0.35·3.5/D` を 0.2〜0.8m/s、岸ほど遅く、底 0.5m 以内は 0.5 倍、滝から 6m 以内は離れる向き最大 0.6m/s）、`DIVE_POINTS` に川（300,-340、`yaw: 0`）。`environment.ts`：`RIVER_WATER`（視程 下流 18m → 上流 34m、`riverDist().t` で補間）と滝から 8m 以内の泡（霧の色を最大 25% 白寄りに、視程を最大 40% 減）。`waterfall.ts`（新規）：崖の斜面に沿った幅 6m の落水（加算合成・ノイズを下へ流す 32 三角形）と滝つぼの泡 300 粒（`bubbles` に足さず専用の Points。水面から上の落水は水中からは見えない）。`Game.ts`：押し流し（`FLOW_MIN_DEPTH = 0.5m` より深いときだけ。河口・川で共通）、流れに逆らって泳ぐ間のエア `1 + 0.4·min(1, |flow|/0.8)`（`flowAir`）、初めて 0.5m/s を超えた時のトースト、岸のトースト（`shoreText`：滝から 15m＝「滝の上へは登れない」／川岸／浜）、川でプランクトンの夜光は 0、ボート画面の色とアイコン、テストフック `riverWater`・`flowAt(x,z,y)`。`currentF` には川の流れを入れていない（0 のまま）。
- **S1 レビューの Low 3 件を S2 であわせて修正**：(1) `zoneAt` の河口条件を `z < -60` に（地形の境界と一致。以前は z ∈ (-60,-59) の帯で lagoon が estuary になっていた）。(2) 河口の押し流しは深さを見ていなかった → 河口・川とも `FLOW_MIN_DEPTH` 以上のときだけ押す（水面では押されない）。(3) テストフック `setState` の `DIVE_POINTS[4]`（実は cold）を id 検索（`deep`／`reef`）に。
- S2 の検証：`scripts/terrain-dump.ts` で変更前後を比較し `z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` の差分 0（`cmp` で完全一致）。`scripts/probe-phase9.cjs` 45/45（S0・S1 の 26 項目＋S2 の 19 項目：中心線の水深が表と ±0.3m、river ゾーン 50 点、河口の奥から滝つぼまで 400m 近くつながる（BFS と実際の遊泳）、瀬 0.77・0.80／淵 0.22〜0.31m/s、水面では押されない、逆らうとエア 1.4 倍・順流で 1.0・`currentF` 0、流れのトースト、滝と土手で進めずトースト、視程 18.5→33.5m と滝の泡、発見バナー、ボート画面、開始位置、ページエラー 0）。`probe-s8.cjs` はエラー 0。単一 HTML 3,412 KB。
- S2 で**やっていないこと**（設計どおり後続）：川の浮遊物（流れる細かい粒、§3.3）、魚が上流を向く処理（S5）、種・景色・住みか（S3〜S5）、川の銛の禁止（S6）、性能の 5 地点計測（S7）。滝の落水は水面より上なので水中からは見えず、水面からの見え方の目視は未確認（ユーザ確認リスト・S8 の項目）。
- 注意：プローブで瀬（水深 1.5m）に置くときは、ダイバーの高さを底から 0.7m 以上（y=-0.8）にすること。底から 0.5m 以内は流れが半分になる。
- **S1（河口の地形と水）マージ済み**（PR #35、ブランチ `claude/phase9-s1`、設計 §2・§7 S1）。`layout.ts`：`ESTUARY`・`estuaryU`・`estuaryWeight`・`estuaryCarve`（澪筋 6.8→5m・干潟・砂州と 30m の切れ目・流木の掘れ `DRIFTWOOD`・岸・奥は閉じる）、`southTerrain` で陸と `min` 合成、`zoneAt` の estuary、`bottomMaterial` の泥・貝殻・カニの穴・岸の土（`z ≥ -60` は不変）、`flowAt`（澪筋 0.15m/s 海向きのみ。ダイバーの押し流しは入れた。エア・トースト・生き物の向きは S2）、`DIVE_POINTS` に河口（`yaw: 0`、`DivePoint.yaw` 新設）。`environment.ts`：`ZONE_WATER.estuary = [0.05,0.17,0.13,16]`、`ESTUARY_WEDGE`（1.8m の上下で霧の色と視程 10m／20m、境目で霧 1.4 倍。シェーダ変更なし）。`Game.ts`：上流向きの開始とボートの向き（`placeBoat` に向き引数）、ボート画面の色とアイコン、テストフック `flowAt`・`estuaryWater`。S1 では種・川・景色（S3）は未実装。
- **S0（世界の延長と岸）完了**（設計 `docs/PHASE9-DESIGN.md` §1・§7 S0・§7.1）。`ZoneId` に `estuary`・`river`（`Record<ZoneId>` の表は埋めた。種は 0）、`WORLD.minZ = -660`、`SHORE_Z`・`SHORE_BLOCK`・`landTopAt`・`southTerrain`（陸だけ。河口・川の掘り込みは S1・S2）、`heightCore` のクランプは `z ≥ -60` だけ、ダイバーと生き物の岸判定、浜のトースト、海図の陸の色。
- 検証（Muse が独立実行）：`scripts/terrain-dump.ts`（`rolldown scripts/terrain-dump.ts --format esm --platform node -o x.mjs` で束ねて `node x.mjs out.json`）を変更前後で流し、`z ≥ -60` の 100,003 点で `heightAt`・`surfaceTopAt`・`chartHeightAt` が完全一致（差分 0）。`scripts/probe-phase9.cjs`（S0 の項目）7/7。`probe-s8.cjs` 回帰：岩礁で全可視 102 コール / 301,511 tris、シャドウパス 26 コール / 54,385 tris、§6.1 の予算はすべて満たす。単一 HTML 3,403 KB。
- Sonnet レビュー（PR #34）は safe with caveats。Medium 1 件（流氷の入り江の `z = -60` 段差、最大 2.3m）は `southTerrain` の重み 0 の間に旧クランプを維持する 1 行修正で解消し、再検証済み（x=-326.5 で z=-60/-60.01 ともに -0.90、probe-phase9 7/7、地形照合 0 差分）。レビュー時の `terrain-dump.ts` の絶対パス import も相対パスに修正済み。Low 4 件は要確認事項 CE・CF に記録。
- テストフックに `heightAt(x, z)`・`zoneAt(x, z)` を追加。次は S1（河口の地形と水）。

## 現状
- **Phase 8 は S8（仕上げ）で完了**。S6（写真魚の拡大）はユーザーの判断で中止（PD/CC0 限定では候補 11 種・魚種 8 種のみ。「一部が写真対応になるだけで効果が小さい」ため。既存の写真魚 31 種は維持）、S7（主役 3D モデル）は素材調達が前提の話として保留（要確認事項 BL）。
  - S8 の内容：設計 §5.2 の頂点 AO とシーン（銀色の反射）をシェーダに実装、BI（フラットカードの傾き ±0.26 → ±0.5 rad）、BK（予算 OVER）の解消。予算は設計 §6.1 の全項目を達成（岩礁：三角形 191k／350k、影パス 28 コール・62k 三角形、テクスチャ推定 37.2MB・生き物 18.1MB、§6.4 は 1,225KB、単一 HTML 3,402KB）。手段の詳細は要確認事項 BM（植生 LOD の距離判定の是正が主因、影の植生範囲 30m → 16m、描画テクスチャのミップマップ無効化と縮小、アトラスのミップマップ無効化、WebP 3 枚の再圧縮）。測定は `scripts/probe-s8.cjs`（サンゴ礁の内訳測定）。
  - 次の一手：Phase 9（河口と川マップ。Opus 設計 → 実装）。続いて Phase 10 の (3)(4)、Phase 11（攻撃・撃退の実装＋総合確認）。
- **Phase 8 の S0〜S5 と Phase 10 の (1)(2) を `main` へマージ済み（2026-11-27）**。PR #30（S0〜S5）・PR #31（Phase 10 の (1)(2)）。`dive/play.html` は両方とも再ビルドして GitHub Pages の md5 まで確認済み（S0〜S5 版：3,570KB、Phase 10 込み版：b7af219a）。実機確認はユーザ確認リストの Phase 8 S0〜S5 の節を参照。
  - S5：LOD 3段＋共有アトラス。`probe-phase8.cjs` の S0〜S5 項目は全 PASS（項目3・4の当初 FAIL は検証側の欠陥と切り分け、修正を本体プローブへ取り込み済み）。Sonnet 読み取り専用レビューで高深刻度の欠陥なし。Medium 2件（フラットカードの横姿・コマの再取得）と予算 OVER（岩礁の三角形・テクスチャ容量）は既知事項 BI〜BK として S6／S8 送り（要確認事項.md）。
  - Phase 10 (1)(2)：クジラの歌を距離の二乗で減衰、潜水中の吸気ヒス音（レギュレーターの inhale）を削除。
- **Phase 8 の手順 S3（泳ぎ v2）・S4（生成モデル v2）を実装した**（S0〜S2 の上。2026-11-27 に PR #30 で main へマージ済み）。
  - S3：背骨の線で曲げる頂点シェーダ（`SWIM_V2`）、個体ごとの `aSwim`（位相・振幅・向きの変化・胸びれ）、泳ぎ方の 5 型と周波数 `clamp(f0 + U/(0.7L), 0.6, 4)`、振って→滑る、C 字、C スタート。調整値は `src/life/swim.ts`。海の哺乳類・ペンギン・ウミヘビ・チンアナゴ・魚以外は従来の動き。
  - S4：`buildFish` を v2 に（スーパー楕円の断面・横幅の包絡線・尾柄の隆起・口・格子のヒレと曲線の尾・埋めた目・尾柄のふた・aAO）、`paint.ts` にぼかし・側線・鰓蓋と口の線・ヒレの筋と縁・α の銀色。L1（400 以下）を `rt.geo1` に用意（描画は S5）。三角形は全生成魚が上限以内。
  - 設計から変えた点は設計書 §9.4・§9.5 の「実装時の補足」（尾の振幅に全体倍率 0.8、`pedW` の既定 `min(0.3, ped)`、目の分割 10×5 など）。
  - **未達・注意**：L0 だけで描くので、サンゴ礁の生き物の三角形が約 15〜19 万（予算 9 万、S5 の LOD で下げる前提）。生成魚 1 種の生成時間（VM）約 4.1〜4.6 → 6.6〜7.0ms。sheen・aAO をシェーダで使うのは S8。
  - 検証（ハーネスビルド）：`probe-phase8.cjs` 全 PASS（項目 9 の周波数、全生成魚の三角形・L1・aAO を追加）、phase4（暗所 2 件は変更前から）・phase6 16/16・phase7 11/11・fixes 20/20（phase7 の写真カードと fixes の P4-6 は 1 回目だけ落ち、再実行で通過＝揺れ）。比較画像はリポジトリ外（ハーネスの compare/）。
  - プローブの実行：Chromium は `PROBE_CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`、phase7 は `NODE_PATH=/opt/npm-tools/node_modules`（この環境の場合）。
- **Phase 8 の手順 S0・S1・S2 を実装した**（2026-11-27 に PR #30 で main へマージ済み。正式ビルド通過、実機未確認）。
  - S0：画素数の上限 90 万と適応解像度、`make-artifact.mjs --page`、診断表示（`?diag`／デバッグ欄）。
  - S1：影の対象を絞る・サンゴの遠景ジオメトリ・スマホは BasicShadowMap（`bias -0.003`・`normalBias 0.12`）とコースティクス1回・小物と光芒の結合・生成済みの種 120 の上限・遠い個体の間引き・潜る前のシェーダコンパイル。調整値は `src/game/render.ts`。
  - S2：地形・植生テクスチャ 13 枚を再圧縮（base64 2,001 → 1,394 KB、`prep_pbr.py --recompress`）。写真魚は未着手（S6）。
  - 設計から変えた点は設計書 §9.1〜9.3 の「実装時の補足」。
  - **未達（サンゴ礁、ハーネスビルドの計測）**：三角形 約 45〜51 万（予算 35 万）、影パス 約 134k（10 万）、影パス呼び出し 約 47（35）、影あり呼び出し 約 183〜192（175）、テクスチャ推定 約 55MB（40MB、生き物 36MB／20MB。保持 120 種のため）、地形テクスチャ 1,394 KB（1,250 KB）。三角形の主因は近くの敷き詰めサンゴが細かいままなこと。生き物の呼び出しは S5 で下げる。
  - **未検証**：three 0.184 と vite を取得できない環境だったので、検証は three r170＋esbuild の専用ビルドだけ。`npm run artifact`（型チェック込み）を最初に通し、`probe-phase8.cjs` と既存プローブを流し直すこと。
  - プローブ：`probe-phase8.cjs`（引数は artifact と play.html）の挙動の確認はすべて PASS。既存プローブで変更前から落ちる・揺れるもの：phase4 の暗所2件、phase5／5b／5c のマップ端トーストと黄金フィンの速さ、phase5 のアルバムの行数、probe-fixes の P3-1（後の2つは、描画が軽くなってヘッドレスでも実フレームが進み、発見済みマップが増える・正しい新マップのバナー「サンゴ礁」が出るため落ちる回がある）。
- **修正バッチ1（Phase 1〜4 レビュー指摘24件）を実装・確認した**（`dive/docs/FIX-BATCH-1.md`、ブランチ `muse/fix-batch-1`）。
  - 直したもの：P1-2 `p1` 移行印（`loadSave`）／P1-4 ≤520px でコーチ表示中はトーストを 292px へ（旧位置は 112px 重なっていた）／P1-5 `TutStep.hold` 削除／P2-1 第4章のライト文言を入荷状態で分岐／P2-3 `save.announced` ＋ `announceStock()`（ボート画面表示時に未通知の入荷を1回だけ。結果画面の入荷も announced に積む）／P2-4・P2-5 コメントと CSS の整形／P3-1 `clearMapFound()` を startDive・endDive で／P3-3 `sDoneCh`（そのダイブで S を撮った章は助言を止める）／P3-4 結果画面に今回クリアした全章を表示／P3-6 `discover()` の未使用引数を削除／P4-1 `bait.ts`（最長一致、`ハゼ` を含む名前は語判定から外す）／P4-2 は後続の判断 AV で取り消し（下記）／P4-3 リーシュ外では逃走力を入れない／P4-4 引き寄せの全走査を2秒ごと・active のみ／P4-5 餌 UI は変化時のみ DOM 書き込み／P4-6 endDive で餌の雲を消す／P4-7 reshuffle で cur／curT をリセット／P4-8 設計文書 §1.1 を §9.2 に合わせた。
  - 再現せず：P1-1（endDive が tutorial=true を立てるので経路は既にある）。対応なし：P1-3（注記のみ）・P2-2・P2-6・P3-2・P3-5。
  - 判断待ち：AR〜AU（P1-3／P2-2／P2-6／P4-8）。
  - 後続修正（PR #27 の追加コミット、独立検証の指摘 F1〜F4）：F1 マダイ・クロダイ・ヘダイ・イシダイ・イシガキダイは名前の完全一致で meat（`MEAT_EXACT`。部分一致だとトノサマダイに当たる）／F2 **判断 AV：PHASE4-DESIGN §9 を正とし、代替判定の school 除外を撤回**（0.15〜2.5m は群れも meat）。§3.1 の文を §9 に合わせた。P4-2 の初回対応（school を除外）は誤りで、126種が餌に無反応になっていた／F3 §9 の「最初に当たった語」を最長一致に修正／F4 `ハタタテ` を含む名前は語『ハタ』に当てない（ハタタテダイ系は代替判定：ハタタテダイ・ムレハタタテダイ・ツノ・オニ・ミナミ＝meat、ハタタテハゼ＝null）。全種の前後差分は `docs/FIX-BATCH-1-diet-diff.txt`（PR #27 初版比で132種が変化）。
  - 検証：`scripts/probe-fixes.cjs` 20/20（P3-3・P4-3・P4-4 はコード確認のみ）。テストフックに `dietOf(id)` を追加。

- **Phase 7（UI・図鑑・メニュー・操作性）を実装・確認した**。設計・実装・検証とも Muse（`dive/docs/PHASE7-DESIGN.md`、§7 が判断待ち AN〜AQ）。トラッカー項目はサンゴ・ヤギ類（固着生物の図鑑追加）を Phase 12 へ送った以外すべて確認済み。
  - 写真→図鑑：`openDex(at)` がグリッド構築後にそのまま詳細を開く。結果画面の `.res-card` と発見カード `#discover`（`dataset.dex`、宝箱・光景カードでは消去）にタップ導線を追加。
  - メニューの伏せ字：`goalText` の所持金不足の分岐も装備名を「？」にした（判断待ち AO：今買える分岐は棚に並んで買えるものなので名前のまま）。
  - 食堂：まかないの説明文を削除（`#k-buff` はバフがある時だけ表示）。効いているバフの状態行は残置。
  - デバッグボタン：`window.confirm` を廃止し、ボタン内2タップ式（`armTap`、1タップ目で「本当に〜する？」に変わり3.5秒有効）にした。アーティファクト内 iframe では confirm が効かず「反応しない」ように見えたのが原因（判断待ち AQ）。
  - チュートリアル：`story.ts` の途切れていた文を完結（「また売るには潜り直す必要がある」）。コーチは幅560px以下で HUD 直下（118px）へ（判断待ち AP）。
  - 文字サイズ：`.gear-item` 12.5px など一括で引き上げ。検証で `#shop` 側のより強い指定（11.5px）が残っているのを見つけ、そちらも 12px にした。
  - 再確認のみで閉じた項目：ショップの購入可は点滅でなく常時点灯（Phase 2 で実装済み）、依頼の残り時間表示は円の中だけ（Phase 3 で実装済み）。
  - 検証：`scripts/probe-phase7.cjs` で 11/11。**プローブの注意：ヘッドレス（SwiftShader＋CPU制限）ではメインループがほとんど進まない（数秒〜数十秒に1フレーム、dt は 0.05 にクランプ）ため、時間で進む処理の確認は対象の関数を直接ステップすること。ミッションは `missions.update(missionCtx())` を直接呼ぶ。`setState` のダイブ開始は state が 'title' の時だけ有効で、起動直後はプロローグ付きの初回ダイブ中（state='diving'、paused=true）なので、先に title へ戻すこと。**
- **Phase 6（ダイビングシステム・水深・エア・アクティビティ）を実装・確認した**。設計・実装・検証とも Muse（`dive/docs/PHASE6-DESIGN.md`、§7 が判断待ち AH〜AM）。トラッカー19項目すべて確認済み。監査で、エア表示（bar のみ）・浮上（フロート所持でのみポーズから浮上可）・水中ライト／時間帯ボタン（食堂の #k-sleep、ライトなしの昼は非表示、昼＝夜にする／夜＝朝にする）は既存実装が要求を満たすと分かり、再確認のみで閉じた。新規実装は次の3点。
  - 水深表示：`Game.ts` に `bodyDepth()`（全長約1.7mの水平な体の中心＝目の0.85m後方を `getWorldDirection` の y で補正）を追加し、HUD の水深・最大水深・`updateDiver` のエア率と窒素酔いの計算を置き換えた。図鑑の撮影水深は被写体の深さなので対象外。海の再スケールはしない（判断待ち AI）。
  - 窒素酔い：警告文を「窒素酔い：エア消費増・視界が揺れる」に具体化。第2段階（narc ≥ 0.55）で方位表示とミニマップの自機方向が 0.4 秒だけ 2.2 rad ずれる（`narcBlur`／`displayYaw()`、間隔 2.2〜3.8 秒）。第3段階（narc ≥ 0.83 の累計10秒、`narcDeepT`、浅くなると −2/秒で回復）で `endDive('narcosis')`（reason を追加。金額・獲物の扱いは 'blackout' と同じで、結果文面だけ専用）。5秒経過で #narc に `deep` クラス（ビネットが狭まる）。
  - ウニ：`missions.ts` の `MISSION.urchin.time` 80→150、`URCHINS` の n を 12／6／5／4（合計27、食用の最大24pt）、散布半径 24→32。クイック漁の終了で `kitchen.leaveOnTimeChange` を立て、食堂の時間ボタン（夜にする／朝にする）を押したときに食堂を閉じてメニューに戻る（トラッカー原文の「朝や夜にしたら」は時間ボタンの操作と解釈。初稿はダイブ中の時間帯変化と読んで実装したが、Sonnet レビューで修正）。
  - Sonnet レビュー（PR #25、読み取り専用）で指摘7件を受けて修正：トラッカーの折り返し行4項目のチェック漏れ／ウニ漁の終了導線の解釈（上記）／設計文書の水深式の符号（本文を視線ベクトルの形に修正。実装は正しかった）／ブラックアウト帯でも文字の警告を出す（`narcDeepT > 0` で最優先表示「窒素酔い：このままでは意識を失う」）／`startDive` で窒素酔いの内部状態をリセット／大マップの定期再描画にも方位ブラーを適用。ウニの配置は `surfaceAt` の上に置くため到達可能性は地形なりで担保される、として変更なし。修正後のプローブは 16/16。
  - 検証：`scripts/probe-phase6.cjs` で 16/16（水深はカメラ行列から独立に計算した期待値と照合、窒素酔いの3段階、ウニの数と時間と終了導線2通り、ポーズの浮上ボタン、食堂の時間ボタン3状態）。**プローブの注意：フックの `look()` は yaw／pitch をセットするだけで、カメラへの反映は `updateDiver` 内。HUD の確認でも1ステップ進めてから読むこと。ウニ漁の開始は `diveTime > 0.6` で発火するので、ヘッドレスでは手でステップして発火させる。**
- **Phase 5（マップ・探索・地形・景観・宝箱）を実装・確認した**。設計は Claude（Opus）＝`dive/docs/PHASE5-DESIGN.md`（決定の正、§9 が実装手順、§8 が確認点 X〜AG）、実装と検証は Muse。トラッカー28項目すべて確認済み（写真スポットの4項目は Phase 3 で実装し Phase 5 で再確認）。
  - 地形関数：`layout.ts` の本体を `heightCore`＋モジュール変数 `MODE`（0 実地形／1 見える地表／2 海図用自然地形）に分け、`heightAt`／`surfaceTopAt`／`chartHeightAt` を export。遺跡は `pyramidAt`（正方形5段 `PYR_W`／`PYR_H`、壁は内側へ1.5m傾斜、大階段は北面の直線スロープ、道の溝は `RUINS.z + 31` から。MODE 2 ではピラミッド・スロープ・道・沈没船の掘れ跡を付けない）。洞窟の溝は MODE 0 かセノーテ軸の近く（`CENOTE.r + 2`）だけ彫る。`BLUEHOLE` を (300, 600, r27, 深さ55) へ移動し `blueWeight`／`blueHeight` を新設、`westWeight` は2帯（遺跡 388–665・洞窟 765〜）、`zoneAt` は `blueWeight > 0.5` を deep より先に判定し、西は `z < 700` で ruins・以南は cave。`caveTopAt` 追加。`DIVE_POINTS` の bluehole は (300, 545)。
  - 海図：`minimap.ts` に余白 `M = 120`m。`buildChart` を航空写真風に書き直し（`chartHeightAt` の深さ→水の色、`bottomMaterial` を detail＝exp(−d/9) で混合、底色は2px間引きサンプルで生成 1,909ms→1,082ms（VM計測））。ケルプの天蓋・流氷片・波紋を重ね、等深線・陰影・ゾーン色味はなし。余白は南＝浜→陸、他は縁の深さを延長。`update` の外側は `#0b3a78`、コンパス所持で円の縁にボート方向のオレンジ三角。`drawBig` は世界部分基準で余白込み表示。`ZONE_LABELS` の bluehole は (300, 610)。
  - 地形メッシュ・洞窟・遺跡：`terrain.ts` は `surfaceTopAt` で頂点・法線・AO（チャンクのカリング範囲は ±135 に拡大）。`flora.ts`：柱の輪は円形（rr = 36 + (k % 3) * 8）、落下ブロックはピラミッドの外だけ、大階段の段箱27段＋袖壁（solid）、頂上に神殿（solid、北に幅2.4m・高さ2.4mの入口、土台は遺跡中心の `heightAt` ≈ −6m）。洞窟は上面シートを廃止し、内側の床リボン（幅は通路幅+3、セノーテ軸付近は除く）を新設。`Homes.caveTopSpots`（台地の上40点）を採取。
  - 宝箱：新規 `src/game/chests.ts`（10個、開封半径1.8m、きらめき12m、蓋の開き0.8s）。限定装備は `CHEST_GEAR`（`oldreg` 年代物のレギュレーター＝エア −10%／`goldfins` 古代の黄金のフィン＝速さ +10%／`compass` 探検家のコンパス＝ミニマップの矢印）。配置は沈没船＝oldreg、神殿＝goldfins、洞窟の奥＝compass、他7つは手記のヒント（未撮影の光景を 同マップ＋未ヒント→同マップ→未ヒント→残り の優先で選び `save.sceneHints` へ。全て撮影済みなら銀貨 ¥1,000）。依頼の宝箱も `gearModels.ts` の `chestModel()` に統一。`story.ts` の `SCENES` に手記 `note` 14件。アルバムはヒント済みの光景に名前と手記を出し、未発見マップのスポット行は出さず分母は「？」。ショップに「宝箱で見つけた装備」の棚（所持分だけ表示）。セーブ追加は `chests`／`sceneHints`（キーは v1 のまま）。
  - 端・メニュー：マップ端12m以内で外向きの速度を押し戻し、壁際（3m未満）で理由トースト（浜側は「ここから先は浜」、他は「潮の流れが強い…」）。**押し戻しだけではクランプに届かないため、トーストは「押し戻しで壁に留められたとき」にも出すよう実装時に条件を広げた**。ボートの未発見行は常時「未発見のポイント ×？」。
  - マリンスノー：`environment.ts` で `snowK`＝120mから出始め170mで最大にし、`uAmb`・`uLight` に掛ける。浅い沖・ブルーホールでは出ない。夜光虫の青（uGlow）は残置。
  - 種の移動：`species.ts` の `MAP_MOVES` 20種（遺跡+7・ブルーホール+5・洞窟は caveSpots +4／caveTopSpots +4）を `balanceZones()` の前に適用。`ZONE_ORDER` は11マップ（確認点AF）。洞窟の上の砂地魚は `Region` の `caveTopSpots`＋`creatures.ts` の `groundY` で台地の上に配置。集計（§6.1 の方法、rolldown で束ねて node 集計）は遺跡10・ブルーホール10・洞窟11、他の全マップも10種以上。**注意：`species11.ts` の `ZR` テーブルに旧ブルーホール座標が残り、固有種2種（ナガハナダイ・フタイロハナゴイ）が旧位置に残っていた。集計で検出し、`BLUEHOLE` 相対に直した。**
  - 図鑑の数表示の削除（2026-11-25 ユーザー追加指示）：HUDチップ・図鑑画面・タイトル・ボートの行き先行から「○/○」形式を削除（アイコンと +new バッジ、絶対数の表示は残置）。**注意：`startDive` 内に `$('dex-total')` への書き込みが残り、潜るたびに null エラーになった。書き込みを削除して解消。要素を消すときは書き込み側も一緒に消すこと。**
  - テストフック追加：`chests`／`openChest`／`goChest`（宝箱の1.2m横・0.7m上に立つ）。検証プローブは `dive/scripts/probe-phase5.cjs`〜`probe-phase5d.cjs`（項目別）と `probe-phase5v.cjs`（3D の目視）。**プローブの注意：`updateDiver` は冒頭で `input.poll()` が moveX／moveY を実デバイスから再計算するので、合成入力は poll をスタブしないと消える。`page.screenshot` は SwiftShader で古い合成フレームを掴むので、3D の目視確認は `renderer.render`＋`domElement.toDataURL` の同期キャプチャを使うこと。ヘッドレスでは実フレームが数秒に1枚しか進まないため、`env.update` のような毎フレーム処理の確認は直接呼んで行う。**
  - 検証：`npm run artifact` 通過。海図は数値（遺跡上のばらつき std 3.5 対 海底 31.4、洞窟の溝と台地の色差は最大1）と目視（ピラミッド正面・洞窟の上・洞窟内・ブルーホール）で確認。宝箱は全フロー（対象表示・ヒント・即時セーブ・二重開封なし・限定装備2種・銀貨）、装備効果は実測（エア ×0.900・速さ ×1.100）、端は押し戻しと両トースト、マリンスノーは浅場 uAmb=0・深海 0.15、図鑑11マップ見出し、ページエラー 0。
  - Sonnet レビュー（PR #24、読み取り専用）で指摘7件を受けて修正：発見カードの写真が宝箱カードの後で消える（`showDiscover` で表示を戻す）／大階段の頂上に約2mの窪み（壁の傾きを全段1.5mに統一し、スロープを頂上の台の縁 dz=7.5 まで延長）／海図の端1px（高さ配列の添字を clamp）／手記ヒントの重複（Set で防止）／マップ端トーストが角で違う端の文言になる（最も近い壁の文言に）／洞窟の上の生息点を通路の真上にも置く（`caveTopAt` で高さを取る）／RESUME・README の棚の場所の記述（食堂→ショップ）。プローブ probe-phase5e.cjs で該当項目だけ再確認済み。
- **Phase 4（魚のAI・生態・撮影・行動イベント）を実装・確認した**。設計は Claude（Opus）＝`dive/docs/PHASE4-DESIGN.md`（決定の正、§9 が実装手順）、実装と検証は Muse。分担は監督の指示で変更されたもの（設計＝Claude、実装＝Muse が今後の基本形）。
  - 分布：生息点を全サンゴに拡大（`flora.ts` の `Homes.coralAll`）、群れの分割（4個体ごとに群れを分ける）、5mマスの混雑マップ `spotMix`（新規配置は3種まで）、逃走の固まり解消と居場所のある魚のリーシュ（`creatures.ts`）、環境ごとの個体数ブースト（`species.ts` の `balanceZones()`、遺跡・ブルーホール・洞窟は対象外）。
  - 好奇心：`CURIOUS`（横について30秒→離れて60m先へ、クールダウン120秒。全16種共通）。
  - 餌：新規 `src/game/bait.ts`（オキアミ／切り身／海藻だんご、各3回分）。食性は名前の語＋大きさ・行動で推定。食堂の「釣具の棚：餌」で購入（`kitchen.ts`）、海中は餌ボタン＋切替ボタン（`Game.ts`／`index.html`／`styles.css`）。誘引は上限10匹・3種、雲は40秒。
  - 撮影判定：`findTarget` を2段階化（霞・暗所・枠外を候補から除外し、上位候補だけ遮蔽判定）。遮蔽は地形＋ `colliders.ts` の `segmentBlocked`。**注意：洞窟内では地形（海底面）が屋根の上にあるため、両端が屋根より下の区間は地形判定を外した**（素通りすると洞窟内で何も撮れなくなる。旧仕様は遮蔽＝理由が hidden になるだけで除外ではなかった）。
  - タコ：`octoStep`（大きめのタコに低速で接近し1秒留まると絡まれる。最初 −3bar、−1.5bar/秒、シャッター6回連打で脱出、6秒で自動解放、墨を吐いて逃げる）。
  - 天候：新規 `src/game/weather.ts`（日数から決定的に決定、再抽選なし）。出現倍率0.75〜1.35（0にはならない）、光と霞に反映（`environment.ts`）。朝は女将さんが天気を言う（その朝は LORE は進まない）。食堂の状態行と船の日付表示にも天気。
  - セーブキーは `blue-depths-save-v1` のまま。追加は `LandSave.bait`（餌の手持ち回数）のみ（無い＝0として扱う）。
  - テストフック追加：`spreadStats` / `curiousState` / `callCurious` / `giveBait` / `dropBait` / `baitInfo` / `placeOcto` / `octo` / `weather` / `setWeather` / `weatherMult`。
  - 検証：`npm run artifact` 通過。Playwright（`dive/scripts/probe-phase4.cjs`、HTTP 配信＋charset 指定で読むこと。artifact は meta charset を含まないので file:// 直読みは文字化けする）で確認：魚のいないサンゴ 58%→11〜12%、4種以上のマス 19→7〜11・最大種数 11→5〜6（計測方法の差と実行ごとのばらつきあり）、イルカ追従→32秒で離脱・距離拡大、餌3種で寄る種が分離・上限10匹3種・手持ち減算、餌ボタンの重なりなし（縦横）、撮影（3m ok／霞距離 murky／霞の向こう null／洞窟の暗所 8m 候補外・3m dark）、タコ（絡み・−3bar・継続減少・連打で脱出）、天候倍率の範囲と変化、食堂（朝の天気の一言・状態行の天気・餌の棚・購入で+3回分と −¥300）。ページエラー 0。暗所だけの切り分けは `dive/scripts/probe-phase4-dark.cjs`。
  - 注意：headless の swiftshader は 1fps 未満のことがある。プローブはプロローグを閉じてからゲームを止め、`creatures.update` / `updateDiver` を手で進める方式。静止種はメッシュ未生成だと `findTarget` の対象外（実機では接近時に生成されるので問題なし。テストで配置する場合は本拠地で生成してから運ぶ）。
- Phase 3 までの状態（前回の引き継ぎ）：
  - トラッカー **Phase 3（依頼・イベント・報酬・光景）を実装・確認した**。設計は `dive/docs/PHASE3-DESIGN.md`（決定の正）。
    - 編集長：章クリアで報酬は自動加算せず `save.storyClaim` に積み、ボートの章カードの「報酬 ¥◯ を受け取る」で受け取る（失効なし、進行は止めない）。第3章・第7章に「Sを取るコツ」、その章の間は撮影直後に足りない点を一言。第4章は「夜の魚を撮る」。
    - 掲示板：「やめる」で同じ依頼が掲示板の先頭に戻る。掲示板＋受注中＝3枠で、達成で1件 NEW 付き追加。手銛があれば「しおさい亭の注文 ◯件」＋「しおさい亭へ」。島民の依頼は食堂へ移さない（確認点L）。
    - 海中：ウミガメは60秒後から10秒ごと5%・連続ダイブで出ない。円のある依頼は円の中だけ残り時間表示と減少。ウミガメはそばでシャッター→ナイフを3回振ると救出。
    - 新マップ通知：専用バナー `#map-found`（キュー）。`save.visited` で判定。
    - 光景：金色の円、初回報酬 pay × 1/3、2回目以降は 1/7×0.2。
    - 写真スポット：`src/game/spots.ts` の9か所（¥300〜2,000）。最初の1回だけ（`save.spots`）。
  - セーブキーは `blue-depths-save-v1` のまま。追加 `storyClaim` / `visited` / `spots` / `Quest.fresh`。
  - 検証：`npm run artifact` 通過、Playwright で各項目を確認（詳細は git 履歴と PHASE3-DESIGN）。

## 次の一手
- Phase 9 は完了（S8 まで）。次は Phase 10 の (3)(4)、Phase 11（攻撃・撃退の実装＋総合確認）。Phase 12（生物追加）の手前で止めてユーザーの確認を待つ。
- Phase 8 の設計は `dive/docs/PHASE8-DESIGN.md`（2026-11-26。計測ベースライン §0.2、手順 S0〜S8、暫定決定 AW〜BH）。元の記述：Phase 8（魚・生物モデルの見た目刷新＋軽量化）の設計・実装。見た目の統合設計は Opus、素材作りは Muse、ゲームへの組み込み設計は Opus が担う分担（2026-11-25 夜の合意）。軽量化は 2026-11-25 のユーザー報告（実機で重い）を受けた項目で、ドローコール／インスタンシング／解像度スケーリング／読み込みサイズが対象。Phase が終わったら次の Phase も続けて進める（ユーザー指示）。
- アーティファクト更新は節目のみで、動作確認は GitHub Pages のビルド済み単体ファイル（https://adazakuraa.github.io/game/dive/play.html 。セーブはアーティファクト版と別。旧 /game/dive/ はソース表示のみでゲームは動かない）で行う。フェーズごとに `npm run artifact` → `node scripts/make-artifact.mjs dist dist/play.html --page` → `dist/play.html` を `dive/play.html` にコピーして main へ push する（`--page` なしの `artifact.html` には viewport 指定がなく、スマホが 980px 幅で描いて画素が約 9.5 倍になる。アーティファクトに公開するのは `artifact.html` のほう）。

## 判断待ち事項
- Phase 1（PHASE1-DESIGN §9）：A ウニ漁後の夜／D 掲示板の解禁時期。（B は Phase 3 で結論→確認点L、C は Phase 2 で確定）
- Phase 2（PHASE2-DESIGN §6）：F「魚の数」＝図鑑の全種数／G ライト待ちで第4章が止まる／H 中盤＝45・60種／I シグナルフロート（仮）／J 装備価格・依頼報酬は据え置き。（E は Phase 3 で見直し）
- Phase 3（PHASE3-DESIGN §8）：K 円の外では時間も止める／L 島民の依頼は食堂へ移さない／M 写真スポットの場所・額は仮／N 光景の初回 1/3／O 夜の魚＝魚の仲間だけ／P ウミガメの頻度は仮。
- Phase 4（PHASE4-DESIGN §8）：Q 他の環境は既存種の個体数・群れ数で増やす（新種は Phase 12）／R 餌の価格・上限・時間は仮／S 食性は名前の語で判定／T 好奇心の30秒は全16種共通／U タコの被害は仮／V 天候は日数から決定・割合と倍率は仮／W 天候の演出は光と霞のみ。
- Phase 5（PHASE5-DESIGN §8）：X 地図にブルーホールの円とセノーテの点は出す／Y 地図の南の外は島の浜と陸／Z 遺跡の沈没船3隻は動かさない／AA 限定装備の効果は仮／AB 手記は出現率を上げない／AC マリンスノーは深海120m〜だけ／AD ラグーンの sandSpots 種は直さない／AE ヒカリキンメダイ二重登録は Phase 12／AF 図鑑に5マップを追加／AG 固有種10種の数え方・ブルーホールの移動先・ピラミッド寸法は仮。
- Phase 6（PHASE6-DESIGN §7）：AH 水深表示は体の中心／AI 海は再スケールしない／AJ 窒素酔いは50m〜で方位がぶれ、55m〜累計10秒でブラックアウト／AK 時間帯ボタンは食堂に実装済み／AL ウニ漁は150秒・必要8ptのまま／AM ウニ漁後の時間変更は食堂の時間ボタンでメニューに戻る。
- Phase 7（PHASE7-DESIGN §7）：AN サンゴ・ヤギ類の図鑑追加は Phase 12／AO 「買える！」分岐は装備名のまま／AP コーチは HUD 直下（上部）／AQ デバッグはボタン内2タップ式。
- Phase 9（PHASE9-DESIGN §9）：BN〜CH（河口・川の作り方・位置・解放・流れ・種・保護・写真スポットなど。CH は mangrove の座標変更）。
- まとめはリポジトリルートの `要確認事項.md`、実機で見てほしい点は `ユーザ確認リスト.md`。

## アーティファクト
- Version 25（Phase 3 まで）。Phase 4・5 は未反映（節目にまとめて更新する）。
- https://claude.ai/artifact/WFpZNDxWq6nFYMsetBYKjk
