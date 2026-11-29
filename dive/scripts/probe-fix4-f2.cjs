/**
 * 修正バッチ4 F4-2 probe: (79) ドックを下へ (83) しおさい亭の✕・空の枠なし
 * Usage: node scripts/probe-fix4-f2.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish', 'bluetang', 'moorishidol', 'butterfly', 'parrotfish', 'chromis', 'lionfish', 'moray', 'lobster'];
  const found = Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }]));
  const seed = { found, dives: 3, maxDepth: 5, money: 500, owned: ['spear', 'torch'], rep: 3, story: 2, earned: 0, discovered: ['lagoon'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'nightOkami', 'repHow', 'kitchen'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  async function boot(vp) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1200);
    return page;
  }
  // (79) ドックの下端と画面の下端の距離
  for (const [w, h, expect] of [[390, 844, 6], [360, 640, 6]]) {
    const p = await boot({ width: w, height: h });
    const d = await p.evaluate(() => { const r = document.querySelector('#title .dock').getBoundingClientRect(); return { bottom: r.bottom, vh: innerHeight, h: r.height }; });
    check(`A1 ${w}x${h}：ドック下端と画面下端の距離 ${Math.round(d.vh - d.bottom)}px（${expect}px）`, Math.abs(d.vh - d.bottom - expect) <= 1.5);
    check(`A2 ${w}x${h}：ドックの高さは 60px 以上`, d.h >= 60 - 1, String(d.h));
    await p.screenshot({ path: path.join(SHOT, `f42-boat-${w}x${h}.png`) });
    await p.context().close();
  }
  {
    const p = await boot({ width: 844, height: 390 });
    const d = await p.evaluate(() => { const r = document.querySelector('#title .dock').getBoundingClientRect(); return { right: r.right, w: innerWidth, bottom: r.bottom, vh: innerHeight }; });
    check('A3 844x390：横画面は右の列のまま（右端が画面内）', d.right <= d.w + 1);
    await p.screenshot({ path: path.join(SHOT, 'f42-boat-844x390.png') });
    await p.context().close();
  }
  // (83) しおさい亭 3 タブ
  {
    const p = await boot({ width: 390, height: 844 });
    await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.kitchen.open());
    await p.waitForTimeout(500);
    for (const tab of ['orders', 'work', 'shop']) {
      await p.click(`[data-ktab="${tab}"]`); await p.waitForTimeout(250);
      const i = await p.evaluate(() => {
        const empties = [...document.querySelectorAll('#kitchen .k-body > .k-pane:not([hidden]) .k-list, #kitchen .k-buff')].filter((e) => e.offsetParent !== null && !e.textContent.trim()).map((e) => e.id || e.className);
        const c = document.getElementById('k-close').getBoundingClientRect(), hd = document.querySelector('#kitchen .k-head').getBoundingClientRect();
        return { empties, goBtn: !!document.querySelector('#kitchen .k-go'), inHead: c.top >= hd.top && c.bottom <= hd.bottom + 1, w: c.width, h: c.height };
      });
      check(`B1 ${tab}：見えているのに空の枠がない`, i.empties.length === 0, JSON.stringify(i.empties));
      check(`B2 ${tab}：下の「潜りに行く」ボタンがなく、✕が見出しの中（${Math.round(i.w)}x${Math.round(i.h)}）`, !i.goBtn && i.inHead);
      await p.screenshot({ path: path.join(SHOT, `f42-kitchen-${tab}.png`) });
    }
    await p.click('#k-close'); await p.waitForTimeout(400);
    check('B3 ✕でボート画面に戻る', await p.evaluate(() => document.getElementById('kitchen').classList.contains('hidden')));
    await p.context().close();
  }
  check('Z コンソールエラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  const f = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})();
