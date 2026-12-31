import * as THREE from 'three';
import { BoatAnchor } from './anchor';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAVE_CURVE, caveMouthGLSL, ARCH, bommieAt, CAVE_EXIT, CAVE_EXIT_MOUTH, CAVE_MOUTH, CAVE_MOUTHS, caveMouthArch, caveMouthPos, BLUEHOLE, KELP, kelpWeight, CAVE_PATH, caveDist, caveRoofAt, caveTopAt, CENOTE, heightAt, surfaceTopAt, reefEdgeZ, rockyWeight, RUINS, VENT, WRECK, WRECKS_WEST, zoneAt } from './layout';
import { smoothstep } from '../utils/noise';
import { ScatterSet, type ScatterItem } from './scatter';
import { FLORA_LOD } from '../game/render';
import { addSurfaceItem, removeSurfaceItemsByGeo } from './surface';
import { addCollider, addSphere, resolveCapsule, type Collider } from './colliders';
import { SWAY_VERTEX, underwaterMaterial } from '../render/underwater';
import { baked, pbr } from '../render/baked';
import { makeBlade, makeSeaFan } from '../render/textures';
import { fbm2, mulberry32, simplex2 } from '../utils/noise';
import { boneTuftGeometry, matGeometry, ribGeometry, skullGeometry, vertebraGeometry, whaleLayout } from './whalefall';
import { FLORA_FOOT, FLORA_NUDGE_MAX, FLORA_ROCK_FOOT, FLORA_SEAT_MIN_NY, FLORA_SEAT_TILT, FLORA_MANIFEST_SLOTS, FLORA_SLOTS, FLORA_TINT, fitFloraGeometry, floraMaterial, floraModelsEnabled, loadFloraModels } from './floraModels';
import { driftwoodGeometry, leafLitterGeometry, mangroveGeometry, planSouth, reedGeometry, SOUTH_HOME_NAMES, sunkenBoatGeometry, sunkenTreeGeometry } from './southScenery';

export const GARDEN_EEL_PATCH = { x: 28, z: 78, r: 13 };

type Rng = () => number;

function normalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.7;
  return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
}

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _n = new THREE.Vector3();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/** 修正バッチ2 F2 (11): 置き物を地面に着ける調整値（足元は置き物の半径 ≒ scale × 0.75 とみなす） */
export /** サンゴの置き場所の適性（底面が平たいので、緩やかな面に寄せる）。range＝輪の高低差/半径の上限、crest＝中心が周りの平均より高い量/半径の上限 */
const FLORA_PLACE = { rad: 0.8, radSmall: 0.5, range: 1.6, crest: 0.02 };
const PLACE = {
  /** 足元の 4 隅（中心と合わせて 5 点）の、中心からの片側の距離 = scale × この値 */
  corner: 0.6,
  /** 斜面で足元の高い側が浮かないよう、傾き（勾配）× 半径 × この値だけ埋める */
  tilt: 1.0,
  /** 追加で埋める量 = scale × この値 */
  sink: 0.04,
};

/** 足元の 5 点（中心＋四隅、中心から ±c）の heightAt の最小値 */
function footMin(x: number, z: number, c: number): number {
  let y = heightAt(x, z);
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) y = Math.min(y, heightAt(x + dx * c, z + dz * c));
  return y;
}

/** 岩の楕円体近似（ローカル座標の中心 c・半径 a。inv＝岩の行列の逆）。岩の表面の高さ・傾きを返すために使う */
type RockEllipsoid = { inv: THREE.Matrix4; c: [number, number, number]; a: [number, number, number] };
const ROCK_ELL = 0.95;
const floraFixOff = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('floraFix') === '0';
const _re0 = new THREE.Vector3(), _re1 = new THREE.Vector3(), _rn = new THREE.Vector3();
/** (x, z) の真上から見た岩の上面：高さ y と、その点の上向きの法線（無ければ null） */
function rockSurface(e: RockEllipsoid, x: number, z: number, nOut: THREE.Vector3): number | null {
  // ローカルの点 = L0 + t·Ly（t＝ワールドの y）。|(local − c)/a|² = 1 の二次方程式の大きい根が上面
  const m = e.inv.elements;
  const lx0 = m[0] * x + m[8] * z + m[12] - e.c[0], ly0 = m[1] * x + m[9] * z + m[13] - e.c[1], lz0 = m[2] * x + m[10] * z + m[14] - e.c[2];
  const dx = m[4], dy = m[5], dz = m[6];
  const ax = 1 / (e.a[0] * e.a[0]), ay = 1 / (e.a[1] * e.a[1]), az = 1 / (e.a[2] * e.a[2]);
  const A = dx * dx * ax + dy * dy * ay + dz * dz * az, B = 2 * (lx0 * dx * ax + ly0 * dy * ay + lz0 * dz * az), C = lx0 * lx0 * ax + ly0 * ly0 * ay + lz0 * lz0 * az - 1;
  const D = B * B - 4 * A * C;
  if (D < 0 || A < 1e-9) return null;
  const t = (-B + Math.sqrt(D)) / (2 * A);
  // 法線：ローカルの勾配 g = (l − c)/a² を、逆行列の転置でワールドへ
  const gx = (lx0 + dx * t) * ax, gy = (ly0 + dy * t) * ay, gz = (lz0 + dz * t) * az;
  _re0.set(gx, gy, gz);
  _re1.set(m[0] * _re0.x + m[1] * _re0.y + m[2] * _re0.z, m[4] * _re0.x + m[5] * _re0.y + m[6] * _re0.z, m[8] * _re0.x + m[9] * _re0.y + m[10] * _re0.z).normalize();
  nOut.copy(_re1);
  return t;
}

/** 点 (x,y,z) が岩の楕円体（外接箱の 95%。座らせる配置と同じ近似）の中か */
function inRock(e: RockEllipsoid, x: number, y: number, z: number): boolean {
  const m = e.inv.elements;
  const lx = m[0] * x + m[4] * y + m[8] * z + m[12] - e.c[0], ly = m[1] * x + m[5] * y + m[9] * z + m[13] - e.c[1], lz = m[2] * x + m[6] * y + m[10] * z + m[14] - e.c[2];
  const ax = e.a[0], ay = e.a[1], az = e.a[2];
  return (lx * lx) / (ax * ax) + (ly * ly) / (ay * ay) + (lz * lz) / (az * az) < 1;
}
/** 形の頂点を最大 n 個だけ等間隔に取る（埋没の判定用） */
function sampleVerts(g: THREE.BufferGeometry, n = 96): Float32Array {
  const pos = g.getAttribute('position');
  const step = Math.max(1, Math.floor(pos.count / n));
  const out: number[] = [];
  for (let i = 0; i < pos.count; i += step) out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  return new Float32Array(out);
}
type PlacedRock = { x: number; z: number; r: number; e: RockEllipsoid };

function placeMatrix(x: number, z: number, scale: number | THREE.Vector3, r: Rng, alignToNormal = 0, sink = 0): THREE.Matrix4 {
  const sc = typeof scale === 'number' ? scale : Math.max(scale.x, scale.z);
  let y = footMin(x, z, sc * PLACE.corner);
  const nrm = normalAt(x, z, _n);
  const grade = Math.hypot(nrm.x, nrm.z) / Math.max(0.2, nrm.y);
  y -= sink + sc * PLACE.sink + grade * sc * 0.75 * PLACE.tilt * (1 - alignToNormal * 0.5);
  _q.setFromUnitVectors(_up, _n.lerp(_up, 1 - alignToNormal).normalize());
  _q2.setFromAxisAngle(_up, r() * Math.PI * 2);
  _q.multiply(_q2);
  if (typeof scale === 'number') _s.setScalar(scale);
  else _s.copy(scale);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s);
}

// ---------------------------------------------------------------- geometry factories

function rockGeometry(seed: number, detail = 2, squash = 0.7): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.32 * simplex2(x * 1.3 + seed, z * 1.3 + y) + 0.14 * simplex2(x * 3.1 - seed, y * 3.1 + z);
    p.setXYZ(i, x * n, (y * n) * squash + 0.25 * squash, z * n);
  }
  g.computeVertexNormals();
  return g;
}

/** Dome-shaped colony (brain / massive Porites): flat base sunk into the reef, lumpy top. */
function domeColony(seed: number, segs: number, lump: number, freq: number, squash = 0.7, rows = Math.max(4, segs >> 1)): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.SphereGeometry(1, segs, rows, 0, Math.PI * 2, 0, Math.PI * 0.56);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + lump * (simplex2(x * freq + seed, z * freq + y * freq) * 0.7 + simplex2(x * freq * 2.3 - seed, z * freq * 2.3) * 0.3);
    p.setXYZ(i, x * n, Math.max(-0.12, y * n * squash - 0.08), z * n);
  }
  g.computeVertexNormals();
  return g;
}

/** Cauliflower coral (Pocillopora): a cushion of stubby, round-tipped branches. */
function cauliflowerColony(seed: number): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.SphereGeometry(0.55, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  base.scale(1, 0.45, 1);
  parts.push(base);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.5;
    const h = 0.22 + r() * 0.2 - d * 0.15;
    const rad = 0.08 + r() * 0.035;
    const c = new THREE.CylinderGeometry(rad * 1.1, rad * 0.9, h, 6, 1, true);
    c.translate(0, h / 2, 0);
    const cap = new THREE.SphereGeometry(rad * 1.15, 6, 4);
    cap.translate(0, h, 0);
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * d * 1.1, 0, -Math.cos(a) * d * 1.1));
    const y0 = 0.25 * Math.sqrt(Math.max(0, 1 - (d / 0.55) ** 2)) - 0.04;
    for (const q of [c, cap]) {
      q.applyQuaternion(tilt);
      q.translate(Math.cos(a) * d, y0, Math.sin(a) * d);
      parts.push(q);
    }
  }
  const g = mergeGeometries(parts.map((q) => { q.deleteAttribute('uv'); return q.index ? q.toNonIndexed() : q; }))!;
  g.computeVertexNormals();
  return g;
}

/** Foliose / plating coral: overlapping thin plates with upturned edges. */
function plateColony(seed: number, coarse = false): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const rad = 0.35 + r() * 0.3;
    const plate = new THREE.CylinderGeometry(rad, rad * 0.95, 0.025, coarse ? 11 : 22, coarse ? 1 : 3);
    const p = plate.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const rr = Math.hypot(x, z) / rad;
      const ang = Math.atan2(z, x);
      const w = 1 + 0.18 * Math.sin(ang * 3 + k) ;
      p.setXYZ(i, x * w, p.getY(i) + rr * rr * 0.16 + 0.03 * Math.sin(ang * 7), z * w);
    }
    plate.rotateX((r() - 0.5) * 0.6);
    plate.rotateZ((r() - 0.5) * 0.6);
    plate.translate((r() - 0.5) * 0.5, 0.06 + k * 0.09, (r() - 0.5) * 0.5);
    tipColors(plate, (y) => 0.3 + y * 1.5);
    plate.deleteAttribute('uv');
    parts.push(plate.toNonIndexed());
  }
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals();
  return g;
}

function tipColors(geo: THREE.BufferGeometry, f: (y: number, i: number) => number) {
  const n = geo.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, f(geo.attributes.position.getY(i), i)));
    const k = t * t;
    cols[i * 3] = 0.42 + 0.58 * k;
    cols[i * 3 + 1] = 0.4 + 0.6 * k;
    cols[i * 3 + 2] = 0.36 + 0.64 * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
}

/** Branching (staghorn-like) Acropora: crooked, tapering branches ending in pale growing tips. */
function branchingCoral(seed: number, levels: number, spread: number, thick: number, coarse = false): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const seg = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, t0: number, t1: number) => {
    // far version: three sides, a little thicker so that the outline keeps its weight
    const fat = coarse ? 1.15 : 1;
    const geo = new THREE.CylinderGeometry(r1 * fat, r0 * fat, len, coarse ? 3 : 6, 1, true);
    geo.translate(0, len / 2, 0);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    geo.translate(start.x, start.y, start.z);
    tipColors(geo, (y) => t0 + (t1 - t0) * Math.min(1, Math.max(0, (y - start.y) / Math.max(0.01, len * dir.y))));
    geo.deleteAttribute('uv');
    parts.push(geo);
    return start.clone().addScaledVector(dir, len);
  };
  const grow = (start: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, lvl: number) => {
    const t = 1 - lvl / (levels + 1);
    // two crooked sub-segments per branch
    const d1 = dir.clone().add(new THREE.Vector3((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35)).normalize();
    const mid = coarse ? start.clone().addScaledVector(d1, len * 0.5) : seg(start, d1, len * 0.5, rad, rad * 0.86, t, t + 0.08);
    const d2 = dir.clone().add(new THREE.Vector3((r() - 0.5) * 0.35, 0.1, (r() - 0.5) * 0.35)).normalize();
    const tipR = rad * (lvl <= 0 ? 0.32 : 0.72), tipT = lvl <= 0 ? 1.1 : t + 0.16;
    let end: THREE.Vector3;
    if (coarse) {
      // one straight piece to the same end point (the random sequence, and so the shape, is unchanged)
      end = mid.clone().addScaledVector(d2, len * 0.5);
      const whole = end.clone().sub(start);
      const wl = whole.length();
      seg(start, whole.normalize(), wl, rad, tipR, t, tipT);
    } else end = seg(mid, d2, len * 0.5, rad * 0.86, tipR, t + 0.08, tipT);
    if (lvl <= 0) return;
    const n = 2 + (r() < 0.3 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const d = d2.clone();
      d.x += (r() - 0.5) * spread;
      d.z += (r() - 0.5) * spread;
      d.y += 0.3;
      d.normalize();
      grow(end, d, len * (0.7 + r() * 0.22), rad * 0.72, lvl - 1);
    }
  };
  const trunks = 3 + Math.floor(r() * 3);
  for (let i = 0; i < trunks; i++) {
    const a = r() * Math.PI * 2;
    const d = new THREE.Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize();
    grow(new THREE.Vector3(Math.cos(a) * 0.12, -0.05, Math.sin(a) * 0.12), d, 0.36 + r() * 0.18, thick, levels);
  }
  return mergeGeometries(parts)!;
}

/** Corymbose / digitate Acropora: a low cushion bristling with short upright fingers. */
function corymboseCoral(seed: number, coarse = false): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.SphereGeometry(0.5, coarse ? 7 : 12, coarse ? 3 : 6, 0, Math.PI * 2, 0, Math.PI / 2);
  base.scale(1, 0.32, 1);
  tipColors(base, () => 0.2);
  base.deleteAttribute('uv');
  parts.push(base);
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.46;
    const h = 0.12 + r() * 0.14 - d * 0.1;
    // far version: every other finger, three sides, twice as thick
    const c = new THREE.CylinderGeometry(coarse ? 0.014 : 0.007, coarse ? 0.034 : 0.018, h, coarse ? 3 : 5, 1, true);
    c.translate(0, h / 2, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * d * 0.9, 0, -Math.cos(a) * d * 0.9)));
    const y0 = 0.16 * Math.sqrt(Math.max(0, 1 - (d / 0.5) ** 2));
    c.translate(Math.cos(a) * d, y0, Math.sin(a) * d);
    tipColors(c, (y) => 0.25 + (y - y0) / h);
    c.deleteAttribute('uv');
    if (!coarse || i % 2 === 0) parts.push(c);
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
}

function tableCoral(coarse = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers: [number, number, number][] = [[1, 0.85, 0], [0.62, 1.12, 0.6]];
  for (const [rad, y, rot] of tiers) {
    const top = new THREE.CylinderGeometry(rad, rad * 0.9, 0.07, coarse ? 12 : 30, coarse ? 1 : 2);
    const p = top.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const rr = Math.hypot(x, z) / rad;
      const wob = 1 + 0.14 * simplex2(Math.atan2(z, x) * 2 + rot, 1.5) + 0.05 * simplex2(Math.atan2(z, x) * 7, rot);
      p.setXYZ(i, x * wob, p.getY(i) + rr * rr * 0.1 * rad + 0.02 * simplex2(x * 6, z * 6), z * wob);
    }
    top.translate(0.1 * rot, y, 0.05 * rot);
    parts.push(top.toNonIndexed());
  }
  const stalk = new THREE.CylinderGeometry(0.1, 0.2, 1.1, coarse ? 5 : 7, 1, true);
  stalk.translate(0, 0.5, 0);
  parts.push(stalk.toNonIndexed());
  const g = mergeGeometries(parts.map((q) => { q.deleteAttribute('uv'); return q; }))!;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const rr = Math.hypot(pos.getX(i), pos.getZ(i));
    const t = Math.min(1, rr);
    c[i * 3] = 0.6 + 0.4 * t; c[i * 3 + 1] = 0.6 + 0.4 * t; c[i * 3 + 2] = 0.55 + 0.45 * t;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

function anemoneGeometry(): THREE.BufferGeometry {
  const r = mulberry32(21);
  const parts: THREE.BufferGeometry[] = [];
  const col = new THREE.CylinderGeometry(0.3, 0.34, 0.14, 14, 1);
  col.translate(0, 0.07, 0);
  parts.push(col);
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2;
    const rad = Math.sqrt(r()) * 0.33;
    const len = 0.16 + r() * 0.14;
    const t = new THREE.CylinderGeometry(0.004, 0.012, len, 4, 2, true);
    t.translate(0, len / 2, 0);
    const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.1 + Math.sin(a) * rad * 2, 0, -Math.cos(a) * rad * 2 + (r() - 0.5) * 0.6));
    t.applyQuaternion(lean);
    t.translate(Math.cos(a) * rad, 0.13, Math.sin(a) * rad);
    parts.push(t);
  }
  parts.forEach((p) => p.deleteAttribute('uv'));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const tip = Math.min(1, Math.max(0, (y - 0.13) / 0.28));
    c[i * 3] = 0.45 + 0.55 * tip;
    c[i * 3 + 1] = 0.4 + 0.45 * tip * tip;
    c[i * 3 + 2] = 0.42 + 0.5 * tip;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

function bladeTuft(seed: number, count: number, height: number, width: number, segs: number, curve: number): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const h = height * (0.55 + r() * 0.6);
    const b = new THREE.PlaneGeometry(width * (0.7 + r() * 0.6), h, 1, segs);
    b.translate(0, h / 2, 0);
    const p = b.attributes.position as THREE.BufferAttribute;
    const bend = (r() - 0.5) * curve;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k) / h;
      p.setZ(k, p.getZ(k) + y * y * bend * h);
      p.setX(k, p.getX(k) * (1 - y * 0.5));
    }
    b.rotateY(r() * Math.PI);
    b.translate((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
    parts.push(b);
  }
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals();
  return g;
}

function spongeGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.35, 0),
    new THREE.Vector2(0.5, 0.25),
    new THREE.Vector2(0.62, 0.7),
    new THREE.Vector2(0.66, 1.1),
    new THREE.Vector2(0.62, 1.3),
    new THREE.Vector2(0.52, 1.28),
    new THREE.Vector2(0.48, 0.9),
    new THREE.Vector2(0.3, 0.6),
  ];
  const g = new THREE.LatheGeometry(pts, 22);
  g.deleteAttribute('uv');
  return g;
}

function tubeWormCluster(seed: number): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) {
    const h = 0.6 + r() * 1.1;
    const t = new THREE.CylinderGeometry(0.035, 0.045, h, 6, 4, true);
    t.translate(0, h / 2, 0);
    const p = t.attributes.position as THREE.BufferAttribute;
    const bx = (r() - 0.5) * 0.4, bz = (r() - 0.5) * 0.4;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k) / h;
      p.setX(k, p.getX(k) + bx * y * y);
      p.setZ(k, p.getZ(k) + bz * y * y);
    }
    const plume = new THREE.ConeGeometry(0.07, 0.22, 7, 1, true);
    plume.rotateX(Math.PI);
    plume.translate(bx, h + 0.08, bz);
    const ox = (r() - 0.5) * 0.7, oz = (r() - 0.5) * 0.7;
    t.translate(ox, 0, oz);
    plume.translate(ox, 0, oz);
    const tc = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) { tc[k * 3] = 0.88; tc[k * 3 + 1] = 0.86; tc[k * 3 + 2] = 0.8; }
    t.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    const pc = new Float32Array(plume.attributes.position.count * 3);
    for (let k = 0; k < plume.attributes.position.count; k++) { pc[k * 3] = 0.85; pc[k * 3 + 1] = 0.06; pc[k * 3 + 2] = 0.05; }
    plume.setAttribute('color', new THREE.BufferAttribute(pc, 3));
    t.deleteAttribute('uv');
    plume.deleteAttribute('uv');
    parts.push(t.toNonIndexed(), plume.toNonIndexed());
  }
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals();
  return g;
}

function chimneyGeometry(seed: number, h: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    pts.push(new THREE.Vector2((1.6 - t * 1.1) * (1 + 0.25 * simplex2(t * 6, seed)), t * h));
  }
  pts.push(new THREE.Vector2(0.2, h));
  const g = new THREE.LatheGeometry(pts, 14);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.22 * simplex2(Math.atan2(z, x) * 2 + seed, y * 0.6);
    p.setX(i, x * n);
    p.setZ(i, z * n);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/**
 * 岩のアーチ：半円より少し長い輪（両足が地面の下まで回り込む）で、足元ほど胴を太くして（末広がり）
 * 岩場から自然に立ち上がるようにする。局所座標の y=0 が足の付け根の高さ。
 */
function archGeometry(): THREE.BufferGeometry {
  const R = ARCH.r, T = ARCH.tube, ext = 0.45;
  let g: THREE.BufferGeometry = new THREE.TorusGeometry(R, T, 14, 40, Math.PI + ext * 2);
  g.rotateZ(-ext);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // 胴の中心線からのずれを、足元ほど大きく（最大で約 2.1 倍）
    const u = Math.atan2(y, x);
    const cx = Math.cos(u) * R, cy = Math.sin(u) * R;
    const flare = 1 + 1.1 * Math.pow(1 - smoothstep(-0.45, 0.8, Math.sin(u)), 1.5);
    x = cx + (x - cx) * flare; y = cy + (y - cy) * flare; z *= flare;
    const n = 0.7 * fbm2(x * 0.25 + z * 0.2, y * 0.25, 3);
    const len = Math.hypot(x, y) || 1;
    p.setXYZ(i, x + (x / len) * n, (y + (y / len) * n + 0.4 * simplex2(x, z)) * ARCH.sy, z * (1 + 0.25 * simplex2(x * 0.3, y * 0.3)));
  }
  g.computeVertexNormals();
  return g;
}

/** A sunken coastal freighter: hull plates, ribs, deck house, fallen mast. */
function wreckGroup(mat: THREE.Material, darkMat: THREE.Material): THREE.Group {
  const grp = new THREE.Group();
  const L = 34, W = 7.5, H = 5;
  // hull cross-section profile extruded along length with a pointed bow
  const segs = 28, ring = 14;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = (t - 0.5) * L;
    const bow = t > 0.78 ? 1 - ((t - 0.78) / 0.22) ** 1.6 : 1;
    const stern = t < 0.08 ? 0.75 + 0.25 * (t / 0.08) : 1;
    const w = (W / 2) * bow * stern;
    for (let j = 0; j <= ring; j++) {
      const a = (j / ring) * Math.PI; // 0..pi : starboard deck -> keel -> port deck
      const x = Math.cos(a) * w;
      let y = -(Math.sin(a) ** 0.7) * H + H * 0.15 + (t > 0.78 ? (t - 0.78) * 4 : 0);
      // collapsed section mid-ship
      if (t > 0.42 && t < 0.55 && j > ring * 0.6) y -= 1.6 * Math.sin(((t - 0.42) / 0.13) * Math.PI);
      pos.push(x + 0.15 * simplex2(i * 0.7, j * 0.9), y, z);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < ring; j++) {
      const a = i * (ring + 1) + j, b = a + ring + 1;
      if (i > 12 && i < 15 && j > 2 && j < 6) continue; // breach hole
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setIndex(idx);
  hull.computeVertexNormals();
  const hm = new THREE.Mesh(hull, mat);
  grp.add(hm);
  // ribs / deck beams
  for (let i = 2; i < segs - 4; i += 2) {
    const t = i / segs;
    const z = (t - 0.5) * L;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.25, 0.3), darkMat);
    beam.position.set(0, H * 0.12, z);
    beam.rotation.z = (simplex2(i, 4) * 0.2);
    if (!(t > 0.42 && t < 0.55)) grp.add(beam);
  }
  // deck house
  const house = new THREE.Mesh(new THREE.BoxGeometry(5, 3.2, 6), mat);
  house.position.set(0.3, H * 0.15 + 1.5, -L * 0.28);
  house.rotation.z = 0.05;
  grp.add(house);
  for (let k = 0; k < 3; k++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.6, 0.8), darkMat);
    win.position.set(0.3, H * 0.15 + 2.2, -L * 0.28 - 2 + k * 2);
    grp.add(win);
  }
  // fallen mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 14, 8), mat);
  mast.position.set(5.5, -2.2, 4);
  mast.rotation.set(0.15, 0, 1.25);
  grp.add(mast);
  return grp;
}

function boatGroup(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-2, -6);
  shape.lineTo(2, -6);
  shape.lineTo(2.1, 2);
  shape.quadraticCurveTo(1.8, 5.2, 0, 7);
  shape.quadraticCurveTo(-1.8, 5.2, -2.1, 2);
  shape.lineTo(-2, -6);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.45, bevelSegments: 3 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.25, 0);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.6 });
  const hull = new THREE.Mesh(geo, hullMat);
  g.add(hull);
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.6, 11), hullMat);
  keel.position.set(0, -1.5, 0.5);
  g.add(keel);
  const prop = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 12), new THREE.MeshStandardMaterial({ color: 0x8a7a50, metalness: 0.8, roughness: 0.35 }));
  prop.position.set(0, -1.2, -6.2);
  g.add(prop);
  // dive ladder
  const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.06), new THREE.MeshStandardMaterial({ color: 0x9aa4aa, metalness: 0.9, roughness: 0.3 }));
  ladder.position.set(0, -1.2, -6.4);
  g.add(ladder);
  return g;
}

// ---------------------------------------------------------------- flora system

export type Homes = {
  anemones: THREE.Vector3[];
  crevices: THREE.Vector3[];
  creviceR: number[];
  reefSpots: THREE.Vector3[];
  rockSpots: THREE.Vector3[];
  /** top surface of branching coral heads (y = coral top) */
  coralTops: THREE.Vector3[];
  /** tops of every visible coral colony (brain, branching, table, cauliflower): the wide pool of coral homes */
  coralAll: THREE.Vector3[];
  /** coralTops／coralAll の各点がどの形のサンゴか（魚の住みかの選び方が使う。群れの種に合う形を選ぶ） */
  coralKind: Map<THREE.Vector3, 'branch' | 'brain' | 'table' | 'bush'>;
  /** shaded space under table corals (y = mid-height under the plate) */
  underTables: THREE.Vector3[];
  /** points just off the drop-off wall face, with outward normal in w-less form */
  wallSpots: THREE.Vector3[];
  /** sand patches inside / beside the reef */
  sandSpots: THREE.Vector3[];
  /** seagrass meadow points */
  grassSpots: THREE.Vector3[];
  /** surfaces of coral colonies on the bommies */
  bommieSpots: THREE.Vector3[];
  /** boulder tops in the cold cove */
  coldSpots: THREE.Vector3[];
  /** points along the cave passage floor */
  caveSpots: THREE.Vector3[];
  /** sand points on the plateau above the cave (sand fish live here, not in the trench) */
  caveTopSpots: THREE.Vector3[];
  /** mid-water points on giant kelp stipes (seahorses, kelpfish) */
  kelpSpots: THREE.Vector3[];
  /** Phase 9 S3 (estuary and river). Estuary: channel (澪筋), tidal flat, among mangrove prop roots, reed edge (shared with the river's lower reach). */
  estChannel: THREE.Vector3[];
  estFlat: THREE.Vector3[];
  mangrove: THREE.Vector3[];
  reed: THREE.Vector3[];
  /** river: lower pools, riffle stones, middle pools, upper pools / plunge pool, gaps under stones, open sand */
  riverLow: THREE.Vector3[];
  riverRiffle: THREE.Vector3[];
  riverPool: THREE.Vector3[];
  riverUp: THREE.Vector3[];
  riverStones: THREE.Vector3[];
  riverSand: THREE.Vector3[];
  /** 大淵（海外の川魚の淵）：中層・底ぎわ */
  riverBasin: THREE.Vector3[];
  riverBasinFloor: THREE.Vector3[];
  /** ヤギ（枝状のゴルゴニアン）の上・まわり：ピグミーシーホース・クダゴンベの居場所 */
  yagiSpots: THREE.Vector3[];
};

export class Flora {
  readonly group = new THREE.Group();
  private sets: ScatterSet[] = [];
  /** 景色の GLB への置き換え用：スロット名のついた置き物の元の指定（loadModels が使う） */
  slotted: { slot: string; set: ScatterSet; geo: THREE.BufferGeometry; items: ScatterItem[]; view: number; cell: number; farDist: number; cols: (Collider | null)[]; homes?: (THREE.Vector3 | undefined)[]; /** 同じ個体のもう 1 つの住みか点（テーブルサンゴの下） */ homes2?: (THREE.Vector3 | undefined)[] }[] = [];
  /** GLB への差し替えで動いた・外された住みか点（Creatures.syncHomes が、すでに決めた群れの住みかを直す） */
  readonly movedHomes = new Set<THREE.Vector3>();
  readonly removedHomes = new Set<THREE.Vector3>();
  /** 岩（固い置き物のうち岩の材質）の足元の円。GLB に置き換えた置き物が岩にめり込まないための避け方に使う */
  /** 最終的に置いた景色（スロットごと）。埋没・遮蔽の調査用 */
  burialStats: Record<string, { n: number; near: number; before: { buried30: number; buried60: number; hidden: number; unhandled: number }; after: { buried30: number; hidden: number }; lifted: number; moved: number; removed: number }> = {};
  rockCircles: { x: number; z: number; r: number; e: RockEllipsoid }[] = [];
  /** 岩との重なりの対策の集計（スロット別：ずらした・除外した個数。試験・記録用） */
  /** 置き換えた形の大きさ（GLB と手続き生成の、水平の半径 x・z と高さ。スロット名-形の番号） */
  fitInfo: Record<string, { glb: number[]; proc: number[] }> = {};
  overlapStats: Record<string, { n: number; hit: number; seated: number; nudged: number; removed: number; byZone: Record<string, number> }> = {};
  /** 置き換えた形の記録（試験用） */
  modelStatus: string[] = [];
  private mats: THREE.Material[] = [];
  /** rock ledges a diver can swim under (for tests and hints) */
  ledges: { x: number; z: number; bottom: number }[] = [];
  /** lab のエリアの箱が増減したとき：箱の中の置き物を描かない／戻す */
  refilterScatter(): void { for (const s of this.sets) s.refilter(); }
  readonly homes: Homes = { anemones: [], crevices: [], creviceR: [], reefSpots: [], rockSpots: [], coralTops: [], coralAll: [], coralKind: new Map(), underTables: [], wallSpots: [], sandSpots: [], grassSpots: [], bommieSpots: [], coldSpots: [], caveSpots: [], caveTopSpots: [], kelpSpots: [], estChannel: [], estFlat: [], mangrove: [], reed: [], riverLow: [], riverRiffle: [], riverPool: [], riverUp: [], riverStones: [], riverSand: [], riverBasin: [], riverBasinFloor: [], yagiSpots: [] };
  boat: THREE.Group;
  /** 修正バッチ2 F2 (14): ボートの錨と錨綱 */
  anchor = new BoatAnchor();
  /** Phase 9 S3: where the estuary / river scenery stands (for tests) */
  south!: ReturnType<typeof planSouth>;
  carpetCount = 0;
  private landmarks: THREE.Object3D[] = [];
  /** the glow at the vent: shown only near it, which changes the number of lights every lit shader is built for */
  ventLight!: THREE.PointLight;
  private smoke!: THREE.Points;
  private smokeData!: Float32Array;

  constructor() {
    const r = mulberry32(2024);

    // ---- materials
    const rockMat = underwaterMaterial(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
      {
        key: 'rock',
        pbr: { ...pbr().rock, scale: 0.42, k: 1.8, albedo: 1.0 },
        vertexHead: 'varying vec3 vObj;',
        vertexBody: 'vObj = position;',
        fragHead: 'varying vec3 vObj;',
        fragDiffuse: `{ float n = uwNoise( vUwPos * 0.7 ) * 0.6 + uwNoise( vUwPos * 2.3 ) * 0.4;
          float top = smoothstep( 0.2, 0.9, normalize( vUwNrm ).y );
          vec3 algae = vec3( 0.34, 0.42, 0.22 ) * ( 0.7 + n * 0.5 );
          diffuseColor.rgb = mix( diffuseColor.rgb * ( 0.75 + n * 0.5 ), algae, top * smoothstep( -45.0, -8.0, vUwPos.y ) * 0.55 );
          // encrusting coralline patches
          float cor = smoothstep( 0.62, 0.7, uwNoise( vUwPos * 1.3 + 9.0 ) ) * smoothstep( -60.0, -4.0, vUwPos.y );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.55, 0.3, 0.38 ), cor * 0.45 ); }`,
      },
    );
    // 岩のアーチ専用の素材：周りの岩場（緑がかった灰色＋苔）に合わせる。足元（アーチのローカル y が低いところ）ほど
    // 苔の緑に寄せ、地面とのつなぎ目で色が切れないようにする。上の面も苔を薄くかぶる。
    const archMat = underwaterMaterial(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
      {
        key: 'arch',
        pbr: { ...pbr().rock, scale: 0.42, k: 1.8, albedo: 1.0 },
        vertexHead: 'varying vec3 vObj;',
        vertexBody: 'vObj = position;',
        fragHead: 'varying vec3 vObj;',
        fragDiffuse: `{ float n = uwNoise( vUwPos * 0.7 ) * 0.6 + uwNoise( vUwPos * 2.3 ) * 0.4;
          float big = uwNoise( vUwPos * 0.12 );
          float foot = 1.0 - smoothstep( 0.0, 5.0, vObj.y );
          float top = smoothstep( 0.1, 0.8, normalize( vUwNrm ).y );
          vec3 stone = vec3( 0.12, 0.12, 0.115 ) * ( 0.8 + n * 0.45 );
          vec3 algae = vec3( 0.13, 0.18, 0.1 ) * ( 0.75 + n * 0.5 );
          float g = clamp( foot * 0.9 + top * 0.45 + ( big - 0.5 ) * 0.5 + ( n - 0.5 ) * 0.3, 0.0, 1.0 );
          diffuseColor.rgb = mix( stone, algae, g );
          float cor = smoothstep( 0.62, 0.7, uwNoise( vUwPos * 1.3 + 9.0 ) ) * smoothstep( -60.0, -4.0, vUwPos.y );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.5, 0.3, 0.36 ), cor * 0.3 ); }`,
      },
    );
    // F3-8: the cave interior's rock takes vertex colours so the passage goes dark a few metres past the mouth
    const caveMat = underwaterMaterial(
      new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 }),
      {
        key: 'rockcave',
        darkFog: true,
        pbr: { ...pbr().rock, scale: 0.42, k: 1.8, albedo: 1.0 },
        vertexHead: 'varying vec3 vObj;',
        vertexBody: 'vObj = position;',
        fragHead: `varying vec3 vObj;\n${caveMouthGLSL()}`,
        fragDiffuse: `{ float n = uwNoise( vUwPos * 0.7 ) * 0.6 + uwNoise( vUwPos * 2.3 ) * 0.4;
          // the vertex colour is the cave's darkness: it dims the fog; the rock itself only a little (a torch still shows it)
          diffuseColor.rgb = diffuseColor.rgb / max( vColor.r, 0.01 ) * mix( 1.0, vColor.r, 0.3 ) * ( 0.75 + n * 0.5 ) * ( 1.0 - 0.8 * uwMouthDark( vUwPos ) ); }`,
      },
    );
    const coralMat = underwaterMaterial(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
      {
        key: 'coral',
        tri: { tex: baked().polyp, scale: 6.0, strength: 1.3, albedo: 0.7 },
      },
    );
    const brainMat = underwaterMaterial(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
      {
        key: 'brain',
        tri: { tex: baked().brain, scale: 1.3, strength: 1.6, albedo: 0.9 },
      },
    );
    const plantMat = (key: string, tex: THREE.Texture, amt: number, rough = 0.7) =>
      underwaterMaterial(
        new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: rough, alphaTest: 0.35, transparent: false }),
        { key, vertexBody: SWAY_VERTEX.replace('SWAY_AMT', amt.toFixed(3)), caustic: 0.8 },
      );
    const grassMat = plantMat('grass', makeBlade('#3f5a1e', '#9fb04a'), 0.12);
    const kelpMat = plantMat('kelp', makeBlade('#4a3a14', '#a08a32'), 0.045);
    const yagiMat = plantMat('yagi', makeSeaFan('#c8463c'), 0.02);
    const anemoneMat = underwaterMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0x1a0a10 }), {
      key: 'anemone',
      vertexBody: SWAY_VERTEX.replace('SWAY_AMT', '1.6').replace('uTime * 1.1', 'uTime * 2.3'),
    });
    const spongeMat = underwaterMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, side: THREE.DoubleSide }), {
      key: 'sponge',
      vertexHead: 'varying vec3 vObj;',
      vertexBody: 'vObj = position;',
      fragHead: 'varying vec3 vObj;',
      fragBeforeLights: `{ float a = atan( vObj.z, vObj.x ); float rib = abs( sin( a * 11.0 ) ); normal = uwBump( normal, rib * 0.05 + uwNoise( vObj * 20.0 ) * 0.01 ); }`,
      fragDiffuse: `{ float a = atan( vObj.z, vObj.x ); diffuseColor.rgb *= 0.75 + 0.35 * abs( sin( a * 11.0 ) ); }`,
    });
    const tubeMat = underwaterMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0x220000, emissiveIntensity: 0.4 }), {
      key: 'tube',
      vertexBody: SWAY_VERTEX.replace('SWAY_AMT', '0.03'),
    });
    const chimneyMat = underwaterMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3a3029, roughness: 0.97, emissive: 0x220800, emissiveIntensity: 0.2 }),
      {
        key: 'chimney',
        pbr: { ...pbr().rock, scale: 0.55, k: 2.0, albedo: 1.0 },
        vertexHead: 'varying vec3 vObj;',
        vertexBody: 'vObj = position;',
        fragHead: 'varying vec3 vObj;',
        fragDiffuse: `{ float s = uwNoise( vObj * 1.5 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75, 0.55, 0.25 ), smoothstep( 0.6, 0.8, s ) * 0.6 ); }`,
      },
    );
    const rustMat = underwaterMaterial(
      new THREE.MeshStandardMaterial({ color: 0xb89a84, roughness: 0.85, metalness: 0.15, side: THREE.DoubleSide }),
      {
        key: 'rust',
        pbr: { ...pbr().rust, scale: 0.35, k: 1.6, albedo: 1.0 },
        fragDiffuse: `{ float n = uwNoise( vUwPos * 0.9 );
          diffuseColor.rgb *= mix( vec3( 1.0, 0.82, 0.7 ), vec3( 0.62, 0.7, 0.55 ), smoothstep( 0.35, 0.75, n ) );
          float top = smoothstep( 0.3, 0.9, normalize( vUwNrm ).y );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.5, 0.48, 0.4 ) * ( 0.8 + 0.4 * n ), top * 0.55 ); }`,
      },
    );
    const darkMat = underwaterMaterial(new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.95 }), { key: 'dark' });
    this.mats.push(rockMat, archMat, caveMat, coralMat, brainMat, grassMat, kelpMat, yagiMat, anemoneMat, spongeMat, tubeMat, chimneyMat, rustMat, darkMat);

    // ---- scatter helpers
    const sample = (count: number, region: [number, number, number, number], ok: (x: number, z: number) => boolean, tries = 8) => {
      const out: [number, number][] = [];
      for (let i = 0; i < count * tries && out.length < count; i++) {
        const x = region[0] + r() * (region[1] - region[0]);
        const z = region[2] + r() * (region[3] - region[2]);
        if (ok(x, z)) out.push([x, z]);
      }
      return out;
    };
    const color = (h: number, s: number, l: number) => new THREE.Color().setHSL(h, s, l);
    const _cp = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cs = new THREE.Vector3();
    /** solid: register a cylinder collider per instance (from the geometry's bounds).
     *  far: coarse geometry for cells beyond FLORA_LOD.farDist. Cells are never larger than FLORA_LOD.maxCell. */
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, items: ScatterItem[], view = 58, cell = 40, hi?: THREE.BufferGeometry, solid = false, far?: THREE.BufferGeometry, farDist = FLORA_LOD.farDist, slot?: string) => {
      if (!items.length) return;
      const cols: (Collider | null)[] = [];
      if (solid) {
        geo.computeBoundingBox();
        const bb = geo.boundingBox!;
        const gr = Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) * 0.8;
        for (const it of items) {
          it.m.decompose(_cp, _cq, _cs);
          const col: Collider = { x: _cp.x, z: _cp.z, r: gr * Math.max(_cs.x, _cs.z), y0: _cp.y + bb.min.y * _cs.y, y1: _cp.y + bb.max.y * _cs.y * 0.92 };
          addCollider(col);
          cols.push(col);
          if (mat === rockMat) {
            // 岩を、外接箱にはめた楕円体で近似する（置き物を岩の表面に座らせるため。PR #260）
            const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2;
            this.rockCircles.push({ x: _cp.x, z: _cp.z, r: (gr / 0.8) * Math.max(_cs.x, _cs.z) * FLORA_ROCK_FOOT,
              e: { inv: it.m.clone().invert(), c: [cx, cy, cz], a: [(bb.max.x - bb.min.x) / 2 * ROCK_ELL, (bb.max.y - bb.min.y) / 2 * ROCK_ELL, (bb.max.z - bb.min.z) / 2 * ROCK_ELL] } });
          }
          addSurfaceItem(geo, it.m, _cp.x, _cp.z, (gr / 0.8) * Math.max(_cs.x, _cs.z), _cp.y + bb.max.y * _cs.y);
        }
      }
      const set = new ScatterSet(geo, mat, items, view, Math.min(cell, FLORA_LOD.maxCell), hi, undefined, far, farDist);
      this.sets.push(set);
      this.group.add(set.group);
      if (slot && FLORA_SLOTS[slot]) this.slotted.push({ slot, set, geo, items, view, cell: Math.min(cell, FLORA_LOD.maxCell), farDist, cols });
    };
    const solid = (geo: THREE.BufferGeometry, mat: THREE.Material, items: ScatterItem[], view = 58, cell = 40, hi?: THREE.BufferGeometry, far?: THREE.BufferGeometry, farDist?: number, slot?: string) => add(geo, mat, items, view, cell, hi, true, far, farDist, slot);
    const slopeAt = (x: number, z: number) => 1 - normalAt(x, z, _n).y;

    // ---- seagrass meadows (lagoon)
    const tuftG = bladeTuft(1, 7, 0.75, 0.07, 4, 0.5);
    const grass = sample(2600, [-200, 200, -60, 122], (x, z) => {
      if (Math.hypot(x - GARDEN_EEL_PATCH.x, z - GARDEN_EEL_PATCH.z) < GARDEN_EEL_PATCH.r + 6) return false;
      return fbm2(x * 0.025, z * 0.025, 3) > 0.05 && zoneAt(x, z) === 'lagoon';
    });
    this.homes.grassSpots.push(...grass.filter((_, i) => i % 12 === 0).map(([x, z]) => new THREE.Vector3(x, heightAt(x, z), z)));
    add(tuftG, grassMat, grass.map(([x, z]) => ({ m: placeMatrix(x, z, 0.8 + r() * 0.7, r, 0.5, 0.05), c: color(0.22 + r() * 0.05, 0.4, 0.4 + r() * 0.2) })), 45, 30, undefined, false, undefined, undefined, 'seagrass');

    // ---- reef corals
    const coralHome = (v: THREE.Vector3, kind: 'branch' | 'brain' | 'table' | 'bush', top: boolean): THREE.Vector3 => { (top ? this.homes.coralTops : this.homes.coralAll).push(v); this.homes.coralKind.set(v, kind); return v; };
    /** 直前に足した置き物（スロット slot）の個体と、住みか点を 1 対 1 でむすぶ（GLB への差し替えで岩と重なって動いた・外された時に、住みか点も追従する） */
    const bind = (slot: string, homes: (THREE.Vector3 | undefined)[], homes2?: (THREE.Vector3 | undefined)[]): void => {
      const e = this.slotted[this.slotted.length - 1];
      if (e && e.slot === slot && e.items.length === homes.length) { e.homes = homes; e.homes2 = homes2; }
    };
    /** 底面が平たいサンゴが自然に接地できる場所か（FLORA_PLACE）。半径 rad の輪の 8 点と中心の高さを見て、傾きが急・頂上や稜線（中心が周りより高い）の場所を外す */
    const flatAt = (x: number, z: number, rad: number) => {
      const h0 = heightAt(x, z);
      let lo = h0, hi = h0, sum = 0;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, h = heightAt(x + Math.cos(a) * rad, z + Math.sin(a) * rad);
        lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h;
      }
      return hi - lo <= rad * FLORA_PLACE.range && h0 - sum / 8 <= rad * FLORA_PLACE.crest;
    };
    const reefOk = (x: number, z: number) => zoneAt(x, z) === 'reef' && slopeAt(x, z) < 0.55 && (bommieAt(x, z) > 0.9 || r() < 0.18) && flatAt(x, z, FLORA_PLACE.rad);
    const brainG = domeColony(3, 12, 0.12, 1.4, 0.75);
    brainG.computeBoundingBox();
    const brains = sample(150, [-200, 200, 120, 345], reefOk, 120);
    const brainHomes: THREE.Vector3[] = [];
    solid(brainG, brainMat, brains.map(([x, z]) => {
      const c = [color(0.1, 0.35, 0.55), color(0.28, 0.3, 0.5), color(0.08, 0.45, 0.5), color(0.2, 0.4, 0.3)][Math.floor(r() * 4)];
      const sc = 0.5 + r() * 1.1;
      brainHomes.push(coralHome(new THREE.Vector3(x, heightAt(x, z) + sc * brainG.boundingBox!.max.y * 0.9, z), 'brain', false));
      return { m: placeMatrix(x, z, sc, r, 0.6, 0.15), c };
    }), 58, 40, undefined, domeColony(3, 7, 0.12, 1.4, 0.75, 3), undefined, 'brain');
    bind('brain', brainHomes);
    const stagVariants = [branchingCoral(11, 3, 0.9, 0.03), branchingCoral(12, 3, 0.75, 0.026), corymboseCoral(13)];
    const stagFar = [branchingCoral(11, 3, 0.9, 0.03, true), branchingCoral(12, 3, 0.75, 0.026, true), corymboseCoral(13, true)];
    const coralPalette = [
      [0.08, 0.5, 0.42], // brown
      [0.3, 0.55, 0.6], // green
      [0.56, 0.55, 0.55], // blue tip
      [0.16, 0.6, 0.5], // olive yellow
      [0.96, 0.62, 0.6], // pink
      [0.1, 0.45, 0.62], // cream
      [0.03, 0.65, 0.55], // orange-brown
    ];
    stagVariants.forEach((g, vi) => {
      g.computeBoundingBox();
      const topY = g.boundingBox!.max.y;
      const pts = sample(200, [-200, 200, 125, 345], reefOk, 120);
      const ptHomes: THREE.Vector3[] = [];
      solid(g, coralMat, pts.map(([x, z]) => {
        const p = coralPalette[Math.floor(r() * coralPalette.length)];
        const sc = vi === 2 ? 0.9 + r() * 1.2 : 0.55 + r() * 0.6;
        ptHomes.push(coralHome(new THREE.Vector3(x, heightAt(x, z) + sc * topY * 0.9, z), 'branch', false));
        return { m: placeMatrix(x, z, sc, r, 0.3, 0.05), c: color(p[0], p[1], p[2]) };
      }), 58, 40, undefined, stagFar[vi], undefined, `branch-${vi + 1}`);
      bind(`branch-${vi + 1}`, ptHomes);
      // dense coral heads on bommies (higher points)
      const heads = sample(60, [-200, 200, 130, 340], (x, z) => reefOk(x, z) && bommieAt(x, z) > 1.5 + vi * 0.2, 80);
      const headHomes: THREE.Vector3[] = [];
      solid(g, coralMat, heads.map(([x, z]) => {
        const p = coralPalette[Math.floor(r() * coralPalette.length)];
        const sc = vi === 2 ? 1.0 + r() * 1.2 : 0.7 + r() * 0.6;
        headHomes.push(coralHome(new THREE.Vector3(x, heightAt(x, z) + sc * topY * 0.95, z), 'branch', true));
        return { m: placeMatrix(x, z, sc, r, 0.2, 0.05), c: color(p[0], p[1], p[2]) };
      }), 58, 40, undefined, stagFar[vi], undefined, `branch-${vi + 1}`);
      bind(`branch-${vi + 1}`, headHomes);
      this.homes.reefSpots.push(...heads.map(([x, z]) => new THREE.Vector3(x, heightAt(x, z), z)));
    });
    const tableG = tableCoral();
    const tables = sample(110, [-200, 200, 140, 340], reefOk, 120);
    const tableHomes: THREE.Vector3[] = [], tableUnder: THREE.Vector3[] = [];
    solid(tableG, coralMat, tables.map(([x, z]) => {
      const sc = 0.9 + r() * 1.4;
      const under = new THREE.Vector3(x, heightAt(x, z) + sc * 0.45, z);
      this.homes.underTables.push(under);
      tableUnder.push(under);
      tableHomes.push(coralHome(new THREE.Vector3(x, heightAt(x, z) + sc * 0.9, z), 'table', false));
      return { m: placeMatrix(x, z, sc, r, 0.1, 0), c: color(0.1 + r() * 0.1, 0.35, 0.55 + r() * 0.15) };
    }), 58, 40, undefined, tableCoral(true), undefined, 'table');
    bind('table', tableHomes, tableUnder);
    // habitat anchors: sand patches between bommies, wall face, seagrass
    for (const [x, z] of sample(160, [-200, 200, 125, 350], (x, z) => (zoneAt(x, z) === 'reef' || zoneAt(x, z) === 'dropoff') && bommieAt(x, z) < 0.4 && slopeAt(x, z) < 0.2, 20))
      this.homes.sandSpots.push(new THREE.Vector3(x, heightAt(x, z), z));
    for (let i = 0; i < 140; i++) {
      const x = -190 + r() * 380;
      const zE = reefEdgeZ(x);
      const z = zE + 2 + r() * 12;
      const n = normalAt(x, z, new THREE.Vector3());
      const off = new THREE.Vector3(n.x, 0, n.z).normalize().multiplyScalar(1.5 + r() * 2);
      if (!isFinite(off.x)) off.set(0, 0, 1.5);
      this.homes.wallSpots.push(new THREE.Vector3(x + off.x, heightAt(x, z) + 1.5, z + off.z));
    }
    // 散らし：壁の住みか点が 140 個では、壁沿いの群れ（約 30 群れ・最大 144 匹/5 m 四方）が同じ点に重なる。別の乱数列で 280 個足す（他の配置の乱数は動かさない）
    let wh = 0x9e3779b1;
    const wr = () => ((wh = Math.imul(wh ^ (wh >>> 15), 0x2c1b3c6d) + 0x7f4a7c15 | 0), ((wh >>> 0) % 100000) / 100000);
    for (let i = 0; i < 280; i++) {
      const x = -190 + wr() * 380;
      const z = reefEdgeZ(x) + 2 + wr() * 12;
      const n = normalAt(x, z, new THREE.Vector3());
      const off = new THREE.Vector3(n.x, 0, n.z).normalize().multiplyScalar(1.5 + wr() * 2);
      if (!isFinite(off.x)) off.set(0, 0, 1.5);
      this.homes.wallSpots.push(new THREE.Vector3(x + off.x, heightAt(x, z) + 1.5, z + off.z));
    }

    // ---- cauliflower (Pocillopora) bushes and leather corals fill the bommies
    const bushMat = underwaterMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), {
      key: 'bush',
      tri: { tex: baked().polyp, scale: 9.0, strength: 1.6, albedo: 0.8 },
      fragDiffuse: '{ float k = uwNoise( vUwPos * 14.0 ); diffuseColor.rgb *= 0.7 + 0.45 * k; }',
    });
    this.mats.push(bushMat);
    const bushG = domeColony(21, 9, 0.35, 3.2, 0.7);
    bushG.computeBoundingBox();
    const bushes = sample(500, [-200, 200, 125, 345], reefOk, 120);
    const bushHomes: (THREE.Vector3 | undefined)[] = [];
    solid(bushG, bushMat, bushes.map(([x, z]) => {
      const p = coralPalette[Math.floor(r() * coralPalette.length)];
      const sc = 0.2 + r() * 0.4;
      bushHomes.push(sc > 0.4 ? coralHome(new THREE.Vector3(x, heightAt(x, z) + sc * bushG.boundingBox!.max.y * 0.9, z), 'bush', false) : undefined);
      return { m: placeMatrix(x, z, sc, r, 0.5, 0.03), c: color(p[0], p[1] * 0.9, p[2] * 0.95) };
    }), 58, 40, undefined, domeColony(21, 7, 0.35, 3.2, 0.7, 2), undefined, 'bush');
    bind('bush', bushHomes);
    // ---- dense coral carpet on the bommies (jittered grid, cheap meshes, culled per 40 m cell)
    {
      const carpetBush: ScatterItem[] = [];
      const carpetBrain: ScatterItem[] = [];
      const carpetStag: ScatterItem[] = [];
      const step = 0.7;
      for (let z = 128; z < 348; z += step) {
        for (let x = -198; x < 198; x += step) {
          const px = x + (r() - 0.5) * step, pz = z + (r() - 0.5) * step;
          if (zoneAt(px, pz) !== 'reef') continue;
          const bom = bommieAt(px, pz);
          if (bom < 0.7) continue;
          if (!flatAt(px, pz, FLORA_PLACE.radSmall)) continue; // 頂上・稜線・急斜面には置かない（底面が合わない）
          if (r() > Math.min(0.8, bom * 0.5)) {
            // a free patch of bommie surface between colonies: anchor for clams, sea stars, tube worms
            if (r() < 0.15) this.homes.bommieSpots.push(new THREE.Vector3(px, heightAt(px, pz) + 0.02, pz));
            continue;
          }
          const pc = coralPalette[Math.floor(r() * coralPalette.length)];
          const c = color(pc[0], pc[1] * 0.95, pc[2] * 0.9);
          const t = r();
          if (t < 0.5) carpetBush.push({ m: placeMatrix(px, pz, 0.25 + r() * 0.45, r, 0.7, 0.05), c });
          else if (t < 0.62) carpetBrain.push({ m: placeMatrix(px, pz, 0.3 + r() * 0.5, r, 0.8, 0.12), c });
          else carpetStag.push({ m: placeMatrix(px, pz, 0.35 + r() * 0.45, r, 0.4, 0.03), c });
        }
      }
      const smallBrain = domeColony(31, 9, 0.12, 1.4, 0.7);
      const smallStag = corymboseCoral(41);
      // S8 budget: the carpet is two thirds of the reef's flora triangles, so its coarse
      // geometry takes over earlier (16 m instead of the shared 25 m).
      solid(bushG, bushMat, carpetBush, 42, 32, cauliflowerColony(21), domeColony(21, 7, 0.35, 3.2, 0.7, 2), 16, 'carpet-bush');
      solid(smallBrain, brainMat, carpetBrain, 42, 32, domeColony(31, 16, 0.1, 1.4, 0.7), domeColony(31, 6, 0.12, 1.4, 0.7, 2), 16, 'carpet-brain');
      // split the branching carpet: half digitate cushions, half foliose plates
      solid(smallStag, coralMat, carpetStag.filter((_, i) => i % 2 === 0), 38, 48, undefined, corymboseCoral(41, true), 16, 'carpet-stag');
      solid(plateColony(51), coralMat, carpetStag.filter((_, i) => i % 2 === 1), 38, 48, undefined, plateColony(51, true), 16, 'carpet-plate');
      this.carpetCount = carpetBush.length + carpetBrain.length + carpetStag.length;
      // small colonies don't need to render into the sun shadow map
      for (const set of this.sets.slice(-4)) {
        set.shadows = false;
        set.group.traverse((o) => { o.castShadow = false; });
      }
    }
    // ---- ソフトコーラル（レザー）は廃止（無地の円盤に見えるため削除。ユーザー判断 2026-12-13。GLB スロット 'soft' は残す）

    // ---- ウミウチワは廃止（GLB の質が他の景色に届かず、ユーザー承認で削除。要確認事項 TT）

    // ---- ヤギ（枝状のゴルゴニアン）。手続き生成の形は無く、GLB（`dive/flora/yagi*.glb`）が読めたときだけ描く（スロット 'yagi'）。
    // ドロップオフと岩場の縁に置く。自前の乱数（ほかの置き物の並びは変えない）。居場所 `yagiSpots`（ピグミーシーホース・クダゴンベ）も同じ点
    {
      const yr = mulberry32(7771);
      const yG = new THREE.BoxGeometry(1.5, 1.3, 0.4); // 工場の寸法（幅 1.5 m×高さ 1.3 m×奥行き 0.4 m）。GLB の高さの合わせ先
      yG.translate(0, 0.65, 0);
      const yItems: ScatterItem[] = [], yHomes: THREE.Vector3[] = [];
      for (let i = 0; i < 6000 && yItems.length < 90; i++) {
        const x = -200 + yr() * 400, z = 150 + yr() * 250, zn = zoneAt(x, z);
        if (!(zn === 'dropoff' || (zn === 'rocky' && yr() < 0.35))) continue;
        const sc = 0.8 + yr() * 0.7;
        yItems.push({ m: placeMatrix(x, z, sc, yr, 0.0, 0.15) });
        yHomes.push(new THREE.Vector3(x, heightAt(x, z) + 0.65 * sc, z));
      }
      add(yG, yagiMat, yItems, 58, 40, undefined, false, undefined, undefined, 'yagi');
      const ye = this.slotted[this.slotted.length - 1];
      if (ye && ye.slot === 'yagi') {
        ye.homes = yHomes;
        // 代わりの箱は描かない（GLB が読めなければヤギは出ない）
        this.sets.splice(this.sets.indexOf(ye.set), 1);
        this.group.remove(ye.set.group);
      }
      this.homes.yagiSpots.push(...yHomes);
    }

    // ---- anemones (clownfish homes)
    const anG = anemoneGeometry();
    const anem = sample(28, [-150, 90, 150, 330], (x, z) => reefOk(x, z) && heightAt(x, z) > -12.5, 30);
    add(anG, anemoneMat, anem.map(([x, z]) => ({ m: placeMatrix(x, z, 1.1 + r() * 0.5, r, 0.8, 0), c: [color(0.9, 0.55, 0.62), color(0.06, 0.6, 0.66), color(0.78, 0.45, 0.62), color(0.22, 0.45, 0.6)][Math.floor(r() * 4)] })), 58, 40, undefined, false, undefined, undefined, 'anemone');
    this.homes.anemones = anem.map(([x, z]) => new THREE.Vector3(x, heightAt(x, z) + 0.45, z));
    bind('anemone', this.homes.anemones);

    // ---- rocks
    const rockGs = [rockGeometry(1, 3), rockGeometry(7, 3, 0.55), rockGeometry(13, 2, 0.85)];
    const rockRegions: [number, [number, number, number, number], (x: number, z: number) => boolean, number, number][] = [
      [380, [-10, 210, 30, 350], (x, z) => rockyWeight(x, z) > 0.35, 1.2, 4.2],
      [70, [-200, 200, 120, 345], (x, z) => zoneAt(x, z) === 'reef', 0.6, 2],
      [170, [-200, 200, 325, 400], (x, z) => zoneAt(x, z) === 'dropoff' || z > reefEdgeZ(x) - 6, 0.6, 2.6],
      [25, [-200, 200, -60, 120], (x, z) => zoneAt(x, z) === 'lagoon', 0.4, 1.2],
      [200, [-200, 200, 720, 1080], (x, z) => zoneAt(x, z) === 'deep', 1.2, 5],
      [300, [-425, -215, -40, 360], (x, z) => zoneAt(x, z) === 'cold', 0.8, 3.8],
      [220, [232, 425, 45, 395], (x, z) => zoneAt(x, z) === 'kelp', 0.8, 3.4],
    ];
    rockGs.forEach((g, gi) => {
      const items: ScatterItem[] = [];
      for (const [n, reg, ok, s0, s1] of rockRegions) {
        const pts = sample(Math.ceil(n / 3), reg, ok);
        for (const [x, z] of pts) {
          const s = s0 + r() * r() * (s1 - s0);
          const tone = 0.42 + r() * 0.25;
          items.push({ m: placeMatrix(x, z, new THREE.Vector3(s * (0.8 + r() * 0.5), s * (0.6 + r() * 0.5), s), r, 0.7, s * 0.25), c: new THREE.Color(tone, tone * 0.97, tone * 0.92) });
          if (reg[0] === -425) this.homes.coldSpots.push(new THREE.Vector3(x, heightAt(x, z) + s * 0.6, z));
          else if (reg[2] === 30) {
            if (s > 2.4) { this.homes.crevices.push(new THREE.Vector3(x, heightAt(x, z) + 0.3, z)); this.homes.creviceR.push(s); }
            this.homes.rockSpots.push(new THREE.Vector3(x, heightAt(x, z) + s * 0.6, z));
          }
        }
      }
      solid(g, rockMat, items, 90, 60);
    });

    // ---- rock ledges with a diver-sized gap underneath: a dark shelter for fish that like it under rock
    {
      const slabG = rockGeometry(21, 3, 0.32);
      slabG.computeBoundingBox();
      const sb = slabG.boundingBox!;
      const legG = rockGeometry(29, 2, 0.9);
      legG.computeBoundingBox();
      const lb = legG.boundingBox!;
      const slabs: ScatterItem[] = [], legs: ScatterItem[] = [];
      const spots: [number, number][] = [];
      const bottoms: number[] = [];
      const ledgeRegions: [[number, number, number, number], (x: number, z: number) => boolean, number][] = [
        [[-10, 210, 30, 350], (x, z) => rockyWeight(x, z) > 0.5, 9],
        [[-200, 200, 120, 345], (x, z) => zoneAt(x, z) === 'reef', 6],
        [[232, 425, 45, 395], (x, z) => zoneAt(x, z) === 'kelp', 4],
      ];
      const loc = new THREE.Vector3();
      for (const [reg, ok, n] of ledgeRegions) {
        const pts = sample(n * 3, reg, (x, z) => ok(x, z) && heightAt(x, z) < -7.5 && heightAt(x, z) > -22 && slopeAt(x, z) < 0.1 && spots.every(([a, b]) => Math.hypot(a - x, b - z) > 22));
        const start = spots.length;
        for (const [x, z] of pts) {
          if (spots.length - start >= n) break;
          if (!spots.every(([a, b]) => Math.hypot(a - x, b - z) > 22)) continue;
          spots.push([x, z]);
          const W = 5 + r() * 2.5, D = 3.8 + r() * 1.4, TH = 1.0 + r() * 0.4, gap = 1.75 + r() * 0.35, yaw = r() * Math.PI * 2;
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, (r() - 0.5) * 0.06));
          const at = (u: number, v: number) => loc.set(u, 0, v).applyQuaternion(q).add(new THREE.Vector3(x, 0, z));
          let gmax = -1e9, gmin = 1e9;
          for (const [u, v] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, 0]]) { const p = at(u, v); const h = heightAt(p.x, p.z); gmax = Math.max(gmax, h); gmin = Math.min(gmin, h); }
          // deep enough to swim under with water above, and a fairly flat floor
          if (gmax > -6.5 || gmax - gmin > 2.2) { spots.pop(); continue; }
          const bottom = gmax + gap;
          bottoms.push(bottom);
          const sx = W / (sb.max.x - sb.min.x), sy = TH / (sb.max.y - sb.min.y), sz = D / (sb.max.z - sb.min.z);
          const ctr = new THREE.Vector3(((sb.min.x + sb.max.x) / 2) * sx, ((sb.min.y + sb.max.y) / 2) * sy, ((sb.min.z + sb.max.z) / 2) * sz).applyQuaternion(q);
          const tone = 0.4 + r() * 0.2;
          slabs.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x - ctr.x, bottom + TH / 2 - ctr.y, z - ctr.z), q, new THREE.Vector3(sx, sy, sz)), c: new THREE.Color(tone, tone * 0.97, tone * 0.92) });
          // the slab is solid only between its underside and top, so the gap below stays open
          for (const u of [-W * 0.3, 0, W * 0.3]) for (const v of [-D * 0.3, 0]) {
            const p = at(u, v);
            addCollider({ x: p.x, z: p.z, r: Math.min(W, D) * 0.28, y0: bottom - 0.05, y1: bottom + TH, roof: true });
          }
          // an enclosed overhang: back wall and both side walls of rock, open only at the front (v < 0)
          const wallH = bottom + TH + 0.6;
          const mass = (u: number, v: number, wx: number, wz: number, h0: number) => {
            const p = at(u, v);
            const g = Math.min(heightAt(p.x, p.z), gmin);
            const h = h0 - g + 0.7;
            const lx = wx / (lb.max.x - lb.min.x), ly = h / (lb.max.y - lb.min.y), lz = wz / (lb.max.z - lb.min.z);
            legs.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(p.x, g - lb.min.y * ly - 0.5, p.z), q, new THREE.Vector3(lx, ly, lz)), c: new THREE.Color(tone * 0.96, tone * 0.94, tone * 0.9) });
            // colliders along the long side
            const along = wx >= wz;
            const n = Math.max(1, Math.round((along ? wx : wz) / 1.4));
            for (let k = 0; k < n; k++) {
              const t = (k + 0.5) / n - 0.5;
              const c = at(u + (along ? t * wx : 0), v + (along ? 0 : t * wz));
              addCollider({ x: c.x, z: c.z, r: Math.max(0.8, Math.min(wx, wz) * 0.5), y0: g - 0.5, y1: h0 });
            }
          };
          mass(0, D * 0.42, W * 1.08, 1.9, wallH); // back
          mass(-W * 0.5, D * 0.1, 1.7, D * 0.95, wallH); // left
          mass(W * 0.5, D * 0.1, 1.7, D * 0.95, wallH); // right
          // where the shade-lovers live
          for (const [u, v] of [[-W * 0.15, -D * 0.15], [W * 0.1, -D * 0.25], [-W * 0.3, -D * 0.05]]) {
            const p = at(u, v);
            this.homes.underTables.push(new THREE.Vector3(p.x, heightAt(p.x, p.z) + 0.55, p.z));
          }
        }
      }
      add(slabG, rockMat, slabs, 90, 60);
      add(legG, rockMat, legs, 90, 60);
      this.ledges = spots.map(([x, z], i) => ({ x, z, bottom: bottoms[i] }));
    }

    // ---- kelp / sargassum in rocky zone
    const kelpG = bladeTuft(5, 5, 2.4, 0.16, 7, 0.8);
    const kelp = sample(700, [0, 210, 40, 345], (x, z) => rockyWeight(x, z) > 0.5 && heightAt(x, z) > -22);
    // cold cove kelp forest (tall, dense)
    kelp.push(...sample(2200, [-425, -215, -40, 330], (x, z) => zoneAt(x, z) === 'cold' && heightAt(x, z) > -22, 3));
    add(kelpG, kelpMat, kelp.map(([x, z]) => ({ m: placeMatrix(x, z, 0.7 + r() * 0.8, r, 0.3, 0.1), c: color(0.12 + r() * 0.04, 0.5, 0.45 + r() * 0.15) })), 50, 30, undefined, false, undefined, undefined, 'kelp');

    // ---- kelp forest (east): giant kelp stipes from the rocks to the surface, canopy fronds on top,
    //      an understory of short kelp and sargassum, and boulders
    {
      const gk: THREE.BufferGeometry[] = [];
      const kr = mulberry32(77);
      // unit-height plant: thin stipe ribbon (two crossed strips) + alternating blades + floating canopy
      for (const rot of [0, Math.PI / 2]) {
        const st = new THREE.PlaneGeometry(0.05, 1, 1, 12);
        st.translate(0, 0.5, 0);
        st.rotateY(rot);
        gk.push(st);
      }
      for (let i = 0; i < 40; i++) {
        const y = 0.05 + (i / 40) * 0.88;
        const bl = new THREE.PlaneGeometry(0.42, 0.075, 1, 1);
        bl.translate(0.22, 0, 0);
        bl.rotateZ(0.35 + kr() * 0.6);
        bl.rotateY((i % 2 ? Math.PI : 0) + (kr() - 0.5) * 1.2 + i * 0.6);
        bl.translate(0, y, 0);
        gk.push(bl);
      }
      for (let i = 0; i < 16; i++) {
        const bl = new THREE.PlaneGeometry(1.1, 0.03, 2, 1);
        bl.translate(0.52, 0, 0);
        bl.rotateY((i / 12) * Math.PI * 2 + kr());
        bl.translate(0, 0.985 + kr() * 0.01, 0);
        gk.push(bl);
      }
      const giantKelpG = mergeGeometries(gk.map((g) => { g.deleteAttribute('normal'); return g; }))!;
      giantKelpG.computeVertexNormals();
      const giantMat = plantMat('giantkelp', makeBlade('#4a4214', '#b09a36'), 0.9);
      const giant: ScatterItem[] = [];
      for (const [x, z] of sample(2600, [232, 425, 45, 395], (x, z) => kelpWeight(x, z) > 0.6 && fbm2(x * 0.03 + 9, z * 0.03, 2) > -0.35, 3)) {
        const g = footMin(x, z, 0.7); // 修正バッチ2 F2 (11): 根元は足元の最小値に（冠は水面のまま）
        const H = -g - 0.25;
        giant.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, g - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28), new THREE.Vector3(1 + r() * 0.4, H, 1 + r() * 0.4)), c: color(0.11 + r() * 0.03, 0.55, 0.42 + r() * 0.12) });
        if (r() < 0.18) this.homes.kelpSpots.push(new THREE.Vector3(x + 0.08, g + H * (0.25 + r() * 0.5), z));
      }
      add(giantKelpG, giantMat, giant, 70, 40, undefined, false, undefined, undefined, 'kelp-giant');
      // understory: short kelp (カジメ/アラメ-like) and sargassum tufts
      const under = sample(4000, [232, 425, 45, 395], (x, z) => kelpWeight(x, z) > 0.6, 2);
      add(bladeTuft(17, 7, 1.6, 0.26, 4, 0.9), kelpMat, under.map(([x, z]) => ({ m: placeMatrix(x, z, 0.9 + r() * 1.1, r, 0.3, 0.1), c: color(0.12 + r() * 0.05, 0.55, 0.4 + r() * 0.15) })), 45, 30, undefined, false, undefined, undefined, 'kelp-under');
      void KELP;
    }

    // ---- cold cove: drift ice on the surface (seen from below as bright slabs with dark gaps)
    const iceG = new THREE.IcosahedronGeometry(1, 1);
    {
      const pa = iceG.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) {
        const y = pa.getY(i);
        pa.setY(i, y > 0 ? y * 0.35 : y * 0.9 + 0.05 * Math.sin(pa.getX(i) * 7));
      }
      iceG.computeVertexNormals();
    }
    const iceMat = underwaterMaterial(new THREE.MeshStandardMaterial({ color: 0xe8f6ff, roughness: 0.35, emissive: 0x16303a }), { key: 'ice' });
    const ice: ScatterItem[] = [];
    for (const [x, z] of sample(140, [-425, -235, -30, 300], (x, z) => zoneAt(x, z) === 'cold', 12)) {
      const w = 2.5 + r() * 7, d = 2.5 + r() * 7, th = 0.5 + r() * 1.1;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, -0.15 - th * 0.25, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28), new THREE.Vector3(w, th, d));
      ice.push({ m, c: color(0.55, 0.15, 0.92 + r() * 0.06) });
      // floes are solid to swim into, but not a "surface" for bottom animals
      addCollider({ x, z, r: Math.min(w, d) * 0.75, y0: -0.15 - th * 1.2, y1: 0.5 });
    }
    add(iceG, iceMat, ice, 120, 60);

    // ---- sponges on wall/shelf/rocky
    const spG = spongeGeometry();
    const sponges = sample(110, [-200, 210, 150, 470], (x, z) => {
      const zn = zoneAt(x, z);
      return (zn === 'dropoff' || zn === 'rocky') && slopeAt(x, z) < 0.75;
    });
    solid(spG, spongeMat, sponges.map(([x, z]) => ({ m: placeMatrix(x, z, 0.8 + r() * 1.4, r, 0.4, 0.1), c: [color(0.05, 0.5, 0.45), color(0.75, 0.3, 0.45), color(0.12, 0.6, 0.55)][Math.floor(r() * 3)] })), 58, 40, undefined, undefined, undefined, 'sponge');

    // ---- deep: hydrothermal vent field
    const tubes: ScatterItem[] = [];
    const tg = tubeWormCluster(4);
    for (let i = 0; i < 60; i++) {
      const a = r() * Math.PI * 2;
      const d = 4 + r() * 16;
      const x = VENT.x + Math.cos(a) * d, z = VENT.z + Math.sin(a) * d;
      tubes.push({ m: placeMatrix(x, z, 0.8 + r() * 0.8, r, 0.6, 0.1) });
    }
    add(tg, tubeMat, tubes, 60, 40, undefined, false, undefined, undefined, 'tubeworm');
    const chimneyPos: THREE.Vector3[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + r();
      const d = i === 0 ? 0 : 6 + r() * 9;
      const x = VENT.x + Math.cos(a) * d, z = VENT.z + Math.sin(a) * d;
      const h = i === 0 ? 14 : 5 + r() * 6;
      const m = new THREE.Mesh(chimneyGeometry(i * 3.1, h), chimneyMat);
      m.position.set(x, heightAt(x, z) - 0.5, z);
      this.group.add(m);
      this.landmarks.push(m);
      chimneyPos.push(new THREE.Vector3(x, heightAt(x, z) - 0.5 + h, z));
      addCollider({ x, z, r: 1.3, y0: heightAt(x, z) - 0.5, y1: heightAt(x, z) - 0.5 + h });
    }
    // ---- 修正バッチ2 F9 (30)：鯨骨生物群集（骨・バクテリアマット・赤い房。地形は変えない）
    {
      const boneMat = underwaterMaterial(new THREE.MeshStandardMaterial({ color: 0xd9d1bc, roughness: 0.86 }), {
        key: 'whalebone',
        fragDiffuse: `{ float n = uwNoise( vUwPos * 2.2 ); diffuseColor.rgb *= 0.78 + 0.4 * n; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.55, 0.5, 0.4 ), smoothstep( 0.55, 0.85, uwNoise( vUwPos * 0.8 ) ) * 0.45 ); }`,
      });
      const bactMat = underwaterMaterial(new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.95, emissive: 0x2a2a26, emissiveIntensity: 0.5 }), {
        key: 'whalemat',
        fragDiffuse: `{ diffuseColor.rgb *= 0.86 + 0.2 * uwNoise( vUwPos * 5.0 ); }`,
      });
      this.mats.push(boneMat, bactMat);
      const W = whaleLayout();
      add(skullGeometry(), boneMat, W.skull, 110, 60);
      add(vertebraGeometry(), boneMat, W.vertebrae, 100, 60);
      add(ribGeometry(), boneMat, W.ribs, 100, 60);
      add(matGeometry(), bactMat, W.mats, 90, 60);
      add(boneTuftGeometry(), tubeMat, W.tufts, 70, 60);
      addCollider(W.skullBox);
    }
    // black smoker plumes
    const SN = 260;
    this.smokeData = new Float32Array(SN * 4);
    const sp = new Float32Array(SN * 3);
    for (let i = 0; i < SN; i++) {
      const c = chimneyPos[i % chimneyPos.length];
      this.smokeData[i * 4] = c.x;
      this.smokeData[i * 4 + 1] = c.y;
      this.smokeData[i * 4 + 2] = c.z;
      this.smokeData[i * 4 + 3] = r() * 10;
    }
    const sgeo = new THREE.BufferGeometry();
    sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sgeo.setAttribute('aOrigin', new THREE.BufferAttribute(this.smokeData, 4));
    const smokeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uScale: { value: 400 } }]),
      vertexShader: /* glsl */ `attribute vec4 aOrigin; uniform float uTime; uniform float uScale; varying float vA;
        #include <fog_pars_vertex>
        void main(){ float t = mod(uTime*0.6 + aOrigin.w, 10.0);
          vec3 p = aOrigin.xyz + vec3(sin(t*1.3+aOrigin.w)*t*0.25, t*1.6, cos(t*1.1+aOrigin.w*2.0)*t*0.25);
          vec4 mvPosition = viewMatrix*vec4(p,1.0); vA = (1.0 - t/10.0) * smoothstep(0.0, 0.6, t);
          gl_PointSize = (0.6 + t*0.35) * uScale / max(-mvPosition.z, 0.5); gl_Position = projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `varying float vA;
        #include <fog_pars_fragment>
        void main(){ vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5,0.1,length(c))*vA*0.5; gl_FragColor = vec4(vec3(0.03,0.028,0.025), a);
          #include <fog_fragment>
        }`,
    });
    this.smoke = new THREE.Points(sgeo, smokeMat);
    this.smoke.frustumCulled = false;
    this.group.add(this.smoke);
    // vent glow (shimmering hot water hint)
    const glow = new THREE.PointLight(0xff7a30, 6, 22, 1.6);
    glow.position.set(VENT.x, heightAt(VENT.x, VENT.z) + 3, VENT.z);
    this.group.add(glow);
    this.landmarks.push(glow);
    this.ventLight = glow;

    // ---- landmarks: wreck, arch, boat, mooring lines
    const placeWreck = (x: number, z: number, rot: number, tilt: number) => {
      const wreck = wreckGroup(rustMat, darkMat);
      wreck.position.set(x, heightAt(x, z) + 2.2, z);
      wreck.rotation.set(0.04, rot, tilt);
      wreck.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      for (let zz = -15; zz <= 15; zz += 2.5) {
        const bow = zz > 9 ? 1 - ((zz - 9) / 8) ** 1.6 : 1;
        v.set(0, -1.3, zz).applyMatrix4(wreck.matrixWorld);
        addSphere(v.x, v.y, v.z, Math.max(1.2, 3.4 * bow));
      }
      const house = new THREE.Vector3(0.3, 2.3, -9.5).applyMatrix4(wreck.matrixWorld);
      addSphere(house.x, house.y, house.z, 3.0);
      const mast = wreck.children.find((c) => (c as THREE.Mesh).geometry?.type === 'CylinderGeometry' && c.scale.x === 1 && Math.abs(c.rotation.z - 1.25) < 0.01);
      if (mast) for (let k = -7; k <= 7; k += 1) { v.set(0, k, 0).applyMatrix4(mast.matrixWorld); addSphere(v.x, v.y, v.z, 0.5); }
      this.group.add(wreck);
      this.landmarks.push(wreck);
    };
    placeWreck(WRECK.x, WRECK.z, 0.6, 0.22);
    // ship graveyard next to the ruins
    for (const w of WRECKS_WEST) placeWreck(w.x, w.z, w.rot, w.tilt);

    // ---- underwater ruins: pillars, a gate, fallen blocks on the stepped monument
    {
      const pillarG = new THREE.CylinderGeometry(0.55, 0.62, 1, 10, 3);
      pillarG.translate(0, 0.5, 0);
      const pillars: ScatterItem[] = [];
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * Math.PI * 2, rr = 36 + (k % 3) * 8;
        const x = RUINS.x + Math.cos(a) * rr, z = RUINS.z + Math.sin(a) * rr;
        const hgt = r() < 0.4 ? 1.5 + r() * 2 : 4 + r() * 3; // some broken
        pillars.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.12, r() * 6, (r() - 0.5) * 0.12)), new THREE.Vector3(1, hgt, 1)), c: color(0.1, 0.18, 0.5 + r() * 0.12) });
      }
      // the gate on the north road
      for (const sx of [-4.5, 4.5]) {
        const x = RUINS.x + sx, z = RUINS.z + 52;
        pillars.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.3, z), new THREE.Quaternion(), new THREE.Vector3(1.4, 7.5, 1.4)), c: color(0.1, 0.15, 0.55) });
      }
      solid(pillarG, rockMat, pillars, 110, 60);
      const blockG = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
      const blocks: ScatterItem[] = [];
      const gx = RUINS.x, gz = RUINS.z + 52;
      blocks.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(gx, heightAt(gx, gz) + 7.6, gz), new THREE.Quaternion(), new THREE.Vector3(12, 1.4, 2)), c: color(0.1, 0.15, 0.55) });
      for (const [x, z] of sample(70, [RUINS.x - 60, RUINS.x + 60, RUINS.z - 55, RUINS.z + 85], (x, z) => zoneAt(x, z) === 'ruins' && Math.max(Math.abs(x - RUINS.x), Math.abs(z - RUINS.z)) >= 31, 6)) {
        const sz = 0.8 + r() * 1.8;
        blocks.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + sz * 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 0.5, r() * 6, r() * 0.5)), new THREE.Vector3(sz * (1 + r()), sz * 0.7, sz)), c: color(0.1, 0.16, 0.45 + r() * 0.15) });
      }
      solid(blockG, rockMat, blocks, 110, 60);
      // grand staircase on the north face: visual steps laid on the terrain ramp
      // (the ramp itself is the collider), plus low sleeve walls (solid) and the
      // summit temple (solid, doorway on the north side) — PHASE5-DESIGN §2.1
      const steps: ScatterItem[] = [];
      const slopeY = (dz: number) => heightAt(RUINS.x, RUINS.z + dz);
      for (let k = 0; k < 27; k++) {
        const dz = 29.6 - k * (21.7 / 27);
        steps.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(RUINS.x, slopeY(dz) + 0.18, RUINS.z + dz), new THREE.Quaternion(), new THREE.Vector3(7, 0.6, 0.95)), c: color(0.1, 0.16, 0.5) });
      }
      add(blockG, rockMat, steps, 110, 60);
      const sleeves: ScatterItem[] = [];
      for (const sx of [-4.1, 4.1]) {
        for (let k = 0; k < 9; k++) {
          const dz = 28 - k * 2.4;
          sleeves.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(RUINS.x + sx, slopeY(dz) + 0.55, RUINS.z + dz), new THREE.Quaternion(), new THREE.Vector3(1.1, 1.7, 2.6)), c: color(0.1, 0.15, 0.52) });
        }
      }
      solid(blockG, rockMat, sleeves, 110, 60);
      const temple: ScatterItem[] = [];
      const fy = heightAt(RUINS.x, RUINS.z); // top platform (-6 m)
      const tbox = (dx: number, dy: number, dz: number, sx: number, sy: number, sz: number) =>
        temple.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(RUINS.x + dx, fy + dy, RUINS.z + dz), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)), c: color(0.1, 0.15, 0.53) });
      tbox(0, 1.55, -3.1, 7, 3.5, 0.8); // south wall
      tbox(-3.1, 1.55, 0, 0.8, 3.5, 7); // west wall
      tbox(3.1, 1.55, 0, 0.8, 3.5, 7); // east wall
      tbox(-2.35, 1.55, 3.1, 2.3, 3.5, 0.8); // north wall, left of the doorway
      tbox(2.35, 1.55, 3.1, 2.3, 3.5, 0.8); // north wall, right of the doorway
      tbox(0, 2.95, 3.1, 2.4, 1.1, 0.8); // lintel over the doorway (2.4 m wide, 2.4 m high)
      tbox(0, 3.65, 0, 8, 0.6, 8); // flat roof
      solid(blockG, rockMat, temple, 110, 60);
    }

    // ---- blue hole: stalactites hanging in a ring on the wall at 28-44 m
    {
      const stalG = new THREE.ConeGeometry(0.5, 1, 7, 2);
      stalG.rotateX(Math.PI);
      stalG.translate(0, -0.5, 0);
      const stal: ScatterItem[] = [];
      for (let k = 0; k < 90; k++) {
        const a = r() * Math.PI * 2, y = -28 - r() * 16;
        const rr = BLUEHOLE.r - 1.2 + r() * 1.5;
        const x = BLUEHOLE.x + Math.cos(a) * rr, z = BLUEHOLE.z + Math.sin(a) * rr;
        const len = 1.5 + r() * 4.5;
        stal.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(0.35 + len * 0.08, len, 0.35 + len * 0.08)), c: color(0.1, 0.12, 0.42 + r() * 0.1) });
      }
      add(stalG, rockMat, stal, 90, 60);
    }

    // ---- cave: rock roof slab over the trench and stalactites
    {
      const pos: number[] = [];
      const idx: number[] = [];
      const roofCol: number[] = [];
      const pts: { x: number; z: number; nx: number; nz: number; w: number }[] = [];
      let mainCount = 0;
      // 2026-12-09：通路の点は、曲がり・幅の変化を入れた中心線（CAVE_CURVE、0.8m 間隔）から取る
      for (const c of CAVE_CURVE) {
        pts.push({ x: c.x, z: c.z, nx: c.nx, nz: c.nz, w: c.w });
        if (c.seg <= 7) mainCount = pts.length; // もとの通路（8 区間）の点の数
      }
      // (113 追加指示) 通路は奥の部屋の先の出口（CAVE_EXIT）まで続く。生き物の居場所・つらら（RNG を使う）は、もとの通路の点（mainPts）だけで
      // これまでと同じ並びにし、出口の通路には別の RNG でつららだけ足す。
      const mainPts = pts.slice(0, mainCount);
      const ribPts = pts;
      // F3-8: shade along the passage: bright at the mouth, dark by 3 m inside, a little lighter again deeper in
      const darkAt = (m: number): number => 1 - 0.75 * smoothstep(-1.2, 0.8, m); // 2026-12-09：口を入ってすぐ暗くする（奥で明るく戻らない）
      // 入口（先頭）と出口（末尾）の両側で、口の近くは明るく 3m 奥で暗い。中ほどはどちらも同じ値（0.35）なので、もとの洞窟の見た目は変わらない
      const dark = (i: number): number => Math.max(darkAt(i * 0.8 - (CAVE_MOUTH.uStart + 0.8)), darkAt((pts.length - 1 - i) * 0.8 - (CAVE_EXIT_MOUTH.uStart + 0.8)));
      const J = 22; // 丸い天井を出すため横の刻みを細かく
      const sheet = (top: boolean) => {
        const base = pos.length / 3;
        let rows = 0;
        for (let pi = 0; pi < ribPts.length; pi++) {
          const p = ribPts[pi];
          const rcp = Math.hypot(p.x - CENOTE.x, p.z - CENOTE.z);
          if (rcp < CAVE_MOUTH.uStart || Math.hypot(p.x - CAVE_EXIT.x, p.z - CAVE_EXIT.z) < CAVE_EXIT_MOUTH.uStart) continue;
          for (let j = 0; j <= J; j++) {
            const sl = -1 + (2 * j) / J;
            const x = p.x + p.nx * sl * (p.w + 3.4), z = p.z + p.nz * sl * (p.w + 3.4);
            const rf = caveRoofAt(x, z) ?? caveRoofAt(p.x, p.z) ?? (rcp < CENOTE.r + 2 ? CAVE_MOUTH.roof : Math.hypot(p.x - CAVE_EXIT.x, p.z - CAVE_EXIT.z) < CAVE_EXIT.r + 2 ? CAVE_EXIT_MOUTH.roof : -16);
            pos.push(x, top ? -2.3 : rf, z);
            const dk = dark(pi);
            roofCol.push(dk, dk, dk);
          }
          rows++;
        }
        for (let i = 0; i < rows - 1; i++)
          for (let j = 0; j < J; j++) {
            const a = base + i * (J + 1) + j, b = a + J + 1;
            if (top) idx.push(a, a + 1, b, a + 1, b + 1, b);
            else idx.push(a, b, a + 1, a + 1, b, b + 1);
          }
      };
      sheet(false);
      // the cave interior (floor and walls) as its own ribbon: the terrain mesh
      // above now runs at surfaceTopAt (plateau height), so without this the
      // passage would have no floor. The cenote shaft is left to the terrain.
      {
        const pos2: number[] = [];
        const idx2: number[] = [];
        const J2 = 24;
        let rows = 0;
        const col2: number[] = [];
        for (let pi = 0; pi < ribPts.length; pi++) {
          const p = ribPts[pi];
          if (Math.hypot(p.x - CENOTE.x, p.z - CENOTE.z) < CENOTE.r - 2.3 || Math.hypot(p.x - CAVE_EXIT.x, p.z - CAVE_EXIT.z) < CAVE_EXIT.r - 2.3) continue;
          for (let j = 0; j <= J2; j++) {
            const sl = -1 + (2 * j) / J2;
            const x = p.x + p.nx * sl * (p.w + 3.0), z = p.z + p.nz * sl * (p.w + 3.0);
            pos2.push(x, heightAt(x, z), z);
            const dk = dark(pi);
            col2.push(dk, dk, dk);
          }
          rows++;
        }
        for (let i = 0; i < rows - 1; i++)
          for (let j = 0; j < J2; j++) {
            const a = i * (J2 + 1) + j, b = a + J2 + 1;
            idx2.push(a, a + 1, b, a + 1, b + 1, b);
          }
        const inG = new THREE.BufferGeometry();
        inG.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3));
        inG.setAttribute('color', new THREE.Float32BufferAttribute(col2, 3));
        inG.setIndex(idx2);
        inG.computeVertexNormals();
        const n2 = inG.attributes.normal as THREE.BufferAttribute;
        if (n2.getY(0) < 0) {
          for (let i = 0; i < idx2.length; i += 3) { const t = idx2[i + 1]; idx2[i + 1] = idx2[i + 2]; idx2[i + 2] = t; }
          inG.setIndex(idx2);
          inG.computeVertexNormals();
        }
        const inner = new THREE.Mesh(inG, caveMat);
        inner.receiveShadow = true;
        this.group.add(inner);
      }
      const roofG = new THREE.BufferGeometry();
      roofG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      roofG.setAttribute('color', new THREE.Float32BufferAttribute(roofCol, 3));
      roofG.setIndex(idx);
      roofG.computeVertexNormals();
      // make sure the underside faces down (winding depends on path direction)
      const nrm = roofG.attributes.normal as THREE.BufferAttribute;
      if (nrm.getY(0) > 0) {
        for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
        roofG.setIndex(idx);
        roofG.computeVertexNormals();
      }
      const roof = new THREE.Mesh(roofG, caveMat);
      roof.castShadow = true;
      roof.receiveShadow = true;
      this.group.add(roof);
      // 2026-12-09：口の「厚み」。アーチの内側の天井（ヴォールト）を口から奥へ作る。これまでは壁をアーチの形に切り抜いただけで、
      // 厚みがなく、平らな天井の板との間に段差があって取ってつけたように見えた。岩らしく少し凸凹させ、奥ほど暗くする。
      for (const mo of CAVE_MOUTHS) {
        const U0 = mo.uStart + 0.8, U1 = mo.uEnd + 1.6, NU = 18, NL = 18;
        const vp: number[] = [], vc: number[] = [], vi: number[] = [];
        for (let a2 = 0; a2 <= NU; a2++) {
          const u = U0 + ((U1 - U0) * a2) / NU;
          for (let b = 0; b <= NL; b++) {
            const l = -mo.half + (2 * mo.half * b) / NL;
            const x = mo.x + mo.dx * u - mo.dz * l, z = mo.z + mo.dz * u + mo.dx * l;
            const arch = Math.max(caveMouthArch(l, mo), mo.floor);
            const bump = 0.22 * simplex2(x * 1.7 + 3, z * 1.7 + arch) * (1 - 0.8 * Math.abs(l / mo.half));
            const edge = u < mo.uStart + 1.7 ? 0.25 * (1 - (u - U0) / (mo.uStart + 1.7 - U0)) : 0; // 口の縁は少し丸く下がる
            const y = arch + bump - edge * (1 - Math.abs(l / mo.half));
            vp.push(x, y, z);
            const dk = darkAt(u - mo.uStart - 1.3);
            vc.push(dk, dk, dk);
          }
        }
        for (let a2 = 0; a2 < NU; a2++)
          for (let b = 0; b < NL; b++) {
            const i0 = a2 * (NL + 1) + b, i1 = i0 + NL + 1;
            vi.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
          }
        const vg = new THREE.BufferGeometry();
        vg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
        vg.setAttribute('color', new THREE.Float32BufferAttribute(vc, 3));
        vg.setIndex(vi);
        vg.computeVertexNormals();
        if ((vg.attributes.normal as THREE.BufferAttribute).getY(NL / 2) > 0) {
          for (let i = 0; i < vi.length; i += 3) { const t = vi[i + 1]; vi[i + 1] = vi[i + 2]; vi[i + 2] = t; }
          vg.setIndex(vi);
          vg.computeVertexNormals();
        }
        const vault = new THREE.Mesh(vg, caveMat);
        vault.receiveShadow = true;
        this.group.add(vault);
      }
      // stalactites under the roof (not solid: thin, the diver brushes past)
      const stalG = new THREE.ConeGeometry(0.18, 1, 6);
      stalG.rotateX(Math.PI);
      stalG.translate(0, -0.5, 0);
      const st: ScatterItem[] = [];
      for (let pi = 0; pi < mainPts.length; pi++) {
        const p = pts[pi];
        if (r() > 0.55) continue;
        const sl = (r() - 0.5) * 1.6;
        const x = p.x + p.nx * sl * p.w, z = p.z + p.nz * sl * p.w;
        const rf = caveRoofAt(x, z);
        if (rf === null) continue;
        const len = 0.4 + r() * r() * 2.2;
        st.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, rf + 0.15, z), new THREE.Quaternion(), new THREE.Vector3(1 + len * 0.4, len, 1 + len * 0.4)), c: color(0.1, 0.1, 0.34 * (0.35 + 0.65 * dark(pi))) });
      }
      {
        // 出口の通路のつらら（別の RNG。もとの通路の並びは変えない）
        const re = mulberry32(7373);
        for (let pi = mainPts.length; pi < pts.length; pi++) {
          const p = pts[pi];
          if (re() > 0.55) continue;
          const sl = (re() - 0.5) * 1.6;
          const x = p.x + p.nx * sl * p.w, z = p.z + p.nz * sl * p.w;
          const rf = caveRoofAt(x, z);
          if (rf === null) continue;
          const len = 0.4 + re() * re() * 2.2;
          st.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, rf + 0.15, z), new THREE.Quaternion(), new THREE.Vector3(1 + len * 0.4, len, 1 + len * 0.4)), c: color(0.1, 0.1, 0.34 * (0.35 + 0.65 * dark(pi))) });
        }
      }
      add(stalG, rockMat, st, 60, 40);
      mainPts.forEach((p, i) => { if (i % 3 === 0 && caveRoofAt(p.x, p.z) !== null) this.homes.caveSpots.push(new THREE.Vector3(p.x, heightAt(p.x, p.z) + 1.4, p.z)); });
      // 出口の通路にも居場所を置く（もとの点のあとに足すだけで、乱数の並びは変えない）。通路は短いので 1 点ずつ全部
      for (let pi = mainPts.length; pi < pts.length; pi++) { const p = pts[pi]; if (caveRoofAt(p.x, p.z) !== null) this.homes.caveSpots.push(new THREE.Vector3(p.x, heightAt(p.x, p.z) + 1.4, p.z)); }
      for (const [x, z] of sample(40, [-425, -240, 795, 1000], (x, z) => zoneAt(x, z) === 'cave' && Math.hypot(x - CENOTE.x, z - CENOTE.z) >= CENOTE.r + 4, 10)) {
        if (Math.hypot(x - CAVE_EXIT.x, z - CAVE_EXIT.z) < CAVE_EXIT.r + 4) continue; // 出口のたて穴には置かない（選び方の乱数は変えない）
        this.homes.caveTopSpots.push(new THREE.Vector3(x, caveTopAt(x, z) ?? heightAt(x, z), z));
      }
      // 黄色い案内線は廃止（2026-12-09）
      void caveDist;
      // F3-8: the mouth's frame: a lintel of boulders above the arch and a few rocks on both sides (not solid;
      // the opening itself stays clear). No arrow of stones on the floor: the dark opening and the drifting snow lead the eye.
      // (113 追加指示) 奥の出口の口にも同じ枠をつける（入口の分は乱数の並びもそのまま。出口の分はそのあとに続ける）
      {
        const rg = rockGeometry(41, 2, 0.8);
        const items: ScatterItem[] = [];
        const rr = mulberry32(5959);
        for (const mo of CAVE_MOUTHS) {
          const mm = caveMouthPos(mo);
          const at = (u: number, l: number) => ({ x: mo.x + mm.dx * u - mm.dz * l, z: mo.z + mm.dz * u + mm.dx * l });
          // lintel: boulders sitting on the wall just above the arch
          for (let k = 0; k < 9; k++) {
            const l = -5.2 + k * 1.3 + (rr() - 0.5) * 0.4;
            const u = mo.uStart + 1.8 + rr() * 0.8;
            const { x, z } = at(u, l);
            const sc = 0.9 + rr() * 0.8;
            const y = Math.max(caveMouthArch(Math.max(-mo.half + 0.3, Math.min(mo.half - 0.3, l)), mo), mo.floor + 1.3) + 0.9 + sc * 0.2;
            const tone = 0.3 + rr() * 0.12;
            items.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(), rr() * 6, rr())), new THREE.Vector3(sc * 1.3, sc * 0.8, sc * 1.1)), c: new THREE.Color(tone, tone * 0.97, tone * 0.92) });
          }
          // side rocks standing at the foot of the wall on both sides of the opening
          for (const sgn of [-1, 1]) {
            for (let k = 0; k < 4; k++) {
              const l = sgn * (mo.half + 0.5 + k * 0.9 + rr() * 0.5);
              const u = mo.uStart + 1.1 + rr() * 2.4;
              const { x, z } = at(u, l);
              const sc = 0.6 + rr() * 0.7;
              const tone = 0.32 + rr() * 0.12;
              items.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, Math.max(heightAt(x, z), surfaceTopAt(x, z) - 6) + sc * 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(), rr() * 6, rr())), new THREE.Vector3(sc * 1.2, sc * 0.9, sc)), c: new THREE.Color(tone, tone * 0.97, tone * 0.92) });
            }
          }
        }
        add(rg, rockMat, items, 60, 40);
      }
    }
    const arch = new THREE.Mesh(archGeometry(), archMat);
    // 足の付け根（局所 y=0）を、両足の地面より少し下に。足は地面の下まで回り込むので、つなぎ目は埋まる
    arch.position.set(ARCH.x, (heightAt(ARCH.x - ARCH.r, ARCH.z) + heightAt(ARCH.x + ARCH.r, ARCH.z)) / 2 - 0.6, ARCH.z);
    // the arch is a half torus: spheres along it keep the passage underneath open
    for (let a = 0; a <= Math.PI + 1e-3; a += Math.PI / 14) addSphere(arch.position.x + Math.cos(a) * ARCH.r, arch.position.y + Math.sin(a) * ARCH.r * ARCH.sy, arch.position.z, ARCH.tube * (1 + 0.8 * (1 - Math.sin(a))));
    this.group.add(arch);
    this.landmarks.push(arch);
    // 足元のつなぎ目：アーチの両足のまわりに、周りの岩場と同じ岩を半分埋めて置く（アーチと地面の境目を隠す）
    {
      const rg = rockGeometry(77, 2, 0.75);
      const items: ScatterItem[] = [];
      const rr = mulberry32(2112);
      for (const sgn of [-1, 1]) {
        for (let k = 0; k < 9; k++) {
          const a = rr() * Math.PI * 2, d = 3 + rr() * 3.5;
          const x = ARCH.x + sgn * ARCH.r + Math.cos(a) * d, z = ARCH.z + Math.sin(a) * d * 0.8;
          const sc = 1.1 + rr() * 1.9;
          const tone = 0.3 + rr() * 0.1;
          items.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + sc * 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr() * 0.6, rr() * 6, rr() * 0.6)), new THREE.Vector3(sc * 1.2, sc * 0.8, sc)), c: new THREE.Color(tone, tone * 0.97, tone * 0.92) });
        }
      }
      add(rg, archMat, items, 90, 60);
    }

    // ---- Phase 9 S3: the estuary's and the river's scenery (design §2.4・§3.1) and the animals' homes (§2.5・§3.5).
    //      Placement is planned in southScenery.ts (own RNG: the existing scenery above is unchanged). No new textures:
    //      mangroves / logs / the boat share the rock's PBR with vertex colours, reeds and water weeds use the grass blade.
    {
      const plan = planSouth();
      this.south = plan;
      const southMat = underwaterMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.95 }), {
        key: 'mangrove',
        pbr: { ...pbr().rock, scale: 0.8, k: 1.4, albedo: 1.0 },
      });
      this.mats.push(southMat);
      const yawQ = (a: number) => new THREE.Quaternion().setFromAxisAngle(_up, a);
      const noShadow = () => { this.sets[this.sets.length - 1].shadows = false; };
      // mangroves (trunk collider only: the prop roots and reeds can be swum through)
      add(mangroveGeometry(0), southMat, plan.mangroves.map((t) => ({ m: new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y - 0.05, t.z), yawQ(t.rot), new THREE.Vector3(t.s, t.s, t.s)), c: new THREE.Color().setScalar(0.8 + (t.rot % 1) * 0.25) })), 75, 35, undefined, false, mangroveGeometry(1), 25);
      for (const t of plan.mangroves) addCollider({ x: t.x, z: t.z, r: 0.27 * t.s, y0: t.y - 0.2, y1: t.y + 3 * t.s });
      // reeds and water weeds: no shadows, no colliders
      add(reedGeometry(), grassMat, plan.reeds.map((e) => ({ m: new THREE.Matrix4().compose(new THREE.Vector3(e.x, e.y, e.z), yawQ(e.rot), new THREE.Vector3(e.w, e.h, e.w)), c: color(0.15 + (e.rot % 0.08), 0.38, 0.5 + (e.w - 0.9) * 0.25) })), 55, 35);
      noShadow();
      const weedG = bladeTuft(61, 6, 1.0, 0.1, 4, 0.5);
      const _ax = new THREE.Vector3();
      add(weedG, grassMat, plan.weeds.map((w) => {
        // lean downstream: rotate the up axis towards the flow direction (sin, cos of the flow angle)
        const q = new THREE.Quaternion().setFromAxisAngle(_ax.set(Math.cos(w.flow), 0, -Math.sin(w.flow)), 0.55 + (w.s % 0.3));
        q.multiply(yawQ(w.s * 40));
        return { m: new THREE.Matrix4().compose(new THREE.Vector3(w.x, w.y, w.z), q, new THREE.Vector3(w.s, w.s, w.s)), c: color(0.26 + (w.s % 0.1), 0.45, 0.42 + (w.s - 0.6) * 0.15) };
      }), 40, 35);
      noShadow();
      // driftwood and the sunken boat (sphere colliders along the hull / log)
      add(driftwoodGeometry(), southMat, plan.logs.map((l) => ({ m: l.m, c: new THREE.Color().setScalar(l.tone) })), 60, 35);
      for (const l of plan.logs) for (const sp of l.spheres) addSphere(sp.x, sp.y, sp.z, sp.r);
      add(sunkenBoatGeometry(), southMat, [{ m: plan.boat.m }], 60, 35);
      for (const sp of plan.boat.spheres) addSphere(sp.x, sp.y, sp.z, sp.r);
      // river stones (the larger ones solid) and the upstream boulders: the rock shapes at smaller / bigger scales
      const stoneItem = (b: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number; tone: number }): ScatterItem => ({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y, b.z), yawQ(b.rot), new THREE.Vector3(b.sx, b.sy, b.sz)), c: new THREE.Color(b.tone, b.tone * 0.97, b.tone * 0.92) });
      const stoneG = rockGeometry(31, 3, 0.7), stoneFar = rockGeometry(31, 1, 0.7); // 320 / 80 triangles (detail n has 20 (n+1)^2 faces)
      add(stoneG, rockMat, plan.stones.filter((b) => !b.solid).map(stoneItem), 45, 35, undefined, false, stoneFar, 20);
      solid(stoneG, rockMat, plan.stones.filter((b) => b.solid).map(stoneItem), 45, 35, undefined, stoneFar, 20);
      solid(rockGeometry(41, 4, 0.8), rockMat, plan.boulders.map(stoneItem), 80, 35, undefined, rockGeometry(41, 2, 0.8), 30); // 500 / 180
      // F10 river bed: cobbles + bedrock slabs (one set), 3 sunken-tree shapes, leaf litter, plant colonies (6 sets, no colliders)
      add(stoneG, rockMat, plan.cobbles.map(stoneItem), 40, 35, undefined, false, stoneFar, 18);
      noShadow();
      ([0, 1, 2] as const).forEach((k) => add(sunkenTreeGeometry(k), southMat, plan.trees[k].map((t) => ({ m: t.m, c: new THREE.Color().setScalar(t.tone) })), 55, 35));
      add(leafLitterGeometry(), southMat, plan.leaves.map((l) => ({ m: l.m, c: new THREE.Color().setScalar(l.tone) })), 40, 35);
      noShadow();
      add(weedG, grassMat, plan.plants.map((w) => {
        const q = new THREE.Quaternion().setFromAxisAngle(_ax.set(Math.cos(w.flow), 0, -Math.sin(w.flow)), 0.2 + (w.s % 0.2));
        q.multiply(yawQ(w.s * 40));
        return { m: new THREE.Matrix4().compose(new THREE.Vector3(w.x, w.y, w.z), q, new THREE.Vector3(w.s, w.s * 1.3, w.s)), c: color(0.27 + (w.s % 0.08), 0.5, 0.36 + (w.s - 0.7) * 0.12) };
      }), 40, 35);
      noShadow();
      for (const n of [...SOUTH_HOME_NAMES, 'riverSand' as const]) this.homes[n] = plan.homes[n].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    }

    this.boat = boatGroup();
    this.boat.rotation.order = 'YXZ'; // 揺れ（x・z）は船の向き（y）の後ろに掛ける
    this.group.add(this.boat, this.anchor.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.Points).isPoints) { if (m.userData.noCast !== true && m.castShadow !== false) m.castShadow = true; m.receiveShadow = true; }
    });
  }

  /** Moving / per-dive obstacles: the dive boat hull. */
  collideDynamic(p: THREE.Vector3, rad: number, vel?: THREE.Vector3): void {
    if (!this.boat.visible) return;
    const b = this.boat;
    const a = new THREE.Vector3(0, -0.9, -5.5).applyMatrix4(b.matrixWorld);
    const c = new THREE.Vector3(0, -0.9, 6.0).applyMatrix4(b.matrixWorld);
    resolveCapsule(p, rad, a.x, a.y, a.z, c.x, c.y, c.z, 2.0, vel);
  }

  placeBoat(x: number, z: number, yaw = Math.PI + 0.15): void {
    this.boat.position.set(x, 0, z);
    this.boat.rotation.y = yaw;
    this.boat.updateMatrixWorld(true);
    this.anchor.place(this.boat);
  }

  update(cam: THREE.Vector3, time: number): void {
    if (this.boat.visible) {
      // 穏やかなボートの揺れ。錨綱の上端だけがこれに合わせて動く（錨は海底に動かない）
      this.boat.position.y = Math.sin(time * 0.9) * 0.05;
      this.boat.rotation.x = Math.sin(time * 0.7) * 0.012;
      this.boat.rotation.z = Math.sin(time * 0.55 + 1) * 0.016;
      this.boat.updateMatrixWorld(true);
    }
    this.anchor.follow(this.boat);
    for (const s of this.sets) s.update(cam.x, cam.y, cam.z);
    for (const l of this.landmarks) l.visible = l.position.distanceTo(cam) < 110;
    const nearVent = Math.hypot(cam.x - VENT.x, cam.z - VENT.z) < 120;
    this.smoke.visible = nearVent;
    if (nearVent) {
      const m = this.smoke.material as THREE.ShaderMaterial;
      m.uniforms.uTime.value = time;
      m.uniforms.uScale.value = innerHeight * 0.6;
    }
  }

  /**
   * 景色の GLB（`dive/flora/`）を取って、スロットごとに置き物を差し替える。取れない・壊れている形は手続き生成のまま。
   * 置き物は形ごとに順番に割り振る（`<スロット>_v2.glb` などがあれば 2 形以上）。位置・大きさ・色・当たりは今のまま。
   */
  /** (x, z) から r + 岩の半径 以内にある岩の足元の円（空間ハッシュ。初回に作る） */
  private rockGrid: Map<string, { x: number; z: number; r: number; e: RockEllipsoid }[]> | null = null;
  private rocksNear(x: number, z: number, rc: number): { x: number; z: number; r: number; e: RockEllipsoid }[] {
    const C = 8;
    if (!this.rockGrid) {
      this.rockGrid = new Map();
      for (const q of this.rockCircles) { const k = Math.floor(q.x / C) + ',' + Math.floor(q.z / C); const l = this.rockGrid.get(k); if (l) l.push(q); else this.rockGrid.set(k, [q]); }
    }
    const out: { x: number; z: number; r: number; e: RockEllipsoid }[] = [];
    const n = Math.ceil((rc + 6) / C), ix = Math.floor(x / C), iz = Math.floor(z / C);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const q of this.rockGrid.get(ix + a + ',' + (iz + b)) ?? []) if (Math.hypot(q.x - x, q.z - z) < rc + q.r) out.push(q);
    return out;
  }

  /** 個体（行列 m）の埋没率：形の頂点が岩の中にある割合 */
  private buriedFrac(samples: Float32Array, m: THREE.Matrix4, rocks: PlacedRock[]): number {
    const e = m.elements;
    let bad = 0;
    const n = samples.length / 3;
    for (let i = 0; i < n; i++) {
      const px = samples[i * 3], py = samples[i * 3 + 1], pz = samples[i * 3 + 2];
      const x = e[0] * px + e[4] * py + e[8] * pz + e[12], y = e[1] * px + e[5] * py + e[9] * pz + e[13], z = e[2] * px + e[6] * py + e[10] * pz + e[14];
      if (y < heightAt(x, z) - 0.03) { bad++; continue; } // 地形（斜面）に沈んでいる
      for (const q of rocks) if (inRock(q.e, x, y, z)) { bad++; break; }
    }
    return bad / n;
  }

  /** 最も低い頂点の地面からの高さ（浮き具合）。0 以下なら接地 */
  private floatGap(samples: Float32Array, m: THREE.Matrix4): number {
    const e = m.elements;
    let lo = Infinity;
    const n = samples.length / 3;
    for (let i = 0; i < n; i++) {
      const px = samples[i * 3], py = samples[i * 3 + 1], pz = samples[i * 3 + 2];
      const x = e[0] * px + e[4] * py + e[8] * pz + e[12], y = e[1] * px + e[5] * py + e[9] * pz + e[13], z = e[2] * px + e[6] * py + e[10] * pz + e[14];
      lo = Math.min(lo, y - heightAt(x, z));
    }
    return lo;
  }

  /** 通常の遊泳視点（周りの 8 方向・足元より少し上）から、個体の中心か上の方が岩・地形に遮られずに見える方向の数 */
  private clearViews(px: number, py: number, pz: number, height: number, radius: number, rocks: PlacedRock[]): number {
    const targets = [py + height * 0.5, py + height * 0.85];
    let clear = 0;
    for (let k = 0; k < 8; k++) {
      const yaw = (k * Math.PI) / 4, cx = px + Math.sin(yaw) * radius, cz = pz + Math.cos(yaw) * radius;
      const cy = Math.min(Math.max(heightAt(cx, cz) + 0.7, py + 0.3), -1.0);
      let ok = false;
      for (const ty of targets) {
        let blocked = false;
        for (let s = 1; s <= 14 && !blocked; s++) {
          const t = s / 15 * 0.92, x = cx + (px - cx) * t, y = cy + (ty - cy) * t, z = cz + (pz - cz) * t;
          if (y < heightAt(x, z) - 0.05) { blocked = true; break; }
          for (const q of rocks) if (inRock(q.e, x, y, z)) { blocked = true; break; }
        }
        if (!blocked) { ok = true; break; }
      }
      if (ok) clear++;
    }
    return clear;
  }

  /**
   * 岩に埋まる・岩の陰に隠れる個体を、持ち上げる→岩から離す→出さない、の順に処理する（PR #260 の座らせる配置の続き）。
   * 条件：形の頂点の埋没が 1 割以下・遊泳視点 8 方向のうち 2 方向以上から見える。戻り値の d は位置の変化。
   */
  private keepVisible(samples: Float32Array, bb: THREE.Box3, it: ScatterItem, st: NonNullable<Flora['burialStats'][string]>, handled: boolean, fix: boolean): { kind: 'ok' | 'lifted' | 'moved' | 'removed'; item: ScatterItem; dx: number; dy: number; dz: number } {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    it.m.decompose(p, q, sc);
    const size = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, bb.max.y - bb.min.y) * Math.max(sc.x, sc.z);
    const height = Math.max(0.05, bb.max.y * sc.y), foot = Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) * Math.max(sc.x, sc.z);
    const vr = Math.min(Math.max(2, size * 1.5), 8);
    const rocks = this.rocksNear(p.x, p.z, vr + foot + 3);
    const same = { kind: 'ok' as const, item: it, dx: 0, dy: 0, dz: 0 };
    if (rocks.length) st.near++;
    const mk = (x: number, y: number, z: number, tilt: number) => {
      const q2 = q.clone();
      if (tilt > 0) {
        const nrm = normalAt(x, z, new THREE.Vector3());
        const upNow = new THREE.Vector3(0, 1, 0).applyQuaternion(q2);
        q2.premultiply(new THREE.Quaternion().setFromUnitVectors(upNow, new THREE.Vector3(0, 1, 0).lerp(nrm, tilt).normalize()));
      }
      return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q2, sc);
    };
    const views = (m: THREE.Matrix4) => this.clearViews(m.elements[12], m.elements[13], m.elements[14], height, vr, rocks);
    const b0 = this.buriedFrac(samples, it.m, rocks), v0 = views(it.m);
    if (b0 > 0.3) st.before.buried30++;
    if (b0 > 0.6) st.before.buried60++;
    if (v0 === 0) st.before.hidden++;
    const bad = b0 > 0.1 || v0 < 2;
    if (bad && !handled) st.before.unhandled++;
    if (!bad) return same;
    if (!fix) { if (b0 > 0.3) st.after.buried30++; if (v0 === 0) st.after.hidden++; return same; }
    const test = (m: THREE.Matrix4) => this.buriedFrac(samples, m, rocks) <= 0.1 && this.floatGap(samples, m) <= height * 0.1 + 0.04 && views(m) >= 2;
    // ① 持ち上げる：まず今の高さから少し、だめなら「中心の地面の高さ」に座らせ直す（斜面では上向きを面の向きへ傾ける）。
    //    置くときの「足元の最低点＋勾配ぶん埋める」は急な斜面で本体ごと地面に埋まる（調査：要確認事項 RR）ので、中心の地面を基準にする
    const g0 = heightAt(p.x, p.z) - 0.03 * Math.max(sc.x, sc.z);
    const tries: [number, number, number][] = [];
    for (const f of [0, 0.05, 0.1, 0.2, 0.35]) tries.push([p.y + height * f, 0, f]);
    for (const tilt of [0.25, 0.4]) for (const f of [0, 0.1, 0.2, 0.35]) { tries.push([g0 + height * f, tilt, f]); tries.push([p.y + height * f, tilt, f]); }
    for (const [y, tilt] of tries) {
      const m = mk(p.x, y, p.z, tilt);
      if (test(m)) { st.lifted++; return { kind: 'lifted', item: { m, c: it.c }, dx: 0, dy: y - p.y, dz: 0 }; }
    }
    // ② 見える位置へ移す（一番近い岩の中心から遠ざかる向き＋周りの 8 方向）。地面の高さに合わせて座らせ直す
    let ux = 1, uz = 0, bestD = Infinity;
    for (const r of rocks) { const d = Math.hypot(p.x - r.x, p.z - r.z); if (d < bestD) { bestD = d; ux = d > 1e-3 ? (p.x - r.x) / d : 1; uz = d > 1e-3 ? (p.z - r.z) / d : 0; } }
    const base = Math.atan2(uz, ux);
    for (const d of [0.4, 0.8, 1.3, 2, 3]) {
      for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
        const nx = p.x + Math.cos(base + da) * d, nz = p.z + Math.sin(base + da) * d;
        for (const f of [0, 0.1, 0.25]) {
          const ny = heightAt(nx, nz) + height * f;
          const m = mk(nx, ny, nz, 0.3);
          if (test(m)) { st.moved++; return { kind: 'moved', item: { m, c: it.c }, dx: nx - p.x, dy: ny - p.y, dz: nz - p.z }; }
        }
      }
    }
    // ③ 出さない
    st.removed++;
    return { kind: 'removed', item: it, dx: 0, dy: 0, dz: 0 };
  }

  /** 景色モデルの読み込みと差し替えが終わった（成功・失敗・対象なしのどれでも）。ダイブ開始の待ちが使う */
  modelsReady: Promise<void> = Promise.resolve();
  /** `?floraFar=1`：従来どおり遠景の簡易形へ落とす（負荷の比較用） */
  private floraFarUrl = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('floraFar');

  /**
   * 景色の GLB への差し替え。届くまで、差し替え対象のスロットの手続き生成の置き物は隠す（簡易な姿を見せて、見ている間に差し替わらないように。
   * 2026-12-14「視界に入るものはすべて高精細」）。失敗・対象外の置き物は、終わった時に手続き生成のまま出す。
   */
  loadModels(): Promise<void> {
    const hidden = floraModelsEnabled() ? this.slotted.filter((sl) => FLORA_MANIFEST_SLOTS.has(sl.slot)) : [];
    for (const sl of hidden) sl.set.group.visible = false;
    this.modelsReady = this.applyModels().catch((e) => console.warn('景色モデルの読み込みに失敗:', e)).finally(() => {
      for (const sl of hidden) sl.set.group.visible = true; // 差し替わった形は新しいセット（visible 済み）。残った手続き生成はここで出す
    });
    return this.modelsReady;
  }

  private async applyModels(): Promise<void> {
    const models = await loadFloraModels();
    if (!models.length) return;
    const _cp = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cs = new THREE.Vector3();
    const bySlot = new Map<string, typeof models>();
    for (const m of models) bySlot.set(m.slot, [...(bySlot.get(m.slot) ?? []), m]);
    for (const sl of this.slotted) {
      const vs = bySlot.get(sl.slot);
      if (!vs) continue;
      const made: ScatterSet[] = [];
      const fits = vs.map((v) => fitFloraGeometry(v, sl.geo));
      fits.forEach((f, vi) => {
        const g = f.geo.boundingBox!, pb = (sl.geo.boundingBox ?? (sl.geo.computeBoundingBox(), sl.geo.boundingBox))!;
        this.fitInfo[`${sl.slot}-${vi + 1}`] = { glb: [Math.max(-g.min.x, g.max.x), Math.max(-g.min.z, g.max.z), g.max.y - g.min.y].map((v) => +v.toFixed(2)), proc: [Math.max(-pb.min.x, pb.max.x), Math.max(-pb.min.z, pb.max.z), pb.max.y - pb.min.y].map((v) => +v.toFixed(2)) };
      });
      const foots = fits.map((f) => { const bb = f.geo.boundingBox!; return Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) * FLORA_FOOT; });
      // 岩との重なりを避けて個体ごとに（ずらす／出さない）を決める。形（variant）ごとの足元の大きさで測る
      const st = (this.overlapStats[sl.slot] ??= { n: 0, hit: 0, seated: 0, nudged: 0, removed: 0, byZone: {} });
      const perVariant: ScatterItem[][] = vs.map(() => []);
      const samples = fits.map((f) => sampleVerts(f.geo));
      const bst = (this.burialStats[sl.slot] ??= { n: 0, near: 0, before: { buried30: 0, buried60: 0, hidden: 0, unhandled: 0 }, after: { buried30: 0, hidden: 0 }, lifted: 0, moved: 0, removed: 0 });
      /** 最終の位置を決める：埋没・遮蔽の検査と処理（keepVisible）を通してから出す */
      const done = (vi: number, i: number, item: ScatterItem, handled: boolean): void => {
        bst.n++;
        const r = this.keepVisible(samples[vi], fits[vi].geo.boundingBox!, item, bst, handled, !floraFixOff);
        const col2 = sl.cols[i] ?? null;
        if (r.kind === 'removed') {
          if (col2) { col2.r = 0; col2.y1 = col2.y0 - 1; }
          this.dropHome(sl, i);
          return;
        }
        if (r.kind !== 'ok') {
          if (col2) { col2.x += r.dx; col2.z += r.dz; col2.y0 += r.dy; col2.y1 += r.dy; }
          this.moveHome(sl, i, r.dx, r.dy, r.dz);
        }
        perVariant[vi].push(r.item);
      };
      sl.items.forEach((it, i) => {
        const vi = i % vs.length;
        const col = sl.cols[i] ?? null;
        st.n++;
        it.m.decompose(_cp, _cq, _cs);
        // サンゴの大きさの上限（ウミウチワなど。棒が太く見えすぎないように。SlotStyle.scaleMax）
        const smax = FLORA_SLOTS[sl.slot].scaleMax;
        let capped = false;
        if (smax && Math.max(_cs.x, _cs.z) > smax) { const k = smax / Math.max(_cs.x, _cs.z); _cs.multiplyScalar(k); capped = true; }
        const rc = foots[vi] * Math.max(_cs.x, _cs.z);
        const near0 = this.rocksNear(_cp.x, _cp.z, rc);
        if (!near0.length) {
          done(vi, i, capped ? { m: new THREE.Matrix4().compose(_cp, _cq, _cs), c: it.c } : it, false);
          return;
        }
        st.hit++;
        const zn = zoneAt(_cp.x, _cp.z);
        st.byZone[zn] = (st.byZone[zn] ?? 0) + 1;
        // ① 座らせる：岩の表面の高さ・傾きに合わせて根元を接地面にそろえる（岩の中に半分沈まない）。足元の円の中心と周りの 4 点の高さの平均
        const sample: [number, number][] = [[_cp.x, _cp.z], [_cp.x + rc * 0.7, _cp.z], [_cp.x - rc * 0.7, _cp.z], [_cp.x, _cp.z + rc * 0.7], [_cp.x, _cp.z - rc * 0.7]];
        let sumY = 0, nUp = 1, cNy = 1;
        const nC = new THREE.Vector3(0, 1, 0);
        sample.forEach(([sx, sz], si) => {
          let ty = heightAt(sx, sz);
          for (const q of near0) {
            const y = rockSurface(q.e, sx, sz, _rn);
            if (y !== null && y > ty) { ty = y; if (si === 0) { nC.copy(_rn); cNy = _rn.y; } }
          }
          sumY += ty;
        });
        void nUp;
        const seatY = sumY / sample.length - (0.03 + 0.05 * Math.max(_cs.x, _cs.z));
        if (cNy >= FLORA_SEAT_MIN_NY && seatY > _cp.y - 0.5) {
          const dy = Math.max(0, seatY - _cp.y);
          const q2 = _cq.clone();
          if (cNy < 0.9) {
            // 傾きに合わせる：今の上向き→（上と岩の法線の中間）
            const upNow = new THREE.Vector3(0, 1, 0).applyQuaternion(q2);
            const target = new THREE.Vector3(0, 1, 0).lerp(nC, FLORA_SEAT_TILT).normalize();
            q2.premultiply(new THREE.Quaternion().setFromUnitVectors(upNow, target));
          }
          const m = new THREE.Matrix4().compose(new THREE.Vector3(_cp.x, _cp.y + dy, _cp.z), q2, _cs);
          if (col && dy > 0) { col.y0 += dy; col.y1 += dy; }
          this.moveHome(sl, i, 0, dy, 0);
          st.seated++;
          done(vi, i, { m, c: it.c }, true);
          return;
        }
        // ② 岩の側面が急（法線がほぼ水平）で座れない：従来どおり岩から離れる向きへずらし、遠すぎれば外す（PR #250）
        let x = _cp.x, z = _cp.z, moved = 0, hit = false;
        for (let k = 0; k < 4; k++) {
          const near = this.rocksNear(x, z, rc);
          let any = false;
          for (const q of near) {
            const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), need = rc + q.r;
            if (d >= need) continue;
            any = true; hit = true;
            const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0, push = need - d + 0.05;
            x += ux * push; z += uz * push; moved += push;
          }
          if (!any) break;
          if (k === 3) moved = Infinity;
        }
        if (moved > FLORA_NUDGE_MAX + rc * 0.5) {
          st.removed++;
          if (col) { col.r = 0; col.y1 = col.y0 - 1; }
          this.dropHome(sl, i);
          return;
        }
        if (hit) {
          st.nudged++;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x, _cp.y + heightAt(x, z) - heightAt(_cp.x, _cp.z), z), _cq, _cs);
          if (col) { col.x = x; col.z = z; }
          this.moveHome(sl, i, x - _cp.x, heightAt(x, z) - heightAt(_cp.x, _cp.z), z - _cp.z);
          done(vi, i, { m, c: it.c }, true);
        } else done(vi, i, capped ? { m: new THREE.Matrix4().compose(_cp, _cq, _cs), c: it.c } : it, true);
      });
      vs.forEach((v, vi) => {
        // 画像が色を持っているので、インスタンス色（手続き生成用の暗い掛け合わせ）は白へ寄せて弱める（FLORA_TINT）
        const items = perVariant[vi].map((it) => (it.c ? { m: it.m, c: new THREE.Color(1, 1, 1).lerp(it.c, FLORA_TINT) } : it));
        if (!items.length) return;
        const f = fits[vi];
        const set = new ScatterSet(f.geo, floraMaterial(v), items, Math.min(sl.view, FLORA_SLOTS[sl.slot].view ?? sl.view), sl.cell, undefined, undefined, f.far ?? undefined, this.floraFarUrl ? FLORA_SLOTS[sl.slot].farDist ?? sl.farDist : FLORA_LOD.glbFarDist);
        set.shadows = sl.set.shadows;
        made.push(set);
      });
      // 足元（surfaceAt）も、差し替えた形・最終の位置で登録し直す（手続き生成の形のままだと、底生の魚が見えているサンゴの中に埋まる・浮く）。軽い遠景用の形（なければ本体）で測る
      if (sl.cols.length) {
        removeSurfaceItemsByGeo(sl.geo);
        vs.forEach((_v, vi) => {
          const sg = fits[vi].far ?? fits[vi].geo;
          sg.computeBoundingBox();
          const bb = sg.boundingBox!;
          for (const it of perVariant[vi]) {
            it.m.decompose(_cp, _cq, _cs);
            addSurfaceItem(sg, it.m, _cp.x, _cp.z, Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) * Math.max(_cs.x, _cs.z), _cp.y + bb.max.y * _cs.y, fits[vi].geo);
          }
        });
      }
      if (!made.length) continue;
      const at = this.sets.indexOf(sl.set);
      if (at >= 0) this.sets.splice(at, 1, ...made); else this.sets.push(...made);
      this.group.remove(sl.set.group);
      sl.set.dispose();
      for (const s of made) this.group.add(s.group);
      sl.set = made[0];
      this.modelStatus.push(`${sl.slot}: ${vs.length} 形・${sl.items.length} 個（岩と重なった ${st.hit}：座らせた ${st.seated}・ずらした ${st.nudged}・除外 ${st.removed}）／埋没・遮蔽の検査：岩の近く ${bst.near}・持ち上げ ${bst.lifted}・移動 ${bst.moved}・除外 ${bst.removed}`);
    }
    this.dropRemovedHomes();
    this.onHomesSynced?.();
  }

  /** 個体 i の住みか点（と、あれば下の点）を動かす。GLB への差し替えで景色が動いたとき、魚の住みかも追従させる */
  private moveHome(sl: Flora['slotted'][number], i: number, dx: number, dy: number, dz: number): void {
    for (const h of [sl.homes?.[i], sl.homes2?.[i]]) if (h) { h.x += dx; h.y += dy; h.z += dz; this.movedHomes.add(h); }
  }
  /** 個体 i が出なくなった：住みか点を外す（loadModels の終わりに各リストから抜く） */
  private dropHome(sl: Flora['slotted'][number], i: number): void {
    for (const h of [sl.homes?.[i], sl.homes2?.[i]]) if (h) this.removedHomes.add(h);
  }
  /** loadModels の終わりに 1 回：外した住みか点を Homes の各リストから抜く（同じ配列のまま。Creatures の控えは onHomesSynced で作り直す） */
  private dropRemovedHomes(): void {
    if (!this.removedHomes.size) return;
    const H = this.homes as unknown as Record<string, unknown>;
    for (const k of Object.keys(H)) {
      const list = H[k];
      if (!Array.isArray(list)) continue;
      let w = 0;
      for (let r = 0; r < list.length; r++) if (!(list[r] instanceof THREE.Vector3 && this.removedHomes.has(list[r]))) list[w++] = list[r];
      list.length = w;
    }
    for (const h of this.removedHomes) this.homes.coralKind.delete(h);
  }
  /** loadModels が終わって住みか点が変わった（動いた・外れた）ときに呼ぶ。Game が Creatures.syncHomes をつなぐ */
  onHomesSynced: (() => void) | null = null;

  get instanceCount(): number {
    return this.sets.reduce((a, s) => a + s.count, 0);
  }
}
