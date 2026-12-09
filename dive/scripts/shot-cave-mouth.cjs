/** F3-8: 洞窟の入り口のスクリーンショット。Usage: node scripts/shot-cave-mouth.cjs <tag> [dist/artifact.html] */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const TAG = process.argv[2] || 'before';
const ARTIFACT = process.argv[3] || path.join(__dirname, '..', 'dist', 'artifact.html');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
(async () => {
  const html = fs.readFileSync(ARTIFACT);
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
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.startAt('cave'));
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 150000 });
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'));
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  await page.waitForTimeout(1500);
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const m = [-330 + 0.6 * 9.7, 850 + 0.8 * 9.7];
  const views = [
    ['a-bottom', -335, -19, 845, yawTo(0.6, 0.8), 0.05],        // セノーテの底の反対側から口を見る
    ['e-far', -341, -14, 836, yawTo(0.6, 0.8), -0.05],            // 少し離れて、浅いほうから
    ['f-mouth', m[0] - 0.6 * 4, -20.5, m[1] - 0.8 * 4, yawTo(0.6, 0.8), 0],   // 口の手前 4m
    ['g-in', m[0] + 0.6 * 2, -21, m[1] + 0.8 * 2, yawTo(0.6, 0.8), 0],         // 口の中 2m
    ['h-back', m[0] + 0.6 * 9, -21, m[1] + 0.8 * 9, yawTo(-0.6, -0.8), 0],     // 奥から口を振り返る
  ];

  for (const [n, x, y, z, yaw, pitch] of views) {
    await page.evaluate(([x, y, z, yaw, pitch]) => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.paused = false; g.air = 9999; H.teleport(x, y, z); g.yaw = yaw; g.pitch = pitch; g.vel.set(0, 0, 0); g.setPausedForScreenshot && 0; }, [x, y, z, yaw, pitch]);
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.paused = true; });
    await page.screenshot({ path: path.join(OUT, `fix3-f8-${TAG}-${n}.png`) });
    console.log('shot', n, await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const p = g.camera.position; return [p.x, p.y, p.z].map((v) => +v.toFixed(1)).join(','); }));
  }
  console.log('errors', errors.length, errors.slice(0, 2));
  await browser.close(); server.close();
})();
