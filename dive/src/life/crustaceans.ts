/**
 * M-4（依頼 109）：甲殻類の固有の体を 3 系統に分けた（`life/crustaceans.ts`）。今までは `buildCrustacean` の旗 3 つ（lobster／shrimp／fiddler）で
 * 27 種を 1 系統で作っていて、カニ・グソクムシ・三葉虫・タカアシガニが同じ体だった。
 *  - カニ `buildCrab(spec)`（15 種）：横長の甲羅（`bodykit.tube`）・前側縁の歯・横のとげ（ガザミ）・額の角（ケルプクラブ・タカアシガニ）・背のとげ（タラバガニ）、
 *    はさみ 2 本（左右の大きさの差 `claw.asym`。シオマネキ型の旗はここへ移した）、歩脚 6〜8 本、泳ぎ脚の板（ガザミ・イシガニ・ノコギリガザミ）、
 *    背に上げた脚（カイカムリ類）、折りたたんだ腹とヤドカリの貝殻、丸い盾のはさみ（カラッパ）、柄の長い目。
 *  - エビ `buildLobster(spec)`（9 種）：円筒の頭胸甲と節のある腹・尾扇（`bodykit.limb` の板 5 枚）・長い触角（イセエビ類）／平たい頭と板になった触角（ゾウリエビ・セミエビ・ウチワエビ）／
 *    長いはさみ脚と反った腹（ミナミテナガエビ・オドリカクレエビ）。
 *  - グソクムシ・三葉虫 `buildIsopod(spec)`（3 種）：節が前へ重なった背の殻（輪の並びを段つきにする）・尾盾・足・目。三葉虫は中軸の盛り上がりと頬のとげ、ムカデエビは細長い体。
 * 体長 1 の約束（z −0.5〜0.5。+z が前）、UV は旧 `buildCrustacean` と同じ上からの投影（u = x·1.6 + 0.5、v = z·0.9 + 0.5。はみ出す脚は端に寄せる）で、
 * 種ごとの塗り（`def.paint`）をそのまま使える。目は画像の左下隅の暗い小片（`paintCrustMarks`）に UV を向ける。
 * 1 種＝1 InstancedMesh（全部を 1 つのジオメトリにまとめる）。新しいシェーダ・泳ぎの型・画像は足さない。種の指定は `CRUST_SPEC`（id → 系統と数値）。
 */
import * as THREE from 'three';
import { mulberry32 } from '../utils/noise';
import { finalize, setAttr } from './models';
import { angles, finishParts, limb, pchip, setUV, surfX, tube } from './bodykit';
import type { Part, Prof, Pts, V3 } from './bodykit';
import type { Paint } from './paint';

// --------------------------------------------------------------------------- 指定（spec）

export type ClawSpec = {
  /** 手（はさみの掌）の半分の長さ・半幅・指の長さ（大きいほう。小さいほうは asym 倍） */
  len: number; palm: number; finger: number;
  /** 小さいほうの大きさ（大きいほう 1 に対する比）。1＝左右同じ */
  asym: number;
  /** 大きいほうの側（+1 右・−1 左） */
  big?: 1 | -1;
  /** 掌の x（甲羅の半幅に対する倍率。既定は甲羅の外） */
  x?: number;
  /** 掌の高さ（半幅に対する比。既定 0.7。カラッパの盾は 1.7） */
  tall?: number;
};
export type CrabSpec = {
  /** 甲羅の半幅・長さ・後端の z（前端は z0 + L）・高さ・体の中心の高さ（地面から） */
  W: number; L: number; z0: number; H: number; up: number;
  /** 断面の角ばり（2＝楕円）・輪郭（後 0 → 前 1 の半幅の倍率） */
  box?: number; w?: Pts;
  /** 前側縁の歯の数と長さ・横のとげの長さ・額の角の長さ・背のとげの数 */
  teeth?: number; tooth?: number; side?: number; horns?: number; spines?: number;
  claw: ClawSpec;
  legs: {
    pairs: 2 | 3 | 4; reach: number; r: number;
    /** 最後の 1 対を泳ぎ脚の板にする（ガザミ類） */
    paddle?: boolean;
    /** 後ろの n 対を背に上げる（カイカムリ類） */
    raise?: number;
    /** 脚の前後への広がり（既定 0.45） */
    fan?: number;
  };
  /** 目の柄の長さ（既定 0.03） */
  stalk?: number;
  /** 折りたたんだ腹の長さ（コシオリエビ・ヤドカリ） */
  abd?: number;
  /** ヤドカリの貝殻の大きさ */
  shell?: number;
  /** 目を画像の暗い小片にしない（シオマネキの旧い塗りのまま） */
  plainEye?: boolean;
  /** 細かさの倍率（大型は三角形の上限が大きいので滑らかに。既定 1） */
  fine?: number;
};
export type LobsterSpec = {
  /** 頭胸甲の長さ・半幅・高さ（前端は z = 0.5）、腹の半幅・高さ、尾扇の長さ */
  hl: number; W: number; H: number; aW: number; aH: number; fan: number;
  /** 頭胸甲の断面の角ばり（平たい頭は大きく） */
  box?: number;
  /** 頭胸甲の前端の幅（最大幅に対する比。既定 0.62。セミエビ類の四角い頭は大きく） */
  front?: number;
  /** 触角：長さ・太さ・開き。plate があれば板（ゾウリエビ類）：長さ・幅 */
  ant: { len: number; r: number; spread: number; plate?: [number, number] };
  /** 額のとげの長さ */
  horns?: number;
  /** はさみ脚（第 2 脚が長い）：腕の長さ・掌の半幅 */
  claw?: { len: number; palm: number };
  legs: { n: number; reach: number; r: number };
  /** 腹の反り（背が上に張る高さ） */
  arch?: number;
  /** 腹の節の数・節のふくらみ（既定 0.05） */
  segs?: number; ridge?: number;
};
export type IsopodSpec = {
  kind: 'isopod' | 'trilobite' | 'remipede';
  W: number; H: number;
  /** 胸の節の数・頭と尾盾の長さ（体長に対する比）・節の段の深さ */
  n: number; head: number; tail: number; step: number;
  box?: number;
  /** 輪郭（後 0 → 前 1 の半幅の倍率） */
  w: Pts;
  /** 中軸の盛り上がり（三葉虫） */
  axial?: number;
  /** 頬のとげの長さ（三葉虫） */
  genal?: number;
  /** 触角の長さ */
  ant: number;
  /** 足の対の数・長さ */
  legs: number; legLen: number;
  eye: number;
  /** 周りの分割数（既定 12）。細長いムカデエビは少なく */
  rad?: number;
};
export type CrustSpec =
  | { t: 'crab'; s: CrabSpec }
  | { t: 'lobster'; s: LobsterSpec }
  | { t: 'isopod'; s: IsopodSpec };

const W_ROUND: Pts = [[0, 0.45], [0.12, 0.8], [0.5, 1], [0.82, 0.95], [1, 0.62]];

const SPINY: LobsterSpec = { hl: 0.46, W: 0.15, H: 0.2, aW: 0.13, aH: 0.14, fan: 0.12, ant: { len: 0.8, r: 0.03, spread: 0.35 }, horns: 0.08, legs: { n: 5, reach: 0.3, r: 0.013 } };
const SLIPPER: LobsterSpec = { ridge: 0.14, front: 0.9, hl: 0.38, W: 0.26, H: 0.13, aW: 0.23, aH: 0.11, fan: 0.1, box: 3, ant: { len: 0, r: 0, spread: 0.5, plate: [0.17, 0.15] }, legs: { n: 5, reach: 0.2, r: 0.012 } };

/** 27 種の振り分け表（系統と数値）。種の kind（lobster／isopod）は変えない＝行動・当たり判定は不変 */
export const CRUST_SPEC: Record<string, CrustSpec> = {
  // ---- エビ型 9
  lobster: { t: 'lobster', s: SPINY },
  nishikiebi: { t: 'lobster', s: { ...SPINY, hl: 0.42, W: 0.16, H: 0.12, ant: { len: 0.75, r: 0.032, spread: 0.4 } } },
  goshikiebi: { t: 'lobster', s: { ...SPINY, W: 0.14, ant: { len: 0.85, r: 0.026, spread: 0.45 } } },
  calspinylobster: { t: 'lobster', s: { ...SPINY, hl: 0.44, W: 0.16, ant: { len: 0.85, r: 0.034, spread: 0.3 }, horns: 0.09, legs: { n: 5, reach: 0.32, r: 0.013 } } },
  semiebi: { t: 'lobster', s: { ...SLIPPER, hl: 0.38, W: 0.27, ant: { len: 0, r: 0, spread: 0.5, plate: [0.2, 0.27] } } },
  zouriebi: { t: 'lobster', s: { ...SLIPPER, hl: 0.3, W: 0.29, aW: 0.2, ant: { len: 0, r: 0, spread: 0.5, plate: [0.16, 0.2] } } },
  uchiwaebi: { t: 'lobster', s: { ...SLIPPER, hl: 0.34, W: 0.28, aW: 0.18, fan: 0.12, ant: { len: 0, r: 0, spread: 0.5, plate: [0.2, 0.22] } } },
  minamitenagaebi: { t: 'lobster', s: { hl: 0.34, W: 0.08, H: 0.12, aW: 0.075, aH: 0.11, fan: 0.1, ant: { len: 0.5, r: 0.008, spread: 0.4 }, horns: 0.05, claw: { len: 0.5, palm: 0.022 }, legs: { n: 4, reach: 0.16, r: 0.008 }, arch: 0.07 } },
  odorikakureebi: { t: 'lobster', s: { hl: 0.3, W: 0.075, H: 0.1, aW: 0.07, aH: 0.1, fan: 0.1, ant: { len: 0.6, r: 0.006, spread: 0.5 }, horns: 0.04, claw: { len: 0.25, palm: 0.018 }, legs: { n: 4, reach: 0.14, r: 0.007 }, arch: 0.09 } },
  // ---- カニ型 15
  gazami: { t: 'crab', s: { W: 0.31, L: 0.4, z0: -0.22, H: 0.07, up: 0.075, box: 2.4, w: [[0, 0.42], [0.15, 0.8], [0.55, 1], [0.85, 0.94], [1, 0.6]], teeth: 5, tooth: 0.03, side: 0.13, claw: { len: 0.09, palm: 0.055, finger: 0.15, asym: 0.75 }, legs: { pairs: 4, reach: 0.32, r: 0.018, paddle: true } } },
  nokogirigazami: { t: 'crab', s: { W: 0.31, L: 0.42, z0: -0.22, H: 0.085, up: 0.08, box: 2.4, teeth: 4, tooth: 0.04, claw: { len: 0.11, palm: 0.075, finger: 0.16, asym: 0.8 }, legs: { pairs: 4, reach: 0.3, r: 0.02, paddle: true } } },
  ishigani: { t: 'crab', s: { W: 0.3, L: 0.4, z0: -0.22, H: 0.07, up: 0.07, box: 2.4, teeth: 6, tooth: 0.022, claw: { len: 0.09, palm: 0.05, finger: 0.13, asym: 0.85 }, legs: { pairs: 4, reach: 0.3, r: 0.016, paddle: true } } },
  karappa: { t: 'crab', s: { W: 0.29, L: 0.5, z0: -0.3, H: 0.12, up: 0.06, box: 2.2, w: [[0, 0.6], [0.2, 0.9], [0.5, 1], [0.8, 0.85], [1, 0.55]], claw: { len: 0.1, palm: 0.09, finger: 0.08, asym: 0.95, x: 0.45, tall: 1.7 }, legs: { pairs: 4, reach: 0.22, r: 0.016 } } },
  tarabagani: { t: 'crab', s: { fine: 1.4, W: 0.27, L: 0.44, z0: -0.26, H: 0.1, up: 0.1, box: 2.3, w: [[0, 0.5], [0.2, 0.9], [0.55, 1], [0.85, 0.8], [1, 0.45]], teeth: 4, tooth: 0.035, spines: 14, horns: 0.08, claw: { len: 0.11, palm: 0.06, finger: 0.12, asym: 0.7 }, legs: { pairs: 3, reach: 0.42, r: 0.026 } } },
  kegani: { t: 'crab', s: { W: 0.27, L: 0.34, z0: -0.2, H: 0.09, up: 0.06, box: 2.3, claw: { len: 0.08, palm: 0.055, finger: 0.09, asym: 0.9 }, legs: { pairs: 4, reach: 0.24, r: 0.02 } } },
  kelpcrab: { t: 'crab', s: { W: 0.2, L: 0.36, z0: -0.22, H: 0.075, up: 0.1, w: [[0, 0.55], [0.2, 0.95], [0.5, 1], [0.8, 0.7], [1, 0.25]], horns: 0.1, claw: { len: 0.1, palm: 0.035, finger: 0.12, asym: 0.85 }, legs: { pairs: 4, reach: 0.5, r: 0.013 } } },
  takaashigani: { t: 'crab', s: { W: 0.09, L: 0.22, z0: -0.2, H: 0.06, up: 0.2, box: 2.4, fine: 1.9, teeth: 2, tooth: 0.02, spines: 8, horns: 0.1, claw: { len: 0.12, palm: 0.025, finger: 0.12, asym: 0.8, x: 4 }, legs: { pairs: 4, reach: 0.55, r: 0.012, fan: 0.7 } } },
  sangogani: { t: 'crab', s: { W: 0.26, L: 0.3, z0: -0.16, H: 0.075, up: 0.055, claw: { len: 0.08, palm: 0.05, finger: 0.1, asym: 0.95 }, legs: { pairs: 4, reach: 0.22, r: 0.016 } } },
  kurenai: { t: 'crab', s: { W: 0.27, L: 0.36, z0: -0.2, H: 0.1, up: 0.07, box: 2.3, claw: { len: 0.09, palm: 0.055, finger: 0.1, asym: 0.9 }, legs: { pairs: 4, reach: 0.26, r: 0.018, raise: 2 } } },
  mizuhikigani: { t: 'crab', s: { W: 0.27, L: 0.36, z0: -0.2, H: 0.1, up: 0.07, box: 2.3, claw: { len: 0.09, palm: 0.055, finger: 0.1, asym: 0.9 }, legs: { pairs: 4, reach: 0.26, r: 0.018, raise: 2 } } },
  mokuzugani: { t: 'crab', s: { W: 0.29, L: 0.34, z0: -0.18, H: 0.08, up: 0.06, w: [[0, 0.6], [0.2, 0.92], [0.55, 1], [0.85, 0.92], [1, 0.7]], claw: { len: 0.1, palm: 0.08, finger: 0.1, asym: 0.9 }, legs: { pairs: 4, reach: 0.3, r: 0.016 } } },
  sawagani: { t: 'crab', s: { W: 0.27, L: 0.32, z0: -0.17, H: 0.075, up: 0.06, claw: { len: 0.09, palm: 0.06, finger: 0.1, asym: 0.85 }, legs: { pairs: 4, reach: 0.3, r: 0.014 } } },
  goemonkoshiori: { t: 'crab', s: { W: 0.17, L: 0.42, z0: -0.3, H: 0.08, up: 0.07, w: [[0, 0.6], [0.3, 1], [0.7, 0.95], [1, 0.4]], horns: 0.05, abd: 0.12, claw: { len: 0.12, palm: 0.06, finger: 0.18, asym: 1, x: 0.5 }, legs: { pairs: 3, reach: 0.22, r: 0.014 } } },
  yahazu: { t: 'crab', s: { W: 0.12, L: 0.28, z0: -0.08, H: 0.06, up: 0.06, abd: 0.1, shell: 0.17, claw: { len: 0.1, palm: 0.07, finger: 0.13, asym: 0.55, big: -1 }, legs: { pairs: 3, reach: 0.28, r: 0.015 } } },
  // シオマネキ（種の kind は 'inv'。species13 が build で呼ぶ）：片方だけ体ほどの大きさのはさみ
  shiomaneki: { t: 'crab', s: { W: 0.27, L: 0.3, z0: -0.17, H: 0.06, up: 0.06, plainEye: true, claw: { len: 0.1, palm: 0.1, finger: 0.2, asym: 0.28 }, legs: { pairs: 4, reach: 0.25, r: 0.012 } } },
  // ---- グソクムシ・三葉虫 3
  isopod: { t: 'isopod', s: { kind: 'isopod', W: 0.21, H: 0.17, n: 7, head: 0.13, tail: 0.15, step: 0.12, w: [[0, 0.3], [0.1, 0.7], [0.2, 0.9], [0.5, 1], [0.75, 0.95], [0.88, 0.8], [1, 0.4]], ant: 0.2, legs: 7, legLen: 0.09, eye: 0.03 } },
  sanyouchu: { t: 'isopod', s: { kind: 'trilobite', W: 0.22, H: 0.075, n: 9, head: 0.3, tail: 0.16, step: 0.09, box: 3.2, w: [[0, 0.35], [0.1, 0.75], [0.2, 0.86], [0.6, 0.9], [0.68, 0.97], [0.82, 1], [0.95, 0.8], [1, 0.4]], axial: 0.4, genal: 0.15, ant: 0.25, legs: 0, legLen: 0, eye: 0.025 } },
  mukadeebi: { t: 'isopod', s: { kind: 'remipede', W: 0.075, H: 0.07, n: 14, head: 0.1, tail: 0.05, step: 0.08, w: [[0, 0.4], [0.06, 0.85], [0.3, 1], [0.85, 0.95], [0.93, 0.8], [1, 0.45]], ant: 0.12, legs: 14, legLen: 0.07, eye: 0.0, rad: 8 } },
};

// --------------------------------------------------------------------------- 部品

const UPV = new THREE.Vector3(0, 1, 0);
const EYE_UV: [number, number] = [0.015, 0.015];
const clampUV = (u: number) => Math.min(0.96, Math.max(0.04, u));

/** 部品の入れ物：品質（L0／L1）に合わせて分割数を落とし、最後に UV・属性をそろえて 1 つにまとめる */
class Kit {
  parts: Part[] = [];
  constructor(readonly detail: 0 | 1, readonly darkEye: boolean, readonly fine = 1) {}
  get hi() { return this.detail === 0; }
  /** 分割数：L1 は少なくする */
  n(x: number, min = 3) { return this.hi ? Math.round(x * this.fine) : Math.max(min, x - 2); }
  add(g: Part, bend = 0, eye = false): Part {
    setAttr(g, 'aBend', () => bend);
    if (eye) g.userData.eye = true;
    this.parts.push(g);
    return g;
  }
  ball(c: V3, rx: number, ry: number, rz: number, w: number, h: number, bend = 0, eye = false) {
    const g = new THREE.SphereGeometry(1, this.n(w), this.n(h, 2));
    g.scale(rx, ry, rz);
    g.translate(c[0], c[1], c[2]);
    return this.add(g, bend, eye);
  }
  eye(c: V3, r: number) { return this.ball(c, r, r, r, 6, 4, 0, true); }
  /** とげ・歯：付け根 b から向き d に長さ len の円すい（底なし） */
  spike(b: V3, d: V3, r: number, len: number, n = 5, bend = 0) {
    const g = new THREE.ConeGeometry(r, len, this.n(n), 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPV, new THREE.Vector3(...d).normalize()));
    g.translate(b[0], b[1], b[2]);
    return this.add(g, bend);
  }
  /** 点列をなめらかにつなぐ先細りの管（脚・腕・触角） */
  pipe(pts: V3[], r0: number, r1: number, tub: number, rad: number, bend = 0) {
    const tb = this.hi ? Math.round(tub * this.fine) : Math.max(2, tub - 2), rd = this.n(rad);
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
    return this.add(g, bend);
  }
  /** 水平の葉形の板（`limb`）：付け根の中心 c・向き d（水平）・長さ・幅。尾扇・泳ぎ脚・触角の板・尾肢 */
  leaf(c: V3, d: V3, len: number, wid: number, cols = 6, bend = 0) {
    const dd = new THREE.Vector3(...d).normalize();
    const e = new THREE.Vector3(0, 0, 1).addScaledVector(dd, -dd.z);
    if (e.lengthSq() < 1e-6) e.set(1, 0, 0);
    e.normalize();
    const origin: V3 = [c[0] - e.x * wid / 2, c[1] - e.y * wid / 2, c[2] - e.z * wid / 2];
    const L = len, Wd = wid;
    const outline: Pts = [[0, 0], [0.3 * L, -0.05 * Wd], [0.75 * L, 0.2 * Wd], [L, 0.5 * Wd], [0.75 * L, 0.8 * Wd], [0.3 * L, 1.05 * Wd], [0.01, Wd]];
    return this.add(limb(origin, [dd.x, dd.y, dd.z], outline, this.n(cols, 3), 1, 0, 0), bend);
  }
  done(): Part {
    for (const g of this.parts) {
      if (g.userData.eye && this.darkEye) setUV(g, () => EYE_UV);
      else setUV(g, (x, _y, z) => [clampUV(x * 1.6 + 0.5), clampUV(z * 0.9 + 0.5)]);
    }
    finishParts(this.parts);
    return finalize(this.parts);
  }
}

/** 目の暗い小片：画像の左下隅（UV 0〜0.04）。`def.paint` の後に呼ぶ（体の UV は 0.04〜0.96 に収めてある） */
export function paintCrustMarks(p: Paint) {
  p.g.save();
  p.g.fillStyle = '#0c0a08';
  p.g.fillRect(0, p.H * 0.955, p.W * 0.045, p.H * 0.05);
  p.g.restore();
}

const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// --------------------------------------------------------------------------- カニ

export function buildCrab(spec: CrabSpec, detail: 0 | 1 = 0): Part {
  const k = new Kit(detail, !spec.plainEye, spec.fine ?? 1);
  const { W, L, z0, H, up } = spec;
  const t0 = z0 + 0.5, t1 = z0 + L + 0.5;
  const wf = pchip(spec.w ?? W_ROUND);
  const u = (t: number) => Math.min(1, Math.max(0, (t - t0) / L));
  const P: Prof = {
    t0, t1, cap0: L * 0.3, cap1: L * 0.1, box: spec.box ?? 2.6,
    w: (t) => W * wf(u(t)),
    top: (t) => H * (0.5 + 0.5 * Math.pow(Math.sin(Math.PI * u(t)), 0.8)),
    bot: () => H * 0.4, cy: () => 0,
  };
  const shell = tube(P, { S: k.hi ? Math.round(10 * k.fine) : 5, ang: angles(k.hi ? Math.round(14 * k.fine) : 8) });
  shell.translate(0, up, 0);
  k.add(shell);
  const edgeX = (t: number) => surfX(P, t, 0);
  const zf = z0 + L;
  const eyeR = 0.016 + W * 0.03;
  const stalk = spec.stalk ?? 0.03;
  // 目：甲羅の前縁の柄の先
  for (const s of [-1, 1]) {
    const ex = Math.max(W * 0.28, 0.02);
    k.pipe([[s * ex, up + H * 0.5, zf - 0.02], [s * ex * 1.1, up + H * 0.5 + stalk * 0.5, zf + stalk * 0.4]], 0.007, 0.006, 2, 4);
    k.eye([s * ex * 1.1, up + H * 0.5 + stalk * 0.6, zf + stalk * 0.45], eyeR);
  }
  // 前側縁の歯・横のとげ
  const nt = spec.teeth ?? 0;
  for (let i = 0; i < nt; i++) {
    if (!k.hi && i % 2) continue;
    const t = t0 + L * (0.96 - (i * 0.42) / nt);
    const x = edgeX(t), tl = spec.tooth ?? 0.03;
    for (const s of [-1, 1]) k.spike([s * x * 0.97, up + H * 0.05, t - 0.5], norm([s * 0.9, 0.1, 0.5]), tl * 0.5, tl, 4);
  }
  if (spec.side) {
    const t = t0 + L * 0.62, x = edgeX(t);
    for (const s of [-1, 1]) k.spike([s * x * 0.9, up + H * 0.05, t - 0.5], norm([s, 0.05, -0.2]), spec.side * 0.1, spec.side, 5);
  }
  // 額の角（ケルプクラブ・タカアシガニの 2 本）
  if (spec.horns) for (const s of [-1, 1]) k.spike([s * Math.max(0.012, W * 0.1), up + H * 0.4, zf - 0.02], norm([s * 0.12, 0.08, 1]), spec.horns * 0.09, spec.horns, 5);
  // 背のとげ（タラバガニ）
  if (spec.spines && k.hi) {
    const r = mulberry32(7);
    for (let i = 0; i < spec.spines; i++) {
      const t = t0 + L * (0.2 + r() * 0.6), x = (r() - 0.5) * 1.4 * edgeX(t);
      const yy = up + P.top(t) * Math.pow(Math.max(0.05, 1 - Math.pow(Math.abs(x) / Math.max(0.01, edgeX(t)), P.box)), 1 / P.box);
      k.spike([x, yy - 0.004, t - 0.5], [0, 1, 0], 0.01, 0.03, 4);
    }
  }
  // 折りたたんだ腹・貝殻（ヤドカリ）
  if (spec.abd) k.ball([0, up - H * 0.1, z0 - spec.abd * 0.35], W * 0.6, H * 0.5, spec.abd * 0.6, 8, 5);
  if (spec.shell) {
    const s = spec.shell;
    const g = new THREE.ConeGeometry(s, s * 1.8, k.n(10), k.hi ? 2 : 1, false);
    g.rotateX(-1.25);
    g.translate(0, s * 0.95 + 0.004, z0 - s * 0.1);
    k.add(g);
    k.ball([0, s * 0.95 + 0.004, z0 - s * 0.35], s * 0.98, s * 0.95, s * 0.9, 8, 5);
  }
  // はさみ 2 本
  const cl = spec.claw;
  const big = cl.big ?? 1;
  for (const s of [-1, 1]) {
    const kk = s === big ? 1 : cl.asym;
    const pl = cl.len * kk, pw = cl.palm * kk, ph = pw * (cl.tall ?? 0.7), f = cl.finger * kk;
    const tipZ = 0.5 - (1 - kk) * 0.1;
    const zP = tipZ - f * 0.9 - pl;
    const px = s * (cl.x === undefined ? W + pw * 0.9 : cl.x < 3 ? W * cl.x : 0.03);
    const yP = Math.max(up + H * 0.1, ph + 0.006);
    const rearZ = zP - pl;
    const shoulder: V3 = [s * Math.min(W * 0.62, Math.abs(px)), up, zf - 0.02];
    const elbow: V3 = [s * (Math.abs(px) + pw * 0.4 + 0.012), yP + 0.02, (shoulder[2] + rearZ) / 2];
    k.pipe([shoulder, elbow, [px, yP, rearZ + pl * 0.3]], Math.max(0.012, pw * 0.5), Math.max(0.01, pw * 0.42), 3, 5, 0.05);
    k.ball([px, yP, zP], pw, ph, pl, 9, 5);
    for (const j of [-1, 1]) k.spike([px + j * pw * 0.45, yP, zP + pl * 0.8], norm([-j * 0.16, 0, 1]), pw * 0.4, f + pl * 0.2, 5);
  }
  // 歩脚
  const lg = spec.legs;
  const fan = lg.fan ?? 0.45;
  for (let i = 0; i < lg.pairs; i++) {
    const f = i / (lg.pairs - 1);
    const zh = z0 + L * (0.72 - f * 0.55);
    const hip = edgeX(zh + 0.5) * 0.85;
    const fwd = (0.5 - f) * 2 * lg.reach * fan;
    const rise = !!lg.raise && i >= lg.pairs - lg.raise;
    const lastPaddle = lg.paddle && i === lg.pairs - 1;
    for (const s of [-1, 1]) {
      if (rise) {
        const r = lg.reach;
        k.pipe([[s * hip, up + H * 0.3, zh], [s * (hip + r * 0.2), up + H + r * 0.28, zh - r * 0.15], [s * W * 0.15, up + H + r * 0.42, zh - r * 0.35]], lg.r, lg.r * 0.45, 3, 4, 0.15);
      } else if (lastPaddle) {
        const ex = hip + lg.reach * 0.3, ez = zh - lg.reach * 0.08;
        k.pipe([[s * hip, up, zh], [s * ex, up + lg.reach * 0.08, ez]], lg.r, lg.r * 0.8, 2, 4, 0.15);
        k.leaf([s * ex, up * 0.7, ez], [s * 0.85, 0, -0.5], lg.reach * 0.7, lg.reach * 0.34, 6, 0.15);
      } else {
        const o = lg.reach;
        k.pipe([[s * hip, up, zh], [s * (hip + o * 0.5), up + o * 0.38, zh + fwd * 0.4], [s * (hip + o * 0.85), up * 0.5, zh + fwd * 0.8], [s * (hip + o), 0.004, zh + fwd]], lg.r, lg.r * 0.4, 4, 5, 0.15);
      }
    }
  }
  return k.done();
}

// --------------------------------------------------------------------------- エビ

export function buildLobster(spec: LobsterSpec, detail: 0 | 1 = 0): Part {
  const k = new Kit(detail, true);
  const { hl, W, H, aW, aH, fan } = spec;
  const zHead = 0.5 - hl;                      // 頭胸甲の後端
  const zTail = -0.5 + fan;                    // 腹の後端（尾扇の付け根）
  const arch = spec.arch ?? 0;
  const y0 = Math.max(0.04, H * 0.6) + 0.02;   // 体の中心の高さ
  // 頭胸甲
  const tH0 = zHead + 0.5, tH1 = 1;
  const P: Prof = {
    t0: tH0, t1: tH1, cap0: 0.02, cap1: hl * 0.12, box: spec.box ?? 2.2,
    w: (t) => W * pchip([[0, 0.9], [0.5, 1], [1, spec.front ?? 0.62]])((t - tH0) / hl),
    top: () => H * 0.5, bot: () => H * 0.4, cy: () => 0,
  };
  const head = tube(P, { S: k.hi ? 8 : 3, ang: angles(k.hi ? 10 : 6) });
  head.translate(0, y0, 0);
  k.add(head);
  // 腹：節ごとに輪 3 つ（ふくらみ・くびれ）。後ろへ細くなる
  const N = spec.segs ?? 6;
  const aLen = zHead + 0.02 - zTail;
  const t0 = zTail + 0.5, t1 = zHead + 0.5 + 0.02;
  const ts: number[] = [];
  for (let i = 0; i < N; i++) for (const fr of (k.hi ? [0.12, 0.5, 0.88] : [0.2, 0.8])) ts.push(t0 + ((i + fr) / N) * aLen);
  const segOf = (t: number) => ((t - t0) / aLen) * N;
  const taper = (t: number) => 0.55 + 0.45 * pchip([[0, 0.5], [0.2, 0.85], [1, 1]])((t - t0) / aLen);
  const rg = spec.ridge ?? 0.05;
  const PA: Prof = {
    t0, t1, cap0: 0, cap1: 0, box: 2.4,
    w: (t) => aW * taper(t) * (1 + rg * Math.sin(Math.PI * (segOf(t) % 1))),
    top: (t) => aH * 0.5 * taper(t) * (1 + rg * 1.3 * Math.sin(Math.PI * (segOf(t) % 1))),
    bot: (t) => aH * 0.38 * taper(t),
    cy: (t) => arch * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - t0) / aLen))) - 0.012 * (1 - (t - t0) / aLen),
  };
  const abd = tube(PA, { S: ts.length - 1, ts, ang: angles(k.hi ? 8 : 5) });
  abd.translate(0, y0, 0);
  k.add(abd);
  // 尾扇：中央の尾節 1 枚と左右の尾肢 2 枚ずつ
  const yT = y0 - 0.012;
  k.leaf([0, yT, zTail + 0.01], [0.02, 0, -1], fan * 0.98, aW * 0.7, 5);
  for (const s of [-1, 1]) {
    k.leaf([s * aW * 0.45, yT, zTail + 0.01], [s * 0.3, 0, -1], fan * 0.98, aW * 0.62, 5);
    k.leaf([s * aW * 0.8, yT, zTail + 0.02], [s * 0.7, 0, -0.7], fan * 0.9, aW * 0.55, 5);
  }
  // 目・額のとげ
  const zf = 0.5;
  const ex = W * 0.55;
  for (const s of [-1, 1]) {
    k.pipe([[s * ex, y0 + H * 0.3, zf - hl * 0.08], [s * ex * 1.05, y0 + H * 0.38, zf + 0.012]], 0.009, 0.008, 2, 4);
    k.eye([s * ex * 1.05, y0 + H * 0.4, zf + 0.015], 0.016 + W * 0.04);
    if (spec.horns) k.spike([s * W * 0.4, y0 + H * 0.4, zf - 0.03], norm([s * 0.15, 0.4, 1]), spec.horns * 0.14, spec.horns, 4);
  }
  // 触角
  const a = spec.ant;
  for (const s of [-1, 1]) {
    if (a.plate) {
      // 平たい板になった触角：前へ張り出す
      k.leaf([s * W * 0.45, y0 + H * 0.1, zf - 0.01], [s * 0.12, 0, 1], a.plate[0], a.plate[1], 6, 0.05);
      k.leaf([s * W * 0.15, y0 + H * 0.15, zf], [s * 0.2, 0, 1], a.plate[0] * 0.5, a.plate[1] * 0.35, 4, 0.05);
    } else {
      const l = a.len;
      k.pipe([[s * W * 0.3, y0 + H * 0.3, zf - 0.04], [s * W * 0.7, y0 + H * 0.45 + 0.02, zf + l * 0.3], [s * (W * 0.8 + l * a.spread * 0.6), y0 + H * 0.4, zf + l * 0.7], [s * (W + l * a.spread), y0 + H * 0.15, zf + l]], a.r, a.r * 0.15, 5, 4, 0.3);
      k.pipe([[s * W * 0.15, y0 + H * 0.25, zf - 0.03], [s * W * 0.3, y0 + H * 0.3, zf + l * 0.25], [s * W * 0.45, y0 + H * 0.2, zf + l * 0.45]], a.r * 0.4, a.r * 0.1, 3, 3, 0.3);
    }
  }
  // 歩脚（5 対）と、あれば長いはさみ脚
  const lg = spec.legs;
  for (let i = 0; i < lg.n; i++) {
    if (!k.hi && i % 2) continue;
    const zh = zf - hl * (0.2 + 0.7 * (i / Math.max(1, lg.n - 1)));
    const fwd = (0.4 - i / Math.max(1, lg.n - 1)) * lg.reach * 0.6;
    for (const s of [-1, 1]) {
      k.pipe([[s * W * 0.6, y0 - H * 0.2, zh], [s * (W + lg.reach * 0.5), y0 + H * 0.1, zh + fwd * 0.4], [s * (W + lg.reach), 0.004, zh + fwd]], lg.r, lg.r * 0.4, 3, 4, 0.15);
    }
  }
  if (spec.claw) {
    const c = spec.claw;
    for (const s of [-1, 1]) {
      const zE = zf + c.len * 0.7;
      k.pipe([[s * W * 0.5, y0 - H * 0.1, zf - hl * 0.15], [s * (W + c.len * 0.2), y0 + 0.0, zf + c.len * 0.3], [s * (W + c.len * 0.3), y0 - 0.01, zE]], c.palm * 0.5, c.palm * 0.45, 3, 4, 0.1);
      k.ball([s * (W + c.len * 0.3), y0 - 0.01, zE + c.palm * 2], c.palm, c.palm * 0.8, c.palm * 2.6, 7, 4);
      for (const j of [-1, 1]) k.spike([s * (W + c.len * 0.3) + j * c.palm * 0.4, y0 - 0.01, zE + c.palm * 4], norm([-j * 0.15, 0, 1]), c.palm * 0.35, c.palm * 3, 4);
    }
  }
  return k.done();
}

// --------------------------------------------------------------------------- グソクムシ・三葉虫

export function buildIsopod(spec: IsopodSpec, detail: 0 | 1 = 0): Part {
  const k = new Kit(detail, spec.eye > 0);
  const { W, H, n, head, tail, step } = spec;
  const tri = spec.kind === 'trilobite';
  const wf = pchip(spec.w);
  const sw = (1 - tail - head) / n;
  // 輪の位置（後→前）：尾盾 3、胸の節ごとに 3（段の高いところ・中ほど・低いところ）、頭 4
  const ts: number[] = k.hi ? [0, tail * 0.4, tail * 0.8] : [0, tail * 0.6];
  for (let i = 0; i < n; i++) for (const fr of (k.hi ? [0.03, 0.5, 0.97] : [0.04, 0.96])) ts.push(tail + (i + fr) * sw);
  for (const fr of (k.hi ? [0.08, 0.4, 0.75, 1] : [0.3, 1])) ts.push(1 - head + head * fr);
  /** 節の中の位置（0＝後ろの縁・1＝前の縁）。胸の外は 0 */
  const fr = (t: number) => (t > tail && t < 1 - head ? ((t - tail) / sw) % 1 : 0);
  const inThorax = (t: number) => t > tail && t < 1 - head;
  const P: Prof = {
    t0: 0, t1: 1, cap0: 0.1, cap1: head * 0.35, box: spec.box ?? 2.4,
    w: (t) => W * wf(t) * (inThorax(t) ? 1 - step * 0.45 * fr(t) : 1),
    top: (t) => H * 0.5 * pchip([[0, 0.55], [0.5, 1], [1, 0.6]])(t) * (inThorax(t) ? 1 - step * fr(t) : 1),
    bot: () => H * 0.14,
    cy: () => H * 0.14,
  };
  const ax = spec.axial ?? 0;
  const R = spec.rad ? (k.hi ? spec.rad : 5) : (k.hi ? 12 : 8);
  const body = tube(P, {
    S: ts.length - 1, ts, ang: angles(R),
    rm: ax ? (_t, a) => 1 + ax * Math.exp(-Math.pow(Math.min(a, Math.PI * 2 - a) / 0.5, 2)) : undefined,
  });
  body.translate(0, 0.02, 0);
  k.add(body);
  const yTop = 0.02 + H * 0.14 + H * 0.4;
  // 目
  if (spec.eye > 0) for (const s of [-1, 1]) k.eye([s * W * wf(0.9) * (tri ? 0.38 : 0.6), tri ? yTop : 0.02 + H * 0.3, 1 - head * 0.45 - 0.5], spec.eye);
  // 触角
  const zh = 0.5 - 0.01;
  for (const s of [-1, 1]) {
    const l = spec.ant;
    k.pipe([[s * W * 0.2, 0.04, zh], [s * (W * 0.35 + l * 0.2), 0.05, zh + l * 0.5], [s * (W * 0.5 + l * 0.5), 0.04, zh + l]], 0.01, 0.003, 3, 3, 0.3);
  }
  // 頬のとげ（三葉虫）
  if (spec.genal) for (const s of [-1, 1]) k.spike([s * W * 0.92, 0.02 + H * 0.2, 1 - head - 0.5 + head * 0.12], norm([s * 0.12, 0, -1]), spec.genal * 0.1, spec.genal, 4);
  // 足（殻の縁の下。L1 は描かない）
  for (let i = 0; i < spec.legs && k.hi; i++) {
    if (spec.legs > 10) { // ムカデエビ：泳ぎ脚は小さなとげで
      const t = tail + sw * (0.5 + i), x = W * wf(Math.min(1, t)) * 0.55;
      for (const s of [-1, 1]) k.spike([s * x, 0.03, t - 0.5], norm([s * 0.8, -0.4, 0.2]), 0.012, spec.legLen, 3);
      continue;
    }
    const t = tail + sw * (0.5 + i * (n / spec.legs));
    const x = W * wf(Math.min(1, t)) * 0.75;
    for (const s of [-1, 1]) {
      k.pipe([[s * x, 0.025, t - 0.5], [s * (x + spec.legLen * 0.5), 0.02, t - 0.5 + 0.01], [s * (x + spec.legLen), 0.004, t - 0.5 + 0.02]], 0.01, 0.004, 2, 3, 0.15);
    }
  }
  // 尾肢（左右の小さな板）
  if (spec.kind === 'isopod') for (const s of [-1, 1]) k.leaf([s * W * 0.12, 0.03, -0.5 + tail * 0.5], [s * 0.3, 0, -1], tail * 0.6, W * 0.22, 4);
  return k.done();
}

// --------------------------------------------------------------------------- 入口

/** 種 id の体（kind の既定の系統にフォールバック）。detail 0＝L0／1＝L1（同じ作り方で細かさだけ落とす） */
export function buildCrust(id: string, kind: 'lobster' | 'isopod', detail: 0 | 1 = 0): Part {
  const c = CRUST_SPEC[id] ?? (kind === 'lobster' ? CRUST_SPEC.lobster : CRUST_SPEC.isopod);
  return c.t === 'crab' ? buildCrab(c.s, detail) : c.t === 'lobster' ? buildLobster(c.s, detail) : buildIsopod(c.s, detail);
}
