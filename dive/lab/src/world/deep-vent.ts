// 深海：熱水噴出孔（チムニー）の形。深海エリア（areas/deep.ts）専用。
// 写真の根拠（ref-deep/ref3、NOAA・Ifremer）：
//  ・Nur04512 / Expl2366（NOAA、太平洋のブラックスモーカー）：塔は太くごつごつした青灰〜白灰の塊で、側面が一面のハオリムシ（白い管＋赤い鰓）で覆われる。頂から黒い煙が一本の太い柱になって立つ。
//  ・Ifremer 00574（ブラックスモーカー）：赤錆〜橙の皮殻に暗灰緑の面が混じる凸凹の岩壁。小さな白いイソギンチャクが点々。煙は灰色で、カリフラワー状にもくもく膨らむ。
//  ・Ifremer 00568（Rainbow）：暗い灰緑の瓦礫の丘に、錆橙色の細い尖塔が数本。丘の表面は角ばった瓦礫と金属光沢の白い斑。
//  ・Ifremer 00569（Riftia）：管は黄土〜橙、鰓は濃い赤紫（えんじ）、管の先の襟は白。ぎっしり束になって、蛇のようにうねる。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, rng } from './noise';
import { mergeGeoms } from './reef';

type RGB = [number, number, number];
const sst = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export type Tower = { geo: THREE.BufferGeometry; surf: { p: THREE.Vector3; n: THREE.Vector3; t: number }[]; top: THREE.Vector3 };

/**
 * 硫化物のチムニー 1 本。(cx,cy,cz)＝根元、H＝高さ、rb＝根元の半径。
 * kind：'fat'＝太い塔（NOAA の写真）、'spire'＝細い錆橙の尖塔（Rainbow）、'talus'＝崩れた瓦礫の塊。
 * lod：1＝高精細、0＝遠景用（頂点を 1/4 ほど）
 */
export function ventTower(cx: number, cy: number, cz: number, H: number, rb: number, seed: number, kind: 'fat' | 'spire' | 'talus', lod: 0 | 1): Tower {
  const R = rng(seed);
  const NA = lod ? 72 : 16, NH = lod ? Math.max(24, Math.round(H * 22)) : Math.max(8, Math.round(H * 4));
  const lean = (R() - 0.5) * 0.5, lph = R() * 6.28, bendA = (R() - 0.5) * 0.6;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const surf: Tower['surf'] = [];
  const nrow = NH + 3; // 頂の穴ぶん 3 行足す
  // 段（フランジ）の位置
  const ledges: number[] = [];
  if (kind === 'fat') for (let i = 0; i < 3 + Math.floor(R() * 3); i++) ledges.push(0.2 + R() * 0.65);
  const prof = (t: number) => {
    if (kind === 'talus') return 1 - 0.55 * Math.pow(t, 1.4);
    if (kind === 'spire') return 0.28 + 0.72 * Math.pow(1 - t, 0.9) * 0.9 + 1.4 * Math.exp(-t * 14);
    return 0.5 + 0.5 * Math.pow(1 - t, 0.7) + 0.9 * Math.exp(-t * 9);
  };
  for (let row = 0; row < nrow; row++) {
    let t = Math.min(1, row / NH), yOff = 0, rScale = 1;
    if (row > NH) { const k = row - NH; t = 1; yOff = -k * 0.12 * Math.min(1.6, H * 0.12 + 0.3); rScale = 0.78 - k * 0.2; }
    const ycen = t * H + yOff;
    // 中心線（ゆるく曲がる）
    const cxl = cx + Math.cos(lph) * (lean * t * t * H) + Math.sin(t * 3 + lph) * bendA * 0.4 * t;
    const czl = cz + Math.sin(lph) * (lean * t * t * H) + Math.cos(t * 2.4 + lph) * bendA * 0.4 * t;
    let rBase = rb * prof(t) * rScale * (1 + 0.22 * Math.sin(lph * 3 + t * 5 + 1.7) + 0.16 * Math.sin(t * 11 + seed));
    for (const L of ledges) { const d = t - L; if (d > -0.06 && d < 0.015) rBase *= 1 + 0.3 * (d < 0 ? sst(-0.06, 0, d) : 1 - sst(0, 0.015, d)); }
    for (let a = 0; a < NA; a++) {
      const ang = (a / NA) * 6.2832, ca = Math.cos(ang), sa = Math.sin(ang);
      const wy0 = cy + ycen;
      // 大きなこぶ → 中くらいの凸凹 → 細かいざらつき（鉱物の皮殻）
      const n1 = fbm3(ca * 1.4 + seed, ycen * 0.5, sa * 1.4, 3, seed);
      const n2 = fbm3(ca * 5, ycen * 2.4 + 3, sa * 5, 3, seed + 4);
      const n3 = lod ? fbm3(ca * 14, ycen * 8 + 7, sa * 14, 3, seed + 8) : 0;
      const ridge = 1 - Math.abs(fbm3(ca * 5, ycen * 2.2, sa * 5, 2, seed + 12));
      const amp = kind === 'spire' ? 0.3 : 0.5;
      const lobe = 1 + 0.2 * Math.sin(ang * 3 + lph + t * 4) + 0.12 * Math.sin(ang * 5 - t * 7 + seed);
      const rr = rBase * lobe * (1 + n1 * amp * 1.3 + n2 * 0.5 + n3 * 0.3 + (ridge - 0.6) * 0.3);
      const x = cxl + ca * rr, z = czl + sa * rr;
      pos.push(x, wy0, z);
      // 色：暗灰緑 ← 基調。錆橙の皮殻（中域）、青灰〜白灰の硫酸塩（上部・NOAA の写真）、金属光沢の白い斑（Rainbow）
      const patch = fbm3(ca * 2.2 + 3, ycen * 0.9, sa * 2.2, 3, seed + 21);
      const fine = fbm3(ca * 12, ycen * 6, sa * 12, 2, seed + 22);
      const dark: RGB = [0.1, 0.115, 0.105], rust: RGB = [0.5, 0.22, 0.075], ochre: RGB = [0.48, 0.34, 0.15], pale: RGB = [0.3, 0.34, 0.36], glint: RGB = [0.55, 0.57, 0.55];
      let c: RGB = dark;
      if (kind === 'spire') c = mix(mix(rust, ochre, sst(-0.2, 0.3, patch)), dark, sst(0.2, 0.5, fine) * 0.35);
      else if (kind === 'fat') {
        c = mix(dark, pale, sst(-0.1, 0.35, patch) * (0.35 + 0.65 * sst(0.15, 0.8, t)));
        c = mix(c, rust, sst(0.05, 0.4, -patch + 0.05 + fine * 0.3) * (1 - t * 0.5) * 0.85);
      } else {
        c = mix(dark, rust, sst(0.0, 0.5, patch) * 0.6);
        c = mix(c, glint, sst(0.3, 0.45, fine) * sst(0.1, 0.4, patch) * 0.6);
      }
      const k = Math.max(0.25, 0.52 + 0.7 * n2 + 0.4 * n3 + 0.2 * fine);
      const inner = row > NH ? 0.25 : 1; // 頂の穴の中は暗い
      col.push(c[0] * k * inner, c[1] * k * inner, c[2] * k * inner);
      if (row <= NH && n1 > -2) {
        // 表面の点（生き物を置く足場）：法線は外向き＋少し上向き
        if ((a + row) % 3 === 0) surf.push({ p: new THREE.Vector3(x, wy0, z), n: new THREE.Vector3(ca, 0.25 - t * 0.1, sa).normalize(), t });
      }
    }
  }
  for (let row = 0; row < nrow - 1; row++) for (let a = 0; a < NA; a++) {
    const a2 = (a + 1) % NA, i0 = row * NA + a, i1 = row * NA + a2, i2 = (row + 1) * NA + a, i3 = (row + 1) * NA + a2;
    idx.push(i0, i2, i1, i1, i2, i3);
  }
  // 底は地面へ埋まるので閉じない。頂の穴の底
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
  // 頂の位置
  const tc = (NH * NA);
  const top = new THREE.Vector3(0, 0, 0);
  for (let a = 0; a < NA; a++) top.add(new THREE.Vector3(pos[(tc + a) * 3], pos[(tc + a) * 3 + 1], pos[(tc + a) * 3 + 2]));
  top.multiplyScalar(1 / NA);
  return { geo: g, surf, top };
}

// ---- 小物の共通
function finishC(g: THREE.BufferGeometry, color: (x: number, y: number, z: number) => RGB): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  if (!g.index) g = mergeVertices(g, 1e-4);
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = color(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('normal'); g.computeVertexNormals();
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color') g.deleteAttribute(n);
  return g;
}

/** 曲線に沿う太さ可変の管。r(u)＝太さ、col(u,a)＝色 */
function pipe(pts: THREE.Vector3[], r: (u: number) => number, col: (u: number, a: number) => RGB, seg: number, rad: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const per = rad + 1, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const row = Math.floor(i / per), u = row / seg, a = (i % per) / rad;
    const cp = curve.getPointAt(Math.min(1, u)), rr = r(u);
    p.setXYZ(i, cp.x + n.getX(i) * rr, cp.y + n.getY(i) * rr, cp.z + n.getZ(i) * rr);
    const k = col(u, a); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.computeVertexNormals();
  g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(p.count).fill(1), 1));
  return g;
}

/**
 * ハオリムシ（Riftia）の群れ 1 束。根元（0,0,0）から上（+y）へ、管がうねりながら扇状に開く。
 * 写真（Ifremer 00569）：管は黄土〜橙、先の襟は白、鰓は濃いえんじ色で太い棒状（先は鈍い）。
 * lod 0 は管の数・分割を減らす。管の長さは約 0.5〜0.9 m（スケールは配置側で）。
 */
export function tubewormClump(seed: number, lod: 0 | 1): THREE.BufferGeometry {
  const R = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = lod ? 20 : 7;
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, spread = 0.1 + R() * 0.6, L = 0.55 + R() * 0.45;
    const dir = new THREE.Vector3(Math.cos(a) * spread, 1, Math.sin(a) * spread).normalize();
    const w1 = (R() - 0.5) * 0.9, w2 = (R() - 0.5) * 0.9;
    const o = new THREE.Vector3((R() - 0.5) * 0.1, 0, (R() - 0.5) * 0.1);
    const pts = [o.clone(), o.clone().addScaledVector(dir, L * 0.33).add(new THREE.Vector3(w1 * 0.3, 0, w2 * 0.3)), o.clone().addScaledVector(dir, L * 0.66).add(new THREE.Vector3(w2 * 0.35, 0, -w1 * 0.3)), o.clone().addScaledVector(dir, L)];
    const tr = 0.03 + R() * 0.014;
    const plumeStart = 0.78;
    parts.push(pipe(pts, (u) => (u < 0.78 ? tr : u < 0.82 ? tr * 1.1 : tr * (2.0 - (u - 0.82) * 3.2)), (u, aa) => {
      if (u < 0.66) return [0.4 + 0.05 * aa, 0.26, 0.08]; // 黄土〜橙の管
      if (u < plumeStart) return mix([0.4, 0.26, 0.08], [0.6, 0.58, 0.54], sst(0.66, plumeStart, u)); // 先で白くなる
      if (u < 0.82) return [0.62, 0.62, 0.58]; // 白い襟
      return mix([0.2, 0.015, 0.04], [0.13, 0.01, 0.03], (u - 0.82) * 5); // えんじ色の鰓
    }, lod ? 8 : 4, lod ? 5 : 4));
  }
  return mergeGeoms(parts);
}

/** 小さな白いイソギンチャク（Ifremer 00574：チムニーの壁に点々と白い花）。幅は約 4 cm */
export function ventAnemoneGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stem = new THREE.CylinderGeometry(0.2, 0.28, 0.5, 6); stem.translate(0, 0.25, 0);
  parts.push(finishC(stem, () => [0.8, 0.8, 0.78]));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283;
    const t = new THREE.ConeGeometry(0.07, 0.55, 4); t.translate(0, 0.27, 0); t.rotateZ(0.7); t.translate(0.12, 0.45, 0); t.rotateY(a);
    parts.push(finishC(t, () => [0.95, 0.95, 0.93]));
  }
  return mergeGeoms(parts);
}

/** 噴出孔の噴流：細くほぼまっすぐ上へ伸びる暗灰の柱（もくもくしない。依頼により写真の膨らみは再現しない）。粒は deep.ts のシェーダで描く */
export const SMOKE_COLOR = [0.34, 0.35, 0.38];

/** チムニー側の巣のように、ごく小さい（根元の）ゴエモンコシオリエビ風の白〜淡桃のカニを置くための体（Ifremer 00569 に白いカニが写る。体は約 6 cm）*/
export function ventCrabGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const b = new THREE.SphereGeometry(0.3, 8, 6); b.scale(1, 0.5, 0.9); b.translate(0, 0.2, 0);
  parts.push(finishC(b, () => [0.9, 0.88, 0.82]));
  for (const s of [-1, 1]) {
    const claw = new THREE.SphereGeometry(0.17, 6, 5); claw.scale(1.6, 0.7, 0.8); claw.translate(0.5, 0.2, s * 0.35);
    parts.push(finishC(claw, () => [0.95, 0.92, 0.86]));
    for (let k = 0; k < 3; k++) {
      const l = new THREE.CylinderGeometry(0.025, 0.02, 0.6, 4); l.rotateX(Math.PI / 2 * s * 0.8); l.translate(-0.1 + k * 0.17, 0.12, s * 0.5);
      parts.push(finishC(l, () => [0.85, 0.82, 0.76]));
    }
  }
  return mergeGeoms(parts);
}
