// 河口：マングローブ（ヒルギ）の干潟。西表島・沖縄の汽水域を手本にした。
// 実物の特徴（写真から読み取った見どころ）：
// ・水は茶緑に濁り、見通しは数 m。光は黄緑〜茶に染まり、青はほとんど届かない。水面直下は明るく、下へ行くほど暗い緑褐色。
// ・底は黒褐色の細かい泥。水路（クリーク）の底と沖の干潟は砂まじりで明るい。泥には巣穴（カニ・トビハゼ）、落ち葉、珪藻の膜。
// ・ヤエヤマヒルギ：幹の下部から弓なりの支柱根が何本も出て泥に刺さる。赤茶色で、根元ほど泥と藻で灰色。水面から垂れる細い気根。
// ・オヒルギ：泥から曲がって突き出す膝根。ヒルギダマシ・マヤプシキ：鉛筆のような細い呼吸根が泥から密に生える。
// ・根の隙間は暗く、幹が水面を貫いて上へ立つ。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { fbm, rng } from '../noise';
import { HGrid, GLSL_NOISE, groundMesh, stoneField, type Stone } from '../shallow';
import { mergeGeoms, tex } from '../reef';
import type { Area, AreaCtx } from '../area';

const SIZE = 160;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** 水路（クリーク）の中心線 x(z)。2 本：本流と、林の中へ入る支流 */
const creekX = (z: number) => 6 + 16 * Math.sin(z * 0.045 + 0.6) + 6 * Math.sin(z * 0.13);
const side = (z: number) => -34 + 12 * Math.sin(z * 0.07 + 2.0);
/** 水路からの重み（1＝中心、0＝外） */
function creekW(x: number, z: number): number {
  const d1 = Math.abs(x - creekX(z)) / (5.5 + 2.5 * sm(0, 70, z));
  const d2 = z < 10 && z > -75 ? Math.abs(x - side(z)) / 3.2 * (1 + sm(-70, -50, z) * 0.0) : 9;
  const w2 = z < 8 ? 1 - sm(0, 1, d2) : 0;
  return Math.max(1 - sm(0, 1, d1), w2 * sm(-75, -60, z) * 0 + w2 * 0.85);
}
/** 林の濃さ（0..1）。陸側（-z）に広がり、水路の岸にも島のように残る */
function forest(x: number, z: number): number {
  const n = fbm(x * 0.035 + 3, z * 0.035 - 5, 3, 5) + 0.35;
  return sm(0.05, 0.45, n - sm(5, 48, z) * 1.1) * (1 - sm(0.2, 0.7, creekW(x, z)));
}

function ground(x: number, z: number): number {
  const base = -1.7 - sm(-5, 70, z) * 2.2; // 林の泥は水面下 1.7 m。沖の干潟へ下る
  const cw = creekW(x, z);
  let h = base - cw * (1.8 - sm(10, 60, z) * 0.0);
  const f = forest(x, z);
  h += f * (fbm(x * 0.3, z * 0.3, 3, 9) * 0.32 + 0.05); // 林の中は根と泥の起伏
  h += fbm(x * 0.07, z * 0.07, 3, 2) * 0.35 * (1 - cw * 0.6);
  h += fbm(x * 0.9, z * 0.9, 2, 4) * 0.035;
  // 沖の干潟の砂紋（弱い）
  h += Math.sin(z * 2.2 + fbm(x * 0.05, z * 0.05, 2, 1) * 8) * 0.012 * sm(30, 60, z);
  return h;
}

// ---- 管（根・幹）の組み立て
type Tubes = { pos: number[]; nor: number[]; aH: number[]; aK: number[]; idx: number[] };
const newTubes = (): Tubes => ({ pos: [], nor: [], aH: [], aK: [], idx: [] });
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function addTube(T: Tubes, pts: THREE.Vector3[], radii: number[], mudY: number, kind: number, radial = 5) {
  const base = T.pos.length / 3;
  const t = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    t.subVectors(b, a).normalize();
    const ref = Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    n1.crossVectors(t, ref).normalize();
    n2.crossVectors(t, n1).normalize();
    for (let k = 0; k < radial; k++) {
      const th = (k / radial) * Math.PI * 2;
      d.copy(n1).multiplyScalar(Math.cos(th)).addScaledVector(n2, Math.sin(th));
      const p = pts[i];
      T.pos.push(p.x + d.x * radii[i], p.y + d.y * radii[i], p.z + d.z * radii[i]);
      T.nor.push(d.x, d.y, d.z);
      T.aH.push(p.y + d.y * radii[i] - mudY);
      T.aK.push(kind);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < radial; k++) {
    const a = base + i * radial + k, b = base + i * radial + (k + 1) % radial, c = a + radial, e = b + radial;
    T.idx.push(a, c, b, b, c, e);
  }
}
const bez = (p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return p0.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(p1, 2 * (1 - t) * t).addScaledVector(p2, t * t); });

export function buildEstuaryArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(5327);
  const grid = new HGrid(SIZE, 401, ground);

  // ---- 泥の地形
  const mud = groundMesh({
    size: SIZE, seg: 400,
    height: ground,
    attr: (x, z) => [forest(x, z), creekW(x, z), sm(10, 55, z), fbm(x * 0.5, z * 0.5, 2, 7) * 0.5 + 0.5],
    key: 'estuary-ground',
    head: /* glsl */ `
      // 巣穴・落ち葉のセル
    `,
    color: /* glsl */ `
      vec2 wp = vWPos.xz;
      float fo = vW.x, cr = vW.y, sea = vW.z;
      vec2 bump = vec2(0.0);
      float pix = length(fwidth(wp));
      float m1 = fb(wp * 0.8), m2 = fb(wp * 3.0 + 4.0);
      // 泥（黒褐色）→ 砂まじり（水路・沖）
      vec3 mudC = vec3(0.22, 0.19, 0.15) * (0.65 + 0.7 * m1);
      vec3 sandC = vec3(0.46, 0.40, 0.30) * (0.75 + 0.5 * m2);
      float sandW = clamp(cr * 0.9 + sea * 0.85, 0.0, 1.0) * (0.55 + 0.6 * smoothstep(0.35, 0.7, fb(wp * 0.12 + 9.0)));
      vec3 base = mix(mudC, sandC, clamp(sandW, 0.0, 1.0));
      // 珪藻の膜（緑褐色のむら）
      float film = smoothstep(0.55, 0.8, fb(wp * 0.25 + 17.0));
      base = mix(base, vec3(0.20, 0.21, 0.09) * (0.8 + 0.5 * m2), film * 0.55);
      // 落ち葉：林の中に敷く。向きのそろわない細長い小片
      vec2 q = wp / 0.16; vec2 qi = floor(q); vec2 qf = fract(q) - 0.5;
      float ang = h21(qi) * 6.283; vec2 ra = vec2(cos(ang), sin(ang));
      float lx = dot(qf, ra), ly = dot(qf, vec2(-ra.y, ra.x));
      float leaf = step(lx * lx / 0.144 + ly * ly / 0.02, 1.0) * step(h21(qi + 4.0), fo * 0.75 + 0.03);
      float lodL = 1.0 - smoothstep(0.03, 0.09, pix);
      vec3 leafC = mix(vec3(0.22, 0.14, 0.07), vec3(0.1, 0.07, 0.04), h21(qi + 8.0)) * (0.8 + 0.4 * h21(qi + 2.0));
      base = mix(base, leafC, leaf * lodL * 0.9);
      // 巣穴（カニ・トビハゼ）：暗い穴と縁の盛り上がり
      vec2 hq = wp / 0.6; vec2 hi = floor(hq); vec2 hf = fract(hq) - 0.5 - (h22(hi + 1.0) - 0.5) * 0.5;
      float hole = step(0.62, h21(hi + 11.0)) * (1.0 - smoothstep(0.035, 0.06, length(hf)));
      float rim = step(0.62, h21(hi + 11.0)) * smoothstep(0.1, 0.05, abs(length(hf) - 0.075));
      base *= 1.0 - hole * 0.85;
      base += rim * 0.012;
      diffuseColor.rgb *= base * 2.3;
      // 細かい起伏（泥の凹凸）と巣穴の縁
      float e = 0.03;
      float f0 = fb(wp * 6.0);
      bump = vec2(fb(wp * 6.0 + vec2(e, 0.0)) - f0, fb(wp * 6.0 + vec2(0.0, e)) - f0) / e * 0.2 * (1.0 - 0.7 * smoothstep(0.02, 0.08, pix));
      bump += vec2(fb(wp * 1.2 + vec2(0.05, 0.0)) - fb(wp * 1.2), fb(wp * 1.2 + vec2(0.0, 0.05)) - fb(wp * 1.2)) / 0.05 * 0.09;
    `,
  });
  group.add(mud);

  // ---- 木を置く
  type Tree = { x: number; z: number; y: number; kind: number };
  const trees: Tree[] = [];
  const cell = new Map<string, boolean>();
  for (let i = 0; i < 12000 && trees.length < (ctx.mobile ? 90 : 170); i++) {
    const x = (R() - 0.5) * 148, z = -74 + R() * 118;
    const f = forest(x, z);
    if (R() > f * f) continue;
    const key = `${Math.round(x / 2.6)},${Math.round(z / 2.6)}`;
    if (cell.has(key)) continue;
    cell.set(key, true);
    const k = R();
    trees.push({ x, z, y: ground(x, z), kind: k < 0.55 ? 0 : k < 0.8 ? 1 : 2 });
  }
  const T = newTubes();
  for (const tr of trees) {
    const lean = (R() - 0.5) * 0.25, h = 3.4 + R() * 0.8;
    const mudY = tr.y;
    // 幹（水面を貫いて上へ）
    const top = V(tr.x + lean * 1.4, 3.6, tr.z + (R() - 0.5) * 0.4);
    const rb = tr.kind === 1 ? 0.2 : 0.13;
    const y0 = tr.kind === 0 ? mudY + 1.0 + R() * 0.8 : mudY - 0.05;
    const trunk: THREE.Vector3[] = [], tr_r: number[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; trunk.push(V(tr.x + (top.x - tr.x) * t * t, y0 + (top.y - y0) * t, tr.z + (top.z - tr.z) * t * t)); tr_r.push(rb * (1 - t * 0.55) * (tr.kind === 1 && t < 0.15 ? 1.6 - t * 4 : 1)); }
    addTube(T, trunk, tr_r, mudY, 3, 7);
    void h;
    if (tr.kind === 0) {
      // ヤエヤマヒルギ：弓なりの支柱根
      const n = 12 + Math.floor(R() * 8);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + R() * 0.6, rad = 0.9 + R() * 1.5;
        const yh = y0 + R() * 0.5 - 0.1;
        const p0 = V(tr.x + Math.cos(a) * 0.08, yh, tr.z + Math.sin(a) * 0.08);
        const gx = tr.x + Math.cos(a) * rad, gz = tr.z + Math.sin(a) * rad;
        const gy = ground(gx, gz) - 0.12;
        const p1 = V(tr.x + Math.cos(a + 0.2) * rad * 0.5, yh + 0.15 + R() * 0.3, tr.z + Math.sin(a + 0.2) * rad * 0.5);
        const p2 = V(gx, gy, gz);
        const pts = bez(p0, p1, p2, 9);
        const r0 = 0.02 + R() * 0.025;
        addTube(T, pts, pts.map((_, j) => r0 * (1 - j / 9 * 0.35)), mudY, 0, 5);
        // 枝分かれ（途中から細い根がもう一本）
        for (let sb = 0; sb < 2; sb++) if (R() < 0.8) {
          const s = pts[3 + Math.floor(R() * 3)];
          const a2 = a + (R() - 0.5) * 1.3, r2 = rad * (0.9 + R() * 0.5);
          const e2x = tr.x + Math.cos(a2) * r2, e2z = tr.z + Math.sin(a2) * r2;
          const p2b = V(e2x, ground(e2x, e2z) - 0.1, e2z);
          const pb = bez(s, V((s.x + e2x) / 2, s.y + 0.1, (s.z + e2z) / 2), p2b, 6);
          addTube(T, pb, pb.map((_, j) => 0.014 * (1 - j / 6 * 0.3)), mudY, 0, 4);
        }
      }
      // 枝から垂れる細い気根
      for (let i = 0; i < 4; i++) {
        const a = R() * 6.283, d = 0.3 + R() * 1.1;
        const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d;
        const gy = ground(x, z) + 0.2 + R() * 0.8;
        addTube(T, [V(x, 0.8, z), V(x + (R() - 0.5) * 0.15, (0.8 + gy) / 2, z), V(x, gy, z)], [0.012, 0.011, 0.007], mudY, 0, 4);
      }
    } else if (tr.kind === 1) {
      // オヒルギ：膝根（泥から曲がって突き出す）と板根
      const n = 9 + Math.floor(R() * 8);
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283, d = 0.7 + R() * 2.4;
        const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d, gy = ground(x, z);
        const H = 0.18 + R() * 0.38, lk = (R() - 0.5) * 0.3;
        const pts = [V(x, gy - 0.1, z), V(x + lk * 0.2, gy + H * 0.5, z), V(x + lk * 0.7, gy + H * 0.92, z + lk * 0.2), V(x + lk, gy + H, z + lk * 0.3)];
        addTube(T, pts, [0.06, 0.05, 0.045, 0.02], mudY, 1, 6);
      }
      for (let i = 0; i < 4; i++) { // 板根
        const a = (i / 4) * 6.283 + R();
        const p = [V(tr.x, y0 + 0.9, tr.z), V(tr.x + Math.cos(a) * 0.4, y0 + 0.3, tr.z + Math.sin(a) * 0.4), V(tr.x + Math.cos(a) * 1.0, mudY - 0.05, tr.z + Math.sin(a) * 1.0)];
        addTube(T, p, [0.06, 0.07, 0.07], mudY, 1, 5);
      }
    } else {
      // ヒルギダマシ・マヤプシキ：鉛筆のような呼吸根が密に
      const n = 40 + Math.floor(R() * 35);
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283, d = Math.sqrt(R()) * 3.0 + 0.25;
        const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d, gy = ground(x, z);
        const H = 0.12 + R() * 0.3;
        const l = (R() - 0.5) * 0.06;
        addTube(T, [V(x, gy - 0.05, z), V(x + l, gy + H * 0.55, z), V(x + l * 1.6, gy + H, z)], [0.024, 0.02, 0.011], mudY, 2, 5);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(T.nor, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(T.aH, 1));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(T.aK, 1));
  g.setIndex(T.idx);
  g.computeBoundingSphere();
  const rootMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  underwater(rootMat, {
    vertexHead: `attribute float aH; attribute float aK; varying float vH; varying float vK; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vH = aH; vK = aK; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: `varying float vH; varying float vK; varying vec3 vNW;\n${GLSL_NOISE}`,
  }, 'estuary-root');
  const prev = rootMat.onBeforeCompile;
  rootMat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      float stri = fb(vec2(vWPos.x * 22.0 + vWPos.z * 17.0, vWPos.y * 2.5));
      vec3 c;
      if (vK < 0.5) c = mix(vec3(0.26, 0.11, 0.07), vec3(0.42, 0.2, 0.12), stri);        // ヤエヤマヒルギの根：赤茶
      else if (vK < 1.5) c = mix(vec3(0.17, 0.11, 0.08), vec3(0.3, 0.2, 0.14), stri);   // オヒルギの膝根：暗い茶
      else if (vK < 2.5) c = mix(vec3(0.15, 0.13, 0.1), vec3(0.28, 0.25, 0.19), stri);  // 呼吸根：灰オリーブ
      else c = mix(vec3(0.15, 0.13, 0.11), vec3(0.32, 0.28, 0.23), stri);               // 幹：灰褐色
      // 根元：泥と藻、フジツボ。0.3 m ほどまで灰色にくすむ
      float low = 1.0 - smoothstep(0.05, (vK > 1.5 && vK < 2.5 ? 0.9 : 0.55) + 0.25 * fb(vWPos.xz * 2.0), vH);
      float speck = step(0.78, vn(vWPos.xz * 60.0 + vWPos.y * 40.0));
      vec3 silt = mix(vec3(0.2, 0.19, 0.14), vec3(0.24, 0.26, 0.12), fb(vWPos.xz * 3.0));
      c = mix(c, silt, low * 0.8);
      c = mix(c, vec3(0.5, 0.48, 0.42), speck * low * 0.6);
      diffuseColor.rgb *= c * 2.4;
    `);
  };
  const roots = new THREE.Mesh(g, rootMat);
  roots.castShadow = true;
  roots.frustumCulled = false;
  group.add(roots);

  // ---- 落ち葉（水中に漂って沈んだもの）と沖の泥をかぶった岩・牡蠣の塊
  group.add(buildLeaves(R));
  const stones: Stone[] = [];
  const mudRock = () => { const b = 0.25 + R() * 0.2; return [b * 1.05, b, b * 0.85] as [number, number, number]; };
  for (let i = 0; i < 140; i++) {
    const x = (R() - 0.5) * 150, z = -50 + R() * 120;
    if (creekW(x, z) > 0.5) continue;
    if (R() > 0.35 + sm(0, 60, z) * 0.0) continue;
    const g0 = grid.at(x, z), rad = 0.12 + Math.pow(R(), 2.5) * 0.7;
    const s: Stone = { x, y: g0 + rad * 0.15, z, sx: rad, sy: rad * 0.55, sz: rad * (0.8 + R() * 0.4), rot: R() * 6.28, tint: mudRock(), seed: Math.floor(R() * 1e4) };
    stones.push(s);
    grid.dome(s.x, s.y, s.z, s.sx * 0.9, s.sy, s.sz * 0.9);
  }
  group.add(stoneField(stones, { det: 2, key: 'estuary-stone', algae: 0.9, rough: tex('rock_boulder_cracked', true), normal: tex('rock_boulder_cracked_r', false), scale: 0.5 }));

  // ---- 魚の住みかと見どころ
  const rocks: Area['rocks'] = trees.filter((_, i) => i % 3 === 0).map((t) => ({ x: t.x, z: t.z, r: 1.8 }));
  // 一番まわりに木が多い支柱根の木を探して、林の中の見どころにする
  const neigh = (t: Tree) => trees.filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 6).length;
  const rhiz = trees.filter((t) => t.kind === 0).sort((a, b) => neigh(b) - neigh(a));
  const pneu = trees.filter((t) => t.kind === 2).sort((a, b) => neigh(b) - neigh(a));
  const viewFor = (name: string, t: Tree, dist: number, dy: number, aim: number): Area['views'][number] => {
    const a = aim;
    const x = t.x - Math.sin(a) * dist, z = t.z - Math.cos(a) * dist;
    return { name, x, y: t.y + dy, z, yaw: a, pitch: -0.12 };
  };
  const views: Area['views'] = [];
  if (rhiz[0]) views.push(viewFor('支柱根の林（ヤエヤマヒルギ）', rhiz[0], 3.2, 0.75, 0.4));
  if (rhiz[1]) views.push(viewFor('根の隙間', rhiz[1], 2.4, 0.45, -0.5));
  views.push({ name: '干潟の浅瀬（砂まじりの泥）', x: creekX(48) + 9, y: ground(creekX(48) + 9, 48) + 0.9, z: 48, yaw: 3.1, pitch: -0.28 });
  views.push({ name: '水路（クリーク）', x: creekX(-10), y: ground(creekX(-10), -10) + 1.2, z: -10, yaw: 0.05, pitch: -0.1 });
  if (pneu[0]) views.push(viewFor('呼吸根の林（ヒルギダマシ）', pneu[0], 3.0, 0.6, 0.9));
  const sx = rhiz[0] ? rhiz[0].x : 0, sz = rhiz[0] ? rhiz[0].z - 4 : -20;

  return {
    id: 'estuary', name: '河口', sub: 'マングローブと干潟', group, half: 75,
    floor: (x, z) => grid.at(x, z),
    rocks,
    start: { x: sx, z: sz, yaw: 0 },
    views,
    env: {
      // 汽水の濁り：赤と青をよく吸い、緑〜黄が残る茶緑。見通しは数 m
      sigma: [0.28, 0.20, 0.34],
      scatter: [0.21, 0.165, 0.055],
      turb: 0.17,
      sun: 1.6,
      hemi: 1.3,
      hemiColors: [0xd8d4a8, 0x4a4228],
      particles: 2.6,
    },
    push: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)),
  };
}

function buildLeaves(R: () => number): THREE.InstancedMesh {
  const N = 1400;
  const g = new THREE.CircleGeometry(0.055, 8);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 1, 0.45);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
  underwater(mat, {}, 'estuary-leaf');
  const im = new THREE.InstancedMesh(g, mat, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let n = 0;
  for (let guard = 0; n < N && guard < 80000; guard++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    if (R() > forest(x, z) * 0.9 + 0.03) continue;
    e.set((R() - 0.5) * 0.7, R() * 6.28, (R() - 0.5) * 0.7);
    q.setFromEuler(e);
    m4.compose(V(x, ground(x, z) + 0.03, z), q, V(1 + R(), 1, 1 + R()));
    im.setMatrixAt(n, m4);
    const b = 0.12 + R() * 0.2;
    im.setColorAt(n, col.setRGB(b * 0.95, b * 0.6, b * 0.3));
    n++;
  }
  im.count = n;
  im.frustumCulled = false;
  return im;
}
void mergeGeoms;
