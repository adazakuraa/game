# 工場パッケージ 一覧（PACKAGE-MANIFEST）

このパッケージは、Muse の VM にしかなかった魚モデル工場（`~/workspace/fish-factory/`）を、
Claude のセッション（game リポジトリ内で作業する環境）でも同じ構築が回る形に切り出したもの。
本書は「何を含め、何を外したか」と、その理由の記録。使い方の正本は `RUNBOOK.md`。

作成：2026-12-23（第1段階＝組み立てと手順書まで。リポジトリへの push は本人の空リポジトリ作成待ち）

## 含めたもの

### 構築コア（scripts/fishgen/）— 工場の現行系そのままのコピー
- `fishgen.py`（本体。種ごとのパラメータ辞書 SPECIES 685種分、体型12型＋特殊体形の厚み・断面設計
  `_LOFT2_ROLLOUT`、NEW_FISH 既定値、皮膚分類の環境変数読み取りまで全部入り）
  - 変更は2か所だけ：上面写真の参照先が絶対パス（旧 `~/workspace/lab-reef/rollout-a25/`）だったのを、
    パッケージ相対（`<ルート>/top-photos/` と `<ルート>/photo-decisions.json`、環境変数
    `FISH_TOPVIEW_DIR` で上書き可）に変えた。工場本体の fishgen.py は変更していない。
- `build.py`（下ごしらえ自動生成 `auto_nofins` と、古い下ごしらえを素材のハッシュで検出して
  作り直す stale ガード。構築の入口）
- `audit_nofins.py`（下ごしらえ全種監査）、`qa_render.py`（QAレンダー）、
  `finsep_metrics.py` / `qa_finsep.py`（ヒレ分離の計測とQA）、`test_auto_guard.py`（ガードのテスト）

### 専用経路の枠組み（scripts/dedicated/）
- `build-dedicated-proto.py`、`build-special-proto.py`、`topextrude.py`、`revolve.py`
- 標準キットで作れない種（鯨類・鰭脚類などの専用設計）の試作系譜。現行の日常構築では使わないが、
  専用種の修正時に必要になるため同梱した。

### 道具（tools/）— パッケージ用に相対パス化した現行ドライバ
- `run_builds.py`（ホスト側ドライバ。現行 `lab-reef/listwide-fix12/run_builds.py` の移植。
  工場と Blender の絶対パスをやめ、`BLENDER_BIN` 環境変数／PATH から探す。再開可能）
- `build_batch.py`（Blender 内バッチ。現行版の移植）
- `bake_and_stage.sh`（板の焼き直しとステージング。現行 `stage_and_bake.sh` の移植。
  game リポジトリの作業コピーを `GAME_WT` で受ける）
- `regen_check.py`（下ごしらえ再生成の一致検証用スクリプト。TRIAL-LOCAL.md で使用）

### 登録データ（refs/fish/）— 素材から作り直せないものだけ
- `*_pect.json` 455件（胸鰭の登録。工場の全件と同数）
- `*_eye.json` 131件（目の登録。虹彩の縁で測った値。工場の全件と同数）
- `*_nofins.png` 210件（手作りの下ごしらえ。自動生成では再現できないので同梱。約201MBと大きい主因）
- `minokasago_pect.png` 1件（ミノカサゴの胸鰭画像登録）

### 上面写真（top-photos/ と photo-decisions.json）
- `nekozame_top.png`、`shimaumisuzume_top.png`（採用済みの実物上面写真2種）と付随JSON・sources.csv
- `photo-decisions.json`（上面写真の採用／破棄の判定記録。fishgen が読み、破棄済み種は構築に混ぜない）

### 台帳・データ（data/）
- `ledger.json`（工場の種台帳、722件）
- `target-reconcile.json`（本人の採用種リスト台帳、386エントリー・学名つき。これが対象の正）
- `lab-catalog-targets.json`（lab カタログ330種の対象表。旧 listwide-fix12/targets.json）
- `build-plan.json`（310種分の皮膚分類値 rough/spec。2026-12-23 の全種再構築で使った実績値）
- `image-archive-manifest.json`（素材の正である adazakuraa/image リポジトリの収録一覧、885ファイル）
- `registration-coverage.json`（登録の有無を対象種ごとに数えた結果。本書の付録の元データ）

### 監査・QA（qa/）
- `qa.py`（GLB の簡易チェック）、`glbcheck.py`、`four-eyes-survey.py`（目が4つに見える欠陥の調査）、
  `head-pattern-census.py`（頭部模様の調査）
- `render_qa.py` / `check_eye_geometry.py` / `measure.py` / `README.md`（自動照合QA一式。
  旧 lab-reef/auto-qa の手順書つき）
- `measure_tilt.py` / `run_all.py`（素材の傾き監査。旧 lab-reef/tilt-audit）

## 外したもの（理由つき）
- **素材 PNG 本体（`<id>.png`、778件）**：正は GitHub の adazakuraa/image リポジトリ。
  セットアップ時に取得する（RUNBOOK 参照）。パッケージを軽く保ち、二重管理を避けるため。
- **下ごしらえ自動版（`<id>_nofins_auto.png` 678件と `.srchash` 678件）**：素材から自動再生成でき、
  実際に3種で再生成がビット単位で一致することを確認済み（TRIAL-LOCAL.md）。
  構築時に build.py が必要分を自動生成するので同梱不要。
- **過去バッチの履歴**（batch*-results.json、*-glbs.zip、work-* ディレクトリ、報告書類、旧ドライバ
  build-*.sh 群、fishgen.py の .bak-* 等）：履歴と使い捨て。現行の構築には不要。
- **生成時の作業ファイル**（`*_prompt.txt`、media-generation-*.json、`*_user-photo.png`、
  `*.prev`、refs/fish 内の下位フォルダ bc/new/phase12/remake 等）：画像生成の過程の記録で、
  構築の入力ではない。
- **専用種の個別試作スクリプト群**（build-bc-stage*.py、build-hover-*.py、species_hover_*.py 等、
  scripts/fishgen 内のバッチ固有スクリプト）：過去の便ごとの使い捨て。枠組みとしての専用経路は
  scripts/dedicated/ に残した。
- **photo_from の元画像（`*_base.png`）**：現行工場にも image リポジトリにも存在しない
  （baratanago_base、kue_base、yaritanago_base 等。kue は後の登録で photo_from なしに上書き済み）。
  工場側の既知の欠けとして記録のみ。パッケージで新たに失うものではない。

## 対象種と登録の過不足（付録）

対象の数え方：台帳 target-reconcile.json は386エントリー（本人が削除した6エントリーとキリンミノは 2026-12-27 に台帳からも消し、ウミガメ・イカ・タコ・クラゲ・ウミヘビの 14 エントリーを足した）。
種 id のある対象は341種（台帳270種 ＋ labカタログ側16種）。残りは名前のみで id 未割当ての新規種（100件、
画像承認済み・id は構築時に割当て）と、モデルなし種など。
全数の一覧は `data/registration-coverage.json`。

- SPECIES（fishgen.py のパラメータ辞書）に無い対象：5種
  （gomafuazarashi、humpback、makkou、shachi ＝専用経路の種。tatsunootoshigo ＝モデルなし種で素材自体がない）
- 素材 PNG が image リポジトリ未収録の対象：68種（うち構築計画310種に含まれるのは65種）。
  2026-12-19 のアーカイブ後に作られた種で、現在は Muse の工場にしかない。
  **次段階で image リポジトリへ追加するか、このパッケージのリポジトリへ素材も含めるか、本人の判断が要る。**
  該当：akaamadai, akaobibera, amazonkawairuka, amimebudai-juv, arandaspis, blackbass, bluegill,
  discus, doryaspis, eusthenopteron, flamingocichlid, gar, gisu, hakobera, hakofugu, handoiruka,
  helicoprion, heteromorpha, higedai, hime, hohojirozame, hokutobera-fem, ibodai, ichthyosaurus,
  itou, kamairuka, kiankou, kinsenhaze, kissinggourami, koganekyusen, leedsichthys, lungfish,
  matoudai, menadoensis, mosasaurus, munatenbera, namemongara, nankyokukajika, neontetra, nijimasu,
  nisekurosujiginpo, nishikianago, nodogurobera, obibudai-male, odorihaze, ohyou, okieso,
  oomonhagebudai, oyanirami, plesiosaurus, redtailblackshark, redtailcatfish, reefstingray, sanma,
  sazanamiyakko-juv, seiuchi, semikujira, shiroiruka, silverarowana, soccerpleco, sumatra,
  tarekuchibera, tsuyubera-juv, wakasagi, yansennishikibera, yashabera, yokoshimasawara, yomegochi-female
- 胸鰭登録（_pect.json）が無い対象：119種／341種。ただし登録は任意で、無い種は構築時に自動判定で
  胸鰭を分離する（欠陥ではない）。
- 目登録（_eye.json）が無い対象：260種／341種。同上。登録があるのは実測で登録した81種＋過去分。
  無い種は自動検出（半径は体長比の既定計算）になる点は既知の残件。
- 手作り下ごしらえが無い対象：233種／341種。無い種は自動版（_nofins_auto）を使うのが通常経路。
- 自動版下ごしらえも工場に無い種：3種（shirozake、suketoudara は素材はあり構築時に自動生成される。
  tatsunootoshigo は素材自体なし）。

## 既知の制約
- パッケージ容量は約207MB。ほぼ手作り下ごしらえ（210件の画像）の分。git 管理する場合は
  そのまま置ける大きさだが、初回 clone は重くなる。
- 板の焼き直しは game リポジトリ側の道具（node 製 bake-plates.mjs）に依存する。工場単体では完結しない。
- 公開（GitHub へのバイナリアップロード）は現行どおり Web UI 経由が前提（RUNBOOK 参照）。
