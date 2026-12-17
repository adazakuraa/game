// 海底遺跡：与那国島の海底地形（石の階段状のテラス・直線の割れ目・丸みのある巨石）と、地中海・エジプトの水没した遺跡
// （柱・アーチ・石段・倒れた柱）、沈船の墓場（朽ちた木造船と錆びた鉄の船）。砂に埋もれ、藻・サンゴモ・フジツボに覆われる。
// 写真の観察：石は角が丸く暗い青緑で、藻の緑が点々と付く。割れ目の奥は丸い転石が詰まり、先は明るい水色の光が見える。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../area';
import { fbm, hash2, rng } from '../noise';
import { HeightGrid, columnDrum, heightMesh, mergeGeoms, roundedBox, stoneMaterial, place } from '../stone';
import { underwater } from '../../water/optics';

const SIZE = 160;

// ---- 地形：ゆるい砂地＋階段状のテラス（与那国のモニュメント）＋割れ目
const CX = 0, CZ = 8, ROT = 0.45;
function terraceRaise(x: number, z: number): number {
  const dx = x - CX, dz = z - CZ;
  const u = dx * Math.cos(ROT) + dz * Math.sin(ROT), v = -dx * Math.sin(ROT) + dz * Math.cos(ROT);
  // 北東側は高く、南西側は低い非対称な矩形（実物の段の幅は不ぞろい）
  const d = Math.max(Math.abs(u + 4) / 40, Math.abs(v) / 27) + fbm(x * 0.05, z * 0.05, 3, 21) * 0.07;
  const t = Math.max(0, 1 - d) * 5.2;
  const k = Math.floor(t), f = t - k;
  const lvl = k + THREE.MathUtils.smoothstep(f, 0.82, 1);
  return Math.min(lvl, 5) * 1.7;
}
function crevice(x: number, z: number): number {
  const dx = x - CX, dz = z - CZ;
  const u = dx * Math.cos(ROT) + dz * Math.sin(ROT), v = -dx * Math.sin(ROT) + dz * Math.cos(ROT);
  const a = 1 - THREE.MathUtils.smoothstep(Math.abs(v - 0.1 * u - 3), 0.9, 1.5);
  const lenA = THREE.MathUtils.smoothstep(u, -34, -24) * (1 - THREE.MathUtils.smoothstep(u, 22, 32));
  const b = 1 - THREE.MathUtils.smoothstep(Math.abs(u - 11 - 0.06 * v), 0.8, 1.4);
  const lenB = THREE.MathUtils.smoothstep(v, -26, -14) * (1 - THREE.MathUtils.smoothstep(v, 6, 14));
  return Math.max(a * lenA, b * lenB * 0.85);
}
function sandH(x: number, z: number): number {
  return -12 + fbm(x * 0.03, z * 0.03, 4, 5) * 1.6 + fbm(x * 0.12, z * 0.12, 3, 8) * 0.25 - Math.max(0, z - 40) * 0.05;
}
function ground(x: number, z: number): number {
  const tr = terraceRaise(x, z);
  const cr = crevice(x, z);
  const rough = fbm(x * 0.5, z * 0.5, 2, 3) * 0.12 * Math.min(1, tr);
  return sandH(x, z) + tr - cr * 3.2 * Math.min(1, 0.3 + tr) + rough;
}
function rockMask(x: number, z: number): number {
  return Math.max(THREE.MathUtils.smoothstep(terraceRaise(x, z), 0.2, 0.9), crevice(x, z));
}

// ---- 色つきの付着生物（サンゴ・藻）の小物。石材の上面にばらまく
type Piece = { g: THREE.BufferGeometry; c: THREE.Color };
function colored(g: THREE.BufferGeometry, m: THREE.Matrix4, c: THREE.Color, jitter: number, R: () => number): THREE.BufferGeometry {
  const o = g.clone();
  o.deleteAttribute('uv');
  const ng = o.index ? o.toNonIndexed() : o;
  ng.applyMatrix4(m);
  const n = ng.attributes.position.count;
  const col = new Float32Array(n * 3);
  const k = 1 - jitter + R() * jitter * 2;
  for (let i = 0; i < n; i++) { col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return ng;
}

export function buildRuinsArea(_ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(4242);
  const grid = new HeightGrid(SIZE, 0.5, ground);
  const rocks: { x: number; z: number; r: number }[] = [];
  const blocks: THREE.BufferGeometry[] = [];

  // ---- 地形メッシュ
  const terrainMat = stoneMaterial({ key: 'ruins-terrain', tint: [0.7, 0.68, 0.7], sandTint: [0.85, 0.9, 0.92], terrain: true, algae: 0.4, algaeColor: [0.45, 0.5, 0.2], coral: 0.9, barnacle: 0.5, dust: 0.1 });
  const tg = heightMesh(SIZE, 380, ground, rockMask);
  const tm = new THREE.Mesh(tg, terrainMat);
  tm.receiveShadow = true;
  group.add(tm);

  const stoneMat = stoneMaterial({ key: 'ruins-stone', tint: [0.7, 0.68, 0.68], algae: 0.45, algaeColor: [0.45, 0.5, 0.2], coral: 0.9, barnacle: 0.9, dust: 0.5, scale: 0.5 });

  // 石材を置く：中心の x,z、地面から埋める深さ embed、上面は格子に反映する
  const yOf = (x: number, z: number) => grid.get(x, z);
  function block(cx: number, cz: number, yaw: number, hx: number, hy: number, hz: number, baseY: number, seed: number, opt: { r?: number; roll?: number; pitch?: number; stamp?: boolean } = {}) {
    const g = roundedBox(hx, hy, hz, opt.r ?? Math.min(hx, hy, hz) * 0.28, 7, seed, 0.06);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(opt.pitch ?? 0, yaw, opt.roll ?? 0, 'YXZ'));
    blocks.push(place(g, new THREE.Vector3(cx, baseY + hy, cz), q));
    if (opt.stamp !== false && !opt.roll && !opt.pitch) grid.stampRect(cx, cz, hx, hz, yaw, baseY + hy * 2);
    return baseY + hy * 2;
  }
  function drum(x: number, z: number, y: number, r: number, h: number, seed: number, tiltX = 0, tiltZ = 0, yaw = 0) {
    const g = columnDrum(r, h, seed);
    blocks.push(place(g, new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ'))));
  }

  // ---- 柱の列（地中海の遺跡：立つ柱・折れた柱・倒れた柱）
  const colZ = -34;
  const heights = [4, 2, 5, 1, 3, 0, 4, 2];
  for (let i = 0; i < heights.length; i++) {
    const x = -34 + i * 7.2 + (R() - 0.5) * 0.6, z = colZ + (R() - 0.5) * 0.8;
    const base = yOf(x, z) - 0.35;
    const top = block(x, z, R() * 0.3, 1.45, 0.45, 1.45, base, 100 + i);
    rocks.push({ x, z, r: 2 });
    if (heights[i] === 0) {
      // 倒れた柱：胴が転がっている
      const ang = 0.9;
      for (let k = 0; k < 4; k++) {
        const px = x + 3 + Math.cos(ang) * k * 1.9 + (R() - 0.5) * 0.15, pz = z + 2 + Math.sin(ang) * k * 1.9;
        const py = yOf(px, pz) + 0.45;
        drum(px, pz, py, 0.9, 1.7, 200 + k, 0, Math.PI / 2, -ang);
        grid.stampDisc(px, pz, 1.2, py + 0.7);
      }
      continue;
    }
    let y = top;
    for (let k = 0; k < heights[i]; k++) {
      drum(x + (R() - 0.5) * 0.08, z + (R() - 0.5) * 0.08, y, 0.9 - k * 0.012, 1.65, 300 + i * 10 + k, (R() - 0.5) * 0.02, (R() - 0.5) * 0.02, R() * 6);
      y += 1.65;
    }
    grid.stampDisc(x, z, 1.0, y);
    if (heights[i] >= 4) { block(x, z, 0.2, 1.25, 0.35, 1.25, y, 400 + i, { stamp: false }); }
    // 足元に散らばる破片
    for (let k = 0; k < 3; k++) {
      const a = R() * 6.28, d = 2 + R() * 2;
      block(x + Math.cos(a) * d, z + Math.sin(a) * d, R() * 6, 0.4 + R() * 0.5, 0.25 + R() * 0.3, 0.4 + R() * 0.5, yOf(x + Math.cos(a) * d, z + Math.sin(a) * d) - 0.12, 500 + i * 3 + k);
    }
  }

  // ---- アーチ（石を組んだ門。片側の石は落ちている）
  {
    const ax = 26, az = 34, yaw = 0.35, span = 3.4;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const L = (lx: number, lz: number) => new THREE.Vector2(ax + lx * c + lz * s, az - lx * s + lz * c);
    for (const sd of [-1, 1]) {
      const p = L(sd * (span + 0.55), 0);
      let y = yOf(p.x, p.y) - 0.3;
      const nb = sd < 0 ? 4 : 3;
      for (let k = 0; k < nb; k++) y = block(p.x + (R() - 0.5) * 0.1, p.y, yaw + (R() - 0.5) * 0.06, 0.85, 0.7, 0.85, y, 600 + k + (sd > 0 ? 10 : 0), { r: 0.22 });
      if (sd < 0) {
        const top = y;
        // 楔石：半円に並べる（途中で欠ける）
        const n = 9;
        for (let k = 0; k < n; k++) {
          const a = Math.PI - (k + 0.5) * (Math.PI / n);
          if (k >= 6) continue; // 反対側は崩れている
          const lp = L(Math.cos(a) * (span + 0.15), 0);
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a - Math.PI / 2));
          const g = roundedBox(0.5, 0.45, 0.85, 0.15, 6, 700 + k, 0.05);
          blocks.push(place(g, new THREE.Vector3(lp.x, top + 0.3 + Math.sin(a) * (span + 0.15), lp.y), q));
        }
      }
      rocks.push({ x: p.x, z: p.y, r: 2.2 });
    }
    // 落ちた楔石
    for (let k = 0; k < 5; k++) {
      const p = L(span * 0.6 + k * 1.1, 2 + R() * 2);
      block(p.x, p.y, R() * 6, 0.5, 0.45, 0.85, yOf(p.x, p.y) - 0.15, 720 + k, { r: 0.18 });
    }
  }

  // ---- 石段（神殿の基壇）：段ごとに崩れ方がちがう
  {
    const bx = -30, bz = 26, yaw = -0.2;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < 5; i++) {
      for (let k = 0; k < 3; k++) {
        const lx = (k - 1) * 4.7, lz = i * 1.9;
        const x = bx + lx * c + lz * s, z = bz - lx * s + lz * c;
        if (i >= 3 && k === 2 && R() < 0.8) continue; // 崩れて欠ける
        const jitter = (R() - 0.5) * 0.18;
        block(x, z, yaw + (R() - 0.5) * 0.04, 2.3, 0.4, 0.95, yOf(x, z) - 0.2 + i * 0.55 + jitter - 0.4, 800 + i * 3 + k, { r: 0.2 });
      }
    }
    rocks.push({ x: bx, z: bz + 4, r: 6 });
  }

  // ---- 壁の残り
  for (const [wx, wz, wy] of [[34, -14, 0.5], [-8, 40, -0.3], [-48, -8, 1.2]] as const) {
    for (let course = 0; course < 2; course++) for (let k = 0; k < 6; k++) {
      if (course === 1 && R() < 0.45) continue;
      const lx = (k - 3) * 2.3 + course * 1.1;
      const x = wx + lx * Math.cos(wy) , z = wz - lx * Math.sin(wy);
      block(x, z, wy + (R() - 0.5) * 0.05, 1.1, 0.4, 0.55, yOf(x, z) - 0.1 + course * 0.75, 900 + k + course * 8, { r: 0.14 });
    }
    rocks.push({ x: wx, z: wz, r: 5 });
  }

  // ---- 二枚の巨石（与那国のツイン・メガリス）
  block(-6, -12, 0.45, 0.9, 3.4, 2.8, yOf(-6, -12) - 0.8, 1000, { r: 0.35 });
  block(-3.4, -9.6, 0.45, 0.8, 2.4, 2.4, yOf(-3.4, -9.6) - 0.6, 1001, { r: 0.32 });
  rocks.push({ x: -5, z: -11, r: 4 });

  // ---- 瓦礫・転石（割れ目の底に丸い石が詰まる）
  for (let i = 0; i < 160; i++) {
    const x = (R() - 0.5) * 100, z = (R() - 0.5) * 100;
    const cr = crevice(x, z);
    const near = cr > 0.3 || terraceRaise(x, z) > 0.5 || (Math.abs(x) < 45 && Math.abs(z + 20) < 25);
    if (!near && R() < 0.8) continue;
    const s = cr > 0.3 ? 0.35 + R() * 0.55 : 0.3 + R() * 0.8;
    block(x, z, R() * 6, s, s * (0.6 + R() * 0.4), s * (0.8 + R() * 0.4), yOf(x, z) - s * 0.35, 1100 + i, { r: s * 0.6, roll: (R() - 0.5) * 0.4, pitch: (R() - 0.5) * 0.4 });
    if (cr <= 0.3 && s > 0.7) rocks.push({ x, z, r: s * 1.6 });
  }

  // ---- 沈船の墓場
  const wreckGroup = new THREE.Group();
  group.add(wreckGroup);
  function wreck(kind: 'wood' | 'iron', x: number, z: number, yaw: number, roll: number, L: number, B: number, D: number, seed: number) {
    const gy = grid.get(x, z);
    const w = buildWreck(kind, L, B, D, seed);
    w.position.set(x, gy + D * 0.55 * 0 - D * 0.45, z);
    w.rotation.set(0, yaw, 0);
    const inner = new THREE.Group();
    inner.rotation.set(roll, 0, 0);
    inner.add(w);
    inner.position.set(x, gy - D * 0.35, z);
    w.position.set(0, 0, 0);
    inner.rotation.order = 'YXZ';
    inner.rotation.y = yaw;
    wreckGroup.add(inner);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // 魚の住みかと、船底を床にする（甲板の高さの 6 割まで）
    grid.stampRect(x, z, L * 0.48, B * 0.42, -yaw, gy - D * 0.35 + D * 0.5);
    for (let k = -2; k <= 2; k++) rocks.push({ x: x + c * k * L * 0.18, z: z - s * k * L * 0.18, r: B * 0.7 });
  }
  wreck('wood', 40, -40, 0.9, 0.28, 30, 8, 3.6, 11);
  wreck('iron', -44, -46, -0.5, -0.2, 40, 9, 4.8, 22);
  wreck('wood', 52, 30, 2.2, -0.16, 24, 6.4, 3, 33);

  // ---- 付着生物：石材と船の上面に、サンゴ・ウミウチワ・藻をまばらに
  const merged = mergeGeoms(blocks);
  const stoneMesh = new THREE.Mesh(merged, stoneMat);
  stoneMesh.castShadow = stoneMesh.receiveShadow = true;
  group.add(stoneMesh);

  const growth = buildGrowth(merged, R);
  group.add(growth);
  // 地形の上（テラスの縁・割れ目）にも
  const terraceGrowth = buildGrowthOnTerrain(R, ground, rockMask);
  group.add(terraceGrowth);

  // ---- 見どころ
  const views = [
    { name: '階段状のテラス', x: -31, y: -8.2, z: -17, yaw: 0.95, pitch: -0.1 },
    { name: '割れ目と転石', x: -14, y: -6.8, z: -12, yaw: 0.6, pitch: -0.25 },
    { name: '柱の列', x: -30, y: -9, z: -50, yaw: 0.2, pitch: -0.08 },
    { name: 'アーチと石段', x: 14, y: -8, z: 22, yaw: 0.75, pitch: -0.1 },
    { name: '沈船の墓場', x: 24, y: -7.5, z: -52, yaw: 0.9, pitch: -0.15 },
  ];
  const area: Area = {
    id: 'ruins', name: '海底遺跡', sub: '石の階段と沈船の墓場', group, half: 75,
    floor: (x, z) => grid.get(x, z),
    rocks,
    start: { x: -48, z: -30, yaw: 0.8 },
    views,
    env: { sigma: [0.28, 0.05, 0.02], scatter: [0.008, 0.11, 0.34], turb: 0.013, sun: 1.1, hemi: 1.5 },
  };
  return area;
}

// ============ 付着生物 ============
const CORALS = [0xe0b060, 0xc8c070, 0x9aa850, 0xe8d8a8, 0xd9a05a, 0xcfc4a0, 0xb8b090, 0xe08a50];
function addCluster(out: THREE.BufferGeometry[], p: THREE.Vector3, n: THREE.Vector3, R: () => number, big: number) {
  const up = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  const kind = R();
  const col = new THREE.Color(CORALS[Math.floor(R() * CORALS.length)]);
  const s = (0.4 + 0.8 * R()) * big;
  if (kind < 0.35) {
    // 脳サンゴ・塊状：つぶした球
    const g = new THREE.IcosahedronGeometry(1, 1);
    const m = new THREE.Matrix4().compose(p.clone().addScaledVector(n, 0.05 * s), up, new THREE.Vector3(0.3 * s, 0.16 * s, 0.3 * s));
    out.push(colored(g, m, col, 0.15, R));
  } else if (kind < 0.62) {
    // 枝サンゴ：細い円錐の束
    const k = 5 + Math.floor(R() * 5);
    for (let i = 0; i < k; i++) {
      const a = R() * 6.28, t = R() * 0.7;
      const q = up.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(a) * t, 0, Math.sin(a) * t)));
      const h = (0.25 + R() * 0.4) * s;
      const g = new THREE.CylinderGeometry(0.012 * s, 0.035 * s, h, 5, 1);
      g.translate(0, h / 2, 0);
      out.push(colored(g, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)), col, 0.12, R));
    }
  } else if (kind < 0.8) {
    // テーブル・板状
    const g = new THREE.CylinderGeometry(1, 0.9, 0.05, 10, 1);
    g.translate(0, 0.22, 0);
    const st = new THREE.CylinderGeometry(0.04, 0.06, 0.22, 5, 1);
    st.translate(0, 0.11, 0);
    const m = new THREE.Matrix4().compose(p, up, new THREE.Vector3(0.3 * s, 0.9 * s, 0.3 * s));
    out.push(colored(g, m, col, 0.1, R), colored(st, m, new THREE.Color(0x6a5a45), 0.1, R));
  } else {
    // 海藻（褐藻・緑藻）：細い葉の束
    const k = 5 + Math.floor(R() * 6);
    const green = R() < 0.5;
    const c2 = new THREE.Color(green ? 0x5d7a35 : 0x7a5a2a);
    for (let i = 0; i < k; i++) {
      const a = R() * 6.28, t = 0.1 + R() * 0.5;
      const q = up.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(a) * t, R() * 6, Math.sin(a) * t)));
      const h = (0.3 + R() * 0.55) * s;
      const g = new THREE.PlaneGeometry(0.07 * s, h, 1, 2);
      g.translate(0, h / 2, 0);
      out.push(colored(g, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)), c2, 0.2, R));
    }
  }
}
function growthMesh(parts: THREE.BufferGeometry[]) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  underwater(mat, {}, 'ruins-growth');
  const m = new THREE.Mesh(mergeGeoms(parts.map((g) => { if (!g.index) { g.setIndex([...Array(g.attributes.position.count).keys()]); } return g; })), mat);
  m.receiveShadow = true;
  return m;
}
function buildGrowth(src: THREE.BufferGeometry, R: () => number) {
  const pos = src.attributes.position as THREE.BufferAttribute, nor = src.attributes.normal as THREE.BufferAttribute;
  const out: THREE.BufferGeometry[] = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const step = Math.max(1, Math.floor(pos.count / 2600));
  for (let i = 0; i < pos.count; i += step) {
    n.fromBufferAttribute(nor, i);
    if (n.y < 0.35 || R() < 0.35) continue;
    p.fromBufferAttribute(pos, i);
    // 面の向きを少しばらす
    n.x += (R() - 0.5) * 0.3; n.z += (R() - 0.5) * 0.3; n.normalize();
    addCluster(out, p, n, R, 0.6);
  }
  return growthMesh(out);
}
function buildGrowthOnTerrain(R: () => number, h: (x: number, z: number) => number, rock: (x: number, z: number) => number) {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 1400; i++) {
    const x = (R() - 0.5) * 100, z = (R() - 0.5) * 100;
    if (rock(x, z) < 0.5) continue;
    const e = 0.4;
    const n = new THREE.Vector3(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize();
    if (n.y < 0.85) continue;
    addCluster(out, new THREE.Vector3(x, h(x, z) - 0.04, z), n, R, 0.7);
  }
  // 平らな砂地にもぽつぽつ
  for (let i = 0; i < 160; i++) {
    const x = (R() - 0.5) * 140, z = (R() - 0.5) * 140;
    if (rock(x, z) > 0.2 || hash2(Math.floor(x / 6), Math.floor(z / 6), 4) < 0.6) continue;
    addCluster(out, new THREE.Vector3(x, h(x, z), z), new THREE.Vector3(0, 1, 0), R, 0.9);
  }
  return growthMesh(out);
}

// ============ 沈船 ============
function hullMaterial(kind: 'wood' | 'iron') {
  const mat = stoneMaterial(kind === 'wood'
    ? { key: 'hull-wood', tint: [0.55, 0.42, 0.32], algae: 0.4, algaeColor: [0.3, 0.38, 0.18], coral: 0.35, barnacle: 0.9, dust: 0.6, scale: 0.8, roughness: 0.95 }
    : { key: 'hull-iron', tint: [0.75, 0.42, 0.26], algae: 0.6, algaeColor: [0.3, 0.36, 0.18], coral: 0.7, barnacle: 1.0, dust: 0.4, scale: 0.7, roughness: 0.85 });
  const iron = kind === 'iron' ? 1 : 0;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aHull; varying vec3 vHull;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHull = aHull;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHull;')
      .replace('void main() {', `void main() {
        float groove = 1.0;
        if (vHull.z > 0.5) {
          // vHull＝(船首方向の割合, 断面の角度（-1..1）, 船の長さ[m])
          float along = vHull.x * vHull.z, ang = vHull.y;
          float pl = ${iron ? '2.4' : '0.55'};
          vec2 cell = vec2(floor(along / (pl * ${iron ? '4.0' : '5.0'})), floor((ang + 1.0) * ${iron ? '5.0' : '13.0'}));
          float hh = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          float hh2 = fract(sin(dot(cell + 7.0, vec2(39.3, 11.1))) * 24634.6345);
          float hi = smoothstep(0.25, 1.0, abs(ang));
          float lost = smoothstep(0.1, 0.0, vHull.x - 0.0) + smoothstep(0.78, 1.0, vHull.x) * 0.3;
          float keep = ${iron ? '0.92' : '0.985'} - hi * ${iron ? '0.45' : '0.3'} - lost * 0.6 + (hh2 - 0.5) * 0.2;
          if (hh > keep) discard;
          float gv = fract((ang + 1.0) * ${iron ? '5.0' : '13.0'}), gu = fract(along / (pl * ${iron ? '4.0' : '5.0'}));
          groove = 0.55 + 0.45 * smoothstep(0.0, 0.1, min(gv, 1.0 - gv)) * ${iron ? 'smoothstep(0.0, 0.05, min(gu, 1.0 - gu))' : '1.0'};
        }`)
      .replace('diffuseColor.rgb *= col * 1.3;', 'diffuseColor.rgb *= col * 1.3 * groove;');
  };
  mat.side = THREE.DoubleSide;
  return mat;
}

function buildWreck(kind: 'wood' | 'iron', L: number, B: number, D: number, seed: number): THREE.Group {
  const R = rng(seed);
  const g = new THREE.Group();
  const S = 64, P = 26;
  const pos: number[] = [], hull: number[] = [], idx: number[] = [];
  const widthAt = (s: number) => (B / 2) * Math.min(1, Math.pow(Math.max(0, 1 - s), 0.45) * 1.2) * (0.8 + 0.2 * THREE.MathUtils.smoothstep(s, 0, 0.18));
  const depthAt = (s: number) => D * (0.85 + 0.3 * s) + 2.2 * Math.pow(s, 4);
  const keelAt = (s: number) => 0.7 * Math.pow(s, 7) + 0.4 * Math.pow(1 - s, 3);
  const surface = (s: number, a: number) => {
    const w = widthAt(s), d = depthAt(s), f = (s - 0.5) * L;
    return new THREE.Vector3(f, keelAt(s) + d * (1 - Math.cos(a)), w * Math.sin(a));
  };
  for (let i = 0; i <= S; i++) for (let j = 0; j <= P; j++) {
    const s = i / S, a = -Math.PI / 2 + (Math.PI * j) / P;
    const v = surface(s, a);
    pos.push(v.x, v.y, v.z);
    hull.push(s, a / (Math.PI / 2), L);
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < P; j++) {
    const a = i * (P + 1) + j, b = a + P + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hg.setAttribute('aHull', new THREE.Float32BufferAttribute(hull, 3));
  hg.setIndex(idx);
  hg.computeVertexNormals();
  const mat = hullMaterial(kind);
  const hm = new THREE.Mesh(hg, mat);
  hm.castShadow = hm.receiveShadow = true;
  g.add(hm);

  // 肋材・竜骨・梁（別メッシュ。hull と同じ材質だが aHull は z=0 で溝・穴なし）
  const parts: THREE.BufferGeometry[] = [];
  const addTube = (pts: THREE.Vector3[], r: number) => {
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 3, r, 5, false);
    tg.deleteAttribute('uv');
    const ng = tg.toNonIndexed();
    ng.setAttribute('aHull', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 3), 3));
    parts.push(ng);
  };
  const nb = Math.floor(L / (kind === 'wood' ? 1.1 : 2.0));
  for (let k = 1; k < nb; k++) {
    const s = k / nb;
    for (const side of [-1, 1]) {
      const lim = Math.PI / 2 * (0.35 + R() * 0.65) * (s < 0.2 || s > 0.85 ? 0.6 : 1);
      const pts: THREE.Vector3[] = [];
      for (let m = 0; m <= 7; m++) {
        const v = surface(s, side * lim * (m / 7));
        v.z *= 0.985; v.y += 0.03;
        pts.push(v);
      }
      if (lim > 1.3) { const t = pts[pts.length - 1].clone(); t.y += 0.5 + R() * 0.5; pts.push(t); }
      addTube(pts, kind === 'wood' ? 0.16 : 0.09);
    }
  }
  const keel: THREE.Vector3[] = [];
  for (let m = 0; m <= 14; m++) { const v = surface(m / 14, 0); v.y -= 0.05; keel.push(v); }
  addTube(keel, kind === 'wood' ? 0.2 : 0.14);
  // 船首・船尾の柱
  const bow = [surface(1, 0), surface(1, 0).add(new THREE.Vector3(0.3, 2.2, 0))];
  addTube(bow, 0.16);
  // 甲板の梁（途中で折れている）
  for (let k = 3; k < nb - 2; k += kind === 'wood' ? 3 : 4) {
    if (R() < 0.4) continue;
    const s = k / nb, w = widthAt(s), d = depthAt(s) + keelAt(s);
    const reach = w * (0.3 + R() * 0.7);
    addTube([new THREE.Vector3((s - 0.5) * L, d * 0.95, -reach), new THREE.Vector3((s - 0.5) * L, d, 0), new THREE.Vector3((s - 0.5) * L, d * 0.95, reach)], 0.09);
  }
  if (kind === 'iron') {
    // ボイラー・煙突・マストの付け根
    const boiler = new THREE.CylinderGeometry(1.7, 1.7, 5, 18, 3);
    boiler.rotateZ(Math.PI / 2);
    boiler.translate(L * 0.02, D * 0.9 + 0.5, 0);
    const bn = boiler.index ? boiler.toNonIndexed() : boiler;
    bn.deleteAttribute('uv');
    bn.setAttribute('aHull', new THREE.Float32BufferAttribute(new Float32Array(bn.attributes.position.count * 3), 3));
    parts.push(bn);
    const fun = new THREE.CylinderGeometry(0.9, 1.1, 5, 14, 2, true);
    fun.rotateZ(0.5);
    fun.translate(L * 0.1, D * 1.4 + 2, 0.5);
    const fn = fun.toNonIndexed(); fn.deleteAttribute('uv');
    fn.setAttribute('aHull', new THREE.Float32BufferAttribute(new Float32Array(fn.attributes.position.count * 3), 3));
    parts.push(fn);
    const mast = new THREE.CylinderGeometry(0.22, 0.3, 7, 8, 1);
    mast.rotateZ(1.2); mast.translate(-L * 0.28, D * 0.9 + 1, 0.4);
    const mn = mast.toNonIndexed(); mn.deleteAttribute('uv');
    mn.setAttribute('aHull', new THREE.Float32BufferAttribute(new Float32Array(mn.attributes.position.count * 3), 3));
    parts.push(mn);
  }
  for (const p of parts) { p.setIndex([...Array(p.attributes.position.count).keys()]); }
  const ribs = new THREE.Mesh(mergeGeoms(parts), mat);
  ribs.castShadow = ribs.receiveShadow = true;
  g.add(ribs);
  return g;
}
