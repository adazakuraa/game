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
import { buildEye, eyeNormal, swatchUV, paintEyeSwatch, EYE, LEGACY_A } from './eyes';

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
  /** R-3：色と模様（`paintTurtleMarks` が画像に塗る。`def.paint` は地色だけ） */
  look: TurtleLook;
};
/** 色と模様の指定（実物の写真に寄せた値） */
export type TurtleLook = {
  shell: string; glow: string; streak: string; dark: string; rim: string; belly: string;
  skin: string; scute: string; chin: string;
  /** 皮膚の暗い斑（タイマイ）／白い斑（オサガメ）の色と数 */
  blotch?: string; blotchN?: number;
  /** オサガメの頭の淡いピンクの斑 */
  pink?: boolean;
};

export const TURTLE_SPEC: Record<string, TurtleSpec> = {
  // R-3：写真（アオウミガメ 3 枚：丸みの強い高いドーム・太く丸い頭・暗い皮膚に淡い鱗の輪郭）に寄せた
  turtle: {
    kind: 'green', wide: 0.9, dome: 1.12, flipper: 0.62, saw: 0, ridges: 0, head: { r: 1.0, beak: 0.08, hook: 0, blunt: 0.8 },
    look: { shell: '#634e26', glow: '#826430', streak: 'rgba(214,176,100,0.42)', dark: 'rgba(36,22,8,0.32)', rim: '#b4a06a', belly: '#e6d9a8', skin: '#3e3020', scute: 'rgba(228,212,164,0.85)', chin: '#d6c690' },
  },
  // アカウミガメ：赤褐色の甲羅・黄色い縁・大きく四角い頭と太いくちばし
  akaumigame: {
    kind: 'loggerhead', wide: 0.86, dome: 1.1, flipper: 0.58, saw: 0, ridges: 0, head: { r: 1.3, beak: 0.1, hook: 0.012, blunt: 1 },
    look: { shell: '#8a4e24', glow: '#b06a34', streak: 'rgba(232,160,88,0.45)', dark: 'rgba(58,22,8,0.42)', rim: '#d8b062', belly: '#e8d29a', skin: '#b4824a', scute: 'rgba(240,220,150,0.9)', chin: '#eedcaa', blotch: 'rgba(150,66,28,0.8)', blotchN: 24 },
  },
  // タイマイ：べっ甲（琥珀の地に暗褐色の放射状の筋）・細くとがった頭と鷲の嘴・皮膚は黄色に黒い斑
  taimai: {
    kind: 'hawksbill', wide: 0.8, dome: 1.0, flipper: 0.56, saw: 0.07, ridges: 0, head: { r: 0.72, beak: 0.24, hook: 0.04, blunt: 0.2 },
    look: { shell: '#9c6a26', glow: '#c48c3a', streak: 'rgba(238,184,84,0.6)', dark: 'rgba(36,18,6,0.72)', rim: '#e8c860', belly: '#efd890', skin: '#d8b66a', scute: 'rgba(70,44,20,0.75)', chin: '#eedfa0', blotch: 'rgba(30,20,12,0.9)', blotchN: 22 },
  },
  // オサガメ：革質で黒に近い青灰・白い斑点・稜は淡い線・頭にピンクの斑
  osagame: {
    kind: 'leatherback', wide: 0.8, dome: 1.1, flipper: 0.85, saw: 0, ridges: 7, head: { r: 1.2, beak: 0.04, hook: 0, blunt: 1, leather: true },
    look: { shell: '#1e1f26', glow: '#30313a', streak: 'rgba(140,140,156,0.3)', dark: 'rgba(0,0,0,0.5)', rim: '#3a3a44', belly: '#c2bec6', skin: '#25262d', scute: 'rgba(225,225,235,0.0)', chin: '#8a8890', blotch: 'rgba(232,232,244,0.8)', blotchN: 70, pink: true },
  },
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
/**
 * ひれ・頭・首の UV：左右の端の帯（u<0.14 と u>0.86。甲羅は 0.156〜0.844 しか使わない）。R-3 で 1 点の線から 2 次元の面に広げた。
 * ひれ：u＝付け根→先（|x|）、v＝後縁→前縁（z）で画像の上半分。頭：u＝首→吻（z）、v＝あご→頭の上（y）で画像の下半分。
 * 左右は端を分ける（右＝0.87〜0.98、左＝その鏡）。
 */
const band = (x: number, a: number): number => (x >= 0 ? 0.87 + 0.11 * clamp01(a) : 0.13 - 0.11 * clamp01(a));
const FLIPPER_UV = (x: number, z: number): [number, number] => [band(x, (Math.abs(x) - 0.3) / 0.75), 0.55 + 0.4 * clamp01((z + 0.5) / 0.9)];
const HEAD_UV = (x: number, y: number, z: number, h: number): [number, number] => [band(x, (z - 0.38) / 0.42), 0.1 + 0.35 * clamp01((y + 0.07 * h) / (0.15 * h))];
/** 目・小さな部品の UV（旧と同じ：端の 1 点） */
const SKIN_UV = (x: number, z: number): [number, number] => [x >= 0 ? 0.9 : 0.1, 0.62 + 0.2 * clamp01(z * 0.5 + 0.5)];

/** 甲羅の輪郭（幅）と高さ。t：0＝尾、1＝頭 */
function shellCurves(s: TurtleSpec) {
  const leather = s.kind === 'leatherback';
  const hawks = s.kind === 'hawksbill';
  const logger = s.kind === 'loggerhead';
  const wPts: Pts = leather
    ? [[0, 0.0], [0.177, 0.209], [0.313, 0.328], [0.462, 0.403], [0.587, 0.428], [0.748, 0.413], [0.81, 0.388], [0.88, 0.344], [0.966, 0.231], [1, 0.163]] // R-3 補：真上の図（実測 幅／長さ＝0.68、最大幅は尾から 59%、前の肩は広く尾は点）
    : hawks
      ? [[0, 0.01], [0.06, 0.13], [0.25, 0.32], [0.5, 0.42], [0.7, 0.41], [0.88, 0.3], [0.97, 0.18], [1, 0.1]]
      : logger
        ? [[0, 0.02], [0.06, 0.15], [0.2, 0.3], [0.45, 0.415], [0.66, 0.44], [0.83, 0.38], [0.95, 0.27], [1, 0.14]]
        : [[0, 0.03], [0.05, 0.17], [0.2, 0.33], [0.45, 0.425], [0.65, 0.44], [0.82, 0.39], [0.94, 0.29], [1, 0.16]];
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
    if (s.saw > 0 && !detail && t < 0.7 && i > 0 && i < nz) w *= 1 + s.saw * (i % 2 ? 1 : -1) * (1 - t / 0.7);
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
  setUV(g, (x, y, z) => HEAD_UV(x, y, z, h.r));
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
  setUV(g, (x, _y, z) => FLIPPER_UV(x, z));
  const xr0 = x0, xr1 = x0 + len * Math.cos(sweep);
  setAttr(g, 'aFlap', (x) => Math.pow(clamp01((Math.abs(x) - xr0) / (xr1 - xr0)), 1.2) * flap);
  return g;
}

function buildEyes(s: TurtleSpec, detail: 0 | 1): THREE.BufferGeometry[] {
  if (detail) return [];
  const h = s.head;
  const out: THREE.BufferGeometry[] = [];
  const r = 0.014 * Math.sqrt(h.r);
  for (const side of [-1, 1]) {
    // 目（MF-E：形は life/eyes.ts）。以前の球と同じ中心・大きさ。角膜は画像の隅の目の見本（paintTurtleMarks）へ、縁は皮膚の色
    const ctr = new THREE.Vector3(side * (0.075 * h.r + 0.012), 0.03 * h.r + 0.012, 0.58 + h.beak * 0.2);
    const n = eyeNormal(side, 0.2);
    const a = LEGACY_A * r;
    for (const e of buildEye({ c: ctr.clone().addScaledVector(n, -EYE.bulge * a), n, f: new THREE.Vector3(0, 0, 1) }, { a, detail, small: true, uv: (da, db) => swatchUV(da, db, a) })) {
      if (e.userData.eye) setAttr(e, 'aFin', () => 2);
      else setUV(e, (x, _y, z) => SKIN_UV(x, z));
      out.push(e);
    }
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
      side, x0: 0.17, y0: -0.005, z0: -0.38, len: leather ? 0.24 : 0.21, sweep: 0.85, chord: leather ? 0.15 : 0.14, thick: 0.012, droop: 0.01, flap: 0.4,
    }, detail));
  }
  return finalize(parts);
}

/**
 * 塗りの仕上げ（R-3 で全面を担当）：`def.paint` の地色の上に、甲羅の上面（甲板の筋・縁）、腹甲、左右の端の帯（頭・ひれの皮膚）を塗る。
 * 色と模様は `spec.look`。甲板の境目（アオ・アカ・タイマイ）と縦の稜・白い斑点（オサガメ）の線も引く（旧 UV の割り当てに合わせた投影）。
 */
export function paintTurtleMarks(p: Paint, spec: TurtleSpec) {
  const g = p.g, L = spec.look;
  const X = (x: number) => (x * 0.8 + 0.5) * p.W;
  const Y = (z: number) => (1 - (SHELL_V(z) + 0.5)) * p.H;
  const line = (pts: [number, number][]) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)))); g.stroke(); };
  const leather = spec.kind === 'leatherback';
  const hawks = spec.kind === 'hawksbill';
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  // --- 腹甲（画像の下半分）：明るい色、縁へ向かって少し暗く
  const bg = g.createLinearGradient(0, p.H * 0.5, 0, p.H);
  bg.addColorStop(0, L.belly); bg.addColorStop(0.5, L.belly); bg.addColorStop(1, L.belly);
  g.fillStyle = bg; g.fillRect(0, p.H * 0.5, p.W, p.H * 0.5);
  if (leather) { g.fillStyle = 'rgba(30,30,40,0.35)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(p.rnd() * p.W * 0.85 + p.W * 0.08, p.H * (0.52 + p.rnd() * 0.46), 3 + p.rnd() * 9, 2 + p.rnd() * 5, 0, 0, Math.PI * 2); g.fill(); } }
  // --- 甲羅の上面（画像の上半分）
  g.fillStyle = L.shell; g.fillRect(0, 0, p.W, p.H * 0.5);
  const { W: Wc } = shellCurves(spec);
  const half = (z: number) => Wc(z + 0.5) * spec.wide;
  if (!leather) {
    // 甲板の中心：明るい光（glow）と、縁へ放射する筋
    const zs = [0.38, 0.22, 0.04, -0.14, -0.3, -0.42];
    const xv = [0.1, 0.13, 0.13, 0.11, 0.07, 0.04].map((v) => v * spec.wide);
    const centers: [number, number, number][] = [];
    for (let k = 0; k < zs.length - 1; k++) {
      const zc = (zs[k] + zs[k + 1]) / 2;
      centers.push([0, zc, 0.07]);
      for (const sd of [-1, 1]) centers.push([sd * ((xv[k] + (0.36 - k * 0.025) * spec.wide) / 2 + 0.02), zc - 0.04, 0.1]);
    }
    for (const [cx, cz, r] of centers) {
      const gr = g.createRadialGradient(X(cx), Y(cz), 1, X(cx), Y(cz), r * p.W);
      gr.addColorStop(0, L.glow); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.75;
      g.fillStyle = gr; g.beginPath(); g.ellipse(X(cx), Y(cz), r * p.W, r * p.W * 0.85, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      // 筋：中心から外へ向かう扇形（肋甲板は体の外側へ・やや後ろへ、椎甲板は前後へ）。細く・薄く
      const n = hawks ? 14 : spec.kind === 'green' ? 6 : 9;
      const base = cx === 0 ? (Math.abs(cz) > 0 ? Math.PI / 2 : 0) : Math.atan2(-0.35, Math.sign(cx));
      for (let k = 0; k < n; k++) {
        const a = base + (cx === 0 ? (k % 2 ? 0 : Math.PI) : 0) + (p.rnd() - 0.5) * 1.5;
        const r0 = r * 0.2, r1 = r * (0.8 + p.rnd() * 0.8);
        g.strokeStyle = hawks ? (k % 3 ? L.dark : L.streak) : (k % 3 ? L.streak : L.dark);
        g.lineWidth = hawks ? 1.4 + p.rnd() * 1.6 : 0.8 + p.rnd() * 1.0;
        g.beginPath(); g.moveTo(X(cx + Math.cos(a) * r0), Y(cz + Math.sin(a) * r0)); g.lineTo(X(cx + Math.cos(a) * r1), Y(cz + Math.sin(a) * r1)); g.stroke();
      }
    }
    // 縁（縁甲板）：輪郭に沿った帯
    g.strokeStyle = L.rim; g.lineWidth = Math.max(2.5, p.W / 55);
    for (const sd of [-1, 1]) {
      g.beginPath();
      for (let k = 0; k <= 24; k++) { const z = -0.5 + k / 24; const x = sd * half(z) * 0.985; k ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)); }
      g.stroke();
    }
    g.beginPath();
    for (let k = -1; k <= 1; k += 0.1) { const z = 0.5, x = k * half(0.5) * 0.9; k > -1 ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)); }
    g.stroke();
    // 甲板の境目
    g.strokeStyle = hawks ? 'rgba(30,14,2,0.6)' : 'rgba(28,18,8,0.5)';
    g.lineWidth = Math.max(1.5, p.W / 120);
    const w = spec.wide;
    for (let k = 0; k < zs.length; k++) line([[-xv[k], zs[k]], [xv[k], zs[k]]]);
    for (const sd of [-1, 1]) {
      line(zs.map((z, k) => [sd * xv[k], z] as [number, number]));
      for (let k = 0; k < zs.length - 1; k++) {
        const xe = (0.36 - k * 0.025) * w;
        line([[sd * xv[k], zs[k]], [sd * xe, zs[k] - 0.12]]);
      }
      line([[sd * 0.37 * w, 0.3], [sd * 0.395 * w, 0.1], [sd * 0.37 * w, -0.12], [sd * 0.28 * w, -0.34]]);
    }
    line([[-0.14 * w, 0.43], [0, 0.38], [0.14 * w, 0.43]]); // 項甲板
  } else {
    // 革質：うっすらした灰色のまだら、淡い稜の線、背の白い斑点
    g.fillStyle = L.streak;
    for (let i = 0; i < 60; i++) { g.beginPath(); g.ellipse(X((p.rnd() - 0.5) * 0.6), Y((p.rnd() - 0.5) * 0.95), 3 + p.rnd() * 9, 2 + p.rnd() * 5, p.rnd() * 3, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(225,225,235,0.5)';
    g.lineWidth = Math.max(1.5, p.W / 140);
    for (let r = 0; r < spec.ridges; r++) {
      const ur = (r - (spec.ridges - 1) / 2) / ((spec.ridges + 1) / 2);
      const x = ur * 0.4 * spec.wide;
      line([[x * 0.2, -0.46], [x * 0.85, -0.2], [x, 0.05], [x * 0.9, 0.3], [x * 0.5, 0.45]]);
    }
    g.fillStyle = 'rgba(235,235,245,0.5)';
    for (let i = 0; i < 40; i++) {
      const x = (p.rnd() - 0.5) * 0.6, z = (p.rnd() - 0.5) * 0.9;
      g.beginPath(); g.arc(X(x), Y(z), 1 + p.rnd() * 1.3, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();
  paintTurtleSkin(p, spec);
  // 目（MF-E）：画像の左上の隅の見本（角膜の UV が引く）。暗い褐色の虹彩に丸い瞳孔
  paintEyeSwatch(g, p.W, p.H, { iris: '#2e1e12', ring: '#8a6a3a', pupil: 'round' });
}

/** 左右の端の帯（u>0.86 を右、その鏡を左）：頭（画像の下半分）とひれ（上半分）の皮膚 */
function paintTurtleSkin(p: Paint, spec: TurtleSpec) {
  const g = p.g, L = spec.look;
  const leather = spec.kind === 'leatherback';
  const x0 = p.W * 0.86, bw = p.W * 0.14;
  for (const mirror of [false, true]) {
    g.save();
    if (mirror) { g.translate(p.W, 0); g.scale(-1, 1); }
    // 地色
    g.fillStyle = L.skin; g.fillRect(x0, 0, bw, p.H);
    // 頭（下半分の y 0.55H〜0.9H：上が頭の上、下があご）：下へ向かって首・あごの色
    const hy0 = p.H * 0.55, hy1 = p.H * 0.9;
    const hg = g.createLinearGradient(0, hy0, 0, hy1);
    hg.addColorStop(0, L.skin); hg.addColorStop(0.7, L.skin); hg.addColorStop(0.92, L.chin); hg.addColorStop(1, L.chin);
    g.fillStyle = hg; g.fillRect(x0, hy0 - 2, bw, hy1 - hy0 + 4);
    if (leather && L.pink) { g.fillStyle = 'rgba(226,150,160,0.7)'; g.beginPath(); g.ellipse(x0 + bw * 0.5, hy0 + (hy1 - hy0) * 0.08, bw * 0.16, (hy1 - hy0) * 0.06, 0, 0, Math.PI * 2); g.fill(); }
    // 鱗の輪郭（頭）：小さい不規則な升目。ひれ：細長い鱗
    if (L.scute !== 'rgba(225,225,235,0.0)') {
      g.strokeStyle = L.scute; g.lineWidth = 0.8; g.globalAlpha = 0.55;
      const cell = (ax: number, ay: number, aw: number, ah: number, sx: number, sy: number) => {
        for (let yy = ay; yy < ay + ah; yy += sy) {
          for (let xx = ax; xx < ax + aw; xx += sx) {
            g.beginPath(); g.ellipse(xx + sx / 2 + (p.rnd() - 0.5) * 1.5, yy + sy / 2 + (p.rnd() - 0.5) * 1.5, sx * (0.4 + p.rnd() * 0.15), sy * (0.4 + p.rnd() * 0.15), 0, 0, Math.PI * 2); g.stroke();
          }
        }
      };
      cell(x0, hy0, bw, (hy1 - hy0) * 0.7, 4.5, 4.5);
      cell(x0, 0, bw, p.H * 0.5, 4.5, 5.5);
      g.globalAlpha = 1;
      // ひれの縁（前縁・後縁と先）に淡い帯
      g.fillStyle = L.scute; g.globalAlpha = 0.35;
      g.fillRect(x0, p.H * 0.05, bw, 2); g.fillRect(x0 + bw - 2, 0, 2, p.H * 0.5);
      g.globalAlpha = 1;
    }
    // 斑：タイマイ＝皮膚の暗い斑（頭・ひれ）、オサガメ＝白い斑点
    if (L.blotch) {
      g.fillStyle = L.blotch;
      const n = L.blotchN ?? 20;
      for (let i = 0; i < n; i++) {
        const inHead = i % 3 === 0;
        const yy = inHead ? hy0 + p.rnd() * (hy1 - hy0) * 0.62 : p.rnd() * p.H * 0.5;
        const rr = leather ? 0.8 + p.rnd() * 1.2 : 1.6 + p.rnd() * 2.4;
        g.beginPath(); g.ellipse(x0 + p.rnd() * bw, yy, rr, rr * (leather ? 1 : 1.3), 0, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }
}
