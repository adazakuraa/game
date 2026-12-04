import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../utils/noise';
import type { SwimMode } from './swim';
import type { CetSpec, PinSpec, MamLayout } from './mammals';
import type { SharkSpec, SharkLayout } from './sharks';
import type { EelSpec } from './eels';
import type { OddSpec } from './oddfish';
import { buildFishParts, beakUV } from './fishParts';
import type { FishPart } from './fishParts';
import { resolveEye, buildEye, eyeNormal, eyesOff, EYE } from './eyes';
import type { EyeDef, ResolvedEye } from './eyes';
import type { FishGroupId } from './fishGroups';

/**
 * Procedural creature geometry. Every builder returns one merged, non-indexed geometry with:
 *  position, normal, uv, aBend (lateral/vertical body-wave weight), aFlap (vertical flap weight),
 *  aPulse (radial pulse weight, jellies), aGlow (bioluminescence mask), aFin (0 body / 1..1.49 fin membrane / 2 eye),
 *  aAO (baked ambient occlusion 0.55..1, 1 where a builder does not compute it).
 * Creatures face +Z, length ~1 (instance scale sets real size).
 */

const ATTRS = ['aBend', 'aFlap', 'aPulse', 'aGlow', 'aFin', 'aAO'] as const;
/** value of an attribute a part does not set: aAO (baked occlusion, PHASE8-DESIGN §5.2) is 1 = unshaded */
const ATTR_DEFAULT: Record<string, number> = { aAO: 1 };
type Part = THREE.BufferGeometry;

export function setAttr(g: Part, name: string, fn: (x: number, y: number, z: number) => number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) a[i] = fn(p.getX(i), p.getY(i), p.getZ(i));
  g.setAttribute(name, new THREE.BufferAttribute(a, 1));
  return g;
}

export function finalize(parts: Part[], uvFn?: (x: number, y: number, z: number) => [number, number]): THREE.BufferGeometry {
  const list = parts.map((g0) => {
    let g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position as THREE.BufferAttribute;
    if (uvFn || !g.attributes.uv) {
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const [u, v] = uvFn ? uvFn(p.getX(i), p.getY(i), p.getZ(i)) : [0.5, 0.5];
        uv[i * 2] = u;
        uv[i * 2 + 1] = v;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    for (const a of ATTRS) if (!g.attributes[a]) { const v = ATTR_DEFAULT[a] ?? 0; setAttr(g, a, () => v); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...ATTRS].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const out = mergeGeometries(list)!;
  out.computeBoundingSphere();
  return out;
}

/** Flat polygon in a plane. pts in (a,b); map(a,b) -> xyz. Triangulated as fan via ShapeGeometry. */
function flatPoly(pts: [number, number][], map: (a: number, b: number) => [number, number, number]): Part {
  const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ShapeGeometry(shape, 4);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = map(p.getX(i), p.getY(i));
    p.setXYZ(i, x, y, z);
  }
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

// --------------------------------------------------------------------------- fish

export type TailType = 'fork' | 'round' | 'lunate' | 'hetero' | 'flukes' | 'none' | 'truncate';

/** (109) MF-F E1：t（0 尾 … 1 吻端）と倍率 k の点列。点の間は単調ななめらかな補間（pchip）、両端の外は端の値のまま */
export type OutlinePts = [number, number][];
/** (109) MF-F E1：背（top）・腹（bot）・半幅（w）の輪郭に掛ける倍率の点列。指定がなければ今と完全に同じ */
export type FishOutline = { top?: OutlinePts; bot?: OutlinePts; w?: OutlinePts };
/**
 * (109) MF-F E3：口の形。gape＝口裂の長さ（吻端から口角まで／頭の長さ。頭の長さは体長の 0.25 とみなす）。
 * jaw＝下あごの突き出し（＋で下あごが前、−で上あごが前。0.06 体長で最大）。tube＝吻端を細い管にする長さ（全長に対する割合、0.05〜0.3）。
 * open＝わずかに開いた口（0〜1。口裂を深く・暗くする）。
 */
export type MouthSpec = { gape: number; jaw: number; tube?: number; open?: number };
/** (109) MF-F E4：尾の型。fork＝切れ込みの深さ（0 切形 … 0.6 二叉、負で中央が突き出る菱形）、upper・lower＝上下の葉の長さ（tailL に対する倍率）、shape＝穂先の形 */
export type TailSpec = { fork: number; upper: number; lower: number; shape?: 'lance' | 'emarg' | 'rhomb' };
/**
 * (109) MF-F E4：背・しりびれの輪郭。notch＝とげ部と軟条部の切れ込み（深さ 0〜1、または [位置 u, 深さ]。既定の位置は 0.5）、
 * edge＝縁の形（round 丸い・sickle 鎌形・point とがる）、ray＝糸状に伸びる鰭条（[位置 u（0 前 … 1 後）, 伸びる長さ][]）
 */
export type FinExtra = { notch?: number | [number, number]; edge?: 'round' | 'sickle' | 'point'; ray?: [number, number][] };
export type FishShape = {
  /** (109) MF-F KE：グループの記号（fishGroups.ts。buildFish は読まない＝ジオメトリには影響しない） */
  grp?: FishGroupId;
  /** (109) MF-F E1：上下別の輪郭 */
  outline?: FishOutline;
  /** (109) MF-F E3：口の形 */
  mouthSpec?: MouthSpec;
  /** (109) MF-F E4：尾の型・あぶらびれ・分かれた軟条（胸びれの下の遊離した鰭条の数） */
  tailSpec?: TailSpec;
  adipose?: boolean;
  freeRays?: number;
  H: number;
  W: number;
  peak?: number;
  nose?: number;
  ped?: number;
  belly?: number;
  tail: TailType;
  tailH?: number;
  tailL?: number;
  dorsal?: ({ a: number; b: number; h: number; jag?: number; sweep?: number } & FinExtra)[];
  anal?: ({ a: number; b: number; h: number } & FinExtra)[];
  /** kind＝胸びれの型（fan 既定・sickle 鎌・wing 翼・round 丸）、y＝付け根の高さ（背の高さに対する比。既定 −0.25、大きいほど高い）(109) MF-F E4 */
  pect?: { t: number; len: number; wid: number; down: number; out?: number; kind?: 'fan' | 'sickle' | 'wing' | 'round'; y?: number };
  pelvic?: boolean;
  filament?: number;
  ceph?: number;
  lure?: boolean;
  eyes?: number; // eye radius relative to H（MF-E：eye の at・d を書かない種の位置・大きさの元。書けば eye が優先）
  eyeT?: number;
  /** (109) MF-E：目の位置・大きさ・向き・瞳孔の型（life/eyes.ts の EyeSpec の一部）。グループの既定 → プラン → 種の順に欄ごとに重なる */
  eye?: EyeDef;
  bendY?: boolean;
  /** lateral width multiplier at the head (broad-headed sharks, whale shark) */
  headW?: number;
  /** raises the dorsal profile over the forehead / nape (wrasses, jacks, parrotfish) */
  hump?: number;
  rings?: number;
  segs?: number;
  /** 泳ぎ方の型（PHASE8-DESIGN §4.2）。省略時は swimModeOf() が kind・体型・名前から決める */
  swimMode?: SwimMode;
  // ---- 生成モデル v2（PHASE8-DESIGN §3）。すべて省略可、省略時は体型ごとの既定値（species2.ts の B）か下の既定
  /** 最大幅の位置（t：0 尾 … 1 吻端）。既定 0.65 */
  wPeak?: number;
  /** 尾柄の幅（最大幅に対する比）。既定 min(0.3, ped) */
  pedW?: number;
  /** 断面のかど（スーパー楕円の指数）。2＝楕円、2.4〜2.8＝体側が平ら（側扁）。既定 2 */
  xs?: number;
  /** 断面の上半分・下半分の指数（既定 xsTop = max(1.8, xs − 0.3)：背は少し稜、xsBot = xs：腹は丸い） */
  xsTop?: number;
  xsBot?: number;
  /** 尾柄の横の隆起（マグロ・アジ、0〜0.3） */
  keel?: number;
  /** 口の位置：端位・上向き・下向き（既定 'term'） */
  mouth?: 'term' | 'sup' | 'inf';
  /** (123) 'sup' の持ち上がりの倍率（既定 1。オニカマスの突き出た下あご＝反った吻に使う） */
  mouthLift?: number;
  /** 鱗の列数（体長 1 あたり）。0 で鱗の凹凸なし。既定 48 */
  scaleN?: number;
  /** ひげの対の数（コイ・ナマズなど、Phase 9 S5）。口の両わきの細い板。L1 では省く */
  barbels?: number;
  /** 海生哺乳類の専用の体（mammals.ts）。指定があれば buildFish ではなく buildCetacean / buildPinniped で作る（F12a） */
  cet?: CetSpec;
  pin?: PinSpec;
  /** サメの専用の体（sharks.ts）。指定があれば buildFish ではなく buildShark で作る（F12b） */
  shark?: SharkSpec;
  /** ウツボ・ウナギ・ウミヘビ・リボン型の専用の体（eels.ts）。指定があれば buildFish ではなく buildEel で作る（M-3） */
  eel?: EelSpec;
  /** 特別な形の魚（タツノオトシゴ・ヨウジウオ・ヤガラ・フグ・ハコフグ・アンコウ。oddfish.ts）。指定があれば buildFish ではなく buildOdd で作る（M-6） */
  odd?: OddSpec;
  /** (123) 種の目印の部品（吻の剣・角・舵びれ・唇・くちばし・小離鰭。fishParts.ts）。省略時は部品なし */
  parts?: FishPart[];
};

/** One fin's grid in the texture's side view (z, y), for painting its margin and soft rays (§3.4). */
export type FinTrace = { root: [number, number][]; edge: [number, number][] };
export type FishLayout = {
  zMin: number; zMax: number; yMax: number; env: (t: number) => number; top: (t: number) => number; shape: FishShape;
  /** vertical offset of the body centre line (the mouth shifts the snout up or down, §3.3) */
  mid?: (t: number) => number;
  /** generated model v2 (§3): the painter adds the gill line, soft edges, lateral line, fin margins and rays */
  v2?: boolean;
  /** fins in the side view (v2) */
  fins?: FinTrace[];
  /** gill cover edge (t) and mouth line height at the snout (model y) */
  gillT?: number;
  mouthY?: number;
  /** 海生哺乳類の専用の体：目・口・噴気孔の位置と、ひれ用の色見本の位置（mammals.ts） */
  mam?: MamLayout;
  /** サメの専用の体：鰓孔・ひれの帯・背びれの位置（sharks.ts、paint.ts の paintSharkExtras が使う） */
  shk?: SharkLayout;
  /** ウツボ型などの専用の体：口の裂け目・歯の位置（eels.ts、paint.ts ではなく eels.ts の paintEelExtras が使う） */
  eel?: { spec: EelSpec; mouthY: number; gapeT: number; teeth: boolean };
  /** 特別な形の魚：長さ 1 へそろえる一様な変換（L1 は L0 と同じ変換を使う。oddfish.ts） */
  odd?: { sc: number; dz: number };
  /** (109) MF-E：目の中心（t：体の長さ方向、y：高さ）・角膜の最大の半径 a（体長 = 1 の長さ）・瞳孔の型。paint.ts の `eye()` が同じ場所に描く */
  eye?: { t: number; y: number; a: number; pupil: 'round' | 'notch' | 'slit' };
  /** (109) MF-F E3：口裂の長さ（体長 = 1 に対する長さ）と開き（paint.ts の口の線が使う）。指定のない種は undefined */
  mouthLen?: number;
  mouthOpen?: number;
};

/**
 * (109) MF-F E1：点列 [t, k] をなめらかに（単調な 3 次エルミート＝Fritsch–Carlson の pchip）補間する関数。両端の外は端の値。
 * 倍率は 0.02 以上に切る（輪郭が潰れて法線が壊れないように）。
 */
export function pchip(pts: OutlinePts): (t: number) => number {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  const n = p.length;
  if (n === 0) return () => 1;
  if (n === 1) return () => Math.max(0.02, p[0][1]);
  const h: number[] = [], dl: number[] = [];
  for (let i = 0; i < n - 1; i++) { h.push(Math.max(1e-6, p[i + 1][0] - p[i][0])); dl.push((p[i + 1][1] - p[i][1]) / h[i]); }
  const m: number[] = new Array(n).fill(0);
  m[0] = dl[0]; m[n - 1] = dl[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = dl[i - 1] * dl[i] <= 0 ? 0 : (2 * dl[i - 1] * dl[i]) / (dl[i - 1] + dl[i]);
  for (let i = 0; i < n - 1; i++) {
    if (dl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / dl[i], b = m[i + 1] / dl[i], r = a * a + b * b;
    if (r > 9) { const k = 3 / Math.sqrt(r); m[i] = k * a * dl[i]; m[i + 1] = k * b * dl[i]; }
  }
  return (t: number) => {
    if (t <= p[0][0]) return Math.max(0.02, p[0][1]);
    if (t >= p[n - 1][0]) return Math.max(0.02, p[n - 1][1]);
    let i = 0;
    while (i < n - 2 && t > p[i + 1][0]) i++;
    const u = (t - p[i][0]) / h[i], u2 = u * u, u3 = u2 * u;
    const v = (2 * u3 - 3 * u2 + 1) * p[i][1] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * p[i + 1][1] + (u3 - u2) * h[i] * m[i + 1];
    return Math.max(0.02, v);
  };
}

/** (109) MF-F E3：口裂の長さ gape の基準にする頭の長さ（体長に対する割合） */
const HEAD_LEN = 0.25;
/** (109) MF-F E3：下あご（−で上あご）の突き出しの最大（体長に対する割合。jaw = ±1） */
const JAW_MAX = 0.06;
const smooth01 = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

/** Dorsal-profile multiplier for FishShape.hump (1 = symmetric). */
export function fishTop(s: FishShape): (t: number) => number {
  const h = s.hump ?? 0;
  if (!h) return () => 1;
  return (t: number) => 1 + h * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.38) / 0.58))), 1.4);
}

export function fishEnvelope(s: FishShape) {
  const peak = s.peak ?? 0.62;
  const nose = s.nose ?? 0.4;
  const ped = s.ped ?? 0.1;
  return (t: number) => {
    if (t <= peak) {
      const u = t / peak;
      return ped + (1 - ped) * Math.pow(Math.sin((u * Math.PI) / 2), 1.25);
    }
    const u = (t - peak) / (1 - peak);
    return Math.pow(Math.max(0, 1 - Math.pow(u, 2 + nose * 4)), 0.5 + 0.35 * (1 - nose));
  };
}

/** §3.1: lateral (width) envelope, its own peak and a peduncle that narrows quickly to pedW. */
export function fishWidthEnvelope(s: FishShape) {
  const wPeak = s.wPeak ?? 0.65;
  const nose = s.nose ?? 0.4;
  const pedW = s.pedW ?? Math.min(0.3, s.ped ?? 0.1);
  return (t: number) => {
    if (t <= wPeak) {
      const u = t / wPeak;
      return pedW + (1 - pedW) * (1 - Math.pow(1 - u, 1.8));
    }
    const u = (t - wPeak) / (1 - wPeak);
    return Math.pow(Math.max(0, 1 - Math.pow(u, 2 + nose * 4)), 0.5 + 0.35 * (1 - nose));
  };
}

/** Mouth offset of the body centre line (§3.3): only the last 10 % of the length (the snout) moves. */
export function fishMid(s: FishShape): (t: number) => number {
  const k = s.mouth === 'sup' ? 0.22 * (s.mouthLift ?? 1) : s.mouth === 'inf' ? -0.22 : 0;
  if (!k) return () => 0;
  return (t: number) => {
    const q = Math.max(0, (t - 0.9) / 0.1);
    return k * (s.H / 2) * q * q;
  };
}

export const spow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

/** Polyline resampled by arc length to n + 1 points. */
export function resample(pts: [number, number][], n: number): [number, number][] {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = L[L.length - 1] || 1;
  const out: [number, number][] = [];
  let j = 1;
  for (let k = 0; k <= n; k++) {
    const d = (k / n) * tot;
    while (j < pts.length - 1 && L[j] < d) j++;
    const f = Math.min(1, Math.max(0, (d - L[j - 1]) / ((L[j] - L[j - 1]) || 1)));
    out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f]);
  }
  return out;
}

/** Quadratic Bézier from p0 to p2 through control c, as n segments (p0 excluded). */
export function bez(p0: [number, number], c: [number, number], p2: [number, number], n = 6): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 1; k <= n; k++) {
    const t = k / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
    out.push([a * p0[0] + b * c[0] + d * p2[0], a * p0[1] + b * c[1] + d * p2[1]]);
  }
  return out;
}

export type FinSpec = {
  root: [number, number][]; // cols + 1 points on the attached line, in the fin plane (a, b)
  edge: [number, number][]; // cols + 1 points on the outer edge
  rows: number;
  map: (a: number, b: number) => [number, number, number];
  /** half thickness at the root for each column (0: one sheet, drawn double-sided) */
  half?: (u: number) => number;
  axis?: 'x' | 'y';
  /** pectoral rowing: aFlap = flap × (0 at the root .. 1 at the edge); its sign marks the side */
  flap?: number;
};

/**
 * §3.2: a fin as a grid between the attached root line and the outer edge (rows from root to edge, one column per
 * edge point), so it bends smoothly with the swim wave and turns paler towards the margin. With a root thickness the
 * fin is two sheets pushed apart (thick at the root, paper-thin at the margin), as the old flat fins were.
 */
export function finGrid(f: FinSpec): Part {
  const cols = f.root.length - 1, rows = f.rows;
  const sheets = f.half ? 2 : 1;
  const nv = (rows + 1) * (cols + 1);
  const pos = new Float32Array(nv * sheets * 3);
  const fin = new Float32Array(nv * sheets);
  const flap = new Float32Array(nv * sheets);
  const ao = new Float32Array(nv * sheets);
  const idx: number[] = [];
  for (let sh = 0; sh < sheets; sh++) {
    const sg = sh === 0 ? 1 : -1;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const hr = f.half ? f.half(u) : 0;
      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        const a = f.root[i][0] + (f.edge[i][0] - f.root[i][0]) * v;
        const b = f.root[i][1] + (f.edge[i][1] - f.root[i][1]) * v;
        const [x, y, z] = f.map(a, b);
        const t = hr * Math.pow(1 - v, 1.6) * sg;
        const k = sh * nv + i * (rows + 1) + r;
        pos[k * 3] = f.axis === 'y' ? x : x + t;
        pos[k * 3 + 1] = f.axis === 'y' ? y + t : y;
        pos[k * 3 + 2] = z;
        fin[k] = 1 + 0.49 * v;
        flap[k] = (f.flap ?? 0) * v;
        ao[k] = 0.7 + 0.3 * v;
      }
    }
    for (let i = 0; i < cols; i++)
      for (let r = 0; r < rows; r++) {
        const a = sh * nv + i * (rows + 1) + r, b = a + rows + 1;
        if (sh === 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aFin', new THREE.BufferAttribute(fin, 1));
  g.setAttribute('aFlap', new THREE.BufferAttribute(flap, 1));
  g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Level of detail for buildFish: 0 = L0 (near), 1 = L1 (middle distance, PHASE8-DESIGN §1.1). */
export type FishDetail = 0 | 1;
/** Fin grid density; buildGeometry lowers it (then the body rings) when a species is over its triangle budget. */
export type FishBuildOpts = { detail?: FishDetail; v2?: boolean; finK?: number; /** 体長 0.4m 未満（目の分割を粗くする） */ small?: boolean };

/**
 * Procedural fish. v2 (PHASE8-DESIGN §3): super-ellipse cross-section with its own width envelope (narrow peduncle,
 * keel), mouth position, fins as grids with curved outlines, eyes as embedded caps, baked occlusion (aAO).
 * Without `v2` (sea mammals, penguins: kept as they were) the cross-section and fin outlines are the old ones.
 * The side silhouette (height envelope) is the same in both, so the painted side-projection textures still fit.
 */
export function buildFish(s: FishShape, o: FishBuildOpts = {}): { geo: THREE.BufferGeometry; layout: FishLayout } {
  const detail = o.detail ?? 0;
  const v2 = !!o.v2;
  const finK = o.finK ?? 1;
  // ---- (109) MF-F：E1 上下別の輪郭・E3 口の形（筒・あご）。指定のない種は下の関数がすべて今の式のまま（倍率 1）
  const ms = v2 ? s.mouthSpec : undefined;
  const tubeLen = ms?.tube ? Math.min(0.3, Math.max(0.05, ms.tube)) : 0;
  const tubeT1 = 1 - tubeLen;
  /** 吻端から tubeLen の間を、細い一定の太さの管にして先を丸める（体の長さは変えず、全長の中に管を収める） */
  const tubeBlend = (f: (t: number) => number) => (!tubeLen ? f : (t: number) => {
    if (t <= tubeT1) return f(t);
    const u = (t - tubeT1) / tubeLen, m = smooth01(u / 0.4);
    return f(t) * (1 - m) + 0.3 * f(tubeT1) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 6))) * m;
  });
  const env = tubeBlend(fishEnvelope(s));
  const topK = fishTop(s);
  const oT = v2 && s.outline?.top?.length ? pchip(s.outline.top) : null;
  const oB = v2 && s.outline?.bot?.length ? pchip(s.outline.bot) : null;
  const oW = v2 && s.outline?.w?.length ? pchip(s.outline.w) : null;
  const kT = oT ?? (() => 1);
  const kB = oB ?? (() => 1);
  // 下あごの突き出し（jaw > 0）は上の輪郭の終わりを手前へ、上あご（jaw < 0）は下の輪郭の終わりを手前へ寄せる（吻の先の位置は全長 = 1 のまま）
  const jawShift = (t: number) => Math.min(1, t + Math.abs(ms?.jaw ?? 0) * JAW_MAX * smooth01((t - 0.88) / 0.12));
  const envU = (ms?.jaw ?? 0) > 0 ? (t: number) => env(jawShift(t)) : env;
  const envL = (ms?.jaw ?? 0) < 0 ? (t: number) => env(jawShift(t)) : env;
  const wEnvBase = v2 ? tubeBlend(fishWidthEnvelope(s)) : env;
  const wEnv = oW ? (t: number) => wEnvBase(t) * oW(t) : wEnvBase;
  const mouthT0 = ms ? 1 - Math.min(1, Math.max(0.02, ms.gape)) * HEAD_LEN : 1;
  const outlined = !!(oT || oB || ms);
  const mid = v2 ? fishMid(s) : () => 0;
  const R = Math.max(3, s.rings ?? 14);
  const S = Math.max(4, s.segs ?? 22);
  const H = s.H, W = s.W;
  const belly = s.belly ?? 0.08;
  const xs = v2 ? s.xs ?? 2 : 2;
  const eT = 2 / (v2 ? s.xsTop ?? Math.max(1.8, xs - 0.3) : 2);
  const eB = 2 / (v2 ? s.xsBot ?? xs : 2);
  const keel = v2 ? s.keel ?? 0 : 0;
  const parts: Part[] = [];
  const bendW = (z: number) => Math.pow(Math.min(1, Math.max(0, (0.5 - z) / 1.0)), 1.6) * 0.95 + 0.05;
  const hwAt = (t: number) => (s.headW ? 1 + (s.headW - 1) * Math.min(1, Math.max(0, (t - 0.55) / 0.35)) ** 2 : 1);
  const topAt = (t: number) => (H / 2) * envU(t) * topK(t) * kT(t);
  const botAt = (t: number) => (H / 2) * envL(t) * kB(t);
  // mouth line (§3.3): a little below the centre for a terminal mouth, near the top / bottom for upturned / underslung
  const mouthK = s.mouth === 'sup' ? 0.45 : s.mouth === 'inf' ? -0.6 : -0.15;
  const mouthY = (t: number) => mid(t) + mouthK * botAt(t);

  // ---- body tube
  const pos: number[] = [];
  const aoB: number[] = [];
  const idx: number[] = [];
  const pt = s.pect?.t ?? 0.7;
  for (let i = 0; i <= S; i++) {
    const t = i / S;
    const z = t - 0.5;
    const eU = envU(t), eL = envL(t);
    const we = wEnv(t) * hwAt(t);
    const m = mid(t);
    for (let j = 0; j <= R; j++) {
      const a = (j / R) * Math.PI * 2;
      const cy = Math.cos(a);
      const sy = Math.sin(a);
      const ce = spow(cy, cy > 0 ? eT : eB);
      const se = spow(sy, cy > 0 ? eT : eB);
      const y = (H / 2) * (cy > 0 ? eU : eL) * ce * (cy > 0 ? topK(t) * kT(t) : kB(t)) - (cy < 0 ? belly * H * eL * -cy * 0.4 * kB(t) : 0) + m;
      let x = (W / 2) * we * se * (1 - (v2 ? 0.1 : 0.15) * cy);
      if (keel) x += Math.sign(sy) * keel * (W / 2) * Math.exp(-((cy / 0.3) ** 2)) * Math.max(0, 1 - t / 0.22);
      if (v2 && !ms && t > 0.92) x *= 1 - 0.3 * Math.exp(-(((y - mouthY(t)) / Math.max(0.004, 0.035 * H)) ** 2)) * Math.min(1, (t - 0.92) / 0.06);
      else if (ms && !tubeLen && t > mouthT0) {
        // (E3) 口裂：吻端から口角（mouthT0）まで、口の高さに浅い溝（頂点の押し込み）。open で深く・太く
        const op = Math.min(1, Math.max(0, ms.open ?? 0));
        x *= 1 - (0.3 + 0.25 * op) * Math.exp(-(((y - mouthY(t)) / Math.max(0.004, 0.035 * H * (1 + 0.6 * op))) ** 2)) * Math.min(1, (t - mouthT0) / Math.max(0.04, (1 - mouthT0) * 0.6));
      }
      pos.push(x, y, z);
      // §5.2 baked occlusion: the underside, and the flank under the pectoral fin
      const under = Math.max(0, -cy);
      aoB.push(Math.max(0.55, 1 - 0.3 * Math.pow(under, 1.3) - 0.14 * Math.exp(-(((t - pt + 0.04) / 0.07) ** 2)) * Math.max(0, -cy + 0.3)));
    }
  }
  for (let i = 0; i < S; i++)
    for (let j = 0; j < R; j++) {
      const a = i * (R + 1) + j, b = a + R + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('aAO', new THREE.Float32BufferAttribute(aoB, 1));
  body.setIndex(idx);
  body.computeVertexNormals();
  {
    // the seam along the back (j = 0 and j = R are separate vertices): share their normals so no line shows
    const n = body.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= S; i++) {
      const a = i * (R + 1), b = a + R;
      const nx = n.getX(a) + n.getX(b), ny = n.getY(a) + n.getY(b), nz = n.getZ(a) + n.getZ(b);
      const l = Math.hypot(nx, ny, nz) || 1;
      n.setXYZ(a, nx / l, ny / l, nz / l);
      n.setXYZ(b, nx / l, ny / l, nz / l);
    }
  }
  parts.push(body);
  {
    // close the open tube at the peduncle (seen from behind, past a thin or missing caudal fin): own vertices,
    // so the tube's normals there are not bent backwards
    const cp: number[] = [];
    const cy0 = oT || oB ? mid(0) + (topAt(0) - botAt(0)) / 2 : mid(0) + ((H / 2) * env(0) * (topK(0) - 1)) / 2;
    for (let j = 0; j < R; j++) cp.push(0, cy0, -0.5, pos[(j + 1) * 3], pos[(j + 1) * 3 + 1], -0.5, pos[j * 3], pos[j * 3 + 1], -0.5);
    const cap = new THREE.BufferGeometry();
    cap.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    cap.setAttribute('normal', new THREE.Float32BufferAttribute(cp.map((_, k) => (k % 3 === 2 ? -1 : 0)), 3));
    setAttr(cap, 'aFin', () => 0);
    setAttr(cap, 'aAO', () => 0.8);
    parts.push(cap);
  }

  /** half width of the body surface at height y (relative to the centre line) at t */
  const surfX = (t: number, y: number) => {
    const ym = y - mid(t);
    const top = ym >= 0;
    const b = top ? topAt(t) : botAt(t) * (1 + belly * 0.4);
    const c = Math.min(1, Math.abs(ym) / Math.max(1e-4, b));
    const ex = top ? eT : eB;
    const cc = Math.pow(c, 1 / ex);
    const ss = Math.sqrt(Math.max(0, 1 - cc * cc));
    return (W / 2) * wEnv(t) * hwAt(t) * Math.pow(ss, ex) * (1 - (v2 ? 0.1 : 0.15) * (top ? cc : -cc));
  };

  const fins: FinTrace[] = [];
  const rowsMain = detail ? 2 : 4;
  const colsOf = (n: number) => Math.max(detail ? 2 : 3, Math.round(n * (detail ? 0.45 : 1) * finK));

  // ---- caudal fin
  const z0 = -0.5;
  const tl = s.tailL ?? 0.22;
  const th = s.tailH ?? H * 1.1;
  const pedH = Math.max(0.02, topAt(0.02));
  const vert = (a: number, b: number): [number, number, number] => [0, b + mid(0), a];
  if (s.tail !== 'none') {
    const rz = z0 + 0.03;
    let edge: [number, number][];
    const T: [number, number] = [rz, pedH], Bm: [number, number] = [rz, -pedH];
    const mirror = (p: [number, number][]) => p.map(([a, b]) => [a, -b] as [number, number]).reverse();
    if (!v2 || s.tail === 'flukes') {
      // old polygon outlines (kept as they were for the animals that are not on the v2 model)
      const old: Record<string, [number, number][]> = {
        fork: [[z0 - tl, th / 2], [z0 - tl * 0.78, th / 2 - 0.02], [z0 - tl * 0.42, 0], [z0 - tl * 0.78, -th / 2 + 0.02], [z0 - tl, -th / 2]],
        lunate: [[z0 - tl * 0.75, th / 2], [z0 - tl, th / 2 + 0.01], [z0 - tl * 0.35, 0], [z0 - tl, -th / 2 - 0.01], [z0 - tl * 0.75, -th / 2]],
        truncate: [[z0 - tl, th / 2], [z0 - tl * 1.05, 0], [z0 - tl, -th / 2]],
        hetero: [[z0 - tl, th * 0.62], [z0 - tl * 0.86, th * 0.52], [z0 - tl * 0.32, -0.01], [z0 - tl * 0.5, -th * 0.33], [z0 - tl * 0.38, -th * 0.33]],
        flukes: [[th / 2, z0 - tl * 0.8], [th / 2 - 0.02, z0 - tl], [0, z0 - tl * 0.55], [-th / 2 + 0.02, z0 - tl], [-th / 2, z0 - tl * 0.8]],
      };
      if (s.tail === 'round') {
        edge = [];
        for (let k = 0; k <= 8; k++) { const a = Math.PI / 2 - (k / 8) * Math.PI; edge.push([z0 - tl * (0.55 + 0.45 * Math.cos(a)), (th / 2) * Math.sin(a)]); }
      } else edge = old[s.tail];
      if (s.tail === 'flukes') edge = [[0.04, z0 + 0.04], ...edge, [-0.04, z0 + 0.04]];
      else edge = [T, ...edge, Bm];
    } else {
      // §3.2: curved outlines (bowed lobes, a thin-tipped crescent, gently rounded margins)
      const tip: [number, number] = [z0 - tl, th / 2];
      if (s.tailSpec) {
        // (E4) 尾の型：切れ込みの深さ・上下の葉の長さ・穂先形（今の 7 つの型の上に重ねる。曲線は他の型と同じベジエ）
        const ts = s.tailSpec, shp = ts.shape ?? 'emarg';
        const up = Math.max(0.2, ts.upper), lo = Math.max(0.2, ts.lower);
        const nf = ts.fork >= 0 ? Math.min(1 - ts.fork, up, lo) : 1 - ts.fork;
        const cb = shp === 'lance' ? [0.3, 0.19, 0.15] : shp === 'rhomb' ? [0.55, 0.6, 0.25] : [0.45, 0.345, 0.1];
        const uT: [number, number] = [z0 - tl * up, th / 2], lT: [number, number] = [z0 - tl * lo, -th / 2], N: [number, number] = [z0 - tl * nf, 0];
        edge = [T, ...bez(T, [z0 - tl * up * cb[0], th * 0.5], uT), ...bez(uT, [z0 - tl * (nf + (up - nf) * cb[1]), th * cb[2]], N),
          ...bez(N, [z0 - tl * (nf + (lo - nf) * cb[1]), -th * cb[2]], lT), ...bez(lT, [z0 - tl * lo * cb[0], -th * 0.5], Bm)];
      } else switch (s.tail) {
        case 'fork': {
          const notch: [number, number] = [z0 - tl * 0.42, 0];
          const up = [T, ...bez(T, [z0 - tl * 0.45, th * 0.5], tip), ...bez(tip, [z0 - tl * 0.62, th * 0.1], notch)];
          edge = [...up, ...mirror(up).slice(1)];
          break;
        }
        case 'lunate': {
          const tp: [number, number] = [z0 - tl, th / 2 + 0.01];
          const c: [number, number] = [z0 - tl * 0.38, 0];
          const up = [T, ...bez(T, [z0 - tl * 0.3, th * 0.5], tp), ...bez(tp, [z0 - tl * 0.5, th * 0.15], c)];
          edge = [...up, ...mirror(up).slice(1)];
          break;
        }
        case 'round': {
          edge = [T];
          for (let k = 0; k <= 16; k++) { const a = Math.PI / 2 - (k / 16) * Math.PI; edge.push([z0 - tl * (0.55 + 0.45 * Math.cos(a)), (th / 2) * Math.sin(a)]); }
          edge.push(Bm);
          break;
        }
        case 'truncate': {
          const up = [T, ...bez(T, [z0 - tl * 0.5, th * 0.5], tip), ...bez(tip, [z0 - tl * 1.06, th * 0.2], [z0 - tl * 1.04, 0], 4)];
          edge = [...up, ...mirror(up).slice(1)];
          break;
        }
        default: {
          // hetero (sharks): long upper lobe, small lower lobe
          const up: [number, number] = [z0 - tl, th * 0.62];
          const lo: [number, number] = [z0 - tl * 0.5, -th * 0.33];
          edge = [T, ...bez(T, [z0 - tl * 0.5, th * 0.5], up), ...bez(up, [z0 - tl * 0.85, th * 0.3], [z0 - tl * 0.32, -0.01]), ...bez([z0 - tl * 0.32, -0.01], [z0 - tl * 0.48, -th * 0.12], lo, 3), ...bez(lo, [z0 - tl * 0.15, -th * 0.25], Bm, 3)];
        }
      }
    }
    const cols = colsOf(s.tail === 'round' ? 11 : 8);
    const e = resample(edge, cols);
    if (s.tail === 'flukes') {
      const r0: [number, number] = [0.04, z0 + 0.04], r1: [number, number] = [-0.04, z0 + 0.04];
      const root = e.map((_, k) => [r0[0] + (r1[0] - r0[0]) * (k / cols), r0[1]] as [number, number]);
      parts.push(finGrid({ root, edge: e, rows: rowsMain, map: (a, b) => [a, mid(0), b], half: () => H * 0.05, axis: 'y' }));
    } else {
      const root = e.map((_, k) => [rz, pedH - 2 * pedH * (k / cols)] as [number, number]);
      const rootT = (W / 2) * wEnv(0.03) * 0.85;
      parts.push(finGrid({ root, edge: e, rows: rowsMain, map: vert, half: () => rootT }));
      fins.push({ root: root.map(([a, b]) => [a, b + mid(0)]), edge: e.map(([a, b]) => [a, b + mid(0)]) });
    }
  }

  // ---- dorsal / anal fins
  const strip = (a: number, b: number, h: number, top: boolean, jag = 0, sweep0 = 0.3, ex?: FinExtra) => {
    const rays = v2 ? ex?.ray : undefined;
    const edgeK = v2 ? ex?.edge : undefined;
    const nt = v2 ? ex?.notch : undefined;
    const [nu, nd] = Array.isArray(nt) ? nt : [0.5, nt ?? 0];
    const sweep = edgeK === 'sickle' ? Math.max(sweep0, 0.8) : sweep0;
    let n = jag > 0 && v2 && !detail ? Math.max(colsOf((b - a) / 0.06), Math.round(12 * finK)) : colsOf((b - a) / 0.06);
    if (rays?.length && !detail) n = Math.max(n, Math.round(14 * finK));
    // spines: one every two columns, so the dips between them are always resolved
    const nsp = Math.max(2, Math.floor(n / 2));
    const root: [number, number][] = [], edge: [number, number][] = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const t = a + (b - a) * u;
      const y0 = (top ? topAt(t) : -botAt(t)) * 0.9;
      const prof0 = b - a < 0.25 ? Math.sin(u * Math.PI) : Math.sin(Math.pow(u, 0.7) * Math.PI) * 0.75 + 0.25;
      // (E4) 縁の形：丸い（先がふくらむ）・鎌形（前が高く後ろへ流れる）・とがる（三角）
      const prof = !edgeK ? prof0 : edgeK === 'round' ? Math.pow(Math.sin(u * Math.PI), 0.55) : edgeK === 'sickle' ? Math.sin(Math.pow(u, 0.55) * Math.PI) : u < 0.3 ? u / 0.3 : (1 - u) / 0.7;
      // (E4) とげ部と軟条部の切れ込み（高さを谷にする）と、糸状に伸びる鰭条（細い山を足す）
      const nk = nd ? 1 - Math.min(1, Math.max(0, nd)) * Math.exp(-(((u - nu) / 0.07) ** 2)) : 1;
      let rayAdd = 0;
      if (rays) for (const [ru, rl] of rays) rayAdd += rl * Math.max(0, 1 - Math.abs(u - ru) * n);
      // spiny fins: the membrane dips between the spine tips (v2), the old ones alternated the height
      const jj = jag <= 0 ? 1 : v2 ? 1 - jag * 0.8 * Math.pow(Math.abs(Math.sin(Math.PI * nsp * u)), 0.7) : k % 2 === 0 ? 1 : 1 - jag;
      const hh = Math.max(0.002, h * prof * jj * nk + rayAdd);
      root.push([t - 0.5, y0 + mid(t)]);
      edge.push([t - 0.5 - sweep * hh, y0 + hh * (top ? 1 : -1) + mid(t)]);
    }
    parts.push(finGrid({ root, edge, rows: detail ? 2 : 3, map: (p, q) => [0, q, p], half: (u) => (W / 2) * wEnv(a + (b - a) * u) * 0.3 }));
    fins.push({ root, edge });
  };
  for (const d of s.dorsal ?? []) strip(d.a, d.b, d.h, true, d.jag ?? 0, d.sweep ?? 0.3, d);
  for (const d of s.anal ?? []) strip(d.a, d.b, d.h, false, 0, 0.3, d);
  // (E4) あぶらびれ：背の後ろ（尾柄の手前）の小さな脂ひれ。ひれの格子 1 枚
  if (v2 && s.adipose) strip(0.14, 0.2, 0.045, true, 0, 0.5);

  if (s.filament && !detail) {
    const d = (s.dorsal ?? [{ a: 0.3, b: 0.6, h: 0.3 }])[0];
    const tz = (d.a + d.b) / 2 - 0.5;
    const ty = topAt((d.a + d.b) / 2) + d.h + mid((d.a + d.b) / 2);
    parts.push(flatPoly([[tz - 0.02, ty - 0.1], [tz - s.filament * 0.9, ty + s.filament * 0.25], [tz - s.filament, ty + s.filament * 0.2], [tz + 0.03, ty - 0.1]], vert));
  }

  // ---- pectoral fins: a fan (narrow root, round tip) that rows about its root (aFlap, §3.2 / §4.2)
  if (s.pect) {
    const p = s.pect;
    const zt = p.t - 0.5;
    const yb = topAt(p.t) * (p.y ?? -0.25) + mid(p.t);
    const out = p.out ?? 0.6;
    const L = p.len, Wd = p.wid;
    // (E4) 胸びれの型：鎌（細長くとがる）・翼（長く幅広）・丸（うちわ形）。fan（既定）は今の形
    const kindOutline: [number, number][] | null = !v2 || !p.kind || p.kind === 'fan' ? null
      : p.kind === 'sickle' ? [[0, 0], ...bez([0, 0], [L * 0.55, -Wd * 0.02], [L, -Wd * 0.3], 5), ...bez([L, -Wd * 0.3], [L * 0.45, -Wd * 0.5], [0.012, -Wd * 0.5], 4)]
      : p.kind === 'wing' ? [[0, 0], ...bez([0, 0], [L * 0.6, 0], [L, -Wd * 0.45], 5), ...bez([L, -Wd * 0.45], [L * 0.7, -Wd * 1.35], [0.02, -Wd * 0.9], 5)]
      : [[0, 0], ...bez([0, 0], [L * 0.9, 0], [L, -Wd * 0.5], 4), ...bez([L, -Wd * 0.5], [L, -Wd * 1.1], [L * 0.5, -Wd * 1.1], 4), ...bez([L * 0.5, -Wd * 1.1], [L * 0.1, -Wd * 1.0], [0.015, -Wd * 0.5], 3)];
    const outline: [number, number][] = kindOutline ? kindOutline : v2
      ? [[0, 0], ...bez([0, 0], [L * out * 0.7, -Wd * 0.05], [L * 0.92, -Wd * 0.4], 4), ...bez([L * 0.92, -Wd * 0.4], [L * 1.05, -Wd * 0.85], [L * 0.7, -Wd * 1.05], 4), ...bez([L * 0.7, -Wd * 1.05], [L * 0.3, -Wd * 1.0], [0.015, -Wd * 0.45], 3)]
      : [[0, 0], [L * out, -Wd * 0.4], [L, -Wd * 0.9], [L * 0.8, -Wd * 1.1], [0.02, -Wd * 0.5]];
    const cols = colsOf(5);
    const e = resample(outline, cols);
    const rEnd = outline[outline.length - 1];
    const root = e.map((_, k) => [(rEnd[0] * k) / cols, (rEnd[1] * k) / cols] as [number, number]);
    for (const side of [-1, 1]) {
      const xb = (v2 ? surfX(p.t, yb) * 0.95 : (W / 2) * env(p.t) * 0.9) * side;
      parts.push(finGrid({ root, edge: e, rows: detail ? 1 : 2, map: (a, b) => [xb + side * a * Math.cos(p.down), yb - a * Math.sin(p.down), zt + b], flap: v2 ? side : 0 }));
    }
    // (E4) 分かれた軟条：胸びれの下で前へ分かれる細い鰭条（ホウボウ・ゴンベ）。細い板 2 枚の三角形 × 本数 × 左右
    if (v2 && s.freeRays && !detail) {
      for (const side of [-1, 1]) {
        for (let k = 0; k < s.freeRays; k++) {
          const Lr = L * (0.62 - k * 0.07), xr = surfX(p.t, yb) * 0.95 * side;
          parts.push(flatPoly([[0, -0.005], [Lr, -0.003], [Lr, 0.003], [0, 0.005]], (a, b) => [xr + side * (0.008 + a * 0.3), yb - 0.015 - a * 0.7 - k * 0.012, zt + 0.03 + k * 0.012 + a * 0.5 + b]));
        }
      }
    }
  }
  if (s.pelvic) {
    const t = 0.55;
    const yb = -topAt(t) * 0.8 + mid(t);
    const outline: [number, number][] = v2
      ? [[0, 0], ...bez([0, 0], [0.06, -0.01], [0.08, -0.05], 3), ...bez([0.08, -0.05], [0.075, -0.1], [0.04, -0.1], 3), [0, -0.055]]
      : [[0, 0], [0.08, -0.04], [0.06, -0.1], [0, -0.06]];
    const cols = colsOf(3);
    const e = resample(outline, cols);
    const rEnd = outline[outline.length - 1];
    const root = e.map((_, k) => [(rEnd[0] * k) / cols, (rEnd[1] * k) / cols] as [number, number]);
    for (const side of [-1, 1]) {
      const x0 = v2 ? Math.min(W * 0.15, surfX(t, yb) * 0.8) : W * 0.15;
      parts.push(finGrid({ root, edge: e, rows: detail ? 1 : 2, map: (a, b) => [side * (x0 + a * 0.4), yb - a * 0.6, t - 0.5 + b] }));
    }
  }
  if (s.barbels && !detail) {
    // barbels (Phase 9 S5): thin boards at the corners of the mouth, 2 triangles each
    const zt = 0.5 - 0.03;
    const my = mouthY(0.97);
    for (let k = 0; k < s.barbels; k++) {
      const L = 0.1 + 0.05 * (s.barbels - 1 - k);
      for (const side of [-1, 1]) {
        parts.push(flatPoly([[0, -0.01], [L, -0.006], [L, 0.006], [0, 0.01]], (a, b) => [side * (0.02 + a * 0.45 + k * 0.012), my - 0.012 - k * 0.02 - a * 0.3 + b, zt + a * 0.7]));
      }
    }
  }
  if (s.ceph) {
    const c = new THREE.SphereGeometry(1, detail ? 8 : 16, detail ? 3 : 6);
    c.scale(s.ceph / 2, H * 0.12, 0.06);
    c.translate(0, H * 0.05 + mid(0.93), 0.43);
    c.userData.eye = true;
    parts.push(c);
  }
  if (s.lure) {
    // the illicium: v2 roots it on the forehead and runs it to the bulb (the old stalk floated beside it)
    let stalk: Part;
    if (v2) {
      const base = new THREE.Vector3(0, topAt(0.86) * 0.95 + mid(0.86), 0.36);
      const tip = new THREE.Vector3(0, H / 2 + 0.2, 0.53);
      const len = base.distanceTo(tip);
      stalk = new THREE.CylinderGeometry(0.007, 0.012, len, 5);
      stalk.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(base).normalize()));
      stalk.translate((base.x + tip.x) / 2, (base.y + tip.y) / 2, (base.z + tip.z) / 2);
    } else {
      stalk = new THREE.CylinderGeometry(0.008, 0.012, 0.32, 5);
      stalk.rotateX(-0.7);
      stalk.translate(0, H / 2 + 0.1, 0.42);
    }
    parts.push(stalk);
    const bulb = new THREE.SphereGeometry(0.035, detail ? 6 : 10, detail ? 4 : 8);
    bulb.translate(0, H / 2 + 0.22, 0.54);
    setAttr(bulb, 'aGlow', () => 1);
    parts.push(bulb);
  }
  // ---- eyes (MF-E, §8.2): a slightly flattened cornea dome with a thin orbit rim, placed by life/eyes.ts; L1 has none (painted)
  const eyeR: ResolvedEye = resolveEye(s.eye, { eyes: s.eyes, eyeT: s.eyeT, H });
  const et = eyeR.t;
  const er = (s.eyes ?? 0.09) * H;
  const eyeY = eyeR.yK >= 0 ? eyeR.yK * topAt(et) + mid(et) : eyeR.yK * botAt(et) + mid(et);
  const eyeParts: Part[] = [];
  const hasEye = (s.eye?.d !== undefined ? eyeR.a > 0 : er > 0) && !eyesOff();
  if (hasEye && detail === 0) {
    for (const side of [-1, 1]) {
      if (v2) {
        const fr = { c: new THREE.Vector3(side * surfX(et, eyeY), eyeY, et - 0.5), n: eyeNormal(side, eyeR.spec.out), f: new THREE.Vector3(0, 0, 1) };
        for (const e of buildEye(fr, { a: eyeR.a, detail, small: o.small, kind: eyeR.spec.kind, bulge: eyeR.spec.bulge })) {
          if (e.userData.eye) eyeParts.push(e);
          parts.push(e);
        }
      } else {
        const e = new THREE.SphereGeometry(er, 8, 6);
        e.scale(0.5, 1, 1);
        e.translate((W / 2) * env(et) * 0.92 * side, topAt(et) * 0.22, et - 0.5);
        e.userData.eye = true;
        parts.push(e);
        eyeParts.push(e);
      }
    }
  }

  // (123) 種の目印の部品：同じジオメトリに足す（描画呼び出しは増えない）
  if (v2 && s.parts?.length) {
    const r = buildFishParts(s.parts, { s, detail, topAt, botAt, mid, surfX, mouthY });
    parts.push(...r.parts);
    fins.push(...r.fins);
  }

  // layout for painting: planar (z,y) side projection
  let yMax = H / 2;
  let zMin = -0.5;
  for (const g of parts) {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      yMax = Math.max(yMax, Math.abs(p.getY(i)));
      zMin = Math.min(zMin, p.getZ(i));
    }
  }
  yMax *= 1.02;
  const zMax = 0.5 + (s.lure ? 0.08 : 0.01);
  const uvFn = (x: number, y: number, z: number): [number, number] => [(z - zMin) / (zMax - zMin), (y + yMax) / (2 * yMax)];
  parts.forEach((g, i) => {
    if (!g.attributes.aBend) setAttr(g, 'aBend', (_x, _y, z) => bendW(z));
    // 0 = scaled body, 1 = fin (rays), 2 = eye / smooth parts
    if (!g.attributes.aFin) setAttr(g, 'aFin', () => (i === 0 ? 0 : g.userData.eye ? 2 : 1));
  });
  // the eye caps get the painted eye spread over them (side projection; the painted iris radius = the cornea's widest radius)
  const eyeUV = (g: Part) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const [u, v] = uvFn(0, eyeY + (p.getY(i) - eyeY) * EYE.uvK, et - 0.5 + (p.getZ(i) - (et - 0.5)) * EYE.uvK);
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  };
  const geo = finalize(parts.map((g) => {
    if (eyeParts.includes(g) && v2) { const n = g.index ? g.toNonIndexed() : g; eyeUV(n); return n; }
    const n = g.index ? g.toNonIndexed() : g;
    const p = n.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    const um = n.userData.uvMode as string | undefined;
    for (let i = 0; i < p.count; i++) {
      // 吻・唇の部品は体の吻の色（z を体の中に留める）、くちばしは隅の色見本
      const [u, v] = um === 'beak' ? beakUV() : uvFn(p.getX(i), p.getY(i), um === 'snout' ? Math.min(p.getZ(i), 0.46) : p.getZ(i));
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    n.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return n;
  }));
  // (MF-F) 輪郭を変えた種は、塗りの輪郭（env・top）も同じ形にする。指定のない種は今の関数のまま
  const lEnv = outlined ? (t: number) => envL(t) * kB(t) : env;
  const lTop = outlined ? (t: number) => (envU(t) / Math.max(1e-4, envL(t))) * topK(t) * kT(t) / kB(t) : topK;
  return { geo, layout: { zMin, zMax, yMax, env: lEnv, top: lTop, shape: s, mid, v2, fins, gillT: s.eye?.headL !== undefined ? 1 - s.eye.headL : et - 0.1, mouthY: mouthY(0.97), eye: v2 && hasEye ? { t: et, y: eyeY, a: eyeR.a, pupil: eyeR.spec.pupil } : undefined, mouthLen: ms ? Math.min(1, Math.max(0.02, ms.gape)) * HEAD_LEN : undefined, mouthOpen: ms ? ms.open : undefined } };
}

// --------------------------------------------------------------------------- ray / flatfish (the body: rays.ts)

export type RayShape = { span: number; len: number; thick: number; manta?: boolean; tail?: number; flounder?: boolean };

// --------------------------------------------------------------------------- jellies

export function buildJelly(opts: { tentacles: number; tentLen: number; oral?: boolean; flat?: number; glowRim?: boolean }, detail: 0 | 1 = 0): THREE.BufferGeometry {
  const r = mulberry32(17);
  const parts: Part[] = [];
  const pts: THREE.Vector2[] = [];
  const flat = opts.flat ?? 0.55;
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(a) * 0.5 + (i === 8 ? 0.02 : 0), Math.cos(a) * 0.5 * flat));
  }
  // inner subumbrella back up
  for (let i = 8; i >= 0; i -= 2) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(a) * 0.44, Math.cos(a) * 0.4 * flat - 0.04));
  }
  const bell = new THREE.LatheGeometry(detail ? pts.filter((_, i) => i % 2 === 0 || i === 8) : pts, detail ? 10 : 18);
  setAttr(bell, 'aPulse', (x, y, z) => Math.min(1, Math.hypot(x, z) * 2) * (1 - Math.max(0, y) / (0.5 * flat) * 0.5));
  if (opts.glowRim) setAttr(bell, 'aGlow', (x, y, z) => (Math.hypot(x, z) > 0.4 && y < 0.08 ? 1 : 0));
  parts.push(bell);
  for (let i = 0; i < opts.tentacles; i++) {
    const a = (i / opts.tentacles) * Math.PI * 2;
    const len = opts.tentLen * (0.6 + r() * 0.5);
    const t = new THREE.CylinderGeometry(0.004, 0.008, len, 3, detail ? 2 : 4, true);
    t.translate(0, -len / 2, 0);
    t.translate(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48);
    setAttr(t, 'aBend', (_x, y) => Math.min(1, -y / opts.tentLen) * 1.5);
    setAttr(t, 'aPulse', () => 1);
    parts.push(t);
  }
  if (opts.oral) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const o = flatPoly([[0, 0], [0.06, -0.3], [0.02, -0.6], [-0.05, -0.32]], (u, v) => [Math.cos(a) * u, v, Math.sin(a) * u]);
      setAttr(o, 'aBend', (_x, y) => Math.min(1, -y * 1.4));
      parts.push(o);
    }
  }
  // uv: top-down planar, plus vertical for tentacles
  return finalize(parts, (x, y, z) => (y < -0.06 ? [0.5 + x * 0.2, 0.05] : [x + 0.5, z + 0.5]));
}

// cephalopods（イカ・タコ）は (109) M-5 で `cephalopods.ts` へ移した。

// --------------------------------------------------------------------------- crustaceans / slugs / eels

/**
 * エビ（shrimp）の体。イセエビ類・カニ・グソクムシ・三葉虫・シオマネキは (109) M-4 で `crustaceans.ts`（buildLobster／buildCrab／buildIsopod）へ移した。
 * ここに残るのは `kind: 'inv'` のエビ類（`{ shrimp: true }`）だけ。
 */
export function buildCrustacean(_opts: { shrimp: true }): THREE.BufferGeometry {
  return buildShrimp();
}

export function buildNudibranch(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const body = new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  body.scale(0.32, 0.28, 1);
  const p = body.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    if (y < 0.03) p.setX(i, x * (1 + 0.15 * Math.sin(z * 40)));
  }
  body.computeVertexNormals();
  parts.push(body);
  for (const side of [-1, 1]) {
    const rh = new THREE.ConeGeometry(0.025, 0.16, 6);
    rh.translate(side * 0.06, 0.2, 0.32);
    parts.push(rh);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const g = new THREE.ConeGeometry(0.02, 0.14, 4);
    g.rotateZ(Math.cos(a) * 0.6);
    g.rotateX(Math.sin(a) * 0.6);
    g.translate(Math.cos(a) * 0.04, 0.18, -0.3 + Math.sin(a) * 0.04);
    setAttr(g, 'aBend', () => 0.3);
    parts.push(g);
  }
  return finalize(parts, (x, _y, z) => [x * 1.4 + 0.5, z + 0.5]);
}

// --------------------------------------------------------------------------- invertebrates

/** Sea cucumber: bumpy flattened sausage along Z. Optional swimming skirt (aFlap). */
export function buildCucumber(opts: { papillae?: number; skirt?: boolean; legs?: boolean } = {}): THREE.BufferGeometry {
  const parts: Part[] = [];
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    prof.push(new THREE.Vector2(Math.max(0.004, Math.sin(Math.PI * t) ** 0.6 * 0.11), (t - 0.5) * 1.0));
  }
  const body = new THREE.LatheGeometry(prof, 14);
  body.rotateX(Math.PI / 2);
  const p = body.attributes.position as THREE.BufferAttribute;
  const pap = opts.papillae ?? 0.25;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const bump = 1 + pap * Math.max(0, Math.sin(z * 37 + Math.atan2(y, x) * 5)) * Math.max(0, Math.sin(z * 23 - Math.atan2(y, x) * 3));
    p.setXYZ(i, x * bump, (y > 0 ? y * 0.85 * bump : y * 0.35) + 0.06, z);
  }
  body.computeVertexNormals();
  parts.push(body);
  if (opts.skirt) {
    for (const side of [-1, 1]) {
      const sk = flatPoly([[0.0, -0.4], [0.12, -0.3], [0.14, 0.2], [0.0, 0.42]], (a, b) => [side * (0.08 + a), 0.05, b]);
      setAttr(sk, 'aFlap', (x) => Math.min(1, Math.abs(x) * 6));
      parts.push(sk);
    }
  }
  if (opts.legs) {
    for (let i = 0; i < 10; i++) {
      for (const side of [-1, 1]) {
        const l = new THREE.CylinderGeometry(0.008, 0.014, 0.07, 4);
        l.translate(side * 0.09, 0.02, -0.38 + i * 0.08);
        setAttr(l, 'aBend', () => 0.2);
        parts.push(l);
      }
    }
    for (let i = 0; i < 4; i++) {
      const l = new THREE.CylinderGeometry(0.006, 0.012, 0.12, 4);
      l.rotateX(-0.5);
      l.translate((i - 1.5) * 0.04, 0.18, 0.3);
      parts.push(l);
    }
  }
  return finalize(parts, (x, _y, z) => [x * 2.2 + 0.5, z + 0.5]);
}

/** Sea star. arms 5..16; spines adds crown-of-thorns style cones. */
export function buildStar(opts: { arms: number; arm: number; core: number; thick: number; sharp?: number; spines?: number; curl?: number }): THREE.BufferGeometry {
  const parts: Part[] = [];
  const A = opts.arms;
  const R = (t: number) => opts.core + opts.arm * Math.pow(Math.abs(Math.cos((A * t) / 2)), opts.sharp ?? 1.6);
  const NR = 7, NT = A * 10;
  const pos: number[] = [];
  const idx: number[] = [];
  pos.push(0, opts.thick, 0);
  for (let i = 1; i <= NR; i++) {
    for (let j = 0; j < NT; j++) {
      const t = (j / NT) * Math.PI * 2;
      const rr = (i / NR) * R(t);
      const f = i / NR;
      const y = opts.thick * (1 - f * f) * (0.6 + 0.4 * (R(t) / (opts.core + opts.arm))) + (opts.curl ?? 0) * f * f * (rr / (opts.core + opts.arm));
      pos.push(Math.cos(t) * rr, y, Math.sin(t) * rr);
    }
  }
  for (let j = 0; j < NT; j++) idx.push(0, 1 + ((j + 1) % NT), 1 + j);
  for (let i = 1; i < NR; i++)
    for (let j = 0; j < NT; j++) {
      const a = 1 + (i - 1) * NT + j, b = 1 + (i - 1) * NT + ((j + 1) % NT);
      const c = a + NT, d = b + NT;
      idx.push(a, b, c, b, d, c);
    }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  top.setIndex(idx);
  top.computeVertexNormals();
  parts.push(top);
  const r = mulberry32(A * 7);
  for (let k = 0; k < (opts.spines ?? 0); k++) {
    const t = r() * Math.PI * 2;
    const rr = Math.sqrt(r()) * R(t) * 0.9;
    const s = new THREE.ConeGeometry(0.008, 0.06, 4);
    s.rotateX((r() - 0.5) * 0.8);
    s.rotateZ((r() - 0.5) * 0.8);
    s.translate(Math.cos(t) * rr, opts.thick * (1 - (rr / R(t)) ** 2) + 0.025, Math.sin(t) * rr);
    parts.push(s);
  }
  const M = opts.core + opts.arm;
  return finalize(parts, (x, _y, z) => [x / (2 * M) + 0.5, z / (2 * M) + 0.5]);
}

/** Sea urchin: squashed test with radiating spines. */
export function buildUrchin(opts: { spine: number; n: number; thin?: number }): THREE.BufferGeometry {
  const parts: Part[] = [];
  const body = new THREE.SphereGeometry(0.5, 14, 10);
  body.scale(1, 0.62, 1);
  body.translate(0, 0.28, 0);
  parts.push(body);
  const r = mulberry32(5);
  for (let i = 0; i < opts.n; i++) {
    const u = r() * 2 - 0.35;
    const th = r() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(th) * Math.sqrt(1 - Math.min(1, u * u)), u, Math.sin(th) * Math.sqrt(1 - Math.min(1, u * u))).normalize();
    if (dir.y < -0.2) continue;
    const len = opts.spine * (0.7 + r() * 0.5);
    const c = new THREE.ConeGeometry(opts.thin ?? 0.025, len, 3);
    c.translate(0, len / 2, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    c.translate(dir.x * 0.45, 0.28 + dir.y * 0.28, dir.z * 0.45);
    setAttr(c, 'aBend', (_x, y) => Math.max(0, y - 0.5) * 0.15);
    parts.push(c);
  }
  return finalize(parts, (x, y, z) => [x * 0.5 + 0.5, Math.min(1, y)]);
}

/** Giant clam: fluted shell bowl with a zig-zag gape; colourful mantle bulging out of the top. */
export function buildClam(opts: { mantle: boolean }): THREE.BufferGeometry {
  const parts: Part[] = [];
  const NZ = 24, NA = 16;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= NZ; j++) {
    const t = j / NZ;
    const z = (t - 0.5) * 1.0;
    const half = Math.sin(Math.PI * t) ** 0.6;
    const rim = 0.36 * half + 0.05 * Math.sin(t * Math.PI * 14) * half; // zig-zag gape
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * Math.PI; // 0..pi around the bottom
      const flute = 1 + 0.09 * Math.cos(a * 9);
      const x = Math.cos(a) * 0.3 * half * flute;
      const y = rim - Math.sin(a) * 0.36 * half * flute;
      pos.push(x, y, z);
    }
  }
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NA; i++) {
      const a = j * (NA + 1) + i, b2 = a + NA + 1;
      idx.push(a, b2, a + 1, a + 1, b2, b2 + 1);
    }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shell.setIndex(idx);
  shell.computeVertexNormals();
  parts.push(shell);
  if (opts.mantle) {
    const m = new THREE.SphereGeometry(0.5, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    m.scale(0.36, 0.1, 0.92);
    const p = m.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setX(i, x * (1 + 0.18 * Math.sin(z * 26)));
    }
    m.translate(0, 0.3, 0);
    m.computeVertexNormals();
    setAttr(m, 'aPulse', () => 0.4);
    parts.push(m);
  }
  return finalize(parts, (x, y, z) => [z + 0.5, y > 0.3 ? 0.62 + x * 1.3 : 0.1 + Math.max(0, y + 0.1) * 0.8]);
}

/**
 * Giant salamander (Phase 9 S5, 川のヌシ): a flat capsule body, a flat broad head, four short legs and a vertically flattened tail.
 * Length 1 along z (head at +z). detail 0 ≈ 1,100 triangles, 1 = no legs (≈ 300).
 */
export function buildSalamander(detail: 0 | 1 = 0): THREE.BufferGeometry {
  const parts: Part[] = [];
  const NS = detail ? 6 : 12, NR = detail ? 8 : 10;
  const pos: number[] = [];
  const idx: number[] = [];
  // body: rings along z from the tail tip (t 0) to the snout (t 1): a broad flat head, a thick trunk, a tail flattened sideways
  for (let j = 0; j <= NR; j++) {
    const t = j / NR;
    const z = t - 0.5;
    const w = t > 0.7 ? 0.2 * Math.sqrt(Math.max(0.02, 1 - ((t - 0.7) / 0.3) ** 2.4)) : 0.015 + 0.165 * Math.min(1, t / 0.4);
    const hgt = t < 0.35 ? 0.012 + 0.07 * (t / 0.35) : 0.07 * Math.max(0.35, 1 - Math.max(0, t - 0.75) * 2.4);
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2;
      pos.push(Math.cos(a) * w, Math.sin(a) * hgt + hgt * 0.8, z);
    }
  }
  for (let j = 0; j < NR; j++)
    for (let i = 0; i < NS; i++) {
      const a = j * NS + i, b2 = j * NS + ((i + 1) % NS);
      const c = a + NS, d = b2 + NS;
      idx.push(a, c, b2, b2, c, d);
    }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setIndex(idx);
  body.computeVertexNormals();
  setAttr(body, 'aBend', (_x, _y, z) => Math.max(0, -z - 0.05) * 0.3);
  parts.push(body);
  if (!detail) {
    for (const [zz, front] of [[0.3, 1], [-0.12, 0]] as const) {
      for (const side of [-1, 1]) {
        const leg = new THREE.CylinderGeometry(0.018, 0.03, 0.14, 6, 3);
        leg.rotateZ(side * 1.25);
        leg.rotateY(side * (front ? 0.5 : -0.5));
        leg.translate(side * 0.15, 0.03, zz);
        parts.push(leg);
      }
    }
  }
  return finalize(parts, (x, _y, z) => [x * 2.4 + 0.5, z + 0.5]);
}

/** Christmas tree worm: two spiral plumes. */
export function buildTreeWorm(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const r0 = 0.3 - k * 0.045;
      const ring = new THREE.ConeGeometry(r0, 0.16, 10, 1, true);
      ring.translate(side * 0.28, 0.1 + k * 0.13, 0);
      setAttr(ring, 'aBend', (_x, y) => y * 0.2);
      parts.push(ring);
    }
  }
  return finalize(parts, (x, y) => [x * 0.5 + 0.5, y]);
}

/** Feather star / crinoid / basket star: arms radiating from a cup, optional stalk. */
export function buildFeather(opts: { arms: number; len: number; stalk?: number; curl?: number; width?: number }): THREE.BufferGeometry {
  const parts: Part[] = [];
  const st = opts.stalk ?? 0;
  if (st > 0) {
    const s = new THREE.CylinderGeometry(0.02, 0.03, st, 6);
    s.translate(0, st / 2, 0);
    parts.push(s);
  }
  const cup = new THREE.SphereGeometry(0.08, 8, 6);
  cup.translate(0, st + 0.04, 0);
  parts.push(cup);
  const r = mulberry32(opts.arms * 13 + st * 100);
  for (let i = 0; i < opts.arms; i++) {
    const a = (i / opts.arms) * Math.PI * 2 + r() * 0.2;
    const len = opts.len * (0.8 + r() * 0.3);
    const segs = 8;
    const pts: [number, number][] = [];
    const w = opts.width ?? 0.035;
    for (let k = 0; k <= segs; k++) pts.push([k / segs, w * (1 - (k / segs) * 0.7)]);
    for (let k = segs; k >= 0; k--) pts.push([k / segs, -w * (1 - (k / segs) * 0.7)]);
    const arm = flatPoly(pts, (u, v) => {
      const t = u;
      const elev = 0.9 - t * (opts.curl ?? 1.6);
      const d = len * t;
      return [Math.cos(a) * d * Math.cos(elev * 0.6) + Math.sin(a) * v, st + 0.06 + Math.sin(elev) * d * 0.6, Math.sin(a) * d * Math.cos(elev * 0.6) - Math.cos(a) * v];
    });
    setAttr(arm, 'aBend', (x, y, z) => Math.min(1, Math.hypot(x, z) / len) * 0.8);
    parts.push(arm);
  }
  return finalize(parts, (x, y, z) => [Math.hypot(x, z) / (opts.len + 0.1), (Math.atan2(z, x) / (Math.PI * 2) + 0.5)]);
}

/** Hermit crab in a spiral shell. */
export function buildHermit(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new THREE.Vector2(0.28 * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (1 - t * 0.5) + 0.01, t * 0.7));
  }
  const shell = new THREE.LatheGeometry(pts, 12);
  const p = shell.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const tw = y * 5;
    const x = p.getX(i), z = p.getZ(i);
    p.setXYZ(i, x * Math.cos(tw) - z * Math.sin(tw) * 0.3, y, z * Math.cos(tw) + x * Math.sin(tw) * 0.3);
  }
  shell.rotateX(-Math.PI / 2 + 0.3);
  shell.translate(0, 0.25, -0.15);
  shell.computeVertexNormals();
  parts.push(shell);
  for (const side of [-1, 1]) {
    const claw = new THREE.SphereGeometry(0.07, 8, 6);
    claw.scale(0.8, 0.6, 1.4);
    claw.translate(side * 0.08, 0.08, 0.32);
    parts.push(claw);
    for (let k = 0; k < 2; k++) {
      const leg = new THREE.CylinderGeometry(0.012, 0.018, 0.22, 4);
      leg.rotateZ(side * 0.9);
      leg.translate(side * 0.14, 0.06, 0.2 - k * 0.08);
      setAttr(leg, 'aBend', () => 0.3);
      parts.push(leg);
    }
    const ant = new THREE.CylinderGeometry(0.003, 0.006, 0.25, 3);
    ant.rotateX(Math.PI / 2 - 0.5);
    ant.translate(side * 0.03, 0.2, 0.42);
    parts.push(ant);
  }
  return finalize(parts, (x, y, z) => [x + 0.5, y > 0.12 || z < 0.1 ? 0.5 + y * 0.6 : 0.2]);
}

/** Comb jelly / pyrosome / tunicate: translucent spindle with glow meridians. */
export function buildSpindle(opts: { len: number; rad: number; rows: number; open?: boolean }): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = Math.sin(Math.PI * t) ** 0.7 * opts.rad + (opts.open && t > 0.9 ? opts.rad * 0.5 : 0);
    pts.push(new THREE.Vector2(Math.max(0.004, r), (t - 0.5) * opts.len));
  }
  const g = new THREE.LatheGeometry(pts, Math.max(16, opts.rows * 3));
  setAttr(g, 'aGlow', (x, _y, z) => {
    const a = Math.atan2(z, x);
    return Math.pow(Math.max(0, Math.cos(a * opts.rows)), 12);
  });
  setAttr(g, 'aPulse', (x, _y, z) => Math.min(1, Math.hypot(x, z) / opts.rad) * 0.5);
  return finalize([g], (x, y, z) => [Math.atan2(z, x) / (Math.PI * 2) + 0.5, y / opts.len + 0.5]);
}

function buildShrimp(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const s = new THREE.SphereGeometry(1, 10, 6);
    s.scale(0.07 * (1 - t * 0.4), 0.08 * (1 - t * 0.5), 0.09);
    const arch = Math.sin(t * Math.PI) * 0.06;
    s.translate(0, 0.1 + arch, 0.3 - t * 0.55);
    parts.push(s);
  }
  const tail = flatPoly([[-0.06, 0], [0.06, 0], [0.09, -0.12], [-0.09, -0.12]], (a, b) => [a, 0.1, -0.28 + b]);
  parts.push(tail);
  for (const side of [-1, 1]) {
    const ant = new THREE.CylinderGeometry(0.002, 0.005, 0.8, 3);
    ant.rotateX(Math.PI / 2 - 0.35);
    ant.rotateY(side * 0.3);
    ant.translate(side * 0.12, 0.28, 0.65);
    setAttr(ant, 'aBend', () => 0.4);
    parts.push(ant);
    const claw = new THREE.CylinderGeometry(0.012, 0.016, 0.3, 4);
    claw.rotateX(Math.PI / 2 - 0.2);
    claw.rotateY(side * 0.5);
    claw.translate(side * 0.1, 0.1, 0.42);
    parts.push(claw);
    for (let k = 0; k < 4; k++) {
      const leg = new THREE.CylinderGeometry(0.005, 0.008, 0.16, 3);
      leg.rotateZ(side * 1.0);
      leg.translate(side * 0.08, 0.04, 0.2 - k * 0.07);
      setAttr(leg, 'aBend', () => 0.2);
      parts.push(leg);
    }
  }
  return finalize(parts, (x, _y, z) => [x * 2 + 0.5, z + 0.5]);
}

// --------------------------------------------------------------------------- prehistoric (legendary)

/** Ammonite: coiled, ribbed shell (planispiral, in the y-z plane) with a tuft of arms at the aperture (+z). */
export function buildAmmonite(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const turns = 3.2, N = 140, R = 10;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const th = t * turns * Math.PI * 2;
    const r = 0.035 * Math.exp(t * 2.1); // growing radius of the coil
    const tube = r * 0.55 * (1 + 0.06 * Math.max(0, Math.sin(th * 7))); // ribs
    const cy = Math.sin(th) * r, cz = -Math.cos(th) * r;
    for (let j = 0; j <= R; j++) {
      const a = (j / R) * Math.PI * 2;
      const nx = Math.cos(a), nr = Math.sin(a);
      pos.push(nx * tube * 0.75, cy + Math.sin(th) * nr * tube, cz - Math.cos(th) * nr * tube);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < R; j++) {
      const a = i * (R + 1) + j, b = a + R + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shell.setIndex(idx);
  shell.computeVertexNormals();
  const s = 0.5 / 0.3;
  shell.scale(s, s, s);
  parts.push(shell);
  // arms from the aperture (the last ring sits at the bottom-front of the coil)
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const arm = new THREE.CylinderGeometry(0.004, 0.012, 0.22, 4);
    arm.rotateX(Math.PI / 2 + 0.5);
    arm.translate(Math.cos(a) * 0.04, -0.38 + Math.sin(a) * 0.04, 0.16);
    setAttr(arm, 'aBend', () => 1);
    parts.push(arm);
  }
  return finalize(parts, (x, y, z) => [Math.min(0.99, Math.max(0.01, z + 0.5)), Math.min(0.99, Math.max(0.01, y + 0.5))]);
}

/** Plesiosaur (Futabasaurus-like): barrel body, long neck and small head forward (+z), four paddles that flap. */
export function buildPlesiosaur(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const body = new THREE.SphereGeometry(0.5, 20, 14);
  body.scale(0.32, 0.22, 0.42);
  body.translate(0, 0, -0.12);
  parts.push(body);
  // neck: tapering tube along a gentle upward curve
  const neckPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; neckPts.push(new THREE.Vector3(0, 0.02 + t * t * 0.06, 0.06 + t * 0.42)); }
  const neck = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neckPts), 20, 0.035, 8);
  const np = neck.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < np.count; i++) {
    const t = Math.min(1, Math.max(0, (np.getZ(i) - 0.06) / 0.42));
    const sc = 1.9 - t * 1.1;
    np.setX(i, np.getX(i) * sc);
    np.setY(i, (np.getY(i) - (0.02 + t * t * 0.06)) * sc + 0.02 + t * t * 0.06);
  }
  neck.computeVertexNormals();
  setAttr(neck, 'aBend', (_x, _y, z) => Math.max(0, z - 0.1) * 0.6);
  parts.push(neck);
  const head = new THREE.SphereGeometry(0.04, 10, 8);
  head.scale(0.8, 0.7, 1.6);
  head.translate(0, 0.085, 0.53);
  setAttr(head, 'aBend', () => 0.26);
  parts.push(head);
  const tail = new THREE.ConeGeometry(0.06, 0.26, 10);
  tail.rotateX(-Math.PI / 2);
  tail.translate(0, 0, -0.44);
  setAttr(tail, 'aBend', () => 0.6);
  parts.push(tail);
  for (const side of [-1, 1])
    for (const [zc, len] of [[0.04, 0.3], [-0.24, 0.26]] as const) {
      const f = flatPoly([[0, 0.05], [len * 0.5, 0.03], [len, -0.04], [len * 0.92, -0.08], [len * 0.4, -0.05], [0, -0.05]], (a, b) => [side * (0.12 + a), -0.04 - a * 0.12, zc + b]);
      setAttr(f, 'aFlap', (x) => Math.min(1, (Math.abs(x) - 0.1) * 3) * (zc > 0 ? 1 : 0.8));
      parts.push(f);
    }
  return finalize(parts, (x, y, z) => [Math.min(0.99, Math.max(0.01, z + 0.5)), Math.min(0.99, Math.max(0.01, y * 2 + 0.5))]);
}

/** Anomalocaris: flat segmented body with rows of side lobes (flap), fan tail, and two spiny frontal appendages (+z). */
export function buildAnomalocaris(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const body = new THREE.SphereGeometry(0.5, 18, 10);
  body.scale(0.2, 0.08, 0.8);
  parts.push(body);
  const head = new THREE.SphereGeometry(0.1, 12, 8);
  head.scale(1.2, 0.7, 1);
  head.translate(0, 0.01, 0.38);
  parts.push(head);
  for (const side of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.03, 8, 6);
    eye.translate(side * 0.11, 0.05, 0.36);
    eye.userData.eye = true;
    parts.push(eye);
    for (let k = 0; k < 11; k++) {
      const z = 0.3 - k * 0.062;
      const w = 0.16 * (1 - Math.abs(k - 3) / 13);
      const lobe = flatPoly([[0, 0.028], [w, 0.03], [w * 1.08, -0.02], [0, -0.03]], (a, b) => [side * (0.08 + a), 0, z + b]);
      setAttr(lobe, 'aFlap', (x) => Math.min(1, (Math.abs(x) - 0.07) * 6));
      parts.push(lobe);
    }
    // frontal appendage: curled, segmented, with spines
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(side * (0.05 + 0.02 * t), -0.02 - Math.sin(t * 2.6) * 0.1, 0.45 + Math.sin(t * 1.8) * 0.16)); }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.013, 6));
  }
  const fan = flatPoly([[0, 0.02], [0.14, -0.1], [0.06, -0.14], [0, -0.06], [-0.06, -0.14], [-0.14, -0.1]], (a, b) => [a, 0, -0.4 + b]);
  setAttr(fan, 'aBend', () => 1);
  parts.push(fan);
  return finalize(parts, (x, _y, z) => [Math.min(0.99, Math.max(0.01, x + 0.5)), Math.min(0.99, Math.max(0.01, z * 0.9 + 0.5))]);
}
