/**
 * 写真風の魚の厚みの確認：指定した種を横・斜め前・真上から接写して保存する（--out=<dir> --ids=a,b,c）。元は probe-photo-p2.cjs。
 * 旧説明：試験導入 12 種が実際に写真風で表示されるか、テクスチャ容量の実測。
 * dive/ を静的配信して play.html（隣に fish/）を開く。--mobile でスマホ相当（pointer: coarse・390×844）。
 * Usage: node scripts/probe-photo-p2.cjs [--mobile] [--out=<dir>]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { findSpecies } = require('./lib-shapes.cjs');
const IDSARG = process.argv.find((a) => a.startsWith('--ids='));
const IDS = IDSARG ? IDSARG.slice(6).split(',') : ['tuna', 'butterfly'];
const VIEWS = [['side', 0, 0], ['front34', 55, 10]]  // showcaseView の角度は度;
const MOBILE = process.argv.includes('--mobile');
const OUTARG = process.argv.find((a) => a.startsWith('--out='));
const OUT = OUTARG ? path.resolve(OUTARG.slice(6)) : null;
const ROOT = path.join(__dirname, '..');
const IDS0 = ['fuurai', 'clownfish', 'chromis', 'kurosuzu', 'tatejima', 'akahata', 'madai', 'nodoguro', 'maaji', 'sardine', 'kawahagi', 'tuna'];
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
  for (const id of IDS) {
    const place = await findSpecies(page, id, 'reef');
    if (!place) { console.log('見つからない', id); continue; }
    for (const [name, yaw, pitch] of VIEWS) {
      let ok = false;
      for (let t = 0; t < 160 && !ok; t++) {
        ok = await page.evaluate(([id, yaw, pitch]) => {
          const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, rt = g.creatures.list.find((x) => x.def.id === id);
          h.showcaseView(id, yaw, pitch, Math.max(0.5, rt.def.size * 2.2), true); window.__step(2, 0.01); h.showcaseView(id, yaw, pitch, Math.max(0.5, rt.def.size * 2.2), false);
          g.renderer.render(g.scene, g.camera);
          return !!rt.photo;
        }, [id, yaw, pitch]);
        if (!ok) await page.waitForTimeout(500);
      }
      fs.mkdirSync(OUT, { recursive: true });
      await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hudVisible(false));
      await page.screenshot({ path: path.join(OUT, `${id}-${name}.png`) });
      const hi = await page.evaluate((id) => { const h = window.__THREE_GAME_TEST_HOOKS__; return { hi: !!h.game.creatures.list.find((x) => x.def.id === id).photoHi, st: h.photoStats() }; }, id);
      console.log(ok ? 'shot' : 'NOPHOTO', id, name, JSON.stringify(hi));
    }
    // 本体への作り直しの確認：視線を外して（画面に映らない時に差し替える設計）最大 40 秒、photoHi が true になるのを待つ
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.paused = false; g.pitch = -1.5; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); });
    let up = false;
    for (let t = 0; t < (process.argv.includes('--noup') ? 0 : 40) && !up; t++) {
      await page.waitForTimeout(1000);
      up = await page.evaluate((id) => { const h = window.__THREE_GAME_TEST_HOOKS__; h.showcaseView(id, 0, 0, 3, false); const g = h.game; g.pitch = -1.5; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); return !!g.creatures.list.find((x) => x.def.id === id).photoHi; }, id);
    }
    console.log('upgrade-to-hi', id, up);
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.creatures.pin = null; g.paused = false; });
  }
  console.log('errors:', errors.length ? errors.join('\n') : 'なし');
  await browser.close(); server.close();
})();
