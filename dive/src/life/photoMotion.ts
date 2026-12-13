/**
 * 魚以外の写真風モデルの「部位ごとの動き」の重み（`aBend`・`aFlap`・`aPulse`）。
 * 設計：docs/PHOTO-MODEL-NONFISH-DESIGN.md §4。three に依存しない（node で単体テストできる）。
 *
 * 工場の GLB が `_BEND`・`_FLAP`・`_PULSE` を持つとき（要求仕様 docs/PHOTO-MODEL-NONFISH-FACTORY-SPEC.md）は、それを使う（photoGlb.ts が読む）。
 * 持たない現行の GLB は、ここで形（位置）から推定する。推定は手続き生成の体（models.ts・rays.ts・turtles.ts・cephalopods.ts）と同じ向きの重みにする：
 *   - クラゲ・メンダコ型：傘（外へ行くほど・上ほど）が拍動（aPulse）、触手・腕は先ほど揺れる（aBend）
 *   - エイ・ウミガメ：翼・ひれ（体の中心線から離れるほど）が上下にはばたく（aFlap。非負＝旧経路）
 *   - タコ：腕が先ほど波打つ（aBend）
 * 座標は photoGlb.ts が書き出すゲーム座標（頭 +Z・上 +Y・体長 1）。
 */

export type Motion = { aBend: Float32Array; aFlap: Float32Array; aPulse: Float32Array };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** 推定の対象にする種の類（`def.kind`）。それ以外は全部 0（動かさない） */
export const MOTION_KINDS = new Set(['jelly', 'dumbo', 'ray', 'turtle', 'octopus']);

/** 重みを持つ頂点属性が GLB に無いときの推定。`fin` は aFin（2＝目は動かさない） */
export function deriveMotion(kind: string, position: Float32Array, fin: Float32Array): Motion {
  const n = fin.length;
  const out: Motion = { aBend: new Float32Array(n), aFlap: new Float32Array(n), aPulse: new Float32Array(n) };
  if (!MOTION_KINDS.has(kind) || !n) return out;
  let xMax = 1e-6, yMin = Infinity, yMax = -Infinity, rMax = 1e-6;
  for (let k = 0; k < n; k++) {
    const x = position[k * 3], y = position[k * 3 + 1], z = position[k * 3 + 2];
    xMax = Math.max(xMax, Math.abs(x)); yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
    rMax = Math.max(rMax, Math.hypot(x, z));
  }
  const hy = Math.max(1e-6, yMax - yMin);
  for (let k = 0; k < n; k++) {
    if (fin[k] === 2) continue; // 目
    const x = position[k * 3], y = position[k * 3 + 1], z = position[k * 3 + 2];
    const r = clamp01(Math.hypot(x, z) / rMax), yn = clamp01((y - yMin) / hy);
    switch (kind) {
      case 'jelly':
      case 'dumbo': {
        // 傘：中心から離れるほど・上ほど拍動。下に垂れた部分（触手・口腕）は拍動せず先ほど揺れる
        const bell = smooth(0.3, 0.6, yn);
        out.aPulse[k] = clamp01(r * 1.6) * bell * (kind === 'dumbo' ? 1 : 0.9);
        out.aBend[k] = (1 - bell) * clamp01((0.55 - yn) / 0.55) * 1.2;
        break;
      }
      case 'ray':
        // 翼（胸びれ）：体の中心線から離れるほど上下にはばたく（付け根 0 → 翼端 1）
        out.aFlap[k] = Math.pow(clamp01(Math.abs(x) / xMax), 1.5) * 1.3;
        break;
      case 'turtle':
        // 前びれ：甲羅の幅（xMax の 0.35）より外だけ。後ろびれは小さく
        out.aFlap[k] = smooth(0.3, 0.95, Math.abs(x) / xMax) * (z > 0 ? 1.2 : 0.4);
        break;
      case 'octopus':
        // 腕：体の中心から離れるほど波打つ
        out.aBend[k] = smooth(0.25, 1, r) * 0.9;
        break;
    }
  }
  return out;
}

/**
 * 魚以外の写真風モデル（GLB に `_BEND`・`_PULSE` の重みがある）の動きの係数。種の定義（`def.swim`・`def.pulse`）が無いときの既定。
 * 重み（0〜1.5）× ここの振幅 ＝ 体長に対する動き。係数は GLB に持たせない（NONFISH-DESIGN §1）。
 *   swim = [周波数, 腕・脚・触角の横ずれの振幅, 進行波の波数]、pulse = [周波数, 外套膜の拍動の振幅]（タコの `_PULSE` は最大 0.25）。
 * タコ：腕（部位 11）の曲げと外套膜の呼吸。甲殻類：脚・触角・腕（部位 11・14）の波。
 */
export const NF_PHOTO_MOTION: Record<string, { swim?: [number, number, number]; pulse?: [number, number] }> = {
  octopus: { swim: [0.7, 0.05, 1], pulse: [1.5, 0.35] },
  lobster: { swim: [1.2, 0.07, 3] },
  // クラゲ・メンダコ型（段 2）：触手・口腕・腕（部位 11）の揺れ。拍動（`_PULSE`）は種の `def.pulse`、メンダコ型のひれは `def.flap`
  jelly: { swim: [0.8, 0.08, 2] },
  dumbo: { swim: [0.8, 0.05, 2] },
};
