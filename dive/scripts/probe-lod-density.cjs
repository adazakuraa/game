/**
 * 出現密度を下げた時の負荷：同じ位置・同じ時刻のまま、個体の一部を「いない扱い」（taken）にして、
 * creatures.update の CPU 時間・描画呼び出し・三角形・視界内の匹数を比べる（位置ごとに密度を順に切り替える）。
 * Usage: PROBE_ROOT=<play.html と fish/ の所> node scripts/probe-lod-density.cjs --areas=reef,rocky --keep=1,0.7,0.5 --n=30 --out=file.json
 * 注意：時間は SwiftShader 環境の CPU 時間で、実機の値ではない（密度を変えた時の相対比較に使う）。
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = process.env.PROBE_ROOT || path.join(__dirname, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const AREAS = arg('areas', 'reef,rocky').split(',');
const KEEPS = arg('keep', '1,0.7,0.5').split(',').map(Number);
const N = +arg('n', 30);
const OUT = arg('out', '/tmp/lod-density.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const all = {};
  for (const area of AREAS) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
    await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
    await ev((a) => window.__THREE_GAME_TEST_HOOKS__.startAt(a), area);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
    await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
    await page.waitForTimeout(8000);
    await ev(() => { // creatures.update の時間を積算
      const cr = window.__THREE_GAME_TEST_HOOKS__.game.creatures, orig = cr.update.bind(cr);
      window.__cu = { t: 0, n: 0 };
      cr.update = (...a) => { const t0 = performance.now(); const r = orig(...a); window.__cu.t += performance.now() - t0; window.__cu.n++; return r; };
    });
    const home = await ev(() => { const c = window.__THREE_GAME_TEST_HOOKS__.game.camera.position; return { x: c.x, y: c.y, z: c.z }; });
    let seed = 777; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const rows = [];
    for (let k = 0; k < N; k++) {
      const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 45, yaw = rnd() * Math.PI * 2;
      await ev((o) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.position.set(o.x, o.y, o.z); g.terrain.prime(o.x, o.z, 80); g.yaw = o.yaw; g.pitch = -0.1; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); }, { x: home.x + Math.cos(ang) * rr, y: home.y, z: home.z + Math.sin(ang) * rr, yaw });
      await page.waitForTimeout(1500);
      for (const keep of KEEPS) {
        await ev((keep) => { const cr = window.__THREE_GAME_TEST_HOOKS__.game.creatures; for (const rt of cr.list) for (const a of rt.agents) a.taken = ((a.ph * 13.37) % 1) >= keep; }, keep);
        await page.waitForTimeout(700);
        await ev(() => { window.__cu.t = 0; window.__cu.n = 0; });
        await page.waitForTimeout(1500);
        const r = await ev(() => {
          const g = window.__THREE_GAME_TEST_HOOKS__.game, cr = g.creatures, cam = g.camera, i = g.renderer.info.render;
          let active = 0, inview = 0, near20 = 0; const v = cam.position.clone();
          for (const rt of cr.list) for (const a of rt.agents) {
            if (rt.groups[a.g]?.absent || a.taken || a.lod == null) continue;
            active++; v.copy(a.p).project(cam);
            if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
            const d = a.p.distanceTo(cam.position); if (d <= 50) inview++; if (d <= 20) near20++;
          }
          return { upd: window.__cu.t / Math.max(1, window.__cu.n), n: window.__cu.n, calls: i.calls, tris: i.triangles, active, inview, near20, lod: cr.lodCounts() };
        });
        rows.push({ k, keep, ...r });
      }
    }
    await ev(() => { for (const rt of window.__THREE_GAME_TEST_HOOKS__.game.creatures.list) for (const a of rt.agents) a.taken = false; });
    all[area] = rows; console.log('done', area); await page.close();
  }
  await browser.close(); server.close();
  fs.writeFileSync(OUT, JSON.stringify(all));
})().catch((e) => { console.error(e); process.exit(1); });
