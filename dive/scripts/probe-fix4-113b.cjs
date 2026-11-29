/**
 * (113 追加指示) 洞窟の奥の出口：洞内から出口を通って外へ出られる／外から出口を通って洞内へ入れる／1 コマ 2m 以上跳ばない／入口側の出入りは従来どおり。
 * updateDiver を固定の dt（1/30 秒）で直接回す（描画を待たない）。Usage: node scripts/probe-fix4-113b.cjs [dist/artifact.html]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const check = (n, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); if (!ok) process.exitCode = 1; };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'item:urchin', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'spear', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'cave'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  const ctx = await browser.newContext({ viewport: { width: 400, height: 240 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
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

  // 経路（[x, z] の並び）を水平に泳いで進み、最後に上へ。start = 出発点 [x, y, z]、upAt = 最後に「浮上」へ切り替える合図
  const swim = (start, wps, finishUp) => page.evaluate(([start, wps, finishUp]) => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    g.paused = true; g.air = 9999; g.input.poll = () => {}; g.input.takeLook = () => [0, 0];
    H.teleport(start[0], start[1], start[2]); g.vel.set(0, 0, 0);
    let wp = 0, phase = 'path', worst = 0, wFrame = null, prev = null; const trace = [];
    for (let n = 0; n < 8000 && phase !== 'done'; n++) {
      const p = g.camera.position; g.air = 9999;
      if (phase === 'path') {
        const dx = wps[wp][0] - p.x, dz = wps[wp][1] - p.z;
        g.yaw = Math.atan2(-dx, -dz);
        // 目標の高さへ（wps[wp][2] があれば）
        const ty = wps[wp][2]; g.pitch = 0; g.input.down = ty !== undefined && ty < p.y - 1; g.input.up = ty !== undefined && ty > p.y + 1;
        g.input.moveY = (ty !== undefined && wps[wp][3] && Math.abs(ty - p.y) > 1.5 && Math.hypot(dx, dz) < 3) ? 0 : 1; // [3]=true の点では、先に真下（真上）へ高さを合わせてから進む
        if (Math.hypot(dx, dz) < 2.5 && !(ty !== undefined && wps[wp][3] && Math.abs(ty - p.y) > 1.5) && ++wp >= wps.length) phase = finishUp ? 'up' : 'done';
      } else { g.pitch = 1.1; g.input.moveY = 1; g.input.down = false; g.input.up = false; }
      g.updateDiver(1 / 30);
      if (prev) { const j = Math.hypot(p.x - prev[0], p.y - prev[1], p.z - prev[2]); if (j > worst) { worst = j; wFrame = [n, +prev[0].toFixed(1), +prev[1].toFixed(1), +prev[2].toFixed(1), +p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)]; } }
      prev = [p.x, p.y, p.z]; if (n % 25 === 0) trace.push([+p.x.toFixed(0), +p.y.toFixed(0), +p.z.toFixed(0)]);
      if (phase === 'up' && p.y > -2.5) phase = 'done';
    }
    const p = g.camera.position;
    return { end: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], worst, wFrame, wp, trace };
  }, [start, wps, finishUp]);

  const X = [-385, 985];
  // 1) 洞内（奥の部屋）→ 出口の通路 → たて穴 → 浮上して外（浅い岩棚の上）へ
  const out = await swim([-355, -26, 965], [[-362, 970, -26], [-370.3, 975.5, -26], [-378, 980.5, -26], [-385, 985, -22]], true);
  console.log('洞内→外', JSON.stringify(out));
  check('洞内から出口を通って外（y>-2）へ出られる', out.end[1] > -2.5 && Math.hypot(out.end[0] - X[0], out.end[2] - X[1]) < 14, `end=${out.end}`);
  check('洞内→外：1 コマ 2m 以上は跳ばない', out.worst < 2, `worst=${out.worst.toFixed(2)} @${JSON.stringify(out.wFrame)}`);
  // 2) 外（たて穴の真上、y=-1.5）→ 潜って口へ → 通路 → 奥の部屋
  const inn = await swim([-385, -1.5, 985], [[-385, 985, -26, true], [-378, 980.5, -26], [-370.3, 975.5, -26], [-362, 970, -26], [-352, 963, -26]], false);
  console.log('外→洞内', JSON.stringify(inn));
  check('外から出口を通って奥の部屋へ入れる', Math.hypot(inn.end[0] + 352, inn.end[2] - 963) < 6 && inn.end[1] < -20, `end=${inn.end}`);
  check('外→洞内：1 コマ 2m 以上は跳ばない', inn.worst < 2, `worst=${inn.worst.toFixed(2)} @${JSON.stringify(inn.wFrame)}`);
  // 3) 出口のたて穴の縁をまたぐ（16 方向・複数の深さ・水平/やや上向き）：縁で 1 コマ 2m 以上跳ばない
  const rim = await page.evaluate(() => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const C = [-385, 985]; let worst = 0, info = null, n0 = 0;
    for (let k = 0; k < 16; k++) for (const y0 of [-25, -20, -14, -10, -6, -4]) for (const pitch of [0, 0.25]) {
      const th = (k / 16) * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th);
      H.teleport(C[0] + dx * 5, y0, C[1] + dz * 5); g.vel.set(0, 0, 0); g.yaw = Math.atan2(-dx, -dz) + Math.PI; g.pitch = pitch; g.input.moveY = 1;
      let prev = null;
      for (let i = 0; i < 90; i++) { g.air = 9999; g.updateDiver(1 / 30); const p = g.camera.position; if (prev) { const j = Math.hypot(p.x - prev[0], p.y - prev[1], p.z - prev[2]); if (j > worst) { worst = j; info = [k, y0, pitch, i, +p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)]; } } prev = [p.x, p.y, p.z]; n0++; }
    }
    return { worst, info, n0 };
  });
  check('出口のたて穴の縁をまたいでも 1 コマ 2m 以上は跳ばない', rim.worst < 2, `worst=${rim.worst.toFixed(2)} ${JSON.stringify(rim.info)} (${rim.n0} 試行コマ)`);
  // 4) 入口側（セノーテ）：洞内 → 口 → セノーテ → 浮上で外へ、外 → 洞内も、従来どおり
  const ent = await swim([-340, -22, 953], [[-332, 956, -22], [-314, 944, -22], [-300, 926, -22], [-296, 904, -22], [-304, 884, -22], [-318, 866, -22], [-330, 850, -20]], true);
  console.log('入口側 洞内→外', JSON.stringify(ent));
  check('入口側：洞内から口を通ってセノーテへ、浮上して外へ出られる', ent.end[1] > -2.5, `end=${ent.end}`);
  check('入口側：1 コマ 2m 以上は跳ばない', ent.worst < 2, `worst=${ent.worst.toFixed(2)} @${JSON.stringify(ent.wFrame)}`);
  const ent2 = await swim([-330, -1.5, 850], [[-330, 850, -21, true], [-318, 866, -22], [-304, 884, -22], [-296, 904, -22], [-300, 926, -22], [-314, 944, -22], [-332, 956, -24]], false);
  console.log('入口側 外→洞内', JSON.stringify(ent2));
  check('入口側：外からセノーテを下って洞内へ入れる', Math.hypot(ent2.end[0] + 332, ent2.end[2] - 956) < 6 && ent2.end[1] < -18, `end=${ent2.end}`);
  check('入口側（入る向き）：1 コマ 2m 以上は跳ばない', ent2.worst < 2, `worst=${ent2.worst.toFixed(2)} @${JSON.stringify(ent2.wFrame)}`);
  check('エラーなし', errors.length === 0, errors[0] || '');
  await browser.close(); server.close();
})();
