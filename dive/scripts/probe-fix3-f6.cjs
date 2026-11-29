/**
 * 修正バッチ3 F3-6 probe: (65) ボートで向かう演出の作り直し
 * Usage: node scripts/probe-fix3-f6.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>, SHOT_DIR=<dir>, CPU=<rate, 既定 4>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME, SHOT = process.env.SHOT_DIR || '/tmp', RATE = +(process.env.CPU || 4);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const IDS = ['lagoon', 'reef', 'rocky', 'dropoff', 'cold', 'ruins', 'bluehole', 'cave', 'kelp', 'estuary', 'river', 'deep'];
const PTS = { river: { id: 'river', name: '川', sub: '', x: 300, z: -340, yaw: 0 }, reef: { id: 'reef', name: 'サンゴ礁', sub: '', x: -30, z: 215 }, cold: { id: 'cold', name: '流氷の入り江', sub: '', x: -300, z: 130 } };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const base = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: IDS.filter((i) => i !== 'deep'), visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const H = (fn, arg) => page.evaluate(fn, arg);

  // ===== A. 航路：12 の行き先すべて、港から出発・行き先に着く・陸に掛からない（1m 刻み）
  const infos = {};
  for (const id of IDS) infos[id] = await H((i) => window.__THREE_GAME_TEST_HOOKS__.routeInfo(i), id);
  for (const id of IDS) {
    const r = infos[id];
    check(`A ${id}: 港から出発・陸を通らない`, r.pts[0].x === -10 && r.pts[0].z === -62 && r.land === 0, `長さ ${Math.round(r.len)}m 点 ${r.pts.length} 陸 ${r.land}/${r.n}`);
  }
  check('A river: 川は河口の水路を通る（経由点 8 以上）', infos.river.pts.length >= 8);
  check('A estuary/river: 港から東の岸沿い（直線ではない）', infos.estuary.pts.length >= 4 && infos.river.len > 500);

  // ===== B. 演出の流れ（CPU を遅くして）
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const runOnce = (id, opts = {}) => H(async ({ id, PTS, opts }) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const point = PTS[id];
    const out = { frames: [], begin: null, cards: [], first: null, t0: 0 };
    const ob = g.beginDive.bind(g);
    g.beginDive = (...a) => { const s = performance.now(); out.begin = { at: s - out.t0 }; const r = ob(...a); out.begin.ms = performance.now() - s; return r; };
    const op = g.travelUI.play.bind(g.travelUI);
    g.travelUI.play = (info, f) => { out.first = info.route.pts[0]; out.len = info.route.len; out.n = info.route.pts.length; return op(info, f); };
    if (opts.boatAt) g.boatAt = opts.boatAt;
    out.t0 = performance.now();
    let last = out.t0, stop = false;
    const tick = (t) => { out.frames.push([t - out.t0, t - last]); last = t; if (!stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    const seen = new Set();
    const iv = setInterval(() => {
      const c = document.getElementById('tv-card');
      if (c.classList.contains('show')) { const s = document.getElementById('tv-card-t').textContent; if (!seen.has(s)) { seen.add(s); out.cards.push([Math.round(performance.now() - out.t0), s, document.getElementById('tv-card-s').textContent]); } }
    }, 30);
    if (opts.quick) g.quickUrchin(); else g.startDive(point, false);
    if (opts.skipAt) setTimeout(() => document.getElementById('travel').click(), opts.skipAt);
    await new Promise((r) => { const i2 = setInterval(() => { if (!g.traveling) { clearInterval(i2); r(); } }, 20); });
    out.end = performance.now() - out.t0;
    clearInterval(iv); stop = true;
    out.state = g.state;
    return out;
  }, { id, PTS, opts });
  const settle = async () => {
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 120000 });
    await H(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  };
  const back = async () => {
    await H(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.tutorial = true; g.state = 'title'; g.paused = false; });
  };
  const toBoat = async () => {
    await H(() => window.__THREE_GAME_TEST_HOOKS__.setState('title'));
    await page.waitForTimeout(500);
  };
  const win = (o, t1, t2) => o.frames.filter(([t]) => t >= t1 && t <= t2).map((f) => f[1]);
  // river: 前（港以外から出発していた）→ 今は港から
  const o = await runOnce('river', { boatAt: { x: -330, z: 850 } });
  check('B1 前回の場所（水中洞窟）にいても港から出発', o.first.x === -10 && o.first.z === -62, JSON.stringify(o.first));
  check('B2 出航の札と到着の札が出る', o.cards.some((c) => c[1] === '出航' && c[2].includes('港')) && o.cards.some((c) => c[1] === '川に到着'), JSON.stringify(o.cards));
  const tMove = 0.7 * 1000, run = (1.2 + 0.8 * Math.min(1, o.len / 650)) * 1000, tArr = tMove + run;
  check('B3 重い準備（beginDive）は走っている間に呼ばれない（到着の札のあとの暗転）', o.begin && o.begin.at > tArr + 600, `呼び出し ${Math.round(o.begin?.at)}ms（走り終わり ${Math.round(tArr)}ms）、所要 ${Math.round(o.begin?.ms)}ms`);
  const gaps = win(o, tMove + 100, tArr);
  const mg = Math.max(...gaps);
  console.log(`   走る間のコマ ${gaps.length} 個、最長の間隔 ${Math.round(mg)}ms（CPU ${RATE} 倍遅）`);
  check('B4 走る間の最長のコマ間隔 50ms 以下', mg <= 50 * Math.max(1, RATE / 4) + 20, `${Math.round(mg)}ms`);
  check('B5 演出のあと潜水に入る', o.state === 'diving', o.state);
  await settle();
  await toBoat();

  // 飛ばす：走っている最中にタップ
  const o2 = await runOnce('reef', { skipAt: 1500 });
  check('B6 タップで飛ばせる（走っている最中のタップから 0.6 秒以内に暗転して潜水の準備へ）', o2.begin && o2.begin.at >= 1500 && o2.begin.at < 1500 + 600 && o2.state === 'diving', `準備の呼び出し ${Math.round(o2.begin?.at)}ms（タップ 1500ms）${o2.state}`);
  await settle();
  await toBoat();

  // ウニ漁：港から・前後は短く
  const o3 = await runOnce('rocky', { quick: true });
  check('B8 ウニ漁も港から出発、全体は通常より短い', o3.first.x === -10 && o3.begin && o3.begin.at < 2600, `準備の呼び出し ${Math.round(o3.begin?.at)}ms 点 ${o3.n}`);
  await settle();

  // ===== C. 見た目
  await toBoat();
  for (const [id, e] of [['river', 0.5], ['cold', 0.6]]) {
    await H(({ id, e }) => window.__THREE_GAME_TEST_HOOKS__.travelPreview(id, e), { id, e });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOT, `fix3-f6-route-${id}.png`) });
  }
  await H(() => window.__THREE_GAME_TEST_HOOKS__.travelPreviewOff());
  check('D ページエラーなし', errors.length === 0, errors.join(' | ').slice(0, 200));
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(bad.length ? 1 : 0);
})();
