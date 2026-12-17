// 海藻の森（カリフォルニアのジャイアントケルプ Macrocystis の森）。
// 写真の観察：海底の岩から太い茎の束が何十本も水面まで伸びる。茎には 30 cm おきに葉と浮き袋が付き、
// 水面に出ると金褐色の葉が広がって天蓋になる。天蓋の隙間から光の柱が降り、岩の海底にまだら模様の影を落とす。
// 水は緑がかって澄み（視界 10〜15 m）、海底は灰褐色の岩にサンゴモのピンクと紫のウニ。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../area';
import { underwater } from '../../water/optics';
import { fbm, rng } from '../noise';
import { Seabed } from './seabed-kit';
import type { Boulder } from './seabed-kit';
import { buildKelp } from './kelp-kit';
import type { KelpPlant } from './kelp-kit';

/** ウニ 1 個分の形：丸い殻にとげを放射状に */
function urchinGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.IcosahedronGeometry(1, 1).deleteAttribute('uv');
  parts.push(body);
  const N = 34;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 1.7; // 下側は少なめ
    const rad = Math.sqrt(1 - y * y), th = i * 2.399963;
    const d = new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
    const c = new THREE.ConeGeometry(0.07, 0.75, 4, 1).deleteAttribute('uv');
    c.translate(0, 0.375 + 0.8, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
    parts.push(c);
  }
  // index 付きにそろえて結合
  let nv = 0, ni = 0;
  const gs = parts.map((g) => g.index ? g : (() => { const idx = []; for (let i = 0; i < g.attributes.position.count; i++) idx.push(i); g.setIndex(idx); return g; })());
  for (const g of gs) { nv += g.attributes.position.count; ni += g.index!.count; }
  const P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), I = new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of gs) {
    g.computeVertexNormals();
    P.set(g.attributes.position.array as Float32Array, vo * 3); Nn.set(g.attributes.normal.array as Float32Array, vo * 3);
    const ix = g.index!.array; for (let i = 0; i < ix.length; i++) I[io++] = ix[i] + vo;
    vo += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(P, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  m.setIndex(new THREE.BufferAttribute(I, 1));
  return m;
}

export function buildKelpArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(2024);

  // ---- 海底：水深 10〜18 m の岩礁。砂の水路と岩の高まりが交互に
  const reefBand = (x: number, z: number) => fbm(x * 0.022 + 3, z * 0.022 - 1, 3, 12); // 高い＝岩礁
  const baseH = (x: number, z: number) => -13.5 - (z + 75) * 0.03 + reefBand(x, z) * 5.5 + fbm(x * 0.1, z * 0.1, 3, 5) * 0.5;
  const boulders: Boulder[] = [];
  for (let i = 0; i < 900 && boulders.length < 230; i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    const rb = reefBand(x, z);
    if (rb < -0.12 && R() < 0.9) continue; // 砂地には少なく
    const r = 0.5 + Math.pow(R(), 2.4) * 3.0;
    if (boulders.some((b) => Math.hypot(b.x - x, b.z - z) < (b.r + r) * 0.65)) continue;
    boulders.push({ x, z, r, h: r * (0.55 + R() * 0.5), seed: Math.floor(R() * 1e6), y: baseH(x, z) });
  }
  const bed = new Seabed({
    height: baseH, boulders,
    sandTint: [0.95, 0.88, 0.7], rockTint: [0.85, 0.72, 0.6],
    algaeUp: [0.5, 0.3, 0.14], algaeSide: [0.7, 0.34, 0.46],
    algaeAmount: 0.8, cobble: 0.2, ripple: 0.7, knobScale: 1.2,
  });
  group.add(bed.group);

  const push: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));

  // ---- ジャイアントケルプ：根（固着器）ごとに茎の束。岩の上と、岩礁の部分に生える
  const plants: KelpPlant[] = [];
  const nClump = ctx.mobile ? 70 : 130;
  for (let i = 0, g = 0; i < nClump && g++ < 4000;) {
    const x = (R() - 0.5) * 146, z = (R() - 0.5) * 146;
    if (fbm(x * 0.045 + 9, z * 0.045 + 2, 3, 21) < -0.18) continue; // 林の切れ間
    if (reefBand(x, z) < -0.3) continue; // 砂地には生えない
    const y = bed.floor(x, z);
    const dep = -y;
    if (dep < 6) continue;
    plants.push({ x, y: y - 0.05, z, H: dep * 1.1 + 1.2, stipes: ctx.mobile ? 7 : 11, spread: 0.8 });
    i++;
  }
  const giant = buildKelp(plants, {
    stipeW: 0.02, leafGap: 0.55, leafLen: [0.45, 0.85], leafW: [0.08, 0.15], leafFrom: 1.2, leafUp: [0.15, 0.55],
    canopy: 2.0, canopyGap: 0.1,
    leafLo: [0.6, 0.38, 0.07], leafHi: [1.0, 0.72, 0.18], stipeCol: [0.5, 0.34, 0.1],
    glow: 1.0, sway: 0.1, lean: 0.07, clampSurface: true, seg: 4,
  }, 5, push);

  // ---- 下草：短い褐藻（カジメ・アラメの仲間）と紅藻
  const under: KelpPlant[] = [], red: KelpPlant[] = [];
  for (const b of boulders) {
    const n = Math.floor(b.r * 1.6 * (0.4 + R()));
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28, d = b.r * (0.1 + R() * 1.0);
      const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
      under.push({ x, y: bed.floor(x, z) - 0.04, z, H: 0.5 + R() * 0.6, stipes: 2 + Math.floor(R() * 3), spread: 0.12 });
    }
    for (let k = 0; k < 1 + Math.floor(b.r * 1.5); k++) {
      const a = R() * 6.28, d = b.r * (0.2 + R() * 1.1);
      const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
      red.push({ x, y: bed.floor(x, z) - 0.03, z, H: 0.2, stipes: 3, spread: 0.1 });
    }
  }
  const underK = buildKelp(under, {
    stipeW: 0.012, leafGap: 0.15, leafLen: [0.3, 0.65], leafW: [0.035, 0.08], leafFrom: 0.1, leafUp: [0.35, 0.8],
    canopy: 0, canopyGap: 0, leafLo: [0.26, 0.17, 0.05], leafHi: [0.6, 0.42, 0.1], stipeCol: [0.5, 0.34, 0.1],
    glow: 0.3, sway: 0.1, lean: 0.06, clampSurface: false, seg: 4,
  }, 9, push);
  const redK = buildKelp(red, {
    stipeW: 0.006, leafGap: 0.06, leafLen: [0.15, 0.4], leafW: [0.012, 0.035], leafFrom: 0.02, leafUp: [0.3, 0.85],
    canopy: 0, canopyGap: 0, leafLo: [0.4, 0.06, 0.1], leafHi: [0.78, 0.18, 0.24], stipeCol: [0.4, 0.08, 0.1],
    glow: 0.25, sway: 0.06, lean: 0.04, clampSurface: false, seg: 3,
  }, 13, push);
  const grass = new THREE.Group();
  grass.add(giant.mesh, underK.mesh, redK.mesh);
  group.add(grass);

  // ---- ウニ：紫のウニ（ムラサキウニ）が岩の隙間と砂の縁に群れ、赤いウニが少し
  const uMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
  underwater(uMat, {}, 'urchin');
  const uGeo = urchinGeometry();
  const nU = ctx.mobile ? 260 : 600;
  const urchins = new THREE.InstancedMesh(uGeo, uMat, nU);
  {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    let n = 0, g = 0;
    const big = boulders.filter((b) => b.r > 1);
    while (n < nU && g++ < nU * 20) {
      const b = big[Math.floor(R() * big.length)];
      // 群れる：岩 1 つの周りに固まる
      const a = R() * 6.28, d = b.r * (0.7 + R() * 0.9);
      const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
      const red = R() < 0.1;
      const r = red ? 0.07 + R() * 0.04 : 0.035 + R() * 0.03;
      P.set(x, bed.floor(x, z) + r * 0.5, z);
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
      S.setScalar(r);
      M.compose(P, Q, S);
      urchins.setMatrixAt(n, M);
      if (red) C.setRGB(0.55, 0.1, 0.08); else C.setHSL(0.82 + R() * 0.05, 0.6, 0.3 + R() * 0.1);
      urchins.setColorAt(n, C);
      n++;
    }
    urchins.count = n;
  }
  urchins.receiveShadow = true;
  group.add(urchins);

  const rocks = boulders.filter((b) => b.r > 0.9).map((b) => ({ x: b.x, z: b.z, r: b.r }));
  // 見どころの位置：茎の束の近く・岩の近く
  const nearPlant = plants.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? { x: 0, z: 0, y: -13 };
  const rockV = boulders.filter((b) => b.r > 1.8).sort((a, b) => Math.hypot(a.x + 10, a.z + 14) - Math.hypot(b.x + 10, b.z + 14))[0] ?? { x: -10, z: -14, r: 2, y: -13, h: 1, seed: 0 };
  const cy = (x: number, z: number, up: number) => bed.floor(x, z) + up;
  return {
    id: 'kelp', name: '海藻の森', sub: '水面まで伸びるジャイアントケルプの森', group, half: 72,
    floor: (x, z) => bed.floor(x, z),
    rocks,
    start: { x: nearPlant.x + 4, z: nearPlant.z - 4, yaw: -0.7 },
    views: [
      { name: '茎の間を泳ぐ', x: nearPlant.x + 3, y: cy(nearPlant.x + 3, nearPlant.z - 4, 3.5), z: nearPlant.z - 4, yaw: -0.5, pitch: 0.05 },
      { name: '水面の天蓋を見上げる', x: nearPlant.x - 2, y: -7, z: nearPlant.z - 2, yaw: 0.3, pitch: 1.0 },
      { name: '岩とウニ', x: rockV.x - 3, y: cy(rockV.x - 3, rockV.z - 4, 1.0), z: rockV.z - 4, yaw: Math.atan2(3, 4), pitch: -0.15 },
      { name: '林を外から見る', x: nearPlant.x + 10, y: -5, z: nearPlant.z - 10, yaw: -0.8, pitch: 0.15 },
    ],
    env: {
      sigma: [0.32, 0.075, 0.07], scatter: [0.03, 0.15, 0.15], turb: 0.018,
      sun: 1.2, hemi: 1.3, hemiColors: [0xe6e8cc, 0x5a5238], particles: 1.2,
    },
    grass,
    push,
    update: (t) => { giant.flow.value = t; underK.flow.value = t; redK.flow.value = t; },
  };
}
