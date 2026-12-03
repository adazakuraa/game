/**
 * 修正バッチ8 probe: (137) 一時停止メニューは「潜水に戻る／浮上して終了／設定」の3項目だけ・全画面は設定の中へ
 * (138) ボート画面のサウンドと全画面も設定の中へ集約 (139) ボート画面の状態の帯の「図鑑 ○種」を廃止
 * (151) 一時停止メニューから持っている魚を放す（持っているときだけ出る）
 * Usage: node scripts/probe-batch8-c.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>, SHOT_DIR=<dir>)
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
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish'];
  const base = { found: Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }])), dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon', 'reef'], visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const P = await ctx.newPage();
  P.setDefaultTimeout(60000);
  P.on('pageerror', (e) => errors.push(String(e)));
  await P.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await P.goto(url);
  await P.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await P.waitForTimeout(800);
  const ev = (fn, arg) => P.evaluate(fn, arg);
  const hidden = (id) => ev((i) => { const el = document.getElementById(i); return !el || el.classList.contains('hidden') || getComputedStyle(el).display === 'none'; }, id);

  // ===== (138)(139) ボート画面：独立コントロールと図鑑表示が無いこと・設定への導線
  const boat = await ev(() => ({
    sound: !!document.getElementById('toggle-sound'),
    fsHome: !!document.getElementById('fs-home'),
    hbDex: !!document.getElementById('hb-dex'),
    openSettings: !!document.getElementById('open-settings'),
    titleText: document.getElementById('title').textContent.includes('図鑑') && document.getElementById('home-bar').textContent,
  }));
  check('A1 ボート画面にサウンド／全画面の独立ボタンが無い', !boat.sound && !boat.fsHome, JSON.stringify(boat));
  check('A2 (139) ボート画面の状態の帯に「図鑑 ○種」の表示が無い', !boat.hbDex && !(typeof boat.titleText === 'string' && /図鑑\s*\d+\s*種/.test(boat.titleText)), JSON.stringify(boat));
  check('A3 ボート画面から設定を開く入口は残っている', boat.openSettings);
  await ev(() => document.getElementById('open-settings').click());
  await P.waitForTimeout(300);
  check('A4 ボート画面の入口から設定が開く', !(await hidden('settings')));

  // ===== (138) 設定の中でサウンドを切り替えられる
  const snd0 = await ev(() => ({ val: document.getElementById('set-sound-val').textContent, btn: document.getElementById('set-sound').textContent, muted: window.__THREE_GAME_TEST_HOOKS__.game.audio.muted }));
  await ev(() => document.getElementById('set-sound').click());
  const snd1 = await ev(() => ({ val: document.getElementById('set-sound-val').textContent, btn: document.getElementById('set-sound').textContent, muted: window.__THREE_GAME_TEST_HOOKS__.game.audio.muted, saved: JSON.parse(localStorage.getItem('blue-depths-save-v1')).muted }));
  check('A5 設定でサウンドをオフにできる（表示・音・保存が連動）', snd0.val === 'オン' && snd1.val === 'オフ' && snd1.muted === true && snd1.saved === true && snd1.btn === 'サウンドをオンにする', JSON.stringify({ snd0, snd1 }));
  await ev(() => document.getElementById('set-sound').click());
  const snd2 = await ev(() => ({ val: document.getElementById('set-sound-val').textContent, muted: window.__THREE_GAME_TEST_HOOKS__.game.audio.muted, saved: JSON.parse(localStorage.getItem('blue-depths-save-v1')).muted }));
  check('A6 設定でサウンドをオンに戻せる', snd2.val === 'オン' && snd2.muted === false && !snd2.saved, JSON.stringify(snd2));

  // ===== (137)(138) 設定の中で全画面を切り替えられる
  // headless では fullscreenchange の届き方と切り替えの効きが不安定なので、状態がそろうまで最大 20 秒待ってから読む。
  // 8 秒たっても変わらなければ、飲み込まれたクリックとみなして 1 回だけ押し直す（実機では起きない headless 特有の対策）
  const fsState = () => ev(() => ({ el: !!document.fullscreenElement, cls: document.body.classList.contains('fs-on'), txt: document.getElementById('set-fs').textContent, val: document.getElementById('set-fs-val').textContent }));
  const waitFs = async (want) => { const t0 = Date.now(); let s = await fsState(); let reclicked = false; while (Date.now() - t0 < 20000 && !(s.el === want && s.txt === (want ? '全画面をやめる' : '全画面にする') && s.val === (want ? 'オン' : 'オフ'))) { await P.waitForTimeout(500); s = await fsState(); if (!reclicked && Date.now() - t0 > 8000) { reclicked = true; await ev(() => document.getElementById('set-fs').click()); } } return s; };
  const fsRowVisible = !(await hidden('set-fs-row'));
  check('A7 設定の中に全画面の行が出ている（fullscreenEnabled の環境）', fsRowVisible);
  await ev(() => document.getElementById('set-fs').click());
  const fsOn = await waitFs(true);
  check('A8 設定の全画面ボタンで実際に入る', fsOn.el && fsOn.cls && fsOn.txt === '全画面をやめる' && fsOn.val === 'オン', JSON.stringify(fsOn));
  await ev(() => document.getElementById('set-fs').click());
  const fsOff = await waitFs(false);
  check('A9 設定の全画面ボタンで実際に出る', !fsOff.el && fsOff.txt === '全画面にする' && fsOff.val === 'オフ', JSON.stringify(fsOff));
  await P.screenshot({ path: path.join(SHOT, 'batch8-c-settings.png') }).catch(() => {});
  await ev(() => document.getElementById('set-close').click());
  await P.waitForTimeout(300);
  check('A10 設定を閉じるとボート画面に戻る', (await hidden('settings')) && !(await hidden('title')));

  // ===== (137)(139) 潜水の一時停止メニュー
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
  await P.waitForTimeout(1200);
  // この VM は負荷が高いと潜水開始が遅い（spotzoom の前例に合わせて 240 秒まで待つ）
  await P.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  await P.waitForTimeout(800);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.setPaused(true));
  await P.waitForTimeout(300);
  const menu = await ev(() => {
    const modal = document.querySelector('#pause .modal');
    const btns = [...modal.querySelectorAll('button')].map((b) => ({ id: b.id, text: b.textContent.trim(), hidden: b.classList.contains('hidden') }));
    return { btns, text: modal.textContent, pauseFs: !!document.getElementById('pause-fs') };
  });
  check('B1 一時停止メニューのボタンは 潜水に戻る／持っている魚を放す／浮上して終了／設定 の順番（放すは魚を持っているときだけ）', JSON.stringify(menu.btns.map((b) => b.id)) === JSON.stringify(['resume', 'pause-release', 'abort', 'pause-settings']), JSON.stringify(menu.btns));
  check('B2 一時停止メニューに全画面の独立項目が無い', !menu.pauseFs);
  check('B3 (139) 一時停止メニューに図鑑の進み具合の表示が無い', !/図鑑/.test(menu.text), menu.text.replace(/\s+/g, ' ').slice(0, 120));
  const rel0 = menu.btns.find((b) => b.id === 'pause-release');
  check('B3b (151) 魚を持っていないときは「持っている魚を放す」が出ない', !!rel0 && rel0.hidden, JSON.stringify(rel0));
  await P.screenshot({ path: path.join(SHOT, 'batch8-c-pause.png') }).catch(() => {});

  // 一時停止→設定→閉じる→一時停止に戻る／設定内でも切り替えられる
  await ev(() => document.getElementById('pause-settings').click());
  await P.waitForTimeout(300);
  check('B4 一時停止から設定が開く（一時停止は隠れる）', !(await hidden('settings')) && (await hidden('pause')));
  await ev(() => document.getElementById('set-sound').click());
  const sndP = await ev(() => ({ val: document.getElementById('set-sound-val').textContent, muted: window.__THREE_GAME_TEST_HOOKS__.game.audio.muted }));
  check('B5 一時停止から開いた設定でもサウンドを切り替えられる', sndP.val === 'オフ' && sndP.muted === true, JSON.stringify(sndP));
  await ev(() => document.getElementById('set-sound').click()); // 元に戻す
  await ev(() => document.getElementById('set-close').click());
  await P.waitForTimeout(300);
  check('B6 設定を閉じると一時停止メニューに戻る', (await hidden('settings')) && !(await hidden('pause')));
  await ev(() => document.getElementById('resume').click());
  await P.waitForTimeout(300);
  check('B7 「潜水に戻る」で潜水に復帰する', (await hidden('pause')));

  // ===== (151) 一時停止メニューから、持っている魚を選んで放す
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.diveCatch = [{ id: 'clownfish', kg: 1.5 }, { id: 'boxfish', kg: 0.8 }]; g.creatures.setCarrying(true); });
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.setPaused(true));
  await P.waitForTimeout(300);
  const rel1 = await ev(() => { const b = document.getElementById('pause-release'); return { hidden: b.classList.contains('hidden'), text: b.textContent }; });
  check('C1 (151) 魚を持っているときは「持っている魚を放す」が出る', !rel1.hidden && /2匹/.test(rel1.text), JSON.stringify(rel1));
  await ev(() => document.getElementById('pause-release').click());
  await P.waitForTimeout(300);
  const list1 = await ev(() => ({ releaseOpen: !document.getElementById('release').classList.contains('hidden'), pauseHidden: document.getElementById('pause').classList.contains('hidden'), btns: [...document.querySelectorAll('#release-list button')].map((b) => b.textContent) }));
  check('C2 (151) 押すと持っている魚の一覧が出る（即全部放しにはならない）', list1.releaseOpen && list1.pauseHidden && list1.btns.length === 2 && list1.btns[0] !== list1.btns[1], JSON.stringify(list1));
  await ev(() => document.getElementById('release-close').click());
  await P.waitForTimeout(300);
  const back1 = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { n: g.diveCatch.length, pauseOpen: !document.getElementById('pause').classList.contains('hidden'), releaseHidden: document.getElementById('release').classList.contains('hidden') }; });
  check('C3 (151) 「戻る」では放さずに一時停止メニューに戻る', back1.n === 2 && back1.pauseOpen && back1.releaseHidden, JSON.stringify(back1));
  await ev(() => document.getElementById('pause-release').click());
  await P.waitForTimeout(300);
  await ev(() => document.querySelectorAll('#release-list button')[0].click());
  await P.waitForTimeout(300);
  const rel2 = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { n: g.diveCatch.length, rest: g.diveCatch.map((c) => c.id), carrying: g.creatures.carrying, pauseOpen: !document.getElementById('pause').classList.contains('hidden'), releaseHidden: document.getElementById('release').classList.contains('hidden'), state: g.state }; });
  check('C4 (151) 一覧から選んだ1匹だけを放して一時停止メニューに戻る（残りは運搬中のまま）', rel2.n === 1 && rel2.rest[0] === 'boxfish' && rel2.carrying === true && rel2.pauseOpen && rel2.releaseHidden && rel2.state === 'paused', JSON.stringify(rel2));
  await ev(() => document.getElementById('pause-release').click());
  await P.waitForTimeout(300);
  await ev(() => document.querySelectorAll('#release-list button')[0].click());
  await P.waitForTimeout(300);
  const rel3 = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const b = document.getElementById('pause-release'); return { n: g.diveCatch.length, carrying: g.creatures.carrying, itemHidden: b.classList.contains('hidden') }; });
  check('C5 (151) 最後の1匹を放すと運搬中の誘引が外れ、項目も消える', rel3.n === 0 && rel3.carrying === false && rel3.itemHidden, JSON.stringify(rel3));

  check('E ページエラー 0', errors.length === 0, errors.join(' | ').slice(0, 200));

  await browser.close(); server.close();
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} PASS`);
  process.exit(fail.length ? 1 : 0);
})();
