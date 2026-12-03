/**
 * 修正バッチ8 (148)(149)(150)(152) probe：
 * (148) (106) 運搬中アグロの編集長説明（carryTip）は初回のみ（現状確認：変更なしで満たすこと）
 * (149) 魚を獲った後の「血の匂いでサメが寄ってきた！」説明トーストが出ない（血の匂いの挙動は残る）
 * (150) 銛で撃退できたときの説明トーストが出ない（撃退そのもの・クールダウンは従来どおり）
 * (152) 結果画面に「しおさい亭で料理する」ボタンが無く、夜の潜水後は #res-ok から通常の朝の処理が進む
 * Usage: node scripts/probe-batch8-i.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(ARTIFACT, 'utf8');
  // 静的な確認：消した文言がビルドに残っていない／残す説明は残っている
  check('静的：(149)「血の匂いでサメが寄ってきた」がビルドに無い', !html.includes('血の匂いでサメが寄ってきた'));
  check('静的：(150)「突きが届いた」がビルドに無い', !html.includes('突きが届いた'));
  check('静的：(152) #res-kitchen がビルドに無い', !html.includes('res-kitchen'));
  check('静的：(148) 編集長の初回説明「獲物を持っていると、ふだんおとなしいサメも」は残っている', html.includes('獲物を持っていると、ふだんおとなしいサメも'));

  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];

  // ================= Boot 1: (148)(149)(150) =================
  if ((process.env.PROBE_ONLY || '') !== '2') {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 300000, polling: 2000 });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await ev(() => document.getElementById('pr-skip')?.click());
    await page.waitForTimeout(1200);
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 240000, polling: 1000 });
    await ev(() => { const h = window.__THREE_GAME_TEST_HOOKS__; h.game.tut.step = -1; h.game.tutDive = false; h.setPausedForScreenshot(true); });
    await page.waitForTimeout(500);

    // ---- (148) carry の warn イベントを 2 回流す：編集長の小型吹き出しは初回だけ、接近警告トーストは毎回
    const r148 = await ev(() => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game;
      const minis = [], toasts = [];
      const sm = g.talk.showMini.bind(g.talk); g.talk.showMini = (w, t, s, tg) => { minis.push(t); return sm(w, t, s, tg); };
      const tt = g.toast.bind(g); g.toast = (t, k, d) => { toasts.push(t); return tt(t, k, d); };
      const rt = g.creatures.list.find((r) => r.def.carryAggro);
      const fire = () => { g.lastEncounter = -99; g.creatures.events.push({ type: 'warn', carry: true, def: rt.def, agent: rt.agents[0], p: g.camera.position.clone() }); g.handleEncounters(); };
      fire();
      const first = { minis: minis.length, miniText: minis[0] ?? '', toasts: toasts.length, talked: [...(g.save.talked ?? [])] };
      g.talk.hideMini();
      fire();
      const second = { minis: minis.length, toasts: toasts.length, toastText: toasts[toasts.length - 1] ?? '' };
      g.talk.showMini = sm; g.toast = tt;
      const saved = JSON.parse(localStorage.getItem('blue-depths-save-v1') || '{}');
      return { first, second, savedTalked: saved.talked ?? [] };
    });
    check('(148) 初回の carry 警告で編集長の説明（小型吹き出し）が 1 回出る', r148.first.minis === 1 && /獲物を持っていると/.test(r148.first.miniText), JSON.stringify(r148.first));
    check('(148) 2 回目は編集長の説明が出ない（初回のみ）', r148.second.minis === 1, JSON.stringify(r148.second));
    check('(148) 初回の印 carryShark がセーブに残る', r148.first.talked.includes('carryShark') && r148.savedTalked.includes('carryShark'), JSON.stringify(r148.savedTalked));
    check('(148) 接近警告トースト（獲物の匂いに気づいた…）は毎回出る（警告は説明ではないので残す）', r148.first.toasts === 1 && r148.second.toasts === 2 && /獲物の匂いに気づいた/.test(r148.second.toastText), JSON.stringify(r148.second));

    // ---- (150) 撃退：成功しても説明トーストは出ない（probe-phase11 の thrust と同じ組み立て）
    const thrust = (arg) => ev((o) => {
      const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
      g.save.owned = o.owned;
      g.reload = 0;
      const rt = g.creatures.list.find((r) => r.def.id === o.id);
      const a = rt.agents[0];
      const def = rt.def;
      const hitD = def.size * 0.45 + 0.55;
      const d = def.size * 0.45 + o.surfAbs;
      const pos = g.camera.position, fwd = g.camera.getWorldDirection(g.tmpDir).clone();
      a.p.copy(pos).addScaledVector(fwd, d);
      a.aggro = true; a.mode = 2; a.modeT = 0; a.repelT = 0; a.taken = false; a.v.set(0, 0, 0);
      rt.groups[a.g].absent = false;
      let toastText = '';
      const tt = g.toast.bind(g); g.toast = (t, k, dd) => { toastText = t; return tt(t, k, dd); };
      g.spearT = { rt, agent: a, dist: Math.max(0, d - a.s * 0.3), ang: 0, speed: 0 };
      g.fireSpear();
      g.toast = tt;
      return { mode: a.mode, repelT: a.repelT ?? 0, toast: toastText, taken: a.taken, hitD, d };
    }, arg);
    const rep = await thrust({ owned: ['license', 'speargun'], id: 'silvertip', surfAbs: 2.9 });
    check('(150) 撃退は従来どおり成功する（mode 3・クールダウン 30 秒）', rep.mode === 3 && rep.repelT === 30, JSON.stringify(rep));
    check('(150) 撃退できたときの説明トーストは出ない', rep.toast === '', rep.toast);
    const repJust = await thrust({ owned: ['license', 'speargun'], id: 'silvertip', surfAbs: 0.55 + 0.95 });
    check('(150) ジャスト撃退も成功し（クールダウン 90 秒）、説明トーストは出ない', repJust.mode === 3 && repJust.repelT === 90 && repJust.toast === '', JSON.stringify(repJust));

    // ---- (149) 魚を獲る：bloodIn が寄せても「寄ってきた」説明は出ない。獲ること自体は従来どおり
    const r149 = await ev(() => {
      const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
      const toasts = [];
      const tt = g.toast.bind(g); g.toast = (t, k, d) => { toasts.push(t); return tt(t, k, d); };
      let bloodCalls = 0;
      g.creatures.bloodIn = () => { bloodCalls++; return 1; }; // 血の匂いで 1 頭寄ったことにする
      const fishRt = g.creatures.list.find((r) => { const e = h.edible(r.def.id); return r.def.kind === 'fish' && !r.def.aggro && r.def.size >= 0.3 && r.def.size <= 0.7 && e && e.ok && !e.protected && !e.poison && !e.shark && r.agents.length; });
      const a = fishRt.agents[0];
      g.reload = 0;
      const pos = g.camera.position, fwd = g.camera.getWorldDirection(g.tmpDir);
      a.p.copy(pos).addScaledVector(fwd, 1.0); a.taken = false; fishRt.groups[a.g].absent = false;
      const rnd = Math.random; Math.random = () => 0;
      g.spearT = { rt: fishRt, agent: a, dist: 1.0, ang: 0, speed: 0 };
      g.fireSpear();
      Math.random = rnd;
      return { taken: a.taken, caught: g.diveCatch.length, bloodCalls, toasts: [...toasts], restore: true };
    });
    await page.waitForTimeout(2000); // 旧実装の 1.2 秒遅れトーストが出るならここで出る
    const lateToasts = await ev(() => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game;
      return document.getElementById('toast')?.textContent ?? '';
    });
    check('(149) 魚は従来どおり獲れて、bloodIn（血の匂いで寄る挙動）も呼ばれる', r149.taken === true && r149.caught === 1 && r149.bloodCalls === 1, JSON.stringify(r149));
    check('(149) 獲った知らせは出るが、「サメが寄ってきた」説明は出ない', r149.toasts.some((t) => /を獲った/.test(t)) && !r149.toasts.some((t) => /寄ってきた/.test(t)) && !/寄ってきた/.test(lateToasts), JSON.stringify(r149.toasts) + ' / 表示中: ' + lateToasts);
    await ctx.close();
  }

  // ================= Boot 2: (152) 夜の潜水→結果→#res-ok で朝 =================
  if ((process.env.PROBE_ONLY || '') !== '1') {
    const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish', 'bluetang', 'moorishidol', 'butterfly', 'parrotfish', 'chromis', 'lionfish', 'moray', 'lobster'];
    const found = Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }]));
    const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'deepChart'];
    const seed = { found, dives: 4, maxDepth: 5, money: 1000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 780, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, cooler: [{ id: 'kasumiaji', kg: 3 }, { id: 'tsumuburi', kg: 2 }] };
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 300000, polling: 2000 });
    await page.waitForTimeout(1200);
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')));
    await page.evaluate(() => document.querySelector('[data-dp="lagoon"]')?.click());
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 300000, polling: 2000 });
    await page.waitForTimeout(800);
    // 浮上して結果画面へ。浮上の演出（(93)）は本バッチの対象外で、この VM では 1 コマが極端に重く演出が終わらないため、
    // probe-fixes.cjs と同じく endDive を直接呼んで結果画面から先を検証する（演出経由の流れは probe-fix2-f7 が担保）
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.endDive('surface'));
    await page.waitForFunction(() => !document.getElementById('result').classList.contains('hidden'), null, { timeout: 90000 });
    const r152 = await page.evaluate(() => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game;
      return { btn: !!document.getElementById('res-kitchen'), state: g.state };
    });
    const tr = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.transit());
    check('(152) 結果画面に「しおさい亭で料理する」ボタンが無い', r152.btn === false, JSON.stringify(r152));
    check('(152) 夜の潜水の後は morningDue が立っている', tr.morningDue === true, JSON.stringify(tr));
    const sv0 = await saved();
    check('(152) 結果画面を閉じるまでは日付は進まない', sv0.day === 3, `day=${sv0.day}`);
    await page.evaluate(() => document.getElementById('res-ok')?.click());
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')).day === 4, null, { timeout: 120000, polling: 1000 });
    const sv = await saved();
    check('(152) #res-ok で通常の朝の処理：日付 +1・朝・クーラーは市場へ（空・お金が増えた）', sv.day === 4 && sv.clock === 0 && (sv.cooler ?? []).length === 0 && sv.money > 1000, `day=${sv.day} clock=${sv.clock} money=${sv.money} cooler=${(sv.cooler ?? []).length}`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'title', null, { timeout: 300000, polling: 2000 });
    check('(152) 朝の演出のあとボート画面（title）に戻る', true);
    await ctx.close();
  }

  check('ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  server.close();
  const ng = results.filter((r) => !r.ok);
  console.log(`\n${results.length - ng.length}/${results.length} PASS`);
  process.exit(ng.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
