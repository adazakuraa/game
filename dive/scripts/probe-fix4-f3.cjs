/**
 * 修正バッチ4 F4-3 probe: (87)「おはよう」はボート画面に戻って 0.7 秒後 (88) nightOkami 削除・ライトなしで夜の場所を押すと女将さんの小型吹き出し
 * Usage: node scripts/probe-fix4-f3.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
const NL = 'ライトがないと潜れないよ。今日はしおさい亭で休みな。';
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const url = `http://127.0.0.1:${server.address().port}/`;
  async function boot(seed, vp = { width: 390, height: 844 }) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(900);
    return page;
  }
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle'];
  const found = Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }]));
  const base = { found, dives: 3, maxDepth: 5, money: 0, owned: ['spear'], earned: 0, discovered: ['lagoon'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 2, clock: 780, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'repHow', 'kitchen'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const talkOpen = (p) => p.evaluate(() => !document.getElementById('talk').classList.contains('hidden'));
  const miniText = (p) => p.evaluate(() => { const m = document.getElementById('talk-mini'); return m.classList.contains('hidden') ? null : m.querySelector('.tk-text').textContent; });
  const gstate = (p) => p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.state);

  // ===== (88) 2 日目の夜・ライトなし
  let p = await boot(base);
  await p.waitForTimeout(2200);
  check('A1 2 日目の夜・ライトなし：ボート画面に戻っても女将さんの吹き出し（nightOkami）は出ない', !(await talkOpen(p)) && (await miniText(p)) === null);
  const pts = await p.$$('#points .pt');
  check('A2 潜る場所のカードがある', pts.length > 0, String(pts.length));
  await pts[0].click();
  await p.waitForTimeout(400);
  // 1 回の取得で全部見る（ソフト描画の環境では往復が 0.7 秒ほどかかり、3.5 秒の吹き出しが先に消えるため）
  const snap = await p.evaluate(() => { const r = document.getElementById('talk-mini-ring'); const t = document.getElementById('open-kitchen'); const a = r.getBoundingClientRect(), b = t.getBoundingClientRect(); const m = document.getElementById('talk-mini'); return { text: m.classList.contains('hidden') ? null : m.querySelector('.tk-text').textContent, name: m.querySelector('.tk-name').textContent, hidden: r.classList.contains('hidden'), dx: Math.round(a.left + a.width / 2 - (b.left + b.width / 2)), dy: Math.round(a.top + a.height / 2 - (b.top + b.height / 2)), w: Math.round(a.width) }; });
  check('A3 場所を押すと女将さんの小型吹き出し（全文）', snap.text === NL, String(snap.text));
  check('A4 話す人は女将さん', /女将/.test(snap.name), snap.name);
  check('A5 しおさい亭のボタンを指す輪が出る', !snap.hidden && Math.abs(snap.dx) < 30 && Math.abs(snap.dy) < 30, JSON.stringify(snap));
  check('A6 潜水は始まらない（ボート画面のまま）', (await gstate(p)) === 'title', await gstate(p));
  const nm = await p.evaluate(() => document.querySelectorAll('#talk-mini').length);
  await pts[0].click(); await p.waitForTimeout(100);
  check('A7 表示中に連打しても積まれない（1 つのまま）', (await p.evaluate(() => document.querySelectorAll('#talk-mini').length)) === nm && (await miniText(p)) === NL);
  await p.screenshot({ path: path.join(SHOT, 'f43-night-mini-390x844.png') });
  await p.waitForFunction(() => document.getElementById('talk-mini').classList.contains('hidden'), null, { timeout: 8000 });
  check('A8 3.5 秒ほどで消える', true);
  await pts[0].click(); await p.waitForTimeout(400);
  check('A9 もう一度押すとまた出る（毎回）', (await miniText(p)) === NL);
  check('A10 セーブの talked に nightOkami は増えない', !(await p.evaluate(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')).talked)).includes('nightOkami'));
  await p.context().close();

  if (process.env.A_ONLY) { await browser.close(); server.close(); process.exit(0); }
  // 小さい画面・横画面でも吹き出しが読める位置か（ボタンと重ならない）
  for (const [w, h] of [[360, 640], [844, 390]]) {
    const q = await boot(base, { width: w, height: h });
    await (await q.$$('#points .pt'))[0].click();
    await q.waitForTimeout(400);
    const r = await q.evaluate(() => { const m = document.getElementById('talk-mini').getBoundingClientRect(); return { t: m.top, b: m.bottom, l: m.left, r: m.right, w: innerWidth, h: innerHeight }; });
    check(`A11 ${w}x${h}：吹き出しが画面内`, r.t >= 0 && r.b <= r.h && r.l >= 0 && r.r <= r.w, JSON.stringify(r));
    await q.screenshot({ path: path.join(SHOT, `f43-night-mini-${w}x${h}.png`) });
    await q.context().close();
  }

  // ライトがあれば夜でも潜れる
  p = await boot({ ...base, owned: ['spear', 'torch'] });
  await p.waitForTimeout(800);
  await (await p.$$('#points .pt'))[0].click();
  await p.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 30000 }).catch(() => {});
  check('A12 ライトがあれば今どおり夜に潜れる', (await gstate(p)) === 'diving' && (await miniText(p)) !== NL, await gstate(p));
  await p.context().close();

  // 昼は吹き出しなし
  p = await boot({ ...base, clock: 300 });
  await (await p.$$('#points .pt'))[0].click();
  await p.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 30000 }).catch(() => {});
  check('A13 昼は普通に潜れる', (await gstate(p)) === 'diving');
  await p.context().close();

  // ===== (87) チュートリアル直後の夜 → 朝にする → おはよう
  p = await boot({ ...base, day: 1, talked: ['noLight', 'intro:0', 'intro:1', 'praise:0'] });
  await p.evaluate(() => {
    window.__log = [];
    const t0 = performance.now();
    const dawn = document.getElementById('dawn'), talk = document.getElementById('talk');
    const snap = (what) => window.__log.push({ what, t: performance.now() - t0, dawnOn: !dawn.classList.contains('hidden'), talkOpen: !talk.classList.contains('hidden'), text: talk.querySelector('.tk-text').textContent });
    new MutationObserver(() => snap('dawn')).observe(dawn, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => snap('talk')).observe(talk, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => snap('talkText')).observe(talk.querySelector('.tk-text'), { childList: true, characterData: true, subtree: true });
  });
  const waitText = (re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('#talk .tk-text').textContent), re, { timeout: 10000 });
  await waitText('日が暮れた');
  await p.waitForTimeout(300); await p.mouse.click(195, 330);
  await waitText('しおさい亭');
  await p.waitForTimeout(350); await p.click('#open-kitchen');
  await waitText('休んでおいき');
  await p.waitForTimeout(350);
  await p.click('#k-sleep');
  const tClick = await p.evaluate(() => performance.now());
  await p.waitForFunction(() => /おはよう/.test(document.querySelector('#talk .tk-text').textContent) && !document.getElementById('talk').classList.contains('hidden'), null, { timeout: 15000 });
  const lg = await p.evaluate(() => window.__log);
  const dawnEnd = [...lg].reverse().find((e) => e.what === 'dawn' && !e.dawnOn);
  const ohayo = lg.find((e) => /おはよう/.test(e.text) && e.talkOpen);
  const gap = ohayo.t - dawnEnd.t;
  console.log(lg.map((e) => `${Math.round(e.t)} ${e.what} dawn=${e.dawnOn} talk=${e.talkOpen} "${e.text.slice(0, 12)}"`).join('\n'));
  // 押した直後の数コマ（枠を隠すのは次のタスク）は除き、枠が一度隠れてから夜明けが終わるまでは開かない
  const firstHidden = lg.findIndex((e) => e.dawnOn && !e.talkOpen);
  check('B1 夜明けの演出の間、枠は隠れ、夜明けが終わるまで開かない', firstHidden >= 0 && !lg.slice(firstHidden).some((e) => e.dawnOn && e.talkOpen), '');
  check('B2 前の段「休んでおいき」の枠が夜明けの幕の間に残らない', !lg.slice(firstHidden).some((e) => /休んでおいき/.test(e.text) && e.talkOpen));
  check(`B3 「おはよう」はボート画面に戻って 0.7 秒後（${Math.round(gap)}ms。ソフト描画の環境ではコマが 600〜900ms かかり、タイマーも遅れるので上限は 3 秒。下限で「間がある」ことを見る）`, gap >= 650 && gap <= 3000);
  check('B4 そのとき演出の幕はもうない', !ohayo.dawnOn);
  check('B5 しおさい亭は閉じている・ボート画面', await p.evaluate(() => document.getElementById('kitchen').classList.contains('hidden') && !document.getElementById('title').classList.contains('hidden')));
  await p.screenshot({ path: path.join(SHOT, 'f43-ohayo.png') });
  await p.waitForTimeout(400); await p.mouse.click(195, 330);
  await p.waitForFunction(() => document.getElementById('talk').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {});
  check('B6 タップで「おはよう」の段が終わる（次の台本が続くのは普通）', !(await talkOpen(p)) || !/おはよう/.test(await p.evaluate(() => document.querySelector('#talk .tk-text').textContent)));
  await p.context().close();

  // ===== (87) 2 日目以降の夜明け（普通の朝のひとこと）：夜に潜った後を模して朝にする
  p = await boot({ ...base, day: 3, owned: ['spear', 'torch'], talked: [...base.talked] });
  await p.evaluate(() => {
    window.__log = [];
    const t0 = performance.now();
    const dawn = document.getElementById('dawn'), talk = document.getElementById('talk');
    const snap = (what) => window.__log.push({ what, t: performance.now() - t0, dawnOn: !dawn.classList.contains('hidden'), talkOpen: !talk.classList.contains('hidden'), text: talk.querySelector('.tk-text').textContent });
    new MutationObserver(() => snap('dawn')).observe(dawn, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => snap('talk')).observe(talk, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => snap('talkText')).observe(talk.querySelector('.tk-text'), { childList: true, characterData: true, subtree: true });
  });
  await p.waitForTimeout(300);
  await p.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.kitchen.open(); });
  await p.waitForTimeout(400);
  await p.click('#k-sleep');
  await p.waitForFunction(() => window.__log.some((e) => e.talkOpen && !e.dawnOn), null, { timeout: 15000 });
  const lg2 = await p.evaluate(() => window.__log);
  const de2 = [...lg2].reverse().find((e) => e.what === 'dawn' && !e.dawnOn);
  const tk2 = lg2.find((e) => e.talkOpen);
  check(`C1 普通の朝のひとことも演出の後 0.7 秒（${Math.round(tk2.t - de2.t)}ms）`, tk2.t - de2.t >= 650 && tk2.t - de2.t <= 3000 && !lg2.some((e) => e.dawnOn && e.talkOpen), tk2.text);
  await p.context().close();

  check('Z ページエラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} pass`);
  process.exit(bad.length ? 1 : 0);
})();
