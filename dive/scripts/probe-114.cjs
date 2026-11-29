/**
 * (114) probe：潜水中には操作説明を出さない（チュートリアルの潜水だけ例外）。
 * - 通常の潜水：道具を持っていても開始直後に道具の説明の小型吹き出しは出ず、item:<id> の印も付かない。操作説明の一覧 #help の要素がない
 * - ウニ漁：初めてでも操作説明の小型吹き出しは出ない（開始の案内の文＝依頼の内容は出る）
 * - チュートリアルの潜水：コーチ（操作の案内）は今までどおり出る
 * Usage: node scripts/probe-114.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  async function boot(seed, vp = { width: 390, height: 844 }) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    if (seed) await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    return page;
  }
  const ev = (page, fn, arg) => page.evaluate(fn, arg);
  const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')));
  // 小型吹き出しに出た文を全部記録する
  const watchMini = (page) => page.evaluate(() => {
    window.__minilog = [];
    const m = document.getElementById('talk-mini');
    const f = () => { if (!m.classList.contains('hidden')) { const t = m.textContent; if (window.__minilog[window.__minilog.length - 1] !== t) window.__minilog.push(t); } };
    new MutationObserver(f).observe(m, { childList: true, subtree: true, characterData: true, attributes: true });
  });
  const OPS = /持ち替えボタン|ライトボタン|高速移動ボタン|銛ボタン|一時停止のメニューから浮上|マップに点で出る/;

  // ============ A. 通常の潜水：道具の説明は出ない
  const ids = ['gardeneel', 'stingray'];
  const base = { found: Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }])), dives: 3, maxDepth: 5, money: 0, owned: ['spear', 'torch', 'scooter'], earned: 0, discovered: ['lagoon', 'reef'], visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  let page = await boot(base);
  await page.click('#points .pt');
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000 });
  await watchMini(page);
  await page.waitForTimeout(6000);
  const logA = await ev(page, () => window.__minilog);
  check('A1 (114) 手銛・ライト・スクーターを持って潜っても、操作説明の小型吹き出しは出ない', !logA.some((t) => OPS.test(t)), JSON.stringify(logA));
  const svA = await saved(page);
  check('A2 (114) item:<id> の印は付かない（表示自体を止めた）', !(svA.talked || []).some((k) => k.startsWith('item:')), JSON.stringify(svA.talked));
  check('A3 (114) 操作説明の一覧 #help の要素がない', await ev(page, () => document.getElementById('help') === null));

  // ============ B. ウニ漁：初めてでも操作説明は出ない
  await ev(page, () => window.__THREE_GAME_TEST_HOOKS__.beginUrchin(1500));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.missions.active?.kind === 'urchin', null, { timeout: 20000 });
  await page.waitForTimeout(4000);
  const logB = await ev(page, () => window.__minilog);
  check('B1 (114) 初めてのウニ漁でも操作説明の小型吹き出しは出ない', !logB.some((t) => OPS.test(t) || t.includes('ウニに近づくと、銛のボタンが')), JSON.stringify(logB));
  const svB = await saved(page);
  check('B2 (114) item:urchin の印も付かない', !(svB.talked || []).includes('item:urchin'), JSON.stringify(svB.talked));
  const toastB = await ev(page, () => document.getElementById('toast').textContent);
  check('B3 ウニ漁そのものは始まっている（依頼の表示が出る）', await ev(page, () => !document.getElementById('mission').classList.contains('hidden')), toastB.slice(0, 40));
  await page.context().close();

  // ============ C. チュートリアルの潜水：コーチは出る
  page = await boot(null);
  await page.waitForFunction(() => { const p = document.getElementById('prologue'); return p && !p.classList.contains('hidden') && document.getElementById('pr-text').textContent.length > 0; }, null, { timeout: 60000 });
  // プロローグは 4 枚。クリックの間隔を空けて送る（遅い環境では文の変化待ちが不安定なため）
  for (let i = 0; i < 4; i++) {
    await ev(page, () => document.getElementById('pr-go').click());
    await page.waitForTimeout(3000);
  }
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving' && !window.__THREE_GAME_TEST_HOOKS__.game.paused, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  const c = await ev(page, () => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const coach = document.getElementById('coach');
    return { tutDive: g.tutDive, step: g.tut.step, coachHidden: coach.classList.contains('hidden'), coachText: document.getElementById('coach-text').textContent, help: document.getElementById('help') === null };
  });
  check('C1 チュートリアルの潜水ではコーチ（操作の案内）が今までどおり出る', c.tutDive === true && c.step >= 0 && !c.coachHidden && c.coachText.length > 0, JSON.stringify(c));
  check('C2 チュートリアルの潜水でも #help の一覧は出ない（案内はコーチだけ）', c.help);
  await page.context().close();

  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed; page errors: ${errors.length}`);
  errors.slice(0, 5).forEach((e) => console.log('ERR', e));
  await browser.close(); server.close();
  process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
