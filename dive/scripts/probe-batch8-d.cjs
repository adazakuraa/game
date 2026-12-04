/**
 * (140)(141) probe:
 * (140) A sight that gathers around the diver (dolphins, noctiluca) must only happen in or near its
 *       circle: far from the centre the pod stays at the centre and the plankton stays dark; once the
 *       diver comes near the centre (sensed), the pod comes over and circles the diver as before.
 * (141) The sea snake's approach no longer shows an explanation toast (and deals no damage);
 *       the approach behaviour itself is covered by probe-107.
 * Usage: node scripts/probe-batch8-d.cjs [dist/play.html]   (PROBE_CHROME=<chromium binary>)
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

  const R = await ev(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    g.tut.step = -1;
    const V = (x, y, z) => g.camera.position.clone().set(x, y, z);
    const fwd = V(0, 0, 1);
    const xz = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const run = (night, player, secs) => { let left = secs; while (left > 0) { const d = Math.min(0.25, left); g.scenes.update(d, night, player, 0, fwd, false); left -= d; } };
    // a deep offshore entry (near the drop-off), so scene centres land 40-65 m away over deep water
    const entry = V(0, -6, 560);
    const out = {};

    // ---------- (140) dolphins: far from the circle ----------
    let centre = null, dist = 0;
    for (let i = 0; i < 60 && dist <= 62; i++) {
      g.scenes.start(['dolphins'], entry);
      centre = g.scenes.centre.get('dolphins');
      dist = xz(centre, entry);
    }
    out.dolphinCentreDist = +dist.toFixed(1);
    const farSense = g.scenes.senseNear(entry); // 62+ m away: outside the 60 m sense radius
    run(0, entry, 6);
    const farPos = g.scenes.starPositions('dolphins').map((p) => ({ x: p.x, z: p.z }));
    out.farSense = farSense;
    out.farMinToPlayer = +Math.min(...farPos.map((p) => xz(p, entry))).toFixed(1);
    out.farMaxToCentre = +Math.max(...farPos.map((p) => xz(p, centre))).toFixed(1);

    // ---------- (140) dolphins: near the circle -> sensed -> the pod comes to the diver ----------
    const atCentre = V(centre.x, -6, centre.z);
    out.nearSense = g.scenes.senseNear(atCentre);
    const away = V(centre.x + 30, -6, centre.z); // diver swims off; the pod follows the diver, not the centre
    run(0, away, 6);
    const nearPos = g.scenes.starPositions('dolphins').map((p) => ({ x: p.x, z: p.z }));
    out.nearMaxToPlayer = +Math.max(...nearPos.map((p) => xz(p, away))).toFixed(1);
    out.nearMinToCentre = +Math.min(...nearPos.map((p) => xz(p, centre))).toFixed(1);

    // ---------- (140) noctiluca: dark until sensed, lit after ----------
    let centre2 = null, dist2 = 0;
    for (let i = 0; i < 60 && dist2 <= 62; i++) {
      g.scenes.start(['noctiluca'], entry);
      centre2 = g.scenes.centre.get('noctiluca');
      dist2 = xz(centre2, entry);
    }
    out.noctCentreDist = +dist2.toFixed(1);
    out.noctFarSense = g.scenes.senseNear(entry);
    run(1, entry, 2);
    out.noctVisibleFar = g.scenes.noct.visible;
    out.noctNearSense = g.scenes.senseNear(V(centre2.x, -6, centre2.z));
    run(1, entry, 2);
    out.noctVisibleNear = g.scenes.noct.visible;
    g.scenes.stop();

    // ---------- (141) approach event: no toast, no damage ----------
    const rt = g.creatures.list.find((r) => r.def.id === 'erabuumihebi');
    const toasts = [];
    const orig = g.toast.bind(g); g.toast = (t) => { toasts.push(t); };
    const air0 = g.air;
    g.creatures.events.length = 0;
    g.creatures.events.push({ type: 'approach', def: rt.def, p: g.camera.position.clone() }, { type: 'approach', def: rt.def, p: g.camera.position.clone() });
    g.handleEncounters();
    g.toast = orig;
    out.approachToasts = toasts;
    out.airDelta = +(g.air - air0).toFixed(2);
    return out;
  });
  console.log(JSON.stringify(R, null, 1));

  check('(140) 前提：イルカの円の中心がエントリーから 62m 超（気配の範囲 60m の外）', R.dolphinCentreDist > 62, `dist=${R.dolphinCentreDist}`);
  check('(140) 円から遠いと気配も出ない', R.farSense === null, `sense=${R.farSense}`);
  check('(140) 円から遠い場所ではイルカはプレイヤーの周りにいない（25m 以内にいない）', R.farMinToPlayer > 25, `min=${R.farMinToPlayer}`);
  check('(140) 円から遠い間、群れは円の中心の周りにいる（中心から 12m 以内）', R.farMaxToCentre <= 12, `max=${R.farMaxToCentre}`);
  check('(140) 円に近づくと気配が出る', R.nearSense === 'dolphins', `sense=${R.nearSense}`);
  check('(140) 気配の後はイルカがダイバーの周りを泳ぐ（8m 以内）', R.nearMaxToPlayer <= 8, `max=${R.nearMaxToPlayer}`);
  check('(140) 気配の後のイルカは中心ではなくダイバーにつく（中心から 15m 超）', R.nearMinToCentre > 15, `min=${R.nearMinToCentre}`);
  check('(140) 前提：夜光虫の円の中心がエントリーから 62m 超', R.noctCentreDist > 62, `dist=${R.noctCentreDist}`);
  check('(140) 夜光虫も円から遠いと気配が出ない', R.noctFarSense === null, `sense=${R.noctFarSense}`);
  check('(140) 夜光虫は円に近づくまで光らない', R.noctVisibleFar === false, `visible=${R.noctVisibleFar}`);
  check('(140) 夜光虫は円に近づくと光る', R.noctNearSense === 'noctiluca' && R.noctVisibleNear === true, `sense=${R.noctNearSense} visible=${R.noctVisibleNear}`);
  check('(141) ウミヘビが近寄っても説明のトーストは出ない', R.approachToasts.length === 0, JSON.stringify(R.approachToasts));
  check('(141) 接近でエアは減らない（噛みつき処理に落ちていない）', R.airDelta === 0, `delta=${R.airDelta}`);
  check('ページエラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} passed`);
  process.exit(bad ? 1 : 0);
})();
