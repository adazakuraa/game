/** 組み込んだ立体エリアの当たり判定の検査（エリア移植）：ブルーホールの横穴→洞窟の本線を、点列に沿って泳げるか。
 *  使い方: node scripts/probe-areas.cjs [dist/play.html] --pts=/tmp/pts.json */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const FILE = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'dist', 'play.html');
const PTS = JSON.parse(fs.readFileSync(arg('pts', '/tmp/pts.json'), 'utf8'));
(async () => {
  const html = fs.readFileSync(FILE);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const seed = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true };
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(180000);
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 300)));
  await page.addInitScript((sv) => localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)), seed);
  await page.goto(`http://127.0.0.1:${server.address().port}/?labareas=1`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  // エリアは潜るときに作る（2026-12-23）。洞窟（＝ブルーホールと洞窟）へ潜ってから調べる
  await page.evaluate(async () => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    if (g.state === 'start') H.start('continue');
    await new Promise((r) => setTimeout(r, 1500));
    if (g.state !== 'title') H.setState('title');
    await new Promise((r) => setTimeout(r, 500));
    H.startAt('cave');
    await new Promise((res) => { const t = performance.now(); const c = () => { const f = document.getElementById('fade'); if ((g.state === 'diving' && !f.classList.contains('on') && !g.traveling) || performance.now() - t > 240000) res(); else setTimeout(c, 300); }; c(); });
  });
  const res = await page.evaluate(async (pts0) => {
    const H = window.__THREE_GAME_TEST_HOOKS__, out = { sdf: [], stuck: [] };
    // 各点の縦方向で、いちばん空間が広い高さ（距離場が最大）へそろえる（床すれすれの点で試さないため）
    const pts = pts0.map((p) => { let by = p[1], bv = -1e9; for (let y = p[1] - 1; y <= p[1] + 6; y += 0.1) { const v = H.volumeAt(p[0], y, p[2]); if (v && v.sdf > bv) { bv = v.sdf; by = y; } } return [p[0], by, p[2]]; });
    for (const p of pts) { const v = H.volumeAt(p[0], p[1], p[2]); out.sdf.push([p.map((n) => +n.toFixed(1)), v ? +v.sdf.toFixed(2) : null]); }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (L < 0.01) continue;
      let p = { x: a[0], y: a[1], z: a[2] }, moved = 0;
      const n = Math.ceil(L / 0.05);
      for (let k = 0; k < n; k++) {
        const nx = p.x + (b[0] - a[0]) / n, ny = p.y + (b[1] - a[1]) / n, nz = p.z + (b[2] - a[2]) / n;
        const r = H.volumeResolve(nx, ny, nz); p = { x: r.x, y: r.y, z: r.z };
      }
      const err = Math.hypot(p.x - b[0], p.y - b[1], p.z - b[2]);
      if (err > 1.0) out.stuck.push({ seg: i, from: a.map((n) => +n.toFixed(1)), to: b.map((n) => +n.toFixed(1)), endErr: +err.toFixed(2) });
    }
    out.mouth = []; for (let x = 263; x <= 271; x += 0.5) { let bv = -1e9, by = 0; for (let y = -40; y <= -33; y += 0.1) { const v = H.volumeAt(x, y, 641); if (v && v.sdf > bv) { bv = v.sdf; by = y; } } out.mouth.push([x, +by.toFixed(1), +bv.toFixed(2)]); }
    return out;
  }, PTS);
  console.log(JSON.stringify(res));
  console.log('errors', errs);
  await browser.close(); server.close();
})();
