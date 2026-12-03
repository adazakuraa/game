/**
 * 修正バッチ8 (143)(144)(145) probe：依頼の円の表示・発火・配置と、同時受注 3 件
 * - (145) 同時に 3 件まで受けられる（掲示板で 2 件持ちでも「受ける」が押せて 3 件持ちになる）
 * - (143) 円のある依頼を 3 件持つと、ミニマップの blips に金色の円が 3 つ出る（photo／survey は円を持たない。
 *         特に survey の座標＝潜水ポイントに「入っても何も起きない円」が出ない）
 * - (143) それぞれの円に入ると、対応する依頼が始まる
 * - (144) makeQuest が作る円のある依頼は、中心が全エントリーポイントから 40m 以上離れている
 * - (144) 旧セーブで円がエントリーに重なっている依頼は、読み込み時に 40m 以上離れた場所へ置き直される
 * Usage: node scripts/probe-batch8-f.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
// dive/src/world/layout.ts の DIVE_POINTS（エントリー）。(144) の物差し
const ENTRIES = [
  ['lagoon', -10, 40], ['reef', -30, 215], ['rocky', 112, 200], ['dropoff', 0, 470],
  ['cold', -300, 130], ['ruins', -330, 440], ['bluehole', 300, 545], ['cave', -330, 850],
  ['kelp', 330, 120], ['estuary', 300, -110], ['river', 300, -340], ['deep', 20, 900],
];
const minEntryDist = (x, z) => Math.min(...ENTRIES.map(([, ex, ez]) => Math.hypot(x - ex, z - ez)));
const CIRCLE_KINDS = ['urchin', 'trash', 'lost', 'treasure', 'tag'];
// 部分実行用（この VM は重く、全体を1回で通すと時間がかかりすぎることがある）: PROBE_PART=land|dive
const PART = process.env.PROBE_PART || 'all';

(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'deepChart'];
  const mkSave = (extra) => ({
    found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0,
    discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [],
    day: 5, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true,
    rep: 10, story: 3, spots: [], ...extra,
  });
  const quest = (id, kind, x, z, zone = 'lagoon') => ({ id, kind, giver: '町内会', title: `probe-${id}`, desc: '', zone, x, z, reward: 1200 });
  const boot = async (save) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, save);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    // この VM は並行作業で重いことがあるので、フックの出現は長めに待つ
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 300000 });
    return { ctx, page };
  };

  // ================= (145) 掲示板で 3 件目を受けられる =================
  if (PART === 'all' || PART === 'land') {
    const save = mkSave({
      quests: [quest('qa', 'photo', -10, 40), quest('qb', 'photo', -10, 40)],
      board: [quest('qc', 'trash', -80, 120)],
    });
    const { ctx, page } = await boot(save);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.getElementById('open-quests').click());
    await page.waitForTimeout(800);
    const btn = await ev(() => {
      const b = document.querySelector('[data-take="qc"]');
      return b ? { disabled: b.disabled, text: b.textContent } : null;
    });
    check('F1 (145) 2件持ちでも掲示板の「受ける」が押せる', !!btn && !btn.disabled && btn.text === '受ける', JSON.stringify(btn));
    await page.evaluate(() => document.querySelector('[data-take="qc"]').click());
    await page.waitForTimeout(500);
    const held = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.save.quests.length);
    check('F2 (145) 3件持ちになれる', held === 3, `held=${held}`);
    await page.evaluate(() => document.getElementById('quests-close').click());
    await ctx.close();
  }

  // ================= (144) 旧セーブの置き直し =================
  if (PART === 'all' || PART === 'land') {
    const save = mkSave({
      quests: [quest('old1', 'trash', -10, 40)], // ラグーンのエントリーそのもの
      board: [quest('old2', 'lost', 0, 470, 'dropoff')], // ドロップオフのエントリーそのもの
    });
    const { ctx, page } = await boot(save);
    const pos = await page.evaluate(() => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game;
      return { held: g.save.quests.map((q) => ({ x: q.x, z: q.z })), board: g.save.board.map((q) => ({ x: q.x, z: q.z })) };
    });
    const d1 = minEntryDist(pos.held[0].x, pos.held[0].z), d2 = minEntryDist(pos.board[0].x, pos.board[0].z);
    check('F3 (144) 旧セーブの受注中の円がエントリーから40m以上に置き直される', d1 >= 40, `dist=${d1.toFixed(1)} at (${pos.held[0].x.toFixed(0)},${pos.held[0].z.toFixed(0)})`);
    check('F4 (144) 旧セーブの掲示板の円も置き直される', d2 >= 40, `dist=${d2.toFixed(1)} at (${pos.board[0].x.toFixed(0)},${pos.board[0].z.toFixed(0)})`);
    await ctx.close();
  }

  // ================= 潜水：(143) 円の数と発火、(144) 生成の監査 =================
  if (PART === 'all' || PART === 'dive') {
    const { ctx, page } = await boot(mkSave({}));
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelector('[data-dp="lagoon"]').click());
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 480000 });
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 480000 });
    await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.tut.step = -1; g.tutDive = false; g.paused = false; g.air = 9999; g.env.night = 0; g.clueSaid = true; g.scenes.stop(); g.save.spots = H.spots().map((s) => s.id); g.pendingSpots.clear(); g.talk.hideMini(); g.missions.rescueDeclined = true; });
    await page.waitForTimeout(1000);

    // ---- (144) 生成の監査：種を変えて大量に作り、円のある依頼は全てエントリーから 40m 以上
    const audit = await ev(() => {
      const H = window.__THREE_GAME_TEST_HOOKS__;
      const known = ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp', 'cold', 'ruins', 'estuary', 'river', 'bluehole', 'cave', 'deep'];
      const counts = {}, bad = [];
      for (let seed = 1; seed <= 600; seed++) {
        const q = H.makeQuest(known, seed);
        if (!q) continue;
        counts[q.kind] = (counts[q.kind] ?? 0) + 1;
        if (['urchin', 'trash', 'lost', 'treasure', 'tag'].includes(q.kind)) bad.push({ seed, ...q }); // 距離は外側で測る
      }
      return { counts, placed: bad };
    });
    const violations = audit.placed.filter((q) => minEntryDist(q.x, q.z) < 40 - 1e-9);
    check('F5 (144) 生成される円のある依頼は全てエントリーから40m以上', violations.length === 0,
      `checked=${audit.placed.length} violations=${JSON.stringify(violations.slice(0, 3))}`);
    check('F6 (144) 円のある依頼が各種生成されている', CIRCLE_KINDS.every((k) => (audit.counts[k] ?? 0) > 0), JSON.stringify(audit.counts));

    // ---- (143) 3 件の円が全部出る
    const qs = [quest('qf1', 'trash', -80, 120), quest('qf2', 'lost', 60, 130), quest('qf3', 'urchin', -90, 170)];
    check('F7 (143) プローブの置き場所自体が40m以上', qs.every((q) => minEntryDist(q.x, q.z) >= 40), qs.map((q) => minEntryDist(q.x, q.z).toFixed(0)).join(','));
    await ev((list) => { window.__THREE_GAME_TEST_HOOKS__.game.save.quests = list; }, qs);
    let circles = [];
    try {
      // blips は 10 コマごとに作り直される。この VM は 1 コマに 10 秒前後かかることがあるので、間隔ポーリングで長く待つ
      await page.waitForFunction(() => {
        const b = window.__THREE_GAME_TEST_HOOKS__.game.minimap.blips.filter((x) => x.r === 22 && x.rare && !x.spot);
        return b.length === 3;
      }, null, { timeout: 600000, polling: 2000 });
      circles = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.minimap.blips.filter((x) => x.r === 22 && x.rare && !x.spot).map((x) => ({ x: x.x, z: x.z })));
    } catch { /* timeout: FAIL として記録 */ }
    const allThere = qs.every((q) => circles.some((c) => Math.abs(c.x - q.x) < 0.01 && Math.abs(c.z - q.z) < 0.01));
    check('F8 (143) 3件の円が全部出る', circles.length === 3 && allThere, JSON.stringify(circles));

    // ---- (143) survey／photo は円を持たない（エントリー地点の「何も起きない円」が出ない）
    await ev(() => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game;
      g.save.quests = [...g.save.quests,
        { id: 'qsv', kind: 'survey', giver: '海洋研究所', title: 'probe-survey', desc: '', zone: 'lagoon', x: -10, z: 40, reward: 2200 },
        { id: 'qph', kind: 'photo', giver: '月刊うみなか 編集部', title: 'probe-photo', desc: '', zone: 'lagoon', x: -10, z: 40, reward: 1200, species: 'clown' }];
    });
    // blips が作り直されるまで（12 コマ以上進むまで）待ってから読む
    const frame0 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.frame);
    try { await page.waitForFunction((f0) => window.__THREE_GAME_TEST_HOOKS__.game.frame >= f0 + 12, frame0, { timeout: 600000, polling: 2000 }); } catch { /* timeout: そのまま読んで FAIL として記録 */ }
    const after = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.minimap.blips.filter((x) => x.r === 22 && x.rare && !x.spot).map((x) => ({ x: x.x, z: x.z })));
    check('F9 (143) survey／photo を持っても円は増えない（エントリー地点に出ない）',
      after.length === 3 && !after.some((c) => Math.hypot(c.x + 10, c.z - 40) < 1), JSON.stringify(after));
    await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.quests = g.save.quests.filter((q) => q.id !== 'qsv' && q.id !== 'qph'); });

    // ---- (143) それぞれの円に入ると対応する依頼が始まる
    for (const q of qs) {
      // 前の依頼の短い停止が残っていたら終わるまで待つ
      try { await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.questCut() === null, null, { timeout: 300000, polling: 2000 }); } catch { /* timeout */ }
      // 演出の停止は表示だけのものなので、残っていたら畳んで発火の確認に集中する（発火そのものは通常の questCheck 経路で見る）
      await ev(() => { window.__THREE_GAME_TEST_HOOKS__.game.questCut = null; });
      await ev((t) => { const H = window.__THREE_GAME_TEST_HOOKS__; H.teleport(t.x, -6, t.z); H.game.vel.set(0, 0, 0); }, q);
      let started = null;
      try {
        // questCheck は潜水時間 0.5 秒ごと（dt の上限で最低 10 コマ）。この VM では数分かかることがある
        await page.waitForFunction((id) => window.__THREE_GAME_TEST_HOOKS__.activeQuestId() === id, q.id, { timeout: 900000, polling: 2000 });
        started = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.missions.active ? g.missions.active.kind : null; });
      } catch { /* timeout: FAIL として記録 */ }
      check(`F10 (143) 円に入ると依頼が始まる (${q.id}/${q.kind})`, started === q.kind, `active=${started}`);
      // 次の依頼のために片付ける（潜水終了時の後始末と同じ：実行中を外し、依頼は持ち物のまま）
      await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.talk.hideMini(); g.missions.reset(); g.activeQuest = null; });
      await page.waitForTimeout(1000);
    }
    await ctx.close();
  }

  check('F11 ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
