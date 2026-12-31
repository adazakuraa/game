// lab のエリアを置いたとき、魚の住みか点（Homes）を lab の地形から作り直す（エリア移植 PR-7）。
// 箱の中の昔の住みか点（昔の景色の上の点）は捨て、箱ごとに lab の床・岩（Area.rocks）から種別の点を作る。
import * as THREE from 'three';
import type { Area } from '../../lab/src/world/area';
import type { Homes } from './flora';
import { inReplacedBox } from './areaHeight';
import { localToWorld, type AreaPlace } from './areaPlace';

type Host = { place: AreaPlace; area: Area };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export type HomesSnap = { lists: Map<string, THREE.Vector3[]>; crevices: THREE.Vector3[]; creviceR: number[] };
const LIST_KEYS = ['anemones', 'reefSpots', 'rockSpots', 'coralTops', 'coralAll', 'underTables', 'wallSpots', 'sandSpots', 'grassSpots', 'bommieSpots', 'coldSpots', 'caveSpots', 'caveTopSpots', 'kelpSpots', 'estChannel', 'estFlat', 'mangrove', 'reed', 'riverLow', 'riverRiffle', 'riverPool', 'riverUp', 'riverStones', 'riverSand', 'yagiSpots'] as const;
/** lab のエリアを置く前の住みか点を覚える（エリアを外すと戻せるように） */
export function snapshotHomes(h: Homes): HomesSnap {
  const lists = new Map<string, THREE.Vector3[]>();
  for (const k of LIST_KEYS) lists.set(k, [...h[k]]);
  return { lists, crevices: [...h.crevices], creviceR: [...h.creviceR] };
}
export function restoreHomes(h: Homes, snap: HomesSnap): void {
  for (const k of LIST_KEYS) { h[k].length = 0; h[k].push(...snap.lists.get(k)!); }
  h.crevices.length = 0; h.crevices.push(...snap.crevices); h.creviceR.length = 0; h.creviceR.push(...snap.creviceR);
}

export function rebuildHomes(h: Homes, hosts: Host[]): void {
  // 1) 箱の中の昔の点を捨てる（creviceR は crevices と並び）
  const keep = (v: THREE.Vector3) => !inReplacedBox(v.x, v.z);
  const keys = ['anemones', 'reefSpots', 'rockSpots', 'coralTops', 'coralAll', 'underTables', 'wallSpots', 'sandSpots', 'grassSpots', 'bommieSpots', 'coldSpots', 'caveSpots', 'caveTopSpots', 'kelpSpots', 'estChannel', 'estFlat', 'mangrove', 'reed', 'riverLow', 'riverRiffle', 'riverPool', 'riverUp', 'riverStones', 'riverSand', 'yagiSpots'] as const;
  for (const k of keys) { const a = h[k]; const n = a.filter(keep); a.length = 0; a.push(...n); }
  const cv: THREE.Vector3[] = [], cr: number[] = [];
  h.crevices.forEach((v, i) => { if (keep(v)) { cv.push(v); cr.push(h.creviceR[i]); } });
  h.crevices.length = 0; h.crevices.push(...cv); h.creviceR.length = 0; h.creviceR.push(...cr);

  // 2) lab の床・岩から作る
  for (const { place, area } of hosts) {
    const id = place.key ?? place.id;
    const W = (lx: number, lz: number): [number, number] => localToWorld(place, lx, lz);
    const fl = (lx: number, lz: number) => area.floor(lx, lz);
    const grid = (step: number, f: (lx: number, lz: number, y: number, wx: number, wz: number) => void) => {
      const hf = area.half - 4;
      for (let lx = -hf; lx <= hf; lx += step) for (let lz = -hf; lz <= hf; lz += step) { const [wx, wz] = W(lx, lz); f(lx, lz, fl(lx, lz), wx, wz); }
    };
    const rocks = area.rocks.map((r) => { const [wx, wz] = W(r.x, r.z); return { wx, wz, y: fl(r.x, r.z), r: r.r }; });
    const slope = (lx: number, lz: number) => Math.hypot(fl(lx + 1.5, lz) - fl(lx - 1.5, lz), fl(lx, lz + 1.5) - fl(lx, lz - 1.5)) / 3;
    const rockSet = (arr: THREE.Vector3[], up = 0.6) => rocks.forEach((k) => arr.push(V(k.wx, k.y + Math.min(up, k.r * 0.5), k.wz)));
    rockSet(h.rockSpots);
    rocks.forEach((k) => { h.crevices.push(V(k.wx, k.y + 0.3, k.wz)); h.creviceR.push(Math.max(0.4, k.r * 0.4)); });
    switch (id) {
      case 'reef':
        rocks.forEach((k) => { h.reefSpots.push(V(k.wx, k.y + 0.5, k.wz)); const c = V(k.wx, k.y + Math.min(1.2, k.r * 0.6), k.wz); h.coralTops.push(c); h.coralAll.push(c); h.coralKind.set(c, 'branch'); h.underTables.push(V(k.wx, k.y + 0.3, k.wz)); });
        grid(9, (_x, _z, y, wx, wz) => { if (slope(_x, _z) < 0.15) h.sandSpots.push(V(wx, y, wz)); });
        break;
      case 'lagoon':
        grid(7, (_x, _z, y, wx, wz) => { h.grassSpots.push(V(wx, y, wz)); h.sandSpots.push(V(wx, y, wz)); });
        break;
      case 'rocky':
        grid(10, (lx, lz, y, wx, wz) => { if (slope(lx, lz) > 0.6) h.wallSpots.push(V(wx, y + 1.2, wz)); else h.sandSpots.push(V(wx, y, wz)); });
        break;
      case 'dropoff': case 'bluehole':
        grid(8, (lx, lz, y, wx, wz) => { if (slope(lx, lz) > 0.8) h.wallSpots.push(V(wx, y + 1.5, wz)); else h.sandSpots.push(V(wx, y, wz)); });
        break;
      case 'cold':
        rockSet(h.coldSpots, 0.8);
        break;
      case 'ruins':
        grid(10, (_x, _z, y, wx, wz) => { h.sandSpots.push(V(wx, y, wz)); });
        break;
      case 'cave':
        rocks.forEach((k) => h.caveSpots.push(V(k.wx, k.y + 0.8, k.wz)));
        break;
      case 'kelp':
        rocks.forEach((k) => { for (const up of [2.5, 5, 8]) h.kelpSpots.push(V(k.wx, k.y + up, k.wz)); });
        grid(9, (_x, _z, y, wx, wz) => { h.sandSpots.push(V(wx, y, wz)); });
        break;
      case 'estuary':
        grid(8, (_x, _z, y, wx, wz) => { (y < -3.5 ? h.estChannel : h.estFlat).push(V(wx, y + 0.3, wz)); });
        rocks.forEach((k) => h.mangrove.push(V(k.wx, k.y + 0.8, k.wz)));
        break;
      case 'river': case 'amazon':
        rocks.forEach((k) => h.riverStones.push(V(k.wx, k.y + 0.5, k.wz)));
        grid(7, (_x, _z, y, wx, wz) => {
          const p = V(wx, y + 0.8, wz), up = place.rot ? _z < -10 : _z > 10; // lab の上流（+z）
          if (y < -3.5) (up ? h.riverUp : h.riverPool).push(p);
          else if (y > -2.4) h.riverRiffle.push(p);
          else (up ? h.riverUp : h.riverLow).push(p);
          if (slope(_x, _z) < 0.1) h.riverSand.push(V(wx, y, wz));
        });
        break;
      default: break;
    }
  }
}
