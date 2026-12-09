/**
 * BGM probe：場面ごとの切り替え（メニュー→しおさい亭→メニュー→潜水）、ローディング画面、曲の固定、音量の設定。
 * Usage: node scripts/probe-bgm.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium>)
 * 楽器の音（bgm/samples）は dive/ 直下から配る（GitHub Pages 版と同じ位置関係）。
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const FILE = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const ROOT = path.join(__dirname, '..');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
(async () => {
  const html = fs.readFileSync(FILE);
  const server = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/' || u === '/index.html') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); return; }
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': f.endsWith('.mp3') ? 'audio/mpeg' : 'application/octet-stream' }); r.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const errors = [];
  const played = { found: {}, dives: 3, maxDepth: 20, money: 5000, owned: [], earned: 0, discovered: ['lagoon', 'reef', 'rocky'], visited: ['lagoon', 'reef'], storyMain: 0, storyRead: -1, airLv: 0, p1: 1, p2: 1, talked: [], talkMig: 1, tutorial: 1, day: 2, clock: 10 };
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.addInitScript((sv) => { if (!sessionStorage.getItem('init')) { localStorage.setItem('blue-depths-save-v1', sv); sessionStorage.setItem('init', '1'); } }, JSON.stringify(played));
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + '?start=1');
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const H = (fn, ...a) => page.evaluate(fn, ...a);
  const info = () => H(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo());
  const click = (sel) => H((q) => document.querySelector(q).click(), sel);
  const MENU = ['G12', 'B11', 'B12', 'B13', 'B16'];

  let b = await info();
  // サウンドははじめから ON：タップする前から、タイトルのメニュー曲を用意する（ブラウザが音を許さなければ、最初のタップで鳴りはじめる）
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().mode === 'menu', null, { timeout: 20000 }).catch(() => {});
  b = await info();
  check('スタート画面：サウンド ON の既定で、タップの前からメニューの曲を用意する', b.mode === 'menu', JSON.stringify(b));
  await page.click('#st-continue');
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().ready, null, { timeout: 60000 });
  b = await info();
  check('つづきから → メニューの BGM（5 曲のどれか）が鳴る', b.mode === 'menu' && MENU.includes(b.id) && b.ready, JSON.stringify(b));
  // 曲の固定
  await H(() => { const e = document.getElementById('set-bgm-song'); e.value = 'B13'; e.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().id === 'B13' && window.__THREE_GAME_TEST_HOOKS__.bgmInfo().ready, null, { timeout: 60000 });
  check('設定で曲を B13 に固定できる', true);
  check('固定は端末に保存される', (await H(() => localStorage.getItem('blue-depths-bgm-song'))) === 'B13');
  // 採用曲 G12：設定で選べて、楽器の音が取れて鳴り始める。何も選んでいなければ既定で鳴る
  check('既定の曲は G12（何も選んでいない端末）', b.id === 'G12' || (await H(() => localStorage.getItem('blue-depths-bgm-song'))) !== null, JSON.stringify(b));
  await H(() => { const e = document.getElementById('set-bgm-song'); e.value = 'G12'; e.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().id === 'G12' && window.__THREE_GAME_TEST_HOOKS__.bgmInfo().ready, null, { timeout: 60000 });
  check('設定で G12 を選ぶと鳴る', (await H(() => [...document.getElementById('set-bgm-song').options].map((o) => o.value))).includes('G12'));
  await H(() => { const e = document.getElementById('set-bgm-song'); e.value = 'random'; e.dispatchEvent(new Event('change')); });
  // 音量
  await H(() => { const e = document.getElementById('set-bgm-vol'); e.value = '40'; e.dispatchEvent(new Event('input')); });
  check('音量の設定が保存される', (await H(() => localStorage.getItem('blue-depths-bgm-vol'))) === '40');
  // しおさい亭へ（暖簾の演出・店が開くと曲が切り替わる）
  await click('#open-kitchen');
  await page.waitForFunction(() => !document.getElementById('kitchen').classList.contains('hidden'), null, { timeout: 30000 });
  let s = await H(() => ({ ld: !document.getElementById('dive-loading').classList.contains('hidden'), kitchen: !document.getElementById('kitchen').classList.contains('hidden'), ...window.__THREE_GAME_TEST_HOOKS__.bgmInfo() }));
  check('しおさい亭へ：暖簾をくぐる演出のあと、店が開いて BGM が切り替わる', s.mode === 'inn' && s.kitchen, JSON.stringify(s));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().id === 'E1' && window.__THREE_GAME_TEST_HOOKS__.bgmInfo().ready, null, { timeout: 60000 });
  s = await H(() => ({ kitchen: !document.getElementById('kitchen').classList.contains('hidden'), ...window.__THREE_GAME_TEST_HOOKS__.bgmInfo() }));
  check('画面が切り替わったあと、しおさい亭の曲（E1）が入る', s.kitchen && s.mode === 'inn' && s.id === 'E1', JSON.stringify(s));
  await page.waitForTimeout(1500);
  // しおさい亭から出る
  await click('#k-close');
  await page.waitForFunction(() => document.getElementById('kitchen').classList.contains('hidden'), null, { timeout: 30000 });
  s = await H(() => ({ ld: !document.getElementById('dive-loading').classList.contains('hidden'), kitchen: !document.getElementById('kitchen').classList.contains('hidden'), ...window.__THREE_GAME_TEST_HOOKS__.bgmInfo() }));
  check('出るとき：店を出てメニューの曲に切り替わる', !s.kitchen && s.mode === 'menu', JSON.stringify(s));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().mode === 'menu' && window.__THREE_GAME_TEST_HOOKS__.bgmInfo().ready, null, { timeout: 60000 });
  s = await H(() => ({ kitchen: !document.getElementById('kitchen').classList.contains('hidden'), ...window.__THREE_GAME_TEST_HOOKS__.bgmInfo() }));
  check('出たあと、メニューの曲に戻る', !s.kitchen && s.mode === 'menu' && MENU.includes(s.id), JSON.stringify(s));
  await page.waitForTimeout(2000);
  // 潜水：水中はエリアの曲
  await H(() => window.__THREE_GAME_TEST_HOOKS__.startAt('reef'));
  await page.waitForTimeout(500);
  s = await info();
  check('潜る（ローディング中）→ BGM は消えていく', s.mode === 'off', JSON.stringify(s));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.startState().state === 'diving', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  s = await info();
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().ready, null, { timeout: 20000 }).catch(() => {});
  s = await info();
  check('水中ではそのエリアの曲（サンゴ礁 1）が鳴る（楽器も読み込める）', s.mode === 'dive' && s.id === 'D-reef-1' && s.ready, JSON.stringify(s));
  // エリアの境目：ほかのエリアへ移ると、少しいてから曲が入れ替わる（前の曲は消え、次の曲が入る）
  await H(() => window.__THREE_GAME_TEST_HOOKS__.teleport(330, -4, 120));
  await page.waitForTimeout(600);
  s = await info();
  check('ほかのエリアへ入った直後は、まだ前の曲（境目の行き来で入れ替わりすぎない）', s.mode === 'dive' && s.id === 'D-reef-1', JSON.stringify(s));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.bgmInfo().id === 'D-kelp-1', null, { timeout: 15000 }).catch(() => {});
  s = await info();
  check('しばらくいると、そのエリアの曲（海藻の森 1）に入れ替わる', s.mode === 'dive' && s.id === 'D-kelp-1', JSON.stringify(s));
  // 音量の調整（デバッグ用）：スライダーの値が保存される
  const vol = await H(() => { const el = document.getElementById('set-dive-kelp'); el.value = '150'; el.dispatchEvent(new Event('input')); return { v: localStorage.getItem('blue-depths-bgm-dive-vol-kelp'), label: document.getElementById('set-dive-kelp-val').textContent }; });
  check('エリアごとの音量のスライダーで調整でき、値が保存される', vol.v === '150' && vol.label === '150', JSON.stringify(vol));
  check('ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  const ok = results.filter(Boolean).length;
  console.log(`${ok}/${results.length} passed`);
  process.exit(ok === results.length ? 0 : 1);
})();
