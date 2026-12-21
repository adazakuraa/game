// エリアの高さ場の置き換え（PR-3）。lab の `floor(lx, lz)` を世界の高さ場へ、重み（areaPlace.ts）で混ぜて差し込む。
// 登録が無ければ何もしない（既定）。layout.ts の heightAt / surfaceTopAt から呼ばれる（循環を避けるため layout は読み込まない）。
import { type AreaPlace, areaWeight } from './areaPlace';

type Override = { place: AreaPlace; floor: (lx: number, lz: number) => number };
const overrides: Override[] = [];
export let areaHeightRevision = 0;

/** lab の床の高さ関数 floor(lx, lz)（エリアのローカル座標）を、そのエリアの箱と接続帯に差し込む */
export function registerAreaHeight(place: AreaPlace, floor: (lx: number, lz: number) => number): void {
  overrides.push({ place, floor });
  areaHeightRevision++;
}
export function clearAreaHeights(): void {
  overrides.length = 0;
  areaHeightRevision++;
}
export const hasAreaHeights = (): boolean => overrides.length > 0;

/** 今の地形 base を、登録されたエリアの床へ重みで混ぜた高さ */
export function blendAreaHeight(x: number, z: number, base: number): number {
  let h = base;
  for (let i = 0; i < overrides.length; i++) {
    const o = overrides[i];
    const w = areaWeight(o.place, x, z);
    if (w <= 0) continue;
    h += (o.floor(x - o.place.cx, z - o.place.cz) - h) * w;
  }
  return h;
}
