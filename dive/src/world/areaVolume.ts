// lab の立体エリア（SDF）を、配置表（areaPlace.ts）の場所へ立体区画（volumes.ts）として置く道具（PR-3）。
// 距離場は、箱の中＝lab の距離場、接続帯＝lab と今の海底（y − 自然な高さ）の重み付きの混ぜ、帯の外＝今の海底。
// 区画の範囲は Terrain の区画（40 m）へ外側に丸める。
import { areaWeight, worldToLocal, type AreaPlace, AREA_BAND } from './areaPlace';
import { heightAtBase } from './layout';
import { registerPatch, type Sdf, type VolumePatch } from './volumes';

const GRID = 40;

export function registerAreaVolume(
  place: AreaPlace,
  /** lab の距離場（ローカル座標。lab の `Area.solid` と同じ向き：負が岩の中） */
  labSdf: Sdf,
  /** lab の「上から見た床」（ローカル座標）。庇の上面を含む最も上の面 */
  labTop: (lx: number, lz: number) => number,
  range: { yLo: number; yHi: number },
  material?: VolumePatch['material'],
  hidden = false,
): VolumePatch {
  const r = place.half + AREA_BAND;
  const patch: VolumePatch = {
    id: place.id,
    x0: Math.floor((place.cx - r) / GRID) * GRID, x1: Math.ceil((place.cx + r) / GRID) * GRID,
    z0: Math.floor((place.cz - r) / GRID) * GRID, z1: Math.ceil((place.cz + r) / GRID) * GRID,
    yLo: range.yLo, yHi: range.yHi,
    sdf(x, y, z) {
      const w = areaWeight(place, x, z);
      const base = y - heightAtBase(x, z);
      if (w <= 0) return base;
      return base + ((() => { const [lx, lz] = worldToLocal(place, x, z); return labSdf(lx, y, lz); })() - base) * w;
    },
    top(x, z) {
      const b = heightAtBase(x, z);
      const w = areaWeight(place, x, z);
      return w <= 0 ? b : b + (labTop(...worldToLocal(place, x, z)) - b) * w;
    },
    material,
    hidden,
  };
  registerPatch(patch);
  return patch;
}
