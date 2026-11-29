/** (94) ボート演出の撮影用。Usage: node scripts/shot-boat.cjs <out-prefix> [dist/artifact.html]  (SCALE=3 でボートを拡大) */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const OUT = process.argv[2] || '/tmp/boat';
const ARTIFACT = process.argv[3] || path.join(__dirname, '..', 'dist', 'artifact.html');
const IDS = ['lagoon', 'reef', 'rocky', 'dropoff', 'cold', 'ruins', 'bluehole', 'cave', 'kelp', 'estuary', 'river', 'deep'];
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const base = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: IDS.filter((i) => i !== 'deep'), visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  await page.addInitScript((sv) => { localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.startDive({ id: 'reef', name: 'サンゴ礁', sub: '', x: -30, z: 215 }, false); });
  // 走り出して少し後と中盤
  for (const [i, ms] of [[1, 1900], [2, 1000], [3, 900]]) {
    await page.waitForTimeout(ms);
    await page.screenshot({ path: `${OUT}-${i}.png` });
  }
  await browser.close(); server.close();
})();
