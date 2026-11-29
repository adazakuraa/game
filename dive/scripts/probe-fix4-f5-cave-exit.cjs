/**
 * 修正バッチ4 F4-5 (99) 再現：水中洞窟から出るとき一瞬で浅いところへ戻される。
 * 洞窟の奥 → 通路 → 口 → セノーテ → 地上（ふち）の経路を実際に泳ぎ、y の急な上昇（1 コマで 2m 以上、または 0.5 秒で 4m 以上）を探す。
 * Usage: node scripts/probe-fix4-f5-cave-exit.cjs [dist/artifact.html]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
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
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving');
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'));
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  await page.waitForTimeout(1500);

  // 毎コマの y を記録するフックを入れ、洞窟の道しるべを逆にたどる（W 押しっぱなし・向きは次の点へ）
  const run = await page.evaluate(async () => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    const P = [[-362, 970], [-350, 962], [-332, 956], [-314, 944], [-300, 926], [-296, 904], [-304, 884], [-318, 866], [-330, 850], [-336, 838]];
    const log = []; let last = null;
    g.air = 9999; g.paused = false;
    H.teleport(P[0][0] + 1, -21, P[0][1] + 1); g.vel.set(0, 0, 0);
    const t0 = performance.now();
    const tick = () => { const p = g.camera.position; log.push({ t: performance.now() - t0, x: p.x, y: p.y, z: p.z }); };
    const id = setInterval(tick, 16);
    const key = (d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: 'KeyW', key: 'w' }));
    key(true);
    for (let i = 1; i < P.length; i++) {
      for (let n = 0; n < 400; n++) {
        const p = g.camera.position; const dx = P[i][0] - p.x, dz = P[i][1] - p.z;
        if (Math.hypot(dx, dz) < 3) break;
        g.yaw = Math.atan2(-dx, -dz); g.pitch = 0; g.air = 9999;
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    // セノーテの中で上を向いて浮上
    for (let n = 0; n < 200; n++) { g.pitch = 0.9; g.air = 9999; await new Promise((r) => setTimeout(r, 50)); if (g.camera.position.y > -2) break; }
    key(false); clearInterval(id);
    return log;
  });
  let worst = { dy: 0 }; const jumps = [];
  for (let i = 1; i < run.length; i++) { const dy = run[i].y - run[i - 1].y; if (dy > 1.5) jumps.push({ dy: +dy.toFixed(2), from: run[i - 1], to: run[i] }); if (dy > worst.dy) worst = { dy, at: run[i] }; }
  console.log('frames', run.length, 'minY', Math.min(...run.map((r) => r.y)).toFixed(1), 'jumps', JSON.stringify(jumps.slice(0, 6), (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));
  check('洞窟から出て浮上するまで、y が 1 コマで 1.5m 以上跳ばない', jumps.length === 0, `worst dy=${worst.dy.toFixed(2)}`);
  check('エラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
