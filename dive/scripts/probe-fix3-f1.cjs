/**
 * 修正バッチ3 F3-1 probe: (50)歯車 (52)プロローグ分割 (55)浮上の文言 (57)図鑑の数 (58)解放順 (60)次の入荷の文 (61)強力ライト (62)餌の文 (66)全章クリア後 (67)掲示板
 * Usage: node scripts/probe-fix3-f1.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
    if (seed) await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1200);
    return page;
  }
  const waitPrologue = (page) => page.waitForFunction(() => { const p = document.getElementById('prologue'); return p && !p.classList.contains('hidden') && document.getElementById('pr-text').textContent.length > 0; }, null, { timeout: 60000 });
  const ev = (page, fn, arg) => page.evaluate(fn, arg);
  const base = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'shopOpen', 'board', 'album', 'kitchen', 'bait', 'tankUp'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const fake = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`fake${i}`, { photo: '', depth: 5, t: 1, score: 50 }]));

  // ============ A. プロローグ（新しいゲーム）
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const page = await boot(null, vp);
    const pages = [];
    await waitPrologue(page);
    const read = () => ev(page, () => { const t = document.getElementById('pr-text'), c = getComputedStyle(t); return { text: t.textContent, lines: Math.round(t.scrollHeight / parseFloat(c.lineHeight)), btn: document.getElementById('pr-go').textContent, skip: !document.getElementById('pr-skip').classList.contains('hidden'), open: !document.getElementById('prologue').classList.contains('hidden'), paused: window.__THREE_GAME_TEST_HOOKS__.game.paused }; });
    let r = await read();
    check(`A1[${tag}] 新しいゲームでプロローグが開き、ゲームは止まっている`, r.open && r.paused);
    for (let i = 0; i < 4; i++) {
      pages.push(r);
      if (i === 0) await page.screenshot({ path: path.join(SHOT, `fix3-f1-prologue-${tag}.png`) });
      if (i < 3) {
        if (i === 1) await page.mouse.click(vp.width / 2, vp.height - 90); // 枠の本文あたりを押しても次へ
        else await ev(page, () => document.getElementById('pr-go').click());
        await page.waitForFunction((t) => document.getElementById('pr-text').textContent !== t && document.getElementById('pr-text').textContent.length > 0, pages[pages.length - 1].text, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(300);
        r = await read();
      }
    }
    check(`A2[${tag}] 4 枚が順に出る（各 40〜55 字以内・4 行以内）`, pages.length === 4 && new Set(pages.map((p) => p.text)).size === 4 && pages.every((p) => p.text.length <= 55 && p.lines <= 4), pages.map((p) => `${p.text.length}字/${p.lines}行`).join(' '));
    check(`A3[${tag}] 最後の 1 枚だけ「潜りはじめる」・スキップは最後で隠れる`, pages.slice(0, 3).every((p) => p.btn.includes('次へ') && p.skip) && pages[3].btn === '潜りはじめる' && !pages[3].skip, pages.map((p) => p.btn).join(','));
    await ev(page, () => document.getElementById('pr-go').click());
    await page.waitForTimeout(500);
    const after = await ev(page, () => ({ hidden: document.getElementById('prologue').classList.contains('hidden'), paused: window.__THREE_GAME_TEST_HOOKS__.game.paused }));
    check(`A4[${tag}] 最後の「潜りはじめる」でプロローグが閉じ、潜水が動き出す`, after.hidden && !after.paused);
    await page.context().close();
  }
  {
    const page = await boot(null);
    await waitPrologue(page);
    await ev(page, () => document.getElementById('pr-skip').click());
    await page.waitForTimeout(500);
    const after = await ev(page, () => ({ hidden: document.getElementById('prologue').classList.contains('hidden'), paused: window.__THREE_GAME_TEST_HOOKS__.game.paused, tut: window.__THREE_GAME_TEST_HOOKS__.game.tut.step }));
    check('A5 「スキップ」で全部飛ばして潜り始める（チュートリアルの最初の段へ）', after.hidden && !after.paused && after.tut >= 0, JSON.stringify(after));
    // (55) チュートリアルの文言
    // 最後の段の文言：コーチの出力を取り出す
    const last = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = 7; g.showCoach(); return document.getElementById('coach').textContent; });
    check('B2 (55) 最終段のコーチ文言に水深 1.6m がなく、浮上ボタンの説明がある', !/1\.6/.test(last) && /浮上/.test(last), last.slice(0, 80));
    await page.context().close();
  }

  // ============ C. 図鑑（見出しの数）
  {
    const page = await boot(base);
    const r = await ev(page, () => { const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game; g.save.found = Object.fromEntries(h.speciesIds().slice(0, 123).map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }])); g.openDex(); return { head: document.getElementById('dex-count').textContent, total: h.speciesIds().length, cards: document.querySelectorAll('.dcard').length, foundCards: document.querySelectorAll('.dcard:not(.unk)').length }; });
    const m = r.head.match(/(\d+) \/ (\d+) 種（([\d.]+)%）/);
    check('C1 (57) 見出しに「123 / 全種数 種（x.x%）」。% は小数 1 桁・分母は SPECIES の数', !!m && m[1] === '123' && +m[2] === r.total && m[3] === ((123 / r.total) * 100).toFixed(1), r.head);
    check('C2 見つけた数 = 見つかったカードの数、分母 = カード数', r.foundCards === 123 && r.cards === r.total, `found=${r.foundCards} cards=${r.cards}`);
    await ev(page, () => window.__THREE_GAME_TEST_HOOKS__.game.closeDex());
    await page.context().close();
  }
  {
    const page = await boot(base);
    await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.openDex(); });
    const head = await ev(page, () => ({ head: document.getElementById('dex-count').textContent, cards: document.querySelectorAll('.dcard').length }));
    const tot = +head.head.match(/\/ (\d+) 種/)[1];
    check('C3 (57) 分母 = 図鑑のカード数、未発見 0 のとき「0 / N 種（0.0%）」', tot === head.cards && /^0 \/ \d+ 種（0\.0%）$/.test(head.head), head.head);
    const z = await ev(page, () => [...document.querySelectorAll('.dz-title')].map((e) => e.textContent));
    check('C4 エリアの見出しにも「0 / n」', z.length > 3 && z.every((t) => /\d+ \/ \d+$/.test(t)), z.slice(0, 3).join(' | '));
    await page.screenshot({ path: path.join(SHOT, 'fix3-f1-dex.png') });
    await page.context().close();
  }

  // ============ D. 解放順（ショップの入荷）
  {
    const page = await boot(base);
    const states = {};
    for (const n of [29, 30, 84, 85, 94, 95, 99, 100, 109, 110]) {
      states[n] = await ev(page, (n) => {
        const g = window.__THREE_GAME_TEST_HOOKS__.game;
        g.save.found = Object.fromEntries(Array.from({ length: n }, (_, i) => [`fake${i}`, { photo: '', depth: 5, t: 1, score: 50 }]));
        g.save.announced = []; g.save.stocked = []; g.save.owned = [];
        g.renderShop();
        const o = {};
        for (const id of ['wide', 'rebreather', 'float', 'shield']) { const b = document.querySelector(`[data-buy="${id}"]`); o[id] = b ? !b.classList.contains('locked') : null; }
        return o;
      }, n);
    }
    const S = states;
    check('D1 (58) ワイドレンズは 85 種から（84 は未入荷）', S[84].wide === false && S[85].wide === true);
    check('D2 (58) リブリーザーは 95 種から', S[94].rebreather === false && S[95].rebreather === true);
    check('D3 (58) シグナルフロートは 100 種から（99 は未入荷・30 種では入荷しない）', S[99].float === false && S[100].float === true && S[30].float === false);
    check('D4 (58) シャークシールドは 110 種（フロートより後）', S[109].shield === false && S[110].shield === true);
    const order = await ev(page, () => [...document.querySelectorAll('#gear [data-buy]')].map((b) => b.dataset.buy));
    check('D5 (58) ショップの並びが解放順（ワイド→リブリーザー→フロート→シールド）', ['wide', 'rebreather', 'float', 'shield'].every((x) => order.includes(x)) && order.indexOf('wide') < order.indexOf('rebreather') && order.indexOf('rebreather') < order.indexOf('float') && order.indexOf('float') < order.indexOf('shield'), order.join(','));
    // 既存セーブ：30 種でフロートを入荷済み（announced）なら引っ込めない
    const keep = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.found = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`fake${i}`, { photo: '', depth: 5, t: 1, score: 50 }])); g.save.announced = ['float']; g.renderShop(); const b = document.querySelector('[data-buy="float"]'); return b && !b.classList.contains('locked'); });
    check('D6 (58) 入荷を知らせ済みのフロートは 40 種でも買える（引っ込めない）', keep === true);
    await page.context().close();
  }

  // ============ E. 強力ライト（強化の行）
  {
    const page = await boot({ ...base, found: fake(75), money: 9999, owned: [], announced: [] });
    const noTorch = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.renderShop(); return { upg: document.querySelectorAll('.gear-upg').length, text: document.getElementById('gear').textContent.includes('強力ライト') }; });
    check('E1 (61) 水中ライトなし・75 種：強化の行・「強力ライト」の文字が出ない', noTorch.upg === 0 && !noTorch.text, JSON.stringify(noTorch));
    const names = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.announced = []; return g.announceStock(); });
    check('E2 (61) 入荷の知らせに強力ライトが入らない', !names.includes('強力ライト'), names.join(','));
    await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.owned = ['torch']; g.renderShop(); });
    const withTorch = await ev(page, () => ({ upg: document.querySelectorAll('.gear-upg').length, text: document.querySelector('.gear-upg')?.textContent }));
    check('E3 (61) 水中ライトを買うと「強化」の行が出る', withTorch.upg === 1 && /強力ライト/.test(withTorch.text), withTorch.text);
    const names2 = await ev(page, () => window.__THREE_GAME_TEST_HOOKS__.game.announceStock());
    check('E4 (61) 買った後の次の入荷の知らせで強力ライトが 1 回だけ出る', names2.includes('強力ライト') && (await ev(page, () => window.__THREE_GAME_TEST_HOOKS__.game.announceStock())).length === 0, names2.join(','));
    await page.context().close();
  }

  // ============ F. ボートの「今やること」・結果画面（あと◯種を出さない）・全章クリア後
  {
    const page = await boot({ ...base, found: fake(12), money: 100 });
    const t = await ev(page, () => document.getElementById('story-card')?.textContent ?? document.getElementById('today')?.textContent ?? document.body.innerText);
    check('F1 (60) ボート画面に「あと」「入荷まで」「次の目標」の文字がない', !/図鑑あと|入荷まで|次の目標|次の入荷|まであと/.test(await ev(page, () => document.getElementById('title').innerText)), '');
    await page.context().close();
  }
  {
    const page = await boot({ ...base, found: fake(12), money: 100, storyMain: 7, storyRead: 7 });
    const r = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const el = document.querySelector('.sc-enjoy'); return { enjoy: el?.textContent, card: el?.parentElement?.textContent }; });
    check('F2 (66) 全章クリア後：「海を満喫しよう」と「写真家の評価：表紙の写真家」', r.enjoy === '海を満喫しよう' && /写真家の評価：表紙の写真家/.test(r.card ?? ''), r.card);
    await page.screenshot({ path: path.join(SHOT, 'fix3-f1-enjoy.png') });
    await page.context().close();
  }

  // ============ G. 結果画面（res-unlock の既定の文）：ビルドにその文が残っていない
  check('G1 (60) ビルドに「入荷まで図鑑あと」「次の目標」「次の入荷：」の文が残っていない', !/入荷まで図鑑あと|次の目標|次の入荷：/.test(html.toString('utf8')));

  // ============ H. 掲示板・しおさい亭
  {
    const page = await boot({ ...base, found: fake(55), money: 9999, owned: ['spear'], rep: 0, boardOn: true });
    const r = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.renderQuests(); return { inn: !!document.querySelector('.q-inn'), txt: document.getElementById('q-board').textContent.includes('しおさい亭の注文') }; });
    check('H1 (67) 手銛ありでも掲示板に「しおさい亭の注文」の行がない', !r.inn && !r.txt, JSON.stringify(r));
    const k = await ev(page, () => ({ exists: !!document.getElementById('k-shop-empty'), txt: document.getElementById('kitchen')?.textContent.includes('評判が上がると買えるように') }));
    check('H2 (62) 「餌は…評判が上がると買えるようになる」の文がない（要素ごと削除）', !k.exists && !k.txt, JSON.stringify(k));
    await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.kitchen.open(); });
    await page.waitForTimeout(400);
    const k2 = await ev(page, () => document.getElementById('kitchen').innerText.includes('評判が上がると買えるように'));
    check('H3 (62) しおさい亭を開いても出ない（評判 Lv1・手銛あり）', k2 === false);
    await page.context().close();
  }

  check('Z ページエラーなし', errors.length === 0, errors.join(' | ').slice(0, 300));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} passed`);
  process.exit(bad ? 1 : 0);
})();
