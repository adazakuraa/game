// dive/flora/ の GLB（景色側：サンゴ・海藻など）を検査して src/world/floraManifest.gen.ts を作る。
// 構造がおかしいものがあれば目録を書かずに終了コード 1 で止める。容量・三角形の目安を超えたものは警告だけ（サンプル期間）。
// ファイル名：<スロット>.glb（標準）、<スロット>_far.glb（遠景・任意）、<スロット>_v2.glb / _v2_far.glb …（形の追加）。
// Usage: node scripts/gen-flora-manifest.mjs [floraDir] [out.ts]
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2] ?? join(root, 'flora');
const out = process.argv[3] ?? join(root, 'src', 'world', 'floraManifest.gen.ts');

// 目安（警告だけ）
const GUIDE = { std: { bytes: 120 * 1024, tris: 2500 }, far: { bytes: 60 * 1024, tris: 600 } };

function inspect(file, kind) {
  const b = readFileSync(file);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('GLB ではない');
  const jl = dv.getUint32(12, true);
  const j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  if (j.meshes?.length !== 1 || j.meshes[0].primitives?.length !== 1) throw new Error('メッシュは 1 つだけにする');
  const node = (j.nodes ?? []).find((n) => n.mesh === 0);
  if (!node) throw new Error('メッシュのノードがない');
  if (node.matrix || node.translation || node.rotation || node.scale) throw new Error('ノードの変形は焼き込んでおく');
  const p = j.meshes[0].primitives[0];
  for (const a of ['POSITION', 'NORMAL', 'TEXCOORD_0']) if (p.attributes[a] === undefined) throw new Error(`${a} がない`);
  if (p.indices === undefined) throw new Error('index がない');
  if (j.images?.length !== 1 || j.images[0].bufferView === undefined) throw new Error('画像は 1 枚を埋め込む');
  const tris = j.accessors[p.indices].count / 3;
  const warn = [];
  if (b.length > GUIDE[kind].bytes) warn.push(`容量 ${(b.length / 1024).toFixed(0)}KB が目安 ${GUIDE[kind].bytes / 1024}KB を超える`);
  if (tris > GUIDE[kind].tris) warn.push(`三角形 ${tris} が目安 ${GUIDE[kind].tris} を超える`);
  return { bytes: b.length, tris, data: b, warn, sway: p.attributes._SWAY !== undefined };
}

const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.glb')).sort() : [];
const errors = [];
const rows = [];
const re = /^([a-z0-9-]+?)(?:_v(\d+))?(_far)?\.glb$/;
const groups = new Map();
for (const f of files) {
  const m = re.exec(f);
  if (!m) { errors.push(`${f}: ファイル名が <スロット>[_v2][_far].glb の形でない`); continue; }
  const key = `${m[1]}|${m[2] ?? 1}`;
  const g = groups.get(key) ?? { slot: m[1], v: Number(m[2] ?? 1) };
  g[m[3] ? 'far' : 'std'] = f;
  groups.set(key, g);
}
for (const g of groups.values()) {
  const name = `${g.slot}${g.v > 1 ? '_v' + g.v : ''}`;
  try {
    if (!g.std) throw new Error('標準版（遠景だけではなく）がない');
    const std = inspect(join(dir, g.std), 'std');
    const far = g.far ? inspect(join(dir, g.far), 'far') : null;
    for (const w of [...std.warn.map((x) => '標準：' + x), ...(far?.warn ?? []).map((x) => '遠景：' + x)]) console.warn(`警告 ${name}: ${w}`);
    const v = createHash('sha256').update(std.data).update(far?.data ?? '').digest('hex').slice(0, 8);
    const fm = (l) => (l ? `{ bytes: ${l.bytes}, tris: ${l.tris} }` : 'null');
    rows.push(`  { slot: '${g.slot}', variant: ${g.v}, v: '${v}', std: ${fm(std)}, far: ${fm(far)}, sway: ${std.sway} },`);
  } catch (e) {
    errors.push(`${name}: ${e.message}`);
  }
}
if (errors.length) {
  console.error('景色モデルの検査に失敗しました：\n' + errors.join('\n'));
  process.exit(1);
}
writeFileSync(out, `// 自動生成：scripts/gen-flora-manifest.mjs（手で編集しない）
export type FloraFile = { bytes: number; tris: number };
export type FloraEntry = { slot: string; variant: number; v: string; std: FloraFile; far: FloraFile | null; sway: boolean };
export const FLORA_MANIFEST: FloraEntry[] = [
${rows.join('\n')}
];
`);
console.log(`flora manifest: ${rows.length} 形`);
