// サンゴ礁。実物の礁（浅い礁池〜礁の縁〜沖の斜面）に寄せた作り：
// ・底は白〜クリーム色の石灰質の砂が遠くまで広がる。浅く（礁池 2.5〜4 m）、光が底まで届いて明るい。
// ・砂の上に塊状サンゴの根（パッチ）が群れで点在し、その上と周りにテーブル・枝・脳・カリフラワー状のサンゴがびっしり。群れの間は何もない白砂。
// ・礁の縁から沖へは、尾根（サンゴが育つ）と溝（白砂）が交互に並ぶ斜面。
import * as THREE from 'three';
import { fbm, rng } from '../noise';
import type { Area, AreaCtx } from '../area';
import { Body, CoralKind, Field, buildBodies, buildCoralStock, buildMeadow, buildSand, buildUrchins } from './reef-common';

const SIZE = 160;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 砂の高さ（根を含まない） */
function ground(x: number, z: number): number {
  // 礁池（-z）は浅い砂地。礁の縁（z≈20）から沖へ下る
  let h = -2.7 - 0.9 * sm(-70, -10, z) - 0.5 * sm(-10, 20, z) - 14 * sm(22, 66, z) - 3 * sm(60, 80, z);
  // 尾根と溝：沖の斜面で、沖へ向かって走る
  const warp = fbm(x * 0.02, z * 0.02, 2, 5) * 6;
  const sg = Math.sin((x + warp) * 0.42) * 0.5 + Math.sin((x + warp * 1.3) * 0.17 + 1) * 0.5;
  h += sg * 1.7 * sm(16, 34, z) * (1 - sm(60, 76, z));
  h += fbm(x * 0.03, z * 0.03, 4, 3) * 0.45 + fbm(x * 0.12, z * 0.12, 3, 9) * 0.12;
  return h;
}

export function buildReefArea(ctx: AreaCtx): Area {
  const R = rng(1203);
  const group = new THREE.Group();
  const field = new Field(SIZE, ground);

  // 群落（パッチ）の中心：根が集まる所
  const clusters: { x: number; z: number; r: number }[] = [];
  // 礁池に 18、礁の縁から沖の斜面に 18（斜面は尾根の上に並べる）
  for (let i = 0; i < 200 && clusters.length < 36; i++) {
    const slope = clusters.length >= 18;
    const x = (R() - 0.5) * 124, z = slope ? 8 + R() * 50 : -60 + R() * 66;
    if (clusters.some((c) => Math.hypot(c.x - x, c.z - z) < (c.r + 6) * 1.05)) continue;
    clusters.push({ x, z, r: 5 + R() * 7 });
  }
  const tints: [number, number, number][] = [[0.85, 0.42, 0.2], [0.8, 0.5, 0.32], [0.62, 0.36, 0.55], [0.9, 0.74, 0.6], [0.75, 0.36, 0.3], [0.85, 0.55, 0.3], [0.7, 0.45, 0.5]];
  const bodies: Body[] = [];
  const addBody = (x: number, z: number, r: number) => {
    const y = ground(x, z);
    // 礁池では水面から 1.6 m 以上下に頂が来るように
    const h = Math.min(r * (0.75 + R() * 0.5), Math.max(0.5, (-y - 1.6) / 1.15));
    if (bodies.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.45)) return;
    bodies.push({ x, z, r, h, seed: bodies.length * 31 + 5, y, tint: tints[Math.floor(R() * tints.length)] });
  };
  for (const c of clusters) {
    addBody(c.x, c.z, 1.6 + R() * 1.8);
    const n = 14 + Math.floor(R() * 10);
    for (let j = 0; j < n; j++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * c.r;
      addBody(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, 0.5 + R() * R() * R() * 2.4);
    }
  }
  // 群れから離れた小さな根（白砂にぽつんと）
  for (let i = 0; i < 24; i++) addBody((R() - 0.5) * 140, -66 + R() * 120, 0.7 + R() * 1.1);

  const density = (x: number, z: number) => {
    let d = 0;
    for (const c of clusters) d += Math.exp(-Math.pow(Math.hypot(x - c.x, z - c.z) / (c.r * 1.15), 2));
    const spur = z > 16 ? 0.75 * (0.5 + 0.5 * Math.sin((x + fbm(x * 0.02, z * 0.02, 2, 5) * 6) * 0.42)) : 0;
    return Math.min(1, d + spur * sm(16, 30, z));
  };

  const sand = buildSand(field, bodies, { bright: 1.0, rubble: 1.1, ripple: 0.8, film: 0.12 });
  group.add(sand);
  const { mesh: rocksMesh, spots } = buildBodies(field, bodies, ctx.mobile ? 3 : 4);
  group.add(rocksMesh);

  // 見どころ：群落を向く（yaw は +z が 0。atan2(dx, dz)）
  const toward = (cx: number, cz: number, back: number, side = 0) => {
    const vx = cx + side, vz = cz - back;
    return { x: vx, z: vz, yaw: Math.atan2(cx - vx, cz - vz) };
  };
  const c0 = clusters.reduce((m, c) => (Math.hypot(c.x + 10, c.z + 45) < Math.hypot(m.x + 10, m.z + 45) ? c : m));
  const c1 = clusters.filter((c) => c !== c0).reduce((m, c) => (Math.hypot(c.x, c.z - 5) < Math.hypot(m.x, m.z - 5) ? c : m));
  const mk = (name: string, p: { x: number; z: number; yaw: number }, dy: number, pitch: number) => ({ name, x: p.x, y: Math.max(-14, field.floor(p.x, p.z) + dy), z: p.z, yaw: p.yaw, pitch });
  const views = [
    mk('礁池の白砂とサンゴの根', toward(c0.x, c0.z, 12), 1.4, -0.1),
    mk('サンゴの群落', toward(c1.x, c1.z, 7, 3), 1.2, -0.12),
    mk('礁の縁', { x: 4, z: 14, yaw: 0.1 }, 2.4, -0.22),
    mk('沖の斜面（尾根と溝）', { x: 12, z: 42, yaw: 0, }, 3.5, -0.3),
  ];
  const start = { x: views[0].x, z: views[0].z, yaw: views[0].yaw };

  // 海草：礁池の砂地にまだらに（群落のサンゴには近づけない）
  const push = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const flow = { value: 0 };
  const grass = buildMeadow({
    size: SIZE, mobile: ctx.mobile, seed: 11, blades: 14000,
    density: (x, z) => (z < -8 && density(x, z) < 0.15 ? Math.max(0, fbm(x * 0.05 + 3, z * 0.05, 3, 21) - 0.05) * 4 : 0),
    ground: (x, z) => field.groundAt(x, z), length: [0.2, 0.5], halfWidth: [0.006, 0.01],
    uniforms: { uPush: { value: push }, uFlow: flow },
  });
  group.add(grass);

  // ウニ：根の足元と岩の陰
  const urchins: { x: number; y: number; z: number; s: number }[] = [];
  for (let i = 0; i < 260 && bodies.length; i++) {
    const b = bodies[Math.floor(R() * bodies.length)];
    const a = R() * 6.283, d = b.r * (0.8 + R() * 0.7);
    const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
    urchins.push({ x, y: field.floor(x, z), z, s: 0.1 + R() * 0.1 });
  }
  group.add(buildUrchins(urchins));

  const kinds: CoralKind[] = [
    { names: [], branching: 4, table: true, h: [0.3, 0.8], wide: 0.9, count: 320, onRock: 0.5, tint: [1.05, 0.95, 0.85] },
    { names: [], branching: 4, h: [0.35, 0.8], wide: 1.8, count: 3000, onRock: 0.9, clump: 8 },
    { names: [], branching: 3, h: [0.3, 0.6], wide: 1.6, count: 1000, onRock: 0.85, clump: 8, tint: [0.97, 0.95, 1.03] },
    { names: ['brain', 'brain_v2', 'brain_v3', 'brain_v4'], h: [0.3, 0.9], count: 40, onRock: 0.75 },
    { names: ['bush', 'bush_v2', 'bush_v3', 'carpet-bush'], h: [0.3, 0.8], count: 50, onRock: 0.85 },
    { names: ['carpet-plate', 'carpet-brain', 'carpet-bush_v2'], h: [0.12, 0.3], wide: 1.4, count: 80, onRock: 0.95 },
    { names: ['yagi', 'yagi_v2'], h: [0.5, 1.2], count: 26, onRock: 0.8 },
    { names: ['anemone', 'anemone_v2'], h: [0.2, 0.4], count: 24, onRock: 0.85 },
  ];
  const ready = buildCoralStock({
    base: ctx.floraBase, mobile: ctx.mobile, kinds, rockSpots: spots,
    floor: (x, z) => field.floor(x, z), near: [...views, start], nearR: 10,
    groundPick: (r) => {
      for (let t = 0; t < 40; t++) {
        const x = (r() - 0.5) * SIZE * 0.92, z = (r() - 0.5) * SIZE * 0.92;
        if (r() < Math.min(1, density(x, z) * 1.6)) return { x, z };
      }
      return null;
    },
  }).then((g) => { group.add(g); }).catch((e) => console.error("coral fail", e));

  return {
    id: 'reef', name: 'サンゴ礁', sub: '色とりどりの魚', group, half: SIZE / 2 - 5,
    floor: (x, z) => field.floor(x, z),
    rocks: bodies.filter((b) => b.r > 1.2).map((b) => ({ x: b.x, z: b.z, r: b.r })),
    start, views,
    grass: grass, push,
    env: { sigma: [0.2, 0.05, 0.024], scatter: [0.03, 0.3, 0.42], turb: 0.012, sun: 1.25, hemi: 1.25, hemiColors: [0xb8e8ff, 0xd8cfa8] },
    update: (t) => { flow.value = t; },
    ready,
  };
}
