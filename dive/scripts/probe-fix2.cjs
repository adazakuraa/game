/**
 * 修正バッチ2 F13: F1〜F12 の確認項目をまとめて流す。各手順のプローブを 1 本ずつ前面で実行し、
 * PASS/FAIL 行を数えて一覧にする（終了コード 0＝全部 PASS）。
 * Usage: node scripts/probe-fix2.cjs [dist/artifact.html] [--only f1,f4]   (PROBE_CHROME=<chromium binary>)
 * 個々のプローブは scripts/probe-fix2-*.cjs。項目番号との対応は下の表。
 */
const { spawnSync } = require('child_process');
const path = require('path');
const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args.splice(onlyIdx, 2)[1].split(',') : null;
const artifact = args[0] || path.join(__dirname, '..', 'dist', 'artifact.html');

const PROBES = [
  ['f1', 'probe-fix2-f1.cjs', '(1)(5)(6)(8)(9)(12)(13)(19)(21)(25)(27)(33)(34) 設定画面・エア警告・窒素酔い・文言'],
  ['f1b', 'probe-fix2-f1b.cjs', '(41)〜(44) ボタン基準・一時停止・枠・左上表示'],
  ['f2', 'probe-fix2-f2.cjs', '(11)(14)(31) 浮き・錨・スティック'],
  ['f3', 'probe-fix2-f3.cjs', '(15)(23)(28)(38)(39) ボート画面・ショップ・しおさい亭'],
  ['f3b', 'probe-fix2-f3b.cjs', '(45)(47) 撮影カード・水面'],
  ['f4', 'probe-fix2-f4.cjs', '(7)前半・(16) 吹き出し・編集長'],
  ['f5', 'probe-fix2-f5.cjs', '(7)後半 機能解放・新アイテムのチュートリアル'],
  ['f6', 'probe-fix2-f6.cjs', '(24) 解放順・強力ライト・海図'],
  ['f6-ui', 'probe-fix2-f6-ui.cjs', '(24) 海図とゲートの UI'],
  ['f6-encounters', 'probe-fix2-f6-encounters.cjs', '(24) ゲート先の生き物'],
  ['f7', 'probe-fix2-f7.cjs', '(10)(17)(26)(29)(35)(36)(37)(40) 時間・移動演出・ウニ漁'],
  ['f7-count', 'probe-fix2-f7-count.cjs', '(35) ウニの数'],
  ['f7-scroll', 'probe-fix2-f7-scroll.cjs', '(37) 戻ったときのスクロール'],
  ['f8', 'probe-fix2-f8.cjs', '(3)(4)(20)(22) 潜水中のイベント'],
  ['f9', 'probe-fix2-f9.cjs', '(30) 深海・鯨骨生物群集'],
  ['f11', 'probe-fix2-f11.cjs', '(32)(48) 天気限定の生き物・視程'],
  ['f12a', 'probe-fix2-f12a.cjs', '(18) 海生哺乳類の形'],
  ['f12b', 'probe-fix2-f12b.cjs', '(18) サメの形'],
  // 回帰（既存のプローブ）。(2) 川・河口の見た目は専用のプローブがなく、地形不変（terrain-dump の前後比較）と phase9 で確認する
  ['phase9', 'probe-phase9.cjs', '回帰：河口・川（(2) の地形不変・川の水の色）'],
  ['phase11-final', 'probe-phase11-final.cjs', '回帰：Phase 11 の総合確認'],
  ['s8', 'probe-s8.cjs', '回帰：Phase 8 S8 の仕上げ（描画・エラー）'],
];
let totalPass = 0, totalFail = 0, bad = 0;
const rows = [];
for (const [key, file, what] of PROBES) {
  if (only && !only.includes(key)) continue;
  const t0 = Date.now();
  const r = spawnSync('node', [path.join(__dirname, file), artifact], { encoding: 'utf8', timeout: 20 * 60 * 1000, maxBuffer: 64 * 1024 * 1024, env: process.env });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = (out.match(/^PASS /gm) || []).length;
  const fail = out.split('\n').filter((l) => /^FAIL /.test(l));
  totalPass += pass; totalFail += fail.length;
  const ok = r.status === 0 && fail.length === 0;
  if (!ok) { bad++; console.log(`--- ${key}: exit ${r.status}`); fail.forEach((l) => console.log('   ' + l.slice(0, 220))); if (!fail.length) console.log(out.split('\n').slice(-8).join('\n')); }
  rows.push(`${ok ? 'OK  ' : 'NG  '} ${key.padEnd(14)} PASS ${String(pass).padStart(3)} FAIL ${fail.length}  ${((Date.now() - t0) / 1000).toFixed(0)}s  ${what}`);
  console.log(rows[rows.length - 1]);
}
console.log(`\n合計 PASS ${totalPass} / FAIL ${totalFail}（プローブ ${rows.length} 本中 NG ${bad}）`);
process.exit(bad ? 1 : 0);
