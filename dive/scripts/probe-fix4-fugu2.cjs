/**
 * F4 追修正 probe: (100)(101)(102) ふぐ試験の合計点方式・教本の文言・腕前の売値倍率
 * （B4・B5 は (134) で説明文を削った後の文言に更新済み。倍率の仕組みの確認は B1〜B3 のまま）
 * Usage: node scripts/probe-fix4-fugu2.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish', 'bluetang', 'moorishidol', 'butterfly', 'parrotfish', 'chromis', 'lionfish'];
  const found = Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }]));
  const base = { found, dives: 3, maxDepth: 5, money: 20000, owned: ['spear', 'torch'], earned: 0, discovered: ['lagoon'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'nightOkami', 'repHow', 'kitchen'], p1: 1, p2: 1, talkMig: 1, airLv: 0, rep: 3, story: 2 };
  async function boot(seed, vp = { width: 390, height: 844 }) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(600);
    await page.evaluate(() => { const k = window.__THREE_GAME_TEST_HOOKS__.game.kitchen; k.open(); k.tab = 'work'; k.render(); });
    await page.waitForTimeout(300);
    return page;
  }
  const sv = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')));
  const click = async (p, sel) => { await p.waitForSelector(sel, { state: 'visible' }); await p.click(sel); await p.waitForTimeout(80); };
  const mgText = (p) => p.evaluate(() => document.getElementById('mg-box').textContent.replace(/\s+/g, ' '));
  // 学科：正解を選ぶ／わざと間違える（問題文から答えを引く）
  const ANS = { 'フグの毒の名前は？': 0, 'フグ毒は加熱するとどうなる？': 1, '免許があっても料理してはいけないフグは？': 2, '取り除いた毒のある部位はどうする？': 0 };
  const answer = async (p, right) => {
    const q = await p.evaluate(() => document.querySelector('#mg-box .mg-q').textContent);
    const ok = ANS[q];
    const i = right ? ok : (ok + 1) % 3;
    await click(p, `[data-i="${i}"]`);
  };
  const EDIBLE = { '身（筋肉）': 1, '皮': 1, '白子（精巣）': 1, 'ひれ': 1, '肝臓（キモ）': 0, '卵巣（真子）': 0, '腸': 0, '目（眼球）': 0 };
  const sort = async (p, mistakeAt = -1) => {
    for (let i = 0; i < 8; i++) {
      const name = await p.evaluate(() => document.getElementById('fg-label')?.textContent);
      if (!name) break;
      let toPlate = !!EDIBLE[name];
      if (i === mistakeAt) toPlate = !toPlate;
      await p.evaluate((l) => document.getElementById(l ? 'fg-l' : 'fg-r')?.click(), toPlate);
      await p.waitForTimeout(60);
    }
    await p.waitForTimeout(200);
  };

  // ============ A. 合計点の境界（純関数）
  let p = await boot(base);
  const sc = await p.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__; const f = (...a) => { const r = h.fuguScore(...a); return [r.total, r.passed]; }; return {
    max: f(3, 8, 24), line: f(0, 8, 24), below: f(0, 7, 24), noTime70: f(3, 7, 0), noTime66: f(3, 6, 0), q2p8t0: f(2, 8, 0), q2p8t1: f(2, 8, 1.0), q2p8t2: f(2, 8, 2.2), unfinished: f(3, 8, 0, false) }; });
  check('A1 満点は 100 点・合格', JSON.stringify(sc.max) === '[100,true]', JSON.stringify(sc.max));
  check('A2 70 点ちょうどは合格（学科0＋実技8/8＋時間満点）', JSON.stringify(sc.line) === '[70,true]', JSON.stringify(sc.line));
  check('A3 64 点（学科0＋7/8）は不合格', JSON.stringify(sc.below) === '[64,false]', JSON.stringify(sc.below));
  check('A4 時間加点なしの 72 点は合格・66 点は不合格', JSON.stringify(sc.noTime70) === '[72,true]' && JSON.stringify(sc.noTime66) === '[66,false]');
  check('A5 68 点は不合格・69 点は不合格・70 点は合格（時間加点の境）', JSON.stringify(sc.q2p8t0) === '[68,false]' && JSON.stringify(sc.q2p8t1) === '[69,false]' && JSON.stringify(sc.q2p8t2) === '[70,true]', JSON.stringify([sc.q2p8t0, sc.q2p8t1, sc.q2p8t2]));
  check('A6 時間切れ（未完）は時間加点なし', JSON.stringify(sc.unfinished) === '[78,true]');
  // ============ B. 売値と注文報酬の腕前倍率（102）
  const mk = await p.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__; return [h.fuguMarket(undefined), h.fuguMarket('ok'), h.fuguMarket('good'), h.fuguMarket('top')]; });
  check('B1 トラフグ1kg：腕前なし=並=3000・上=3750・特上=4500', JSON.stringify(mk) === '[3000,3000,3750,4500]', JSON.stringify(mk));
  await p.close();
  for (const [grade, want] of [['top', 6750], ['good', 5630], ['ok', 4500]]) {
    p = await boot({ ...base, owned: ['spear', 'torch', 'fugulicense'], fuguGrade: grade, orders: [{ id: 'o1', guest: '旅館の板長', text: 'ふぐ料理', dish: 'fugu', minKg: 0, reward: 4500, rep: 2, hint: '' }], cooler: [{ id: 'torafugu', kg: 1.2 }] });
    await p.evaluate(() => { const k = window.__THREE_GAME_TEST_HOOKS__.game.kitchen; k.tab = 'orders'; k.render(); });
    const txt = await p.evaluate(() => document.getElementById('k-orders').textContent);
    const m0 = (await sv(p)).money;
    await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.kitchen.serve('o1'));
    const gain = (await sv(p)).money - m0;
    check(`B2 腕前 ${grade}：ふぐ注文の報酬 ${want}`, gain === want && txt.includes(want.toLocaleString()) , `gain ${gain}`);
    await p.close();
  }
  // 売却
  p = await boot({ ...base, owned: ['spear', 'torch', 'fugulicense'], fuguGrade: 'top', cooler: [{ id: 'torafugu', kg: 1 }] });
  const m1 = (await sv(p)).money;
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.kitchen.sell(0));
  check('B3 特上で売ると 4500（ふぐ1kg）', (await sv(p)).money - m1 === 4500);
  await p.close();
  // 店の欄・教本の文言（(134)：説明文は置かない。倍率の仕組み自体は B1〜B3 のまま）
  p = await boot({ ...base, owned: ['spear', 'torch', 'fugulicense'], fuguGrade: 'good' });
  const row = await p.evaluate(() => document.getElementById('k-work').textContent);
  check('B4 免許の欄は「取得済み・腕前・再受験料」だけ（等級の効果の説明文はない・(134)）', /取得済み/.test(row) && /腕前：上/.test(row) && /再受験料/.test(row) && !/腕前が高いほど/.test(row) && !/特上 ×/.test(row), row.slice(0, 160));
  await click(p, '#k-book');
  const bookTxt = await mgText(p);
  check('B5 教本は部位の図と毒の有無だけ（売値・学科の説明文はない・(134)）', /毒なし：/.test(bookTxt) && /毒あり：/.test(bookTxt) && !/腕前/.test(bookTxt) && !/加熱しても/.test(bookTxt), bookTxt.slice(0, 160));
  await p.close();
  // ============ C. UI：学科0＋実技8/8（速い）→ 合格ライン・学科満点＋実技7/8 → 内訳
  const answer2 = async (pg, right) => { const q = await pg.evaluate(() => document.querySelector('#mg-box .mg-q').textContent); await click(pg, `[data-i="${right ? ANS[q] : (ANS[q] + 1) % 3}"]`); if (!right) await click(pg, '#ex-next'); };
  const sort2 = async (pg, wrongN) => { await pg.evaluate(([E, w]) => { for (let i = 0; i < 8; i++) { const n = document.getElementById('fg-label')?.textContent; if (!n) break; const toPlate = i < w ? !E[n] : !!E[n]; document.getElementById(toPlate ? 'fg-l' : 'fg-r').click(); } }, [EDIBLE, wrongN]); await pg.waitForTimeout(300); };
  const run = async (quizRight, wrongN) => { const pg = await boot(base); await click(pg, '#k-exam'); await click(pg, '#ex-go'); await click(pg, '#ex-start'); for (const r of quizRight) await answer2(pg, r); await click(pg, '#ex-go'); await sort2(pg, wrongN); return pg; };
  p = await run([true, true, true], 1);
  let t = await mgText(p);
  check('C1 学科満点＋実技7/8（速い）→ 合格・内訳（学科30点・実技 42＋加点・合計・ライン）', /合格！/.test(t) && /学科 30点（3\/3問）/.test(t) && /正しい仕分け 7\/8か所 42点/.test(t) && /合格ライン 70点/.test(t), t.slice(0, 200));
  await p.screenshot({ path: path.join(SHOT, 'fix4-fugu2-pass.png') });
  await p.close();
  p = await run([false, false, false], 2);
  t = await mgText(p);
  check('C2 学科0＋実技6/8 → 不合格（合計 58 点前後・内訳・免許なし・受験料は戻らない）', /不合格/.test(t) && /学科 0点（0\/3問）/.test(t) && /正しい仕分け 6\/8か所 36点/.test(t) && !(await sv(p)).owned.includes('fugulicense') && (await sv(p)).money === 15000, t.slice(0, 200));
  await p.screenshot({ path: path.join(SHOT, 'fix4-fugu2-fail.png') });
  await p.close();
  p = await run([true, false, false], 0);
  t = await mgText(p);
  // 参考：学科0＋実技8/8は仕分けに約1秒かかると 69 点（時間加点 21）で惜しくも不合格になる（ちょうど 70 点の境は A2・A5）
  check('C3 学科1/3（10点）＋実技8/8（速い）→ 合計 79 点前後で合格（学科を落としても合計点で通る）', /合格！/.test(t) && (await sv(p)).owned.includes('fugulicense') && (await sv(p)).fuguGrade === 'top', t.slice(0, 200));
  await p.close();

  check('Z ページエラーなし', errors.length === 0, errors.join(' | ').slice(0, 200));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  process.exit(bad.length ? 1 : 0);
})();
