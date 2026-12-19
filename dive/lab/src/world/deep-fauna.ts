// 深海（deep.ts）専用の生き物・骨の形。低ポリ＋頂点色。共有部品は触らない。
// 形の根拠は、NOAA / MBARI の深海探査映像の静止画（NOTES.md）。サイズは実物（cm）に合わせる。
//  ・ブタナマコ（Scotoplanes）：10 cm ほどの半透明な桃〜紫の体。背に突起、腹側に太い管足が 3 対。
//  ・クモヒトデ：丸い盤に細く長い腕 5 本。泥の上に折り曲げて広げる。
//  ・ウミエラ：泥に刺さる柄と、羽根状の枝。橙〜白。
//  ・ウニ（深海ウニ）：球に細い棘。
//  ・ヤギ類（深海サンゴ）：1 つの面に広がる枝分かれ。
//  ・エビ・カニ（コシオリエビ）：赤橙の小さな体と大きな鋏。
//  ・マンガン塊・小石：泥の上の暗褐色の丸い塊。
//  ・ホネクイハナムシ（Osedax）：骨から生える白い柄の先の赤い羽毛状の鰓。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, rng } from './noise';
import { mergeGeoms } from './reef';

type RGB = [number, number, number];

/** 位置・法線・頂点色・AO だけの形に揃える（mergeGeoms の条件） */
function finish(g: THREE.BufferGeometry, color: (x: number, y: number, z: number) => RGB): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  if (!g.index) g = mergeVertices(g, 1e-4);
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = color(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color') g.deleteAttribute(n);
  return g;
}
const solid = (c: RGB) => () => c;

/** 太さが変わる管（骨の棘突起用。色は後で付ける） */
function pipeBone(pts: THREE.Vector3[], r: (u: number) => number, seg: number, rad: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const per = rad + 1;
  for (let i = 0; i < p.count; i++) {
    const u = Math.floor(i / per) / seg, c = curve.getPointAt(Math.min(1, u)), rr = r(u);
    p.setXYZ(i, c.x + n.getX(i) * rr, c.y + n.getY(i) * rr, c.z + n.getZ(i) * rr);
  }
  return g;
}

export function tubeGeo(pts: THREE.Vector3[], r0: number, r1: number, color: RGB | ((x: number, y: number, z: number) => RGB), seg = 8, rad = 5): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  const per = rad + 1;
  for (let i = 0; i < p.count; i++) {
    const s = Math.floor(i / per) / seg;
    const r = r0 + (r1 - r0) * s;
    const c = curve.getPointAt(Math.min(1, s));
    p.setXYZ(i, c.x + n.getX(i) * r, c.y + n.getY(i) * r, c.z + n.getZ(i) * r);
  }
  return finish(g, typeof color === 'function' ? color : solid(color));
}

/** ブタナマコ（クマナマコの仲間）。半透明な桃色で、背に突起、腹に管足 */
export function seaPigGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.SphereGeometry(0.5, 14, 9);
  const bp = body.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const n = fbm3(x * 3, y * 3, z * 3, 2, 31) * 0.12;
    bp.setXYZ(i, x * (1.15 + n) * 1.0, Math.max(y, -0.1) * 0.55 * (1 + n), z * 0.62 * (1 + n));
  }
  parts.push(finish(body, (x, y) => [0.72 + y * 0.1, 0.68 + y * 0.1, 0.86]));
  // 背の突起（前寄りの 2 本は長い）
  for (let i = 0; i < 3; i++) {
    const t = i / 2;
    const c = new THREE.ConeGeometry(0.035, i < 2 ? 0.5 : 0.3, 5);
    c.rotateZ(-0.35 - t * 0.2);
    c.translate(-0.3 + t * 0.5, 0.3, (i % 2 ? 1 : -1) * 0.1);
    parts.push(finish(c, solid([0.78, 0.74, 0.9])));
  }
  // 管足（太い脚）3 対
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const l = new THREE.CylinderGeometry(0.04, 0.05, 0.42, 6);
    l.translate(0, -0.16, 0);
    l.rotateX(s * 0.35);
    l.translate(-0.3 + k * 0.3, -0.04, s * 0.2);
    parts.push(finish(l, solid([0.7, 0.66, 0.84])));
  }
  return mergeGeoms(parts);
}

/** 細長いナマコ（泥の上に転がる褐色のもの） */
export function sleekCucumberGeometry(): THREE.BufferGeometry {
  const pts = [new THREE.Vector3(-0.5, 0.04, 0), new THREE.Vector3(-0.2, 0.07, 0.06), new THREE.Vector3(0.15, 0.07, -0.05), new THREE.Vector3(0.5, 0.04, 0.02)];
  const g = tubeGeo(pts, 0.055, 0.04, (x, y, z) => { const n = fbm3(x * 9, y * 9, z * 9, 2, 5); return [0.55 + n * 0.25, 0.4 + n * 0.2, 0.36 + n * 0.15]; }, 14, 7);
  return g;
}

export function brittleStarGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const d = new THREE.SphereGeometry(0.1, 8, 5); d.scale(1, 0.4, 1); d.translate(0, 0.02, 0);
  parts.push(finish(d, solid([0.86, 0.72, 0.62])));
  const R = rng(9);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + R() * 0.3, c = Math.cos(a), s = Math.sin(a), bend = (R() - 0.5) * 1.3;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4, ang = a + bend * t * t; pts.push(new THREE.Vector3(Math.cos(ang) * (0.08 + t * 0.78), 0.015 + 0.02 * Math.sin(t * 3), Math.sin(ang) * (0.08 + t * 0.78))); }
    void c; void s;
    parts.push(tubeGeo(pts, 0.022, 0.006, [0.8, 0.66, 0.56], 6, 4));
  }
  return mergeGeoms(parts);
}

export function seaPenGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tubeGeo([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.01, 0.15, 0), new THREE.Vector3(0.02, 0.4, 0.01), new THREE.Vector3(0, 1, 0)], 0.03, 0.012, [0.95, 0.7, 0.5], 8, 5));
  // 羽根（左右に並ぶ小さな葉）
  const n = 22;
  for (let i = 0; i < n; i++) {
    const t = 0.38 + (i / n) * 0.62, y = t, len = 0.32 * Math.sin((1 - (t - 0.38) / 0.62) * 1.4 + 0.2) + 0.06;
    for (const s of [-1, 1]) {
      const c = new THREE.ConeGeometry(0.03, len, 4);
      c.rotateZ(-s * (Math.PI / 2 - 0.35));
      c.translate(s * len * 0.5, y, 0);
      c.rotateY(0.0);
      parts.push(finish(c, solid([0.95, 0.5 + (i % 2) * 0.15, 0.3 + (i % 2) * 0.2])));
    }
  }
  return mergeGeoms(parts);
}

export function urchinGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const b = new THREE.SphereGeometry(0.5, 9, 6); b.scale(1, 0.75, 1); b.translate(0, 0.35, 0);
  parts.push(finish(b, solid([0.7, 0.55, 0.6])));
  const R = rng(4);
  for (let i = 0; i < 34; i++) {
    const u = R() * 2 - 1, th = R() * 6.283, rr = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(rr * Math.cos(th), Math.abs(u) * 0.8 + 0.1, rr * Math.sin(th)).normalize();
    const sp = new THREE.ConeGeometry(0.035, 0.7, 4);
    sp.translate(0, 0.35, 0);
    sp.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    sp.translate(0, 0.35, 0);
    parts.push(finish(sp, solid([0.8, 0.62, 0.66])));
  }
  return mergeGeoms(parts);
}

/** 深海のヤギ類（ウミトサカ・サンゴ類）：1 つの面に広がる枝分かれ。岩の上に */
export function gorgonianGeometry(seed: number, col: RGB): THREE.BufferGeometry {
  const R = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const branch = (p: THREE.Vector3, ang: number, len: number, r: number, depth: number) => {
    const q = p.clone().add(new THREE.Vector3(Math.sin(ang) * len, Math.cos(ang) * len, (R() - 0.5) * len * 0.15));
    const mid = p.clone().lerp(q, 0.5); mid.z += (R() - 0.5) * len * 0.1;
    parts.push(tubeGeo([p, mid, q], r, r * 0.7, col, 3, 4));
    if (depth > 0) {
      const nb = depth > 2 ? 2 : 2 + (R() < 0.5 ? 1 : 0);
      for (let i = 0; i < nb; i++) branch(q, ang + (i - (nb - 1) / 2) * (0.5 + R() * 0.35) + (R() - 0.5) * 0.2, len * (0.62 + R() * 0.18), r * 0.7, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, 0, 0), (R() - 0.5) * 0.3, 0.32, 0.018, 4);
  return mergeGeoms(parts);
}

/** コシオリエビ・エビ：赤橙の小さな体、長い鋏、触角 */
export function squatLobsterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const b = new THREE.CapsuleGeometry(0.08, 0.2, 3, 7); b.rotateZ(Math.PI / 2); b.scale(1, 0.8, 1); b.translate(0, 0.1, 0);
  parts.push(finish(b, (x) => [0.92, 0.66 + x * 0.1, 0.34]));
  const tail = new THREE.ConeGeometry(0.07, 0.2, 5); tail.rotateZ(Math.PI / 2); tail.translate(-0.28, 0.08, 0); parts.push(finish(tail, solid([0.9, 0.35, 0.25])));
  for (const s of [-1, 1]) {
    parts.push(tubeGeo([new THREE.Vector3(0.18, 0.1, s * 0.07), new THREE.Vector3(0.45, 0.12, s * 0.16), new THREE.Vector3(0.7, 0.08, s * 0.12)], 0.025, 0.014, [1, 0.5, 0.38], 4, 4));
    parts.push(tubeGeo([new THREE.Vector3(0.2, 0.15, s * 0.04), new THREE.Vector3(0.7, 0.3, s * 0.12), new THREE.Vector3(1.1, 0.12, s * 0.3)], 0.006, 0.003, [0.95, 0.75, 0.6], 4, 3));
    for (let k = 0; k < 3; k++) parts.push(tubeGeo([new THREE.Vector3(0.08 - k * 0.1, 0.08, s * 0.08), new THREE.Vector3(0.1 - k * 0.1, 0.18, s * 0.25), new THREE.Vector3(0.12 - k * 0.1, 0.0, s * 0.34)], 0.012, 0.006, [0.9, 0.38, 0.28], 3, 3));
  }
  return mergeGeoms(parts);
}

/** マンガン塊・小石（丸く不揃い。暗褐色〜灰） */
export function noduleGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm3(v.x * 3, v.y * 3, v.z * 3, 3, 12);
    const f = 1 + n * 0.45;
    p.setXYZ(i, v.x * f * 1.15, Math.max(v.y * f * 0.7, -0.12) + 0.12, v.z * f);
  }
  return finish(g, (x, y, z) => { const n = fbm3(x * 12, y * 12, z * 12, 2, 7); return [0.12 + n * 0.1, 0.11 + n * 0.1, 0.1 + n * 0.09]; });
}

/** 巣穴・穴の縁の盛り上がり（泥色の輪＋暗い中心） */
export function burrowGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.5, 1, 0.5, 12, 2, true);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), n = 1 + fbm3(Math.cos(a) * 2, Math.sin(a) * 2, p.getY(i), 2, 3) * 0.3;
    p.setXYZ(i, p.getX(i) * n, p.getY(i) * 0.4 + 0.1, p.getZ(i) * n);
  }
  const lowCol: RGB = [0.5, 0.45, 0.38];
  return finish(g, (x, y) => (y > 0.1 ? [0.05, 0.045, 0.04] : lowCol));
}

/** ホネクイハナムシ：白〜桃色の柄の先に、赤い羽毛状の鰓（4〜5 本） */
export function osedaxGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tubeGeo([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.4, 0), new THREE.Vector3(0.0, 0.8, 0.02)], 0.1, 0.07, [0.93, 0.95, 0.93], 4, 5)); // 写真 Osedax_roseus：白灰の柄、先端の鰓だけ赤桃
  const R = rng(77);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + R() * 0.5;
    const pts = [new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(Math.cos(a) * 0.25, 1.2 + R() * 0.2, Math.sin(a) * 0.25), new THREE.Vector3(Math.cos(a) * 0.5, 1.2 + R() * 0.3, Math.sin(a) * 0.5)];
    parts.push(tubeGeo(pts, 0.07, 0.04, (x, y) => [0.9, 0.7 - (y - 0.8) * 0.2, 0.68 - (y - 0.8) * 0.2], 5, 5));
  }
  return mergeGeoms(parts);
}

/** 二枚貝（シロウリガイの仲間）：片側が開いた白い貝 */
export function clamGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, 10, 6);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.5, Math.max(p.getY(i), -0.05) * 0.5, p.getZ(i) * 0.9);
  return finish(g, (x, y, z) => { const n = fbm3(x * 6, y * 6, z * 6, 2, 3); return [0.9 - n * 0.15, 0.88 - n * 0.15, 0.8 - n * 0.15]; });
}

/** ヌタウナギ：灰桃色の細長い体（泥や骨の上に横たわる） */
export function hagfishGeometry(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const pts: THREE.Vector3[] = [];
  const ph = R() * 6;
  for (let k = 0; k <= 7; k++) pts.push(new THREE.Vector3(-0.5 + k / 7, 0.05, Math.sin(k * 0.9 + ph) * 0.1));
  return tubeGeo(pts, 0.075, 0.04, (x, y, z) => { const n = fbm3(x * 8, y * 8, z * 8, 2, 4); return [0.62 + n * 0.1, 0.5 + n * 0.1, 0.55 + n * 0.1]; }, 18, 8); // 写真 Whale_fall / Pacific hagfish：太い桃灰色の体
}

// ---------------- クジラの骨 ----------------
// 写真（Whalefall_hires.jpg：骨の大半が黄〜黄緑の細菌マットで覆われ、所々に暗灰色の骨が出ている。肋骨は灰褐色で黒い斑）
const boneColB = (bare: number) => (x: number, y: number, z: number): RGB => {
  const m = fbm3(x * 1.1, y * 1.1, z * 1.1, 3, 21);
  const yellow = sstepL(-0.42 - bare, -0.1 - bare, m);
  const fine = fbm3(x * 6, y * 6, z * 6, 2, 22);
  const dark = sstepL(0.1, 0.3, fine) * 0.8;
  const k = 0.85 + fine * 0.25;
  let r = 0.64 + m * 0.1, g = 0.5 + m * 0.1, b = 0.32 + m * 0.1; // 裸の骨：黄土〜飴色（Davidson の写真）
  r = r * (1 - yellow) + 0.84 * k * yellow; g = g * (1 - yellow) + 0.82 * k * yellow; b = b * (1 - yellow) + 0.4 * k * yellow;
  return [r * (1 - dark * 0.7), g * (1 - dark * 0.7), b * (1 - dark * 0.7)];
};
function sstepL(a: number, b: number, x: number) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
const boneCol = boneColB(0);
const ribCol = boneColB(0.12);

export type WhaleBones = { geo: THREE.BufferGeometry; anchors: { p: THREE.Vector3; n: THREE.Vector3 }[]; obstacles: { x: number; z: number; r: number }[]; len: number };

/** 骨格を組む。cx, cz＝中心、floor＝床の高さ関数。体長 12 m。骨は一部が泥に沈んでいる */
export function whaleSkeleton(cx: number, cz: number, floor: (x: number, z: number) => number, yaw: number): WhaleBones {
  const R = rng(1201);
  const parts: THREE.BufferGeometry[] = [];
  const anchors: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const W = (lx: number, ly: number, lz: number, sink = 0.15) => { // 局所座標→世界
    const x = cx + lx * cy - lz * sy, z = cz + lx * sy + lz * cy;
    return new THREE.Vector3(x, floor(x, z) + ly - sink, z);
  };
  const lumpy = (g: THREE.BufferGeometry, k: number, seed: number) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const n = fbm3(p.getX(i) * 4, p.getY(i) * 4, p.getZ(i) * 4, 2, seed) * k;
      p.setXYZ(i, p.getX(i) * (1 + n), p.getY(i) * (1 + n), p.getZ(i) * (1 + n));
    }
  };
  const add = (g: THREE.BufferGeometry, anchor = true) => {
    parts.push(g);
    if (!anchor) return;
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 5) if (n.getY(i) > -0.1 && R() < 0.6) anchors.push({ p: new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)), n: new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)) });
  };
  const obstacles: { x: number; z: number; r: number }[] = [];
  // 背骨：前（頭側, -x）から尾（+x）。ゆるいS字。尾の端は泥に埋もれる
  const nv = 30;
  const spinePt = (t: number) => ({ lx: -5 + t * 11.5, lz: Math.sin(t * 3.2) * 0.9 + 0.4 * Math.sin(t * 9) });
  for (let i = 0; i < nv; i++) {
    const t = i / (nv - 1), q = spinePt(t), q2 = spinePt(Math.min(1, t + 0.02));
    const ang = Math.atan2(q2.lz - q.lz, q2.lx - q.lx);
    const sz = (0.9 - t * 0.6) * (0.9 + R() * 0.2);
    if (t > 0.85 && R() < 0.4) continue; // 尾の骨は散逸
    // 写真（Whale_fall.jpg / Whalefall_hires.jpg）：椎体は太い円盤、背の棘突起は先が丸く膨らんだ太い棍棒、左右の横突起は幅広の平たい板で縁に切れ込み
    const body = new THREE.CylinderGeometry(0.3 * sz, 0.32 * sz, 0.3, 14);
    body.rotateZ(Math.PI / 2);
    lumpy(body, 0.18, 40 + i);
    const spine = pipeBone([new THREE.Vector3(0, 0.2 * sz, 0), new THREE.Vector3(0.05 * sz, 0.5 * sz, 0), new THREE.Vector3(0.1 * sz, 0.62 * sz, 0)], (u) => (0.075 + 0.04 * Math.sin(u * 1.6) + (u > 0.6 ? 0.04 * (u - 0.6) * 2.5 : 0)) * sz * (u > 0.88 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.88) / 0.12, 2))) * 0.9 + 0.1 : 1), 8, 7);
    lumpy(spine, 0.2, 50 + i);
    const plates: THREE.BufferGeometry[] = [];
    for (const sg of [-1, 1]) {
      const tr = new THREE.SphereGeometry(1, 10, 6); tr.scale(0.2 * sz, 0.045 * sz, 0.62 * sz); tr.translate(0, 0.08 * sz, sg * 0.5 * sz);
      const tp = tr.attributes.position as THREE.BufferAttribute;
      for (let q = 0; q < tp.count; q++) { const zz = Math.abs(tp.getZ(q)); tp.setY(q, tp.getY(q) - zz * 0.12 + (Math.sin(tp.getX(q) * 18 / sz) * 0.025 * sz) * (zz > 0.4 * sz ? 1 : 0)); }
      lumpy(tr, 0.22, 60 + i + sg);
      plates.push(tr);
    }
    const vert = mergeGeoms([body, spine, ...plates].map((g) => finish(g, boneCol)));
    // 少しずつ捩れて崩れている
    const jx = (R() - 0.5) * 0.12, jz = (R() - 0.5) * 0.25;
    vert.rotateY(-(ang + yaw) + (R() - 0.5) * 0.2); vert.rotateX((R() - 0.5) * 0.5);
    const w = W(q.lx + jx, 0.22 * sz, q.lz + jz, 0.06);
    vert.translate(w.x, w.y, w.z);
    vert.deleteAttribute('normal'); vert.computeVertexNormals();
    add(vert);
    if (i % 4 === 0) obstacles.push({ x: w.x, z: w.z, r: 1.6 });
  }
  // 肋骨：背骨の i=6..20 から左右へ。倒れて外へ広がり、先は泥に沈む
  for (let i = 6; i < 22; i++) {
    const t = i / (nv - 1), q = spinePt(t);
    for (const s of [-1, 1]) {
      if (R() < 0.12) continue;
      const L = (1.0 + Math.sin((i - 6) / 16 * 3.14) * 1.1) * (0.85 + R() * 0.3);
      // 写真（Whalefall_hires / MBNMS）：肋骨は背骨から外へ弧を描いて立ち上がり、先は泥に刺さる。ほとんどは立ったままで、一部だけ倒れる
      const fallen = R() < 0.3, A = fallen ? 0.12 + R() * 0.15 : 0.55 + R() * 0.5, curl = (R() - 0.5) * 0.3;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 6; k++) {
        const u = k / 6;
        pts.push(W(q.lx + u * curl + (R() - 0.5) * 0.015, 0.3 + A * Math.sin(Math.min(1, u * 1.15) * 2.6) * (1 - u * 0.25), q.lz + s * L * (0.45 * u + 0.6 * Math.pow(u, 1.2)), 0.08 + Math.pow(u, 3) * 0.3));
      }
      const g = ribGeo(pts, new THREE.Vector3(cy, 0, sy), 0.1, 0.06, 0.03, ribCol, 14);
      add(g);
    }
  }
  // 下顎骨（2 本の長い湾曲した骨）と頭骨、肩甲骨
  const head = spinePt(0);
  for (const s of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push(W(head.lx - 0.4 - u * 3.2, 0.2 + Math.sin(u * 3.14) * 0.25, head.lz + s * (0.9 + Math.sin(u * 2.4) * 0.45 - u * 0.5), 0.2)); }
    add(tubeGeo(pts, 0.2, 0.11, ribCol, 14, 7));
    obstacles.push({ x: pts[4].x, z: pts[4].z, r: 1.4 });
    // 肩甲骨（扁平な扇）
    const sc = new THREE.CircleGeometry(0.55, 7); sc.scale(1, 1, 1); sc.rotateX(-Math.PI / 2 + 0.2 * s); lumpy(sc, 0.15, 90);
    const swp = W(head.lx + 1.4, 0.18, head.lz + s * 1.9, 0.12);
    sc.rotateY(R() * 6); sc.translate(swp.x, swp.y, swp.z);
    const scg = finish(sc, boneCol);
    add(scg, false);
  }
  const sk = new THREE.SphereGeometry(1, 16, 10);
  const skp = sk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < skp.count; i++) {
    const x = skp.getX(i), y = skp.getY(i), z = skp.getZ(i);
    const n = fbm3(x * 2, y * 2, z * 2, 3, 15) * 0.22;
    skp.setXYZ(i, x * 1.6 * (1 + n), Math.max(y, -0.4) * 0.45 * (1 + n), z * 0.95 * (1 + n));
  }
  const skg = finish(sk, boneCol);
  skg.rotateY(-yaw);
  const sw = W(head.lx - 0.2, 0.3, head.lz, 0.3);
  skg.translate(sw.x, sw.y, sw.z);
  skg.deleteAttribute('normal'); skg.computeVertexNormals();
  add(skg);
  obstacles.push({ x: sw.x, z: sw.z, r: 2 });
  // 外れて散らばった骨（肋骨・椎骨）
  for (let i = 0; i < 6; i++) {
    const a = R() * 6.283, d = 4 + R() * 4;
    const lx = Math.cos(a) * d, lz = Math.sin(a) * d * 0.7;
    const pts: THREE.Vector3[] = [];
    const dir = R() * 6.283;
    for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push(W(lx + Math.cos(dir) * u * 1.3 + Math.sin(u * 3) * 0.2, 0.08, lz + Math.sin(dir) * u * 1.3 + Math.cos(u * 3) * 0.15, 0.1)); }
    add(tubeGeo(pts, 0.09, 0.05, ribCol, 8, 6));
  }
  const geo = mergeGeoms(parts);
  // 色は全体を作ってから、床からの高さで塗る（写真 Whalefall_hires：低い所は黄色い細菌マットが厚く覆い、上の骨は灰褐色に黒い斑）
  {
    const p = geo.attributes.position as THREE.BufferAttribute, c = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = y - floor(x, z);
      const m = fbm3(x * 0.9, y * 0.9, z * 0.9, 3, 21), fine = fbm3(x * 7, y * 7, z * 7, 3, 22);
      const matH = 0.2 + m * 0.3;
      const yel = 1 - sstepL(matH - 0.1, matH + 0.1, h); // 低いほどマット
      const k = 0.8 + fine * 0.35;
      let r = 0.22 + m * 0.08, g = 0.19 + m * 0.07, b = 0.15 + m * 0.05; // 裸の骨：灰褐色
      const dark = sstepL(0.08, 0.28, fine) * 0.75; // 黒い斑
      r *= 1 - dark * 0.7; g *= 1 - dark * 0.7; b *= 1 - dark * 0.7;
      const mr = 0.5 * k, mg = 0.4 * k, mb = 0.08 * k; // 黄色〜からし色のマット
      c.setXYZ(i, r * (1 - yel) + mr * yel, g * (1 - yel) + mg * yel, b * (1 - yel) + mb * yel);
    }
  }
  return { geo, anchors, obstacles, len: 12 };
}


/** 肋骨：平たく反った帯（写真 MBNMS_Whale_Fall_at_Davidson / Whale_fall：幅の広い面が背骨の方向を向く）。wd＝幅の向き */
export function ribGeo(pts: THREE.Vector3[], wd: THREE.Vector3, w0: number, w1: number, th: number, color: (x: number, y: number, z: number) => RGB, seg = 12): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const RS = 8;
  const pos: number[] = [], idx: number[] = [];
  const T = new THREE.Vector3(), Bn = new THREE.Vector3();
  for (let k = 0; k <= seg; k++) {
    const u = k / seg, c = curve.getPointAt(u);
    curve.getTangentAt(u, T);
    Bn.crossVectors(T, wd).normalize();
    const w = w0 + (w1 - w0) * Math.pow(u, 0.8), n = 1 + fbm3(c.x * 6, c.y * 6, c.z * 6, 2, 30) * 0.25;
    for (let a = 0; a < RS; a++) {
      const an = (a / RS) * 6.283;
      pos.push(c.x + (wd.x * Math.cos(an) * w + Bn.x * Math.sin(an) * th) * n, c.y + (wd.y * Math.cos(an) * w + Bn.y * Math.sin(an) * th) * n, c.z + (wd.z * Math.cos(an) * w + Bn.z * Math.sin(an) * th) * n);
    }
  }
  for (let k = 0; k < seg; k++) for (let a = 0; a < RS; a++) { const a2 = (a + 1) % RS, i0 = k * RS + a, i1 = k * RS + a2, i2 = (k + 1) * RS + a, i3 = (k + 1) * RS + a2; idx.push(i0, i2, i1, i1, i2, i3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return finish(g, color);
}

/** 深海のヤギ類（太い橙のタイプ。写真 Sea_fans_-_Oceanographer_Canyon.jpg：短い太い指状の枝が数本、橙〜黄褐色、ポリプでざらつく） */
export function gorgonianBushGeometry(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tubeGeo([new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0.02, 0.1, 0), new THREE.Vector3(0, 0.22, 0)], 0.07, 0.06, [0.92, 0.55, 0.14], 4, 6));
  const nb = 4 + Math.floor(R() * 3);
  for (let i = 0; i < nb; i++) {
    const a = (i / nb - 0.5) * 1.5 + (R() - 0.5) * 0.3, L = 0.4 + R() * 0.45;
    const pts = [new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(Math.sin(a) * L * 0.5, 0.2 + L * 0.45, (R() - 0.5) * 0.08), new THREE.Vector3(Math.sin(a) * L, 0.2 + L * 0.95, (R() - 0.5) * 0.1)];
    parts.push(tubeGeo(pts, 0.055, 0.04, (x, y, z) => { const n = fbm3(x * 14, y * 14, z * 14, 2, 8); return [0.9 + n * 0.1, 0.52 + n * 0.12, 0.13 + n * 0.05]; }, 5, 6));
  }
  return mergeGeoms(parts);
}

/** ヒトデ（写真 Nymphaster_arenatus：クリーム〜淡桃色、平たい盤と先細りの太い腕 5 本、泥に半ば埋まる） */
export function seaStarGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const disc = new THREE.SphereGeometry(0.2, 10, 5); disc.scale(1, 0.25, 1); disc.translate(0, 0.04, 0);
  parts.push(finish(disc, solid([0.93, 0.82, 0.74])));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283;
    const arm = new THREE.ConeGeometry(0.1, 0.8, 7, 1); arm.scale(1, 1, 0.38);
    arm.rotateZ(-Math.PI / 2); arm.translate(0.5, 0.04, 0); arm.rotateY(-a);
    parts.push(finish(arm, solid([0.93, 0.82, 0.74])));
  }
  return mergeGeoms(parts);
}

/** クモヒトデに似たクモガイ型の ヒトデ（Brisingida）：写真 Brisingid_Seastar：鮮やかな橙、小さな盤から 14 本ほどの細く長い腕が放射、腕には細かい棘が並ぶ。岩の上で腕を持ち上げて広げる */
export function brisingidGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const R = rng(55);
  const disc = new THREE.SphereGeometry(0.07, 10, 5); disc.scale(1, 0.4, 1); disc.translate(0, 0.03, 0);
  parts.push(finish(disc, solid([1, 0.5, 0.12])));
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + R() * 0.15, L = 0.32 + R() * 0.16, bend = (R() - 0.5) * 1.6, lift = 0.05 + R() * 0.09;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 5; k++) { const t = k / 5, an = a + bend * t * t; pts.push(new THREE.Vector3(Math.cos(an) * (0.05 + t * L), 0.03 + lift * Math.sin(t * 2.6) * 1.0 + t * 0.03, Math.sin(an) * (0.05 + t * L))); }
    parts.push(tubeGeo(pts, 0.016, 0.004, [1, 0.5, 0.12], 7, 4));
    // 腕の側面の棘（細い毛羽立ち）：腕の両側に短い板
    const sp = new THREE.CylinderGeometry(0.003, 0.02, L * 0.9, 3, 1); sp.scale(1, 1, 0.3);
    sp.rotateZ(-Math.PI / 2); sp.translate(0.05 + L * 0.5, 0.045, 0); sp.rotateY(-a);
    parts.push(finish(sp, solid([1, 0.62, 0.2])));
  }
  return mergeGeoms(parts);
}

/** 柄つきのガラス海綿（Caulophacus 写真）：細い白い柄の先に、クリーム〜淡黄の杯（縁が厚い輪、中は網目の空洞）。杯の幅約 20 cm、柄は約 0.6 m */
export function glassSpongeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tubeGeo([new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0.01, 0.3, 0), new THREE.Vector3(0, 0.6, 0.01)], 0.012, 0.01, [0.9, 0.9, 0.86], 6, 5));
  const cup = new THREE.SphereGeometry(0.5, 16, 10, 0, 6.283, 0, 2.1); // 杯（底が丸く上が開く）
  cup.scale(0.32, 0.26, 0.2); cup.translate(0, 0.78, 0); cup.rotateZ(0);
  parts.push(finish(cup, (x, y) => [0.5, 0.47, 0.26 + (y - 0.7) * 0.1]));
  const rim = new THREE.TorusGeometry(0.15, 0.03, 6, 20); rim.rotateX(Math.PI / 2); rim.scale(1, 1, 0.65); rim.translate(0, 0.88, 0);
  parts.push(finish(rim, solid([0.82, 0.78, 0.5])));
  const inside = new THREE.CircleGeometry(0.13, 12); inside.rotateX(-Math.PI / 2); inside.scale(1, 1, 0.6); inside.translate(0, 0.84, 0);
  parts.push(finish(inside, solid([0.18, 0.17, 0.1])));
  return mergeGeoms(parts.map((g) => (g.index ? g : mergeVertices(g, 1e-4))));
}

/** ソコダラ（Coryphaenoides 写真）：銀灰色、大きな頭と大きな眼、体は後ろへ細く尾びれがない長い尾。体長 0.7 m。+x が前 */
export function grenadierGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const N = 20;
  const pos: number[] = [], idx: number[] = [];
  const RA = 10;
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = 0.5 - t; // +0.5（吻）〜 -0.5（尾の先）
    const rH = t < 0.3 ? 0.06 + 0.09 * Math.sin((t / 0.3) * 1.4 + 0.1) : 0.15 * Math.pow(1 - (t - 0.3) / 0.7, 1.4) + 0.004;
    const yc = t < 0.3 ? 0 : -0.01 * (t - 0.3), droop = t > 0.55 ? -(t - 0.55) * 0.05 : 0;
    for (let a = 0; a < RA; a++) { const an = (a / RA) * 6.283; pos.push(x, yc + droop + Math.sin(an) * rH * 1.0, Math.cos(an) * rH * 0.62); }
  }
  for (let i = 0; i < N; i++) for (let a = 0; a < RA; a++) { const a2 = (a + 1) % RA, i0 = i * RA + a, i1 = i * RA + a2, i2 = (i + 1) * RA + a, i3 = (i + 1) * RA + a2; idx.push(i0, i1, i2, i1, i3, i2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  parts.push(finish(g, (x, y) => { const s = 0.62 + 0.15 * (0.5 - x) * 0 + (y > 0 ? -0.1 : 0.06); return [s * 0.95, s, s * 1.02]; }));
  for (const sg of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.045, 8, 6); eye.translate(0.4, 0.035, sg * 0.075);
    parts.push(finish(eye, solid([0.06, 0.07, 0.08])));
  }
  const fin = new THREE.ConeGeometry(0.07, 0.17, 4); fin.scale(1, 1, 0.12); fin.rotateZ(0.5); fin.translate(0.2, 0.19, 0);
  parts.push(finish(fin, solid([0.55, 0.57, 0.6])));
  const fin2 = new THREE.CylinderGeometry(0.005, 0.01, 0.9, 3); fin2.scale(1, 1, 0.5); fin2.rotateZ(Math.PI / 2); fin2.translate(-0.1, 0.02, 0);
  parts.push(finish(fin2, solid([0.55, 0.57, 0.6])));
  return mergeGeoms(parts);
}
