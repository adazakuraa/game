// 地図（海図）に使う、各エリアの実際の地面の高さ（scripts/bake-chart.cjs で測った areaChart.gen.ts）
import { AREA_CHART, CHART_STEP } from './areaChart.gen';
import { SHORE_BLOCK } from './layout';

let grids: Int16Array[] | null = null;
function decode(h: string): Int16Array {
  const s = atob(h), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new Int16Array(u.buffer);
}

/** エリアの箱の中ならその高さ。外なら null。岸より浅くて進めない所は陸として返す */
export function areaChartHeight(x: number, z: number): { h: number; w: number } | null {
  let best = -1, depth = 0;
  for (let k = 0; k < AREA_CHART.length; k++) {
    const a = AREA_CHART[k], d = Math.min(a.half - Math.abs(x - a.cx), a.half - Math.abs(z - a.cz));
    if (d > depth) { depth = d; best = k; } // 箱が重なる所は、より内側の方
  }
  if (best < 0) return null;
  grids ??= AREA_CHART.map((a) => decode(a.h));
  const a = AREA_CHART[best], g = grids[best], n = a.n;
  const fx = Math.min(n - 1.001, (x - a.cx + a.half) / CHART_STEP), fz = Math.min(n - 1.001, (z - a.cz + a.half) / CHART_STEP);
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
  const h = ((g[j * n + i] * (1 - tx) + g[j * n + i + 1] * tx) * (1 - tz) + (g[(j + 1) * n + i] * (1 - tx) + g[(j + 1) * n + i + 1] * tx) * tz) / 10;
  // 箱の縁 15 m は周りの地形となじませる
  return { h: z < -60 && h > SHORE_BLOCK.diver ? Math.max(h, 0) : h, w: Math.min(1, depth / 15) };
}
