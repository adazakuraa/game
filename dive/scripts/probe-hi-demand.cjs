/**
 * 「見える魚すべて高精細」に必要な本体（hi）の種数・メモリの需要を、エリアごとに数える（読み込みの速さは関係ない。個体の位置だけ見る）。
 * Usage: node scripts/probe-hi-demand.cjs [areas=reef,rocky,...] [seconds=24]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = process.env.PROBE_ROOT || path.join(__dirname, '..');
const AREAS = (process.argv[2] || 'lagoon,reef,rocky,dropoff,cold,ruins,bluehole,cave,kelp,estuary,river').split(','), SEC = +(process.argv[3] || 24);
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
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html?photo=0`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
  for (const area of AREAS) {
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
    await ev((a) => window.__THREE_GAME_TEST_HOOKS__.startAt(a), area);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
    await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
    let mx = {};
    for (let t = 0; t < SEC; t += 2) {
      const r = await ev(() => {
        const H = window.__THREE_GAME_TEST_HOOKS__, cr = H.game.creatures, cp = H.game.camera.position;
        const cut = (s) => (s < 0.12 ? 20 : s < 0.35 ? 34 : s < 1 ? 46 : 52 + s * 3);
        const out = { d50: new Set(), dcut: new Set(), dpre30: new Set(), dpre60: new Set(), all: new Set() };
        for (const rt of cr.list) {
          const id = rt.def.id; if (!H.photoIdOf(id)) continue;
          for (const a of rt.agents) {
            if (rt.groups[a.g].absent || a.taken) continue;
            const d = a.p.distanceTo(cp), c = cut(a.s);
            if (d <= 50) out.d50.add(id); if (d <= c) out.dcut.add(id); if (d <= c + 30) out.dpre30.add(id); if (d <= c + 60) out.dpre60.add(id);
          }
        }
        return { d50: out.d50.size, dcut: out.dcut.size, dpre30: out.dpre30.size, dpre60: out.dpre60.size };
      });
      for (const k in r) mx[k] = Math.max(mx[k] || 0, r[k]);
      await page.waitForTimeout(2000);
    }
    console.log(area.padEnd(9), JSON.stringify(mx));
  }
  await browser.close(); server.close();
})();
