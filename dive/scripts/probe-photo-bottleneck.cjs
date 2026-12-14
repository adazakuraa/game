/**
 * 写真風モデルの読み込みの内訳：入水後 N 秒の、GLB の取得時間（Resource Timing）・メインスレッドの長い処理（Long Task）・読み込み完了数。
 * Usage: node scripts/probe-photo-bottleneck.cjs [area=reef] [seconds=30]   ※SwiftShader の値。通信は localhost なので取得は速く出る
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = path.join(__dirname, '..');
const AREA = process.argv[2] || 'reef', SEC = +(process.argv[3] || 30);
(async () => {
  const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html'); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': p.endsWith('.glb') ? 'model/gltf-binary' : 'text/html; charset=utf-8' }); r.end(fs.readFileSync(p)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  await page.addInitScript(() => { window.__lt = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ entryTypes: ['longtask'] }); } catch {} });
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
  await page.evaluate((a) => window.__THREE_GAME_TEST_HOOKS__.startAt(a), AREA);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving' && !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { window.__lt.length = 0; performance.clearResourceTimings(); window.__s0 = window.__THREE_GAME_TEST_HOOKS__.photoStats(); window.__t0 = performance.now(); window.__f = 0; const f = () => { window.__f++; requestAnimationFrame(f); }; f(); });
  await page.waitForTimeout(SEC * 1000);
  const r = await page.evaluate(() => { const H = window.__THREE_GAME_TEST_HOOKS__, wall = performance.now() - window.__t0, res = performance.getEntriesByType('resource').filter((e) => e.name.includes('.glb')); const d = res.map((e) => e.responseEnd - e.startTime).sort((a, b) => a - b); const lt = window.__lt; return { wallMs: Math.round(wall), fps: +(window.__f / (wall / 1000)).toFixed(1), glbFetched: res.length, fetchMedianMs: Math.round(d[d.length >> 1] || 0), fetchMaxMs: Math.round(d[d.length - 1] || 0), longTasks: lt.length, longTaskTotalMs: Math.round(lt.reduce((a, b) => a + b, 0)), longTaskMaxMs: Math.round(Math.max(0, ...lt)), before: window.__s0, after: H.photoStats() }; });
  console.log(JSON.stringify(r)); await browser.close(); server.close();
})();
