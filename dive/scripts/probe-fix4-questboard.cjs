/**
 * (124)(125) probe：掲示板の説明の最小化と、依頼の現場での依頼者の吹き出し
 * - (124) 掲示板の台本（boardLines）は 2 段までで、説明は「黄色い円が出る」だけ（「金色の円」の段はない）
 * - (125) 陸で受けた依頼の現場の円に入ると、画面が短く止まって（潜水時間が進まない）依頼者の吹き出しが出る
 * - (125) 達成すると、依頼者からのお礼の吹き出しが出る
 * Usage: node scripts/probe-fix4-questboard.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 5, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, spots: [] };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const H = () => window.__THREE_GAME_TEST_HOOKS__;

  // ---- (124) 掲示板の台本が最小限になっている
  const lines = await ev(() => window.__THREE_GAME_TEST_HOOKS__.boardLines());
  check('B1 掲示板の台本は 5 段まで（受ける説明 3 段＋失敗条件 2 段。2026-12-08 失敗条件を追加）', lines.length <= 5 && lines.some((l) => l.text.includes('失敗')), JSON.stringify(lines.map((l) => l.text)));
  check('B2 (124) 説明は「黄色い円が出る」だけ（金色の円の段はない）', lines.some((l) => l.text.includes('黄色い円')) && !lines.some((l) => l.text.includes('金色の円')), JSON.stringify(lines.map((l) => l.text)));
  check('B3 (124) 話者は女将さんのまま', lines.every((l) => l.who === 'okami'), JSON.stringify(lines.map((l) => l.who)));

  // ---- 潜水の準備（ラグーン）
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="lagoon"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 240000 });
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.tut.step = -1; g.tutDive = false; g.paused = false; g.air = 9999; g.env.night = 0; g.clueSaid = true; g.scenes.stop(); g.save.spots = H.spots().map((s) => s.id); g.pendingSpots.clear(); g.talk.hideMini(); });
  await page.waitForTimeout(1000);

  // ---- (125) 依頼を持たせる（町内会のごみ拾い。場所は今いる所）
  const me = await ev(() => window.__THREE_GAME_TEST_HOOKS__.me());
  await ev((m) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.quests = [{ id: 'qprobe1', kind: 'trash', giver: '町内会', title: '海のごみ拾い', desc: '', zone: 'lagoon', x: m.x, z: m.z, reward: 1200 }]; }, me);

  // ---- 依頼が始まり、円に入って短い停止＋依頼者の吹き出しが出る
  let cut = null;
  try {
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.questCut(), null, { timeout: 180000 });
    cut = await ev(() => window.__THREE_GAME_TEST_HOOKS__.questCut());
  } catch { /* timeout: FAIL として記録 */ }
  check('B4 (125) 円に入ると画面が短く止まる', !!cut, JSON.stringify(cut));
  check('B5 (125) 実行中の依頼は持たせた依頼', (await ev(() => window.__THREE_GAME_TEST_HOOKS__.activeQuestId())) === 'qprobe1');
  const mini = await ev(() => { const m = document.getElementById('talk-mini'); return m && !m.classList.contains('hidden') ? { name: m.querySelector('.tk-name').textContent, text: m.querySelector('.tk-text').textContent } : null; });
  check('B6 (125) 依頼者（町内会）の吹き出しが出る', !!mini && mini.name === '町内会', JSON.stringify(mini));
  check('B7 (125) 文はごみ拾い用のひとこと', !!mini && mini.text === 'ごみはこのあたりにたまっているはずだよ。よろしく頼むね。', mini && mini.text);

  // ---- 止まっている間は潜水時間が進まない
  let frozen = false;
  if (cut) {
    const t0 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.diveTime);
    await page.waitForTimeout(1500);
    const still = await ev(() => window.__THREE_GAME_TEST_HOOKS__.questCut());
    const t1 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.diveTime);
    frozen = !!still && Math.abs(t1 - t0) < 0.001;
    check('B8 (125) 止まっている間は潜水時間が進まない', frozen, `diveTime ${t0} → ${t1}, cut=${JSON.stringify(still)}`);
  } else check('B8 (125) 止まっている間は潜水時間が進まない', false, 'cut が始まらなかった');

  // ---- 停止が終わる
  let ended = false;
  try { await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.questCut() === null, null, { timeout: 180000 }); ended = true; } catch { /* timeout */ }
  check('B9 (125) 短い停止が終わって潜水に戻る', ended);

  // ---- (125) ごみを拾い切ると、お礼の吹き出しが出る
  // この VM は 1 コマに数秒かかることがあるので、固定の待ちではなく「取れた」ことを条件に待つ
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.talk.hideMini());
  const items0 = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.missions.active ? g.missions.items.map((v) => ({ x: v.x, y: v.y, z: v.z })) : []; });
  for (let idx = 0; idx < items0.length; idx++) {
    const gone = await ev(() => !window.__THREE_GAME_TEST_HOOKS__.game.missions.active);
    if (gone) break;
    await ev((p) => { const H = window.__THREE_GAME_TEST_HOOKS__; H.teleport(p.x, p.y, p.z); H.game.vel.set(0, 0, 0); }, items0[idx]);
    try {
      await page.waitForFunction((i) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return !g.missions.active || g.missions.taken[i]; }, idx, { timeout: 60000 });
    } catch { /* 取れていなければ次の項目で FAIL として記録 */ }
  }
  let cleared = false;
  try { await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.missions.active, null, { timeout: 60000 }); cleared = true; } catch { /* timeout */ }
  const gotInfo = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { active: g.missions.active ? { got: g.missions.active.got, need: g.missions.active.need } : null }; });
  check('B10 (125) ごみ拾いを達成できる', cleared, JSON.stringify(gotInfo));
  let thanks = null;
  try {
    await page.waitForFunction(() => { const m = document.getElementById('talk-mini'); return m && !m.classList.contains('hidden') && m.querySelector('.tk-text').textContent.includes('ありがとう'); }, null, { timeout: 90000 });
    thanks = await ev(() => { const m = document.getElementById('talk-mini'); return { name: m.querySelector('.tk-name').textContent, text: m.querySelector('.tk-text').textContent }; });
  } catch { /* timeout */ }
  check('B11 (125) 達成で依頼者（町内会）のお礼が出る', !!thanks && thanks.name === '町内会' && thanks.text === 'ありがとう！ 海がきれいになったよ。', JSON.stringify(thanks));
  const after = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { held: (g.save.quests ?? []).length, done: g.save.questsDone ?? 0 }; });
  check('B12 (125) 依頼は持ち物から消え、達成数に数わる', after.held === 0 && after.done >= 1, JSON.stringify(after));

  check('B13 ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
