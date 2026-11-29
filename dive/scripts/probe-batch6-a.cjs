/**
 * バッチ6-A probe：(126) 依頼の進捗・状態表示の撤去と時間制限の廃止／(128) 夜にする暗転／(129) 編集長の実績説明の削除
 * - (126) 依頼の表示（#ms-prog）に残り時間・「円の中へ」が出ない。バーは隠れる
 * - (126) 落とし物で遠くに離れても「近づいている…」等の状態トーストが出ない。時間がたっても時間切れで失敗しない
 * - (128) しおさい亭で「夜にする」を押すと #dawn の暗転（札は「夜」）が出て、明けると時計が夜になり、店は開いたまま
 * - (129) 光景を撮った後でも編集長の実績説明の台本は始まらない。アルバムの画面は開ける
 * Usage: node scripts/probe-batch6-a.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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

  // ================= (126) 潜水中 =================
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    const ev = (fn, arg) => page.evaluate(fn, arg);

    await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelector('[data-dp="lagoon"]').click());
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 240000 });
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
    await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.tut.step = -1; g.tutDive = false; g.paused = false; g.air = 9999; g.env.night = 0; g.clueSaid = true; g.scenes.stop(); g.save.spots = H.spots().map((s) => s.id); g.pendingSpots.clear(); g.talk.hideMini(); g.input.poll = () => {}; });
    await page.waitForTimeout(1000);

    // トーストを記録する
    await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.__toasts = []; const orig = g.toast.bind(g); g.toast = (t, k, d) => { g.__toasts.push(String(t)); return orig(t, k, d); }; });

    // ---- 落とし物：遠くに離れても状態トーストが出ず、時間切れにもならない
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.startMission('lost'));
    await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__.game.missions.active, null, { timeout: 60000 });
    const lost0 = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game, a = g.missions.active; return { kind: a.kind, hasT: 't' in a, hasTime: 'time' in a, spot: { x: a.spot.x, y: a.spot.y, z: a.spot.z } }; });
    check('A1 (126) 依頼に制限時間の情報を持たない', lost0.kind === 'lost' && !lost0.hasT && !lost0.hasTime, JSON.stringify(lost0));
    await ev((s) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.position.set(s.x + 150, s.y, s.z + 150); g.__toasts.length = 0; }, lost0.spot);
    // ゲーム内時間を大きく進めて、周期の知らせが出る条件を満たす
    for (let i = 0; i < 6; i++) { await ev(() => { window.__THREE_GAME_TEST_HOOKS__.game.time += 120; }); await page.waitForTimeout(700); }
    const far = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { active: !!g.missions.active, toasts: g.__toasts.slice() }; });
    const stateToast = far.toasts.filter((t) => /近づいている|まだ遠い|金色の円の中のどこか|すぐ近く|時間切れ/.test(t));
    check('A2 (126) 離れていても状態の知らせ（近づいている等）が出ない', far.active && stateToast.length === 0, JSON.stringify(far.toasts));
    check('A3 (126) 時間がたっても時間切れで失敗しない', far.active, `active=${far.active}`);

    // ---- 落とし物を達成して終わらせる（真上へ移動）
    await ev((s) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.position.set(s.x, s.y, s.z); }, lost0.spot);
    await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.missions.active, null, { timeout: 60000 });

    // ---- ごみ拾い：表示は目的の進み具合だけ。バーは隠れる
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.startMission('trash'));
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.missions.active?.kind === 'trash', null, { timeout: 60000 });
    await page.waitForTimeout(600);
    const hud = await ev(() => { const prog = document.getElementById('ms-prog'), bar = document.getElementById('ms-bar-fill'); return { prog: prog.textContent, barVis: bar.parentElement.style.visibility, rootHidden: document.getElementById('mission').classList.contains('hidden') }; });
    check('A4 (126) 依頼の表示に残り時間・状態の文が出ない', !/残り|秒|円の中へ/.test(hud.prog) && !hud.rootHidden, JSON.stringify(hud));
    check('A5 (126) 目的の進み具合（個数）は出る', /\/ 6個/.test(hud.prog), hud.prog);
    check('A6 (126) 残り時間のバーは隠れている', hud.barVis === 'hidden', hud.barVis);
    await ctx.close();
  }

  // ================= (129)(128) ボート画面 =================
  {
    // (129) 用：光景を撮ってあるが 'album' は未読、というセーブ
    const sv129 = { ...base, talked: allTalked.filter((t) => t !== 'album'), scenes: { whalesleep: true } };
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, sv129);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(5000);
    const talkState = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const tk = document.getElementById('talk'); return { active: !!g.talk.active, talkHidden: !tk || tk.classList.contains('hidden') }; });
    check('B1 (129) 編集長の実績説明の台本は始まらない', !talkState.active && talkState.talkHidden, JSON.stringify(talkState));
    await page.evaluate(() => document.getElementById('open-album').click());
    await page.waitForTimeout(600);
    const albumOpen = await page.evaluate(() => !document.getElementById('album').classList.contains('hidden'));
    check('B2 (129) アルバム（実績）の画面自体は開ける', albumOpen);
    await page.evaluate(() => document.getElementById('album-close').click());
    await ctx.close();
  }
  {
    // (128) 用：朝（clock 0）・ライト持ち
    const sv128 = { ...base, clock: 0 };
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, sv128);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.getElementById('open-kitchen').click());
    await page.waitForFunction(() => !document.getElementById('kitchen').classList.contains('hidden'), null, { timeout: 30000 });
    const before = await page.evaluate(() => document.getElementById('k-sleep').innerHTML);
    check('C0 (128) 昼はボタンが「夜にする」', before.includes('夜にする'), before);
    await page.evaluate(() => document.getElementById('k-sleep').click());
    let duskCard = null;
    try {
      await page.waitForFunction(() => { const d = document.getElementById('dawn'); return d.classList.contains('on') && !d.classList.contains('hidden'); }, null, { timeout: 30000 });
      duskCard = await page.evaluate(() => document.getElementById('dw-day').textContent);
    } catch { /* timeout: FAIL として記録 */ }
    check('C1 (128) 夜にする操作で暗転が出る', duskCard !== null, `dw-day=${duskCard}`);
    check('C2 (128) 暗転の札は「夜」', duskCard === '夜', `dw-day=${duskCard}`);
    await page.waitForFunction(() => document.getElementById('dawn').classList.contains('hidden'), null, { timeout: 60000 });
    const after = await page.evaluate(() => ({ label: document.getElementById('k-sleep').innerHTML, kitchenOpen: !document.getElementById('kitchen').classList.contains('hidden'), clock: window.__THREE_GAME_TEST_HOOKS__.game.save.clock }));
    check('C3 (128) 明けると夜になっていて、店は開いたまま', after.label.includes('朝にする') && after.kitchenOpen, JSON.stringify(after));
    await ctx.close();
  }

  check('JS エラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail}/${results.length} PASS`);
  await browser.close();
  server.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
