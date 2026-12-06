/**
 * スタート画面とローディング画面（エリアを選ぶ → 約 2 秒 → 潜る）の probe。
 * Usage: node scripts/probe-loading.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium>, PROBE_SHOTS=<dir>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const FILE = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const SHOTS = process.env.PROBE_SHOTS || '';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(FILE);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  async function open(url, vp, save) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    if (save) await ctx.addInitScript((sv) => { if (!sessionStorage.getItem('init')) { localStorage.setItem('blue-depths-save-v1', sv); sessionStorage.setItem('init', '1'); } }, JSON.stringify(save));
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base + url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    return { ctx, page };
  }
  const H = (page, fn, ...a) => page.evaluate(fn, ...a);
  const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel); // 会話の窓が重なっていても押す
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const played = { found: {}, dives: 3, maxDepth: 20, money: 5000, owned: [], earned: 0, discovered: ['lagoon', 'reef', 'rocky'], visited: ['lagoon', 'reef'], storyMain: 0, storyRead: -1, airLv: 0, p1: 1, p2: 1, talked: [], talkMig: 1, tutorial: 1, day: 2, clock: 10 };

  // ① 初回起動：ニューゲームだけ → おすすめの札 → プロローグ
  {
    const { ctx, page } = await open('?start=1', { width: 390, height: 844 });
    const st = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.startState());
    check('①キーなしで起動 → start・セーブなし', st.state === 'start' && !st.hasSave);
    await page.click('#st-new');
    check('②おすすめの札が出る', await H(page, () => !document.getElementById('recommend').classList.contains('hidden')));
    await page.click('#rc-go');
    await page.waitForFunction(() => !document.getElementById('prologue').classList.contains('hidden'), null, { timeout: 30000 });
    check('②プロローグへ', true);
    await ctx.close();
  }
  // ③ セーブあり：つづきから → エリアを選ぶ → ローディング → 潜る
  {
    const { ctx, page } = await open('?start=1', { width: 844, height: 390 }, played);
    await page.click('#st-continue');
    await page.waitForTimeout(500);
    check('③つづきから → ボート画面', await H(page, () => !document.getElementById('title').classList.contains('hidden')));
    check('③ボート・水上の部品が残っていない', await H(page, () => !document.getElementById('sail-hud') && !document.getElementById('set-boat')));
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.startAt('reef'));
    await page.waitForTimeout(300);
    const ld = await H(page, () => ({ shown: !document.getElementById('dive-loading').classList.contains('hidden'), name: document.getElementById('ld-name').textContent }));
    check('④エリアを選ぶとローディング画面が出る', ld.shown && ld.name.length > 0, JSON.stringify(ld));
    await shot(page, 'loading');
    const t0 = Date.now();
    await page.waitForFunction(() => document.getElementById('dive-loading').classList.contains('hidden'), null, { timeout: 30000 });
    const dt = Date.now() - t0 + 300;
    check('④約 2 秒でローディングが消える', dt > 1200 && dt < 6000, `${dt}ms`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.startState().state === 'diving', null, { timeout: 60000 });
    check('④潜水が始まる', true);
    await page.waitForTimeout(1500);
    await shot(page, 'diving');
    await ctx.close();
  }
  check('ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  const ok = results.filter(Boolean).length;
  console.log(`${ok}/${results.length} passed`);
  process.exit(ok === results.length ? 0 : 1);
})();
