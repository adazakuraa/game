// 沖（offshore）：lab に無いエリアを、lab の作り方（lab の砂のメッシュ `buildSand`・水の光学）で新しく作る（エリア移植 PR-6）。
// 沖は開けた海で、海底は広い砂泥の斜面。形（大きな起伏）は今の世界の地形（heightAtBase）のまま＝箱の縁で今の地形と必ず合い、
// その上に lab の砂紋と、砂に半ば埋まった岩のかけらを足す。魚は今の沖のまま（大物・群れ）。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../../lab/src/world/area';
import { Field, buildSand } from '../../lab/src/world/areas/reef-common';
import { heightAtBase } from './layout';

const SIZE = 160;

export function buildOffshoreArea(cx: number, cz: number) {
  return (_ctx: AreaCtx): Area => {
    const group = new THREE.Group();
    // 砂紋：波長 3〜6 m、高さ数 cm。向きがゆっくり変わる
    const ripple = (x: number, z: number) => 0.045 * Math.sin((x * 0.9 + z * 0.35 + 3 * Math.sin(z * 0.05)) * 0.9) + 0.03 * Math.sin((z * 1.1 - x * 0.4) * 0.8 + 1.7);
    // 点在する岩のかけら（砂に半ば埋まる）
    const blobs: { x: number; z: number; r: number; h: number }[] = [];
    let s = 4242; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 14; i++) blobs.push({ x: (R() - 0.5) * 130, z: (R() - 0.5) * 130, r: 1.5 + R() * 3, h: 0.5 + R() * 0.9 });
    const mass = (x: number, z: number): number => {
      let m = 0;
      for (const b of blobs) { const d = Math.hypot(x - b.x, z - b.z) / b.r; if (d < 1) m = Math.max(m, b.h * (1 - d * d)); }
      return m;
    };
    const ground = (x: number, z: number): number => heightAtBase(x + cx, z + cz) + ripple(x, z) + mass(x, z);
    const field = new Field(SIZE, ground, 0.5);
    group.add(buildSand(field, [], { bright: 0.75, rubble: 0.1, ripple: 0.5, film: 0.2 }, (x, z) => Math.min(1, mass(x, z) / 0.5)));
    return {
      id: 'offshore', name: '沖', sub: '開けた海', group, half: 75,
      floor: (x, z) => field.floor(x, z),
      rocks: blobs.map((b) => ({ x: b.x, z: b.z, r: b.r })),
      start: { x: 0, z: 0, yaw: Math.PI },
      views: [{ name: '沖の砂地', x: 0, y: -20, z: 0, yaw: Math.PI, pitch: -0.1 }],
    };
  };
}
