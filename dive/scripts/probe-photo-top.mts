/**
 * 円盤型（PHOTO_TOP）の写真風モデルの姿勢を実ファイルで確かめる。依存パッケージなし。
 * Usage: node --experimental-strip-types scripts/probe-photo-top.mts
 * 確認：水平に寝ている（高さ＜翼幅の半分）／背が上（目が体の中央面より下に無い）／吻端 z=+0.5／
 * 面が裏返っていない／ヒラメの目は左（X＞0）・マガレイの目は右（X＜0）。hi・lo の両方を見る。
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePhotoGlb } from '../src/life/photoGlb.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/life/photoModels.ts'), 'utf8');
const ids = (name: string): string[] => {
  const body = src.slice(src.indexOf(`export const ${name}`)).split(']);')[0];
  return [...body.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
};
const TOP = ids('PHOTO_TOP'), MIRROR = new Set(ids('PHOTO_MIRROR'));
let failed = 0;
const check = (name: string, ok: boolean, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
check('PHOTO_TOP の種を読めた', TOP.length >= 16, String(TOP.length));

for (const id of TOP) for (const lv of ['', '_lo']) {
  const f = `${id}${lv}.glb`;
  const b = readFileSync(join(root, 'fish', f));
  const m = parsePhotoGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, { top: true, flip: true, mirror: MIRROR.has(id) });
  const n = m.aFin.length, p = m.position;
  const mn = [9, 9, 9], mx = [-9, -9, -9];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], p[i * 3 + c]); mx[c] = Math.max(mx[c], p[i * 3 + c]); }
  const w = mx[0] - mn[0], h = mx[1] - mn[1];
  check(`${f} 水平に寝ている`, h < w * 0.5, `翼幅 ${w.toFixed(2)} 高さ ${h.toFixed(2)}`);
  // エイは swim.length＝頭から尾の付け根までなので、尾を含む全長は 1 を超えない（短い）。吻端だけ +0.5 付近であることを見る
  check(`${f} 吻端が +0.5 付近・全長 1 以下`, Math.abs(mx[2] - 0.5) < 0.02 && mx[2] - mn[2] < 1.02, `${(mx[2] - mn[2]).toFixed(3)} / ${mx[2].toFixed(3)}`);
  const eyes = [...m.aFin.keys()].filter((i) => m.aFin[i] === 2);
  if (eyes.length) {
    const ey = eyes.reduce((s, i) => s + p[i * 3 + 1], 0) / eyes.length, ex = eyes.reduce((s, i) => s + p[i * 3], 0) / eyes.length;
    check(`${f} 目が背側（Y ≥ 0）`, ey >= -0.002, `Y ${ey.toFixed(3)}`);
    if (id === 'flounder') check(`${f} ヒラメの目は左（X＞0）`, ex > 0.01, `X ${ex.toFixed(3)}`);
    if (id === 'magarei') check(`${f} マガレイの目は右（X＜0）`, ex < -0.01, `X ${ex.toFixed(3)}`);
  }
  let agree = 0, total = 0;
  for (let t = 0; t < m.index.length; t += 3) {
    const [a, c, d] = [m.index[t], m.index[t + 1], m.index[t + 2]];
    if (m.aFin[a] !== 0) continue;
    const u = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]), v = [0, 1, 2].map((k) => p[d * 3 + k] - p[a * 3 + k]);
    const fn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const dot = [0, 1, 2].reduce((s, k) => s + fn[k] * (m.normal[a * 3 + k] + m.normal[c * 3 + k] + m.normal[d * 3 + k]), 0);
    if (dot !== 0) { total++; if (dot > 0) agree++; }
  }
  check(`${f} 面が裏返っていない`, total === 0 || agree / total > 0.95, `${agree}/${total}`);
}
process.exit(failed ? 1 : 0);
