// 川：日本の清流の水中。上流（+z、浅く石が大きく澄む）→ 中流（玉石と砂礫・淵と瀬）→ 下流（砂泥・水草・やや濁る）。
// 作り直し（2026-12-18）。写真の根拠は ref-river/NOTES.md（Tara River の Commons 写真と iNaturalist の水中写真）。
// ・川底は高さ場の地形：深い所（淵）と浅い所（瀬）、曲がりの内側の砂礫の州、流れに沿った筋、外側の岸のえぐれ。
//   写真の川底は「大小の石が半分埋まり、間を砂利と砂が埋める」（Tara、i1-0000/0006/0021/0073）ので、石は実際の 3D（距離で形を切り替える）で
//   川底へめり込み、周りに砂礫が溜まる。細かい砂利（径 3〜13 cm）はシェーダの細かい凹凸（i1-0346, i1-0045）。大きな丸いタイル状の模様は使わない。
// ・水草：バイカモ（流れに寝る糸状の群落 i1-0182〜0186）、セキショウモ（帯状の葉の株 i1-0090/0091/0095/0098/0420）、エビモ（i1-0105/0125）、クロモ（i1-0094）。
// ・倒木（i1-0047：シルトをかぶった沈んだ幹）、岸のえぐれ（i2-0119：張り出した庇と垂れる根）、落ち葉（i2-0121 のように数枚〜十数枚）。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { fbm, rng } from '../noise';
import { HGrid, GLSL_NOISE, additiveMaterial, groundMesh } from '../shallow';
import { mergeGeoms, tex } from '../reef';
import { MURK_GLSL, buildPlants, buildRiverStones, clamp, lowerW, sm, upperW, type Plant, type RStone } from '../river-kit';
import type { Area, AreaCtx } from '../area';

const SIZE = 160;
const N = 513; // 格子 0.3125 m
type PP = [number, number, number, number]; // x, z, 半幅, 水深（下流 → 上流）
const PATH: PP[] = [
  [-8, -84, 17, 7.0], [-12, -62, 16, 6.4], [-2, -42, 14, 5.4], [10, -24, 12, 4.0], [6, -4, 12, 3.8],
  [-8, 16, 10, 2.8], [-6, 36, 9, 2.4], [0, 52, 8, 2.6], [2, 62, 8, 4.0],
];
const FALL = { x: 2, z: 66.5, h: 5 };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- 中心線をなめらかに（Catmull-Rom）。幅と深さは線形
type DP = { x: number; z: number; w: number; D: number; s: number; tx: number; tz: number };
const DENSE: DP[] = [];
{
  const P = PATH;
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  let s = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 14; k++) {
      const t = k / 14;
      const x = cr(p0[0], p1[0], p2[0], p3[0], t), z = cr(p0[1], p1[1], p2[1], p3[1], t);
      const prev = DENSE[DENSE.length - 1];
      if (prev) s += Math.hypot(x - prev.x, z - prev.z);
      DENSE.push({ x, z, w: lerp(p1[2], p2[2], t), D: lerp(p1[3], p2[3], t), s, tx: 0, tz: 0 });
    }
  }
  const l = P[P.length - 1];
  const prev = DENSE[DENSE.length - 1];
  DENSE.push({ x: l[0], z: l[1], w: l[2], D: l[3], s: s + Math.hypot(l[0] - prev.x, l[1] - prev.z), tx: 0, tz: 0 });
  for (let i = 0; i < DENSE.length; i++) {
    const a = DENSE[Math.max(0, i - 1)], b = DENSE[Math.min(DENSE.length - 1, i + 1)];
    const dx = a.x - b.x, dz = a.z - b.z, L = Math.hypot(dx, dz); // 下流向き
    DENSE[i].tx = dx / L; DENSE[i].tz = dz / L;
  }
}
type RD = { d: number; lat: number; w: number; D: number; s: number; tx: number; tz: number };
const rdTmp: RD = { d: 0, lat: 0, w: 10, D: 3, s: 0, tx: 0, tz: -1 };
function riverDist(x: number, z: number, out: RD = rdTmp): RD {
  let best = 1e9;
  for (let i = 0; i < DENSE.length - 1; i++) {
    const A = DENSE[i], B = DENSE[i + 1];
    const dx = B.x - A.x, dz = B.z - A.z;
    const u = clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const px = A.x + dx * u, pz = A.z + dz * u;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) {
      best = d;
      const tx = lerp(A.tx, B.tx, u), tz = lerp(A.tz, B.tz, u), L = Math.hypot(tx, tz) || 1;
      out.d = d; out.w = lerp(A.w, B.w, u); out.D = lerp(A.D, B.D, u); out.s = lerp(A.s, B.s, u);
      out.tx = tx / L; out.tz = tz / L;
      out.lat = (x - px) * (-out.tz) + (z - pz) * out.tx; // 下流向きに対して左が +
    }
  }
  return out;
}
function pathAtS(s: number) {
  let i = 0;
  while (i < DENSE.length - 2 && DENSE[i + 1].s < s) i++;
  const A = DENSE[i], B = DENSE[i + 1];
  const u = clamp((s - A.s) / Math.max(1e-6, B.s - A.s), 0, 1);
  const tx = lerp(A.tx, B.tx, u), tz = lerp(A.tz, B.tz, u), L = Math.hypot(tx, tz);
  return { x: lerp(A.x, B.x, u), z: lerp(A.z, B.z, u), w: lerp(A.w, B.w, u), tx: tx / L, tz: tz / L };
}
function pathAtZ(z: number) {
  let best = 0, bd = 1e9;
  for (let i = 0; i < DENSE.length; i++) { const d = Math.abs(DENSE[i].z - z); if (d < bd) { bd = d; best = i; } }
  return pathAtS(DENSE[best].s);
}

// ---- 川の場（z で決まる区間・淵と瀬・曲がり）
const THW = 0.42; // 最深部の横ずれ（半幅の割合）
const thalweg = (s: number, w: number) => THW * w * Math.sin(s * 0.105 + 0.7);
/** 淵（1）と瀬（0） */
const poolF = (z: number) => clamp(0.5 + 0.5 * Math.sin(z * 0.17 + 0.4) + 0.28 * fbm(z * 0.04, 3.3, 2, 5), 0, 1);
/** 河床の粗さ（0 泥・砂 … 1 玉石・巨石）：上流ほど粗い。まだら。淵の底は細かい */
function coarse(x: number, z: number, f: number, edge: number): number {
  const lw = lowerW(z), uw = upperW(z), mid = Math.max(0, 1 - lw - uw);
  const patchy = sm(0.32, 0.7, fbm(x * 0.06 + 9, z * 0.06, 2, 17) * 0.5 + 0.5);
  let c = 0.07 + 0.62 * uw + 0.27 * mid * (0.45 + 0.8 * (1 - f)) + 0.04 * lw;
  c *= 0.5 + 0.95 * patchy;
  c += 0.2 * edge * (1 - lw);
  c *= 1 - 0.55 * f * (1 - uw);
  return clamp(c, 0, 1);
}
/** 泥・シルト（0..1）：下流と淵の底に溜まる */
function siltAt(z: number, f: number): number {
  const lw = lowerW(z), uw = upperW(z);
  return clamp(lw * (0.55 + 0.4 * f) + (1 - lw) * (1 - uw) * f * 0.32, 0, 1);
}

// 岸のえぐれ（外側の岸に庇）の位置
const BANK_CUTS = [68, 38.2].map((s) => {
  const p = pathAtS(s), th = thalweg(s, p.w), sg = Math.sign(th);
  const nx = -p.tz, nz = p.tx;
  return { s, sg, x: p.x + nx * sg * p.w, z: p.z + nz * sg * p.w, nx: nx * sg, nz: nz * sg, tx: p.tx, tz: p.tz, w: p.w };
});

/** 川底の高さ（石を除く） */
function bed(x: number, z: number): number {
  const r = riverDist(x, z);
  const lw = lowerW(z), uw = upperW(z);
  const f = poolF(z);
  const Deff = r.D * lerp(1, lerp(0.62, 1.25, f), 1 - 0.7 * lw);
  const th = thalweg(r.s, r.w);
  const u = r.lat - th;
  const side = u > 0 ? r.w - th : r.w + th;
  const q = u / side, aq = Math.abs(q);
  const outer = Math.sign(u) === Math.sign(th);
  let h: number;
  if (aq < 1) {
    h = -Deff * Math.pow(1 - aq * aq, 0.55);
    // 曲がりの内側の砂礫の州
    const b = Math.max(0, q * -Math.sign(th));
    h += Deff * 0.38 * Math.pow(b, 1.6) * (Math.abs(th) / (THW * r.w)) * (0.55 + 0.45 * fbm(x * 0.08, z * 0.08, 2, 12));
    // 岸のえぐれの下は掘れて深い
    for (const c of BANK_CUTS) {
      const ds = r.s - c.s;
      if (Math.sign(r.lat) === c.sg && Math.abs(ds) < 9) h -= 0.9 * Math.exp(-(ds * ds) / 30) * sm(0.45, 0.95, aq);
    }
  } else {
    const m = (aq - 1) * side;
    const rise = outer ? 1.2 : 3.2;
    h = 1.5 * sm(0, rise, m) + 0.2 * Math.max(0, m - rise) + fbm(x * 0.12, z * 0.12, 2, 8) * 0.5 * sm(1, 4, m);
    h = Math.min(h, 4);
  }
  const c = coarse(x, z, f, 0);
  const inCh = aq < 1 ? 1 : 0.45;
  h += fbm(x * 0.21, z * 0.21, 3, 4) * (0.1 + 0.22 * c) * inCh;
  h += fbm(x * 0.8, z * 0.8, 2, 8) * 0.06 * c * inCh;
  h += fbm(r.lat * 1.2, r.s * 0.22, 2, 21) * 0.07 * inCh; // 流れに沿った筋
  h += fbm(x * 0.07, z * 0.07, 3, 33) * 0.55 * inCh * (0.4 + 0.6 * f); // 淵のゆるい起伏
  void uw;
  // 滝の崖
  const cliff = FALL.h * clamp((z - 62) / 5, 0, 1);
  if (cliff <= 0) return h;
  return Math.max(h, cliff - 0.2 - fbm(x * 0.4, z * 0.4, 2, 2) * 0.4);
}
const riffAt = (x: number, z: number) => upperW(z) * (1 - poolF(z));

export function buildRiverArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(5326);
  const grid = new HGrid(SIZE, N, bed);
  const base = new HGrid(SIZE, N, () => 0);
  base.a.set(grid.a); // 石を載せる前の川底

  // ---------------------------------------------------------------- 石（実際の 3D。川底へめり込み、周りに砂礫が溜まる）
  const boulders: RStone[] = [], cobbles: RStone[] = [];
  const rocks: Area['rocks'] = [];
  const HC = 0.6, hash = new Map<number, { x: number; z: number; r: number }[]>();
  const hk = (i: number, j: number) => i * 4096 + j;
  const crowded = (x: number, z: number, r: number, k: number) => {
    const ci = Math.floor(x / HC), cj = Math.floor(z / HC), rr = Math.ceil((r + 1.6) / HC);
    for (let i = ci - rr; i <= ci + rr; i++) for (let j = cj - rr; j <= cj + rr; j++) {
      const l = hash.get(hk(i, j)); if (!l) continue;
      for (const o of l) if (Math.hypot(o.x - x, o.z - z) < (o.r + r) * k) return true;
    }
    return false;
  };
  const reg = (x: number, z: number, r: number) => { const key = hk(Math.floor(x / HC), Math.floor(z / HC)); (hash.get(key) ?? hash.set(key, []).get(key)!).push({ x, z, r }); };
  const palette = (): [number, number, number] => {
    const k = R(), b = 0.5 + R() * 0.65;
    if (k < 0.36) return [b * 0.9, b * 0.9, b * 0.87]; // 灰
    if (k < 0.58) return [b * 1.0, b * 0.72, b * 0.55]; // 赤茶（i1-0000, 0006）
    if (k < 0.74) return [b * 0.55, b * 0.55, b * 0.58]; // 暗い灰黒
    if (k < 0.88) return [b * 0.85, b * 0.88, b * 0.6]; // オリーブ
    return [b * 1.15, b * 1.12, b * 1.02]; // 白っぽい
  };
  const tilt = (x: number, z: number): [number, number] => {
    const gx = (base.at(x + 0.4, z) - base.at(x - 0.4, z)) / 0.8, gz = (base.at(x, z + 0.4) - base.at(x, z - 0.4)) / 0.8;
    return [-Math.atan(gz) * 0.8 + (R() - 0.5) * 0.18, Math.atan(gx) * 0.8 + (R() - 0.5) * 0.18];
  };
  const put = (list: RStone[], x: number, z: number, rad: number, flat: number, elong: number, embed: number) => {
    const g = base.at(x, z);
    if (g > 0.3) return false;
    const sl = Math.hypot(base.at(x + 0.4, z) - base.at(x - 0.4, z), base.at(x, z + 0.4) - base.at(x, z - 0.4)) / 0.8;
    if (sl > (rad > 0.5 ? 0.9 : 0.5)) return false; // 急な岸の壁には載せない（浮いて見える）
    const sy = rad * flat;
    const sx = rad * elong, sz = rad / Math.sqrt(elong);
    const [tx, tz] = tilt(x, z);
    const lw = lowerW(z);
    const s: RStone = { x, y: g + sy * embed, z, sx, sy, sz, rot: R() * 6.28, tx, tz, tint: palette(), seed: Math.floor(R() * 1e4), film: (0.55 + 0.45 * R()) * (1 - 0.35 * lw) };
    list.push(s);
    reg(x, z, Math.max(sx, sz));
    // 周りに砂礫が溜まる：根元を盛り上げ、天辺を書き込む（床の高さと石が一致する）
    const rr = Math.max(sx, sz);
    
    grid.dome(x, s.y, z, sx * 0.92, sy * 1.0, sz * 0.92);
    return true;
  };
  // 巨石：上流に多く、中流に少し、下流にごくわずか。岸ぎわと瀬に多い
  const nBig = ctx.mobile ? 48 : 70;
  for (let i = 0, n = 0; i < 9000 && n < nBig; i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    const r = riverDist(x, z);
    if (r.d > r.w + 3) continue;
    const f = poolF(z);
    const p = 0.02 + upperW(z) * 0.95 + Math.max(0, 1 - lowerW(z) - upperW(z)) * 0.28 + lowerW(z) * 0.03;
    const edge = Math.exp(-Math.pow((r.d - r.w) / 5, 2));
    if (R() > p * (0.35 + 0.65 * (1 - f)) * (0.4 + 0.6 * edge)) continue;
    const rad = 0.5 + Math.pow(R(), 2.0) * 1.15;
    if (crowded(x, z, rad, 0.8)) continue;
    if (put(boulders, x, z, rad, 0.5 + R() * 0.3, 1 + R() * 0.45, -0.1)) { n++; if (rad > 0.8) rocks.push({ x, z, r: rad * 1.8 }); }
  }
  // 玉石・礫：粗さの場（上流と瀬で高い）。写真（Tara）のように、石の被覆が高い所は一層に並び、間に砂利
  const nCob = ctx.mobile ? 1800 : 3800;
  for (let i = 0, n = 0; i < 160000 && n < nCob; i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    const r = riverDist(x, z);
    if (r.d > r.w + 1.5) continue;
    const c = coarse(x, z, poolF(z), Math.exp(-Math.pow((r.d - r.w) / 3, 2)));
    if (R() > Math.min(1, c * 1.25)) continue;
    const rad = 0.1 + Math.pow(R(), 1.6) * 0.3 * (0.6 + 0.6 * c);
    if (crowded(x, z, rad, 0.78)) continue;
    if (put(cobbles, x, z, rad, 0.42 + R() * 0.25, 1 + R() * 0.5, -0.3)) n++;
  }
  const rough = tex('rock_boulder_cracked', true), nrm = tex('rock_boulder_cracked_r', false);
  const bigS = buildRiverStones(boulders, { big: true, rough, normal: nrm, key: 'river-boulder', chunk: 40 });
  const cobS = buildRiverStones(cobbles, { big: false, rough, normal: nrm, key: 'river-cobble', chunk: 28 });
  group.add(bigS.group, cobS.group);

  // ---------------------------------------------------------------- 川底の地形
  const attrCache = (x: number, z: number): [number, number, number, number] => {
    const r = riverDist(x, z);
    const f = poolF(z);
    const th = thalweg(r.s, r.w), u = r.lat - th, side = u > 0 ? r.w - th : r.w + th;
    const aq = Math.abs(u / side);
    const c = coarse(x, z, f, Math.exp(-Math.pow((r.d - r.w) / 3, 2)));
    return [c, sm(0.97, 1.3, aq), siltAt(z, f), 0];
  };
  const ground = groundMesh({
    size: SIZE, seg: N - 1,
    height: (x, z) => grid.at(x, z),
    attr: (x, z) => attrCache(x, z),
    key: 'river-ground2',
    head: /* glsl */ `
      ${MURK_GLSL}
      vec3 pebCol(vec2 id) {
        float h = h21(id + 3.1);
        vec3 c = mix(vec3(0.40, 0.39, 0.36), vec3(0.52, 0.35, 0.26), smoothstep(0.25, 0.4, h));
        c = mix(c, vec3(0.64, 0.62, 0.55), smoothstep(0.55, 0.65, h));
        c = mix(c, vec3(0.17, 0.17, 0.18), smoothstep(0.75, 0.82, h));
        c = mix(c, vec3(0.36, 0.36, 0.2), smoothstep(0.9, 0.95, h));
        return c * (0.6 + 0.8 * h21(id + 9.9));
      }
    `,
    color: /* glsl */ `
      vec2 wp = vWPos.xz;
      float C = vW.x, bnk = vW.y, silt = vW.z;
      float lw = 1.0 - smoothstep(-50.0, -28.0, wp.y);
      float pix = length(fwidth(wp));
      float slope = 1.0 - clamp(vNW.y, 0.0, 1.0);
      // 細かい砂利（径約 3 cm）は近くだけ。遠くは粒の平均。大きな石は 3D の石で置く（タイル状の模様は使わない）
      vec2 wq = wp + (vec2(fb(wp * 6.1), fb(wp * 6.1 + 7.0)) - 0.5) * 0.03;
      Stn P1 = stones(wq / 0.032 + 31.0);
      float lod1 = 1.0 - smoothstep(0.003, 0.010, pix);
      float H1 = sqrt(max(0.0, 1.0 - P1.f1 * P1.f1 * 0.7));
      float film = smoothstep(0.35, 0.75, fb(wp * 0.7 + 3.0));
      float grain = 0.8 + 0.4 * fb(wp * 30.0) + 0.25 * (h21(floor(wp * 220.0)) - 0.5);
      vec3 sandC = mix(vec3(0.30, 0.27, 0.21), vec3(0.24, 0.22, 0.17), lw) * grain * (0.85 + 0.3 * fb(wp * 1.3));
      vec3 siltC = vec3(0.15, 0.13, 0.09) * (0.8 + 0.4 * fb(wp * 0.9 + 4.0)) * (0.9 + 0.2 * fb(wp * 12.0));
      vec3 gAvg = vec3(0.34, 0.31, 0.26) * (0.8 + 0.4 * fb(wp * 14.0));
      vec3 pc = pebCol(P1.id) * (0.6 + 0.4 * H1) * mix(0.5, 1.0, smoothstep(0.0, 0.5, P1.edge));
      vec3 gravel = mix(gAvg, pc * 0.8, lod1);
      float gam = mix(0.45, 1.0, C) * (1.0 - silt * 0.9);
      vec3 base = mix(sandC, gravel, gam);
      // 大きな色のむら（鉄さびの茶・灰）と石ころの暗いまだら
      base *= mix(vec3(1.0), vec3(1.15, 0.92, 0.72), smoothstep(0.45, 0.75, fb(wp * 0.33 + 5.0)) * 0.7);
      base *= 0.82 + 0.3 * fb(wp * 5.0);
      base = mix(base, siltC, silt * 0.85);
      base = mix(base, base * vec3(0.85, 0.86, 0.55), film * 0.3 * (1.0 - silt * 0.5));
      // 岸と急な斜面：湿った土（斜面は縦に伸ばした雑音）
      vec3 soil = vec3(0.17, 0.13, 0.08) * (0.6 + 0.8 * fb(vec2(dot(wp, vec2(0.7, 0.7)) * 3.0, vWPos.y * 5.0)));
      vec3 moss = vec3(0.11, 0.2, 0.06) * (0.6 + 0.8 * fb(wp * 6.0));
      soil = mix(soil, moss, smoothstep(-0.2, 0.7, vWPos.y));
      float soilW = max(smoothstep(0.1, 0.8, bnk) * 0.9, smoothstep(0.3, 0.55, slope));
      base = mix(base, soil, soilW);
      diffuseColor.rgb *= riverMurk(base);
      vec2 bump = -P1.d / (max(H1, 0.35) * P1.rr * P1.rr) * 0.3 * gam * lod1 * 0.35 * (1.0 - soilW);
    `,
  });
  group.add(ground);

  // ---------------------------------------------------------------- 水草
  const plants: Plant[] = [];
  const flowers: [number, number][] = [];
  const dens = ctx.mobile ? 0.5 : 1;
  const flowAt = (x: number, z: number) => { const r = riverDist(x, z); return [r.tx, r.tz, r.w, r.lat] as const; };
  const patchOK = (x: number, z: number, dmin: number, dmax: number, wLow: number, wMid: number, wUp: number, cmin: number, cmax: number) => {
    const r = riverDist(x, z);
    if (Math.abs(r.lat) > r.w * 0.88) return false;
    const dep = -base.at(x, z);
    if (dep < dmin || dep > dmax) return false;
    const w = wLow * lowerW(z) + wUp * upperW(z) + wMid * Math.max(0, 1 - lowerW(z) - upperW(z));
    if (R() > w) return false;
    const c = coarse(x, z, poolF(z), 0);
    return c >= cmin && c <= cmax;
  };
  const addPatch = (kind: number, cx: number, cz: number, La: number, Wa: number, per: number, lenR: [number, number], width: number, lean: number, tuft = 1) => {
    const [fx, fz] = flowAt(cx, cz);
    const n = Math.floor(La * Wa * per * dens);
    for (let i = 0; i < n; i++) {
      // 楕円（流れの向きに長い）。上流（-flow）側ほど根が多い
      const a = R() * 6.283, rr = Math.sqrt(R());
      const ll = Math.cos(a) * rr * La * 0.5, ww = Math.sin(a) * rr * Wa * 0.5;
      const x = cx - fx * ll + fz * ww * 1, z = cz - fz * ll - fx * ww * 1;
      if (R() > 1.15 - rr * 0.8) continue;
      for (let t = 0; t < tuft; t++) {
        const px = x + (R() - 0.5) * 0.06 * (tuft > 1 ? 1 : 0), pz = z + (R() - 0.5) * 0.06 * (tuft > 1 ? 1 : 0);
        if (Math.abs(riverDist(px, pz).lat) > riverDist(px, pz).w * 0.95) continue;
        const y = grid.at(px, pz);
        if (y > -0.5) continue;
        const spread = kind === 0 ? 0.12 : 0.5 + (kind === 1 ? 0.35 * R() : 0);
        const ang = Math.atan2(fz, fx) + (R() - 0.5) * spread * (kind === 0 ? 1 : 2.4);
        plants.push({ x: px, y: y - 0.02, z: pz, len: lerp(lenR[0], lenR[1], R()), width: width * (0.8 + 0.4 * R()), ph: R() * 6.28, kind, fx: Math.cos(ang), fz: Math.sin(ang), lean: clamp(lean + (R() - 0.5) * 0.2, 0.05, 0.97), bend: (R() - 0.5) * 0.5 });
      }
    }
  };
  // バイカモ：流れのある浅めの砂礫に、帯状（流れの向きに長い）の群落。群落の間は砂利が見える（i1-0183, 0184）
  for (let i = 0, n = 0; i < 6000 && n < 26; i++) {
    const x = (R() - 0.5) * 140, z = -34 + R() * 92;
    if (!patchOK(x, z, 1.3, 3.8, 0.0, 0.5, 1.0, 0.3, 1)) continue;
    const La = 3 + R() * 5, Wa = 1 + R() * 1.4;
    addPatch(0, x, z, La, Wa, 70, [0.7, 1.5], 0.013, 0.93);
    if (-base.at(x, z) < 3.2) for (let k = 0; k < 6; k++) flowers.push([x + (R() - 0.5) * Wa, z + (R() - 0.5) * La]);
    n++;
  }
  // セキショウモ：砂・砂礫の所の株（1 株に 5〜8 枚）。下流に広い群落、中流にまばらに、上流の岸ぎわに少し（i1-0090, 0091, 0095, 0098）
  for (let i = 0, n = 0; i < 20000 && n < 40; i++) {
    const x = (R() - 0.5) * 140, z = -80 + R() * 130;
    if (!patchOK(x, z, 1.0, 7.5, 1.0, 0.65, 0.22, 0.0, 0.65)) continue;
    const rad = 1 + R() * 2.6;
    const lw = lowerW(z);
    addPatch(1, x, z, rad * 2, rad * 2, 5 + lw * 5, [0.25 + lw * 0.15, 0.55 + lw * 0.35], 0.017, lerp(0.3, 0.8, upperW(z)), 6);
    n++;
  }
  // エビモ：中流〜下流のまばらな株（i1-0105, 0125）
  for (let i = 0, n = 0; i < 8000 && n < 9; i++) {
    const x = (R() - 0.5) * 140, z = -75 + R() * 85;
    if (!patchOK(x, z, 1.5, 5.5, 0.8, 0.9, 0.0, 0.0, 0.6)) continue;
    addPatch(2, x, z, 3, 3, 8, [0.4, 0.85], 0.1, 0.5);
    n++;
  }
  // クロモ・フサモ：セキショウモの群落に混ざる房（i1-0094）
  for (let i = 0, n = 0; i < 8000 && n < 10; i++) {
    const x = (R() - 0.5) * 140, z = -80 + R() * 80;
    if (!patchOK(x, z, 1.5, 5.5, 1.0, 0.5, 0.0, 0.0, 0.6)) continue;
    addPatch(3, x, z, 2.5, 2.5, 14, [0.35, 0.75], 0.06, 0.4);
    n++;
  }
  const weedU = { value: 0 };
  const weed = buildPlants(plants, weedU);
  // 水面に咲くバイカモの白い花（i1-0182 ほか）
  {
    const fg = new THREE.CircleGeometry(0.025, 6);
    fg.rotateX(Math.PI / 2);
    const fm = new THREE.MeshBasicMaterial({ color: 0xf4f2e4, side: THREE.DoubleSide });
    const fi = new THREE.InstancedMesh(fg, fm, Math.max(1, flowers.length));
    const m4 = new THREE.Matrix4();
    flowers.forEach(([x, z], i) => { m4.makeTranslation(x, -0.04, z); fi.setMatrixAt(i, m4); });
    fi.frustumCulled = false;
    weed.add(fi);
  }
  group.add(weed);

  // ---------------------------------------------------------------- 落ち葉（淵の縁と岩の陰に、数枚〜十数枚ずつ。i2-0121）
  group.add(buildLeaves(grid, R));

  // ---------------------------------------------------------------- 倒木（シルトをかぶる。i1-0047）と細い枝
  const log = buildLog(grid, R);
  group.add(log.mesh);
  rocks.push(...log.rocks);

  // ---------------------------------------------------------------- 岸のえぐれ（張り出した庇と垂れる根。i2-0119）
  for (const c of BANK_CUTS) group.add(buildCutBank(c, grid, R));

  // ---------------------------------------------------------------- 瀬の白波・滝壺の泡
  const foam = buildFoam();
  group.add(foam.mesh);
  const plunge = buildPlunge();
  group.add(plunge.obj);

  rocks.push({ x: pathAtZ(7).x, z: 7, r: 5 }, { x: pathAtZ(-30).x, z: -30, r: 5 });
  for (const c of BANK_CUTS) rocks.push({ x: c.x - c.nx * 1.2, z: c.z - c.nz * 1.2, r: 3.5 });

  // ---------------------------------------------------------------- 見どころ（カメラは川底から 0.8〜1.4 m の高さ）
  const view = (name: string, z: number, lat: number, dy: number, aim: 'up' | 'down' | 'across', pitch: number, absY?: number): Area['views'][number] => {
    const p = pathAtZ(z);
    const x = p.x - p.tz * lat, zz = p.z + p.tx * lat;
    const y = absY ?? Math.max(grid.at(x, zz) + dy, -(riverDist(x, zz).D * 0.9));
    const yaw = aim === 'up' ? Math.atan2(-p.tx, -p.tz) : aim === 'down' ? Math.atan2(p.tx, p.tz) : Math.atan2(p.tz, -p.tx);
    return { name, x, y: Math.min(y, -0.5), z: zz, yaw, pitch };
  };
  const cut = BANK_CUTS[0];
  const cutCam = { x: cut.x - cut.nx * 4.5 - cut.tx * 5.5, z: cut.z - cut.nz * 4.5 - cut.tz * 5.5 };
  const start = { x: pathAtZ(24).x + 2, z: 24, yaw: Math.atan2(-pathAtZ(24).tx, -pathAtZ(24).tz) };
  const views: Area['views'] = [
    view('上流の瀬（玉石と砂利・バイカモ）', 24, 1, 1.0, 'up', -0.2),
    view('上流の巨石の間', 40, -2, 0.9, 'up', -0.1),
    view('中流の淵（深い）', 8, 0, 0, 'up', -0.06, -2.6),
    { name: '岸のえぐれ', x: cutCam.x, y: Math.max(grid.at(cutCam.x, cutCam.z) + 1.3, -3.4), z: cutCam.z, yaw: Math.atan2(cut.nx, cut.nz), pitch: -0.1 },
    view('倒木（下流寄り）', -36, 0, 1.1, 'across', -0.12),
    view('下流の水草帯（砂泥）', -58, 3, 1.3, 'up', -0.12),
    view('遠景（中流から上流を望む）', -20, 0, 0, 'up', -0.02, -2.3),
  ];

  return {
    id: 'river', name: '川', sub: '上流の瀬から下流の水草帯まで。流れに逆らって滝へ', group, half: 75,
    floor: (x, z) => grid.at(x, z),
    rocks,
    start,
    views,
    env: {
      // 清流：赤は水そのものが吸収、緑〜青はよく通る。見通しは上流で 15 m 以上（Tara・i1-0257 の青緑）。下流の濁りは各材質の色で足す
      sigma: [0.24, 0.06, 0.075],
      scatter: [0.02, 0.19, 0.18],
      turb: 0.022,
      sun: 1.4,
      hemi: 1.0,
      hemiColors: [0xd4e8e0, 0x5a5440],
      particles: 0.7,
    },
    grass: weed,
    push: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)),
    update: (t, _dt, cam) => {
      foam.u.uT.value = t; plunge.u.uT.value = t; weedU.value = t;
      bigS.update(cam); cobS.update(cam);
    },
  };
}

/** 石の根元に砂礫が溜まる：半径 r0〜r1 のなめらかな盛り上がり */
function mound(g: HGrid, cx: number, cz: number, r0: number, r1: number, h: number) {
  const S = g.size, n = g.N;
  const i0 = Math.floor(((cx - r1) / S + 0.5) * (n - 1)), i1 = Math.ceil(((cx + r1) / S + 0.5) * (n - 1));
  const j0 = Math.floor(((cz - r1) / S + 0.5) * (n - 1)), j1 = Math.ceil(((cz + r1) / S + 0.5) * (n - 1));
  for (let j = Math.max(0, j0); j <= Math.min(n - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(n - 1, i1); i++) {
    const x = (i / (n - 1) - 0.5) * S, z = (j / (n - 1) - 0.5) * S;
    const d = Math.hypot(x - cx, z - cz);
    if (d >= r1) continue;
    g.a[j * n + i] += h * (1 - sm(r0, r1, d)) * 0.8;
  }
}

// ---------------------------------------------------------------- 落ち葉
function buildLeaves(grid: HGrid, R: () => number): THREE.InstancedMesh {
  const g = new THREE.CircleGeometry(0.07, 8);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 1, 0.5);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
  underwater(mat, {}, 'river-leaf2');
  const centers: [number, number][] = [];
  for (let guard = 0; centers.length < 26 && guard < 8000; guard++) {
    const x = (R() - 0.5) * 140, z = (R() - 0.5) * 140;
    const r = riverDist(x, z);
    if (Math.abs(r.lat) > r.w * 0.85) continue;
    const y = grid.at(x, z);
    if (y > -1.0) continue;
    if (poolF(z) < 0.35 && R() > 0.25) continue;
    centers.push([x, z]);
  }
  const per = 9;
  const im = new THREE.InstancedMesh(g, mat, centers.length * per);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let n = 0;
  for (const [cx, cz] of centers) {
    const k = 4 + Math.floor(R() * (per - 3));
    for (let i = 0; i < k; i++) {
      const x = cx + (R() - 0.5) * 1.2, z = cz + (R() - 0.5) * 1.2;
      e.set((R() - 0.5) * 0.35, R() * 6.28, (R() - 0.5) * 0.35);
      q.setFromEuler(e);
      const s = 0.8 + R() * 0.9;
      m4.compose(new THREE.Vector3(x, grid.at(x, z) + 0.02, z), q, new THREE.Vector3(s, 1, s));
      im.setMatrixAt(n, m4);
      const b = 0.32 + R() * 0.3, o = R();
      im.setColorAt(n, o < 0.5 ? col.setRGB(b * 0.85, b * 0.52, b * 0.2) : o < 0.85 ? col.setRGB(b * 0.7, b * 0.5, b * 0.25) : col.setRGB(b * 0.75, b * 0.7, b * 0.25));
      n++;
    }
  }
  im.count = n;
  im.frustumCulled = false;
  return im;
}

// ---------------------------------------------------------------- 木材（倒木・枝・根）
function tube(parts: THREE.BufferGeometry[], a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seed: number, rough = 0.28) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, 10, Math.max(3, Math.round(len * 3)), false);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const th = Math.atan2(z, x);
    const k = 1 + fbm(th * 1.3 + seed, y * 0.8, 2, seed) * rough + Math.sin(th * 7 + y * 2) * 0.03;
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  parts.push(g);
}
function woodMaterial(key: string, silt: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  underwater(mat, {
    vertexHead: `varying vec3 vNW; varying vec2 vUV;`,
    vertexBegin: `#include <begin_vertex>\n vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz); vUV = uv;`,
    fragmentHead: `varying vec3 vNW; varying vec2 vUV;\n${GLSL_NOISE}\n${MURK_GLSL}`,
  }, key);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      float groove = 0.5 + 0.5 * sin(vUV.x * 6.283 * 9.0 + fb(vec2(vUV.x * 12.0, vWPos.y * 0.6 + vWPos.x * 0.3)) * 5.0);
      vec3 bark = mix(vec3(0.10, 0.075, 0.05), vec3(0.27, 0.19, 0.12), groove * (0.6 + 0.4 * fb(vWPos.xz * 6.0)));
      // シルトと付着物の毛羽立つ黄茶の膜（i1-0047）。上面ほど厚い
      float film = smoothstep(0.2, 0.65, fb(vWPos.xz * 2.1 + 5.0) + vNW.y * 0.3) * ${silt.toFixed(2)};
      bark = mix(bark, vec3(0.40, 0.34, 0.19) * (0.8 + 0.4 * fb(vWPos.xz * 14.0)), film);
      diffuseColor.rgb *= riverMurk(bark * 1.15);
    `);
  };
  return mat;
}
function buildLog(grid: HGrid, R: () => number): { mesh: THREE.Mesh; rocks: Area['rocks'] } {
  const parts: THREE.BufferGeometry[] = [];
  const s0 = 50, sg = -1;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const p = pathAtS(s0 + i * 1.7);
    const lat = sg * p.w * 0.5 + Math.sin(i) * 0.25;
    const x = p.x - p.tz * lat, z = p.z + p.tx * lat;
    const r = 0.22 - i * 0.012;
    pts.push(new THREE.Vector3(x, grid.at(x, z) + r * 0.55, z));
  }
  for (let i = 0; i < pts.length - 1; i++) tube(parts, pts[i], pts[i + 1], 0.22 - i * 0.012, 0.22 - (i + 1) * 0.012, 3 + i);
  // 枝（上へ・外へ）
  for (let i = 0; i < 5; i++) {
    const P = pts[1 + (i % 3)].clone();
    const a = i * 1.9 + 0.3;
    const Q = P.clone().add(new THREE.Vector3(Math.cos(a) * (0.8 + R()), 0.5 + R() * 0.6, Math.sin(a) * (0.8 + R()))).addScaledVector(new THREE.Vector3(0, 0, 0), 1);
    tube(parts, P, Q, 0.06, 0.02, 10 + i);
  }
  // 根（上流側の端から放射状に）
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1 + 0.4;
    const P = pts[0].clone().add(new THREE.Vector3(0, 0.05, 0));
    const Q = P.clone().add(new THREE.Vector3(Math.cos(a) * 1.5, 0.15 + R() * 0.3, Math.sin(a) * 1.5));
    Q.y = Math.max(Q.y, grid.at(Q.x, Q.z) + 0.1);
    tube(parts, P, Q, 0.1, 0.03, 20 + i);
  }
  // 川底に落ちた細い枝（下流・中流に少し。i2-0119 に 1 本）
  for (let i = 0, n = 0; i < 400 && n < 12; i++) {
    const x = (R() - 0.5) * 140, z = -80 + R() * 85;
    const r = riverDist(x, z);
    if (Math.abs(r.lat) > r.w * 0.8) continue;
    const a = R() * 6.28, len = 0.7 + R() * 1.1;
    const A = new THREE.Vector3(x, grid.at(x, z) + 0.03, z);
    const x2 = x + Math.cos(a) * len, z2 = z + Math.sin(a) * len;
    const B = new THREE.Vector3(x2, grid.at(x2, z2) + 0.04, z2);
    tube(parts, A, B, 0.02, 0.008, 40 + n, 0.12);
    n++;
  }
  const mesh = new THREE.Mesh(mergeGeoms(parts), woodMaterial('river-log2', 0.75));
  mesh.castShadow = true;
  const mid = pts[2];
  return { mesh, rocks: [{ x: mid.x, z: mid.z, r: 4 }] };
}

// ---------------------------------------------------------------- 岸のえぐれ
type Cut = (typeof BANK_CUTS)[number];
function buildCutBank(c: Cut, grid: HGrid, R: () => number): THREE.Group {
  const grp = new THREE.Group();
  // 張り出した土の庇（ゆがんだ半楕円体）
  const g = new THREE.SphereGeometry(1, 30, 20);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + fbm(x * 2 + c.s, z * 2 + y * 2, 3, 6) * 0.38 + fbm(x * 7, z * 7 + y * 5, 2, 9) * 0.14;
    p.setXYZ(i, x * k, y * k * (y < 0 ? 1.15 : 1), z * k);
  }
  g.computeVertexNormals();
  // x＝岸に向かう向き（outward）、z＝流れに沿う向き
  const ang = Math.atan2(c.nx, c.nz);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(c.x + c.nx * 0.5, -0.4, c.z + c.nz * 0.5),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ang, 0)),
    new THREE.Vector3(2.6, 0.7, 1.5), // 流れに沿って 2.6・高さ 0.7・岸向きに 1.5
  );
  g.applyMatrix4(m);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  underwater(mat, {
    vertexHead: `varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: `varying vec3 vNW;\n${GLSL_NOISE}\n${MURK_GLSL}`,
  }, 'river-cut');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      vec3 soil = vec3(0.16, 0.11, 0.07) * (0.35 + 1.3 * fb(vWPos.xz * 6.0 + vWPos.y * 5.0)) * (0.7 + 0.6 * fb(vWPos.xz * 18.0));
      soil = mix(soil, vec3(0.30, 0.26, 0.2) * (0.6 + 0.8 * fb(vWPos.xz * 11.0)), smoothstep(0.55, 0.8, fb(vWPos.xz * 2.2 + vWPos.y)) * 0.4);
      soil *= 0.55 + 0.45 * smoothstep(-1.6, -0.3, vWPos.y); // 庇の下ほど暗い
      diffuseColor.rgb *= riverMurk(soil);
    `);
  };
  const lip = new THREE.Mesh(g, mat);
  lip.castShadow = true;
  grp.add(lip);
  // 庇の下面から垂れる根
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const u = (R() - 0.5) * 2 * 3.0, v = (R() - 0.2) * 1.4;
    const bx = c.x + c.nx * (0.5 + v - 0.2) + c.tx * u, bz = c.z + c.nz * (0.5 + v - 0.2) + c.tz * u;
    const top = new THREE.Vector3(bx, -0.55 - R() * 0.25, bz);
    const L = 0.4 + R() * 0.95;
    const bot = top.clone().add(new THREE.Vector3((R() - 0.5) * 0.35 - c.nx * 0.2, -L, (R() - 0.5) * 0.35 - c.nz * 0.2));
    bot.y = Math.max(bot.y, grid.at(bot.x, bot.z) + 0.05);
    if (bot.y > top.y - 0.15) continue;
    tube(parts, top, bot, 0.025 + R() * 0.02, 0.004, 60 + i, 0.2);
  }
  if (parts.length) {
    const rm = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.95 });
    underwater(rm, {}, 'river-cut-root');
    grp.add(new THREE.Mesh(mergeGeoms(parts), rm));
  }
  return grp;
}

// ---------------------------------------------------------------- 瀬の白波（水面の直下の泡の層）
function buildFoam(): { mesh: THREE.Mesh; u: { uT: { value: number } } } {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, 160, 160);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const w = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const r = riverDist(x, z);
    const inside = 1 - sm(r.w * 0.85, r.w * 1.0, r.d);
    const riff = riffAt(x, z);
    w[i * 3] = inside * riff; w[i * 3 + 1] = r.tx; w[i * 3 + 2] = r.tz;
    p.setY(i, -0.07);
  }
  g.setAttribute('aF', new THREE.BufferAttribute(w, 3));
  const u = { uT: { value: 0 } };
  const mat = additiveMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 aF; varying vec3 vF; varying vec3 vP; void main(){ vF = aF; vP = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uT; varying vec3 vF; varying vec3 vP;
      ${GLSL_NOISE}
      void main(){
        vec2 fl = vF.yz; vec2 pr = vec2(-fl.y, fl.x);
        vec2 q = vec2(dot(vP.xz, fl) - uT * 0.9, dot(vP.xz, pr));
        float n = fb(vec2(q.x * 0.8, q.y * 2.6)) * fb(vec2(q.x * 2.0 + 9.0, q.y * 5.0 + 3.0) + uT * 0.3);
        float a = smoothstep(0.12, 0.38, n) * vF.x;
        float d = distance(vP, cameraPosition);
        a *= 0.5 * exp(-d * 0.04);
        gl_FragColor = vec4(vec3(0.75, 0.9, 0.9) * a, a);
      }
    `,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, u };
}

// ---------------------------------------------------------------- 滝（白い水のカーテン）と滝壺の泡
function buildPlunge(): { obj: THREE.Group; u: { uT: { value: number } } } {
  const obj = new THREE.Group();
  const u = { uT: { value: 0 } };
  // 泡：滝壺の底から立ち上り、水面で散る
  const N = 5000;
  const pos = new Float32Array(N * 3), ph = new Float32Array(N);
  const R = rng(77);
  for (let i = 0; i < N; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * 6.5;
    pos[i * 3] = FALL.x + Math.cos(a) * d; pos[i * 3 + 1] = -R() * 5; pos[i * 3 + 2] = 62.4 - Math.abs(Math.sin(a)) * d * 0.7 + 0.5;
    ph[i] = R();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(FALL.x, -2, 60), 20);
  const mat = additiveMaterial({
    uniforms: { ...u, uPx: { value: 70 } },
    vertexShader: /* glsl */ `
      attribute float aPh; uniform float uT; varying float vA;
      void main(){
        vec3 p = position;
        float rise = fract(aPh + uT * (0.12 + 0.12 * fract(aPh * 7.0)));
        float depth0 = -position.y;
        p.y = -depth0 * (1.0 - rise) * 1.0;
        p.x += sin(uT * 2.0 + aPh * 40.0) * 0.12; p.z += cos(uT * 1.7 + aPh * 33.0) * 0.12;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float size = 0.045 + 0.05 * fract(aPh * 13.0);
        gl_PointSize = clamp(size * 900.0 / max(0.5, -mv.z), 1.0, 14.0);
        vA = (0.35 + 0.5 * fract(aPh * 5.0)) * smoothstep(0.0, 0.1, rise) * (1.0 - smoothstep(0.7, 1.0, rise) * 0.0);
        vA *= smoothstep(0.0, 1.0, 1.0 - length(position.xz - vec2(${FALL.x.toFixed(1)}, 63.0)) / 7.5);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
        gl_FragColor = vec4(vec3(0.7, 0.9, 0.95) * 0.6, vA * (1.0 - d * 1.6) * 0.8); }
    `,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  obj.add(pts);
  // 水面から上の水のカーテン（スネルの窓から白く見える）
  const sheet = new THREE.PlaneGeometry(12, FALL.h + 0.4, 1, 1);
  const sm2 = additiveMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uT; varying vec2 vU;
      ${GLSL_NOISE}
      void main(){ float s = fb(vec2(vU.x * 40.0, vU.y * 3.0 + uT * 2.5)) ; float edge = smoothstep(0.0, 0.2, vU.x) * smoothstep(1.0, 0.8, vU.x);
        float a = (0.35 + 0.65 * s) * edge * 0.9; gl_FragColor = vec4(vec3(0.95, 1.0, 1.0) * a, a); }
    `,
  });
  const sheetM = new THREE.Mesh(sheet, sm2);
  sheetM.position.set(FALL.x, FALL.h / 2 + 0.15, 65.8);
  obj.add(sheetM);
  return { obj, u };
}
