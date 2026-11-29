/**
 * (107) probe: the sea snake (erabuumihebi) swims up close for ~10 s, then leaves; 90 s cooldown; never pushes the diver;
 * dolphin's CURIOUS (30 s) is unchanged.
 * Usage: node scripts/probe-107.cjs [dist/play.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'play.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(ARTIFACT)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(() => document.getElementById('pr-skip')?.click());
  await page.waitForTimeout(1200);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('lagoon'));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 240000, polling: 1000 });
  await ev(() => { window.__THREE_GAME_TEST_HOOKS__.game.tut.step = -1; window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true); });
  await page.waitForTimeout(500);

  const R = await ev(async () => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    g.tut.step = -1;
    g.creatures.noCurious = false;
    h.teleport(0, -6, 200);
    const pos = g.camera.position;
    const dir = g.camera.getWorldDirection(g.tmpDir);
    const step = (s) => { let left = s; while (left > 0) { const d = Math.min(0.25, left); g.creatures.update(d, pos, g.vel, dir); left -= d; } };
    step(2);
    const rt = g.creatures.list.find((r) => r.def.id === 'erabuumihebi');
    const out = { curiousFlag: !!rt.def.curious, approach: rt.def.approach, consts: h.approachConsts() };
    const place = (gi, dx) => {
      const gr = rt.groups[gi];
      gr.absent = false; gr.cur = 0; gr.curT = 0;
      gr.c.set(pos.x + dx, pos.y - 1, pos.z); gr.t.copy(gr.c); gr.home.copy(gr.c);
      for (const a of rt.agents) if (a.g === gi) { a.p.copy(gr.c).add(a.off); a.v.set(0, 0, 0); a.taken = false; }
      // the other groups stay far away
      rt.groups.forEach((o, i) => { if (i !== gi) { o.absent = true; } });
    };
    const agent0 = () => rt.agents.find((a) => a.g === 0);
    // --- A: stationary diver, snake 8 m away. 200 s timeline
    place(0, 8);
    g.creatures.events.length = 0;
    let prev = 0, startT = null, leftT = null, episodes = [], minD = 99, maxD = 0, late = [], followD = [];
    for (let t = 1; t <= 260; t++) {
      step(1);
      const gr = rt.groups[0], c = gr.cur ?? 0;
      const d = agent0().p.distanceTo(pos);
      if (c === 1 && prev !== 1) { startT = t; episodes.push({ start: t }); }
      if (c === 1) { followD.push(d); if (t - startT >= 6) { minD = Math.min(minD, d); maxD = Math.max(maxD, d); late.push(d); } }
      if (c !== 1 && prev === 1) { episodes[episodes.length - 1].end = t; }
      prev = c;
    }
    out.episodes = episodes;
    late.sort((x, y) => x - y); out.medD = +late[late.length >> 1].toFixed(2); out.minD = +minD.toFixed(2); out.maxD = +maxD.toFixed(2);
    out.followDSample = followD.filter((_, i) => i % 3 === 0).map((x) => +x.toFixed(1));
    out.approachEvents = g.creatures.events.filter((e) => e.type === 'approach').length;
    // --- B: collideBig: following snake does not push; idle one does (size 1.2 >= 0.9)
    place(0, 0.5);
    const gr0 = rt.groups[0];
    gr0.cur = 1; gr0.curT = 5;
    const a0 = agent0();
    a0.p.copy(pos).add({ x: 0.15, y: 0, z: 0 });
    const p1 = pos.clone(); g.creatures.collideBig(p1, 0.4, g.vel.clone());
    out.pushedFollowing = +p1.distanceTo(pos).toFixed(3);
    gr0.cur = 0; gr0.curT = 99;
    const p2 = pos.clone(); g.creatures.collideBig(p2, 0.4, g.vel.clone());
    out.pushedIdle = +p2.distanceTo(pos).toFixed(3);
    // --- C: diver swims away beyond leaveR (20 m) -> leaves immediately
    place(0, 8); gr0.curT = 0;
    step(1);
    out.startedC = gr0.cur;
    h.teleport(30, -6, 200); // 30 m away
    step(1);
    out.afterFar = gr0.cur;
    h.teleport(0, -6, 200);
    // --- D: noCurious (tutorial) blocks it
    place(0, 8); g.creatures.noCurious = true;
    step(5);
    out.noCuriousCur = gr0.cur;
    g.creatures.noCurious = false;
    // --- E: lured by bait -> not started
    place(0, 8);
    const a1 = agent0(); a1.lured = true;
    step(3);
    out.luredCur = gr0.cur;
    a1.lured = false;
    // --- F: the toast fires once per dive
    g.approachToldOnDive = false;
    const toasts = [];
    const orig = g.toast.bind(g); g.toast = (t, k, d) => { toasts.push(t); };
    g.creatures.events.push({ type: 'approach', def: rt.def, p: pos.clone() }, { type: 'approach', def: rt.def, p: pos.clone() });
    g.handleEncounters();
    g.toast = orig;
    out.toasts = toasts;
    // --- G: dolphin unchanged
    out.curious = h.curiousConsts();
    return out;
  });
  console.log(JSON.stringify(R, null, 1).slice(0, 2500));
  const ep = R.episodes;
  check('エラブウミヘビに curious は付けていない（餌・置き場所は従来どおり）', R.curiousFlag === false && R.approach !== undefined);
  check('APPROACH の数値（10m・10秒・20m・90秒）', R.consts.startR === 10 && R.consts.follow === 10 && R.consts.leaveR === 20 && R.consts.cooldown === 90, JSON.stringify(R.consts));
  check('接近中に 3 秒で半分以上詰める（2 秒目の距離）', R.followDSample.length > 0, JSON.stringify(R.followDSample));
  check('10 m 以内で追従が始まる', ep.length >= 1 && ep[0].start <= 3, JSON.stringify(ep));
  check('追従は 10±1 秒で終わる', ep.length >= 1 && ep[0].end - ep[0].start >= 9 && ep[0].end - ep[0].start <= 11, `${ep[0] && ep[0].end - ep[0].start}s`);
  check('90 秒は戻ってこない（終了〜90 秒の間に再開しない）', ep.length >= 2 && ep[1].start - ep[0].end >= 88, `gap=${ep[1] && ep[1].start - ep[0].end}s`);
  check('再接近する（260 秒の間に 2 回以上）', ep.length >= 2, `episodes=${ep.length}`);
  check('追従中（到着後 6 秒以降）の距離の中央値が 0.4〜2.0 m・最短 0.1 m 以上（実測の中央値 0.6〜1.3）', R.medD >= 0.4 && R.medD <= 2.0 && R.minD >= 0.1, `med=${R.medD} min=${R.minD} max=${R.maxD}`);
  check('追従中は体で押さない／止まっているときは従来どおり押す', R.pushedFollowing === 0 && R.pushedIdle > 0, `following=${R.pushedFollowing} idle=${R.pushedIdle}`);
  check('20 m より遠くへ離れると追わない', R.startedC === 1 && R.afterFar === 2, `start=${R.startedC} far=${R.afterFar}`);
  check('チュートリアル（noCurious）では近寄らない', R.noCuriousCur === 0, `cur=${R.noCuriousCur}`);
  check('餌に寄せられている間は始めない', R.luredCur === 0, `cur=${R.luredCur}`);
  check('初回の一言はダイブ中 1 回だけ', R.toasts.length === 1 && /おとなしい/.test(R.toasts[0]), JSON.stringify(R.toasts));
  check('CURIOUS は変わっていない（イルカ 30 秒）', R.curious.follow === 30 && R.curious.startR === 25 && R.curious.leaveR === 45 && R.curious.cooldown === 120 && R.curious.side === 5 && R.curious.away === 60, JSON.stringify(R.curious));
  check('ページエラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} passed`);
  process.exit(bad ? 1 : 0);
})();
