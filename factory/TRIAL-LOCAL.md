# パッケージ動作確認の記録（TRIAL-LOCAL）

2026-12-23、Muse 側で実施。パッケージ内のスクリプトと手順だけで（工場本体のコードを
参照せずに）確認した。素材 PNG は工場の refs から一時的にコピーして使った
（image リポジトリ収録分と同一のファイル。確認後にパッケージからは外した）。

## 1. 下ごしらえ（_nofins_auto）の再生成の一致

方法：パッケージ版 `tools/regen_check.py`（パッケージの build.py の auto_nofins を使用）で
3種を再生成し、工場既存の `<id>_nofins_auto.png` と画素単位で比較した。

対象は自動版に依存する種（手作り版が無い種）から体形の違う3種を選んだ：
reefstingray（エイ・扁平）、zebrautsubo（ウツボ・長体形）、akaei2（エイ・標準経路）。

結果：**3種とも完全一致**（差分画素の割合 0.0、平均絶対差 0.0）。
自動版下ごしらえは素材から決定的に再生成できる。パッケージに同梱しなくてよい。
- reefstingray：1344×1792、snout 70 / peduncle 1665 / tail 1750
- zebrautsubo：1280×2112、snout 128 / peduncle 1897 / tail 1992
- akaei2：1152×2048、snout 86 / peduncle 1508 / tail 1989

## 2. 1種の構築（madai）

方法：パッケージのドライバ `tools/run_builds.py hi` に madai 1種の plan
（rough 0.68 / spec 0.315、data/build-plan.json の値）を渡して構築。
比較相手は 2026-12-23 に公開された構築物（lab-reef/listwide-fix12/glb/madai.glb、PR #371 で公開）。

結果：
- 容量：490,036 バイト（公開版と同値）
- 三角形数：5,856（同値）、頂点数：2,970（同値）
- 外形寸法（XYZ の広がり）：0.4506 × 0.2611 × 0.0897（同値）
- GLB の JSON 部：完全一致。バイナリ部の差分は全体の 0.19%（946バイト）で、
  テクスチャ画像の再符号化に由来する範囲（196,080〜198,094 バイト目）に限られ、
  形状データ（後半100KB）は完全一致だった。
- FISHSTATS：tris 5856 / verts 2970 / fins 4 / pect true / eyes 1（公開時の記録と整合）

## 3. 板の焼き直し（madai）

方法：パッケージの `tools/bake_and_stage.sh` を、game リポジトリの作業コピー
（lab-reef/bake-wt2）を GAME_WT に指定して実行。対象は madai のみ。
作業コピーの原板は事前に退避し、確認後に復元した。

結果：パッケージ構築の GLB から焼き直した板は、現在の公開板と **md5 が完全一致**
（madai.json / madai.webp とも）。変化なしとして正しく判定された（plates-changed 0件）。

## まとめ
パッケージ単体で「素材 → 構築 → 板」までが現行工場と同じ結果になることを確認した。
残る未確認は次段階（Claude 側の環境での試行）で見る項目：Blender の入手と配置、
image リポジトリからの素材取得の実地確認、GitHub Web UI 経由の公開作業。
