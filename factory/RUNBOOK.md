# 魚モデル工場 手順書（RUNBOOK）

このパッケージは魚モデルの構築工場です。素材画像（生成画像）から3Dモデル（GLB）を作り、
実験版 lab の表示データ（板）を焼き直して、公開するところまでを扱います。
この手順書は、読んだ人がそのまま実行できる粒度で書いています。
同梱物の内訳と取捨の理由は `PACKAGE-MANIFEST.md`、決定事項の正本は
`~/memory/topics/dive-decisions.md`（Muse 側の台帳。判断に迷ったらそこの決定を優先）。

## 0. 全体の流れ

素材 PNG（refs/fish/<id>.png）＋登録（_pect.json 等）
→ Blender で構築（fishgen）→ GLB（public/fish/v2/、収集先 out/）
→ game リポジトリで板を焼き直し（dive/lab/plates/）
→ ブランチへ載せて PR → マージ → Pages 配信を照合して完了

**最重要の教訓：lab の見た目は GLB ではなく「板」（dive/lab/plates/ の json＋webp）で決まる。**
GLB だけ入れ替えても lab の表示は変わらない。公開は必ず「GLB差し替え → 板の焼き直し → 板の公開」
までを1セットで行うこと（2026-12-22 に GLB のみ公開して「何も直っていない」と指摘された実例あり）。

## 1. 環境セットアップ

### 1-1. 必要なもの
- **Blender 4.5.0**（工場の実績バージョン。build date 2025-07-15 の公式 Linux 版で確認済み）
  入手先：https://download.blender.org/release/Blender4.5/blender-4.5.0-linux-x64.tar.xz
  配置先は自由。ドライバには環境変数 `BLENDER_BIN` でパスを渡す（未指定なら PATH 上の blender）。
  Linux では `bash tools/setup.sh`（root）で、取得・sha256 照合・配置・Python 部品の導入まで済む。
  クラウド環境では `download.blender.org` を接続許可先に入れておく。
  PyPI の `bpy` は代わりにしない（4.5.0 でも形がわずかにずれることを確認）。
  Blender には Python 3.11 系が同梱され、fishgen はその Python で動く（numpy 同梱）。
- **ホスト側 Python 3.12**（3.13 でも構築は動いた）（ドライバと監査用。標準ライブラリのみで足りる。
  ただし qa/finsep 系は numpy・Pillow・scipy を使う：`pip install numpy pillow scipy`）
- **node 24**（板の焼き直し用。game リポジトリ側の道具 bake-plates.mjs を動かす。22 でも動いた）
  作業コピーの `dive/` で `npm ci` が必要。Playwright と Chromium は別途、Node から
  `require('playwright')` できる状態にしておく（Claude のクラウド環境は導入済み）。
- **game リポジトリの作業コピー**（板焼きと公開用。adazakuraa/game を clone したもの）

### 1-2. 素材の取得
素材 PNG 本体（`<id>.png`）はパッケージに含めていない。正は GitHub リポジトリ
**adazakuraa/image**（`fish/<id>.png` と `fish/bc/<id>.png`、計885ファイル）。
収録一覧は `data/image-archive-manifest.json` が正。

数種だけなら、その種の `<id>.png` を `refs/fish/` へコピーすれば足りる
（手作り版 `_nofins.png` がある種も、元の `<id>.png` は必要）。Claude のセッションでは、
先に adazakuraa/image をセッションに追加する。

```bash
git clone --depth 1 https://github.com/adazakuraa/image.git /tmp/image-repo
cp /tmp/image-repo/fish/*.png refs/fish/        # 標準種
cp /tmp/image-repo/fish/bc/*.png refs/fish/     # BC枠組み分（同名があれば上書きしないよう注意）
```

注意（未収録分）：対象341種のうち68種は image リポジトリに未収録（2026-12-19 のアーカイブ後に
作られた種。一覧は PACKAGE-MANIFEST.md 付録）。この68種は現状 Muse の工場にしか素材がない。
素材が無い種は構築できないので、作業前に `refs/fish/<id>.png` の存在を必ず確認すること。

### 1-3. 下ごしらえ（_nofins_auto）の再生成
下ごしらえは2種類ある。
- 手作り版 `<id>_nofins.png`（210件）：パッケージに同梱済み。そのまま使う。作り直しは人手作業。
- 自動版 `<id>_nofins_auto.png`：同梱していない。構築時に `scripts/fishgen/build.py` が
  素材から自動生成する（素材のハッシュが変わっていたら自動で作り直す stale ガード付き）。
  事前に全種分を監査したい場合は §5 の audit_nofins.py を使う。
  再生成が決定的（同じ素材からは同じ下ごしらえが出る）ことは検証済み（TRIAL-LOCAL.md）。

### 1-4. 配置の確認
fishgen は自分の置き場所から工場ルートを決める（`scripts/fishgen/` の2つ上がルート）。
パッケージのフォルダ構成を崩さないこと。出力は `<ルート>/public/fish/v2/` に出る。

## 2. 1種の構築

工場ルート（`factory/`）で実行する。通常はドライバに id を渡す。ツヤ値は
`data/build-plan.json` から自動で入る。

```bash
python3 tools/run_builds.py hi madai     # 出力 out/madai.glb
python3 tools/run_builds.py lo madai     # 出力 out/madai_lo.glb
```

Blender が PATH に無ければ、`export BLENDER_BIN=/path/to/blender` を先に実行する。

Blender を直接呼ぶこともできる。この場合はツヤ値を必ず渡す（madai の値の例）。

```bash
FISH_ROUGHNESS=0.68 FISH_SPECULAR=0.315 blender -b --factory-startup -P scripts/fishgen/build.py -- madai
```

- hi（高精細）：そのまま。出力 `public/fish/v2/<id>.glb`
- lo（遠景用の軽量版）：環境変数 `FISH_LOD=1` を付ける。出力 `public/fish/v2/<id>_lo.glb`
- 皮膚のツヤ（種ごとの皮膚分類値）：環境変数 `FISH_ROUGHNESS` / `FISH_SPECULAR` で渡す。
  値の正は `data/build-plan.json`（310種分）。未指定時の既定は roughness 0.4 で、
  これは分類値と違うので、対象種は必ず plan の値を渡すこと。
- **GLB の md5 は再現しない**：三角形の並び順が構築のたびに変わる。同じ構築かの確認は、
  三角形数・頂点数・バイト数で行う。
- **lo の容量**：`atlas: 2` の種（madai など）は lo のテクスチャも 2048×1280 になる。
  2026-12-23 の madai では、公開中の lo が 152,536 バイト、今のコードの出力が 318,784 バイト。
  lo は縮小してから置く（「5.」の「lo の絵の縮小」）。
- 構築ログには `FISHSTATS {...}` が1種ごとに1行出る。見る項目：
  - `tris` 三角形数、`verts` 頂点数、`glb_kb` 容量
  - `fins` 分離できたヒレの数（0 は異常。ヒレ分離の監査の入口）
  - `pect` 胸鰭パーツが作られたか
  - `eyes` 目の数（1が正常。2以上は「目が4つ」欠陥の疑い）
  - `photo` 素材の寸法系、`pack_scale` テクスチャの詰め込み倍率

## 3. まとめて構築（ドライバ）

```bash
BLENDER_BIN=/path/to/blender python3 tools/run_builds.py hi            # data/build-plan.json の全種（hi）
BLENDER_BIN=/path/to/blender python3 tools/run_builds.py lo            # lo
BLENDER_BIN=/path/to/blender python3 tools/run_builds.py hi myplan.json  # 任意の plan
```

- plan は `[{"id": "...", "rough": 0.68, "spec": 0.315}, ...]` の形の JSON。
- 25種ずつ Blender プロセスを分けて構築し、出来た GLB を `out/` へ集める。
- **再開可能**：完了分は `state/done-<hi|lo>.txt` に記録され、途中終了しても同じコマンドで
  続きから再開する。最初からやり直したいときだけ state/ を消す。
- 失敗した種はログ（`state/log-<hi|lo>-<番号>.log` の BUILDFAIL 行）に残り、ドライバは 0 以外で
  終わる。失敗0を確認してから次へ。

## 4. 板の焼き直し

板は game リポジトリ側の道具で焼く。工場単体では完結しない。

```bash
GAME_WT=/path/to/game-wt IDS_FILE=ids.txt bash tools/bake_and_stage.sh
```

- `GAME_WT`：game リポジトリの作業コピー（中に `dive/lab/tools/bake-plates.mjs` があること）
- `IDS_FILE`：対象種 id を改行区切りで書いたファイル
- やること：対象種の GLB（`out/` の他の種は混ぜない）を作業コピーの dive/fish/ へ入れ、
  対象種の板を焼き直し、作業コピーの HEAD と違う板と GLB を `staging/` へ集める。
  配信照合用の md5 表を `state/glb-expected.md5` と `state/plates-expected.md5` に出す。
  焼き直しに失敗したら 0 以外で終わる。
- 作業コピーの dive/ は書き換わる。普段の作業ツリーと分けるなら
  `git worktree add --detach <場所>` で作る。
- **「変化あり」は見た目の変化とは限らない**：描画環境が違うと、同じ GLB でも板の md5 が
  変わる。見た目を確かめるときは、公開中の GLB を同じ環境で焼いた板と画素で比べる。

## 5. 監査の回し方

すべて「候補を出す」ための機械監査。確定は写真との目視照合で行う（監査結果だけで直さない）。

- **下ごしらえ監査**（古い素材で作った下ごしらえの検出）：
  `blender -b --factory-startup -P scripts/fishgen/audit_nofins.py`
  結果は工場ルートの `audit-nofins-auto.json`。`AUDIT_FIX=1` を付けると古い分を作り直す。
- **ヒレ判定の監査**（ヒレが体扱い／額がヒレ扱いの誤判定）：
  `qa/finsep_metrics.py` と `qa_finsep.py`（scripts/fishgen 側）で分離状態を計測する。
  候補リストの作り方の前例は工場記録の fin-misclass 系（2026-12-20 の候補集計）を参照。
- **目の監査**：`qa/check_eye_geometry.py <glb>...`（目の円柱化・浮き・眼径比を GLB から測る）、
  `qa/four-eyes-survey.py`（目が4つに見える欠陥の全種調査）。
- **頭部模様の調査**：`qa/head-pattern-census.py`。
- **この一式では未対応**：`four-eyes-survey.py` と `head-pattern-census.py` は、同梱していない
  Muse 側のデータ（`species-cfg.json`、`remake-20261210.json` など）と固定パスを参照する。
- **素材の傾き監査**：`qa/run_all.py`（素材の体軸の傾きを測る。2026-12-21 の全種監査で
  2度以上が205件。結果リストは Muse 側の `lab-reef/source-tilt-audit-2026-12-21.md`）。
  掲載種の補正は 2026-12-23 に実施済み（下の「足した道具」）。
- **自動照合QA**（構築物と素材写真の同アングル照合）：`qa/README.md` の手順どおり。
  レンダー（render_qa.py）→ 目の幾何チェック → 側面照合（measure.py）の順。
  レンダーは頭が右向きに出るので、照合前に反転すること。

### 2026-12-23 に足した道具

- **傾きの補正**：`tools/level_source.py`＋`data/source-level.json`。素材本体は変えず、作業フォルダの写しを水平に回してから構築する。判定は `docs/source-tilt-audit.md` の末尾。素材の作り直しは要らない。
- **並列の構築**：`tools/par_builds.py <工場> <plan.json> <hi|lo> <タグ> [並列数]`。10 種ずつ Blender を分けて回す（4 コアで 4 並列）。
- **手作り下ごしらえ・胸びれの登録の例**：`tools/make_nofins_20261223.py`、`tools/make_pect_20261223.py`（座標は素材を見て読んだ値。胸びれの自動検出は使わない）。
- **lo の絵の縮小**：`FISH_LOD=1` の出力は絵が 2048×1280 のまま。`dive/fish/` へ置いた後に `python3 dive/scripts/shrink-lo-glb.py` で 512 幅に縮める（実行時も 512×320 までしか使わないので見た目は同じ）。対象外の種まで縮むので、触っていない種のファイルは `git checkout` で戻す。
- **lab の板の仕上げ**：`bake_and_stage.sh` で焼いた後に、素材の絵から色・輪郭・ひれ・目を引き直す `dive/lab/tools/srcfin.py` を必ず掛ける（`dive/lab/README.md` の「板を素材の絵から引き直す」）。掛けずに置くと、ぼけた板に戻る。
- **素材は image リポジトリが正**：下ごしらえ（`refs/fish`）を作る前に image リポジトリの最新を取り直す。手元の古い素材を使うと、直した絵が前の絵に戻る（2026-12-23 に 16 種で起きた）。2026-12-24 の 16 種の下ごしらえは `factory/tools/make_refs_20261224.py`。
- **srcfin の後**：`finalpha.py`（ひれの透け）、`touch.py`（種ごとの手直し）、`fan.json` にある種だけ `fan.py`、`pect.txt` にある種だけ `pect.py`。どれも 1 回だけ。

## 6. lab への公開手順

1. 作業ブランチを作る（例：`muse/<作業名>-<日付>`）。main へ直接載せない。
2. GLB（hi と、出来ている分の lo）を `dive/fish/` へ、焼き直した板を `dive/lab/plates/` へ置く。
3. バイナリの GitHub への載せ方：git の push-files はテキスト専用でバイナリは送れない。
   git で push できる環境（Claude のセッションなど）はそのままコミットして push する。
   それができない Muse 側の確立手順は **GitHub Web UI のアップロードで、1回18ファイル程度ずつ**に分けて
   ブランチへコミットする方法（45件一括では失敗した実績あり。弾かれたファイルは次便の先頭で再送）。
   テキストファイルだけなら push-files でもよい。
4. PR を作ってマージする。
5. **配信照合**：Pages（https://adazakuraa.github.io/game/）から公開ファイルを全件取得し、
   `state/plates-expected.md5` および `state/glb-expected.md5` と全数一致を確認する。
   マージ直後は Pages の反映が遅れて先頭分だけ古いことがある（実績あり）。不一致が出たら
   数分待って再照合し、それでも残る分だけを異常として扱う。
6. 本人の実機確認が品質の最終判定。マージ・配信一致は「公開できた」までで、
   「直った」の確定ではない。

公開のタイミングの決まり：全部終わった時にまとめて、か、本人が指示したタイミングで
その時点で終わっている分まで。それ以外では公開しない。

## 7. 品質基準の要点

- **素材画像が正**。3D化の過程で素材から離れない（シルエット・色の分布・ヒレの形）。
  実物写真と素材が食い違う場合は実物（生きている状態・水中の写真）が優先。
  死体・市場・標本の色は基準にしない。
- **厚み**：全種一律の係数は使わない。体型（12型＋特殊体形）と科単位の解剖学設計
  （目印点プロファイル）に従い、尾へ向かって滑らかに漸減させる。尾柄の付け根（P6）は
  その手前（P5）と同等か少し厚く（1.0〜1.15倍）。急に薄くなる段差を作らない。
- **ヒレの付け根**：厚みの付け方に上限がある（付け根を太らせて黒い線に見せる失敗の対策。
  実装は fishgen の共通処理側）。ヒレの穴・欠け・膜の脱落は欠陥として直す。
- **目**：大きさは虹彩の縁で測る（眼球の縁や眼窩で測ると過大になる）。目は独立した球で作り、
  体表面の薄いドームにしない（円柱化・潰れの原因）。自動検出の半径は種によっては実測とずれる
  ので、サンプル種では必ず写真と見比べる。
- **ツヤ**：皮膚分類ごとの値（data/build-plan.json）を使う。全種一律に光らせない。
- **大きさ**：ゲーム内での見た目は図鑑値の1.1倍（ゲーム側の定数。モデル側では調整しない）。
- **容量**：上限を超えたらまず軽量化する。風船感の改善では容量上限の引き上げが本人の判断で
  許可されている（2026-12-21）。判断が要る場合は勝手に緩めず確認する。
- **自動処理でうまくいかない種は個別対応**（手作り下ごしらえ、種別パラメータ）。
  共通処理の範囲外として放置しない。
- **構築後の見比べは必須**：側面・斜め・上面・正面のレンダーを実物の複数角度の写真と
  見比べ、結果を作業記録に残す。写真が取れない角度は「類推」と明記して合否を付けない。
- 決定事項の正本は `~/memory/topics/dive-decisions.md`（Muse 側。このリポジトリには無いので、
  ここから読めない場合は本章が要約。迷う判断は本人に確認する）。新しい決定が出たら
  そちらへ追記する運用なので、作業前に目を通すこと。
