/**
 * (109) MF-0：魚のグループの割り当て表を、コード（species*.ts の体の grp と、sh() が付けたプラン名）から書き出す／検査する。
 * Usage（dive/ で）: npx tsx scripts/fish-groups-list.mts [--out=docs/ref/fish-groups.json] [--check]
 *   --out   グループごとの種の一覧（id・名前・下位プラン・体長）を JSON にする。probe-shapes・probe-123-judge・shot-species の --group／--plan／--rep と
 *           probe-fish-groups が読む（ブラウザの側ではプラン名が分からないため）。
 *   --check 設計（DESIGN-FISH-GROUPS §2 の表）の種数と合っているか・同じプランが 2 つのグループに入っていないか・
 *           専用の体（shark・cet・pin・eel）に grp が付いていないか・グループに入る体の grp とプランの対応が合っているかを検査（FAIL で終了コード 1）。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { SPECIES } from '../src/life/species.ts';
import { FISH_GROUPS, PLAN_GROUP, planOf, type FishGroupId } from '../src/life/fishGroups.ts';

const arg = (name: string, def = ''): string => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : def; };
// DESIGN-FISH-GROUPS §2 の表の「種」の列（合計 399）
const EXPECT: Record<FishGroupId, number> = { HA: 16, TA: 44, BE: 38, CH: 52, SZ: 31, KS: 35, HZ: 29, NZ: 19, KW: 13, AJ: 12, SB: 9, TM: 6, ME: 21, HN: 13, IW: 8, DT: 4, SN: 10, KO: 13, SK: 7, TR: 7, SH: 12 };

type Row = { id: string; name: string; plan: string; size: number };
const groups: Record<string, Row[]> = {};
const problems: string[] = [];
for (const d of SPECIES) {
  if (d.kind !== 'fish' || !d.fish) continue;
  const f = d.fish as any;
  const special = !!(f.shark || f.cet || f.pin || f.eel || f.odd);
  if (special) { if (f.grp) problems.push(`${d.id}: 専用の体なのに grp ${f.grp} が付いている`); continue; }
  if (!f.grp) continue;
  const plan = planOf(f) ?? '（個別）';
  if (plan !== '（個別）' && PLAN_GROUP[plan] !== f.grp) problems.push(`${d.id}: プラン ${plan} は ${PLAN_GROUP[plan] ?? '（グループ外）'} なのに grp は ${f.grp}`);
  (groups[f.grp] ??= []).push({ id: d.id, name: d.name, plan, size: d.size });
}
let total = 0;
for (const g of Object.keys(FISH_GROUPS) as FishGroupId[]) {
  const n = groups[g]?.length ?? 0;
  total += n;
  if (n !== EXPECT[g]) problems.push(`${g}（${FISH_GROUPS[g].label}）: ${n} 種（設計は ${EXPECT[g]} 種）`);
  const byPlan: Record<string, number> = {};
  for (const r of groups[g] ?? []) byPlan[r.plan] = (byPlan[r.plan] ?? 0) + 1;
  console.log(`${g}\t${n}\t${Object.entries(byPlan).map(([p, c]) => `${p}:${c}`).join(' ')}`);
}
// プランの空き（FISH_GROUPS に書いたのに使われていないプラン）
for (const [p, g] of Object.entries(PLAN_GROUP)) if (!(groups[g] ?? []).some((r) => r.plan === p)) problems.push(`プラン ${p}（${g}）を使う種がない`);
console.log(`合計 ${total} 種（設計は 399）`);
if (total !== 399) problems.push(`合計 ${total} 種（設計は 399）`);
const OUT = arg('out');
if (OUT) { mkdirSync(dirname(resolve(OUT)), { recursive: true }); writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), groups: Object.fromEntries(Object.entries(groups).map(([g, rows]) => [g, { label: FISH_GROUPS[g as FishGroupId].label, species: rows }])) }, null, 1) + '\n'); console.log(`wrote ${OUT}`); }
if (process.argv.includes('--check') || problems.length) { for (const p of problems) console.log(`FAIL  ${p}`); if (!problems.length) console.log('PASS  グループの割り当て（種数・プラン・専用の体の除外）'); process.exit(problems.length ? 1 : 0); }
