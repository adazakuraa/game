// 魚以外の動きの重みの推定（photoMotion.ts）を実 GLB で確かめる。Usage: npx tsx scripts/probe-photo-motion.mts
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { parsePhotoGlb } from '../src/life/photoGlb.ts';
import { deriveMotion } from '../src/life/photoMotion.ts';
const cases: [string, string, boolean][] = [['akakurage','jelly',false],['stingray','ray',true],['akaumigame','turtle',false],['octopus','octopus',false],['dumbo','dumbo',false]];
for (const [id, kind, top] of cases) {
  const b = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "fish", id + ".glb"));
  const m = parsePhotoGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, top ? { top } : {});
  const mo = deriveMotion(kind, m.position, m.aFin);
  const st = (a: Float32Array) => { let nz = 0, mx = 0; for (const v of a) { if (v > 0.01) nz++; mx = Math.max(mx, v); } return `${nz}/${a.length} max ${mx.toFixed(2)}`; };
  console.log(id, 'flap', st(mo.aFlap), 'pulse', st(mo.aPulse), 'bend', st(mo.aBend));
}
