/**
 * バッチ8-B probe：(136) ウニ漁の導入・チュートリアル・制限時間
 * - 説明の最小化：しおさい亭の「今日の仕込み：ウニ漁」は「女将さんに頼まれている」程度の一文だけ
 * - 初回：潜ってウニ漁が始まるとチュートリアル（#coach）が出る。目の前にムラサキウニが 1 個移されている（総数 45・内訳は不変）
 * - チュートリアル中は制限時間が減らない。終わると同じ潜水のまま続行でき、そこから減り始める。実施済みはセーブに残る
 * - 2 回目（実施済みセーブ）：チュートリアルなし・ウニの移動なし・タイマーは最初から動く
 * - 時間切れ：(126) 以前の挙動（「時間切れ…」の知らせ＋失敗扱いで終了。仕込みは店に戻る）
 * - 表示：ウニ漁の間は #ms-prog に「残り◯秒」と点数、円の中ではバーが見える
 *
 * この VM は負荷でフレームが極端に出ないことがあるため、待ちはポーリング式にし、フレーム数に依存する
 * 閾値（潜水開始の diveTime・チュートリアルの褒め表示）だけは evaluate で後押しする（仕組み自体は通常の経路で進む）。
 * Usage: node scripts/probe-batch8-b.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch', 'spear'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 5, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, spots: [] };
  const H = (page, fn, ...a) => page.evaluate(([f, args]) => window.__THREE_GAME_TEST_HOOKS__[f](...args), [fn, a]);
  const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /** fn(page) が真を返すまでポーリング（各回の evaluate の合間に tweak を挟める） */
  async function poll(page, fn, timeoutMs, tweak, arg) {
    const t0 = Date.now();
    for (;;) {
      const v = await page.evaluate(fn, arg).catch(() => null);
      if (v) return v;
      if (Date.now() - t0 > timeoutMs) return null;
      if (tweak) await page.evaluate(tweak).catch(() => {});
      await sleep(4000);
    }
  }
  async function boot(seed) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 600000 });
    await page.waitForTimeout(1200);
    return page;
  }
  /** しおさい亭から仕込みのウニ漁へ潜り、ウニ漁が始まるまで待つ（開始の閾値 diveTime は後押しする） */
  async function sortie(page) {
    await page.evaluate(() => document.getElementById('open-kitchen').click());
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('[data-ktab="work"]').click());
    await page.waitForTimeout(400);
    await page.evaluate(() => document.getElementById('k-sort').click());
    const ok = await poll(page, () => !!window.__THREE_GAME_TEST_HOOKS__.urchinInfo(), 900000,
      () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; if (g.state === 'diving' && g.quick && !g.quick.started) g.diveTime = 1; });
    if (!ok) throw new Error('ウニ漁が始まらなかった');
    await page.waitForTimeout(600);
  }
  /** チュートリアルの褒め表示を短くする後押し（進み自体は通常の判定で決まる） */
  const hurryPraise = () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; if (g.uTut && g.uTut.praise > 0.05) g.uTut.praise = 0.05; };

  // ================= 初回（urchinTut 未実施のセーブ） =================
  {
    const page = await boot({ ...base });
    // 説明の最小化（潜る前に店で確認）
    await page.evaluate(() => document.getElementById('open-kitchen').click());
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('[data-ktab="work"]').click());
    await page.waitForTimeout(400);
    const who = await page.evaluate(() => document.querySelector('#k-work .k-item .who')?.textContent ?? '');
    check('A1 (136) しおさい亭のウニ漁の説明は「女将さんに頼まれている」程度の一文だけ', /女将さんにウニ漁を頼まれている/.test(who) && !/突いてはがす/.test(who), who);
    await page.evaluate(() => document.getElementById('k-sort').click());
    const started = await poll(page, () => !!window.__THREE_GAME_TEST_HOOKS__.urchinInfo(), 900000,
      () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; if (g.state === 'diving' && g.quick && !g.quick.started) g.diveTime = 1; });
    check('A0 (136) 仕込みのウニ漁が始まる', !!started);
    await page.waitForTimeout(600);

    let info = await H(page, 'urchinInfo');
    const me = await H(page, 'me');
    const counts = [0, 0, 0, 0];
    info.items.forEach((i) => counts[i.type]++);
    check('A2 (136) 初回はチュートリアルが始まる（step 0）', info.tutStep === 0, `tutStep=${info.tutStep}`);
    const coach = await page.evaluate(() => ({ hidden: document.getElementById('coach').classList.contains('hidden'), head: document.getElementById('coach-step').textContent, text: document.getElementById('coach-text').textContent }));
    check('A3 (136) #coach にウニ漁チュートリアルの 1 段目が出る', !coach.hidden && /ウニ漁チュートリアル 1\/3/.test(coach.head) && /目の前にウニがいる/.test(coach.text), JSON.stringify(coach));
    check('A4 (136) ウニの総数・内訳は通常どおり（45 個＝24・10・6・5）', info.items.length === 45 && counts.join() === '24,10,6,5', counts.join());
    const tut = info.items[info.tutIdx];
    const tutD = tut ? Math.hypot(tut.x - me.x, tut.z - me.z) : -1;
    check('A5 (136) チュートリアル用のムラサキウニが目の前（4m 以内）に移されている', info.tutIdx >= 0 && tut && tut.type === 0 && tutD >= 0 && tutD <= 4, `idx=${info.tutIdx} d=${tutD.toFixed(1)}`);
    check('A6 (136) 制限時間は 150 秒から始まる', info.time !== null && info.time > 149 && info.time <= 150, `time=${info.time}`);

    // チュートリアル中はタイマーが減らない（しばらく置いても同じ値）
    const t0 = info.time;
    await sleep(20000);
    info = await H(page, 'urchinInfo');
    check('A7 (136) チュートリアル中は制限時間が減らない', info.time === t0, `t0=${t0} t1=${info.time}`);

    // 段1：銛に持ち替えて狙う
    await H(page, 'press', 'tool');
    await page.waitForTimeout(400);
    await H(page, 'faceUrchin', info.tutIdx, 1.0);
    const step1 = await poll(page, () => (window.__THREE_GAME_TEST_HOOKS__.urchinInfo()?.tutStep ?? 0) >= 1, 600000, hurryPraise);
    check('A8 (136) 銛に持ち替えて狙うと 2 段目へ進む', !!step1);
    // 段2：3 回突いてはがす（チュートリアルのウニはノルマに数える）。
    // 入力の press は Set で受けるため、フレームをまたいで連打すると 1 回に潰れる。ポーリングのたびに向き直して 1 回だけ突く
    const step2 = await poll(page, () => (window.__THREE_GAME_TEST_HOOKS__.urchinInfo()?.tutStep ?? 0) >= 2, 600000,
      () => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; if (g.uTut && g.uTut.praise > 0.05) g.uTut.praise = 0.05; const info = H.urchinInfo(); if (info && info.tutIdx >= 0 && !info.items[info.tutIdx].taken) { H.faceUrchin(info.tutIdx, 1.0); H.press('shutter'); } });
    info = await H(page, 'urchinInfo');
    check('A9 (136) チュートリアルのウニをはがすと点が入る（ノルマに数える）', !!step2 && info.items[info.tutIdx].taken && info.got >= 1, `got=${info.got}`);
    const caution = await page.evaluate(() => document.getElementById('coach-text').textContent);
    check('A10 (136) 3 段目は種類の注意（食べられないウニ・刺さる）', /ガンガゼ/.test(caution) && /食べられない/.test(caution), caution.slice(0, 40));
    // 段3は読む時間で終わる。待ち時間を縮めるため読み時間だけ進める（判定は uTut.t の積算）
    await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.uTut.t = 99; });
    const tutEnd = await poll(page, () => window.__THREE_GAME_TEST_HOOKS__.urchinInfo()?.tutStep === -1, 600000, hurryPraise);
    info = await H(page, 'urchinInfo');
    const sv = await saved(page);
    check('A11 (136) 終わると実施済みがセーブに残り、同じ潜水のままウニ漁が続く', !!tutEnd && sv.urchinTut === true && !!info && info.tutStep === -1, `urchinTut=${sv.urchinTut}`);
    // 終わってからはタイマーが減り始める
    const t1 = info.time;
    const ticking = await poll(page, (t) => (window.__THREE_GAME_TEST_HOOKS__.urchinInfo()?.time ?? 999) < t, 600000, null, t1);
    check('A12 (136) チュートリアル後は制限時間が減り始める', !!ticking, `t1=${t1}`);
    // 表示：残り秒＋点数、バーは円の中で見える
    const hud = await page.evaluate(() => { const prog = document.getElementById('ms-prog'), bar = document.getElementById('ms-bar-fill'); return { prog: prog.textContent, barVis: bar.parentElement.style.visibility, width: bar.style.width }; });
    check('A13 (136) 表示は「残り◯秒 ＋ 点数」で、バーが見える（(126) 以前の形）', /残り\d+秒/.test(hud.prog) && /\/ 8点/.test(hud.prog) && hud.barVis === '' && parseFloat(hud.width) > 90, JSON.stringify(hud));

    // 時間切れ：残りをわずかにして、失敗扱いで終わることを見る
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.__toasts = []; const orig = g.toast.bind(g); g.toast = (t, k, d) => { g.__toasts.push(String(t)); return orig(t, k, d); }; g.missions.active.t = 0.3; });
    const ended = await poll(page, () => !window.__THREE_GAME_TEST_HOOKS__.game.missions.active, 600000);
    const toasts = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.__toasts);
    check('A14 (136) 時間切れで「時間切れ…また挑戦できる」が出て依頼が終わる', !!ended && toasts.some((t) => /時間切れ/.test(t)), JSON.stringify(toasts.slice(-3)));
    // 仕込みなので、終われば店へ戻る流れ（結果の箱 #mg が出る）
    const back = await poll(page, () => !document.getElementById('mg').classList.contains('hidden'), 900000);
    check('A15 (136) 時間切れの後はしおさい亭に戻る', !!back);
    await page.context().close();
  }

  // ================= 2 回目（urchinTut 実施済みのセーブ） =================
  {
    const page = await boot({ ...base, urchinTut: true });
    await sortie(page);
    const info = await H(page, 'urchinInfo');
    check('B1 (136) 2 回目はチュートリアルなし（tutStep -1・ウニの移動なし）', info.tutStep === -1 && info.tutIdx === -1, `tutStep=${info.tutStep} tutIdx=${info.tutIdx}`);
    const coachHidden = await page.evaluate(() => document.getElementById('coach').classList.contains('hidden'));
    check('B2 (136) #coach は出ない', coachHidden);
    check('B3 (136) 制限時間は 150 秒から始まる', info.time !== null && info.time > 149 && info.time <= 150, `time=${info.time}`);
    const t0 = info.time;
    const ticking = await poll(page, (t) => (window.__THREE_GAME_TEST_HOOKS__.urchinInfo()?.time ?? 999) < t, 600000, null, t0);
    check('B4 (136) 2 回目は潜水開始からタイマーが動く', !!ticking, `t0=${t0}`);
    await page.context().close();
  }

  check('JS エラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail}/${results.length} PASS`);
  await browser.close();
  server.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
