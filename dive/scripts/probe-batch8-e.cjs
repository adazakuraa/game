/**
 * バッチ8-E probe：(142) 説明・セリフの同時表示を原則 1 つにする
 * - E1/E2：小型吹き出しが 2 つ重ならない。2 つ目は待ち行列に入り、1 つ目が閉じてから出る（内容は落ちない）
 * - E3：複数段の吹き出しの途中で次の吹き出しが来ても、段の順序が保たれる（上書きで段が落ちない）
 * - E4：会話（大きい吹き出し）の間は小型吹き出しが中断し、会話が終わったら出し直される
 * - E5：危険の警告（danger トースト）が出ると小型吹き出しは座を譲り、警告が消えたら元の吹き出しが戻る
 * やり方：吹き出しの仕組み（talk.ts）はタイトル画面でもそのまま動くので、潜水はせずに検証する
 * （この VM では並行プローブが多く、潜水の準備だけで時間切れになるため）。警告の受け渡しは
 * Game.updateToasts が担うので、probe-fix4-toplane と同じく updateToasts(dt) を直接呼んで進める。
 * Usage: node scripts/probe-batch8-e.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 5, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, spots: [] };

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(url);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 300000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  // ボート画面の台本が割り込まないよう止め、吹き出しとトーストを空にする
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.talking = true; window.clearTimeout(g.talkTimer); g.talk.hideMini(); g.clearToasts(); g.updateToasts(0.016); });
  await page.waitForTimeout(500);

  const miniState = () => ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game, m = document.getElementById('talk-mini');
    const vis = !!m && !m.classList.contains('hidden');
    return { vis, text: vis ? m.querySelector('.tk-text').textContent : '', queue: g.talk.miniQueue.length, wait: g.talk.miniWait.length, hold: g.talk.miniHold, talkActive: g.talk.active, toast: g.toastCur ? { kind: g.toastCur.kind, text: g.toastCur.text } : null };
  });
  const reset = () => ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.talk.hideMini(); g.clearToasts(); g.updateToasts(0.016); });

  // ================= E1/E2：小型吹き出し同士は 1 つずつ =================
  // 観測はページ内の記録＋ノード側のポーリングで行う（waitForFunction の rAF ポーリングはこの VM では取りこぼす）
  await reset();
  const e1 = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    window.__seen12 = [];
    window.__iv12 = setInterval(() => {
      const m = document.getElementById('talk-mini');
      if (m && !m.classList.contains('hidden')) { const t = m.querySelector('.tk-text').textContent; if (window.__seen12[window.__seen12.length - 1] !== t) window.__seen12.push(t); }
    }, 150);
    g.talk.showMiniSeq([{ who: 'editor', text: 'E1-ONE' }], 1.4);
    g.talk.showMiniSeq([{ who: 'okami', text: 'E1-TWO' }], 30); // 長く出す：観測の窓を広く取る
    const m = document.getElementById('talk-mini');
    return { vis: !m.classList.contains('hidden'), text: m.querySelector('.tk-text').textContent, wait: g.talk.miniWait.length };
  });
  check('E1 (142) 2 つ目の吹き出しは同時に出ず、待ち行列に入る', e1.vis && e1.text === 'E1-ONE' && e1.wait === 1, JSON.stringify(e1));
  let seen12 = [];
  for (let i = 0; i < 40; i++) {
    seen12 = await ev(() => window.__seen12 || []);
    if (seen12.includes('E1-TWO')) break;
    await page.waitForTimeout(3000);
  }
  await ev(() => { clearInterval(window.__iv12); });
  check('E2 (142) 1 つ目が閉じた後、2 つ目が出る（内容が落ちない）', seen12.includes('E1-ONE') && seen12.indexOf('E1-TWO') > seen12.indexOf('E1-ONE'), JSON.stringify(seen12));

  // ================= E3：複数段の順序が保たれる =================
  await reset();
  await page.waitForTimeout(300);
  await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    window.__seen = [];
    window.__iv = setInterval(() => {
      const m = document.getElementById('talk-mini');
      if (m && !m.classList.contains('hidden')) { const t = m.querySelector('.tk-text').textContent; if (window.__seen[window.__seen.length - 1] !== t) window.__seen.push(t); }
    }, 150);
    g.talk.showMiniSeq([{ who: 'editor', text: 'E3-A1' }, { who: 'editor', text: 'E3-A2' }], 1.4);
    g.talk.showMiniSeq([{ who: 'gen', text: 'E3-B1' }], 1.4);
  });
  try {
    await page.waitForFunction(() => (window.__seen || []).includes('E3-B1'), null, { timeout: 120000 });
  } catch { /* timeout */ }
  const seen = await ev(() => { clearInterval(window.__iv); return window.__seen || []; });
  check('E3 (142) 段の順序どおり A1→A2→B1 と出る（途中の段が上書きで落ちない）', JSON.stringify(seen.filter((t) => t.startsWith('E3'))) === JSON.stringify(['E3-A1', 'E3-A2', 'E3-B1']), JSON.stringify(seen));

  // ================= E4：会話が小型吹き出しを中断し、終わったら出し直す =================
  await reset();
  await page.waitForTimeout(300);
  await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.talk.showMiniSeq([{ who: 'editor', text: 'E4-LINE' }], 60);
    window.__runP = g.talk.run([{ who: 'gen', text: 'E4-TALK' }]);
  });
  await page.waitForTimeout(800);
  const e4a = await miniState();
  const talkVis = await ev(() => !document.getElementById('talk').classList.contains('hidden'));
  check('E4a (142) 会話の表示中は小型吹き出しが出ていない（中断される）', talkVis && !e4a.vis && e4a.talkActive, JSON.stringify(e4a));
  await page.waitForTimeout(600);
  await ev(() => { document.querySelector('#talk .tk-dim').dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  let e4b = false;
  try {
    await page.waitForFunction(() => { const m = document.getElementById('talk-mini'); return m && !m.classList.contains('hidden') && m.querySelector('.tk-text').textContent === 'E4-LINE'; }, null, { timeout: 90000 });
    e4b = true;
  } catch { /* timeout */ }
  check('E4b (142) 会話が終わると、中断していた小型吹き出しが出し直される', e4b);

  // ================= E5：危険の警告が座を取り、消えたら元の吹き出しが戻る =================
  await reset();
  await page.waitForTimeout(300);
  await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.talk.showMiniSeq([{ who: 'editor', text: 'E5-LINE' }], 60);
  });
  await page.waitForTimeout(500);
  const e5pre = await miniState();
  check('E5a (142) 準備：セリフが表示されている', e5pre.vis && e5pre.text === 'E5-LINE', JSON.stringify(e5pre));
  // 警告を出し、Game の毎フレーム処理（updateToasts）を直接呼んで受け渡しを進める
  const e5b = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.toastQueue.length = 0;
    g.toast('E5-WARN', 'danger', 300);
    g.updateToasts(0.016);
    const m = document.getElementById('talk-mini');
    return { miniHidden: m.classList.contains('hidden'), hold: g.talk.miniHold, toast: g.toastCur ? g.toastCur.text : null, wait: g.talk.miniWait.length };
  });
  check('E5b (142) 危険の警告が出ると、セリフは座を譲って消える（並ばない）', e5b.miniHidden && e5b.hold === true && e5b.toast === 'E5-WARN' && e5b.wait === 1, JSON.stringify(e5b));
  // 警告の表示時間を使い切らせて、元のセリフが戻るか
  const e5c = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    if (g.toastCur) g.toastCur.shown = 1e9;
    g.updateToasts(0.016);
    const m = document.getElementById('talk-mini');
    return { vis: !m.classList.contains('hidden'), text: m.querySelector('.tk-text').textContent, hold: g.talk.miniHold, toast: g.toastCur };
  });
  check('E5c (142) 警告が消えると、元のセリフが戻る', e5c.vis && e5c.text === 'E5-LINE' && e5c.hold === false && e5c.toast === null, JSON.stringify(e5c));
  await reset();

  check('E6 ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
