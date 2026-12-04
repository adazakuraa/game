/**
 * M-5（依頼 109）：イカ・タコの固有の体（`life/cephalopods.ts`）。今までは `buildSquid`（筒＋ひれ＋腕）と `buildOctopus`（頭＋8 本の腕）で
 * 14 種が 2 つの形のままで、コウイカの縁を巡るひれ・ソデイカの菱形のひれ・ダイオウイカの長い触腕、タコの腕の付け根の膜・外套膜のしわ・
 * ミミックの細長い腕・メンダコの耳状のひれが形に出ていなかった。
 *  - イカ `buildSquid(spec)`（7 種）：頭と外套膜を 1 本の管（`bodykit.tube`。頭の細り・襟・外套膜の輪郭は指定の曲線）にし、ひれは外套膜の縁に沿う 1 枚の
 *    板（`finGrid`。縁に沿う長さと張り出しの輪郭 `fin.span` で型が決まる：コウイカ＝全周に近い細い帯／アオリイカ＝楕円の大きなひれ／ヤリイカ・ホタルイカ＝後ろ寄りの三角／
 *    ヒメイカ＝小さな丸／ソデイカ＝菱形／ダイオウイカ＝小さな菱形）、腕 8 本、触腕 2 本（ダイオウイカは体長の 7 割の細い触腕と先の掌）、漏斗、目。
 *  - タコ `buildOctopus(spec)`（マダコ・ワモンダコ・ヒョウモンダコ・ミズダコ・ミミックオクトパス 5 種＋メンダコ・コウモリダコ 2 種＝`dumbo` の指定）：
 *    起き上がった体（管。外套膜のしわは断面の凹凸 `wr`）・腕 8 本（地面を這う曲線の管）・腕の付け根の膜（極座標の 1 枚の板。縁は腕ごとにえぐれる）・目。
 *    メンダコ型は膜が腕の先近くまで丸いドームを作り（脈動 `aPulse`）、耳状のひれ（板。`aFlap`）が外套膜の脇に立つ。
 * 体長 1 の約束：イカは z −0.5（腕・触腕の先）…+0.5（外套膜の先。イカは外套膜から先に泳ぐ）、タコは腕の先まで半径 0.5 の円に収まる。
 * UV：イカは横から見た投影（u = z、v = y）、タコは上から見た投影（旧 `buildOctopus` と同じ）。目は画像の左下隅の暗い小片（`paintCephMarks`）。
 * 1 種＝1 InstancedMesh（全部を 1 つのジオメトリにまとめる）。新しいシェーダ・泳ぎの型・画像は足さない。種の指定は `CEPH_SPEC`（id → 型と数値）。
 */
import * as THREE from 'three';
import { mulberry32 } from '../utils/noise';
import { finGrid, finalize, setAttr } from './models';
import { angles, eyeCap, pchip, setUV, surfX, tube } from './bodykit';
import type { Part, Prof, Pts } from './bodykit';
import type { Paint } from './paint';

// --------------------------------------------------------------------------- 指定（spec）

export type SquidSpec = {
  /** 外套膜と頭の長さ（体長 1 に対する比。腕・触腕の長さは arm.len・tent の残り） */
  mantle: number; head: number;
  /** 外套膜の最大半幅・断面の高さ比（1＝円、コウイカは平たい）・頭の半幅（W に対する比）・断面の角ばり（2＝楕円） */
  W: number; flat: number; hw: number; box?: number;
  /** 外套膜の輪郭：v 0＝襟 … 1＝先、値は W の倍率 */
  mp: Pts;
  /** 目の半径 */
  eye: number;
  /** ひれ：外套膜の v0〜v1 の区間に沿って、張り出し span（0〜1 に正規化した位置 → 外套膜の外へ出る長さ） */
  fin: { v0: number; v1: number; span: Pts };
  /** 腕 8 本：長さ（頭の前から）・付け根の太さ・広がり・たれ */
  arm: { len: number; r: number; flare: number; droop?: number };
  /** 触腕 2 本（なければ腕の中にしまってある）：付け根の太さ・先の掌の長さと半幅 */
  tent?: { r: number; clubL: number; clubW: number };
  /** 細かさの倍率（小さな種は三角形の上限が小さいので粗く。既定 1） */
  fine?: number;
};

export type OctoSpec = {
  /** 体（頭＋外套膜）の長さ・外套膜の半幅・頭の半幅（W に対する比）・断面の高さ比・体の起き上がり（rad）・体の中心の高さと z */
  L: number; W: number; hw: number; flat: number; pitch: number; cy: number; cz: number;
  /** 外套膜のしわ（0〜1） */
  wr: number;
  /** 目の半径 */
  eye: number;
  /** 腕 8 本：先の半径（体の中心から。0.5 以下）・付け根の太さ・曲がり・うねり・先の反り（腕の先が上がる） */
  arm: { R: number; r: number; curl: number; wave: number; lift: number };
  /** 腕の付け根の膜：腕の長さに対する到達の割合 w・縁のえぐれ scallop（0〜1） */
  web: { w: number; scallop: number };
  /** メンダコ型：ドームの高さ・耳状のひれ（付け根の x・y・z・大きさ・傾き） */
  dumbo?: { dome: number; ear: { x: number; y: number; z: number; w: number; h: number; tilt: number } };
  fine?: number;
};

type CephSpec = { t: 'squid'; s: SquidSpec } | { t: 'octo'; s: OctoSpec };

const MP_CUTTLE: Pts = [[0, 0.78], [0.12, 0.93], [0.4, 1], [0.75, 0.88], [0.93, 0.55], [1, 0.15]];
const MP_ARROW: Pts = [[0, 0.8], [0.15, 0.95], [0.45, 1], [0.8, 0.7], [0.95, 0.3], [1, 0.08]];
const MP_STOUT: Pts = [[0, 0.85], [0.2, 1], [0.6, 0.95], [0.9, 0.6], [1, 0.2]];

export const CEPH_SPEC: Record<string, CephSpec> = {
  // ---- イカ 7 種
  // コウイカ型：太くて平たい外套膜・縁を巡る細いひれ・短くて太い腕（触腕はしまってある）
  kouika: { t: 'squid', s: { mantle: 0.6, head: 0.12, W: 0.15, flat: 0.72, hw: 0.78, mp: MP_CUTTLE, eye: 0.036, fin: { v0: 0.04, v1: 1, span: [[0, 0.01], [0.1, 0.04], [0.5, 0.055], [0.9, 0.04], [1, 0.01]] }, arm: { len: 0.26, r: 0.04, flare: 0.3 }, fine: 1 } },
  hanaika: { t: 'squid', s: { mantle: 0.42, head: 0.16, W: 0.16, flat: 0.85, hw: 0.85, mp: MP_CUTTLE, eye: 0.045, fin: { v0: 0.04, v1: 1, span: [[0, 0.01], [0.1, 0.05], [0.5, 0.065], [0.9, 0.05], [1, 0.01]] }, arm: { len: 0.4, r: 0.055, flare: 0.4, droop: 0.05 }, fine: 0.8 } },
  // ヤリイカ型：細い外套膜・後ろ寄りの三角のひれ・触腕 2 本
  hotaruika: { t: 'squid', s: { mantle: 0.45, head: 0.11, W: 0.052, flat: 0.9, hw: 0.82, mp: MP_ARROW, eye: 0.03, fin: { v0: 0.42, v1: 1, span: [[0, 0], [0.5, 0.062], [1, 0]] }, arm: { len: 0.2, r: 0.016, flare: 0.15 }, tent: { r: 0.006, clubL: 0.05, clubW: 0.009 }, fine: 0.8 } },
  // アオリイカ：外套膜の縁を巡る楕円の大きなひれ
  aoriika: { t: 'squid', s: { mantle: 0.5, head: 0.12, W: 0.066, flat: 0.85, hw: 0.82, mp: MP_ARROW, eye: 0.032, fin: { v0: 0.06, v1: 0.96, span: [[0, 0.01], [0.15, 0.06], [0.5, 0.09], [0.85, 0.065], [1, 0.01]] }, arm: { len: 0.24, r: 0.02, flare: 0.2 }, tent: { r: 0.007, clubL: 0.06, clubW: 0.011 }, fine: 0.75 } },
  // ヒメイカ：短くて丸い体・小さな丸いひれ・触腕はしまってある
  himeika: { t: 'squid', s: { mantle: 0.5, head: 0.17, W: 0.125, flat: 0.9, hw: 0.85, mp: MP_STOUT, eye: 0.045, fin: { v0: 0.5, v1: 0.92, span: [[0, 0], [0.5, 0.05], [1, 0]] }, arm: { len: 0.28, r: 0.026, flare: 0.25 }, fine: 0.7 } },
  // ソデイカ：太い外套膜と、外套膜の全長に広がる大きな菱形のひれ
  sodeika: { t: 'squid', s: { mantle: 0.6, head: 0.09, W: 0.105, flat: 0.75, hw: 0.62, mp: [[0, 0.75], [0.15, 0.98], [0.3, 1], [0.6, 0.8], [0.85, 0.45], [1, 0.06]], eye: 0.04, fin: { v0: 0.08, v1: 1, span: [[0, 0], [0.5, 0.14], [1, 0]] }, arm: { len: 0.24, r: 0.022, flare: 0.22 }, tent: { r: 0.007, clubL: 0.06, clubW: 0.012 }, fine: 1 } },
  // ダイオウイカ：長い 2 本の触腕（体長の 7 割）・小さな菱形のひれ・大きな目
  giantsquid: { t: 'squid', s: { mantle: 0.3, head: 0.07, W: 0.056, flat: 0.85, hw: 0.85, mp: [[0, 0.8], [0.2, 0.95], [0.5, 1], [0.85, 0.75], [1, 0.1]], eye: 0.04, fin: { v0: 0.6, v1: 1, span: [[0, 0], [0.4, 0.05], [1, 0]] }, arm: { len: 0.24, r: 0.017, flare: 0.2 }, tent: { r: 0.005, clubL: 0.1, clubW: 0.014 }, fine: 1.4 } },
  // ---- タコ 5 種
  octopus: { t: 'octo', s: { L: 0.36, W: 0.12, hw: 0.78, flat: 0.95, pitch: 0.7, cy: 0.18, cz: -0.04, wr: 0.5, eye: 0.034, arm: { R: 0.47, r: 0.05, curl: 1.1, wave: 0.4, lift: 0.05 }, web: { w: 0.62, scallop: 0.4 }, fine: 1 } },
  wamondako: { t: 'octo', s: { L: 0.38, W: 0.125, hw: 0.8, flat: 0.95, pitch: 0.65, cy: 0.19, cz: -0.04, wr: 0.4, eye: 0.035, arm: { R: 0.47, r: 0.05, curl: 1.2, wave: 0.5, lift: 0.05 }, web: { w: 0.62, scallop: 0.4 }, fine: 1 } },
  hyoumondako: { t: 'octo', s: { L: 0.42, W: 0.15, hw: 0.8, flat: 0.95, pitch: 0.55, cy: 0.2, cz: -0.04, wr: 0, eye: 0.04, arm: { R: 0.47, r: 0.05, curl: 1.0, wave: 0.2, lift: 0.02 }, web: { w: 0.55, scallop: 0.4 }, fine: 0.75 } },
  mizudako: { t: 'octo', s: { L: 0.4, W: 0.15, hw: 0.78, flat: 0.95, pitch: 0.75, cy: 0.2, cz: -0.05, wr: 0.9, eye: 0.033, arm: { R: 0.47, r: 0.045, curl: 1.0, wave: 0.2, lift: 0.02 }, web: { w: 0.55, scallop: 0.4 }, fine: 1 } },
  // ミミックオクトパス：小さな外套膜・細くて長くうねる腕・腕の付け根の膜がやや広い
  mimicoctopus: { t: 'octo', s: { L: 0.26, W: 0.07, hw: 0.8, flat: 0.9, pitch: 0.6, cy: 0.1, cz: -0.03, wr: 0.2, eye: 0.026, arm: { R: 0.47, r: 0.022, curl: 1.3, wave: 0.5, lift: 0.04 }, web: { w: 0.62, scallop: 0.55 }, fine: 1 } },
  // ---- メンダコ型 2 種（kind `dumbo`）
  dumbo: { t: 'octo', s: { L: 0.32, W: 0.16, hw: 0.8, flat: 0.85, pitch: 0.1, cy: 0.27, cz: -0.03, wr: 0, eye: 0.042, arm: { R: 0.47, r: 0.02, curl: 0.2, wave: 0.15, lift: 0 }, web: { w: 0.88, scallop: 0.1 }, dumbo: { dome: 0.3, ear: { x: 0.11, y: 0.29, z: -0.07, w: 0.13, h: 0.16, tilt: 0.7 } }, fine: 0.8 } },
  koumoridako: { t: 'octo', s: { L: 0.32, W: 0.16, hw: 0.8, flat: 0.85, pitch: 0.1, cy: 0.33, cz: -0.03, wr: 0, eye: 0.05, arm: { R: 0.47, r: 0.02, curl: 0.2, wave: 0.15, lift: 0 }, web: { w: 0.95, scallop: 0.08 }, dumbo: { dome: 0.38, ear: { x: 0.11, y: 0.36, z: -0.08, w: 0.16, h: 0.18, tilt: 0.75 } }, fine: 0.8 } },
};

// --------------------------------------------------------------------------- 部品

const EYE_UV: [number, number] = [0.015, 0.015];
const clampUV = (u: number) => Math.min(0.96, Math.max(0.04, u));
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
type V3 = [number, number, number];

/** 部品の入れ物：品質（L0／L1）に合わせて分割数を落とし、最後に属性をそろえて 1 つにまとめる */
class Kit {
  parts: Part[] = [];
  constructor(readonly detail: 0 | 1, readonly fine: number) {}
  get hi() { return this.detail === 0; }
  n(x: number, min = 3) { return this.hi ? Math.max(min, Math.round(x * this.fine)) : Math.max(min, Math.round(x * 0.35)); }
  add(g: Part, bend = 0): Part {
    if (!g.attributes.aBend) setAttr(g, 'aBend', () => bend);
    this.parts.push(g);
    return g;
  }
  /** 点列をなめらかにつなぐ先細りの管（腕・触腕） */
  pipe(pts: V3[], r0: number, r1: number, tub: number, rad: number) {
    const tb = this.n(tub, 2), rd = this.n(rad, 3);
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.4);
    const g = new THREE.TubeGeometry(curve, tb, 1, rd, false);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= tb; i++) {
      const c = curve.getPointAt(i / tb);
      const r = r0 + (r1 - r0) * (i / tb);
      for (let j = 0; j <= rd; j++) {
        const k = i * (rd + 1) + j;
        p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r);
      }
    }
    g.computeVertexNormals();
    return g;
  }
  eye(P: Prof, t: number, y: number, r: number) {
    for (const s of [-1, 1]) this.parts.push(eyeCap(P, t, y, r, s, this.hi ? 0 : 1));
  }
  /** UV と属性をそろえて 1 つに（目は暗い小片へ） */
  done(uv: (x: number, y: number, z: number) => [number, number]): Part {
    for (const g of this.parts) {
      if (g.userData.eye) setUV(g, () => EYE_UV);
      else setUV(g, uv);
      if (!g.attributes.aBend) setAttr(g, 'aBend', () => 0);
      if (!g.attributes.aFin) setAttr(g, 'aFin', () => (g.userData.eye ? 2 : 0));
    }
    return finalize(this.parts);
  }
}

/** 目の暗い小片：画像の左下隅（UV 0〜0.04）。`def.paint` の後に呼ぶ（体の UV は 0.04〜0.96 に収めてある） */
export function paintCephMarks(p: Paint) {
  p.g.save();
  p.g.fillStyle = '#0a0a0c';
  p.g.fillRect(0, p.H * 0.955, p.W * 0.045, p.H * 0.05);
  p.g.restore();
}

// --------------------------------------------------------------------------- イカ

export function buildSquid(spec: SquidSpec, detail: 0 | 1 = 0): Part {
  const k = new Kit(detail, spec.fine ?? 1);
  const { W, flat, hw } = spec;
  const Lb = spec.mantle + spec.head;
  const t0 = 1 - Lb, vh = spec.head / Lb;
  // 頭（細い）→ 襟 → 外套膜（太い）→ 先、の半幅の曲線（u 0＝頭の前 … 1＝外套膜の先）
  const pts: Pts = [[0, 0.3 * hw], [vh * 0.3, 0.85 * hw], [vh * 0.65, hw], [vh * 0.95, 0.88 * hw]];
  for (const [v, m] of spec.mp) pts.push([vh + v * (1 - vh), m]);
  const wf = pchip(pts);
  const w = (t: number) => W * wf((t - t0) / Lb);
  const P: Prof = { top: (t) => w(t) * flat, bot: (t) => w(t) * flat * 0.92, w, cy: () => 0, t0, t1: 1, cap0: spec.head * 0.55, cap1: 0.025, box: spec.box ?? 2 };
  // 胴
  const S = k.hi ? Math.round(26 * (spec.fine ?? 1)) : 8, R = k.hi ? Math.round(18 * (spec.fine ?? 1)) : 8;
  k.add(tube(P, { S, ang: angles(R) }));
  // 目
  k.eye(P, t0 + Lb * vh * 0.52, 0, spec.eye);
  // 漏斗（頭の下の小さな円すい）
  const zj = t0 + Lb * vh - 0.5;
  if (k.hi) {
    const f = new THREE.ConeGeometry(0.014 + W * 0.1, 0.05 + W * 0.3, 6, 1, true);
    f.rotateX(-Math.PI / 2);
    f.translate(0, -w(t0 + Lb * vh) * flat * 0.8, zj - 0.02);
    k.add(f);
  }
  // ひれ：外套膜の縁に沿う 1 枚ずつの板（水平。aFlap で波打つ）
  {
    const cols = k.hi ? Math.round(14 * (spec.fine ?? 1)) : 6;
    const sp = pchip(spec.fin.span);
    const root: [number, number][] = [], edge: [number, number][] = [];
    for (let i = 0; i <= cols; i++) {
      const v = spec.fin.v0 + (spec.fin.v1 - spec.fin.v0) * (i / cols);
      const t = t0 + Lb * (vh + v * (1 - vh));
      const a = surfX(P, t, 0) * 0.96;
      root.push([a, t - 0.5]);
      edge.push([a + sp(i / cols), t - 0.5]);
    }
    for (const side of [-1, 1]) k.add(finGrid({ root, edge, rows: k.hi ? 2 : 1, map: (a, b) => [side * a, 0, b], flap: 1 }));
  }
  // 腕 8 本と触腕 2 本（頭の前から −z へ。先ほど振れる aBend）
  const zf = t0 - 0.5;
  const zs = zf + spec.head * 0.25;
  const rho0 = hw * W * 0.35;
  const dz = k.hi ? 8 : 4;
  for (let i = 0; i < 8; i++) {
    const th = ((i + 0.5) / 8) * Math.PI * 2;
    const down = (1 - Math.cos(th)) / 2; // 0 背側 … 1 腹側
    const len = spec.arm.len * (0.82 + 0.28 * down) - (zs - zf) * 0;
    const pp: V3[] = [];
    for (let j = 0; j <= 4; j++) {
      const s = j / 4;
      const rad = rho0 + spec.arm.flare * len * s;
      pp.push([Math.sin(th) * rad, Math.cos(th) * rad - (spec.arm.droop ?? 0.02) * s * s, zs - len * s]);
    }
    const g = k.pipe(pp, spec.arm.r, spec.arm.r * 0.2, dz, 5);
    setAttr(g, 'aBend', (_x, _y, z) => clamp01((zs - z) / len) * 1.2);
    k.add(g);
  }
  if (spec.tent) {
    const zEnd = -0.5 + spec.tent.clubL;
    const len = zs - zEnd;
    for (const s of [-1, 1]) {
      const pp: V3[] = [];
      for (let j = 0; j <= 5; j++) {
        const u = j / 5;
        pp.push([s * (rho0 * 0.9 + 0.01 * Math.sin(u * 5)), -rho0 * 0.3 - 0.006 * u, zs - len * u]);
      }
      const g = k.pipe(pp, spec.tent.r * 1.4, spec.tent.r * 0.7, k.hi ? 14 : 4, 4);
      setAttr(g, 'aBend', (_x, _y, z) => clamp01((zs - z) / len) * 1.2);
      k.add(g);
      const c = new THREE.SphereGeometry(1, k.n(8, 4), k.n(5, 3));
      c.scale(spec.tent.clubW, spec.tent.clubW * 0.45, spec.tent.clubL * 0.55);
      c.translate(s * rho0 * 0.9, -rho0 * 0.3 - 0.006, zEnd + spec.tent.clubL * 0.5);
      setAttr(c, 'aBend', () => 1.2);
      k.add(c);
    }
  }
  return k.done((x, y, z) => [clampUV(0.04 + 0.92 * (z + 0.5)), clampUV(0.5 + y * 3.2)]);
}

// --------------------------------------------------------------------------- タコ

export function buildOctopus(spec: OctoSpec, detail: 0 | 1 = 0): Part {
  const k = new Kit(detail, spec.fine ?? 1);
  const { L, W, hw, flat } = spec;
  const dumbo = !!spec.dumbo;
  const { R } = spec.arm;
  const zc = spec.cz;
  // ---- 体（頭＋外套膜）：前（+z）が頭、後ろが外套膜。起き上がらせて置く
  const t0 = 0.5 - L / 2, t1 = 0.5 + L / 2;
  const wf = pchip([[0, 0.28 * hw], [0.12, 0.7 * hw], [0.3, 0.92 * hw], [0.5, 0.96], [0.72, 1], [0.92, 0.82], [1, 0.3]]);
  const w = (t: number) => W * wf((t1 - t) / L);
  const P: Prof = { top: (t) => w(t) * flat * 1.1, bot: (t) => w(t) * flat * 0.8, w, cy: () => 0, t0, t1, cap0: L * 0.35, cap1: L * 0.25, box: 2 };
  const fine = spec.fine ?? 1;
  const S = k.hi ? Math.round(14 * fine) : 6, Rr = k.hi ? Math.round(18 * fine) : 8;
  const wr = spec.wr;
  const body = tube(P, { S, ang: angles(Rr), rm: wr > 0 ? (t, a) => 1 + wr * 0.07 * Math.sin(a * 5 + t * 16) * Math.sin(t * 11 - a * 3) : undefined });
  const eyes: Part[] = [];
  for (const s of [-1, 1]) eyes.push(eyeCap(P, t1 - L * 0.22, w(t1 - L * 0.22) * flat * 0.3, spec.eye, s, k.hi ? 0 : 1));
  for (const g of [body, ...eyes]) {
    g.rotateX(spec.pitch);
    g.translate(0, spec.cy, zc);
    k.add(g);
  }
  // ---- 腕 8 本（地面を這う曲線）と付け根の膜
  const rnd = mulberry32(31);
  const rho0 = dumbo ? 0.06 : 0.07;
  const yBase = dumbo ? 0 : 0.045;
  const dome = spec.dumbo?.dome ?? 0;
  const ya = (rad: number) => {
    const sn = clamp01((rad - rho0) / (R - rho0));
    return dumbo ? dome * (1 - Math.pow(sn, 1.6)) + 0.03 : yBase * (1 - sn) + 0.014 + spec.arm.lift * sn * sn * sn;
  };
  const pulse = (x: number, z: number) => Math.min(1, Math.hypot(x, z - zc) / R * 1.3);
  const bases: number[] = [];
  for (let i = 0; i < 8; i++) {
    const base = (i / 8) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
    bases.push(base);
    const Ri = R * (0.9 + 0.1 * rnd());
    const curl = (rnd() - 0.5) * spec.arm.curl * 2;
    const ph = rnd() * 6.28;
    const pp: V3[] = [];
    for (let j = 0; j <= 6; j++) {
      const s = j / 6;
      const ang = base + curl * s * s + spec.arm.wave * Math.sin(s * 6 + ph) * s * 0.5;
      const rad = rho0 + (Ri - rho0) * s;
      pp.push([Math.cos(ang) * rad, ya(rad) + (dumbo ? 0.006 : 0), Math.sin(ang) * rad + zc]);
    }
    const g = k.pipe(pp, spec.arm.r, spec.arm.r * 0.15, k.hi ? 10 : 8, 5);
    if (dumbo) {
      setAttr(g, 'aBend', () => 0);
      setAttr(g, 'aPulse', (x, _y, z) => pulse(x, z));
    } else setAttr(g, 'aBend', (x, _y, z) => clamp01(Math.hypot(x, z - zc) / R) * 0.5);
    k.add(g);
  }
  {
    // 膜：極座標の 1 枚の板（a＝中心からの距離、b＝角度）。縁は腕の向きで長く、腕の間でえぐれる
    const cols = k.hi ? Math.round(32 * fine) : 12;
    const root: [number, number][] = [], edge: [number, number][] = [];
    for (let i = 0; i <= cols; i++) {
      const b = (i / cols) * Math.PI * 2;
      const c4 = Math.cos(4 * (b - bases[0]));
      const sc = 1 - spec.web.scallop + spec.web.scallop * c4 * c4;
      root.push([rho0, b]);
      edge.push([rho0 + (R * 0.96 - rho0) * spec.web.w * sc, b]);
    }
    const web = finGrid({ root, edge, rows: k.hi ? (dumbo ? 5 : 3) : dumbo ? 2 : 1, map: (a, b) => [Math.cos(b) * a, ya(a), Math.sin(b) * a + zc], flap: 0 });
    if (dumbo) setAttr(web, 'aPulse', (x, _y, z) => pulse(x, z));
    k.add(web);
  }
  // ---- メンダコ型の耳状のひれ（外套膜の脇に立つ板。aFlap で羽ばたく）
  if (spec.dumbo) {
    const e = spec.dumbo.ear;
    const cols = k.hi ? 8 : 4;
    const root: [number, number][] = [], edge: [number, number][] = [];
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      root.push([0, e.h * u]);
      edge.push([e.w * Math.pow(Math.max(0, 1 - Math.pow(2 * u - 1, 2)), 0.7), e.h * u + e.h * 0.1]);
    }
    for (const s of [-1, 1]) k.add(finGrid({ root, edge, rows: k.hi ? 2 : 1, map: (a, b) => [s * (e.x + a * Math.cos(e.tilt)), e.y + b * 0.8 + a * Math.sin(e.tilt), e.z], flap: 1 }));
  }
  return k.done((x, _y, z) => [clampUV(x * 0.9 + 0.5), clampUV(z * 0.9 + 0.5)]);
}

// --------------------------------------------------------------------------- 入口

/** 種 id の体（kind の既定の型にフォールバック）。detail 0＝L0／1＝L1（同じ作り方で細かさだけ落とす） */
export function buildCephalopod(id: string, kind: 'squid' | 'octopus' | 'dumbo', detail: 0 | 1 = 0): Part {
  const c = CEPH_SPEC[id] ?? CEPH_SPEC[kind === 'squid' ? 'aoriika' : kind === 'dumbo' ? 'dumbo' : 'octopus'];
  return c.t === 'squid' ? buildSquid(c.s, detail) : buildOctopus(c.s, detail);
}
