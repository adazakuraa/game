/**
 * 修正バッチ4 F4-4 probe：(78) 光景はマッコウクジラの後から
 * Usage: node scripts/probe-fix4-f4.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  async function boot(seed) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1200);
    return page;
  }
  // 各エリアで n 回、Math.random=0（抽選は必ず当たる）で潜り直し、出た光景を集める
  const rolls = (page, pts, n) => page.evaluate(async ([pts, n]) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game; const fade = document.getElementById('fade'); const R = Math.random; const out = {};
    Math.random = () => 0;
    try {
      for (const id of pts) for (let i = 0; i < n; i++) {
        const dp = g.constructor.__dp ? null : null; void dp;
        const p = window.__THREE_GAME_TEST_HOOKS__.divePoint(id);
        g.beginDive(p, false, false, fade, Promise.resolve());
        (out[id] ??= []).push([...g.scenes.active].sort().join(','));
      }
    } finally { Math.random = R; }
    return out;
  }, [pts, n]);
  const pts = ['dropoff', 'reef', 'lagoon', 'kelp', 'rocky'];

  // A. whalesleep 前：運の光景は出ない（Math.random=0 でも）
  let page = await boot({ ...base, scenes: {} });
  let r = await rolls(page, pts, 6);
  const all = Object.values(r).flat().filter(Boolean);
  check('A1 whalesleep なし：5 エリア×6 回（抽選は必ず当たる条件）で光景 0', all.length === 0, JSON.stringify(r));
  await page.context().close();

  // A2. 旧セーブ：他の光景だけ撮っていても出ない（撮った実績は残る）
  page = await boot({ ...base, scenes: { baitball: 1 } });
  r = await rolls(page, pts, 4);
  const all2 = Object.values(r).flat().filter(Boolean);
  const kept = await page.evaluate(() => !!window.__THREE_GAME_TEST_HOOKS__.game.save.scenes.baitball);
  check('A2 旧セーブ（baitball だけ撮影済み）も whalesleep まで出ない・実績は残る', all2.length === 0 && kept, JSON.stringify(r));
  await page.context().close();

  // B. whalesleep 後：今どおり出る
  page = await boot({ ...base, scenes: { whalesleep: 1 } });
  r = await rolls(page, ['dropoff', 'reef', 'lagoon'], 3);
  const b = Object.values(r).flat().filter(Boolean);
  check('B1 whalesleep あり：運の光景が出る（dropoff・reef・lagoon のどこかで）', b.length > 0, JSON.stringify(r));
  await page.context().close();

  // C. 章の光景は whalesleep なしでも出る（第 5 章）
  page = await boot({ ...base, scenes: {}, storyMain: 4, storyRead: 4, talked: [...allTalked, 'intro:4'] });
  r = await rolls(page, ['dropoff'], 1);
  check('C1 第 5 章：章の光景 whalesleep は出る', /whalesleep/.test(r.dropoff[0]), JSON.stringify(r));
  await page.context().close();

  // D. 第 5 章クリアの褒め言葉に編集長の一言（受け取るの前）
  page = await boot({ ...base, scenes: { whalesleep: 1 }, storyMain: 5, storyRead: 5, storyClaim: [4], talked: [...allTalked, 'intro:4'] });
  const lines = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const t = g.nextTalk(); return t && t.lines.map((l) => l.text + (l.choices ? ' [choices]' : '')); });
  const iAfter = lines ? lines.findIndex((s) => /珍しい光景を見つけたら写真を送ってくれ/.test(s)) : -1;
  const iClaim = lines ? lines.findIndex((s) => /\[choices\]/.test(s)) : -1;
  check('D1 第 5 章の褒め言葉の後・「受け取る」の前に編集長の一言', iAfter > 0 && iAfter < iClaim, JSON.stringify(lines));
  const lines2 = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.talked = g.save.talked.filter((x) => x !== 'album'); g.save.talked.push('praise:4'); g.save.talked.push('intro:5'); g.save.storyRead = 5; const t = g.nextTalk(); return t && t.id === 'album' ? t.lines.map((l) => l.text) : t && t.id; });
  check('D2 album の 1 段目は「マッコウクジラの写真は実績に残っている」', Array.isArray(lines2) && /マッコウクジラの写真は実績に残っているよ/.test(lines2[0]), JSON.stringify(lines2));
  const ch6 = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const t = g.nextTalk(); return null; }); void ch6;
  await page.context().close();

  // E. 第 6 章（spawning）は whalesleep 後の章の光景として出る
  page = await boot({ ...base, scenes: { whalesleep: 1 }, storyMain: 5, storyRead: 5, clock: 800, talked: [...allTalked, 'intro:5', 'praise:4'] });
  r = await rolls(page, ['reef'], 1);
  const ch = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.chapter && window.__THREE_GAME_TEST_HOOKS__.game.chapter.scene);
  check('E1 第 6 章の章の光景は spawning（夜のサンゴ礁）', ch === 'spawning' && /spawning/.test(r.reef[0]), JSON.stringify({ ch, r }));
  await page.context().close();

  check('エラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  const f = results.filter((x) => !x.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed`); process.exit(f ? 1 : 0);
})();
