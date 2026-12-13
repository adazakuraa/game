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

// 部位番号（10 番台）：`_FIN` を書き換えて、重みが aBend・aPulse・aFlap に入ることを確かめる（NONFISH-DESIGN §1.1）
{
  const b = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'fish', 'octopus.glb'));
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  const dv = new DataView(ab);
  const jl = dv.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 20, jl)));
  const acc = j.accessors[j.meshes[0].primitives[0].attributes._FIN], v = j.bufferViews[acc.bufferView];
  const at = 20 + jl + 8 + (v.byteOffset ?? 0) + (acc.byteOffset ?? 0), stride = v.byteStride ?? 12;
  for (let k = 0; k < acc.count; k++) { dv.setFloat32(at + k * stride, k % 3 === 0 ? 11 : k % 3 === 1 ? 12 : 13, true); dv.setFloat32(at + k * stride + 4, 0.5, true); }
  const m = parsePhotoGlb(ab);
  const cnt = (a?: Float32Array) => (a ? a.filter((x) => x > 0).length : -1);
  console.log('部位 11/12/13 → bend', cnt(m.aBendG), 'pulse', cnt(m.aPulseG), 'flap', cnt(m.aFlap), '（各 1/3 ずつ）');
}
