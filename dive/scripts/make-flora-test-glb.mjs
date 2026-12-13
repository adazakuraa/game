// 景色 GLB の受け入れ確認用の仮モデルを作る（工場のサンプルが届く前の動作確認用。dive/flora/ には置かない）。
// Usage: node scripts/make-flora-test-glb.mjs <出力ディレクトリ>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const out = process.argv[2];
if (!out) { console.error('出力ディレクトリを指定してください'); process.exit(1); }
mkdirSync(out, { recursive: true });

const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function png(w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 4 + 1) + 1 + x * 4; const c = px(x, y); raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = c[3] ?? 255; }
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function glb(P, N, U, I, img, sway) {
  const parts = []; const views = []; const acc = []; let off = 0;
  const add = (buf, target) => { const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) }); parts.push(buf); off += buf.length; return views.length - 1; };
  const f32 = (a) => Buffer.from(new Float32Array(a).buffer);
  const attrs = {};
  const mk = (name, a, type, comps) => { const bv = add(f32(a), 34962); acc.push({ bufferView: bv, componentType: 5126, count: a.length / comps, type, ...(name === 'POSITION' ? { min: [0, 1, 2].map((k) => Math.min(...a.filter((_, i) => i % 3 === k))), max: [0, 1, 2].map((k) => Math.max(...a.filter((_, i) => i % 3 === k))) } : {}) }); attrs[name] = acc.length - 1; };
  mk('POSITION', P, 'VEC3', 3); mk('NORMAL', N, 'VEC3', 3); mk('TEXCOORD_0', U, 'VEC2', 2);
  if (sway) mk('_SWAY', sway, 'SCALAR', 1);
  const ib = add(Buffer.from(new Uint16Array(I).buffer), 34963);
  acc.push({ bufferView: ib, componentType: 5123, count: I.length, type: 'SCALAR' });
  const iv = add(img);
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: attrs, indices: acc.length - 1 }] }], accessors: acc, bufferViews: views,
    images: [{ bufferView: iv, mimeType: 'image/png' }], textures: [{ source: 0 }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], buffers: [{ byteLength: 0 }] };
  json.meshes[0].primitives[0].material = 0;
  let bin = Buffer.concat(parts); const pad = (4 - (bin.length % 4)) % 4; bin = Buffer.concat([bin, Buffer.alloc(pad)]);
  json.buffers[0].byteLength = bin.length;
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const c1 = Buffer.alloc(8); c1.writeUInt32LE(js.length, 0); c1.writeUInt32LE(0x4e4f534a, 4);
  const c2 = Buffer.alloc(8); c2.writeUInt32LE(bin.length, 0); c2.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, c1, js, c2, bin]);
}

/** 縦に長い帯（ケルプ）：幅 w・高さ h・分割 n（根元 Y=0、重みは高さに比例） */
function strip(w, h, n) {
  const P = [], N = [], U = [], I = [], S = [];
  for (let i = 0; i <= n; i++) { const y = (i / n) * h; for (const x of [-w / 2, w / 2]) { P.push(x, y, 0); N.push(0, 0, 1); U.push(x < 0 ? 0 : 1, 1 - i / n); S.push(i / n); } }
  for (let i = 0; i < n; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return { P, N, U, I, S };
}
/** 半球（ドーム）：半径 r・高さ k·r */
function dome(r, k, seg) {
  const P = [], N = [], U = [], I = [];
  for (let j = 0; j <= seg / 2; j++) { const t = (j / (seg / 2)) * (Math.PI / 2); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; P.push(Math.cos(a) * Math.cos(t) * r, Math.sin(t) * r * k, Math.sin(a) * Math.cos(t) * r); N.push(Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)); U.push(i / seg, j / (seg / 2)); } }
  for (let j = 0; j < seg / 2; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  return { P, N, U, I };
}
const tex = (c1, c2) => png(64, 64, (x, y) => ((x >> 3) + (y >> 3)) & 1 ? c1 : c2);
const w = (name, g, t) => writeFileSync(join(out, name), glb(g.P, g.N, g.U, g.I, t, g.S));
const kelp = strip(0.5, 1, 14);
w('kelp-giant.glb', kelp, tex([200, 160, 40], [120, 140, 40]));
w('kelp-giant_far.glb', strip(0.5, 1, 3), tex([200, 160, 40], [120, 140, 40]));
w('carpet-bush.glb', dome(0.5, 0.8, 12), tex([240, 120, 160], [250, 190, 200]));
w('carpet-bush_far.glb', dome(0.5, 0.8, 6), tex([240, 120, 160], [250, 190, 200]));
w('carpet-bush_v2.glb', dome(0.5, 1.1, 12), tex([120, 200, 240], [200, 240, 250]));
w('anemone.glb', dome(0.5, 0.6, 14), tex([220, 80, 200], [250, 200, 100]));
console.log('wrote test GLBs to', out);
