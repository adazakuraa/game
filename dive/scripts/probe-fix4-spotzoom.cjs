/**
 * (115)(116改)(117) probe：写真スポット・光景の目印の変更
 * - (115) (104) の光の輪・光の柱（targetMarks）は廃止されている
 * - (116改) 未撮影のスポット／出現中の光景に 35m まで近づくと、カメラがズームインして編集長の吹き出しが出て、視点が戻る（潜水ごとに各対象 1 回）
 * - (117) サンゴの根の写真スポットがない。既存セーブの 'reef' の記録は読み込み時に取り除かれる
 * Usage: node scripts/probe-fix4-spotzoom.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  // spots に廃止済みの 'reef' を入れておく（(117) の読み込み時の除去を見る）
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, spots: ['reef'] };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // ---- (117) スポット一覧と既存セーブの除去
  const spotIds = await ev(() => window.__THREE_GAME_TEST_HOOKS__.spots().map((s) => s.id));
  check('Z1 写真スポットにサンゴの根（reef）がない', !spotIds.includes('reef'), spotIds.join(','));
  const savedSpots = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.save.spots ?? []);
  check('Z2 既存セーブの reef の記録が読み込み時に取り除かれる', !savedSpots.includes('reef'), JSON.stringify(savedSpots));

  // ---- (115) 目印（targetMarks）の廃止
  const hasMarksHook = await ev(() => typeof window.__THREE_GAME_TEST_HOOKS__.targetMarks);
  check('Z3 光の輪・柱の仕組み（targetMarks）が残っていない', hasMarksHook === 'undefined', hasMarksHook);

  // ---- 潜水の準備（ドロップオフ＝沈没船のスポット）
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="dropoff"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 240000 });
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.tutDive = false; g.paused = false; g.air = 9999; g.env.night = 0; g.clueSaid = true; g.scenes.stop(); g.save.spots = []; g.pendingSpots.clear(); g.talk.hideMini(); });
  await page.waitForTimeout(1000);

  // ---- (116改) 遠いうちはズームしない
  const z0 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom());
  check('Z4 入口付近（対象から遠い）ではズームインしない', z0 === null, JSON.stringify(z0));
  const fov0 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.camera.fov);

  // ---- (116改) 沈没船に近づくとズームイン＋吹き出し
  const wreck = await ev(() => window.__THREE_GAME_TEST_HOOKS__.spots().find((s) => s.id === 'wreck'));
  await ev((f) => { const H = window.__THREE_GAME_TEST_HOOKS__; H.teleport(f.x + 18, f.y + 1, f.z + 18); H.game.vel.set(0, 0, 0); }, wreck);
  let zoomKey = null;
  try {
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom(), null, { timeout: 150000 });
    zoomKey = await ev(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom());
  } catch { /* timeout: FAIL として記録 */ }
  check('Z5 沈没船に近づくとズームインが始まる', !!zoomKey && zoomKey.key === 'spot:wreck', JSON.stringify(zoomKey));
  const miniText = await ev(() => { const m = document.getElementById('talk-mini'); return m && !m.classList.contains('hidden') ? m.querySelector('.tk-text').textContent : null; });
  check('Z6 吹き出しは「沈没船があるぞ」', miniText === '沈没船があるぞ', String(miniText));
  // ズームが進むまで待ってから視野を測る（開始直後はまだ元の視野）
  let fovZoom = fov0;
  try {
    await page.waitForFunction((f0) => window.__THREE_GAME_TEST_HOOKS__.game.camera.fov < f0 * 0.75, fov0, { timeout: 60000 });
    fovZoom = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.camera.fov);
  } catch { /* timeout: FAIL として記録 */ }
  check('Z7 ズーム中は視野が狭くなる', fovZoom < fov0 * 0.75, `fov0=${fov0} fov=${fovZoom}`);

  // ---- 視点が戻る（視野が元に戻り、ズームは終わる）
  let ended = false;
  try { await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom() === null, null, { timeout: 150000 }); ended = true; } catch { /* timeout */ }
  const fovBack = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.camera.fov);
  check('Z8 ズームが終わって視野が元に戻る', ended && Math.abs(fovBack - fov0) < 0.5, `ended=${ended} fov0=${fov0} fov=${fovBack}`);
  const shown1 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.zoomShown());
  check('Z9 出した対象が記録される', shown1.includes('spot:wreck'), JSON.stringify(shown1));

  // ---- 同じ対象には同じ潜水で 2 回出ない
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.talk.hideMini(); g.checkSpotZoom(); });
  const zAgain = await ev(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom());
  check('Z10 同じスポットには 2 回出ない', zAgain === null, JSON.stringify(zAgain));

  // ---- (116改) 光景も同様（ザトウクジラの親子）
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.scenes.start(['humpback'], { x: 15, z: 250 }); const c = g.scenes.centre.get('humpback'); H.teleport(c.x, -6, c.z - 60); g.vel.set(0, 0, 0); });
  await page.waitForTimeout(1000);
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const q = g.scenes.starPositions('humpback')[0]; H.teleport(q.x + 12, q.y, q.z + 12); g.vel.set(0, 0, 0); g.talk.hideMini(); });
  let sceneZoom = null;
  try {
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom(), null, { timeout: 150000 });
    sceneZoom = await ev(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom());
  } catch { /* timeout */ }
  check('Z11 光景の主役に近づくとズームインが始まる', !!sceneZoom && sceneZoom.key === 'scene:humpback', JSON.stringify(sceneZoom));
  const sceneMini = await ev(() => { const m = document.getElementById('talk-mini'); return m && !m.classList.contains('hidden') ? m.querySelector('.tk-text').textContent : null; });
  check('Z12 光景の吹き出しが出る', sceneMini === 'ザトウクジラの親子だぞ', String(sceneMini));
  try { await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.spotZoom() === null, null, { timeout: 150000 }); } catch { /* timeout */ }

  check('Z13 ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
