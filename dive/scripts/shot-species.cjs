/**
 * 1 種を 4 方向（横・上・前・斜め下）から撮る。(108) C-1 で作り、(109) M-0 に引き継ぐ。
 * Usage: node scripts/shot-species.cjs <artifact.html> <id> <place> <out-prefix> [dist=size*1.6]
 *   例: node scripts/shot-species.cjs dist/artifact.html hammerhead wall docs/screenshots/108-hammerhead-after
 * 出力: <out-prefix>-side.png / -top.png / -front.png / -below.png（PROBE_CHROME で Chromium を指定）
 */
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const [ARTIFACT, ID, PLACE, PREFIX, DIST] = process.argv.slice(2);
if (!ARTIFACT || !ID || !PLACE || !PREFIX) { console.error('usage: shot-species.cjs <artifact.html> <id> <place> <out-prefix> [dist]'); process.exit(1); }
(async () => {
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync(ARTIFACT)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.PROBE_CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('pr-skip')?.click());
  await page.waitForTimeout(1500);
  await page.evaluate((p) => window.__THREE_GAME_TEST_HOOKS__.setState(p), PLACE);
  await page.waitForTimeout(1500);
  const ok = await page.evaluate(([id]) => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, c = g.creatures;
    const rt = c.list.find((x) => x.def.id === id);
    if (!rt) return false;
    for (const r2 of c.list) for (const gr of r2.groups) gr.absent = r2 !== rt;
    rt.groups[0].absent = false;
    h.probe(id, rt.def.size * 2); // 配置と更新だけ使う（カメラは下で決め直す）
    return true;
  }, [ID]);
  if (!ok) { console.error('species not found in this place'); process.exit(2); }
  const dirs = { side: [1, 0, 0], top: [0, 1, 0.001], front: [0, 0, 1], below: [0.55, -0.65, 0.5] };
  for (const [name, d] of Object.entries(dirs)) {
    await page.evaluate(([id, d, dist]) => {
      const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, rt = g.creatures.list.find((x) => x.def.id === id), a = rt.agents[0];
      const V = g.camera.position.constructor;
      const fwd = new V(0, 0, 1).applyQuaternion(a.q), right = new V(1, 0, 0).applyQuaternion(a.q);
      const k = dist ? +dist : rt.def.size * 1.6;
      const off = new V().addScaledVector(right, d[0] * k).addScaledVector(new V(0, 1, 0), d[1] * k).addScaledVector(fwd, d[2] * k);
      g.camera.position.copy(a.p).add(off);
      g.camera.up.set(0, 1, 0);
      g.camera.lookAt(a.p);
      g.camera.updateMatrixWorld();
      g.paused = true;
      g.creatures.update(0, g.camera.position, g.vel, g.camera.getWorldDirection(new V()));
      g.env.update(0.01, g.camera, g.renderer, g.time);
      g.renderer.render(g.scene, g.camera);
    }, [ID, d, DIST]);
    await page.screenshot({ path: `${PREFIX}-${name}.png` });
  }
  console.log(errors.length ? 'ERRORS ' + errors.join('\n') : 'ok');
  await browser.close(); server.close();
})();
