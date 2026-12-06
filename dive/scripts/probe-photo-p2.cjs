/**
 * 写真風の魚 P2：試験導入 12 種が実際に写真風で表示されるか、テクスチャ容量の実測。
 * dive/ を静的配信して play.html（隣に fish/）を開く。--mobile でスマホ相当（pointer: coarse・390×844）。
 * Usage: node scripts/probe-photo-p2.cjs [--mobile] [--out=<dir>]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { findSpecies } = require('./lib-shapes.cjs');
const MOBILE = process.argv.includes('--mobile');
const OUTARG = process.argv.find((a) => a.startsWith('--out='));
const OUT = OUTARG ? path.resolve(OUTARG.slice(6)) : null;
const ROOT = path.join(__dirname, '..');
const IDS = ['fuurai', 'clownfish', 'chromis', 'kurosuzu', 'tatejima', 'akahata', 'madai', 'nodoguro', 'maaji', 'sardine', 'kawahagi', 'tuna'];
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.PROBE_CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const ctx = await browser.newContext(MOBILE ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 480 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels/.test(m.text())) errors.push(m.type() + ': ' + m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('pr-skip')?.click());
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('title'));
  await page.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    window.__step = (n, dt = 0.05) => { const V = g.camera.position.constructor, cp = g.camera.position;
      for (let i = 0; i < n; i++) { g.updateDiver(dt); g.creatures.update(dt, cp, g.vel, g.camera.getWorldDirection(new V())); g.flora.update(cp, g.time); g.terrain.update(cp.x, cp.z, g.terrain.radius, 1); }
      g.env.update(dt, g.camera, g.renderer, g.time); };
  });
  const rows = [];
  let peak = { ready: 0, bytes: 0 };
  const sample = async () => { const x = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.photoStats()); if (x.bytes > peak.bytes) peak = x; };
  for (const id of IDS) {
    const place = await findSpecies(page, id, 'reef');
    if (!place) { rows.push({ id, place: null }); continue; }
    let st = null;
    for (let t = 0; t < 40; t++) { // 読み込みと差し替え待ち（差し替えは画面外の時なので、固定表示の前に回す）
      st = await page.evaluate((id) => {
        const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, rt = g.creatures.list.find((x) => x.def.id === id);
        h.showcaseView(id, 0, 0, Math.max(0.5, rt.def.size * 2.2), true); window.__step(2, 0.01); h.showcaseView(id, 0, 0, Math.max(0.5, rt.def.size * 2.2), false);
        g.renderer.render(g.scene, g.camera);
        return { photo: !!rt.photo };
      }, id);
      await sample();
      if (st.photo) break;
      await page.waitForTimeout(500);
    }
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hudVisible(false)); await page.screenshot({ path: path.join(OUT, `p2-${id}.png`) }); await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hudVisible(true)); }
    rows.push({ id, place, photo: st.photo });
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.creatures.pin = null; g.paused = false; });
  }
  const stats = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.photoStats());
  const diag = await page.evaluate(() => document.body.innerText.match(/写真[^\n]*/g));
  console.log(MOBILE ? '【スマホ相当】' : '【PC】');
  for (const r of rows) console.log(`${r.photo ? 'PASS' : 'FAIL'}  ${r.id}  ${r.place ?? '見つからない'}`);
  console.log('ピーク:', JSON.stringify(peak), `→ ${(peak.bytes / 1048576).toFixed(1)}MB`);
  console.log('photoStats:', JSON.stringify(stats), `→ ${(stats.bytes / 1048576).toFixed(1)}MB\n診断:`, JSON.stringify(diag), '\nerrors:', errors.length ? errors.join('\n') : 'なし');
  await browser.close(); server.close();
  process.exit(rows.every((r) => r.photo) ? 0 : 1);
})();
