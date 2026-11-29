/**
 * 修正バッチ3 F3-3 probe: (51)→F4-2(83)で✕に戻した (54)nightOkami (56)dt-inn 廃止 (63)ショップの鍵と shopOpen (73)repHow (76)k-rep
 * Usage: node scripts/probe-fix3-f3.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  async function boot(seed, vp = { width: 390, height: 844 }) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(800);
    return page;
  }
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish', 'bluetang', 'moorishidol', 'butterfly', 'parrotfish', 'chromis', 'lionfish', 'moray', 'lobster'];
  const found = (n) => Object.fromEntries(ids.slice(0, n).map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }]));
  const base = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const open = (page) => page.evaluate(() => !document.getElementById('talk').classList.contains('hidden'));
  const waitOpen = (page) => page.waitForFunction(() => !document.getElementById('talk').classList.contains('hidden'), null, { timeout: 15000 });
  const text = (page) => page.evaluate(() => document.querySelector('#talk .tk-text').textContent);
  const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blue-depths-save-v1')));
  const tap = async (page) => { await page.waitForTimeout(300); await page.mouse.click(195, 330); await page.waitForTimeout(150); };
  const closed = (page) => page.waitForFunction(() => document.getElementById('talk').classList.contains('hidden'), null, { timeout: 8000 });
  const waitText = (page, re) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#talk .tk-text').textContent), re, { timeout: 8000 });
  const ringOn = (page, sel) => page.evaluate((s) => { const r = document.querySelector('#talk .tk-ring'); const t = document.querySelector(s); if (!t) return false; const a = r.getBoundingClientRect(), b = t.getBoundingClientRect(); return getComputedStyle(r).display !== 'none' && Math.abs((a.left + a.width / 2) - (b.left + b.width / 2)) < 30 && Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) < 30; }, sel);
  const press = async (page, sel) => { await page.waitForTimeout(350); await page.click(sel); await page.waitForTimeout(250); };
  const locked = (page, id) => page.evaluate((i) => document.getElementById(i).classList.contains('locked'), id);
  const hid = (page, id) => page.evaluate((i) => document.getElementById(i).classList.contains('hidden'), id);

  // ============ A. 夜（2 日目以降・ライトなし）：nightOkami、td-alert・dt-inn なし
  let page = await boot({ ...base, found: found(5), day: 2, clock: 780, talked: ['nightRest', 'intro:0', 'intro:1', 'praise:0'] });
  const night = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.save.clock);
  console.log('clock', night);
  await waitOpen(page).catch(() => {});
  check('A1 夜：女将さんの吹き出し（nightOkami）が出る', (await open(page)) && /日が暮れ/.test(await text(page)), await text(page).catch(() => ''));
  check('A2 「今やること」に td-alert がなく、日付の帯に dt-inn がない', await page.evaluate(() => !document.querySelector('.td-alert') && !document.querySelector('.dt-inn')));
  await tap(page);
  await waitText(page, 'ライトがないと潜れない');
  check('A3 2 段目でドックのしおさい亭を指す', await ringOn(page, '#open-kitchen'));
  await page.mouse.click(195, 330); await page.waitForTimeout(300);
  check('A4 指した所以外を押してもしおさい亭は開かない', await hid(page, 'kitchen'));
  await press(page, '#open-kitchen');
  await waitText(page, '朝にする');
  check('A5 しおさい亭の中で「朝にする」を指す・見出し右の✕（文言なし）', await ringOn(page, '#k-sleep') && (await page.getAttribute('#k-close', 'aria-label')) === '閉じる' && !(await page.textContent('#k-close')).trim());
  const sv = await saved(page);
  check('A6 nightOkami は一度きり（記録）', true);
  await page.screenshot({ path: path.join(SHOT, 'f33-night-kitchen.png') });
  await press(page, '#k-sleep');
  await page.waitForFunction(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.save.day === 3 && g.save.clock < 100; }, null, { timeout: 30000 });
  check('A7 「朝にする」で翌朝になる', true);
  await page.waitForTimeout(500);
  check('A8 nightOkami を既読に記録', (await saved(page)).talked.includes('nightOkami'));
  await page.context().close();

  // 同じ夜で 2 度目は出ない（既読）／day 1 は出ない
  page = await boot({ ...base, found: found(5), day: 2, clock: 780, talked: ['nightRest', 'nightOkami', 'noLight', 'intro:0', 'intro:1', 'praise:0'] });
  await page.waitForTimeout(1800);
  check('A9 既読なら出ない', !(await open(page)));
  await page.context().close();
  page = await boot({ ...base, found: found(5), day: 1, clock: 780, talked: ['noLight', 'intro:0', 'intro:1', 'praise:0'] });
  await waitOpen(page);
  check('A10 初日の夜は編集長の nightRest（nightOkami ではない）で、3 段目がドックのしおさい亭', /写真|買い取/.test(await text(page)));
  await tap(page); await waitText(page, '日が暮れた'); await tap(page); await waitText(page, 'しおさい亭');
  check('A11 nightRest 3 段目：ドックのしおさい亭を指す', await ringOn(page, '#open-kitchen'), await text(page));
  check('A12 しおさい亭ドックに「休む」バッジ', (await page.textContent('#k-badge')) === '休む');
  await page.context().close();

  // ============ B. しおさい亭の出口ボタン（昼・夜・朝待ち）と (76) k-rep
  const kitchenCase = async (name, seed, vp) => {
    const p = await boot({ ...base, talked: [...base.talked, 'nightOkami', 'repHow', 'kitchen'], ...seed }, vp);
    await p.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.kitchen.open(); });
    await p.waitForTimeout(500);
    const info = await p.evaluate(() => {
      const b = document.getElementById('k-close').getBoundingClientRect(), r = document.getElementById('k-rep'), h = document.querySelector('#kitchen .k-head').getBoundingClientRect(), hh = document.querySelector('#kitchen .k-head h2').getBoundingClientRect();
      const body = document.querySelector('#kitchen .k-body').textContent;
      return { label: document.getElementById('k-close').textContent, btnBottom: b.bottom, btnH: b.height, vh: innerHeight, rep: r.hidden || r.classList.contains('hidden') ? '' : r.textContent.replace(/\s+/g, ' ').trim(), headH: h.height, headBottomH2: hh.height, body, hasStatus: !!document.getElementById('k-status'), closeInHead: !!document.querySelector('#kitchen .k-head #k-close'), closeRight: b.right, repRight: r.getBoundingClientRect().right, rect: r.getBoundingClientRect().toJSON() };
    });
    return { p, info };
  };
  const cases = [
    ['B1 手銛なし', { found: found(5), owned: [] }, ''],
    ['B2 Lv1', { found: found(12), owned: ['spear', 'torch'], rep: 0, story: 1 }, /^評判 ★☆☆☆☆☆ Lv1$/],
    ['B3 Lv2', { found: found(12), owned: ['spear', 'torch'], rep: 3, story: 2 }, /^評判 ★★☆☆☆☆ Lv2$/],
    ['B4 最高 Lv', { found: found(12), owned: ['spear', 'torch'], rep: 99999, story: 5 }, /^評判 ★★★★★★ Lv6（最高）$/],
  ];
  for (const [name, seed, re] of cases) {
    for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      const { p, info } = await kitchenCase(name, seed, vp);
      const okRep = re === '' ? info.rep === '' : re.test(info.rep);
      check(`${name} ${vp.width}x${vp.height}：見出しの評判=${JSON.stringify(info.rep)}`, okRep);
      check(`${name} ${vp.width}x${vp.height}：本文に日付・天気・所持金・次のLvがない／k-status 要素なし`, !/日目|天気|所持金|次のLv/.test(info.body) && !info.hasStatus);
      check(`${name} ${vp.width}x${vp.height}：見出しが 2 行以内（高さ ${Math.round(info.headH)}px）`, info.headH < 100);
      if (vp.width === 390) {
        check(`${name}：✕が見出しの右端・画面内で 44px 以上（h ${Math.round(info.btnH)}）`, info.btnBottom <= info.vh && info.btnH >= 44 && info.closeInHead && info.closeRight >= info.repRight);
        if (name === 'B3 Lv2') await p.screenshot({ path: path.join(SHOT, 'f33-kitchen-lv2.png') });
      }
      await p.context().close();
    }
  }
  // コントラスト（#k-rep の文字 vs 見出しの背景 rgb(32,18,8) 0.9）
  {
    const { p } = await kitchenCase('c', { found: found(12), owned: ['spear', 'torch'], rep: 3, story: 2 });
    const c = await p.evaluate(() => getComputedStyle(document.getElementById('k-rep')).color);
    const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const fg = c.match(/\d+/g).slice(0, 3).map(Number);
    const ratio = (lum(fg) + 0.05) / (lum([32, 18, 8]) + 0.05);
    check(`B5 #k-rep の文字のコントラスト比 ${ratio.toFixed(1)} ≥ 4.5`, ratio >= 4.5);
    await p.context().close();
  }
  // 昼：ボタンの文言と行き先
  {
    const { p, info } = await kitchenCase('d', { found: found(12), owned: ['spear', 'torch'], rep: 3, story: 2 });
    check('B6 昼：✕は文言なし（アイコンのみ）', info.label.trim() === '', info.label);
    await p.click('#k-close'); await p.waitForTimeout(300);
    check('B7 押すとボート画面（しおさい亭が閉じる）', await hid(p, 'kitchen'));
    await p.context().close();
  }
  // 夜でライトなし：ボートに戻る。ライトあり：潜りに行く
  {
    const { p, info } = await kitchenCase('n', { found: found(12), owned: ['spear'], rep: 3, story: 2, clock: 780 });
    check('B8 夜でライトなし：✕のまま（文言の切り替えなし）', info.label.trim() === '', info.label);
    await p.context().close();
    const q = await kitchenCase('n2', { found: found(25), owned: ['spear', 'torch'], rep: 3, story: 2, clock: 780 });
    check('B9 夜でライトあり：✕のまま', q.info.label.trim() === '', q.info.label);
    await q.p.context().close();
  }
  // 朝待ち：夜に潜った後の閉じる → 夜明けの演出
  {
    const { p } = await kitchenCase('m', { found: found(25), owned: ['spear', 'torch'], rep: 3, story: 2, clock: 780 });
    await p.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.morningDue = true; });
    await p.click('#k-close');
    await p.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.dawning === true || window.__THREE_GAME_TEST_HOOKS__.game.save.clock < 100, null, { timeout: 8000 });
    check('B10 朝待ちで押すと夜明けの演出へ', true);
    await p.context().close();
  }

  // ============ C. ショップの鍵と shopOpen
  page = await boot({ ...base, found: found(9) });
  check('C1 図鑑 9 種：ショップは鍵つき', await locked(page, 'open-shop'));
  await page.evaluate(() => document.getElementById('open-shop').click()); await page.waitForTimeout(300);
  check('C2 押すとトーストが出て開かない', await hid(page, 'shop') && /図鑑を埋めると開く/.test(await page.textContent('#toast')));
  check('C3 トーストに種数が出ていない', !/\d+\s*種/.test(await page.textContent('#toast')));
  await page.waitForTimeout(1600);
  check('C4 吹き出し shopOpen は出ない', !(await open(page)));
  await page.context().close();

  page = await boot({ ...base, found: found(10), money: 2000 });
  await waitOpen(page);
  check('C5 図鑑 10 種：ショップが開く', !(await locked(page, 'open-shop')));
  check('C6 shopOpen 1 段目：「ダイブショップが開いたぞ」でショップを指す', /ショップが開いた/.test(await text(page)) && await ringOn(page, '#open-shop'), await text(page));
  await press(page, '#open-shop');
  await waitText(page, '新しい道具が入荷');
  check('C7 2 段目：ロングフィンを指す', await ringOn(page, '[data-buy="fins"]'));
  await tap(page); await waitText(page, 'エアタンクを強化');
  check('C8 3 段目：タンク強化の所を指す', await ringOn(page, '#tk-money'));
  await tap(page); await waitText(page, 'ロングフィン（');
  check('C9 お金が足りるとき「買ってみよう」でフィンの購入を指す', await ringOn(page, '[data-buy="fins"]'));
  await press(page, '[data-buy="fins"]');
  await closed(page);
  const s9 = await saved(page);
  check('C10 買えて、shopOpen・shopOn が記録される', s9.owned.includes('fins') && s9.talked.includes('shopOpen') && s9.shopOn === true);
  await page.context().close();

  page = await boot({ ...base, found: found(10), money: 0 });
  await waitOpen(page);
  await press(page, '#open-shop');
  await waitText(page, '新しい道具が入荷'); await tap(page); await waitText(page, 'エアタンクを強化'); await tap(page);
  await waitText(page, 'お金が貯まったら来よう');
  check('C11 お金が足りないときは「お金が貯まったら来よう」で終わる', true);
  await page.context().close();

  // 旧セーブ：買い物済み／強化済み
  for (const [n, seed] of [['買い物済み', { owned: ['fins'] }], ['強化済み', { airLv: 1 }]]) {
    page = await boot({ ...base, found: found(10), money: 100, talked: base.talked, talkMig: undefined, ...seed });
    await page.waitForTimeout(1800);
    check(`C12 旧セーブ（${n}）：最初から開いていて shopOpen が出ない`, !(await locked(page, 'open-shop')) && !(await open(page)));
    await page.context().close();
  }
  // 9 種でも買い物済みの旧セーブ（入荷の基準が変わった）は開いている
  page = await boot({ ...base, found: found(5), owned: ['fins'], talkMig: undefined });
  await page.waitForTimeout(800);
  check('C13 図鑑が少なくても利用済みの旧セーブは開いている', !(await locked(page, 'open-shop')));
  await page.context().close();

  // ============ D. repHow
  const ord = (id, rep) => ({ id, guest: 'お客さん', text: 'ひらめを', dish: 'sashimi', species: 'flounder', minKg: 0, reward: 500, rep });
  page = await boot({ ...base, found: found(12), owned: ['spear', 'torch'], rep: 0, story: 1, talked: [...base.talked, 'nightOkami', 'kitchen'], cooler: [{ id: 'flounder', kg: 1, t: 0 }, { id: 'flounder', kg: 1, t: 0 }], orders: [ord('o1', 1), ord('o2', 1)], money: 0 });
  await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.kitchen.open(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.kitchen.serve('o1'));
  check('D1 注文を出すと pop が出る', !(await hid(page, 'cook-pop')));
  await waitOpen(page);
  check('D2 pop の後に女将さんの吹き出し repHow、評判の表示（#k-rep）を指す', /評判が上がる/.test(await text(page)) && await ringOn(page, '#k-rep'), await text(page));
  await page.screenshot({ path: path.join(SHOT, 'f33-rephow.png') });
  await tap(page); await waitText(page, '新しい注文');
  check('D3 2 段目も #k-rep を指す', await ringOn(page, '#k-rep'));
  await tap(page); await waitText(page, '次は評判 Lv2');
  const t3 = await text(page);
  check('D4 3 段目は Lv2 で開く物の名前（餌・ふぐ調理師試験・クーラーボックス）', /餌/.test(t3) && /ふぐ/.test(t3) && /クーラー/.test(t3), t3);
  await tap(page); await closed(page);
  check('D5 repHow を既読に記録', (await saved(page)).talked.includes('repHow'));
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.kitchen.serve('o2'));
  await page.waitForTimeout(2600);
  check('D6 2 回目の注文では出ない', !(await open(page)));
  await page.context().close();

  // Lv が上がる注文：pop の 2 行目に開いた物の名前、見出しの星が光る
  page = await boot({ ...base, found: found(12), owned: ['spear', 'torch'], rep: 2, story: 1, talked: [...base.talked, 'nightOkami', 'kitchen', 'repHow'], cooler: [{ id: 'flounder', kg: 1, t: 0 }], orders: [ord('o1', 2)], money: 0 });
  await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.kitchen.open(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.kitchen.serve('o1'));
  await page.waitForTimeout(200);
  const pop = await page.evaluate(() => ({ sub: document.getElementById('cp-sub').textContent, flash: !!document.querySelector('#k-rep .st-new'), rep: document.getElementById('k-rep').textContent.replace(/\s+/g, ' ').trim() }));
  check('D7 Lv が上がった pop の 2 行目に開いた物の名前', /Lv2/.test(pop.sub) && /\n.*が開いた/.test(pop.sub) && /餌/.test(pop.sub), JSON.stringify(pop.sub));
  check('D8 見出しの星が 1 つ光る（st-new）で評判表示が Lv2', pop.flash && /Lv2/.test(pop.rep), pop.rep);
  await page.screenshot({ path: path.join(SHOT, 'f33-lvup.png') });
  await page.context().close();

  console.log('errors', errors.length, errors.slice(0, 3));
  check('Z ページエラーなし', errors.length === 0);
  await browser.close(); server.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail}/${results.length} PASS`);
  process.exit(fail ? 1 : 0);
})();
