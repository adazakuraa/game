/** (113) 洞窟の奥の端へ押し続けて泳いでも位置が跳ばないこと（追加指示で奥は出口になった：押し続けると出口の通路を通ってたて穴の底へ着く。出口の出入りそのものは probe-fix4-113b.cjs）。
 * Usage: node scripts/probe-fix4-113.cjs  （dist/artifact.html が必要。出口の経路そのものは probe-fix4-f5-cave-exit.cjs） */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'artifact.html'));
const check = (n, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); if (!ok) process.exitCode = 1; };
(async () => {
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const base = { found: {}, dives: 6, maxDepth: 20, money: 0, owned: ['float', 'spear', 'torch'], discovered: ['lagoon', 'reef', 'rocky', 'cave'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'deepChart'], p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  const page = await (await browser.newContext({ viewport: { width: 844, height: 480 } })).newPage(); page.setDefaultTimeout(90000);
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="cave"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving');
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'));
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  // 奥の端へ向かって前進し続けて壁に当たる（走らせて位置の最大の 1 コマ移動を測る）
  const r = await page.evaluate(async () => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    g.air = 9999; H.teleport(-350, -26, 962); g.yaw = Math.atan2(0.832, -0.555); g.pitch = 0;
    const J = []; let prev = null, worst = 0, minY = 0, maxY = -99;
    for (let i = 0; i < 240; i++) {
      g.vel.set(-0.832 * 4, 0, 0.555 * 4);
      await new Promise((r) => requestAnimationFrame(r));
      const p = g.player ? g.player.position : g.camera.position;
      if (prev && i > 3) worst = Math.max(worst, Math.abs(p.y - prev[1]));
      if (prev && Math.abs(p.y - prev[1]) > 0.5) J.push([i, +prev[1].toFixed(2), +p.y.toFixed(2), +p.x.toFixed(1), +p.z.toFixed(1)]); prev = [p.x, p.y, p.z]; minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    return { worst, maxY, last: prev, J: J.slice(0, 6) };
  });
  console.log(JSON.stringify(r));
  check('奥の端へ押し続けても 1 コマで y が 2m 以上は跳ばない（壁の斜面を滑り上がるのは従来どおり。heightAt 不変）', r.worst < 2, `worst dy=${r.worst.toFixed(2)}`);
  check('奥の端で水面近くへ戻されない（y が -15 より浅くならない）', r.maxY < -15, `maxY=${r.maxY.toFixed(1)}`);
  check('エラーなし', errs.length === 0, errs[0] || '');
  await browser.close(); server.close();
})();
