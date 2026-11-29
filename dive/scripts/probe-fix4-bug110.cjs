/**
 * 不具合 110：潜水中、編集長の吹き出し（小型）の「スキップ」を押すと図鑑が開く。
 * 実機のタッチ（touchstart/touchend → 互換の mouse/click）で、吹き出しが消えた直後の click が下の図鑑ボタンに落ちないことを確認する。
 * Usage: node scripts/probe-fix4-bug110.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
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
    const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
    await page.waitForTimeout(1200);
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 60000 });
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
    await page.waitForTimeout(500);
    return page;
  }
  const state = (p) => p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.state);
  const center = (p, sel) => p.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, sel);
  const miniOpen = (p) => p.evaluate(() => !document.getElementById('talk-mini').classList.contains('hidden'));
  const showEditor = (p, seq) => p.evaluate((n) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.talk.hideMini(); const L = []; for (let i = 0; i < n; i++) L.push({ who: 'editor', text: `編集長の話 ${i + 1}。ここは潜水中の小型吹き出し。` }); g.talk.showMiniSeq(L, 30); }, seq);

  for (const [label, vp] of (process.env.VPS ? JSON.parse(process.env.VPS) : [['縦 390x844', { width: 390, height: 844 }], ['横 844x390', { width: 844, height: 390 }], ['縦 360x640', { width: 360, height: 640 }], ['横 667x375', { width: 667, height: 375 }], ['横 640x360', { width: 640, height: 360 }], ['横 568x320', { width: 568, height: 320 }]])) {
    const P = await boot(vp);
    check(`[${label}] 潜水中`, (await state(P)) === 'diving');
    await showEditor(P, 3);
    await P.waitForTimeout(300);
    // スキップを実際のタッチで押す（互換 click は指を離した位置に出る）
    const sk = await center(P, '.tk-mini-skip');
    const under = await P.evaluate(({ x, y }) => { document.getElementById('talk-mini').style.display = 'none'; const e = document.elementFromPoint(x, y); document.getElementById('talk-mini').style.display = ''; return e ? (e.id || e.className || e.tagName) : null; }, sk);
    const ov = await P.evaluate(() => { const a = document.querySelector('.tk-mini-skip').getBoundingClientRect(), b = document.getElementById('dex-chip').getBoundingClientRect(); return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom); });
    console.log(`  dex-chip と重なる: ${ov}`);
    console.log(`  skip=(${sk.x | 0},${sk.y | 0}) その真下の要素: ${under}`);
    // スキップと図鑑ボタンが重なる所があれば、その重なりの中心を押す（実機では指の当たる範囲が広い）。なければ中心
    const hit = await P.evaluate(() => { const a = document.querySelector('.tk-mini-skip').getBoundingClientRect(), b = document.getElementById('dex-chip').getBoundingClientRect(); const l = Math.max(a.left, b.left), r = Math.min(a.right, b.right), t = Math.max(a.top, b.top), bt = Math.min(a.bottom, b.bottom); return l < r && t < bt ? { x: (l + r) / 2, y: (t + bt) / 2, overlap: true } : null; });
    console.log(`  スキップと図鑑ボタンの重なり: ${hit ? `あり (${hit.x | 0},${hit.y | 0}) を押す` : 'なし'}`);
    await P.touchscreen.tap((hit || sk).x, (hit || sk).y);
    await P.waitForTimeout(500);
    check(`[${label}] スキップで吹き出しが閉じる`, !(await miniOpen(P)));
    check(`[${label}] スキップで図鑑が開かない`, (await state(P)) === 'diving', `state=${await state(P)}`);
    // 本文タップで次の段へ（F3-5 の「タップで閉じられる」性質）
    await showEditor(P, 2);
    await P.waitForTimeout(300);
    const bd = await P.evaluate(() => { const m = document.getElementById('talk-mini').getBoundingClientRect(); return { x: m.x + 30, y: m.y + m.height / 2 }; });
    await P.touchscreen.tap(bd.x, bd.y);
    await P.waitForTimeout(400);
    const t2 = await P.evaluate(() => document.querySelector('#talk-mini .tk-text').textContent);
    check(`[${label}] 本文タップで次の段へ`, t2.includes('2') && (await miniOpen(P)), t2);
    await P.touchscreen.tap(bd.x, bd.y);
    await P.waitForTimeout(400);
    check(`[${label}] 最後の段のタップで閉じる・図鑑は開かない`, !(await miniOpen(P)) && (await state(P)) === 'diving');
    // 図鑑ボタン本来の開閉
    const dc = await center(P, '#dex-chip');
    await P.touchscreen.tap(dc.x, dc.y);
    await P.waitForTimeout(500);
    check(`[${label}] 図鑑ボタンのタップで図鑑が開く`, (await state(P)) === 'dex', `state=${await state(P)}`);
    await P.context().close();
  }
  check('ページエラー 0', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(bad ? `\n${bad} 件 FAIL` : '\n全部 PASS');
  process.exit(bad ? 1 : 0);
})();
