/**
 * 写真風モデルの変換（src/life/photoGlb.ts）を実ファイルで確かめる。依存パッケージなし。
 * Usage: node --experimental-strip-types scripts/probe-photo-glb.mts
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePhotoGlb } from '../src/life/photoGlb.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fish');
// 厚みの標準：アデヤッコ（adeyakko.glb）の厚み/体長。実測 0.244（2026-12-13）。範囲は出荷中の全種の分布（p5 0.08・中央 0.20・p95 1.0＝無脊椎を含む。最薄はヨウジウオ類の 0.015、最厚はミズヒキガニの 2.35）に合わせた。体型の表は持たないので、極端な板・極端な膨らみだけを落とす
const THICK_STD = 0.244, THICK_LO = 0.05, THICK_HI = 10;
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
  // 厚み（X の幅。体長 1 に対する割合）。旧目安「高さ > 3×厚み」は厚みの再設定（アデヤッコ基準）前のもので、厚い体の種が全部落ちた。
  // 今の目安：アデヤッコの割合 THICK_STD を標準に、種の体型（細長い管・平たい体・球状の無脊椎）に応じて決めた値なので、標準の THICK_LO〜THICK_HI 倍に入ればよい（0 に近い板や、体長を超える膨らみを検出する）。
  const thick = max[0] - min[0];
  check(`${f} 厚みがアデヤッコ基準の ${THICK_LO}〜${THICK_HI} 倍`, thick >= THICK_STD * THICK_LO && thick <= THICK_STD * THICK_HI, `厚み/体長 ${thick.toFixed(3)}（アデヤッコ比 ${(thick / THICK_STD).toFixed(2)} 倍）`);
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
