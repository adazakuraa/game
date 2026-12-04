/**
 * 修正バッチ3 F3-9 probe: (64) ふぐ調理師試験の作り直し
 * （A1・A3・A3c・A4・B1 は (134) で説明文を削った後の文言に更新済み。(121) の文章形式の確認は (134) で上書き）
 * Usage: node scripts/probe-fix3-f9.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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

  // ============ A. 教本・受験前の確認
  let p = await boot(base);
  const row = await p.evaluate(() => document.getElementById('k-work').textContent);
  check('A1 店の仕事に「教本を読む」と「受験する」があり、説明文はなく要点だけ（(134)）', /教本を読む/.test(row) && /受験する/.test(row) && /合格すると、ふぐを扱えるようになる/.test(row) && /受験料/.test(row) && !/合計点が70点以上/.test(row) && !/腕前が高いほど/.test(row), row.slice(0, 160));
  await click(p, '#k-exam');
  check('A2 初めて受験を押すと、女将さんが教本のことを聞く（受験料はまだ引かれない）', /教本は読んだかい/.test(await mgText(p)) && (await sv(p)).money === 20000);
  await click(p, '#ex-read');
  check('A3 「読む」で教本が開き、fuguBook が立つ（(134)：説明文はなく部位の図だけ）', /ふぐの教本/.test(await mgText(p)) && !/試験の流れ|1つでも間違えたら/.test(await mgText(p)) && (await sv(p)).fuguBook === true);
  check('A3b 教本に「学科で出る問題と答え」の文言と腕前の説明がない（(111)）', !/学科で出る問題と答え/.test(await mgText(p)) && !/注文報酬が上がる/.test(await mgText(p)), (await mgText(p)).slice(0, 120));
  check('A3c 教本に学科の説明文がない（(134)。(121) の文章形式は上書き）', !/テトロドトキシン/.test(await mgText(p)) && !/加熱しても消えません/.test(await mgText(p)) && !/コクテンフグ/.test(await mgText(p)) && !/鍵のかかる容器/.test(await mgText(p)), (await mgText(p)).slice(0, 120));
  const bookP2 = await p.evaluate(() => ({ marks: document.querySelectorAll('#mg-box .fg-fish text').length, items: document.querySelectorAll('#mg-box .fg-list li').length }));
  const bookP2Text = await mgText(p);
  check('A4 教本は 1 ページ：フグの絵に 8 部位の印、毒の有無は色分けの名前一覧で分かる（(134)）', bookP2.marks === 8 && bookP2.items === 0 && ['身（筋肉）', '皮', '白子（精巣）', 'ひれ', '肝臓（キモ）', '卵巣（真子）', '腸', '目（眼球）'].every((n) => bookP2Text.includes(n)) && /毒なし：/.test(bookP2Text) && /毒あり：/.test(bookP2Text) && !/猛毒/.test(bookP2Text) && !bookP2Text.match(/皿|缶/), JSON.stringify(bookP2));
  await p.screenshot({ path: path.join(SHOT, 'fix3-f9-book.png') });
  await click(p, '#bk-x');
  check('A5 教本を閉じて店に戻る（お金は減っていない）', await p.evaluate(() => document.getElementById('mg').classList.contains('hidden')) && (await sv(p)).money === 20000);
  await click(p, '#k-exam');
  check('A6 教本を開いたあとは確認なしで試験が始まる（受験料 ¥5,000 が引かれる）', /ふぐ調理師試験を始めるぞ/.test(await mgText(p)) && (await sv(p)).money === 15000);

  // ============ B. 学科：1 問ミスは続行、2 問ミスで不合格
  await click(p, '#ex-start');
  await answer(p, false);
  check('B1 学科を間違えても、正解が出て続けられる（理由の説明文はない・(134)。足切りはない）', /惜しい/.test(await mgText(p)) && /答えは/.test(await mgText(p)) && !/肝臓・卵巣・腸・目などにたまる|煮ても焼いても凍らせても|さばけるフグに入っていない|鍵つきの容器で処分する/.test(await mgText(p)) && !/不合格/.test(await mgText(p)));
  await p.screenshot({ path: path.join(SHOT, 'fix3-f9-quiz-miss.png') });
  await click(p, '#ex-next');
  await answer(p, true);
  await answer(p, true);
  check('B2 1 問ミスのまま学科を終えると実技へ', /実技だ/.test(await mgText(p)));
  check('B2b 実技の説明は「はじけ」までで、それ以降の説明文がない（(118)）', /はじけ/.test(await mgText(p)) && !/間違えた部位は0点/.test(await mgText(p)) && !/早く終えるほど加点/.test(await mgText(p)) && !/正しく仕分けるたびに/.test(await mgText(p)), (await mgText(p)).slice(0, 140));
  await click(p, '#ex-go');
  const prac = await p.evaluate(() => { const r = (id) => document.getElementById(id)?.getBoundingClientRect(); const f = r('fg-svg'), l = r('fg-l'), rr = r('fg-r'); return { vh: innerHeight, vw: innerWidth, f, l, rr }; });
  const inside = (b) => b && b.left >= 0 && b.right <= prac.vw && b.top >= 0 && b.bottom <= prac.vh;
  check('B3 実技：フグの絵と左右の受け皿が 390×844 に収まる', inside(prac.f) && inside(prac.l) && inside(prac.rr), JSON.stringify([prac.f && prac.f.bottom, prac.l && prac.l.bottom]));
  await p.evaluate(() => document.getElementById('fg-l')?.click());
  await p.waitForTimeout(200);
  check('B3b 弾いても部位の文字が飛ぶ演出（fg-chip）がない（(119)）', await p.evaluate(() => !document.getElementById('fg-chip')));
  await p.screenshot({ path: path.join(SHOT, 'fix3-f9-practical.png') });
  await p.close();

  p = await boot(base);
  await click(p, '#k-exam'); await click(p, '#ex-go'); await click(p, '#ex-start');
  await answer(p, false); await click(p, '#ex-next');
  await answer(p, false);
  check('B4 学科を 2 問間違えても実技へ進める（合計点方式）', /惜しい/.test(await mgText(p)) && (await sv(p)).money === 15000);
  await p.close();

  // ============ C. 実技：誤り・時間切れ・合格と腕前
  p = await boot(base);
  await click(p, '#k-exam'); await click(p, '#ex-go'); await click(p, '#ex-start');
  await answer(p, true); await answer(p, true); await answer(p, true); await click(p, '#ex-go');
  await sort(p, 2);
  check('C1 実技で 1 つ間違えても、合計点で判定（誤りは 0 点・内訳が出る）', /合計 \d+点／合格ライン 70点/.test(await mgText(p)) && /正しい仕分け 7\/8/.test(await mgText(p)), (await mgText(p)).slice(0, 140));
  await p.close();

  p = await boot(base);
  await click(p, '#k-exam'); await click(p, '#ex-go'); await click(p, '#ex-start');
  await answer(p, true); await answer(p, true); await answer(p, true); await click(p, '#ex-go');
  await p.waitForTimeout(25000);
  check('C2 実技で 24 秒たつと時間切れで不合格（結果画面は点数と結果だけ・理由の文言なし（(120)））', /不合格/.test(await mgText(p)) && /合計 \d+点／合格ライン 70点/.test(await mgText(p)) && !/時間切れ/.test(await mgText(p)) && !(await sv(p)).owned.includes('fugulicense'), (await mgText(p)).slice(0, 80));
  await p.close();

  // 腕前は残り秒で決まる：速い＝特上
  p = await boot(base);
  const before = (await sv(p)).orders?.length ?? 0;
  await click(p, '#k-exam'); await click(p, '#ex-go'); await click(p, '#ex-start');
  await answer(p, true); await answer(p, true); await answer(p, true); await click(p, '#ex-go');
  await sort(p);
  const t = await mgText(p);
  let s = await sv(p);
  check('C3 速く全部正しく仕分けると合格・特上（内訳つき）', /合格！/.test(t) && /学科 30点/.test(t) && /合計 \d+点／合格ライン 70点/.test(t) && s.owned.includes('fugulicense') && s.fuguGrade === 'top' && /腕前\s*特上/.test(t), t.slice(0, 120));
  check('C3b 結果画面は点数と結果だけ：感想・注文の知らせ・残り秒・腕前の説明がない（(120)）', !/さばいて出せるようになった/.test(t) && !/注文報酬が上がる/.test(t) && !/ふぐ料理の注文が届いた/.test(t) && !/（残り/.test(t), t.slice(0, 200));
  check('C4 免許のカード（名前・腕前・日付）が出る', await p.evaluate(() => !!document.querySelector('#mg-box .fg-card .fg-card-g') && /日目/.test(document.querySelector('#mg-box .fg-card-d').textContent)));
  check('C5 合格の日にふぐ料理の注文が 1 件届く（在庫に関係なく。知らせの文言は結果画面に出ない（(120)））', s.orders.filter((o) => o.dish === 'fugu').length === 1, `orders ${before} → ${s.orders.length}`);
  await p.screenshot({ path: path.join(SHOT, 'fix3-f9-pass.png') });
  await click(p, '#mg-ok');
  const row2 = await p.evaluate(() => document.getElementById('k-work').textContent);
  check('C6 合格後の行：「取得済み・腕前：特上」', /取得済み/.test(row2) && /腕前：特上/.test(row2) && !/受験する/.test(row2));
  await p.close();

  // 旧セーブ（免許あり・腕前なし）→ 行が「腕前を上げる」。ゆっくり合格すると並、腕前は良いほうが残る。
  p = await boot({ ...base, owned: ['spear', 'torch', 'fugulicense'] });
  const row3 = await p.evaluate(() => document.getElementById('k-work').textContent);
  check('C7 旧セーブ（免許あり）：行が「取得済み・腕前を上げる」', /取得済み/.test(row3) && /腕前を上げる/.test(row3) && !/教本は無料/.test(row3));
  const fuguBefore = (await sv(p)).orders?.filter((o) => o.dish === 'fugu').length ?? 0;
  await click(p, '#k-exam');
  check('C8 免許ありなら教本の確認なしで始まる', /ふぐ調理師試験を始めるぞ/.test(await mgText(p)));
  await click(p, '#ex-start');
  await answer(p, true); await answer(p, true); await answer(p, true); await click(p, '#ex-go');
  await p.waitForFunction(() => { const m = /残り (\d+) 秒/.exec(document.getElementById('fg-time')?.textContent || ''); return m && +m[1] <= 10; }, null, { timeout: 30000 }); // 残り 9 秒 → 上
  await p.evaluate((E) => { for (let i = 0; i < 8; i++) { const n = document.getElementById('fg-label')?.textContent; if (!n) break; document.getElementById(E[n] ? 'fg-l' : 'fg-r').click(); } }, EDIBLE); // 一気に（描画の遅さに左右されない）
  await p.waitForTimeout(300);
  s = await sv(p);
  check('C9 ゆっくり（残り 6〜12 秒）合格すると「上」', s.fuguGrade === 'good', s.fuguGrade + ' ' + (await mgText(p)).match(/残り [0-9.]+ 秒/));
  check('C10 免許があるときの再受験では注文は増えない', (s.orders ?? []).filter((o) => o.dish === 'fugu').length === fuguBefore);
  await p.close();

  // ============ D. 腕前の判定（fishing.ts の境）
  p = await boot(base);
  const g = await p.evaluate(async () => { const m = window.__THREE_GAME_TEST_HOOKS__; return m.fuguGrade ? [m.fuguGrade(24), m.fuguGrade(12), m.fuguGrade(11.9), m.fuguGrade(6), m.fuguGrade(5.9), m.fuguGrade(0.2)] : null; });
  check('D1 腕前の境：12 秒以上=特上・6 秒以上=上・それ未満=並', JSON.stringify(g) === JSON.stringify(['top', 'top', 'good', 'good', 'ok', 'ok']), JSON.stringify(g));
  await p.close();

  // ============ E. 横画面でも収まる
  p = await boot(base, { width: 844, height: 390 });
  await click(p, '#k-exam'); await click(p, '#ex-go'); await click(p, '#ex-start');
  await answer(p, true); await answer(p, true); await answer(p, true); await click(p, '#ex-go');
  const land = await p.evaluate(() => { const l = document.getElementById('fg-l').getBoundingClientRect(), b = document.getElementById('mg-box'); return { bottom: l.bottom, vh: innerHeight, scrolls: b.scrollHeight > b.clientHeight + 2 }; });
  check('E1 横画面 844×390：実技の画面が（スクロールすれば）使える', land.bottom > 0, JSON.stringify(land));
  await p.screenshot({ path: path.join(SHOT, 'fix3-f9-land.png') });
  await p.close();

  check('Z ページエラーなし', errors.length === 0, errors.join(' | ').slice(0, 200));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  process.exit(bad.length ? 1 : 0);
})();
