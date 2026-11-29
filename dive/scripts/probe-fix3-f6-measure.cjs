/** F3-6 計測：ボートが走る間のコマ間隔（rAF）と beginDive の呼ばれる時刻・所要。
 * Usage: node scripts/probe-fix3-f6-measure.cjs [dist/artifact.html] [id=river] [cpuRate=4]  (PROBE_CHROME) */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const ID = process.argv[3] || 'river', RATE = +(process.argv[4] || 4);
const EXE = process.env.PROBE_CHROME;
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const base = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'cold', 'ruins', 'bluehole', 'cave', 'kelp', 'estuary', 'river'], visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const res = await page.evaluate(async (id) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const out = { frames: [], begin: null, t0: 0 };
    const orig = g.beginDive.bind(g);
    g.beginDive = (...a) => { const s = performance.now(); out.begin = { at: s - out.t0 }; const r = orig(...a); out.begin.ms = performance.now() - s; return r; };
    const pts = g.constructor.name; // unused
    const PTS = { river: { id: 'river', name: '川', sub: '', x: 300, z: -340, yaw: 0 }, reef: { id: 'reef', name: 'サンゴ礁', sub: '', x: -30, z: 215 }, cold: { id: 'cold', name: '流氷の入り江', sub: '', x: -300, z: 130 } };
    const point = PTS[id];
    out.t0 = performance.now();
    let last = out.t0, stop = false;
    const tick = (t) => { out.frames.push([t - out.t0, t - last]); last = t; if (!stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    g.startDive(point, false);
    await new Promise((r) => { const iv = setInterval(() => { if (!g.traveling) { clearInterval(iv); r(); } }, 20); });
    out.travelEnd = performance.now() - out.t0;
    stop = true;
    return out;
  }, ID);
  const run = res.frames.filter(([t]) => res.begin ? true : true);
  const gaps = res.frames.map((f) => f[1]);
  const bAt = res.begin?.at ?? Infinity;
  const before = res.frames.filter(([t]) => t < bAt).map((f) => f[1]);
  console.log(JSON.stringify({ id: ID, rate: RATE, frames: gaps.length, maxGap: Math.max(...gaps).toFixed(0), maxGapBeforeBegin: before.length ? Math.max(...before.slice(1)).toFixed(0) : null, begin: res.begin, travelEnd: Math.round(res.travelEnd) }));
  console.log('frames>50ms:', res.frames.filter((f) => f[1] > 50).map((f) => `${Math.round(f[0])}:${Math.round(f[1])}`).join(' '));
  await browser.close(); server.close();
})();
