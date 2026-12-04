import * as THREE from 'three';

/**
 * (109) MF-E：目の共通の作り（docs/DESIGN-FISH-GROUPS.md §8.2）。
 * 硬骨魚（models.ts の buildFish）・サメ（sharks.ts）・哺乳類（mammals.ts）・ウミガメ（turtles.ts）・エイ（rays.ts）の目の
 * **形（角膜＋眼窩の縁）・塗り（虹彩＋瞳孔）・位置と大きさの決め方**をここに 1 つにまとめる。呼び出しは各 builder から。
 * 光の映り込みは creatures.ts のシェーダの目の分岐（aFin = 2）。新しい材質・defines は足さない。
 */

// ---------------------------------------------------------------------------- 指定（EyeSpec）

export type EyePupil = 'round' | 'notch' | 'slit';
export type EyeKind = 'cap' | 'tube';

/** 目の位置・大きさ・向き・塗りの型（§8.2-1）。at・y・d は頭の長さ・その位置の胴の高さを物差しにする */
export type EyeSpec = {
  /** 吻端から目の中心までの距離 ÷ 頭の長さ（多くの魚で 0.25〜0.4） */
  at: number;
  /** 目の中心の高さ：その位置の胴の高さの中での割合（−1 腹 … 0 中心 … +1 背。多くの魚で +0.25〜+0.45、頭の上の魚は +0.8〜+1） */
  y: number;
  /** 目の直径（角膜の最大幅）÷ 頭の長さ（ハタ 0.15〜0.2、タイ 0.25〜0.3、大目の夜行性 0.4〜0.5） */
  d: number;
  /** 目の向きの外への開き（0 真横 … 1 真上） */
  out: number;
  /** 瞳孔の型：丸（魚）・前の切れ込み（ハタ・カレイ・エイ）・縦長（サメ） */
  pupil: EyePupil;
  /** 'cap'＝頭に収まった角膜、'tube'＝短い円柱の上に角膜（筒の目：深海魚） */
  kind: EyeKind;
  /** 角膜のふくらみ：中心が頭の表面から出る量（目の半径に対する割合。既定 0.3、平らな目 0.15、飛び出す目 0.5） */
  bulge?: number;
};

/** FishShape.eye に書く指定（一部だけ書いてよい。書かない欄は今の `eyes`・`eyeT` から読み替えた値になる） */
export type EyeDef = Partial<EyeSpec> & {
  /** 頭の長さ（体長 = 1 に対する割合）。at・d の物差し。E2 の head.L があればそちら、なければグループの既定 */
  headL?: number;
};

/** 検査用：目を作らない（目以外のジオメトリが前後で同じことを比べる。scripts/fish-geometry-hash.mts --noeye が立てる） */
export const eyesOff = (): boolean => !!(globalThis as { __NOEYE?: boolean }).__NOEYE;

export const DEFAULT_HEAD_L = 0.3;

/** 今の球の見える面の最大の半径＝ r·sin(acos(0.4))。今の `eyes`（半径÷体高）を角膜の最大の半径へ読み替える係数 */
export const LEGACY_A = Math.sqrt(1 - 0.4 * 0.4);

/** 数値の置き場：形・塗りの定数（調整はここだけ） */
export const EYE = {
  /** 角膜の法線方向の半軸（最大の半径 a に対する割合）。小さいほど平たい */
  flat: 0.6,
  /** 角膜のふくらみの既定（中心が表面から出る量 ÷ a） */
  bulge: 0.3,
  /** 分割：[周, 縦]（L0／体長 0.4m 未満）。縁の分割 */
  seg: { big: [12, 4, 12], small: [10, 3, 8] } as Record<string, number[]>,
  /** 眼窩の縁：内側の半径（表面での角膜の半径に対する割合）・外側の半径・内側の持ち上げ（a に対する割合） */
  rim: { inner: 0.96, outer: 1.32, lift: 0.1, ao: 0.5 },
  /** 筒の目の筒の長さ（a に対する割合）と、筒の三角形の分割 */
  tube: { len: 1.1, seg: 8 },
  /** 虹彩の円の半径＝角膜の最大の半径 a（横から見た投影をそのまま写すので L1 の塗りと大きさが合う） */
  uvK: 1,
  /** 瞳孔の直径 ÷ 虹彩の直径（0.45〜0.55） */
  pupilK: 0.5,
  /** L1 用に残す小さな白い点（半径 ÷ a、不透明度） */
  dot: { r: 0.1, alpha: 0.3 },
};

export type ResolvedEye = {
  spec: EyeSpec;
  /** 頭の長さ（体長 = 1） */
  headL: number;
  /** 目の中心の位置 t（体の長さ方向。吻端 = 1） */
  t: number;
  /** 角膜の最大の半径 a（体長 = 1 の長さ） */
  a: number;
  /** 目の高さの割合（EyeSpec.y と同じ） */
  yK: number;
};

/**
 * 今の `eyes`（半径÷体高 H）・`eyeT` から EyeSpec へ読み替え、`def`（FishShape.eye）で上書きする。
 * `def` に at・y・d がなければ、今の値をそのまま（丸め誤差も出さずに）使うので、位置と大きさは今と同じになる。
 */
export function resolveEye(def: EyeDef | undefined, legacy: { eyes?: number; eyeT?: number; H: number }): ResolvedEye {
  const headL = def?.headL ?? DEFAULT_HEAD_L;
  const eyeT = legacy.eyeT ?? 0.86;
  const aLegacy = LEGACY_A * (legacy.eyes ?? 0.09) * legacy.H;
  const t = def?.at !== undefined ? 1 - def.at * headL : eyeT;
  const a = def?.d !== undefined ? (def.d * headL) / 2 : aLegacy;
  const yK = def?.y ?? 0.22;
  return {
    headL, t, a, yK,
    spec: {
      at: def?.at ?? (1 - eyeT) / headL, y: yK, d: def?.d ?? (2 * aLegacy) / headL,
      out: def?.out ?? 0, pupil: def?.pupil ?? 'round', kind: def?.kind ?? 'cap', bulge: def?.bulge,
    },
  };
}

/** FishShape.eye の重ね方（グループの既定 → プラン → 種の上書き）。欄ごとに重ねる */
export function mergeEye(...defs: (EyeDef | undefined)[]): EyeDef | undefined {
  let r: EyeDef | undefined;
  for (const d of defs) if (d) r = { ...r, ...d };
  return r;
}

// ---------------------------------------------------------------------------- 形（角膜と眼窩の縁）

type Part = THREE.BufferGeometry;

export type EyeFrame = {
  /** 頭の表面の、目の中心の点 */
  c: THREE.Vector3;
  /** 外向きの法線（単位ベクトル） */
  n: THREE.Vector3;
  /** 吻のほうを向く接線（単位ベクトル。法線に直交でなくてもよい） */
  f: THREE.Vector3;
};

export type EyeBuildOpts = {
  /** 角膜の最大の半径 a（体長 = 1 の長さ） */
  a: number;
  detail: 0 | 1;
  /** 体長 0.4m 未満（分割を粗くする） */
  small?: boolean;
  kind?: EyeKind;
  bulge?: number;
  /** 角膜の頂点の UV を決める。da＝吻のほうへの変位、db＝上への変位（どちらも体長 = 1 の長さ、中心からの差） */
  uv?: (da: number, db: number) => [number, number];
};

function setAttr1(g: Part, name: string, fn: (i: number) => number) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = fn(i);
  g.setAttribute(name, new THREE.BufferAttribute(a, 1));
}

/**
 * 角膜（`userData.eye` = true → aFin 2）と眼窩の縁（`userData.eyeRim` = true → 体の色・aFin 0・aAO 低め）を作る。
 * L1（detail 1）は形なし（塗りだけ）なので呼ばない。返すのはどちらも「組み立て前の部品」（UV・aBend・aFin は builder が足す）。
 */
export function buildEye(fr: EyeFrame, o: EyeBuildOpts): Part[] {
  if (eyesOff()) return [];
  const a = o.a;
  const small = !!o.small;
  const [ws, hs, rs] = small ? EYE.seg.small : EYE.seg.big;
  const bulge = o.bulge ?? EYE.bulge;
  const c = a * EYE.flat;
  const h = bulge * a;
  const tube = o.kind === 'tube' ? EYE.tube.len * a : 0;
  // 基底：x＝吻のほうの接線、y＝外向きの法線、z＝それらの外積
  const n = fr.n.clone().normalize();
  const t1 = fr.f.clone().sub(n.clone().multiplyScalar(fr.f.dot(n))).normalize();
  const t2 = new THREE.Vector3().crossVectors(t1, n);
  const M = new THREE.Matrix4().makeBasis(t1, n, t2).setPosition(fr.c);

  // 角膜：平たい楕円体のうち、頭の表面（法線方向の座標 −h）より外側
  const th0 = Math.acos(Math.max(-0.95, Math.min(0.95, -h / c)));
  const cor = new THREE.SphereGeometry(1, ws, hs, 0, Math.PI * 2, 0, th0);
  cor.scale(a, c, a);
  cor.translate(0, h + tube, 0);
  cor.applyMatrix4(M);
  cor.userData.eye = true;
  if (o.uv) {
    const p = cor.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    const up = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      up.set(p.getX(i), p.getY(i), p.getZ(i)).sub(fr.c);
      // 横から見た投影：吻のほうへの変位と、世界の上への変位（真上を向く目は、面の中の直交する向き）
      const [u, v] = o.uv(up.dot(t1), Math.abs(n.y) < 0.7 ? up.y : up.dot(t2));
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    cor.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const out: Part[] = [cor];

  // 眼窩の縁：目の周りの細い輪（内側が少し高い 1 列の帯）。体の色で、内側の aAO を下げて目との境に影を作る
  const rSurf = a * Math.sqrt(Math.max(0.05, 1 - (h / c) * (h / c)));
  const ri = rSurf * EYE.rim.inner, ro = rSurf * EYE.rim.outer;
  const pos: number[] = [], idx: number[] = [];
  for (let k = 0; k < rs; k++) {
    const ang = (k / rs) * Math.PI * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    pos.push(ri * ca, EYE.rim.lift * a, ri * sa, ro * ca, 0, ro * sa);
  }
  for (let k = 0; k < rs; k++) {
    const k2 = (k + 1) % rs;
    const i0 = k * 2, i1 = k * 2 + 1, j0 = k2 * 2, j1 = k2 * 2 + 1;
    idx.push(i0, i1, j0, j0, i1, j1);
  }
  const rim = new THREE.BufferGeometry();
  rim.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  rim.setIndex(idx);
  rim.applyMatrix4(M);
  rim.computeVertexNormals();
  rim.userData.eyeRim = true;
  setAttr1(rim, 'aFin', () => 0);
  setAttr1(rim, 'aAO', (i) => (i % 2 === 0 ? EYE.rim.ao : 1));
  out.push(rim);

  // 筒の目：表面から角膜までの短い円柱（体の色）
  if (tube > 0) {
    const cyl = new THREE.CylinderGeometry(a * 0.98, a * 1.02, tube, EYE.tube.seg, 1, true);
    cyl.translate(0, tube / 2, 0);
    cyl.applyMatrix4(M);
    cyl.userData.eyeRim = true;
    setAttr1(cyl, 'aFin', () => 0);
    out.push(cyl);
  }
  return out;
}

/** 角膜の外向きの向き：側面に出て（out 0）上へ開く（out 1）。side＝左右（−1／+1） */
export function eyeNormal(side: number, out: number): THREE.Vector3 {
  const e = Math.max(0, Math.min(1, out)) * (Math.PI / 2);
  return new THREE.Vector3(side * Math.cos(e), Math.sin(e), 0);
}

// ---------------------------------------------------------------------------- 塗り（虹彩と瞳孔）

function parseColor(c: string): [number, number, number] | null {
  let m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return [...m[1]].map((x) => parseInt(x + x, 16)) as [number, number, number];
  m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
  const r = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
  return r ? [+r[1], +r[2], +r[3]] : null;
}
const rgb = (v: [number, number, number]) => `rgb(${v.map((x) => Math.round(Math.max(0, Math.min(255, x)))).join(',')})`;

/** 色を a から b へ t だけ寄せる（読めない色はそのまま a） */
export function mixColor(a: string, b: string, t: number): string {
  const x = parseColor(a), y = parseColor(b);
  if (!x || !y) return a;
  return rgb([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/** 虹彩の内側の明るい輪の色：暗い虹彩は金のほうへ、明るい虹彩は白のほうへ寄せる */
export function irisRing(iris: string): string {
  const v = parseColor(iris);
  if (!v) return iris;
  const lum = (v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) / 255;
  return lum < 0.35 ? mixColor(iris, '#d8b868', 0.55) : mixColor(iris, '#fff4d0', 0.4);
}

export type EyeInk = { iris: string; ring?: string; pupil?: EyePupil };

/**
 * 画像の上に目を描く（中心 cx,cy、虹彩の半径 rx,ry＝画像の px。ry を変えれば楕円）。
 * 虹彩＝瞳孔の縁に明るい輪、外側へ暗くなる 2 色の放射状のぼかし＋細い筋、瞳孔＝虹彩の直径の 50%（丸・切れ込み・縦長）、
 * 白い点は L1 用にごく小さく不透明度 0.3（光は創造物のシェーダの映り込みで出す）。
 */
export function drawEyeDisc(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, ink: EyeInk): void {
  const ring = ink.ring ?? irisRing(ink.iris);
  g.save();
  g.translate(cx, cy);
  g.scale(rx, ry); // 以降は半径 1 の円
  // 虹彩：内側の明るい輪 → 虹彩の色 → 縁の暗い輪（角膜の縁）
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, ring);
  grad.addColorStop(0.46, ring);
  grad.addColorStop(0.62, mixColor(ring, ink.iris, 0.55));
  grad.addColorStop(0.86, mixColor(ink.iris, '#000000', 0.25));
  grad.addColorStop(1, mixColor(ink.iris, '#000000', 0.7));
  g.fillStyle = grad;
  g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  // 細い放射状の筋（うすく）
  g.strokeStyle = mixColor(ring, '#ffffff', 0.25);
  g.globalAlpha = 0.16;
  g.lineWidth = 0.045;
  for (let k = 0; k < 9; k++) {
    const an = (k / 9) * Math.PI * 2 + 0.3;
    g.beginPath();
    g.moveTo(Math.cos(an) * 0.54, Math.sin(an) * 0.54);
    g.lineTo(Math.cos(an) * 0.86, Math.sin(an) * 0.86);
    g.stroke();
  }
  g.globalAlpha = 1;
  // 瞳孔
  g.fillStyle = '#050505';
  const pr = EYE.pupilK;
  const pupil = ink.pupil ?? 'round';
  g.beginPath();
  if (pupil === 'slit') g.ellipse(0, 0, pr * 0.46, pr * 1.2, 0, 0, Math.PI * 2);
  else g.arc(0, 0, pr, 0, Math.PI * 2);
  g.fill();
  if (pupil === 'notch') {
    // 瞳孔の前（吻のほう）の小さな切れ込み
    g.beginPath(); g.ellipse(pr * 0.82, 0, pr * 0.5, pr * 0.34, 0, 0, Math.PI * 2); g.fill();
  }
  // L1 用の小さな点
  g.fillStyle = `rgba(255,255,255,${EYE.dot.alpha})`;
  g.beginPath(); g.arc(0.3, -0.3, EYE.dot.r, 0, Math.PI * 2); g.fill();
  g.restore();
}

// ---------------------------------------------------------------------------- 画像の隅の目の見本（サメ・ウミガメ・エイ）

/**
 * 体の画像に目を描く場所を持たない builder（サメ・ウミガメ・エイ）は、画像の左上の隅に目の見本を描き、目の UV をそこへ引く。
 * 隅の座標は UV（u,v）で、画像の縦横比 2:1（160×80・320×160）を前提に楕円で描く。サメのひれの帯（下端）・ウミガメの皮膚の帯（v ≤ 0.82）と重ならない。
 */
export const EYE_SWATCH = { cu: 0.045, cv: 0.915, ru: 0.04, rv: 0.08 };

/** 見本への UV：da・db は中心からの変位、a は角膜の最大の半径（同じ長さの単位） */
export function swatchUV(da: number, db: number, a: number): [number, number] {
  return [EYE_SWATCH.cu + (da / a) * EYE_SWATCH.ru, EYE_SWATCH.cv + (db / a) * EYE_SWATCH.rv];
}

/** 画像（Paint）の隅に目の見本を描く */
export function paintEyeSwatch(g: CanvasRenderingContext2D, W: number, H: number, ink: EyeInk): void {
  const S = EYE_SWATCH;
  drawEyeDisc(g, S.cu * W, (1 - S.cv) * H, S.ru * W, S.rv * H, ink);
}
