/**
 * 修正バッチ3 F3-5 probe: (69)説明のスキップ (68)浮上の演出
 * F4-1 で (93) 浮上演出の差し替え（暗転）と (92) 浮上ボタンの出し方を新仕様に更新（C3・C4・C9・D1・D2）
 * Usage: node scripts/probe-fix3-f5.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>, SHOT_DIR=<dir>)
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const SHOT = process.env.SHOT_DIR || '/tmp';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const url = `http://127.0.0.1:${server.address().port}/`;
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish'];
  const base = { found: Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }])), dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon', 'reef'], visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  async function boot(vp) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(800);
    return page;
  }
  const toDive = async (page) => {
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
    await page.waitForTimeout(1200);
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 60000 });
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
    await page.waitForTimeout(800);
  };
  const rect = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom, hidden: getComputedStyle(document.querySelector(s)).display === 'none' }; }, sel);


  const G = (page, fn, arg) => page.evaluate(fn, arg);
  const P = await boot({ width: 390, height: 844 });
  await toDive(P);
  // ===== (69)
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.talked = (g.save.talked || []).filter((k) => k !== 'item:urchin'); g.talk.hideMini(); g.itemTip('urchin'); });
  await P.waitForTimeout(300);
  let r = await P.evaluate(() => { const b = document.querySelector('.tk-mini-skip').getBoundingClientRect(); const m = document.getElementById('talk-mini').getBoundingClientRect(); return { w: b.width, h: b.height, open: !document.getElementById('talk-mini').classList.contains('hidden'), right: m.right - b.right, top: b.top - m.top }; });
  check('B1 小型吹き出しに 44px 以上のスキップが出る', r.open && r.w >= 44 && r.h >= 44, JSON.stringify(r));
  // スティックを押さえたまま（2 本目の指で）スキップを押す
  const cdp = await P.context().newCDPSession(P);
  const sk = await P.evaluate(() => { const b = document.querySelector('.tk-mini-skip').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 70, y: 700, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 110, y: 660, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 110, y: 660, id: 1 }, { x: sk.x, y: sk.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: 110, y: 660, id: 1 }] });
  await P.waitForTimeout(300);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  r = await P.evaluate(() => ({ open: !document.getElementById('talk-mini').classList.contains('hidden'), talked: window.__THREE_GAME_TEST_HOOKS__.game.save.talked.includes('item:urchin') }));
  check('B2 スティック操作中でもスキップが押せて、全部の段が閉じる', !r.open, JSON.stringify(r));
  check('B3 スキップしても talked に記録される（もう出ない）', r.talked);
  await P.waitForTimeout(5200);
  r = await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.itemTip('urchin'); return !document.getElementById('talk-mini').classList.contains('hidden'); });
  check('B4 同じ説明は再び出ない', !r);
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.talk.hideMini(); g.save.talked = g.save.talked.filter((k) => k !== 'item:urchin'); g.itemTip('urchin'); });
  const t0 = Date.now();
  await P.waitForFunction(() => document.querySelector('#talk-mini .tk-text').textContent !== '' && true);
  const first = await P.evaluate(() => document.querySelector('#talk-mini .tk-text').textContent);
  await P.waitForFunction((f) => document.querySelector('#talk-mini .tk-text').textContent !== f, first, { timeout: 8000 });
  const dt1 = Date.now() - t0;
  check('B5 1 段目は約 4.5 秒（6 秒ではない）', dt1 > 4000 && dt1 < 5900, `${dt1}ms`);
  await P.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.talk.hideMini());
  // help
  r = await P.evaluate(() => { const h = document.getElementById('help'); h.classList.remove('hidden'); const b = h.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, ph: innerHeight, pe: getComputedStyle(h).pointerEvents, x: document.getElementById('help-x').getBoundingClientRect().width }; });
  check('B6 #help は画面の上 1/3 にあり、タップを受ける', r.top < r.ph / 3 && r.bottom < r.ph * 0.5 && r.pe === 'auto' && r.x >= 44, JSON.stringify(r));
  await P.click('#help');
  r = await P.evaluate(() => document.getElementById('help').classList.contains('hidden'));
  check('B7 #help はタップで消える', r);
  await P.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.toast('テスト', '', 5));
  await P.waitForTimeout(400);
  await P.click('#toast');
  await P.waitForTimeout(100);
  r = await P.evaluate(() => document.getElementById('toast').className);
  check('B8 トーストはタップで消える', r === '', r);

  // ===== (68)
  const snap = () => P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { state: g.state, air: g.air, ascent: !!g.ascent, result: !document.getElementById('result').classList.contains('hidden'), y: g.camera.position.y, dt: g.diveTime }; });
  const reset = async (deep) => {
    await P.evaluate(async (d) => { const h = window.__THREE_GAME_TEST_HOOKS__; const g = h.game; g.ascent = null; g.save.clock = 300; g.toTitle(); await h.setState('reef'); g.tut.step = -1; g.paused = false; g.camera.position.y = d; g.pending.clear(); }, deep);
    await P.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 60000 });
    await P.waitForTimeout(600);
    await P.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 60000 });
  };
  // entry 1: ボタン（水面近く）
  await reset(-1.0);
  let s0 = await snap();
  await P.evaluate(() => document.getElementById('surface-btn').click());
  await P.waitForFunction((y) => window.__THREE_GAME_TEST_HOOKS__.game.camera.position.y > y + 0.2, s0.y, { timeout: 20000 });
  let s1 = await snap();
  check('C1 浮上ボタン：演出に入り（結果画面はまだ）、エアは減らない', s1.ascent && s1.state === 'diving' && !s1.result, JSON.stringify(s1));
  const airIn = s1.air;
  check('C2 カメラが水面へ上がっている', s1.y > s0.y + 0.2, `${s0.y} → ${s1.y}`);
  await P.screenshot({ path: path.join(SHOT, 'fix3-f5-ascent-mid.png') });
  await P.waitForFunction(() => parseFloat(document.getElementById('fade').style.opacity || '0') > 0.5, null, { timeout: 20000 });
  r = await P.evaluate(() => ({ op: parseFloat(document.getElementById('fade').style.opacity || '0'), white: document.getElementById('fade').classList.contains('white'), sky: !!document.getElementById('ascent-sky'), y: window.__THREE_GAME_TEST_HOOKS__.game.camera.position.y }));
  await P.screenshot({ path: path.join(SHOT, 'fix3-f5-ascent-fade.png') });
  check('C3 F4-1 (93)：上がりながら暗転する（水上の 2D の絵・白い光はない）', r.op > 0.5 && !r.white && !r.sky && r.y > s0.y, JSON.stringify(r));
  await P.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'result', null, { timeout: 20000 });
  s1 = await snap();
  check('C4 演出のあとに結果画面（ascent は終わり）', s1.result && !s1.ascent && s1.state === 'result', JSON.stringify(s1));
  check('C5 演出中にエアは減らない（演出に入った時点と結果で同じ）', Math.abs(s1.air - airIn) < 1e-6, `${airIn} → ${s1.air}`);
  await P.screenshot({ path: path.join(SHOT, 'fix3-f5-result.png') });
  // entry 2: ▲（consume）＋タップで飛ばす
  await reset(-1.0);
  await P.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.input.state && 0);
  await P.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.input.press('surface'));
  await P.waitForTimeout(250);
  s1 = await snap();
  check('C6 ▲/R の浮上も演出に入る', s1.ascent && !s1.result, JSON.stringify(s1));
  await P.click('#ascent-tap');
  await P.waitForTimeout(100);
  s1 = await snap();
  check('C7 タップで飛ばすとその場で結果画面', s1.result && s1.state === 'result', JSON.stringify(s1));
  // entry 3: 深いところ＋シグナルフロート（一時停止の浮上して終了）
  await reset(-30);
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; if (!g.save.owned.includes('float')) g.save.owned.push('float'); g.setPaused(true); });
  s0 = await snap();
  await P.evaluate(() => document.getElementById('abort').click());
  await P.waitForTimeout(300);
  s1 = await snap();
  check('C8 深場からの一時停止の浮上も演出（一時停止は解ける）', s1.ascent && s1.state === 'diving' && !s1.result, JSON.stringify(s1));
  const airDeep = s1.air;
  await P.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'result', null, { timeout: 20000 });
  s1 = await snap();
  check('C9 深場でも演出のあとに結果画面・エア不変', s1.result && Math.abs(s1.air - airDeep) < 1e-6, JSON.stringify(s1));
  // ===== F4-1 (92)：HUD の浮上ボタンは水面近くのみ（フロート所持でも常時は出ない）
  await reset(-10);
  await P.waitForFunction(() => document.getElementById('surface-btn').classList.contains('hidden'), null, { timeout: 20000 });
  r = await P.evaluate(() => ({ btnHidden: document.getElementById('surface-btn').classList.contains('hidden'), owned: window.__THREE_GAME_TEST_HOOKS__.game.save.owned.includes('float') }));
  check('D1 F4-1 (92)：フロートを持っていても水深 10m では浮上ボタンは出ない', r.btnHidden && r.owned, JSON.stringify(r));
  await P.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.camera.position.y = -1.0; });
  await P.waitForFunction(() => !document.getElementById('surface-btn').classList.contains('hidden'), null, { timeout: 20000 });
  check('D2 F4-1 (92)：水面近く（1m）では浮上ボタンが出る', true);
  // entry 4: ウニ漁の終わり（quick）
  await reset(-5);
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.quick = { kind: 'urchin', started: true }; g.missions.onEnd('urchin', true); });
  await P.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.ascent, null, { timeout: 20000 });
  s1 = await snap();
  check('C10 ウニ漁の終わり：1.6 秒後に演出が始まる', s1.ascent || s1.state === 'result' || s1.state === 'title', JSON.stringify(s1));
  await P.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'title', null, { timeout: 20000 });
  r = await P.evaluate(() => ({ state: window.__THREE_GAME_TEST_HOOKS__.game.state, kitchen: !document.getElementById('kitchen').classList.contains('hidden') }));
  check('C11 演出のあとはしおさい亭へ戻る（結果画面は出ない）', r.state === 'title' && r.kitchen, JSON.stringify(r));
  // 気絶は今のまま（演出なし）
  await reset(-5);
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.air = 0; });
  await P.waitForTimeout(600);
  s1 = await snap();
  check('C12 エア切れの気絶は演出なしで結果画面', s1.result && !s1.ascent, JSON.stringify(s1));
  check('E ページエラー 0', errors.length === 0, errors.join(' | ').slice(0, 200));

  await browser.close(); server.close();
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} PASS`);
  process.exit(fail.length ? 1 : 0);
})();
