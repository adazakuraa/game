/**
 * ダイブ開始（startDive → beginDive → 暗転が明けるまで）の内訳を計測する。
 * 使い方: node scripts/probe-dive-start.cjs [dist/play.html] [--areas=reef,rocky,...] [--runs=3] [--cpu=4]
 *  - beginDive の中の主な処理を 1 つずつ計り、メインスレッドが止まった時間（rAF の間隔・longtask）を出す。
 *  - 計測の入れ物は game インスタンスのメソッドを包むだけ（ゲームのコードは変えない）。
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const arg = (k, d) => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const FILE = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'dist', 'play.html');
const AREAS = arg('areas', 'lagoon,reef,rocky,dropoff,cold,ruins,bluehole,cave,kelp,estuary,river,deep').split(',');
const RUNS = +arg('runs', 2), CPU = +arg('cpu', 1);
const night = arg('night', '0') === '1';
(async () => {
  const html = fs.readFileSync(FILE);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const seed = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon','reef','rocky','dropoff','cold','ruins','bluehole','cave','kelp','estuary','river'], visited: ['lagoon','reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: night ? 1200 : 300, tutorial: true, talked: ['nightRest','noLight','intro:0','intro:1','praise:0','shopOpen','board','album','kitchen','bait','tankUp'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const rows = [];
  for (const area of AREAS) for (let run = 0; run < RUNS; run++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(120000);
    await page.addInitScript((sv) => localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)), seed);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    if (CPU > 1) { const c = await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: CPU }); }
    const res = await page.evaluate(async ({ area }) => {
      const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
      if (g.state === 'start') H.start('continue');
      await new Promise((r) => setTimeout(r, 1500));
      if (g.state !== 'title') H.setState('title');
      await new Promise((r) => setTimeout(r, 500));
      const log = [];
      const wrap = (obj, name, label) => { const f = obj[name]; if (!f) { log.push([label + '(none)', 0, 0]); return; } obj[name] = function (...a) { const t = performance.now(); const r = f.apply(this, a); const d = performance.now() - t; log.push([label, t, d]); return r; }; };
      wrap(g, 'beginDive', 'beginDive'); wrap(g, 'warmShaders', 'warmShaders(sync part)'); wrap(g, 'placeCurrents', 'placeCurrents');
      wrap(g, 'ensureMinimap', 'ensureMinimap');
      wrap(g.creatures, 'reshuffle', 'creatures.reshuffle'); wrap(g.creatures, 'primeAround', 'creatures.primeAround'); wrap(g.creatures, 'placeNear', 'creatures.placeNear'); wrap(g.creatures, 'applyOnly', 'creatures.applyOnly');
      wrap(g.terrain, 'prime', 'terrain.prime'); wrap(g.flora, 'placeBoat', 'flora.placeBoat');
      wrap(g.scenes, 'start', 'scenes.start'); wrap(g.finds, 'spawn', 'finds.spawn'); wrap(g.chests, 'build', 'chests.build');
      wrap(g.missions, 'reset', 'missions.reset'); wrap(g.missions, 'newDive', 'missions.newDive');
      { const rf = g.renderer.render; const short = (q) => { const k = q.cacheKey.split(','); return k[0] + '[' + k.slice(-6, -2).join(',') + ']'; }; g.renderer.render = function (...a) { const before = new Set((g.renderer.info.programs || []).map((q) => q.cacheKey)); const t = performance.now(); const r = rf.apply(this, a); const d = performance.now() - t; const nn = (g.renderer.info.programs || []).filter((q) => !before.has(q.cacheKey)).map(short); if (nn.length) window.__newProgs = (window.__newProgs || []).concat([[Math.round(t), nn]]); log.push(['renderer.render' + (nn.length ? '(新規プログラム +' + nn.length + ')' : ''), t, d]); return r; }; } wrap(g.renderer, 'compile', 'renderer.compile');
      const ca = g.renderer.compileAsync; g.renderer.compileAsync = function (...a) { const t = performance.now(); const p = ca.apply(this, a); log.push(['renderer.compileAsync(call)', t, performance.now() - t]); return p; };
      // フレーム間隔と longtask
      const gaps = []; let last = performance.now(), run = true;
      const loop = () => { const n = performance.now(); gaps.push([n, n - last]); last = n; if (run) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
      const long = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push([e.startTime, e.duration]))).observe({ entryTypes: ['longtask'] }); } catch {}
      const t0 = performance.now();
      H.startAt(area);
      // 操作可能（暗転が明け、diving、準備完了）まで待つ
      let tReady = 0;
      await new Promise((resolve) => { const chk = () => { const fade = document.getElementById('fade'); if (g.state === 'diving' && !fade.classList.contains('on') && !g.traveling) { tReady = performance.now(); resolve(); } else if (performance.now() - t0 > 90000) { tReady = -1; resolve(); } else setTimeout(chk, 20); }; chk(); });
      await new Promise((r) => setTimeout(r, 1500)); run = false;
      const agg = {}; log.forEach(([l, , d]) => { agg[l] = agg[l] || { n: 0, ms: 0, max: 0 }; agg[l].n++; agg[l].ms += d; agg[l].max = Math.max(agg[l].max, d); });
      const worstGap = gaps.filter((x) => x[0] >= t0).sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => [Math.round(x[0] - t0), Math.round(x[1])]);
      return { t0, newProgs: window.__newProgs, readyMs: Math.round(tReady - t0), agg, worstGap, long: long.filter((x) => x[0] >= t0).map((x) => [Math.round(x[0] - t0), Math.round(x[1])]), order: log.filter((x) => x[1] >= t0).slice(0, 60).map((x) => [x[0], Math.round(x[1] - t0), +x[2].toFixed(1)]) };
    }, { area });
    rows.push({ area, run, ...res });
    console.log('   新規プログラム(開始からms)', JSON.stringify((res.newProgs || []).map(([t, a]) => [t - res.t0, a]))); console.log(`\n== ${area} #${run}: 操作可能まで ${res.readyMs} ms / 最悪のコマ間隔 [開始からms, 間隔ms] ${JSON.stringify(res.worstGap)} / longtask ${JSON.stringify(res.long)}`);
    Object.entries(res.agg).sort((a, b) => b[1].ms - a[1].ms).slice(0, 12).forEach(([k, v]) => console.log(`   ${k.padEnd(30)} ${String(v.n).padStart(3)}回 計 ${v.ms.toFixed(1).padStart(8)} ms  最大 ${v.max.toFixed(1)} ms`));
    await ctx.close();
  }
  fs.writeFileSync(process.env.OUT || '/tmp/dive-start.json', JSON.stringify(rows));
  await browser.close(); server.close();
})();
