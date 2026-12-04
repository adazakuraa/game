import * as THREE from 'three';
import { finGrid, finalize, setAttr, type FinTrace, type FishLayout, type FishShape } from './models';
import { angles, capK, pchip, sstep, surfX, tube, type Part, type Prof, type Pts, type V3 } from './bodykit';
import type { Paint } from './paint';

/**
 * M-3（依頼 109）：ウツボ・ウナギ・ウミヘビ・リボン型の固有の体 `buildEel(spec, shape, detail, fixed)`（`life/eels.ts`）。
 *  - 型 6 つ：
 *    moray（ウツボ：太く角ばった頭・長い口の裂け目と歯の画像・背から尾を回りしりびれへつながる 1 枚のひれの膜・胸びれなし・鼻の管）／
 *    conger（アナゴ・ウナギ：細い頭・小さな胸びれ・背びれは体の途中から）／
 *    seasnake（ウミヘビ：小さな頭・細い首・櫂（かい）形に平たい尾）／
 *    ribbon（リュウグウノツカイ・サケガシラ・アカナマダ：側扁した帯・頭の冠・たてがみの背びれ・垂れ下がる腹びれ）／
 *    hagfish（ヌタウナギ：ひれなし・吻のひげ・尾のひれの襞だけ）／
 *    wolf（ウルフイール・オオカミウオ：大きな頭と太い顎・全長の背びれ・大きな胸びれ）。
 *  - 管は哺乳類・サメと同じ 4 曲線の管（`bodykit.tube`）。ひれの膜は `finGrid` の 1 枚。部品は全部 1 つのジオメトリ＝1 種 1 InstancedMesh。
 *  - 体は buildFish と同じ約束：長さ 1（z −0.5…0.5。+z が前）・横から見た投影の画像（UV は `buildShark` と同じ割り当て）。
 *    泳ぎの型・シェーダ・テクスチャの大きさは変えない（泳ぎは今の anguilliform のまま）。
 * 種の指定は `EEL_SPEC`（id → `EelSpec`、`SHARK_SPEC` と同じ形）。大きさ・色・塗りは今までどおり種の `fish`・`paint`。
 */

export type EelType = 'moray' | 'conger' | 'seasnake' | 'ribbon' | 'hagfish' | 'wolf';
export type EelSpec = {
  type: EelType;
  /** 頭の大きさの倍率（既定 1） */
  head?: number;
  /** 鼻の管：tube＝短い管（ウツボ）、horn＝角のような管（トラウツボ）、frill＝ひらひらした管（ハナヒゲウツボ） */
  nostril?: 'tube' | 'horn' | 'frill';
  /** ひれの膜の高さ（体の高さ H に対する比。既定は型ごと） */
  fin?: number;
  /** 頭の冠の高さ（体長に対する比。リボン型） */
  crest?: number;
  /** 垂れ下がる腹びれ（リュウグウノツカイ） */
  oars?: boolean;
  /** 小さな尾びれ（体長に対する比：長さ、高さ。サケガシラの上向きの尾） */
  tailFan?: [number, number];
  /** 胸びれの大きさ（体長に対する比。0＝なし。既定は型ごと） */
  pect?: number;
  /** 吻のひげの対の数（ヌタウナギ） */
  barbels?: number;
  /** 太めの体（オオカミウオ：断面の包絡線をふくらませる） */
  stout?: boolean;
  /** 口の裂け目を目の後ろまで描き、歯の列を描く */
  teeth?: boolean;
  /** M-3 写真での再調整（任意。無ければ従来どおり＝ジオメトリ不変）：体の高さ・幅の倍率、目の倍率、ひれの膜の始まり（t）、鼻の管の長さの倍率 */
  hk?: number;
  wk?: number;
  eyeK?: number;
  finA?: number;
  hornK?: number;
};

export const EEL_SPEC: Record<string, EelSpec> = {
  // M-3 写真での再調整（2026-12-04）：ひれの膜を低く・頭の後ろから、目を小さく、鼻の管・頭・胸びれ・体高を写真に合わせた
  moray: { type: 'moray', nostril: 'tube', teeth: true, eyeK: 0.45, fin: 0.6, finA: 0.85 },
  hanabirautsubo: { type: 'moray', nostril: 'tube', teeth: true, eyeK: 0.5, fin: 0.6, finA: 0.85 },
  torautsubo: { type: 'moray', nostril: 'horn', hornK: 0.55, teeth: true, eyeK: 0.75, fin: 0.6, finA: 0.85 },
  utsubo: { type: 'moray', nostril: 'tube', teeth: true, eyeK: 0.5, fin: 0.6, finA: 0.85 },
  hanahige: { type: 'moray', head: 0.8, nostril: 'frill', fin: 0.7 },
  zebrautsubo: { type: 'moray', head: 0.9, nostril: 'tube', eyeK: 0.7, fin: 0.6, finA: 0.85 },
  maanago: { type: 'conger', teeth: true, hk: 0.85, wk: 0.85 },
  unagi: { type: 'conger', teeth: true, eyeK: 0.7 },
  erabuumihebi: { type: 'seasnake', head: 0.55, eyeK: 0.6 },
  oarfish: { type: 'ribbon', crest: 0.05, oars: true, fin: 0.9, hk: 1.3, eyeK: 0.65 },
  sakegashira: { type: 'ribbon', crest: 0.04, tailFan: [0.06, 0.07], fin: 0.7, hk: 1.25, eyeK: 0.75 },
  akanamada: { type: 'ribbon', crest: 0.09, fin: 0.8 },
  nutaunagi: { type: 'hagfish', barbels: 3, eyeK: 0.35 },
  wolfeel: { type: 'wolf', head: 1.6, teeth: true, pect: 0.13 },
  ookamiuo: { type: 'wolf', head: 0.9, stout: true, teeth: true, pect: 0.16, eyeK: 0.8 },
};

// 型ごとの胴の包絡線（t：0＝尾 → 1＝吻。半径の割合）
const ENV: Record<EelType, Pts> = {
  moray: [[0, 0.04], [0.08, 0.3], [0.25, 0.7], [0.5, 1], [0.7, 1], [0.8, 0.95], [1, 0.9]],
  conger: [[0, 0.04], [0.1, 0.35], [0.3, 0.8], [0.55, 1], [0.8, 0.95], [1, 0.8]],
  seasnake: [[0, 0.2], [0.2, 0.65], [0.4, 0.92], [0.6, 1], [0.8, 0.78], [0.92, 0.5], [1, 0.5]],
  ribbon: [[0, 0.03], [0.2, 0.7], [0.5, 1], [0.8, 0.95], [0.94, 0.85], [1, 0.7]],
  hagfish: [[0, 0.1], [0.1, 0.45], [0.3, 0.9], [0.55, 1], [0.85, 0.85], [1, 0.6]],
  wolf: [[0, 0.04], [0.1, 0.3], [0.3, 0.62], [0.5, 0.82], [0.7, 0.92], [0.82, 1], [1, 0.85]],
};
const ENV_STOUT: Pts = [[0, 0.1], [0.1, 0.5], [0.3, 0.88], [0.55, 1], [0.8, 0.96], [1, 0.8]];

/** 頭の形：高さ・幅の倍率（t：頭の付け根から吻へ） */
function headCurves(s: EelSpec): { vh: (t: number) => number; hw: (t: number) => number } {
  const k = s.head ?? 1;
  const mix = (pts: Pts): Pts => pts.map(([t, v]) => [t, 1 + (v - 1) * k]);
  switch (s.type) {
    case 'moray': return { vh: pchip(mix([[0, 1], [0.7, 1], [0.8, 1.15], [0.88, 1.4], [0.95, 1.3], [1, 0.8]])), hw: pchip(mix([[0, 1], [0.7, 1], [0.8, 1.1], [0.9, 1.22], [0.97, 1.05], [1, 0.7]])) };
    case 'conger': return { vh: pchip(mix([[0, 1], [0.8, 1], [0.92, 1.05], [1, 0.7]])), hw: pchip(mix([[0, 1], [0.8, 1], [0.93, 1], [1, 0.55]])) };
    case 'seasnake': return { vh: pchip(mix([[0, 1], [0.78, 1], [0.9, 1.8], [0.96, 2.1], [1, 1.4]])), hw: pchip(mix([[0, 1], [0.78, 1], [0.9, 2.2], [0.96, 2.5], [1, 1.5]])) };
    case 'ribbon': return { vh: pchip(mix([[0, 1], [0.88, 1], [0.96, 0.9], [1, 0.6]])), hw: pchip(mix([[0, 1], [0.88, 1], [0.95, 1.5], [1, 1]])) };
    case 'hagfish': return { vh: pchip(mix([[0, 1], [0.8, 1], [0.95, 0.9], [1, 0.7]])), hw: pchip(mix([[0, 1], [0.8, 1], [0.95, 0.9], [1, 0.7]])) };
    case 'wolf': return { vh: pchip(mix([[0, 1], [0.6, 1], [0.76, 1.08], [0.86, 1.38], [0.94, 1.34], [1, 0.95]])), hw: pchip(mix([[0, 1], [0.6, 1], [0.76, 1.06], [0.86, 1.3], [0.95, 1.22], [1, 0.9]])) };
  }
}

function eyeBall(x: number, y: number, z: number, r: number, side: number, detail: number): Part {
  const e = new THREE.SphereGeometry(r, detail ? 6 : 10, detail ? 3 : 5, 0, Math.PI * 2, 0, (117 * Math.PI) / 180);
  e.rotateZ(-Math.PI / 2);
  if (side < 0) e.rotateY(Math.PI);
  e.translate(x, y, z);
  e.userData.eye = true;
  e.userData.c = [y, z];
  return e;
}

/** 前（+z）へ向く細い円錐（鼻の管・ひげ）。sx で平たくできる */
function cone(x: number, y: number, z: number, r: number, len: number, dir: V3, sx = 1): Part {
  const c = new THREE.ConeGeometry(r, len, 5, 1);
  c.translate(0, len / 2, 0); // 付け根が原点、先が +y
  c.scale(sx, 1, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
  c.applyQuaternion(q);
  c.translate(x, y, z);
  return c;
}

export function buildEel(spec: EelSpec, shape: FishShape, detail: 0 | 1 = 0, fixed?: FishLayout): { geo: THREE.BufferGeometry; layout: FishLayout } {
  const T = spec.type;
  const H = shape.H * (spec.hk ?? 1), Wd = shape.W * (spec.wk ?? 1);
  const env = pchip(spec.stout ? ENV_STOUT : ENV[T]);
  const hc = headCurves(spec);
  // 櫂形の尾（ウミヘビ）：尾の端 0〜0.2 で高さを約 3 倍・幅を細く
  const paddle = (t: number) => (T === 'seasnake' ? sstep(0.0, 0.04, t) * (1 - sstep(0.1, 0.22, t)) : 0);
  const P: Prof = {
    top: (t) => (H / 2) * env(t) * hc.vh(t) * (1 + 2.3 * paddle(t) + (T === 'seasnake' && t < 0.04 ? 1.0 * (1 - t / 0.04) : 0)),
    bot: (t) => (H / 2) * env(t) * hc.vh(t) * (T === 'moray' || T === 'wolf' ? 0.92 : 1) * (1 + 2.3 * paddle(t) + (T === 'seasnake' && t < 0.04 ? 1.0 * (1 - t / 0.04) : 0)),
    w: (t) => (Wd / 2) * env(t) * hc.hw(t) * (1 - 0.4 * paddle(t)),
    cy: () => 0,
    t0: 0, t1: 1, cap0: T === 'seasnake' ? 0.05 : 0.025, cap1: T === 'ribbon' ? 0.03 : 0.045,
    box: T === 'ribbon' ? 2.4 : 2,
  };
  const topAt = (t: number) => P.top(t) * capK(P, t);
  const botAt = (t: number) => P.bot(t) * capK(P, t);
  const parts: Part[] = [];
  const fins: FinTrace[] = [];

  // ---- 胴と頭
  const ts: number[] = [0];
  {
    let t = 0;
    while (t < 1) {
      const d = detail ? 1 / 12 : t > 0.74 ? 0.018 : T === 'seasnake' && t < 0.25 ? 0.02 : 0.03;
      t = Math.min(1, t + d);
      ts.push(t);
    }
  }
  const R = detail ? 8 : T === 'ribbon' ? 12 : 16;
  parts.push(tube(P, { S: ts.length - 1, ang: angles(R), ts }));

  // ---- ひれの膜：背から尾を回ってしりびれへ続く 1 枚（型ごとに始まる位置が違う）
  const FIN: Record<EelType, { a: number; b: number; k: number } | null> = {
    moray: { a: 0.76, b: 0.5, k: 0.5 },
    conger: { a: 0.62, b: 0.4, k: 0.4 },
    seasnake: null,
    ribbon: { a: 0.985, b: 0, k: 0.6 },
    hagfish: { a: 0.2, b: 0.12, k: 0.45 },
    wolf: { a: 0.8, b: 0.5, k: 0.32 },
  };
  const fp0 = FIN[T];
  const fp = fp0 && spec.finA !== undefined ? { ...fp0, a: spec.finA } : fp0;
  let finTop = 0;
  if (fp) {
    const kk = (spec.fin ?? 1) * fp.k;
    const hmax = Math.max(0.012, H * kk);
    finTop = hmax;
    const root: Pts = [], edge: Pts = [];
    const n1 = detail ? 6 : 22, n2 = fp.b > 0 ? (detail ? 3 : 12) : 0;
    const cr = spec.crest ?? 0;
    for (let i = 0; i <= n1; i++) {
      const u = i / n1; // 0＝始まり（頭側）→ 1＝尾の端
      const t = fp.a + (0 - fp.a) * u;
      const z = t - 0.5;
      const y0 = topAt(t) * 0.92;
      const h = hmax * sstep(0, 0.1, u) * (1 - 0.7 * sstep(0.45, 1, u)) * (1 - sstep(0.94, 1, u)) + (T === 'ribbon' ? cr * Math.pow(Math.max(0, 1 - u / 0.07), 1.3) : 0);
      root.push([z, y0]);
      edge.push([z, y0 + h]);
    }
    for (let i = 1; i <= n2; i++) {
      const u = i / n2; // 尾の端 → しりびれの始まり
      const t = fp.b * u;
      const z = t - 0.5;
      const y0 = -botAt(t) * 0.92;
      const h = hmax * 0.75 * sstep(0, 0.12, u) * (1 - 0.5 * sstep(0.2, 0.8, u)) * (1 - sstep(0.88, 1, u));
      root.push([z, y0]);
      edge.push([z, y0 - h]);
    }
    // 尾の端でつなぎ目が上下に割れないよう、最後は端の 1 点にそろえる
    parts.push(finGrid({ root, edge, rows: detail ? 1 : 2, map: (a, b) => [0, b, a], half: () => Math.max(0.0025, H * 0.04) }));
    fins.push({ root, edge });
  }

  // ---- 小さな尾びれ（サケガシラ：上向きに反った小さなひれ）
  if (spec.tailFan && !detail) {
    const [fl, fh] = spec.tailFan;
    const z0 = -0.5;
    const root: Pts = [[z0, -botAt(0.03)], [z0, 0], [z0, topAt(0.03)]];
    const edge: Pts = [[z0 - fl * 0.6, -fh * 0.25], [z0 - fl, fh * 0.45], [z0 - fl * 0.5, fh]];
    parts.push(finGrid({ root, edge, rows: 2, map: (a, b) => [0, b, a], half: () => 0.003 }));
    fins.push({ root, edge });
  }

  // ---- 胸びれ
  const pk = spec.pect ?? (T === 'conger' ? 0.045 : T === 'wolf' ? 0.1 : T === 'ribbon' ? 0.025 : 0);
  const pT = T === 'wolf' ? 0.78 : T === 'ribbon' ? 0.9 : 0.8;
  if (pk > 0) {
    const cols = detail ? 3 : 6;
    for (const side of [-1, 1]) {
      const x0 = side * surfX(P, pT, 0) * 0.95;
      const wv = pk * 0.85;
      const root: Pts = [], edge: Pts = [];
      for (let k = 0; k <= cols; k++) {
        const u = k / cols;
        root.push([0, wv * (0.5 - u)]);
        edge.push([pk * Math.pow(Math.sin(Math.PI * u), 0.7) * (1 - 0.2 * u), wv * (0.5 - u) * 1.15]);
      }
      const g = finGrid({ root, edge, rows: detail ? 1 : 2, map: (a, b) => [x0 + side * 0.3 * a, b, pT - 0.5 - a * 0.95], half: () => 0.0015, flap: side });
      parts.push(g);
    }
  }

  // ---- 垂れ下がる腹びれ（リュウグウノツカイ）：細い棒の先が櫂のように広がる
  if (spec.oars && !detail) {
    const tp = 0.88;
    const yb = -botAt(tp) * 0.8;
    for (const side of [-1, 1]) {
      const L = 0.16;
      const root: Pts = [[0, 0.002], [0, -0.002]];
      const edge: Pts = [[L, 0.011], [L, -0.011]];
      const g = finGrid({ root, edge, rows: 3, map: (a, b) => [side * (surfX(P, tp, yb) * 0.8 + a * 0.12), yb - a * 0.95, tp - 0.5 - a * 0.25 + b], half: () => 0.001 });
      g.userData.uvAt = [0.2, 0.5]; // 背びれの色（画像の上寄り）を引く：下の uv で解釈
      parts.push(g);
    }
  }

  // ---- 鼻の管（ウツボ）
  if (spec.nostril && T === 'moray' && !detail) {
    const tn = 0.985;
    const yn = topAt(tn) * 0.55;
    for (const side of [-1, 1]) {
      const x = side * Math.max(0.004, surfX(P, tn, yn) * 0.55);
      if (spec.nostril === 'tube') parts.push(cone(x, yn, tn - 0.5, H * 0.07, H * 0.45, [side * 0.1, 0.5, 0.8]));
      else if (spec.nostril === 'horn') parts.push(cone(x, yn, tn - 0.5, H * 0.1, H * 0.95 * (spec.hornK ?? 1), [side * 0.1, 0.9, 0.5]));
      else parts.push(cone(x, yn, tn - 0.5, H * 0.34, H * 1.1, [side * 0.35, 0.75, 0.55], 0.3));
    }
  }

  // ---- ヌタウナギのひげ
  if (spec.barbels && !detail) {
    for (let i = 0; i < spec.barbels; i++) {
      const y = botAt(0.99) * (0.15 - 0.55 * (i / Math.max(1, spec.barbels - 1)));
      for (const side of [-1, 1]) parts.push(cone(side * Math.max(0.004, surfX(P, 0.99, y) * 0.7), y, 0.495 - i * 0.004, H * 0.07, H * 0.55, [side * (0.5 + 0.25 * i), -0.15 * i, 0.8]));
    }
  }

  // ---- 目
  const eT = shape.eyeT ?? 0.93;
  const eyeK = (T === 'moray' ? 0.65 : T === 'wolf' ? 0.5 : 1) * (spec.eyeK ?? 1);
  const er = Math.max(0.003, (shape.eyes ?? 0.2) * H * eyeK);
  if (!detail) {
    const y = topAt(eT) * (T === 'moray' || T === 'wolf' ? 0.3 : 0.22);
    for (const side of [-1, 1]) parts.push(eyeBall(side * (surfX(P, eT, y) - 0.4 * er), y, eT - 0.5, er, side, detail));
  }

  // ---- 画像の範囲（横から見た投影）と UV
  let yTop = 0, yLow = 0, zMin = -0.5, zMax = 0.5;
  for (const g of parts) {
    if (g.userData.uvAt) continue;
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { yTop = Math.max(yTop, p.getY(i)); yLow = Math.max(yLow, -p.getY(i)); zMin = Math.min(zMin, p.getZ(i)); zMax = Math.max(zMax, p.getZ(i)); }
  }
  let yMax = Math.max(yTop, yLow) * 1.03;
  zMax += 0.003;
  if (fixed) { yMax = fixed.yMax; zMin = fixed.zMin; zMax = fixed.zMax; }
  const vOf = (y: number) => (y + yMax) / (2 * yMax);
  const eyeY = topAt(eT) * (T === 'moray' || T === 'wolf' ? 0.3 : 0.22);
  const finY = topAt(0.5) + finTop * 0.45;
  for (const g of parts) {
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    const ec = g.userData.c as [number, number] | undefined;
    const at = g.userData.uvAt as [number, number] | undefined;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i);
      let u: number, v: number;
      if (at) { u = (0.1 - zMin) / (zMax - zMin); v = vOf(finY); }
      else if (ec) { u = (eT - 0.5 + (z - ec[1]) * 1.25 - zMin) / (zMax - zMin); v = vOf(eyeY + (y - ec[0]) * 1.25); }
      else { u = (z - zMin) / (zMax - zMin); v = vOf(y); }
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!g.attributes.aBend) setAttr(g, 'aBend', (_x, _y, zz) => Math.pow(Math.min(1, Math.max(0, (0.5 - zz) / 1.0)), 1.6) * 0.95 + 0.05);
    if (!g.attributes.aFin) setAttr(g, 'aFin', () => (g.userData.eye ? 2 : 0));
  }
  const geo = finalize(parts);

  // ---- 画像用の体の輪郭
  const n = 64;
  let hMax = 0;
  for (let i = 0; i <= n; i++) { const t = i / n; hMax = Math.max(hMax, topAt(t), botAt(t)); }
  const Hs = 2 * hMax;
  const envL = (t: number) => Math.max(1e-4, botAt(t)) / (Hs / 2);
  const topL = (t: number) => (topAt(t) + 1e-4) / (botAt(t) + 1e-4);
  const eyeRel = ((shape.eyes ?? 0.2) * H * eyeK) / Hs;
  const mouthY = -(T === 'ribbon' ? 0.1 : 0.32) * botAt(0.97);
  const layout: FishLayout = {
    zMin, zMax, yMax, env: envL, top: topL, mid: () => 0, v2: true, fins,
    shape: { ...shape, H: Hs, belly: 0, eyes: eyeRel },
    gillT: T === 'hagfish' ? 0.5 : pT - 0.02,
    mouthY,
    eel: { spec, mouthY, gapeT: Math.max(0.7, eT - 0.035), teeth: !!spec.teeth },
  };
  return { geo, layout };
}

/**
 * 仕上げ：種の塗りのあとに重ねる。口の裂け目を目の後ろまで引き、歯の列を細い白線で描く（ウツボ・アナゴ・ウナギ・ウルフイール）。
 * 形は体、画像は線だけ（新しいテクスチャは足さない）。
 */
export function paintEelExtras(p: Paint): void {
  const f = p.fish;
  const k = f?.eel;
  if (!f || !k) return;
  const g = p.g;
  const T = k.spec.type;
  if (T === 'seasnake') return;
  const lw = Math.max(1, p.W / 256);
  const x0 = p.U(0.5), x1 = p.U(k.gapeT - 0.5);
  const y0 = p.V(k.mouthY);
  const drop = T === 'ribbon' ? 0 : lw * 1.2;
  g.strokeStyle = 'rgba(18,8,8,0.85)';
  g.lineWidth = lw * 1.5;
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo((x0 + x1) / 2, y0 + drop, x1, y0 - lw * 0.5);
  g.stroke();
  if (k.teeth) {
    g.strokeStyle = 'rgba(250,246,232,0.92)';
    g.lineWidth = Math.max(0.8, lw * 0.7);
    const n = Math.max(6, Math.round((x0 - x1) / (lw * 2.2)));
    for (let i = 0; i < n; i++) {
      const x = x1 + ((x0 - x1) * (i + 0.5)) / n;
      const yy = y0 + drop * (1 - Math.pow(2 * (i + 0.5) / n - 1, 2)) * 0.5;
      g.beginPath();
      g.moveTo(x, yy - lw * 1.4);
      g.lineTo(x, yy);
      g.stroke();
    }
  }
}
