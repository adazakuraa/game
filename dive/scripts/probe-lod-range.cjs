/**
 * 範囲方式の LOD（2026-12-14）の確認：通常の遊泳（スマホ相当）で、本体（hi）を持つ種数・L0/L1/板の個体数・三角形を時間を追って測る。
 * Usage: node scripts/probe-lod-range.cjs [area=reef] [seconds=90]   ※フレーム時間は SwiftShader の値で実機ではない
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = process.env.PROBE_ROOT || path.join(__dirname, '..');
const AREA = process.argv[2] || 'reef', SEC = +(process.argv[3] || 90);
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
  await ev((a) => window.__THREE_GAME_TEST_HOOKS__.startAt(a), AREA);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
  await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
  for (let t = 0; t <= SEC; t += 15) {
    const r = await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, cr = H.game.creatures; let hi = 0, photo = 0, blocked = 0, blockedScr = 0; for (const rt of cr.list) { if (rt.mesh && !rt.photo && H.photoAssets?.(rt.def.id)) { blocked++; if (cr.onScreen(rt)) blockedScr++; } if (rt.photoHi) hi++; if (rt.photo) photo++; } const cp = H.game.camera.position, nearSp = {}; let nearN = 0; const cls = { hiL0: 0, loL0: 0, procL0: 0, other: 0 };
      for (const rt of cr.list) { if (!rt.mesh) continue; for (const a of rt.agents) { if (rt.groups[a.g].absent || a.taken) continue; const d = a.p.distanceTo(cp); if (d > 50) continue; nearN++; const k = rt.photoHi ? 'hiL0' : rt.photo ? 'loL0' : 'procL0'; cls[k]++; const ph = rt.def.id; nearSp[ph] = { st: k, onScreen: cr.onScreen(rt), photoable: !!H.photoIdOf?.(ph), as: !!H.photoAssets?.(ph), hasHi: !!H.photoAssets?.(ph)?.hi, n: (nearSp[ph]?.n || 0) + 1 }; } }
      return { photo, hi, blocked, blockedScr, nearN, cls, nearSp: Object.entries(nearSp).slice(0, 40).map(([k, v]) => k + ':' + v.st + (v.onScreen ? '/scr' : '') + (v.as ? '/as' : '') + (v.hasHi ? '/hi' : '')).join(' '), lod: cr.lodCounts(), stats: H.photoStats() }; });
    console.log(`t=${t}s`, JSON.stringify(r));
    await page.waitForTimeout(15000);
  }
  console.log('errors', errs); await browser.close(); server.close();
})();
