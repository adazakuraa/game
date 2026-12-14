/**
 * ダイブ開始の先読み（2026-12-14）：ローディング（暗転）の長さと、先読みの結果（そろった種数・待った ms）、入水直後に近くの個体が本体になっているかを測る。
 * Usage: node scripts/probe-preload.cjs [area=reef] [--cold]   ※SwiftShader の値。--cold は毎回キャッシュなし（普通の起動）
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = path.join(__dirname, '..');
const AREA = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'reef';
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html'); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const ev = (f, a) => page.evaluate(f, a);
  const ONLY = (process.argv.find((x) => x.startsWith('--only=')) || '').slice(7);
  if (ONLY) await page.addInitScript((v) => { try { localStorage.setItem('blue-depths-debug-only', v); } catch {} }, JSON.stringify({ on: true, ids: ONLY.split(','), per: 1 }));
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
  await ev((a) => { window.__t0 = performance.now(); window.__THREE_GAME_TEST_HOOKS__.startAt(a); window.__fadeOff = 0; const f = document.getElementById('fade'); let was = false; const iv = setInterval(() => { const on = f.classList.contains('on'); if (on) was = true; if (was && !on && !window.__fadeOff) { window.__fadeOff = performance.now() - window.__t0; clearInterval(iv); } }, 50); }, AREA);
  await page.waitForFunction(() => window.__fadeOff > 0, null, { timeout: 120000, polling: 100 });
  const r = await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, cr = H.game.creatures, cp = H.game.camera.position; const st = { hi: 0, lo: 0, proc: 0 }; for (const rt of cr.list) { if (!rt.mesh) continue; for (const a of rt.agents) { if (rt.groups[a.g].absent || a.taken) continue; if (a.p.distanceTo(cp) > 12) continue; st[rt.photoHi ? 'hi' : rt.photo ? 'lo' : 'proc']++; } } return { loadingMs: Math.round(window.__fadeOff), preload: H.preloadInfo(), near12: st, stats: H.photoStats() }; });
  console.log(JSON.stringify(r)); console.log('errors', errs); await browser.close(); server.close();
})();
