// 河口：マングローブ（ヒルギ）の林と、その沖の砂泥底・海草。水中・水際の写真を手本にした。
// 参照写真の観察は scratchpad の ref-estuary/NOTES.md（写真ごとの観察と、写真に無いので作らなかったもの）。要点：
// ・水は緑〜黄緑に濁る（見通し 5〜10 m）。根の林の中は暗く、上から光の筋。
// ・岸沿いに林の帯（水深 2〜3 m）。支柱根は太さ 4〜6 cm、暗い緑灰（藻・付着物）〜赤茶、水面付近は牡蠣、根元は泥。
// ・底は黄土〜茶の砂泥でこぶ状。林の外は淡い砂に暗い藻のまだら。海草は密なパッチ。呼吸根は 3〜5 cm 間隔・高さ 15〜25 cm。
// ・底は岸から沖へ 2 m → 9 m ほどへ下る。林は岸から沖へ、島状に途切れながら消える。
// 共有部品（shallow.ts）は読むだけで変えない（川エリアと共有）。海草・呼吸根・牡蠣・藻はこのファイルの専用部品。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { fbm, rng } from '../noise';
import { HGrid, GLSL_NOISE, groundMesh, stoneGeometry } from '../shallow';
import type { Area, AreaCtx } from '../area';

const SIZE = 160;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------- 地形の関数
/** 本流の中心線 x(z)（岸から沖へ蛇行）と、林の中へ入る支流 */
const creekX = (z: number) => 8 + 14 * Math.sin(z * 0.05 + 0.6) + 5 * Math.sin(z * 0.13);
const side = (z: number) => -38 + 10 * Math.sin(z * 0.07 + 2.0);
/** 水路の重み（1＝中心、0＝外）。沖ほど幅が広い */
function creekW(x: number, z: number): number {
  const d1 = Math.abs(x - creekX(z)) / (3.8 + 3.2 * sm(-60, 40, z));
  const d2 = Math.abs(x - side(z)) / 3.0;
  const w2 = (1 - sm(0, 1, d2)) * sm(-77, -66, z) * (1 - sm(-14, 2, z));
  return Math.max(1 - sm(0, 1, d1), w2 * 0.85);
}
/** 林の濃さ（0..1）。岸（-z）では一面、沖へ向かって島状に途切れ、z≳15 ではなくなる */
function forest(x: number, z: number): number {
  const n = fbm(x * 0.04 + 3, z * 0.05 - 5, 3, 5);
  const shore = (-6 - z) / 42;
  const pool = sm(0.5, 0.72, fbm(x * 0.09 + 4, z * 0.09, 2, 11));
  const v = n * 1.25 + shore * 0.95 + 0.14 - pool * 0.75;
  return sm(0.12, 0.5, v) * (1 - sm(0.15, 0.6, creekW(x, z)));
}

/** 海草のパッチ（楕円）。密なパッチを数か所 */
type Patch = { x: number; z: number; rx: number; rz: number; rot: number; seed: number };
const PATCHES: Patch[] = (() => {
  const R = rng(9917);
  const out: Patch[] = [];
  for (let i = 0; i < 400 && out.length < 14; i++) {
    const x = (R() - 0.5) * 130, z = -30 + R() * 82;
    const r = 5 + R() * 8;
    if (creekW(x, z) > 0.35 || forest(x, z) > 0.6) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < (o.rx + r) * 0.85)) continue;
    out.push({ x, z, rx: r, rz: r * (0.6 + R() * 0.6), rot: R() * 3.14, seed: Math.floor(R() * 1e4) });
  }
  return out;
})();
/** 海草の被覆（0..1）：パッチの中心で 1、縁はまだら */
function seagrass(x: number, z: number): number {
  let s = 0;
  for (const p of PATCHES) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > p.rx * 1.5 || Math.abs(dz) > p.rx * 1.5) continue;
    const c = Math.cos(p.rot), sn = Math.sin(p.rot);
    const u = (dx * c + dz * sn) / p.rx, v = (-dx * sn + dz * c) / p.rz;
    const e = 1 - Math.hypot(u, v) + fbm(x * 0.25 + p.seed, z * 0.25, 3, 3) * 0.55;
    s = Math.max(s, sm(0.0, 0.4, e));
  }
  return s * (1 - creekW(x, z) * 0.9);
}
/** 藻の膜（0..1）：暗い緑のまだら。林の中と岸寄りで多く、沖にもまだらに（inat_10：直径 30〜60 cm のまだら） */
function algae(x: number, z: number): number {
  return sm(0.05, 0.4, fbm(x * 0.06 + 20, z * 0.06, 3, 17) + 0.1 + sm(10, -50, z) * 0.18);
}

function ground(x: number, z: number): number {
  // 水深：岸 2.1 m → 林の外縁 4 m → 沖 9 m
  const base = -2.1 - sm(-78, -30, z) * 0.9 - sm(-30, 10, z) * 1.5 - sm(0, 75, z) * 4.6;
  const cw = creekW(x, z);
  const f = forest(x, z);
  let h = base - cw * (1.1 + sm(-30, 60, z) * 1.0);
  h += f * (fbm(x * 0.3, z * 0.3, 3, 9) * 0.3 + 0.06);               // 林の中は根と泥のこぶ
  h += fbm(x * 0.05, z * 0.05, 3, 2) * 0.55 * (1 - cw * 0.6);        // 大きなゆるい起伏
  h += fbm(x * 0.5, z * 0.5, 2, 4) * 0.05;                            // 泥砂のこぶ（写真：数 cm〜10 cm）
  return h;
}

// ---------------- 管（根・幹）の組み立て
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

// ---------------- 草の房（海草・糸状の藻）：根元が y=0、先へ曲がる細い帯を束ねた 1 房の形
function bladeClump(nBlade: number, nSeg: number, o: { hMin: number; hMax: number; w: number; bend: number; spread: number; seed: number }): THREE.BufferGeometry {
  const R = rng(o.seed);
  const pos: number[] = [], nor: number[] = [], aT: number[] = [], idx: number[] = [];
  for (let b = 0; b < nBlade; b++) {
    const a = R() * 6.2832, d = V(Math.cos(a), 0, Math.sin(a)), sd = V(-d.z, 0, d.x);
    const rr = Math.sqrt(R()) * o.spread;
    const p = V(Math.cos(a + 1.3) * rr, 0, Math.sin(a + 1.3) * rr);
    const L = o.hMin + R() * (o.hMax - o.hMin);
    let th = 0.08 + R() * 0.45;
    const bend = o.bend * (0.6 + R() * 0.8);
    const w = o.w * (0.75 + R() * 0.5);
    const i0 = pos.length / 3;
    for (let i = 0; i <= nSeg; i++) {
      const t = i / nSeg;
      const wd = w * (1 - 0.65 * t * t) * 0.5;
      const tn = V(d.x * Math.sin(th), Math.cos(th), d.z * Math.sin(th));
      const nv = new THREE.Vector3().crossVectors(sd, tn).normalize();
      for (const s of [-1, 1]) {
        pos.push(p.x + sd.x * wd * s, p.y, p.z + sd.z * wd * s);
        nor.push(nv.x, nv.y, nv.z);
        aT.push(t);
      }
      p.addScaledVector(tn, L / nSeg);
      th += bend / nSeg;
    }
    for (let i = 0; i < nSeg; i++) {
      const a0 = i0 + i * 2;
      idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export function buildEstuaryArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(5327);
  const grid = new HGrid(SIZE, 401, ground);
  const sway = { value: 0 };
  const lod = ctx.mobile ? 0.5 : 1;

  // ---- 泥と砂の地形
  const mud = groundMesh({
    size: SIZE, seg: 400,
    height: ground,
    attr: (x, z) => [forest(x, z), creekW(x, z), seagrass(x, z), algae(x, z)],
    key: 'estuary-ground2',
    head: '',
    color: /* glsl */ `
      vec2 wp = vWPos.xz;
      float fo = vW.x, cr = vW.y, sg = vW.z, al = vW.w;
      vec2 bump = vec2(0.0);
      float pix = length(fwidth(wp));
      float sea = smoothstep(-20.0, 45.0, wp.y);
      float t1 = fb(wp * 0.05 + 3.0), t2 = fb(wp * 0.23 + 9.0), t3 = fb(wp * 1.1), t4 = fb(wp * 4.5);
      // 泥（暗い灰褐色）→ シルト（黄褐色）→ 砂（淡い黄褐色。白くはしない）
      vec3 mudC = vec3(0.16, 0.125, 0.095);
      vec3 siltC = vec3(0.34, 0.275, 0.185);
      vec3 sandC = vec3(0.52, 0.41, 0.27);
      float sandW = clamp(sea * 0.85 + cr * 0.3 + smoothstep(0.45, 0.72, t1) * 0.45 - fo * 0.8, 0.0, 1.0);
      vec3 base = mix(mudC, mix(siltC, sandC, smoothstep(0.35, 0.95, sea)), sandW);
      base = mix(base, vec3(0.30, 0.29, 0.25) * (0.8 + 0.5 * t2), smoothstep(0.55, 0.8, t2) * 0.35); // 灰色の斑
      base *= 0.7 + 0.6 * t3;
      // 藻の膜（暗いオリーブ〜緑）のまだら：岸寄り・林の中で多く、沖にも
      float film = smoothstep(0.4, 0.72, fb(wp * 0.45 + 17.0) * 0.5 + al * 0.6 + fo * 0.2);
      vec3 algC = mix(vec3(0.19, 0.185, 0.075), vec3(0.11, 0.155, 0.07), t3) * (0.8 + 0.5 * t4);
      base = mix(base, algC, film * 0.6);
      // 海草の下の底：暗い褐緑
      base = mix(base, algC * 0.8 + vec3(0.03, 0.02, 0.0), sg * 0.55);
      // 落ち葉：林の中でやや多い小片（写真は水中では少ない。控えめ）
      vec2 q = wp / 0.16; vec2 qi = floor(q); vec2 qf = fract(q) - 0.5;
      float ang = h21(qi) * 6.283; vec2 ra = vec2(cos(ang), sin(ang));
      float lx = dot(qf, ra), ly = dot(qf, vec2(-ra.y, ra.x));
      float leaf = step(lx * lx / 0.144 + ly * ly / 0.02, 1.0) * step(h21(qi + 4.0), fo * 0.3 + 0.01);
      float lodL = 1.0 - smoothstep(0.03, 0.09, pix);
      vec3 leafC = mix(vec3(0.20, 0.13, 0.06), vec3(0.09, 0.065, 0.04), h21(qi + 8.0)) * (0.8 + 0.4 * h21(qi + 2.0));
      base = mix(base, leafC, leaf * lodL * 0.8);
      // 小さな白い粒（inat_10 に少し写っている貝片か砂粒）：砂の部分にごくわずか
      vec2 sq = wp / 0.07; vec2 si = floor(sq); vec2 sf = fract(sq) - 0.5 - (h22(si + 3.0) - 0.5) * 0.5;
      float spk = step(0.985, h21(si + 31.0)) * (1.0 - smoothstep(0.08, 0.16, length(sf))) * sandW;
      base = mix(base, vec3(0.6, 0.57, 0.5), spk * (1.0 - smoothstep(0.03, 0.08, pix)) * 0.7);
      diffuseColor.rgb *= base * 1.45;
      // 細かい起伏（泥砂のこぶ）。砂紋は写真に無いので入れない
      float e = 0.03;
      float f0 = fb(wp * 6.0);
      bump += vec2(fb(wp * 6.0 + vec2(e, 0.0)) - f0, fb(wp * 6.0 + vec2(0.0, e)) - f0) / e * 0.16 * (1.0 - 0.7 * smoothstep(0.02, 0.08, pix));
      bump += vec2(fb(wp * 1.2 + vec2(0.05, 0.0)) - fb(wp * 1.2), fb(wp * 1.2 + vec2(0.0, 0.05)) - fb(wp * 1.2)) / 0.05 * 0.11;
    `,
  });
  group.add(mud);

  // ---- 木を置く：岸の帯＋沖の島状の林。林の種類は 3 つ（支柱根・膝根・呼吸根）
  type Tree = { x: number; z: number; y: number; kind: number };
  const trees: Tree[] = [];
  const cell = new Set<string>();
  const maxTrees = ctx.mobile ? 100 : 190;
  for (let i = 0; i < 24000 && trees.length < maxTrees; i++) {
    const x = (R() - 0.5) * 148, z = -76 + R() * 100;
    const f = forest(x, z);
    if (R() > f * f) continue;
    const key = `${Math.round(x / 2.8)},${Math.round(z / 2.8)}`;
    if (cell.has(key)) continue;
    cell.add(key);
    const k = R();
    trees.push({ x, z, y: ground(x, z), kind: k < 0.6 ? 0 : k < 0.78 ? 1 : 2 });
  }
  const T = newTubes();
  const oysters: { x: number; y: number; z: number; r: number }[] = [];
  const pneu: { x: number; y: number; z: number; h: number }[] = [];
  for (const tr of trees) {
    const lean = (R() - 0.5) * 0.25;
    const mudY = tr.y;
    const top = V(tr.x + lean * 1.4, 3.8, tr.z + (R() - 0.5) * 0.4);
    const rb = tr.kind === 1 ? 0.2 : tr.kind === 2 ? 0.11 : 0.14;
    // 支柱根の木は、根が水面〜水面の上の幹から出る（水深 2〜3 m なので根が長い）
    const y0 = tr.kind === 0 ? Math.max(mudY + 1.0 + R() * 0.8, 0.1 + R() * 0.7) : Math.min(mudY - 0.05, -0.2);
    const trunk: THREE.Vector3[] = [], trr: number[] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; trunk.push(V(tr.x + (top.x - tr.x) * t * t, y0 + (top.y - y0) * t, tr.z + (top.z - tr.z) * t * t)); trr.push(rb * (1 - t * 0.5)); }
    addTube(T, trunk, trr, mudY, 3, 7);
    if (tr.kind === 0) {
      // ヤエヤマヒルギ：弓なりの支柱根（太さ 4〜6 cm、inat_45266516・Mangrove_snapper）
      const n = 20 + Math.floor(R() * 12);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + R() * 0.6, rad = 1.2 + R() * 2.4;
        const yh = y0 + R() * 0.5 - 0.1;
        const p0 = V(tr.x + Math.cos(a) * 0.08, yh, tr.z + Math.sin(a) * 0.08);
        const gx = tr.x + Math.cos(a) * rad, gz = tr.z + Math.sin(a) * rad;
        const gy = ground(gx, gz) - 0.15;
        const p1 = V(tr.x + Math.cos(a + 0.15) * rad * 0.85, yh + 0.5 + R() * 0.6, tr.z + Math.sin(a + 0.15) * rad * 0.85);
        const pts = bez(p0, p1, V(gx, gy, gz), 11);
        const r0 = 0.03 + R() * 0.03;
        addTube(T, pts, pts.map((_, j) => r0 * (1 - j / 11 * 0.3)), mudY, 0, 7);
        // 牡蠣の塊：水面付近（y -0.8〜0.1）の根に少し（inat_8・inat_68609120）
        if (R() < 0.35) for (let j = 0; j < pts.length; j++) if (pts[j].y < 0.1 && pts[j].y > -0.7 && R() < 0.5) oysters.push({ x: pts[j].x, y: pts[j].y, z: pts[j].z, r: 0.035 + R() * 0.06 });
        for (let sb = 0; sb < 2; sb++) if (R() < 0.8) {
          const s = pts[3 + Math.floor(R() * 4)];
          const a2 = a + (R() - 0.5) * 1.3, r2 = rad * (0.9 + R() * 0.5);
          const e2x = tr.x + Math.cos(a2) * r2, e2z = tr.z + Math.sin(a2) * r2;
          const pb = bez(s, V((s.x + e2x) / 2, s.y - 0.05, (s.z + e2z) / 2), V(e2x, ground(e2x, e2z) - 0.1, e2z), 7);
          addTube(T, pb, pb.map((_, j) => 0.015 * (1 - j / 7 * 0.3)), mudY, 0, 4);
        }
      }
      // 枝から垂れる細い気根
      for (let i = 0; i < 5; i++) {
        const a = R() * 6.283, d = 0.3 + R() * 1.3;
        const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d;
        const gy = Math.max(ground(x, z) + 0.2, -0.3 - R() * 1.8);
        addTube(T, [V(x, 0.9, z), V(x + (R() - 0.5) * 0.15, (0.9 + gy) / 2, z), V(x, gy, z)], [0.013, 0.012, 0.007], mudY, 0, 4);
      }
    } else if (tr.kind === 1) {
      // オヒルギ：膝根と板根
      const n = 9 + Math.floor(R() * 8);
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283, d = 0.7 + R() * 2.4;
        const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d, gy = ground(x, z);
        const H = 0.18 + R() * 0.38, lk = (R() - 0.5) * 0.3;
        const pts = [V(x, gy - 0.1, z), V(x + lk * 0.2, gy + H * 0.5, z), V(x + lk * 0.7, gy + H * 0.92, z + lk * 0.2), V(x + lk, gy + H, z + lk * 0.3)];
        addTube(T, pts, [0.06, 0.05, 0.045, 0.02], mudY, 1, 6);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.283 + R();
        const p = [V(tr.x, mudY + 0.9, tr.z), V(tr.x + Math.cos(a) * 0.4, mudY + 0.3, tr.z + Math.sin(a) * 0.4), V(tr.x + Math.cos(a) * 1.0, mudY - 0.05, tr.z + Math.sin(a) * 1.0)];
        addTube(T, p, [0.06, 0.07, 0.07], mudY, 1, 5);
      }
    }
    // 呼吸根（鉛筆状・先がとがる）は全種の根元の泥に密に。間隔 3〜5 cm・高さ 15〜25 cm（inat_45266516）。支柱根の木は少なめ
    const nP = Math.floor((tr.kind === 2 ? 260 : tr.kind === 0 ? 110 : 150) * lod);
    for (let i = 0; i < nP; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * (tr.kind === 2 ? 2.6 : 2.0) + 0.2;
      const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d;
      if (creekW(x, z) > 0.5) continue;
      pneu.push({ x, y: ground(x, z), z, h: 0.12 + R() * 0.14 });
    }
  }
  // 落ち枝・根の切れ端：snapper に少し写っていたので、ごく少数
  for (let i = 0; i < 90 * lod; i++) {
    const x = (R() - 0.5) * 140, z = -76 + R() * 60;
    if (R() > forest(x, z)) continue;
    const a = R() * 6.28, len = 0.3 + R() * 0.6, r = 0.01 + R() * 0.012;
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= 4; j++) { const s = (j / 4 - 0.5) * len, bend = Math.sin(j * 1.2 + i) * 0.04; const px = x + Math.cos(a) * s - Math.sin(a) * bend, pz = z + Math.sin(a) * s + Math.cos(a) * bend; pts.push(V(px, ground(px, pz) + r, pz)); }
    addTube(T, pts, [r, r, r * 0.9, r * 0.8, r * 0.6], pts[0].y - 0.4, 3, 4);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(T.nor, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(T.aH, 1));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(T.aK, 1));
  g.setIndex(T.idx);
  g.computeBoundingSphere();
  const rootMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  underwater(rootMat, {
    vertexHead: `attribute float aH; attribute float aK; varying float vH; varying float vK; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vH = aH; vK = aK; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: `varying float vH; varying float vK; varying vec3 vNW;\n${GLSL_NOISE}`,
  }, 'estuary-root2');
  const prev = rootMat.onBeforeCompile;
  rootMat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      float stri = fb(vec2(vWPos.x * 22.0 + vWPos.z * 17.0, vWPos.y * 2.5));
      float mott = fb(vWPos.xz * 3.0 + vWPos.y * 2.0);
      vec3 c;
      if (vK < 0.5) c = mix(vec3(0.20, 0.10, 0.075), vec3(0.36, 0.2, 0.14), stri);        // 支柱根：赤茶
      else if (vK < 1.5) c = mix(vec3(0.15, 0.105, 0.08), vec3(0.28, 0.2, 0.15), stri);   // 膝根：暗い茶
      else c = mix(vec3(0.15, 0.135, 0.12), vec3(0.34, 0.3, 0.26), stri);                 // 幹・落ち枝：灰褐色
      // 水中の根は暗い緑灰（藻・付着物）でくすむ（snapper：根の大半が緑灰）
      float under = smoothstep(0.15, -0.4, vWPos.y);
      c = mix(c, vec3(0.14, 0.17, 0.10) * (0.7 + 0.6 * mott), under * 0.8 * smoothstep(0.0, 0.6, mott + 0.35));
      // 根元：泥と藻
      float low = 1.0 - smoothstep(0.05, 0.6 + 0.25 * fb(vWPos.xz * 2.0), vH);
      vec3 silt = mix(vec3(0.2, 0.19, 0.14), vec3(0.2, 0.24, 0.1), fb(vWPos.xz * 3.0));
      c = mix(c, silt, low * 0.8);
      // 水面付近（-0.9〜0.2 m）：牡蠣・フジツボの白灰のざらつき
      float wl = smoothstep(-1.0, -0.35, vWPos.y) * (1.0 - smoothstep(0.0, 0.3, vWPos.y));
      float oy = smoothstep(0.45, 0.75, fb(vWPos.xz * 14.0 + vWPos.y * 9.0)) * wl * step(vK, 1.5);
      c = mix(c, vec3(0.36, 0.34, 0.29) * (0.7 + 0.6 * vn(vWPos.xz * 40.0 + vWPos.y * 30.0)), oy * 0.7);
      diffuseColor.rgb *= c * 0.8;
    `);
  };
  const roots = new THREE.Mesh(g, rootMat);
  roots.castShadow = true;
  roots.frustumCulled = false;
  group.add(roots);

  // ---- 牡蠣の塊（根の水面付近に付く）
  if (oysters.length) {
    const om = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    underwater(om, {}, 'estuary-oyster');
    const im = new THREE.InstancedMesh(stoneGeometry(1, 33, 0.95), om, oysters.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    oysters.forEach((o, i) => {
      e.set(R() * 6, R() * 6, R() * 6); q.setFromEuler(e);
      m4.compose(V(o.x, o.y, o.z), q, V(o.r * (1 + R() * 0.5), o.r * 0.8, o.r * (1 + R() * 0.4)));
      im.setMatrixAt(i, m4);
      const b = 0.5 + R() * 0.35;
      im.setColorAt(i, col.setRGB(b * 0.78, b * 0.74, b * 0.64));
    });
    im.frustumCulled = false;
    group.add(im);
  }

  // ---- 呼吸根（鉛筆状）
  if (pneu.length) {
    const pg = new THREE.CylinderGeometry(0.003, 0.011, 1, 5, 2, false);
    pg.translate(0, 0.5, 0);
    const pm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    underwater(pm, {}, 'estuary-pneu');
    const im = new THREE.InstancedMesh(pg, pm, pneu.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    pneu.forEach((p, i) => {
      e.set((R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.3); q.setFromEuler(e);
      m4.compose(V(p.x, p.y - 0.04, p.z), q, V(1, p.h + 0.04, 1));
      im.setMatrixAt(i, m4);
      const b = 0.3 + R() * 0.2;
      im.setColorAt(i, col.setRGB(b * 0.8, b * 0.72, b * 0.58)); // 泥をかぶった灰褐色
    });
    im.frustumCulled = false;
    group.add(im);
  }

  // ---- 草の房の共通材質：揺れ、根元〜先の色
  const grassMat = (key: string, cols: [number[], number[], number[]], k: number) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
    underwater(m, {
      uniforms: { uSway: sway },
      vertexHead: `attribute float aT; varying float vT; uniform float uSway;`,
      vertexBegin: /* glsl */ `#include <begin_vertex>
        vT = aT;
        float gph = instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.37;
        transformed.x += sin(uSway * 1.1 + gph) * 0.06 * aT * aT;
        transformed.z += cos(uSway * 0.9 + gph * 1.3) * 0.05 * aT * aT;`,
      fragmentHead: `varying float vT;`,
      fragmentNormal: `normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);`,
    }, key);
    const p0 = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      p0(sh, r);
      const v = (c: number[]) => `vec3(${c.map((x) => x.toFixed(3)).join(',')})`;
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        vec3 gc = mix(${v(cols[0])}, ${v(cols[1])}, smoothstep(0.0, 0.45, vT));
        gc = mix(gc, ${v(cols[2])}, smoothstep(0.55, 1.0, vT));
        diffuseColor.rgb *= gc * ${k.toFixed(2)};`);
    };
    return m;
  };
  const place = (geo: THREE.BufferGeometry, mat: THREE.Material, list: { x: number; z: number; s: number; b: number }[], yOff: number) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    list.forEach((p, i) => {
      e.set((R() - 0.5) * 0.15, R() * 6.283, (R() - 0.5) * 0.15); q.setFromEuler(e);
      m4.compose(V(p.x, grid.at(p.x, p.z) + yOff, p.z), q, V(p.s, p.s * (0.85 + R() * 0.3), p.s));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col.setRGB(p.b * (0.85 + R() * 0.3), p.b * (0.9 + R() * 0.2), p.b * (0.8 + R() * 0.3)));
    });
    im.frustumCulled = false;
    group.add(im);
  };

  // ---- 海草：密なパッチ。参照写真（inat_392447108・626909627）：葉幅 1 cm、長さ 20〜40 cm、濃緑〜オリーブ、先は褐色
  const grassList: { x: number; z: number; s: number; b: number }[] = [];
  for (const p of PATCHES) {
    const tries = Math.floor(Math.PI * p.rx * p.rz * 9 * lod);
    for (let i = 0; i < tries; i++) {
      const a = R() * 6.283, rr = Math.sqrt(R()) * 1.3;
      const c = Math.cos(p.rot), sn = Math.sin(p.rot);
      const lx = Math.cos(a) * rr * p.rx, lz = Math.sin(a) * rr * p.rz;
      const x = p.x + lx * c - lz * sn, z = p.z + lx * sn + lz * c;
      if (Math.abs(x) > 74 || Math.abs(z) > 74) continue;
      if (R() > Math.pow(seagrass(x, z), 0.8)) continue;
      grassList.push({ x, z, s: 0.8 + R() * 0.6, b: 0.9 });
    }
  }
  const bladeGeo = bladeClump(16, 3, { hMin: 0.18, hMax: 0.4, w: 0.012, bend: 1.1, spread: 0.13, seed: 71 });
  place(bladeGeo, grassMat('estuary-seagrass', [[0.2, 0.19, 0.09], [0.10, 0.2, 0.06], [0.22, 0.19, 0.09]], 1.6), grassList, -0.01);

  // ---- 糸状の藻の小さな房：inat_10 の藻のまだら（直径 30〜60 cm）を手本に、藻の多い所へごく少数
  const algaeList: { x: number; z: number; s: number; b: number }[] = [];
  for (let i = 0; i < 18000 && algaeList.length < 260 * lod; i++) {
    const x = (R() - 0.5) * 148, z = -74 + R() * 140;
    if (R() > Math.pow(algae(x, z), 3) * 0.25 || seagrass(x, z) > 0.3 || creekW(x, z) > 0.6 || forest(x, z) > 0.5) continue;
    for (let k = 0; k < 4; k++) algaeList.push({ x: x + (R() - 0.5) * 0.4, z: z + (R() - 0.5) * 0.4, s: 0.7 + R() * 0.5, b: 0.9 });
  }
  place(bladeClump(14, 3, { hMin: 0.06, hMax: 0.14, w: 0.004, bend: 1.9, spread: 0.1, seed: 33 }), grassMat('estuary-filament', [[0.2, 0.2, 0.09], [0.15, 0.22, 0.08], [0.18, 0.21, 0.09]], 2.2), algaeList, 0);

  // ---- 落ち葉（水中に漂って沈んだもの）
  group.add(buildLeaves(R, grid));

  // ---- 魚の住みかと見どころ
  const rocks: Area['rocks'] = trees.filter((_, i) => i % 3 === 0).map((t) => ({ x: t.x, z: t.z, r: 1.8 }));
  for (const p of PATCHES.slice(0, 6)) rocks.push({ x: p.x, z: p.z, r: p.rx * 0.6 });
  const neigh = (t: Tree) => trees.filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 6).length;
  const rhiz = trees.filter((t) => t.kind === 0 && t.z < -25).sort((a, b) => neigh(b) - neigh(a));
  const edgeTrees = trees.filter((t) => neigh(t) >= 2).sort((a, b) => b.z - a.z);
  const aim = (name: string, t: Tree, dist: number, dy: number, a: number, pitch = -0.12): Area['views'][number] => {
    const x = t.x - Math.sin(a) * dist, z = t.z - Math.cos(a) * dist;
    return { name, x, y: grid.at(x, z) + dy, z, yaw: a, pitch };
  };
  const views: Area['views'] = [];
  if (rhiz[0]) views.push(aim('支柱根の林（根の間）', rhiz[0], 3.0, 1.0, 0.4));
  if (rhiz[1]) views.push({ ...aim('水面近くの根と幹', rhiz[1], 2.6, 0, -0.5, 0.12), y: -0.55 });
  if (edgeTrees[0]) views.push({ ...aim('林の外縁（帯の境）', edgeTrees[0], 9, 0, Math.PI, 0), y: -2.4 });
  const pg = PATCHES.find((p) => p.z > 5) ?? PATCHES[0];
  views.push({ name: '沖の砂泥底と海草', x: pg.x, y: grid.at(pg.x, pg.z - 4) + 1.0, z: pg.z - 4, yaw: 0.2, pitch: -0.32 });
  views.push({ name: '水路（流れ込みの濁り）', x: creekX(-18), y: ground(creekX(-18), -18) + 1.3, z: -18, yaw: 0.05, pitch: -0.1 });
  views.push({ name: '沖から岸を望む（遠景）', x: 4, y: ground(4, 52) + 1.6, z: 52, yaw: Math.PI, pitch: 0.02 });
  const sx = rhiz[0] ? rhiz[0].x : 0, sz = rhiz[0] ? rhiz[0].z - 3 : -40;

  return {
    id: 'estuary', name: '河口', sub: 'マングローブと砂泥底', group, half: 75,
    floor: (x, z) => grid.at(x, z),
    rocks,
    start: { x: sx, z: sz, yaw: 0 },
    views,
    env: {
      // 汽水：緑〜黄緑の濁り。見通しは 5〜10 m（写真：Mangroves・inat_5・inat_8）
      sigma: [0.24, 0.11, 0.17],
      scatter: [0.06, 0.105, 0.055],
      turb: 0.04,
      sun: 1.5,
      hemi: 1.25,
      hemiColors: [0xd8d8b0, 0x4a4228],
      particles: 1.0,
    },
    update: (t) => { sway.value = t; },
    push: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)),
  };
}

function buildLeaves(R: () => number, grid: HGrid): THREE.InstancedMesh {
  const N = 1100;
  const g = new THREE.CircleGeometry(0.04, 8);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 1, 0.45);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
  underwater(mat, {}, 'estuary-leaf');
  const im = new THREE.InstancedMesh(g, mat, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let n = 0;
  for (let guard = 0; n < N && guard < 80000; guard++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    if (R() > forest(x, z) * 0.6 + 0.01) continue;
    e.set((R() - 0.5) * 0.7, R() * 6.28, (R() - 0.5) * 0.7);
    q.setFromEuler(e);
    m4.compose(V(x, grid.at(x, z) + 0.03, z), q, V(1 + R(), 1, 1 + R()));
    im.setMatrixAt(n, m4);
    const b = 0.12 + R() * 0.2;
    im.setColorAt(n, col.setRGB(b * 0.95, b * 0.6, b * 0.3));
    n++;
  }
  im.count = n;
  im.frustumCulled = false;
  return im;
}
