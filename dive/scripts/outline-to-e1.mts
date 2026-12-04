/**
 * (109) MF-F：E1 の `outline`（上下別の輪郭の点列）を、参照の輪郭（docs/ref/outline-groups.json）から自動で作る道具。
 * 設計：docs/DESIGN-FISH-GROUPS.md §3.3（拡張 E1）・§7.3 の「輪郭を合わせる手順」。判断は要確認事項 QA。
 *
 * Usage（dive/ で）:
 *   npx tsx scripts/outline-to-e1.mts <種の id> [--ref=<参照の id>] [--n=10] [--smooth=2] [--w] [--json]
 *     <種の id>   体の式（H・peak・nose・hump などの数値）を読む種。倍率は「参照の高さ ÷ この種の今の式の高さ」。
 *     --ref=      参照の輪郭の種（既定は <種の id>）。下位プランの既定の曲線を作るときは、プランの代表種の体で割った倍率を使う。
 *     --n=        点の数（既定 10。8〜12 が目安）。
 *     --smooth=   移動平均の半幅（既定 2＝5 点。手描きの輪郭の細かいゆれを落とす）。
 *     --w         真上の輪郭（参照の top）があれば半幅 w も作る（真横の参照だけの種は w を作れない）。
 *     --json      TypeScript の断片ではなく JSON で出す。
 *
 * 点列の作り方（要確認事項 QA）：
 *   1. 参照の prof（尾→頭の 41 列、胴の上 coreTop・胴の下 coreBottom、画像の高さを 1）を、尾びれの付け根 ped.x から吻端までを t = 0〜1 に取り直す
 *      （t = (x − ped.x) / (1 − ped.x)）。縦は「画像の高さ 1 ＝ 1/aspect 全長」を体長（ped.x〜1）で割って体長 = 1 の単位にする。
 *   2. 体の軸（y0）は、尾柄（t = 0.02〜0.12）の胴の上下の中点の平均。軸からの上・下の高さが参照の「背の高さ」「腹の高さ」。
 *   3. 今の式（`buildFish` の topAt・botAt。outline を付けない体）の背・腹の高さで割ると倍率になる。0.3〜3 に収める。
 *      両端（t < 0.04・t > 0.92）は式も参照も 0 に向かって比が不安定なので、内側の値を保つ。
 *   4. 手描きのゆれを移動平均でならし、Douglas–Peucker 風に「補間（pchip）との差が最も大きい点」を n 点になるまで足して間引く（両端は必ず含める）。
 * 出力の値は小数 2 桁。出した点列は、種ごとに参照の写真をなぞるのではなく「下位プランの既定の曲線」として 1 本にして使う（設計 §7.3）。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECIES } from '../src/life/species.ts';
import { fishEnvelope, fishTop, fishWidthEnvelope, pchip } from '../src/life/models.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string, d: string) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const id = args.find((a) => !a.startsWith('--'));
if (!id) { console.error('Usage: npx tsx scripts/outline-to-e1.mts <種の id> [--ref=<id>] [--n=10] [--smooth=2] [--w] [--json]'); process.exit(2); }
const refId = opt('ref', id), N = parseInt(opt('n', '10'), 10), SM = parseInt(opt('smooth', '2'), 10);

const refs = JSON.parse(readFileSync(resolve(HERE, '..', 'docs', 'ref', 'outline-groups.json'), 'utf8')).species as Record<string, any>;
const ref = refs[refId];
const def = SPECIES.find((s) => s.id === id);
if (!ref) { console.error(`参照の輪郭がない：${refId}（docs/ref/outline-groups.json）`); process.exit(1); }
if (!def?.fish) { console.error(`種がない、または体の指定がない：${id}`); process.exit(1); }
const shape = { ...def.fish, outline: undefined };

// ---- 参照 → 体長 = 1 の単位の背・腹の高さ（t = 0 尾柄 … 1 吻端）
const prof: number[][] = ref.prof;
const pedX: number = ref.ped?.x ?? 0.22;
const bodyLen = 1 - pedX;
const at = (x: number, k: number) => { const u = Math.min(prof.length - 1.0001, Math.max(0, x * (prof.length - 1))), i = Math.floor(u), f = u - i; return (1 - f) * prof[i][k] + f * prof[i + 1][k]; };
const M = 80;
const ts: number[] = [], top: number[] = [], bot: number[] = [];
const mid = (x: number) => (at(x, 2) + at(x, 3)) / 2;
let y0 = 0, c0 = 0;
for (let i = 0; i <= M; i++) { const t = i / M; if (t >= 0.02 && t <= 0.12) { y0 += mid(pedX + t * bodyLen); c0++; } }
y0 /= c0 || 1;
for (let i = 0; i <= M; i++) {
  const t = i / M, x = pedX + t * bodyLen;
  ts.push(t);
  top.push(Math.max(0, at(x, 2) - y0) / ref.aspect / bodyLen);
  bot.push(Math.max(0, y0 - at(x, 3)) / ref.aspect / bodyLen);
}

// ---- 今の式の背・腹の高さ
const env = fishEnvelope(shape), topK = fishTop(shape), wEnv = fishWidthEnvelope(shape);
const H = shape.H, W = shape.W, belly = shape.belly ?? 0.08;
const formulaTop = (t: number) => (H / 2) * env(t) * topK(t);
const formulaBot = (t: number) => (H / 2) * env(t) * (1 + 0.8 * belly);

const ratio = (num: number[], f: (t: number) => number): number[] => {
  const r = ts.map((t, i) => Math.min(3, Math.max(0.3, num[i] / Math.max(1e-4, f(t)))));
  const lo = r.findIndex((_, i) => ts[i] >= 0.04), hi = r.length - 1 - [...ts].reverse().findIndex((t) => t <= 0.92);
  for (let i = 0; i < lo; i++) r[i] = r[lo];
  for (let i = hi + 1; i < r.length; i++) r[i] = r[hi];
  return r.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - SM); j <= Math.min(M, i + SM); j++) { s += r[j]; c++; } return s / c; });
};

/** 補間との差が最も大きい点を足して n 点にする */
const decimate = (v: number[]): [number, number][] => {
  const pick = [0, M];
  const evalAt = (sel: number[]) => pchip(sel.sort((a, b) => a - b).map((i) => [ts[i], v[i]] as [number, number]));
  while (pick.length < N) {
    const f = evalAt([...pick]);
    let worst = -1, we = 1e-4;
    for (let i = 0; i <= M; i++) { if (pick.includes(i)) continue; const e = Math.abs(f(ts[i]) - v[i]); if (e > we) { we = e; worst = i; } }
    if (worst < 0) break;
    pick.push(worst);
  }
  return pick.sort((a, b) => a - b).map((i) => [Math.round(ts[i] * 100) / 100, Math.round(v[i] * 100) / 100] as [number, number]);
};

const out: { top: [number, number][]; bot: [number, number][]; w?: [number, number][] } = {
  top: decimate(ratio(top, formulaTop)),
  bot: decimate(ratio(bot, formulaBot)),
};

// ---- 半幅 w（真上の参照 top があるときだけ）
if (flag('w')) {
  const tp = ref.top;
  if (!tp?.prof) console.error(`  (w) ${refId} には真上の輪郭（top）がないので w は作れない`);
  else {
    // top.prof の [上, 下]：真上から見た左右の線（軸が中央）→ 半幅 = (上 − 下) / 2
    const half = ts.map((t) => { const x = (tp.pedX ?? pedX) + t * (1 - (tp.pedX ?? pedX)); const u = Math.min(tp.prof.length - 1.0001, Math.max(0, x * (tp.prof.length - 1))), i = Math.floor(u), f = u - i; const a = (1 - f) * (tp.prof[i][2] - tp.prof[i][3]) + f * (tp.prof[i + 1][2] - tp.prof[i + 1][3]); return Math.max(0, a) / 2 / (tp.aspect ?? ref.aspect) / (1 - (tp.pedX ?? pedX)); });
    out.w = decimate(ratio(half, (t) => (W / 2) * wEnv(t)));
  }
}

if (flag('json')) console.log(JSON.stringify(out));
else {
  const f = (a: [number, number][]) => `[${a.map(([t, k]) => `[${t}, ${k}]`).join(', ')}]`;
  console.log(`// ${id}（参照 ${refId}、n=${N}、smooth=${SM}）`);
  console.log(`outline: { top: ${f(out.top)}, bot: ${f(out.bot)}${out.w ? `, w: ${f(out.w)}` : ''} },`);
}
