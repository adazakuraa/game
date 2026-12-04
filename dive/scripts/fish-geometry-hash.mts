/**
 * (109) MF-0：魚の体のジオメトリの要約値（ハッシュ）と L0／L1 の三角形数・生成時間を、全種ぶん取る／前後で比べる道具。
 * 「見た目が変わっていないこと」の証明に使う（DESIGN-FISH-GROUPS §6.2。MF-0 と、拡張を足した手順は全種一致が合格）。
 *
 * Usage（dive/ で）:
 *   npx tsx scripts/fish-geometry-hash.mts --out=docs/ref/fish-groups-baseline.json          基準値を取る（変更前のコードで）
 *   npx tsx scripts/fish-geometry-hash.mts --compare=docs/ref/fish-groups-baseline.json      変更後のコードで基準値と比べる
 *   --only=KS,HA            比べる範囲を grp の記号で絞る（基準値に grp があるとき。MF-0 の基準値は変更前なので grp なし → 変更後の grp で絞る）
 *   --noeye                 目を作らずに測る（MF-E。eyes.ts の __NOEYE。変更前の木は同じ印を付けた版で取る）
 *   --ms-reps=3             生成時間を測る回数（中央値。既定 3）
 *
 * 作り方は creatures.ts の fishGeometries() の写し（L0：予算を超えたらひれの格子・輪の数を落とす／L1：rings 8・segs 12）。
 * creatures.ts はブラウザの部品を読み込むので node から使えないため。fishGeometries を変えたらここも合わせる。
 * 対象は kind 'fish' の全種（専用の体 shark・cet・pin・eel も同じ分岐で作る）。写真テクスチャの種も、プランの体（buildFish）で測る。
 * 要約値は、頂点の属性（位置・法線・UV・そのほか全部。名前順）と index、画像の範囲（FishLayout）の SHA-1 の先頭 16 桁。
 * 生成時間は node（V8）での値で、ブラウザ（SwiftShader の VM）の値とは違う。基準値との比較は参考（WARN）で、合否には使わない。
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type * as THREE from 'three';
import { SPECIES } from '../src/life/species.ts';
import type { SpeciesDef } from '../src/life/species.ts';
import { buildFish } from '../src/life/models.ts';
import { buildCetacean, buildPinniped } from '../src/life/mammals.ts';
import { buildShark } from '../src/life/sharks.ts';
import { buildEel } from '../src/life/eels.ts';
import { buildOdd } from '../src/life/oddfish.ts';
import { swimModeOf } from '../src/life/swim.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name: string, def = ''): string => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : def; };
const NOEYE = process.argv.includes('--noeye'); // 目を作らずに測る（MF-E：目以外のジオメトリが前後で同じことの確認。変更前の木にも同じ印を付けた版で基準値を取る）
if (NOEYE) (globalThis as { __NOEYE?: boolean }).__NOEYE = true;
const OUT = arg('out');
const COMPARE = arg('compare');
const ONLY = arg('only') ? new Set(arg('only').split(',')) : null;
const REPS = parseInt(arg('ms-reps', '3'), 10);

// creatures.ts の FISH_TRIS・fishV2 と同じ値（写し）
const FISH_TRIS = { smallSize: 0.4, small: 1500, large: 2500, l1: 400 };
const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

type Layout = unknown;
function fishGeometries(def: SpeciesDef): { geo: THREE.BufferGeometry; geo1: THREE.BufferGeometry; layout: Layout } {
  const f = def.fish!;
  if (f.cet || f.pin) {
    const mk = (d: 0 | 1, fixed?: any) => (f.cet ? buildCetacean(f.cet, f, d, fixed) : buildPinniped(f.pin!, f, d, fixed));
    const a = mk(0);
    return { geo: a.geo, geo1: mk(1, a.layout).geo, layout: a.layout };
  }
  if (f.shark) {
    const a = buildShark(f.shark, f, 0);
    return { geo: a.geo, geo1: buildShark(f.shark, f, 1, a.layout).geo, layout: a.layout };
  }
  if (f.odd) {
    const a = buildOdd(f.odd, f, 0);
    return { geo: a.geo, geo1: buildOdd(f.odd, f, 1, a.layout).geo, layout: a.layout };
  }
  if (f.eel) {
    const a = buildEel(f.eel, f, 0);
    return { geo: a.geo, geo1: buildEel(f.eel, f, 1, a.layout).geo, layout: a.layout };
  }
  const v2 = !!swimModeOf(def);
  const small = def.size < FISH_TRIS.smallSize;
  const limit = small ? FISH_TRIS.small : FISH_TRIS.large;
  let out: { geo: THREE.BufferGeometry; layout: Layout } | null = null;
  if (v2) {
    const rings = Math.max(f.rings ?? 0, small ? 16 : 18);
    const segs0 = Math.max(f.segs ?? 0, small ? 28 : 32);
    const steps: [number, number][] = [[0, 1], [2, 1], [4, 1], [4, 0.8], [6, 0.8], [6, 0.65], [8, 0.65], [10, 0.5], [12, 0.5]];
    for (let k = 0; k < steps.length && !out; k++) {
      const [ds, finK] = steps[k];
      const r = buildFish({ ...f, rings, segs: Math.max(16, segs0 - ds) }, { v2, finK, small });
      if (triCount(r.geo) <= limit || k === steps.length - 1) out = r;
      else r.geo.dispose();
    }
  } else {
    const old = def.size < 0.3;
    out = buildFish({ ...f, rings: f.rings ?? (old ? 8 : 12), segs: f.segs ?? (old ? 12 : 18) }, { v2, small });
  }
  let geo1: THREE.BufferGeometry | null = null;
  for (const finK of [1, 0.6, 0.3]) {
    const r = buildFish({ ...f, rings: 8, segs: 12 }, { v2, detail: 1, finK });
    if (triCount(r.geo) <= FISH_TRIS.l1 || finK === 0.3) { geo1 = r.geo; break; }
    r.geo.dispose();
  }
  return { geo: out!.geo, geo1: geo1!, layout: out!.layout };
}

function hashGeo(g: THREE.BufferGeometry): string {
  const h = createHash('sha1');
  for (const name of Object.keys(g.attributes).sort()) {
    const a = g.attributes[name] as THREE.BufferAttribute;
    h.update(`${name}:${a.itemSize}:${a.count};`);
    h.update(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength));
  }
  if (g.index) h.update(Buffer.from(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength));
  return h.digest('hex').slice(0, 16);
}
/** 画像の範囲（FishLayout）の要約：JSON（関数は落ちる）＋ env・top・mid を 41 点で標本化した値。体の記号 grp は体の形ではないので除く */
function hashLayout(l: any): string {
  const samp = (fn?: (t: number) => number) => (fn ? Array.from({ length: 41 }, (_, i) => +fn(i / 40).toFixed(9)) : null);
  // (MF-2) shape（体の指定そのもの）は除く：同じ形でも欄の有無・順が変わるだけで差が出るため。形は頂点・env・top・mid・ひれの跡で比べる。欄の順は見た目と無関係（グループの既定を先に広げると欄の並びが変わる）なので、キーを並べ替えてから要約する
  const sortKeys = (v: any): any => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v);
  const json = JSON.stringify(l, (k, v) => (k === 'grp' || k === 'eye' || k === 'shape' ? undefined : sortKeys(v)));
  return createHash('sha1').update(json).update(JSON.stringify([samp(l.env), samp(l.top), samp(l.mid)])).digest('hex').slice(0, 16);
}

type Rec = { name: string; size: number; special: string; grp: string | null; tri0: number; tri1: number; h0: string; h1: string; lay: string; ms: number };
const fishDefs = SPECIES.filter((d) => d.kind === 'fish' && d.fish);
const specialOf = (d: SpeciesDef) => { const f = d.fish as any; return f.shark ? 'shark' : f.cet ? 'cet' : f.pin ? 'pin' : f.eel ? 'eel' : f.odd ? 'odd' : ''; };

// 1 回目：要約値・三角形数
const rec: Record<string, Rec> = {};
for (const d of fishDefs) {
  const r = fishGeometries(d);
  rec[d.id] = { name: d.name, size: d.size, special: specialOf(d), grp: ((d.fish as any).grp as string) ?? null, tri0: triCount(r.geo), tri1: triCount(r.geo1), h0: hashGeo(r.geo), h1: hashGeo(r.geo1), lay: hashLayout(r.layout), ms: 0 };
  r.geo.dispose(); r.geo1.dispose();
}
// 2 回目以降：生成時間（暖機のあと REPS 回の中央値）
for (const d of fishDefs) {
  const ts: number[] = [];
  for (let i = 0; i < REPS; i++) { const t0 = performance.now(); const r = fishGeometries(d); ts.push(performance.now() - t0); r.geo.dispose(); r.geo1.dispose(); }
  ts.sort((a, b) => a - b);
  rec[d.id].ms = +ts[Math.floor(ts.length / 2)].toFixed(2);
}

const result = { generated: new Date().toISOString().slice(0, 10), species: rec };
if (OUT) { mkdirSync(dirname(resolve(OUT)), { recursive: true }); writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n'); console.log(`wrote ${OUT}（fish ${fishDefs.length} 種）`); }

let failed = 0;
if (COMPARE) {
  const base = JSON.parse(readFileSync(COMPARE, 'utf8')).species as Record<string, Rec>;
  const ids = new Set([...Object.keys(base), ...Object.keys(rec)]);
  let same = 0, total = 0, slower = 0;
  for (const id of ids) {
    const a = base[id], b = rec[id];
    if (ONLY && !(b?.grp && ONLY.has(b.grp))) continue;
    total++;
    if (!a || !b) { failed++; console.log(`FAIL  ${id}: ${!a ? '基準値にない（新しい種）' : '今の体がない（消えた種）'}`); continue; }
    const diff = ['tri0', 'tri1', 'h0', 'h1', 'lay'].filter((k) => (a as any)[k] !== (b as any)[k]);
    if (diff.length) { failed++; console.log(`FAIL  ${id}（${b.name}）: ${diff.map((k) => `${k} ${(a as any)[k]} → ${(b as any)[k]}`).join(' / ')}`); } else same++;
    if (b.ms > a.ms * 2 + 2) { slower++; console.log(`WARN  ${id}: 生成時間 ${a.ms}ms → ${b.ms}ms（node での参考値。合否には使わない）`); }
  }
  console.log(`${failed ? 'FAIL' : 'PASS'}  ジオメトリの要約値（頂点の全属性・index・画像の範囲）・三角形数が基準値と一致：${same}／${total} 種${slower ? `（生成時間 WARN ${slower}）` : ''}`);
}
// 集計（常に表示）
const grouped = Object.values(rec).filter((r) => r.grp);
const over = Object.entries(rec).filter(([, r]) => !r.special && r.tri0 > (r.size < FISH_TRIS.smallSize ? FISH_TRIS.small : r.size < 1.5 ? FISH_TRIS.large : 4500));
console.log(`fish ${fishDefs.length} 種（専用の体 ${Object.values(rec).filter((r) => r.special).length}）／grp 付き ${grouped.length}／L0 が体長の段の上限を超えている種 ${over.length}（基準値。変更前を超えないことが条件）`);
process.exit(failed ? 1 : 0);
