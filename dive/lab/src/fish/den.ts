// 穴にすむ魚の住みか：岩の割れ目（ウツボ・アナゴ）と、砂の巣穴（チンアナゴ）。
// 岩は魚の頭の向き（+Z）に穴の開いた塊で、周りに転石を寄せる。穴の中は暗いくぼみ（aCover.z）にする。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boulderGeo, mergeGeoms, rockMaterial } from '../world/rockkit';
import { fbm3 } from '../world/noise';

const mats: Record<string, THREE.MeshStandardMaterial> = {};
const attrs = (g: THREE.BufferGeometry, cover: (i: number) => number[], sand: number) => {
  const n = g.attributes.position.count, c = new Float32Array(n * 4), s = new Float32Array(n).fill(sand);
  for (let i = 0; i < n; i++) c.set(cover(i), i * 4);
  g.setAttribute('aCover', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('aSand', new THREE.Float32BufferAttribute(s, 1));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
};

/** 原点＝穴の口の中心、+Z＝魚が顔を出す向き。r＝穴の半径、R＝岩の半径、down＝口から床までの高さ（m） */
export function denProp(rock: boolean, r: number, R: number, down: number, seed: number): THREE.Mesh {
  const mat = (mats[rock ? 'r' : 's'] ??= rockMaterial(rock ? 'rocky' : 'wall'));
  if (!rock) mat.color.setRGB(1.7, 1.66, 1.62); // 周りの白い砂に合わせる
  let g: THREE.BufferGeometry;
  if (!rock) { // 砂の巣穴：低い盛り上がりと、真ん中のくぼみ
    const pts: number[] = [], idx: number[] = [], NR = 12, NA = 28;
    for (let i = 0; i <= NR; i++) for (let k = 0; k < NA; k++) {
      const q = (i / NR) * R, a = (k / NA) * Math.PI * 2, y = q < r ? -r * 2.2 * (1 - (q / r) ** 2) : r * 0.7 * Math.exp(-(((q - r * 1.6) / (R * 0.35)) ** 2)) - (i === NR ? r * 0.6 : 0);
      pts.push(Math.cos(a) * q, y + fbm3(Math.cos(a) * q / R * 3, seed, Math.sin(a) * q / R * 3) * r * 0.25, Math.sin(a) * q);
    }
    for (let i = 0; i < NR; i++) for (let k = 0; k < NA; k++) { const a = i * NA + k, b = i * NA + ((k + 1) % NA); idx.push(a, b, a + NA, b, b + NA, a + NA); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(idx); g.computeVertexNormals();
    attrs(g, (i) => [0, 0, i < NA * 3 ? 1.5 : 0, 0.8], 1);
  } else {
    g = mergeVertices(new THREE.IcosahedronGeometry(1, 28).deleteAttribute('normal').deleteAttribute('uv'));
    const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), cav: number[] = [];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = fbm3(v.x * 1.4 + seed, v.y * 1.4, v.z * 1.4 + seed * 0.7) - 0.5, m = fbm3(v.x * 5 + seed, v.y * 5, v.z * 5) - 0.5;
      const ax = v.x, ay = v.y, f = 1 + n * 0.55 + m * 0.14;
      v.multiplyScalar(R * f); v.y *= 0.86;
      let c = 0;
      if (v.z > 0) { // 穴：軸の近くを奥へ押し込む。口の縁は少しいびつ
        const an = Math.atan2(ay, ax), rr = r * (1 + 0.22 * Math.sin(an * 2 + seed) + 0.12 * Math.sin(an * 5 + seed * 2)), q = Math.hypot(v.x, v.y) / rr;
        c = 1 - THREE.MathUtils.smoothstep(q, 0.85, 1.5);
        v.z = v.z * (1 - c) + (R * 0.98 + (0.5 - Math.min(1, q)) * r * 0.2) * c * (1 - THREE.MathUtils.smoothstep(1.25 - q, 0, 0.45)) + (-R * 0.1) * c * THREE.MathUtils.smoothstep(1.25 - q, 0, 0.45);
      }
      cav.push(c); p.setXYZ(i, v.x, v.y, v.z - R);
    }
    g.computeVertexNormals();
    attrs(g, (i) => [0.25 * (1 - cav[i]), 0.35 * (1 - cav[i]), 1.55 * cav[i], 0.35], 0);
    const parts = [g];
    const B = (x: number, y: number, z: number, q: number, k: number) => { const b = boulderGeo({ x, y, z, rx: q, ry: q * 0.8, rz: q, yaw: k * 1.7 + seed, seed: seed * 13 + k, angular: 0.7, tone: 0.35, det: 5 }, null, null); parts.push(b); };
    B(-R * 1.0, -down + R * 0.3, -R * 0.6, R * 0.62, 1); B(R * 1.05, -down + R * 0.25, -R * 0.75, R * 0.55, 2); B(R * 0.3, R * 0.42, -R * 1.3, R * 0.62, 3);
    if (down > R * 0.5) B(-R * 0.1, -down + R * 0.15, -R * 0.9, R * 0.85, 4);
    for (const q of parts) if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
    g = mergeGeoms(parts);
  }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false;
  return m;
}
