/** (113) 洞窟の出口（洞内からセノーテの口を見る）の撮影。Usage: node scripts/shot-cave-exit.cjs <tag> */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const TAG = process.argv[2] || 'before';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'artifact.html'));
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'item:urchin', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'spear', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'cave'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  const ctx = await browser.newContext({ viewport: { width: 844, height: 480 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="cave"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === "diving");
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'));
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  await page.waitForTimeout(1500);
  await page.mouse.click(748, 331); // ライトを点ける
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const m = [-330 + 0.6 * 9.7, 850 + 0.8 * 9.7];
  // 洞内から出口（セノーテ側）を見る
  // 奥の部屋（通路の終点 -362,970）。通路の向き (-350,962)->(-362,970) = (-12,8)
  const dz = [-0.832, 0.555];
  const E = [-362, 970];
  const views = [
    ['a-chamber', E[0] + 12 * 0.832, -26, E[1] - 12 * 0.555, yawTo(dz[0], dz[1]), 0],
    ['b-end', E[0] + 3 * 0.832, -26, E[1] - 3 * 0.555, yawTo(dz[0], dz[1]), 0],
    ['c-past', E[0] - 3 * 0.832, -26, E[1] + 3 * 0.555, yawTo(dz[0], dz[1]), 0],
    ['d-back', E[0] - 3 * 0.832, -26, E[1] + 3 * 0.555, yawTo(-dz[0], -dz[1]), 0],
    ['e-up', E[0], -26, E[1], yawTo(dz[0], dz[1]), 0.7],
  ];
  for (const [n, x, y, z, yaw, pitch] of views) {
    await page.evaluate(([x, y, z, yaw, pitch]) => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.paused = false; g.air = 9999; H.teleport(x, y, z); g.yaw = yaw; g.pitch = pitch; g.vel.set(0, 0, 0); }, [x, y, z, yaw, pitch]);
    await page.waitForTimeout(2500);
    await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.paused = true; });
    await page.screenshot({ path: path.join(OUT, `fix4-113-${TAG}-${n}.png`) });
    console.log('shot', n);
  }
  console.log('errors', errors.length, errors.slice(0, 2));
  await browser.close(); server.close();
})();
