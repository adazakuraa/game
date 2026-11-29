/**
 * M-1（依頼 109）：ウミガメの固有の体 `buildSeaTurtle(spec)`。
 *  - 甲羅：上から見た涙形（前が広い）・低いドーム・縁の鋸歯（タイマイ）・縦の稜 7 本（オサガメ）。断面の輪（ring）を並べた 1 つの閉じた体。
 *  - 頭：種ごとのくちばし（アオ＝小さく丸い／アカ＝大きく太い／タイマイ＝細くとがって曲がる／オサガメ＝丸く嘴なし）、首のしわ。
 *  - 前ひれ：細長い翼形（体長の 0.5〜0.6、オサガメは 0.85）。後ひれ：短い舵形。羽ばたきは既存の `aFlap`（体の遊泳 v2 の外）をそのまま使う。
 *  - 腹甲：平らで、塗りは画像の下半分（明るい色）。甲板の境目・稜の線は画像（`paintTurtleMarks`）。
 * 体長 1 の約束（甲羅 z −0.5〜0.5）。1 種＝1 InstancedMesh（全部を 1 つのジオメトリにまとめる）。新しいシェーダ・泳ぎの型は足さない。
 * 種の指定は `TURTLE_SPEC`（id → `TurtleSpec`、`SHARK_SPEC` と同じ形）。UV は旧 `buildTurtle` と同じ割り当て
 * （甲羅の上面＝画像の上半分、腹・縁の下＝下半分、ひれ・頭＝左右の端の帯）で、種ごとの塗り（`def.paint`）をそのまま使える。
 */
import * as THREE from 'three';
import { finalize, setAttr } from './models';
import { pchip, clamp01 } from './bodykit';
import type { Pts } from './bodykit';
import type { Paint } from './paint';

export type TurtleKind = 'green' | 'loggerhead' | 'hawksbill' | 'leatherback';
export type TurtleSpec = {
  kind: TurtleKind;
  /** 甲羅の幅の倍率 */
  wide: number;
  /** 甲羅のドームの高さの倍率 */
  dome: number;
  /** 前ひれの長さ（体長に対する、付け根から先まで） */
  flipper: number;
  /** 縁の鋸歯の大きさ（0＝なし） */
  saw: number;
  /** 縦の稜の本数（0＝なし。オサガメ 7） */
  ridges: number;
  /** 頭：太さの倍率・くちばしの長さ・くちばしの垂れ・嘴の太さ */
  head: { r: number; beak: number; hook: number; blunt: number; leather?: boolean };
};

export const TURTLE_SPEC: Record<string, TurtleSpec> = {
  turtle: { kind: 'green', wide: 1, dome: 1, flipper: 0.62, saw: 0, ridges: 0, head: { r: 0.8, beak: 0.1, hook: 0, blunt: 0.6 } },
  akaumigame: { kind: 'loggerhead', wide: 0.96, dome: 1.04, flipper: 0.58, saw: 0, ridges: 0, head: { r: 1.35, beak: 0.1, hook: 0.01, blunt: 1 } },
  taimai: { kind: 'hawksbill', wide: 0.9, dome: 0.88, flipper: 0.56, saw: 0.05, ridges: 0, head: { r: 0.7, beak: 0.2, hook: 0.035, blunt: 0.25 } },
  osagame: { kind: 'leatherback', wide: 0.9, dome: 0.8, flipper: 0.85, saw: 0, ridges: 7, head: { r: 1.2, beak: 0.04, hook: 0, blunt: 1, leather: true } },
};
const DEFAULT_SPEC = TURTLE_SPEC.turtle;

type V3 = [number, number, number];

/** 輪（ring）の列を閉じた体にする。両端はふたをする。三角形の添字つき・法線はなめらか */
function loft(rings: V3[][], cap0 = true, cap1 = true): THREE.BufferGeometry {
  const n = rings[0].length;
  const pos: number[] = [];
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  const idx: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + ((j + 1) % n), c = (i + 1) * n + j, d = (i + 1) * n + ((j + 1) % n);
      idx.push(a, c, b, b, c, d);
    }
  }
  const cap = (ri: number, flip: boolean) => {
    const r = rings[ri];
    const c = r.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n] as V3, [0, 0, 0] as V3);
    const ci = pos.length / 3;
    pos.push(c[0], c[1], c[2]);
    for (let j = 0; j < n; j++) {
      const a = ri * n + j, b = ri * n + ((j + 1) % n);
      if (flip) idx.push(ci, b, a); else idx.push(ci, a, b);
    }
  };
  if (cap0) cap(0, false);
  if (cap1) cap(rings.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function setUV(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => [number, number]) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const [u, v] = fn(p.getX(i), p.getY(i), p.getZ(i)); uv[i * 2] = u; uv[i * 2 + 1] = v; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** 甲羅の UV：上面は画像の上半分（甲羅の模様）、腹は下半分（腹甲の色）。旧 buildTurtle と同じ割り当て */
const SHELL_U = (x: number) => Math.min(0.98, Math.max(0.02, x * 0.8 + 0.5));
const SHELL_V = (z: number) => (z * 0.8 + 0.5) * 0.5;
/** ひれ・頭・首の UV：左右の端の帯（皮膚の色）。左右で端を分ける */
const SKIN_UV = (x: number, z: number): [number, number] => [x >= 0 ? 0.9 : 0.1, 0.62 + 0.2 * clamp01(z * 0.5 + 0.5)];

/** 甲羅の輪郭（幅）と高さ。t：0＝尾、1＝頭 */
function shellCurves(s: TurtleSpec) {
  const leather = s.kind === 'leatherback';
  const hawks = s.kind === 'hawksbill';
  const wPts: Pts = leather
    ? [[0, 0.0], [0.12, 0.2], [0.35, 0.37], [0.6, 0.385], [0.85, 0.27], [0.96, 0.14], [1, 0.08]]
    : hawks
      ? [[0, 0.02], [0.08, 0.17], [0.25, 0.34], [0.5, 0.42], [0.72, 0.4], [0.9, 0.27], [0.97, 0.17], [1, 0.1]]
      : [[0, 0.04], [0.06, 0.22], [0.22, 0.38], [0.5, 0.435], [0.7, 0.42], [0.88, 0.32], [0.97, 0.2], [1, 0.1]];
  const hPts: Pts = leather
    ? [[0, 0.02], [0.15, 0.14], [0.4, 0.22], [0.65, 0.23], [0.9, 0.15], [1, 0.07]]
    : [[0, 0.04], [0.12, 0.16], [0.35, 0.27], [0.6, 0.29], [0.85, 0.2], [1, 0.1]];
  return { W: pchip(wPts), H: pchip(hPts) };
}

function buildShell(s: TurtleSpec, detail: 0 | 1): THREE.BufferGeometry {
  const { W, H } = shellCurves(s);
  const leather = s.kind === 'leatherback';
  const nz = detail ? 6 : s.saw > 0 ? 22 : leather ? 14 : 13;
  const nTop = detail ? 5 : leather ? 24 : 12;
  const cy = 0.02;
  const rings: V3[][] = [];
  for (let i = 0; i <= nz; i++) {
    const t = i / nz;
    const z = -0.5 + t;
    const w0 = W(t) * s.wide;
    let w = w0;
    if (s.saw > 0 && !detail && t < 0.6 && i > 0 && i < nz) w *= 1 + s.saw * (i % 2 ? 1 : -1) * (1 - t / 0.6);
    const hTop = H(t) * s.dome;
    const hBot = 0.035 + 0.03 * (w0 / 0.43);
    const ring: V3[] = [];
    // 上面：u = +1 → −1（x に一様）。縁（u=±1）で高さ 0、頂点で hTop
    for (let k = 0; k <= nTop; k++) {
      const u = 1 - (2 * k) / nTop;
      const au = Math.abs(u);
      let y = hTop * Math.pow(Math.max(0, 1 - Math.pow(au, 2.5)), 0.4);
      if (s.ridges) {
        // 縦の稜：u = 0, ±1/4, ±1/2, ±3/4 の 7 本。盛り上がり（溝ではない）
        let rg = 0;
        for (let r = 0; r < s.ridges; r++) {
          const ur = (r - (s.ridges - 1) / 2) / ((s.ridges + 1) / 2);
          rg += Math.exp(-(((u - ur) / 0.055) ** 2));
        }
        y += rg * 0.018 * (1 - Math.pow(au, 4)) * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 1.05))));
      }
      // 鋸歯は縁の付近だけ x を動かす（ドームを横に伸ばさない）
      const x = w0 * u + (w - w0) * Math.sign(u) * Math.pow(au, 6);
      ring.push([x, cy + y, z]);
    }
    // 下面（腹甲）：u = −1 の次から +1 の手前まで
    for (let k = 1; k < nTop; k++) {
      const u = -1 + (2 * k) / nTop;
      const au = Math.abs(u);
      const y = -hBot * Math.pow(Math.max(0, 1 - Math.pow(au, 3.2)), 0.5);
      ring.push([w0 * 0.97 * u, cy + y, z]);
    }
    rings.push(ring);
  }
  const g = loft(rings);
  setUV(g, (x, y, z) => [SHELL_U(x), SHELL_V(z) + (y > cy - 0.0001 ? 0.5 : 0)]);
  return g;
}

/** 頭と首（z 方向の輪の列）：首のしわ・頭の丸み・くちばし */
function buildHead(s: TurtleSpec, detail: 0 | 1): THREE.BufferGeometry {
  const h = s.head;
  const r = h.r;
  const n = detail ? 6 : 12;
  const z0 = 0.4;
  const snout = 0.62 + h.beak + (s.kind === 'loggerhead' ? 0.02 : 0);
  // [z, 半幅, 上の高さ, 下の高さ, 中心 y]
  const rows: number[][] = [];
  const add = (z: number, rx: number, up: number, dn: number, cy: number) => rows.push([z, rx, up, dn, cy]);
  add(z0, 0.07 * r + 0.02, 0.055 * r + 0.02, 0.05 * r + 0.02, 0.0);
  // 首のしわ（細い輪の凹凸）
  if (!detail) { add(z0 + 0.04, 0.062 * r + 0.016, 0.05 * r + 0.016, 0.045 * r + 0.016, 0.0); }
  add(z0 + 0.08, 0.075 * r + 0.02, 0.058 * r + 0.02, 0.05 * r + 0.018, 0.005);
  add(z0 + 0.15, 0.082 * r + 0.015, 0.062 * r + 0.02, 0.05 * r + 0.015, 0.012);
  add(z0 + 0.21, 0.08 * r + 0.01, 0.062 * r + 0.015, 0.045 * r + 0.01, 0.012);
  add(snout - 0.1 * (0.5 + 0.5 * h.blunt) - 0.02, 0.06 * r, 0.046 * r, 0.032 * r, 0.006 - h.hook * 0.2);
  add(snout - 0.04, 0.034 * r * (0.5 + 0.5 * h.blunt) + 0.006, 0.03 * r * (0.5 + 0.5 * h.blunt) + 0.006, 0.026 * r, 0.0 - h.hook);
  add(snout, 0.004 + 0.012 * h.blunt * r, 0.006 + 0.012 * h.blunt * r, 0.006, -h.hook * 1.8);
  const rings: V3[][] = rows.map(([z, rx, up, dn, cy]) => {
    const ring: V3[] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const c = Math.cos(a), sn = Math.sin(a);
      ring.push([c * rx, cy + (sn >= 0 ? sn * up : sn * dn), z]);
    }
    return ring;
  });
  const g = loft(rings);
  setUV(g, (x, _y, z) => SKIN_UV(x, z));
  return g;
}

/** 翼形（レンズ断面）のひれ。付け根から先へ細くなる。aFlap は付け根 0 → 先 1 */
function buildFlipper(opts: { side: number; x0: number; y0: number; z0: number; len: number; sweep: number; chord: number; thick: number; droop: number; flap: number }, detail: 0 | 1): THREE.BufferGeometry {
  const { side, x0, y0, z0, len, sweep, chord, thick, droop, flap } = opts;
  const nS = detail ? 3 : 7;
  const nC = detail ? 3 : 4; // 前縁→後縁の分割（上面）。輪は上面＋下面
  const rings: V3[][] = [];
  for (let i = 0; i <= nS; i++) {
    const s = i / nS;
    const x = x0 + len * Math.cos(sweep) * s;
    const zLead = z0 + chord * 0.35 - len * Math.sin(sweep) * s;
    const c = chord * Math.pow(Math.max(0, 1 - Math.pow(s, 1.7)), 0.75) * (0.55 + 0.45 * Math.min(1, s * 5));
    const th = thick * Math.pow(Math.max(0, 1 - s), 0.55) + 0.003;
    const y = y0 - droop * s * s;
    const ring: V3[] = [];
    for (let k = 0; k <= nC; k++) { const a = k / nC; ring.push([side * x, y + th * Math.sin(Math.PI * Math.pow(a, 0.7)), zLead - c * a]); }
    for (let k = nC - 1; k >= 1; k--) { const a = k / nC; ring.push([side * x, y - th * 0.8 * Math.sin(Math.PI * a), zLead - c * a]); }
    rings.push(ring);
  }
  const g = loft(rings, false, true);
  setUV(g, (x, _y, z) => SKIN_UV(x, z));
  const xr0 = x0, xr1 = x0 + len * Math.cos(sweep);
  setAttr(g, 'aFlap', (x) => Math.pow(clamp01((Math.abs(x) - xr0) / (xr1 - xr0)), 1.2) * flap);
  return g;
}

function buildEyes(s: TurtleSpec, detail: 0 | 1): THREE.BufferGeometry[] {
  if (detail) return [];
  const h = s.head;
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const e = new THREE.SphereGeometry(0.014 * Math.sqrt(h.r), 6, 4);
    e.translate(side * (0.075 * h.r + 0.012), 0.03 * h.r + 0.012, 0.58 + h.beak * 0.2);
    setUV(e, (x, _y, z) => SKIN_UV(x, z));
    setAttr(e, 'aFin', () => 2);
    out.push(e);
  }
  return out;
}

export function buildSeaTurtle(spec: TurtleSpec = DEFAULT_SPEC, detail: 0 | 1 = 0): THREE.BufferGeometry {
  const leather = spec.kind === 'leatherback';
  const parts: THREE.BufferGeometry[] = [buildShell(spec, detail), buildHead(spec, detail), ...buildEyes(spec, detail)];
  for (const side of [-1, 1]) {
    parts.push(buildFlipper({
      side, x0: leather ? 0.3 : 0.33, y0: 0.0, z0: leather ? 0.28 : 0.24, len: spec.flipper, sweep: leather ? 0.3 : 0.42,
      chord: leather ? 0.2 : 0.27, thick: leather ? 0.022 : 0.028, droop: leather ? 0.05 : 0.03, flap: 1,
    }, detail));
    // 後ひれ：短い舵形（羽ばたきは小さい）
    parts.push(buildFlipper({
      side, x0: 0.17, y0: -0.005, z0: -0.38, len: leather ? 0.22 : 0.18, sweep: 0.85, chord: leather ? 0.13 : 0.11, thick: 0.012, droop: 0.01, flap: 0.4,
    }, detail));
  }
  return finalize(parts);
}

/** 塗りの仕上げ：甲板の境目の線（アオ・アカ・タイマイ）、縦の稜と白い斑点（オサガメ）。`def.paint` の後に呼ぶ（旧 UV の割り当てに合わせた投影） */
export function paintTurtleMarks(p: Paint, spec: TurtleSpec) {
  const g = p.g;
  const X = (x: number) => (x * 0.8 + 0.5) * p.W;
  const Y = (z: number) => (1 - (SHELL_V(z) + 0.5)) * p.H;
  const line = (pts: [number, number][]) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)))); g.stroke(); };
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (spec.kind === 'leatherback') {
    g.strokeStyle = 'rgba(225,225,235,0.5)';
    g.lineWidth = Math.max(1.5, p.W / 140);
    for (let r = 0; r < spec.ridges; r++) {
      const ur = (r - (spec.ridges - 1) / 2) / ((spec.ridges + 1) / 2);
      const x = ur * 0.4 * spec.wide;
      line([[x * 0.2, -0.46], [x * 0.85, -0.2], [x, 0.05], [x * 0.9, 0.3], [x * 0.5, 0.45]]);
    }
    g.fillStyle = 'rgba(235,235,245,0.55)';
    for (let i = 0; i < 70; i++) {
      const x = (p.rnd() - 0.5) * 0.7, z = (p.rnd() - 0.5) * 0.9;
      g.beginPath(); g.arc(X(x), Y(z), 1 + p.rnd() * 1.4, 0, Math.PI * 2); g.fill();
    }
  } else {
    const hawks = spec.kind === 'hawksbill';
    g.strokeStyle = hawks ? 'rgba(20,10,0,0.6)' : 'rgba(30,20,10,0.5)';
    g.lineWidth = Math.max(1.5, p.W / 120);
    const w = spec.wide;
    // 椎甲板 5 枚（中央の列）と肋甲板 4 対
    const zs = [0.38, 0.22, 0.04, -0.14, -0.3, -0.42];
    const xv = [0.1, 0.13, 0.13, 0.11, 0.07, 0.04].map((v) => v * w);
    for (let k = 0; k < zs.length; k++) line([[-xv[k], zs[k]], [xv[k], zs[k]]]);
    for (const sd of [-1, 1]) {
      line(zs.map((z, k) => [sd * xv[k], z] as [number, number]));
      for (let k = 0; k < zs.length - 1; k++) {
        const xe = (0.36 - k * 0.025) * w;
        line([[sd * xv[k], zs[k]], [sd * xe, zs[k] - 0.12]]);
      }
      // 縁甲板の輪郭
      line([[sd * 0.37 * w, 0.3], [sd * 0.395 * w, 0.1], [sd * 0.37 * w, -0.12], [sd * 0.28 * w, -0.34]]);
    }
    line([[-0.14 * w, 0.43], [0, 0.38], [0.14 * w, 0.43]]); // 項甲板
  }
  g.restore();
}
