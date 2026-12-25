// エリアごとの水の見え方（lab の各エリアの `env` をそのまま写した表）。lab/src/world/area.ts の `AreaEnv` と同じ型・同じ値。
// 本人決定（2026-12-19 追補 8）：水の色は lab の env 値が正。使うのは `?labwater=1` の描画（render/labwater）だけで、
// 既定の描画（environment.ts の ZONE_WATER）はまだ従来のまま。PR-3 以降でエリアの重みブレンドに置き換える。
import type { ZoneId } from './layout';

export type AreaEnv = {
  /** 色ごとの消散係数 (1/m)。大きいほど遠くが見えない */
  sigma?: [number, number, number];
  /** 水そのものの色（散乱光 0..1） */
  scatter?: [number, number, number];
  /** 色によらない減衰（濁り） */
  turb?: number;
  /** 太陽光の強さの倍率 */
  sun?: number;
  /** 空の光の倍率 */
  hemi?: number;
  /** 空の光の色（上, 下）。16 進 */
  hemiColors?: [number, number];
  /** 水面を描かない（洞窟・氷の下・深海など頭上が閉じた所） */
  noSurface?: boolean;
  /** 浮遊物（マリンスノー）の量の倍率 */
  particles?: number;
};

/** lab の既定（書かない欄）。lab/src/water/optics.ts の WATER と main.ts の ENV_DEFAULT */
export const AREA_ENV_DEFAULT = { sigma: [0.3, 0.06, 0.028], scatter: [0.01, 0.13, 0.34], turb: 0.022, sun: 1, hemi: 1, hemiColors: [0xa8dcff, 0x4a5058], particles: 1 } as const;

// 2026-12-25「なるべくリアルに、かつ遊びやすいようなレベルに」：岩礁と流氷は暗すぎて地形が読めないので、散乱光だけ lab の値より 2〜4 割明るくしてある（色合いは同じ）
export const AREA_ENV: Record<ZoneId, AreaEnv> = {
  reef: { sigma: [0.2, 0.05, 0.024], scatter: [0.03, 0.3, 0.42], turb: 0.012, sun: 1.25, hemi: 1.25, hemiColors: [0xb8e8ff, 0xd8cfa8] },
  lagoon: { sigma: [0.18, 0.04, 0.02], scatter: [0.04, 0.34, 0.45], turb: 0.01, sun: 1.05, hemi: 1.0, hemiColors: [0xc0ecff, 0xe0d6b0] },
  rocky: { sigma: [0.34, 0.075, 0.05], scatter: [0.024, 0.18, 0.26], turb: 0.026, sun: 1.2, hemi: 1.7, hemiColors: [0xa8e0e0, 0x6a6a50] },
  dropoff: { sigma: [0.38, 0.05, 0.02], scatter: [0.0, 0.09, 0.4], turb: 0.012, sun: 1.4, hemi: 1.9, hemiColors: [0x90c4ff, 0x305078] },
  // 沖は lab に独立エリアが無い（本人決定 7：lab と同じ作り方で新規に作る）。それまでの仮置きとしてドロップオフの水を使う
  offshore: { sigma: [0.38, 0.05, 0.02], scatter: [0.0, 0.09, 0.4], turb: 0.012, sun: 1.4, hemi: 1.9, hemiColors: [0x90c4ff, 0x305078] },
  cold: { sigma: [0.4, 0.075, 0.05], scatter: [0.009, 0.1, 0.14], turb: 0.008, sun: 0.65, hemi: 2.0, hemiColors: [0xa8d4e0, 0x4a5a60], noSurface: true, particles: 0.6 },
  ruins: { sigma: [0.17, 0.04, 0.022], scatter: [0.008, 0.12, 0.34], turb: 0.006, sun: 1.15, hemi: 1.55 },
  bluehole: { sigma: [0.26, 0.046, 0.02], scatter: [0.003, 0.07, 0.25], turb: 0.008, sun: 1.1, hemi: 1.6 },
  cave: { sigma: [0.07, 0.035, 0.03], scatter: [0.0, 0.004, 0.009], turb: 0.006, sun: 0, hemi: 0.03, hemiColors: [0x203848, 0x101820], noSurface: true, particles: 0 },
  kelp: { sigma: [0.3, 0.05, 0.055], scatter: [0.02, 0.16, 0.24], turb: 0.014, sun: 1.2, hemi: 1.45, hemiColors: [0xc8e4ea, 0x4a4a38], particles: 1.0 },
  estuary: { sigma: [0.24, 0.11, 0.17], scatter: [0.06, 0.105, 0.055], turb: 0.04, sun: 1.5, hemi: 1.25, hemiColors: [0xd8d8b0, 0x4a4228], particles: 1.0 },
  river: { sigma: [0.24, 0.06, 0.075], scatter: [0.02, 0.19, 0.18], turb: 0.022, sun: 1.4, hemi: 1.0, hemiColors: [0xd4e8e0, 0x5a5440], particles: 0.7 },
  deep: { sigma: [0.012, 0.0045, 0.004], scatter: [0.0009, 0.0025, 0.0075], turb: 0.0008, sun: 0, hemi: 0.14, hemiColors: [0x1c2c48, 0x0a0c10], noSurface: true, particles: 0.3 },
};
