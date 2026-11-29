/**
 * 修正バッチ4 (104) probe：写真スポットの被写体・光景の主役の目印（光の輪・柱・名前）
 * Usage: node scripts/probe-fix4-marks.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const errors = [];
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="reef"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving');
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; g.air = 9999; g.env.night = 0; g.pendingSpots.clear(); g.save.spots = []; g.tutDive = false; });
  await page.waitForTimeout(800);
  const m0 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.targetMarks());
  check('M1 潜った直後（ヒントが出る前）は目印がない', m0.length === 0, JSON.stringify(m0));
  // サンゴの根の近くへ
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__; H.teleport(15, -4, 232); H.game.vel.set(0, 0, 0); });
  await page.waitForTimeout(1500);
  const m1 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.targetMarks());
  check('M2 見どころが近い（ヒント）のあと、サンゴの根に水色の輪が出る', m1.some((m) => m.key === 'spot:reef' && m.alpha > 0.05), JSON.stringify(m1));
  // 見どころを正面に捉えて名前
  const lbl = await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const f = H.spots().find((s) => s.id === 'reef'); g.camera.position.set(15, -5, 238); g.camera.lookAt(f.x, f.y, f.z); g.camera.updateMatrixWorld(true); return H.markLabel(); });
  check('M3 照準に入ると「サンゴの根／写真スポット」の名前が出る', !!lbl && lbl.includes('サンゴの根') && lbl.includes('写真スポット'), String(lbl));
  // 撮ったら消える
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.spotShot('', false); });
  await page.waitForTimeout(400);
  const m2 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.targetMarks());
  check('M4 撮影したスポットの輪は消える', !m2.some((m) => m.key === 'spot:reef'), JSON.stringify(m2));
  // 条件に合わないスポット（雨のラグーン）は出さない
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; H.setWeather('rain'); g.spotHinted.add('lagoon'); });
  await page.waitForTimeout(400);
  const m3 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.targetMarks());
  check('M5 撮れない天気のスポット（雨のラグーン）には輪が出ない', !m3.some((m) => m.key === 'spot:lagoon'), JSON.stringify(m3));
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setWeather('sunny'));
  // 光景：気配が出る前は出ない・出たら金色の輪（主役の個体）と、粒子の光景は柱
  const sc = await ev(async () => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const out = {};
    g.scenes.start(['humpback', 'spawning'], { x: 15, z: 250 });
    g.save.clock = 9999; g.env.night = 1;
    const hc = g.scenes.centre.get('humpback');
    H.teleport(hc.x, -6, hc.z - 10);
    await new Promise((r) => setTimeout(r, 600));
    out.before = H.targetMarks().filter((m) => m.key.startsWith('scene:'));
    g.scenes.sensed.add('humpback'); g.scenes.sensed.add('spawning');
    const sp = g.scenes.centre.get('spawning');
    H.teleport(sp.x, -6, sp.z - 12);
    await new Promise((r) => setTimeout(r, 600));
    out.after = H.targetMarks().filter((m) => m.key.startsWith('scene:'));
    g.pendingScenes.set('spawning', { photo: '', pay: 0 });
    await new Promise((r) => setTimeout(r, 400));
    out.photographed = H.targetMarks().filter((m) => m.key === 'scene:spawning');
    return out;
  });
  check('M6 気配が出る前の光景には目印がない', sc.before.length === 0, JSON.stringify(sc.before));
  check('M7 気配が出た粒子の光景（サンゴの一斉産卵）に光の柱が出る', sc.after.some((m) => m.key === 'scene:spawning' && m.pillar && m.alpha > 0.05), JSON.stringify(sc.after));
  check('M8 撮った光景の目印は消える', sc.photographed.length === 0, JSON.stringify(sc.photographed));
  check('M9 ページエラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(bad ? `\n${bad} FAIL` : '\nALL PASS');
  process.exit(bad ? 1 : 0);
})();
