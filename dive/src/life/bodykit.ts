/**
 * M-0（依頼 109）：種群ごとの固有の体（M-1〜M-8）が共通で使う部品の入口。
 * 中身は `mammals.ts` にあり、ここは再輸出だけ（哺乳類の形・数値は変えない）。
 * 新しい体（ウミガメ・エイ・ウツボ…）は `mammals.ts` を直接 import せず、ここから部品を取る。
 *
 *  - `tube`：上・下・半幅・中心線の 4 本の曲線から作るスーパー楕円の管（胴・頭・首・尾）。`Prof` が曲線の束。
 *  - `limb`：付け根から伸びる板状の肢・ひれ（羽ばたきの重み付き）。
 *  - `capK` / `surfX`：管の端のすぼまり・表面の x。`angles`：断面の分割角。
 *  - `sstep` / `clamp01` / `pchip`：なめらかな段・クランプ・単調な補間曲線。
 *  - `setUV` / `finishParts`：UV の付け直しと部品の結合（1 種＝1 InstancedMesh にまとめる）。
 *  - `eyeCap`：目の球冠。
 *  - `MAM_PATCH`：色見本の隅（ひれ・肢の UV をここへ向ける）。
 */
export {
  MAM_PATCH,
  angles,
  capK,
  clamp01,
  eyeCap,
  finishParts,
  limb,
  pchip,
  setUV,
  sstep,
  surfX,
  tube,
} from './mammals';
export type { Part, Pts, Prof, V3 } from './mammals';
