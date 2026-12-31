// lab のエリアを組み込んだとき（?labareas）に、ゲーム側の座標（ダイブポイント・宝箱・撮影スポット）を
// lab の地形の上へ置き直す（エリア移植 PR-6）。`LabAreas` が組み込んだ直後に 1 度だけ呼ぶ。
// 座標は「箱の中心 ＋ lab のローカル座標」。lab に無い物（砂紋・海外の川など）は動かさず、確認事項に残してある。
import type { Area } from '../../lab/src/world/area';
import { DIVE_POINTS, VENT, type ZoneId } from './layout';
import { CHESTS } from '../game/chests';
import { SPOTS } from '../game/spots';
import { localToWorld, placeKey, type AreaPlace } from './areaPlace';

/** lab の見どころ（視点）の少し先＝その名前の物の位置、のおおよそ */
function viewTarget(area: Area, name: string, dist = 10): [number, number] | null {
  const v = area.views.find((w) => w.name.includes(name));
  return v ? [v.x - Math.sin(v.yaw) * dist, v.z - Math.cos(v.yaw) * dist] : null;
}

const undo = new Map<string, (() => void)[]>();
/** 置き直しを元へ戻す（エリアを外すとき） */
export function revertHostedGameplay(key: string): void {
  for (const f of undo.get(key) ?? []) f();
  undo.delete(key);
}
const saved = new Set<string>();
function remember(key: string, tag: string, restore: () => void): void {
  if (saved.has(key + tag)) return; // 最初の値だけ覚える
  saved.add(key + tag);
  const l = undo.get(key) ?? []; l.push(() => { restore(); saved.delete(key + tag); }); undo.set(key, l);
}
export { remember as rememberForRevert };

export function applyHostedGameplay(place: AreaPlace, area: Area): void {
  const key = place.key ?? place.id;
  const id = place.id as ZoneId;
  if (place.key) return; // 同じゾーンの 2 つ目の箱（アマゾンの川）はゲーム側の座標を持たない
  const W = (lx: number, lz: number): [number, number] => localToWorld(place, lx, lz);
  // ダイブポイント：lab の開始位置
  const dp = DIVE_POINTS.find((d) => d.id === id);
  if (dp) {
    { const o = { x: dp.x, z: dp.z, yaw: dp.yaw, sub: dp.sub }; remember(key, 'dp' + dp.id, () => { dp.x = o.x; dp.z = o.z; dp.yaw = o.yaw; dp.sub = o.sub; }); }
    [dp.x, dp.z] = W(area.start.x, area.start.z);
    dp.yaw = place.rot ? area.start.yaw + Math.PI : area.start.yaw;
    // lab の yaw は +Z が 0、本編は -Z が 0。サンゴ礁と岩礁は見どころを正面にする（ほかのエリアは未対応）
    if (id === 'reef' || id === 'rocky') dp.yaw += Math.PI;
    if (id === 'cave') dp.sub = 'ブルーホールの底の横穴から入る行き止まりの洞窟（ライト必須）';
  }
  const chest = (cid: string, lx: number, lz: number) => { const c = CHESTS.find((q) => q.id === cid); if (c) { const o = { x: c.x, z: c.z }; remember(key, 'c' + cid, () => { c.x = o.x; c.z = o.z; }); [c.x, c.z] = W(lx, lz); } };
  const spot = (sid: string, p: [number, number] | null) => { const s = SPOTS.find((q) => q.id === sid); if (s && p) { const o = { x: s.x, z: s.z }; remember(key, 's' + sid, () => { s.x = o.x; s.z = o.z; }); const [x, z] = W(p[0], p[1]); s.x = x; s.z = z; } };
  if (id === 'cave') {
    chest('c_cave', 57, 53);      // 行き止まり（本線の奥）
    chest('c_cave_mid', -10, -14); // 大広間
  } else if (id === 'bluehole') {
    chest('c_bluehole', 2 + 23 * Math.cos(2.2), 6 + 23 * Math.sin(2.2));
  } else if (id === 'deep') {
    { const o = { x: VENT.x, z: VENT.z }; remember(key, 'vent', () => { VENT.x = o.x; VENT.z = o.z; }); }
    [VENT.x, VENT.z] = W(8, 36);
    spot('vent', [8, 36]);
    spot('whalefall', [22, -34]);
    chest('c_deep', 8 + 30, 36 + 20);
  } else if (id === 'rocky') {
    spot('arch', viewTarget(area, 'アーチ'));
  }
}

/** 深海の名目水深（本人の回答 5：lab の 650〜850 m に合わせる）。実際の深さ 150〜430 m を 650〜850 m へ写して表示する */
export function nominalDepth(d: number, hosted: boolean): number {
  if (!hosted || d < 150) return d;
  return 650 + Math.min(1, (d - 150) / 280) * 200;
}
export function nominalRange(r: [number, number], hosted: boolean): [number, number] {
  return [Math.round(nominalDepth(r[0], hosted)), Math.round(nominalDepth(r[1], hosted))];
}
