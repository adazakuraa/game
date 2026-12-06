/**
 * 写真風モデルの変換（src/life/photoGlb.ts）を実ファイルで確かめる。依存パッケージなし。
 * Usage: node --experimental-strip-types scripts/probe-photo-glb.mts
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePhotoGlb } from '../src/life/photoGlb.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fish');
let failed = 0;
const check = (name: string, ok: boolean, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

for (const f of readdirSync(dir).filter((x) => x.endsWith('.glb')).sort()) {
  const b = readFileSync(join(dir, f));
  const m = parsePhotoGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  const n = m.aFin.length;
  const min = [9, 9, 9], max = [-9, -9, -9];
  for (let i = 0; i < n * 3; i++) { min[i % 3] = Math.min(min[i % 3], m.position[i]); max[i % 3] = Math.max(max[i % 3], m.position[i]); }
  check(`${f} 吻端が z=+0.5`, Math.abs(max[2] - 0.5) < 0.01, max[2].toFixed(4));
  check(`${f} 体長 1`, Math.abs(max[2] - min[2] - 1) < 0.01, (max[2] - min[2]).toFixed(4));
  check(`${f} 上下に長く左右に薄い（背が +Y の座標系）`, max[1] - min[1] > 3 * (max[0] - min[0]), `高さ ${(max[1] - min[1]).toFixed(3)} 厚み ${(max[0] - min[0]).toFixed(3)}`);
  const eyes = [...m.aFin.keys()].filter((i) => m.aFin[i] === 2);
  check(`${f} 目が頭側`, eyes.length > 0 && eyes.every((i) => m.position[i * 3 + 2] > 0.25), `${eyes.length} 頂点`);
  // 面の向き（頂点の順）と法線がそろっている（変換で裏返っていない）
  let agree = 0, total = 0;
  const p = m.position, nr = m.normal;
  for (let t = 0; t < m.index.length; t += 3) {
    const [a, c, d] = [m.index[t], m.index[t + 1], m.index[t + 2]];
    if (m.aFin[a] !== 0) continue;
    const u = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]), v = [0, 1, 2].map((k) => p[d * 3 + k] - p[a * 3 + k]);
    const fn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const dot = [0, 1, 2].reduce((s, k) => s + fn[k] * (nr[a * 3 + k] + nr[c * 3 + k] + nr[d * 3 + k]), 0);
    if (dot !== 0) { total++; if (dot > 0) agree++; }
  }
  check(`${f} 体の面が裏返っていない`, agree / total > 0.95, `${agree}/${total}`);
  console.log(`      三角形 ${m.index.length / 3}、胸びれの頂点 ${[...m.aFlap].filter((x) => x !== 0).length}、ヒンジ ${m.piv ? "あり" : "なし"}、画像 ${m.imageType}`);
}
for (const [name, bytes] of [['空のファイル', new Uint8Array(0)], ['GLB でない中身', new TextEncoder().encode('not a glb, just some text')]] as const) {
  let threw = false;
  try { parsePhotoGlb(bytes.slice().buffer); } catch { threw = true; }
  check(`${name}は例外になる`, threw);
}
process.exit(failed ? 1 : 0);
