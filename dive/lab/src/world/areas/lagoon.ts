// 浅瀬ラグーン。非常に浅く（1〜4 m）透明で、白砂に砂紋、アマモ・リュウキュウスガモの草地、点在する小さな根、ナマコ・巻貝。
// 光が底まで届いて明るい。参考は本編 layout.ts の lagoon（砂地と海草）。
import * as THREE from 'three';
import { fbm, rng } from '../noise';
import { mergeGeoms } from '../reef';
import { underwater } from '../../water/optics';
import type { Area, AreaCtx } from '../area';
import { Body, CoralKind, Field, buildBodies, buildCoralStock, buildMeadow, buildSand } from './reef-common';

const SIZE = 160;

function ground(x: number, z: number): number {
  // 平らな浅い砂地。ゆるい砂丘と、水路（少し深い筋）
  const chan = Math.exp(-Math.pow((x - 18 * Math.sin(z * 0.03) - 5) / 7, 2)) * 1.0;
  return -2.3 - 0.8 * (0.5 + 0.5 * Math.sin(z * 0.012 + 1)) - chan
    + fbm(x * 0.025, z * 0.025, 4, 3) * 0.9 + fbm(x * 0.1, z * 0.1, 3, 9) * 0.1;
}

export function buildLagoonArea(ctx: AreaCtx): Area {
  const R = rng(77);
  const group = new THREE.Group();
  const field = new Field(SIZE, ground);

  // 小さな根：まばら。頂は水面から 1 m 以上下
  const tints: [number, number, number][] = [[0.9, 0.6, 0.3], [0.8, 0.55, 0.3], [0.95, 0.85, 0.6], [0.7, 0.5, 0.6]];
  const bodies: Body[] = [];
  for (let i = 0; i < 70; i++) {
    const x = (R() - 0.5) * 140, z = (R() - 0.5) * 140;
    const r = 0.5 + R() * R() * 1.8;
    const y = ground(x, z);
    const h = Math.min(r * (0.7 + R() * 0.4), Math.max(0.3, -y - 1.0));
    if (bodies.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 1.2 + 2)) continue;
    bodies.push({ x, z, r, h, seed: i * 13 + 4, y, tint: tints[Math.floor(R() * tints.length)] });
  }

  // 草地の密度：大きなまだら。水路は砂のまま
  const meadow = (x: number, z: number) => {
    const m = fbm(x * 0.02 + 5, z * 0.02 - 3, 4, 31);
    const chan = Math.exp(-Math.pow((x - 18 * Math.sin(z * 0.03) - 5) / 8, 2));
    const near = bodies.some((b) => Math.hypot(b.x - x, b.z - z) < b.r * 1.2);
    return near ? 0 : Math.min(1, Math.max(0, (m - 0.1) * 9)) * (1 - chan);
  };

  group.add(buildSand(field, bodies, { bright: 0.78, rubble: 0.25, ripple: 1.6, film: 0.1 }));
  const { mesh, spots } = buildBodies(field, bodies, ctx.mobile ? 3 : 4);
  group.add(mesh);

  const push = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const flow = { value: 0 };
  const grass = buildMeadow({
    size: SIZE, mobile: ctx.mobile, seed: 21, blades: 130000, tuft: [4, 9],
    density: meadow, ground: (x, z) => field.groundAt(x, z),
    length: [0.25, 0.55], halfWidth: [0.007, 0.012],
    uniforms: { uPush: { value: push }, uFlow: flow },
    colors: [[0.12, 0.26, 0.09], [0.4, 0.6, 0.2]],
  });
  group.add(grass);

  // 巻貝とナマコ（草地のへり・砂の上）
  const mk = (n: number, geo: THREE.BufferGeometry, color: number, s0: number, s1: number, lay: boolean) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    underwater(mat, {}, 'critter');
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = (R() - 0.5) * 130, z = (R() - 0.5) * 130;
      const s = s0 + R() * (s1 - s0);
      Q.setFromEuler(new THREE.Euler(lay ? 0 : (R() - 0.5) * 0.6, R() * 6.28, 0));
      S.set(s, s, s);
      P.set(x, field.floor(x, z) + s * 0.1, z);
      M.compose(P, Q, S);
      inst.setMatrixAt(i, M);
      c.setHSL(0.07 + R() * 0.05, 0.25 + R() * 0.3, 0.45 + R() * 0.3);
      inst.setColorAt(i, c);
    }
    inst.castShadow = true;
    return inst;
  };
  // ナマコ：長い丸い棒（黒〜褐色）。巻貝：円錐を巻いた形
  const cuke = new THREE.CapsuleGeometry(0.5, 2.2, 3, 8); cuke.rotateZ(Math.PI / 2); cuke.scale(1, 0.7, 1);
  group.add(mk(70, cuke, 0x4a3a2a, 0.09, 0.15, true));
  const shell = new THREE.ConeGeometry(0.5, 1.3, 9, 1); shell.translate(0, 0.45, 0); shell.rotateZ(Math.PI / 2.4);
  group.add(mk(160, shell, 0xd9c7a0, 0.04, 0.09, false));

  // 根の上と周りのサンゴ（少なめ）
  const kinds: CoralKind[] = [
    { names: ['branch-1', 'branch-2'], h: [0.25, 0.6], count: 60, onRock: 0.85 },
    { names: ['brain', 'brain_v2'], h: [0.2, 0.5], count: 50, onRock: 0.85 },
    { names: ['bush', 'bush_v2'], h: [0.2, 0.5], count: 50, onRock: 0.85 },
    { names: ['carpet-plate', 'carpet-brain'], h: [0.1, 0.22], wide: 1.4, count: 90, onRock: 0.95 },
  ];
  // 草地の縁を探して見どころにする（草地が見えない所に置かない）
  const findMeadow = (px: number, pz: number, want: number) => {
    let best = { x: px, z: pz }, bd = 1e9;
    for (let x = -60; x <= 60; x += 4) for (let z = -60; z <= 60; z += 4) {
      const d = meadow(x, z);
      const ok = want > 0 ? d > 0.85 : d < 0.05;
      if (ok && Math.hypot(x - px, z - pz) < bd) { bd = Math.hypot(x - px, z - pz); best = { x, z }; }
    }
    return best;
  };
  const g0 = findMeadow(-10, -20, 1), g1 = findMeadow(25, 20, 1), g2 = findMeadow(-35, 30, 1);
  const face = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z);
  const open0 = findMeadow(g0.x, g0.z - 15, 0);
  const views = [
    { name: '白砂と草地', x: open0.x, z: open0.z, yaw: face(open0, g0), pitch: -0.15, dy: 0.9 },
    { name: '草地の中', x: g1.x, z: g1.z - 3, yaw: 0.2, pitch: -0.2, dy: 0.7 },
    { name: '砂紋と小さな根', x: bodies[0].x - 5, z: bodies[0].z - 5, yaw: Math.atan2(5, 5), pitch: -0.22, dy: 1.2 },
    { name: '草地の縁', x: g2.x, z: g2.z - 5, yaw: 0, pitch: -0.25, dy: 1.1 },
  ].map((v) => ({ name: v.name, x: v.x, y: Math.min(-0.8, field.floor(v.x, v.z) + v.dy), z: v.z, yaw: v.yaw, pitch: v.pitch }));
  const ready = buildCoralStock({
    base: ctx.floraBase, mobile: ctx.mobile, kinds, rockSpots: spots, seed: 5,
    floor: (x, z) => field.floor(x, z), near: views, nearR: 10,
    groundPick: () => null,
  }).then((g) => { group.add(g); }).catch((e) => console.error('lagoon coral fail', e));
  void mergeGeoms;

  return {
    id: 'lagoon', name: '浅瀬ラグーン', sub: '砂地と海草', group, half: 75,
    floor: (x, z) => field.floor(x, z),
    rocks: bodies.map((b) => ({ x: b.x, z: b.z, r: b.r })),
    start: { x: views[0].x, z: views[0].z, yaw: views[0].yaw },
    views, grass, push,
    env: { sigma: [0.18, 0.04, 0.02], scatter: [0.04, 0.34, 0.45], turb: 0.01, sun: 1.05, hemi: 1.0, hemiColors: [0xc0ecff, 0xe0d6b0] },
    update: (t) => { flow.value = t; },
    ready,
  };
}
