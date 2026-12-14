/**
 * 1 種を debug-only で出し、写真風への差し替えと本体（hi）の到達を時間を追って出す。
 * Usage: node scripts/probe-photo-species.cjs <id> [seconds=90] [area=reef]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = path.join(__dirname, '..');
const ID = process.argv[2], SEC = +(process.argv[3] || 90), AREA = process.argv[4] || 'reef';
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html'); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript((v) => { try { localStorage.setItem('blue-depths-debug-only', v); } catch {} }, JSON.stringify({ on: true, ids: [ID], per: 1 }));
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
  await ev((a) => window.__THREE_GAME_TEST_HOOKS__.startAt(a), AREA);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
  await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
  for (let t = 0; t <= SEC; t += 10) {
    console.log(`t=${t}s`, JSON.stringify(await ev((id) => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game, cr = g.creatures, rt = cr.list.find((r) => r.def.id === id); if (!rt) return 'no rt'; const a = rt.agents[0]; return { mesh: !!rt.mesh, photo: !!rt.photo, hi: !!rt.photoHi, size: rt.def.size, n: rt.agents.length, d: a && +a.p.distanceTo(g.camera.position).toFixed(1), lod: a?.lod, onScreen: cr.onScreen(rt), sizeK: rt.sizeK, wanted: cr.photoWanted(rt), pid: H.photoIdOf(id), assets: H.photoAssets(id), wait: rt.swapWaitSince, stats: H.photoStats() }; }, ID)));
    await page.waitForTimeout(10000);
  }
  console.log('errors', errs); await browser.close(); server.close();
})();
