/**
 * 修正バッチ4 (104)→(115)(116改) probe：写真スポット・光景の対象の知らせ方
 * 旧仕様（光の輪・光の柱）は (115) で廃止。残るのは照準を合わせたときの名前表示と、
 * 近づいたときのズームイン（probe-fix4-spotzoom.cjs で確認）。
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
  await page.evaluate(() => document.querySelector('[data-dp="dropoff"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 240000 });
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; g.air = 9999; g.env.night = 0; g.pendingSpots.clear(); g.save.spots = []; g.tutDive = false; g.clueSaid = true; g.scenes.stop(); });

  check('M1 光の輪・柱の仕組み（targetMarks）はない', (await ev(() => typeof window.__THREE_GAME_TEST_HOOKS__.targetMarks)) === 'undefined');
  // 沈没船の焦点を照準に入れて名前（(104) の名前表示は残る）
  const lbl = await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const f = H.spots().find((s) => s.id === 'wreck'); g.camera.position.set(f.x, f.y + 1, f.z + 10); g.yaw = Math.PI; g.pitch = 0; g.camera.lookAt(f.x, f.y, f.z); g.camera.updateMatrixWorld(true); return H.markLabel(); });
  check('M2 照準に入ると「沈没船／写真スポット」の名前が出る', !!lbl && lbl.includes('沈没船') && lbl.includes('写真スポット'), String(lbl));
  check('M3 ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
