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
  const ctx = await browser.newContext({ viewport: { width: 400, height: 240 } });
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

  // 洞窟の道しるべを逆にたどる。描画を待たず、updateDiver を固定の dt（1/30 秒）で直接回す（ソフトウェア描画でも決まった結果になる）
  const run = await page.evaluate(() => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    const P = [[-362, 970], [-350, 962], [-332, 956], [-314, 944], [-300, 926], [-296, 904], [-304, 884], [-318, 866], [-330, 850], [-336, 838]];
    g.paused = true; g.air = 9999; g.input.poll = () => {}; g.input.takeLook = () => [0, 0];
    H.teleport(P[0][0] + 1, -21, P[0][1] + 1); g.vel.set(0, 0, 0);
    const log = []; let wp = 1, phase = 'path';
    for (let n = 0; n < 6000 && phase !== 'done'; n++) {
      const p = g.camera.position; g.air = 9999;
      if (phase === 'path') {
        const dx = P[wp][0] - p.x, dz = P[wp][1] - p.z;
        g.yaw = Math.atan2(-dx, -dz); g.pitch = 0; g.input.moveY = 1; g.input.up = false;
        if (Math.hypot(dx, dz) < 3 && ++wp >= P.length) phase = 'up';
      } else { g.pitch = 0.9; g.input.moveY = 1; }
      g.updateDiver(1 / 30);
      log.push({ n, phase, x: p.x, y: p.y, z: p.z, zone: H.zoneAt ? H.zoneAt(p.x, p.z) : '' });
      if (phase === 'up' && p.y > -2) phase = 'done';
    }
    return log;
  });
  console.log('frames', run.length, 'last', JSON.stringify(run[run.length - 1]));
  // 2) セノーテの縁をまたぐ：穴の中（rc=5〜7）から 16 方向へ、水平に・やや上向きに泳ぐ。1 コマの y の跳びを探す
  const rim = await page.evaluate(() => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const C = [-330, 850];
    const out = [];
    for (let k = 0; k < 16; k++) for (const y0 of [-20, -14, -10, -8, -6, -4]) for (const pitch of [0, 0.25]) {
      const th = (k / 16) * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th);
      H.teleport(C[0] + dx * 5, y0, C[1] + dz * 5); g.vel.set(0, 0, 0);
      g.yaw = Math.atan2(-dx, -dz); g.pitch = pitch; g.input.moveY = 1;
      let prev = g.camera.position.y, worst = 0, at = null;
      for (let n = 0; n < 240; n++) {
        g.air = 9999; g.updateDiver(1 / 30);
        const p = g.camera.position, dy = p.y - prev; prev = p.y;
        if (dy > worst) { worst = dy; at = { rc: +Math.hypot(p.x - C[0], p.z - C[1]).toFixed(1), y: +p.y.toFixed(1), prev: +(p.y - dy).toFixed(1) }; }
      }
      if (worst > 1.0) out.push({ k, y0, pitch, worst: +worst.toFixed(2), at });
    }
    return out;
  });
  console.log('rim jumps:', rim.length, JSON.stringify(rim.slice(0, 8)));
  const jumps = rim.map((r) => r), worst = { dy: rim.reduce((m, r) => Math.max(m, r.worst), 0) };
  const j0 = [];
  for (let i = 1; i < run.length; i++) { const dy = run[i].y - run[i - 1].y; if (dy > 1.0) j0.push(dy); }
  check('洞窟の通路〜口〜セノーテの浮上で、y が 1 コマで 1m 以上跳ばない', j0.length === 0, `n=${j0.length}`);
  check('セノーテの縁をまたいでも、y が 1 コマで 1m 以上跳ばない（16 方向×6 の深さ×2 の向き）', jumps.length === 0, `n=${jumps.length} worst=${worst.dy.toFixed(2)}`);
  // 3) 通路の中では天井が効く：通路の真ん中で上を向いて 6 秒押し続けても、天井（roof-0.55）より上へは出ない
  const ceil = await page.evaluate(() => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    H.teleport(-304, -21, 884); g.vel.set(0, 0, 0); g.yaw = Math.atan2(0, 1); g.pitch = 1.3; g.input.moveY = 1;
    let maxY = -99;
    for (let n = 0; n < 180; n++) { g.air = 9999; g.updateDiver(1 / 30); maxY = Math.max(maxY, g.camera.position.y); }
    return maxY;
  });
  check('通路の中では天井で止まる（6 秒上へ泳いでも -10m より浅くならない）', ceil < -10, `maxY=${ceil.toFixed(1)}`);
  check('エラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
