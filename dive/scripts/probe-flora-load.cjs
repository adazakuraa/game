// 景色モデルの負荷の見積もりと実測。
//  使い方: node scripts/probe-flora-load.cjs [--url=http://127.0.0.1:5190/] [--tris=fan:6000,brain:4000] [--spots=8]
//  1) 目録（floraManifest.gen.ts）から形ごとの三角形数、2) 実行中のゲームから形ごとの個数、
//  3) 数地点で実測した renderer.triangles / calls / frameMs（flora あり・なし）、
//  4) --tris で一部の形の三角形数を差し替えた場合の「全景色の推定三角形数」の増え方、を表にする。
const { chromium } = require('playwright');
const arg = (k, d) => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=') || d;
const url = arg('url', 'http://127.0.0.1:5190/');
const spots = +arg('spots', 8);
const what = Object.fromEntries(arg('tris', '').split(',').filter(Boolean).map(s => { const [k, v] = s.split(':'); return [k, +v]; }));
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const run = async (u) => {
    const page = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage();
    await page.goto(u);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    if (!u.includes('flora=0')) await page.waitForFunction(() => window.__floraModels && window.__floraModels.length > 0, null, { timeout: 60000 });
    const out = [];
    const pts = await page.evaluate((n) => { const r = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283; r.push([Math.cos(a) * 70, Math.sin(a) * 70]); } return r; }, spots);
    for (const [x, z] of pts) {
      await page.evaluate(([x, z]) => { const h = window.__THREE_GAME_TEST_HOOKS__; h.setState && h.setState('reef'); h.teleport(x, h.heightAt(x, z) + 2, z); }, [x, z]);
      await page.waitForTimeout(1500);
      out.push(await page.evaluate(() => { const d = window.__THREE_GAME_DIAGNOSTICS__; return { tri: d.renderer.triangles, calls: d.renderer.calls, ms: d.frameMs, flora: d.flora }; }));
    }
    const stats = await page.evaluate(() => { const f = window.__THREE_GAME_TEST_HOOKS__.game.flora; return f.overlapStats || {}; });
    await page.close();
    return { out, stats };
  };
  const q = (x) => url + (url.includes('?') ? '&' : '?') + x;
  const on = await run(url), v2 = await run(q('flora=v2')), off = await run(q('flora=0'));
  const fs = require('fs');
  const man = fs.readFileSync(__dirname + '/../src/world/floraManifest.gen.ts', 'utf8');
  const rows = [...man.matchAll(/slot: '([^']+)', variant: (\d+).*?std: \{ bytes: (\d+), tris: (\d+) \}, far: (?:null|\{ bytes: (\d+), tris: (\d+) \})(?:, sway: \w+, v3: \{ v: '\w+', std: \{ bytes: (\d+), tris: (\d+) \}, far: (?:null|\{ bytes: (\d+), tris: (\d+) \}))?/g)].map(m => ({ slot: m[1], v: +m[2], std: m[8] ? +m[8] : +m[4], far: m[10] ? +m[10] : (m[6] ? +m[6] : null), bytes: m[7] ? +m[7] : +m[3], v2std: +m[4], v2far: m[6] ? +m[6] : null }));
  const bySlot = {};
  for (const r of rows) (bySlot[r.slot] ||= []).push(r);
  console.log('## 形ごとの目録（標準/遠景の三角形数・ファイル容量）と個数、全景色の推定（全部が標準の場合の上限）');
  let tot = 0, totW = 0;
  const line = [];
  for (const [slot, vs] of Object.entries(bySlot)) {
    const n = (on.stats[slot] && on.stats[slot].n) || 0;
    const avg = vs.reduce((s, r) => s + r.std, 0) / vs.length;
    const w = what[slot] ?? avg;
    tot += n * avg; totW += n * w;
    line.push(`| ${slot} | ${vs.length} | ${avg.toFixed(0)} | ${vs[0].far ?? '-'} | ${(vs.reduce((s, r) => s + r.bytes, 0) / 1024).toFixed(0)} KB | ${n} | ${(n * avg / 1e6).toFixed(2)} M |${slot in what ? ` ${w} → ${(n * w / 1e6).toFixed(2)} M` : ''}`);
  }
  console.log('| 形 | 形数 | 標準tris平均 | 遠景tris | 容量計 | 個数 | 全個体を標準で描く上限 | 仮定 |\n|---|---|---|---|---|---|---|---|\n' + line.join('\n'));
  console.log(`\n全景色の上限: 現状 ${(tot / 1e6).toFixed(2)} M → 仮定 ${(totW / 1e6).toFixed(2)} M（${(totW / tot).toFixed(2)} 倍）。実際に描かれるのは視錐台・距離・遠景切替で絞られた一部。`);
  const avg = (a, k) => a.reduce((s, x) => s + x[k], 0) / a.length;
  const A = avg(on.out, 'tri'), B = avg(off.out, 'tri');
  console.log(`\n（標準tris は v3 がある形では v3 の値。v2 の値は --v2 の行を参照）`);
  console.log(`\n## 実測（${spots} 地点平均・SwiftShader なので ms は相対比較のみ）\n| | tris | calls | frameMs |\n|---|---|---|---|\n| flora あり（v3 を含む既定） | ${A.toFixed(0)} | ${avg(on.out, 'calls').toFixed(0)} | ${avg(on.out, 'ms').toFixed(1)} |\n| flora=v2（v3 を使わない） | ${avg(v2.out, 'tri').toFixed(0)} | ${avg(v2.out, 'calls').toFixed(0)} | ${avg(v2.out, 'ms').toFixed(1)} |\n| flora=0（手続き生成） | ${B.toFixed(0)} | ${avg(off.out, 'calls').toFixed(0)} | ${avg(off.out, 'ms').toFixed(1)} |`);
  console.log(`\n実測の「描かれる割合」≈ ${(A / (tot || 1) * 100).toFixed(1)}%（上限に対し）。仮定の三角形数を入れた場合の画面の三角形数の概算: ${(A * totW / (tot || 1)).toFixed(0)}（全形に同じ割合を掛けた粗い見積もり。近距離の形だけ増える場合はこれより小さい）。`);
  await b.close();
})();
