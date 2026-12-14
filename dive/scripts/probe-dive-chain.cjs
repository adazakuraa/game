/**
 * 続けて何回かダイブして、1 回目の準備（影用シェーダの見本まで）が終わった「あと」に新しいシェーダ（プログラム）が
 * 作られていないかを見る。作られていれば、それが実際のプレイで初めて出た瞬間の固まりの元。
 * 使い方: node scripts/probe-dive-chain.cjs [play.html] [--areas=reef,kelp,...]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const arg = (k, d) => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const FILE = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'dist', 'play.html');
const AREAS = arg('areas', 'reef,kelp,cold,cave,river,ruins,estuary,deep').split(',');
(async () => {
  const html = fs.readFileSync(FILE);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const seed = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon','reef','rocky','dropoff','cold','ruins','bluehole','cave','kelp','estuary','river'], visited: ['lagoon','reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest','noLight','intro:0','intro:1','praise:0','shopOpen','board','album','kitchen','bait','tankUp'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  await page.addInitScript((sv) => localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)), seed);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const out = await page.evaluate(async ({ areas }) => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game, res = [];
    if (g.state === 'start') H.start('continue');
    await new Promise((r) => setTimeout(r, 1500));
    if (g.state !== 'title') H.setState('title');
    await new Promise((r) => setTimeout(r, 500));
    const short = (q) => { const k = q.cacheKey.split(','); return k[0] + '[' + k.slice(-6, -2).join(',') + ']'; };
    let known = new Set(), cur = null, warmDoneAt = 0;
    const pf = g.warmShadowVariants; if (pf) g.warmShadowVariants = async function (...a) { const r = await pf.apply(this, a); warmDoneAt = performance.now(); return r; };
    const rf = g.renderer.render; g.renderer.render = function (...a) {
      const before = (g.renderer.info.programs || []).length; const t = performance.now(); const r = rf.apply(this, a); const d = performance.now() - t;
      const progs = g.renderer.info.programs || [];
      if (progs.length > before) { const nn = progs.filter((q) => !known.has(q.cacheKey)); nn.forEach((q) => known.add(q.cacheKey)); if (cur) cur.new.push({ t: Math.round(t - cur.t0), afterWarm: warmDoneAt > 0 && t > warmDoneAt, ms: Math.round(d), progs: nn.map(short) }); }
      return r; };
    for (const area of areas) {
      cur = { area, t0: performance.now(), new: [] };
      H.startAt(area);
      await new Promise((resolve) => { const t0 = performance.now(); const chk = () => { const fade = document.getElementById('fade'); if (g.state === 'diving' && !fade.classList.contains('on') && !g.traveling) resolve(); else if (performance.now() - t0 > 120000) resolve(); else setTimeout(chk, 50); }; chk(); });
      await new Promise((r) => setTimeout(r, 4000));
      res.push({ ...cur, warmDoneAt: warmDoneAt ? Math.round(warmDoneAt - cur.t0) : 0 });
      H.setState('title'); await new Promise((r) => setTimeout(r, 800));
    }
    return res;
  }, { areas: AREAS });
  for (const o of out) { console.log(`\n== ${o.area}  warm 完了 ${o.warmDoneAt}ms`); o.new.forEach((n) => console.log(`   t=${n.t} ${n.afterWarm ? '【準備のあと】' : '（準備中）'} ${n.ms}ms  ${n.progs.join(' ')}`)); }
  await browser.close(); server.close();
})();
