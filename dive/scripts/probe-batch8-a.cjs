/**
 * 修正バッチ8a probe: (134) ふぐ試験の説明文の削除、(135) ウニ漁の点数表示などの位置と横幅
 * - (134)：店の欄・教本・試験の入口・学科の間違い表示から説明文が消え、要点だけが残る。
 *   試験の仕組み（合計点・内訳・免許カード・実技の操作案内）は従来どおり。
 * - (135)：縦画面で上の列の始まりが水深の箱の下端＋6px になり（ミニマップの下端まで下げない）、
 *   #mission の横幅が画面幅いっぱい（100vw-24px）まで広がって、長い題名が 1 行に収まる。
 *   横画面は従来どおり画面の上（10px）から。
 * Usage: node scripts/probe-batch8-a.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
// 部分実行：PROBE_PART=kitchen（(134) だけ）／dive（(135) だけ）。PROBE_TMO は待ち時間の倍率（負荷の高い VM 用）
const PART = process.env.PROBE_PART || 'all';
const TMO = Number(process.env.PROBE_TMO || 1);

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
  const sv = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')));
  // この VM は負荷でフレームが数秒止まるため、Playwright の「安定」判定つきクリックは時間切れしやすい。JS クリックで代替する
  const click = async (p, sel) => { await p.waitForSelector(sel, { state: 'attached' }); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForTimeout(80); };
  const mgText = (p) => p.evaluate(() => document.getElementById('mg-box').textContent.replace(/\s+/g, ' '));

  async function bootKitchen(seed) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((svv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(svv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 300000 * TMO });
    await page.waitForTimeout(600);
    await page.evaluate(() => { const k = window.__THREE_GAME_TEST_HOOKS__.game.kitchen; k.open(); k.tab = 'work'; k.render(); });
    await page.waitForTimeout(300);
    return page;
  }

  if (PART !== 'dive') {
  // ============ (134) A. 店の欄
  let p = await bootKitchen(base);
  const row = await p.evaluate(() => document.getElementById('k-work').textContent);
  check('A1 (134) 試験の欄は要点だけ（合格すると、ふぐを扱えるようになる＋受験料）', /ふぐ調理師試験/.test(row) && /合格すると、ふぐを扱えるようになる/.test(row) && /受験料/.test(row), row.slice(0, 200));
  check('A2 (134) 試験の欄に仕組み・等級の効果の説明文がない', !/合計点が/.test(row) && !/腕前が高いほど/.test(row) && !/教本は無料/.test(row) && !/仕分け/.test(row), row.slice(0, 200));

  // ============ (134) B. 教本は部位の図だけ
  await click(p, '#k-book');
  const book = await mgText(p);
  const marks = await p.evaluate(() => document.querySelectorAll('#mg-box .fg-fish text').length);
  check('B1 (134) 教本は 1 ページで部位の図（印 8 つ）と毒の有無の一覧だけ', marks === 8 && /毒なし：/.test(book) && /毒あり：/.test(book) && ['身（筋肉）', '皮', '白子（精巣）', 'ひれ', '肝臓（キモ）', '卵巣（真子）', '腸', '目（眼球）'].every((n) => book.includes(n)), book.slice(0, 200));
  check('B2 (134) 教本に学科・部位の説明文がない', !/テトロドトキシン/.test(book) && !/加熱しても/.test(book) && !/コクテンフグ/.test(book) && !/鍵のかかる容器/.test(book) && !/猛毒/.test(book) && !/てっさ/.test(book), book.slice(0, 200));
  check('B3 (134) 教本にページ送り（次へ）がない', await p.evaluate(() => !document.getElementById('bk-n') && !document.getElementById('bk-p')));
  await click(p, '#bk-x');

  // ============ (134) C. 試験の入口と学科
  await click(p, '#k-exam'); // 教本を読んだあとなので確認なしで試験の入口へ
  const intro = await mgText(p);
  check('C1 (134) 試験の入口は「合格すれば、ふぐを扱えるようになる」だけ', /ふぐ調理師試験を始めるぞ/.test(intro) && /合格すれば、ふぐを扱えるようになる/.test(intro) && !/まず学科が/.test(intro) && !/点以上/.test(intro), intro.slice(0, 160));
  await click(p, '#ex-start');
  const ANS = { 'フグの毒の名前は？': 0, 'フグ毒は加熱するとどうなる？': 1, '免許があっても料理してはいけないフグは？': 2, '取り除いた毒のある部位はどうする？': 0 };
  const answer = async (pg, right) => {
    const q = await pg.evaluate(() => document.querySelector('#mg-box .mg-q').textContent);
    const ok = ANS[q];
    await click(pg, `[data-i="${right ? ok : (ok + 1) % 3}"]`);
  };
  await answer(p, false);
  const miss = await mgText(p);
  check('C2 (134) 学科を間違えたら正解だけが出る（理由の説明文はない）', /惜しい/.test(miss) && /答えは/.test(miss) && !/肝臓・卵巣・腸・目などにたまる|煮ても焼いても凍らせても|さばけるフグに入っていない|鍵つきの容器で処分する/.test(miss), miss.slice(0, 160));
  await click(p, '#ex-next');
  await answer(p, true);
  await answer(p, true);
  const pracIntro = await mgText(p);
  check('C3 (134) 実技の操作の手がかり（はじけ・皿・缶）は残る', /実技だ/.test(pracIntro) && /はじけ/.test(pracIntro) && /皿/.test(pracIntro) && /缶/.test(pracIntro), pracIntro.slice(0, 160));
  await click(p, '#ex-go');
  // 実技：全部正しく仕分けて合格し、結果画面の内訳（(120)）が残ることを確認
  const EDIBLE = { '身（筋肉）': 1, '皮': 1, '白子（精巣）': 1, 'ひれ': 1, '肝臓（キモ）': 0, '卵巣（真子）': 0, '腸': 0, '目（眼球）': 0 };
  await p.evaluate((E) => { for (let i = 0; i < 8; i++) { const n = document.getElementById('fg-label')?.textContent; if (!n) break; document.getElementById(E[n] ? 'fg-l' : 'fg-r').click(); } }, EDIBLE);
  await p.waitForTimeout(300);
  const res = await mgText(p);
  check('C4 (134) 結果画面は合否＋内訳＋免許カードのまま（(120)）', /合格！/.test(res) && /学科 \d+点/.test(res) && /実技 \d+点/.test(res) && /合計 \d+点／合格ライン 70点/.test(res) && (await sv(p)).owned.includes('fugulicense'), res.slice(0, 200));
  await p.close();

  // ============ (134) D. 免許ありの欄
  p = await bootKitchen({ ...base, owned: ['spear', 'torch', 'fugulicense'], fuguGrade: 'good' });
  const row2 = await p.evaluate(() => document.getElementById('k-work').textContent);
  check('D1 (134) 免許の欄は取得済み・腕前・再受験料だけ（効果の説明文はない）', /取得済み/.test(row2) && /腕前：上/.test(row2) && /再受験料/.test(row2) && !/腕前が高いほど/.test(row2) && !/さばいて出せる/.test(row2) && !/免許はなくならない/.test(row2), row2.slice(0, 200));
  await p.close();
  }

  if (PART !== 'kitchen') {
  // ============ (135) E. ウニ漁の点数表示の位置と横幅
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'item:urchin', 'deepChart'];
  const diveSeed = { found, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'spear', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 5, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, spots: [] };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const dp = await ctx.newPage();
  dp.setDefaultTimeout(90000);
  dp.on('pageerror', (e) => errors.push(String(e)));
  await dp.addInitScript((svv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(svv)); }, diveSeed);
  await dp.goto(url);
  await dp.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 300000 * TMO });
  await dp.addStyleTag({ content: '* { transition: none !important; animation: none !important; }' });
  await dp.waitForTimeout(1200);
  await dp.evaluate(() => document.querySelector('[data-dp="lagoon"]').click());
  await dp.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 240000 * TMO });
  await dp.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 * TMO });
  await dp.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.tutDive = false; g.paused = true; g.air = 9999; g.env.night = 0; g.clueSaid = true; g.scenes.stop(); g.talk.hideMini(); g.clearToasts(); });
  await dp.waitForTimeout(500);
  await dp.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.beginUrchin(1500));
  await dp.waitForTimeout(1200);
  const rects = await dp.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.topLane.layout();
    const rect = (id) => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
    const m = document.getElementById('mission');
    return { vw: window.innerWidth, hudTl: rect('hud-tl'), hudDepth: rect('hud-depth'), minimap: rect('minimap-btn'), air: rect('air'), mission: rect('mission'), prog: document.getElementById('ms-prog').textContent, maxW: getComputedStyle(m).maxWidth };
  });
  check('E1 (135) ウニ漁の点数表示が出ている', /点/.test(rects.prog) && rects.mission.height > 0, JSON.stringify(rects));
  check('E2 (135) 縦画面：点数表示の上端は水深の箱の下端＋6px（ミニマップの下端より上）', Math.abs(rects.mission.top - (rects.hudDepth.bottom + 6)) <= 3 && rects.mission.top < rects.minimap.bottom, `mission.top=${rects.mission.top.toFixed(1)} depth.bottom=${rects.hudDepth.bottom.toFixed(1)} minimap.bottom=${rects.minimap.bottom.toFixed(1)}`);
  check('E3 (135) 縦画面：点数表示が水深の箱と重ならない', rects.mission.top >= rects.hudDepth.bottom - 0.5, `mission.top=${rects.mission.top.toFixed(1)} depth.bottom=${rects.hudDepth.bottom.toFixed(1)}`);
  check('E4 (135) 縦画面：#mission の最大幅は画面幅-24px（従来の -212px から拡大）', Math.abs(parseFloat(rects.maxW) - (rects.vw - 24)) <= 1.5, `maxWidth=${rects.maxW} vw=${rects.vw}`);
  // 長い題名でも 1 行に収まる（従来は 178px に切り詰められていた）
  const longTitle = await dp.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const t = document.getElementById('ms-title');
    t.textContent = '掲示板の依頼：岩場に落とした大事なカメラを探して';
    g.topLane.layout();
    const m = document.getElementById('mission').getBoundingClientRect();
    return { w: m.width, h: m.height, trunc: t.scrollWidth > t.clientWidth + 1 };
  });
  check('E5 (135) 長い題名でも切り詰められず幅が広がる', !longTitle.trunc && longTitle.w > 250, JSON.stringify(longTitle));
  try { await dp.screenshot({ path: path.join(SHOT, 'batch8a-urchin-portrait.png'), timeout: 30000 }); } catch { /* 撮影は補助 */ }
  // 横画面：従来どおり画面の上から
  await dp.setViewportSize({ width: 844, height: 390 });
  await dp.waitForTimeout(600);
  const land = await dp.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.topLane.layout();
    const r = document.getElementById('mission').getBoundingClientRect();
    return { top: r.top, h: r.height };
  });
  check('E6 (135) 横画面：点数表示は従来どおり画面の上（10px）から', Math.abs(land.top - 10) <= 3 && land.h > 0, JSON.stringify(land));
  try { await dp.screenshot({ path: path.join(SHOT, 'batch8a-urchin-landscape.png'), timeout: 30000 }); } catch { /* 撮影は補助 */ }
  await ctx.close();
  }

  check('Z ページエラーなし', errors.length === 0, errors.join(' | ').slice(0, 200));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  process.exit(bad.length ? 1 : 0);
})();
