/**
 * 修正バッチ4 F4-1 probe: (77)チュートリアル中のマップ発見バナー (80)「海を満喫しよう」の大きさ
 * (82)手記の空表示 (84)shopOpen の終わり方 (85)餌の説明 (86)nightRest の段
 * (89)ストーリーカードのヒント文 (91)写真スポットの節 (92)浮上ボタン (93)浮上の暗転 (95)ベルの削除
 * (84)(85)(86) の台本の流れは probe-fix2-f4 / probe-fix2-f5 / probe-fix3-f3、(92)(93) の潜水中の動きは probe-fix3-f5 で見る。
 * Usage: node scripts/probe-fix4-f1.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const htmlText = html.toString('utf8');
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const url = `http://127.0.0.1:${server.address().port}/`;
  const base = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon', 'reef'], visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'shopOpen', 'board', 'album', 'kitchen', 'bait', 'tankUp'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  async function boot(seed) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    if (seed) await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1000);
    return page;
  }
  const ev = (page, fn, arg) => page.evaluate(fn, arg);
  const closePrologue = async (page) => {
    // 低 fps のヘッドレスでは rAF ポーリングが間に合わないので、間隔ポーリングで待つ
    await page.waitForFunction(() => { const p = document.getElementById('prologue'); return p && !p.classList.contains('hidden') && document.getElementById('pr-text').textContent.length > 0; }, null, { timeout: 90000, polling: 300 });
    for (let i = 0; i < 4; i++) {
      const t = await ev(page, () => document.getElementById('pr-text').textContent);
      await ev(page, () => document.getElementById('pr-go').click());
      if (i < 3) {
        for (let n = 0; n < 50; n++) { await page.waitForTimeout(400); if ((await ev(page, () => document.getElementById('pr-text').textContent)) !== t) break; }
        await page.waitForTimeout(300);
      }
    }
  };

  // ============ S. ビルド内の静的チェック（消した文・要素が残っていない）
  check('S1 (84)：ビルドに「お金が貯まったら」は残っていない', !htmlText.includes('お金が貯まったら'));
  check('S2 (86)：ビルドに「今日の写真、全部買い取ったよ」は残っていない', !htmlText.includes('今日の写真、全部買い取ったよ'));
  check('S3 (85)：ビルドに「餌の種類に応じた魚が寄ってくるよ。」があり、潜水中の餌説明（「次に潜ったとき、餌のボタンで」）はない', htmlText.includes('餌の種類に応じた魚が寄ってくるよ。') && !htmlText.includes('次に潜ったとき、餌のボタンで'));
  check('S4 (89)：ビルドに「タップで編集長の話をもう一度」は残っていない', !htmlText.includes('タップで編集長の話をもう一度'));
  check('S5 (93)(95)：ビルドに ascent-sky / hb-bell は残っていない', !htmlText.includes('ascent-sky') && !htmlText.includes('hb-bell'));
  check('S6 (82)：ビルドに「海底の宝箱に眠る」は残っていない', !htmlText.includes('海底の宝箱に眠る'));

  // ============ A. (77) チュートリアル中はバナーを出さない（visited には足す）
  {
    const page = await boot(null);
    await closePrologue(page);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving' && !window.__THREE_GAME_TEST_HOOKS__.game.paused, null, { timeout: 90000, polling: 300 });
    // チュートリアル潜水のまま未訪問の海域（沖）へ移動する（zone 'offshore' は visited では 'dropoff'）
    const zoneA = await ev(page, () => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.camera.position.set(0, -12, 520); return H.zoneAt(0, 520); });
    const idA = zoneA === 'offshore' ? 'dropoff' : zoneA;
    // 低 fps では exploreCheck（10 フレームごと）まで時間がかかるので、visited に足されるまで待つ
    await page.waitForFunction((id) => window.__THREE_GAME_TEST_HOOKS__.game.save.visited.includes(id), idA, { timeout: 60000, polling: 300 });
    await page.waitForTimeout(1500);
    const a = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { tutDive: g.tutDive, hidden: document.getElementById('map-found').classList.contains('hidden'), q: g.mapFoundQ.length, visited: g.save.visited }; });
    check('A1 (77)：チュートリアル中に新しい海域へ行っても帯は出ない（キューも空）', a.tutDive === true && a.hidden && a.q === 0, JSON.stringify(a));
    check('A2 (77)：visited にはその海域が足される', !!idA && a.visited.includes(idA), `${zoneA}→${idA} / ${a.visited.join(',')}`);
    // チュートリアルでなければ従来どおり帯が出る（未訪問・ゲート外の海域を探して移動する）
    const zone = await ev(page, () => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.tutDive = false; g.tut.step = -1; const gated = ['cold', 'bluehole', 'cave']; for (let x = -600; x <= 600; x += 25) for (let z = -150; z <= 900; z += 25) { const id = H.zoneAt(x, z); if (id && !g.save.visited.includes(id) && !gated.includes(id)) { g.camera.position.set(x, -4, z); return id; } } return null; });
    check('A3a (77)：移動先の未訪問海域が見つかる', !!zone, String(zone));
    await page.waitForFunction(() => !document.getElementById('map-found').classList.contains('hidden'), null, { timeout: 60000, polling: 300 });
    const b = await ev(page, () => ({ name: document.getElementById('mf-name').textContent, visited: window.__THREE_GAME_TEST_HOOKS__.game.save.visited }));
    check('A3 (77)：チュートリアルでなければ新しい海域で帯が出る', /「.+」/.test(b.name) && b.visited.length >= 3, JSON.stringify(b));
    await page.context().close();
  }

  // ============ A'. (77) デバッグ「リセット」の初期セーブが fresh と同じ
  // シードに ui を含める：実機のセーブには ui（端末設定）が入り、リセットは freshSave＋ui を書き戻す経路になる
  // （ui がないとリセットはセーブを消すだけになり、このプローブの「空ならシードを書く」仕込みが古いセーブを書き戻してしまう）
  {
    const page = await boot({ ...base, money: 9999, dives: 9, storyMain: 3, discovered: ['lagoon'], visited: ['lagoon'], found: { clownfish: { photo: '', depth: 5, t: 1, score: 50 } }, ui: { shutter: 1, ctl: 1, base: 2 } });
    // 2 タップ確認（1 回目で確認表示、2 回目で実行＋リロード）。間に再描画が入って確認状態が飛ぶことがあるので、リロードが起きるまで繰り返す
    const tryReset = async () => {
      const nav = page.waitForNavigation({ timeout: 45000, waitUntil: 'commit' }).then(() => true).catch(() => false);
      await ev(page, () => document.getElementById('reset-save').click());
      await page.waitForTimeout(700);
      await ev(page, () => document.getElementById('reset-save').click());
      return nav;
    };
    let resetOk = await tryReset();
    for (let i = 0; i < 2 && !resetOk; i++) resetOk = await tryReset();
    if (!resetOk) throw new Error('デバッグのリセットでリロードが起きなかった');
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 300 });
    const sv = await ev(page, () => JSON.parse(localStorage.getItem('blue-depths-save-v1')));
    check('A4 (77)：リセット後の discovered / visited は lagoon と reef', JSON.stringify(sv.discovered) === '["lagoon","reef"]' && JSON.stringify(sv.visited) === '["lagoon","reef"]', JSON.stringify({ d: sv.discovered, v: sv.visited }));
    check('A5 (77)：リセット後は所持金 0・ダイブ 0・第 1 章から・図鑑なし（fresh と同じ）', sv.money === 0 && sv.dives === 0 && sv.storyMain === 0 && Object.keys(sv.found || {}).length === 0 && !sv.tutorial, JSON.stringify({ m: sv.money, d: sv.dives, s: sv.storyMain }));
    await page.context().close();
  }

  // ============ B. (80) 「海を満喫しよう」の大きさ
  {
    const page = await boot({ ...base, storyMain: 7, storyRead: 7 });
    const r = await ev(page, () => { const el = document.querySelector('.sc-enjoy'); if (!el) return null; const cs = getComputedStyle(el); return { text: el.textContent, fs: cs.fontSize, fw: cs.fontWeight, mt: cs.marginTop, mb: cs.marginBottom }; });
    check('B1 (80)：「海を満喫しよう」は 16px・太さ 800・上下の余白 4px / 2px', !!r && r.text === '海を満喫しよう' && r.fs === '16px' && r.fw === '800' && r.mt === '4px' && r.mb === '2px', JSON.stringify(r));
    await page.context().close();
  }

  // ============ C. (82) 手記の空表示・(91) 写真スポットの節
  {
    const page = await boot({ ...base, spots: ['lagoon'] });
    await ev(page, () => document.getElementById('open-album').click());
    await page.waitForTimeout(500);
    const sec = await ev(page, () => { const el = document.querySelector('#album-body .al-sec'); if (!el) return null; const cs = getComputedStyle(el); return { text: el.textContent, small: !!el.querySelector('small'), mt: cs.marginTop, btw: cs.borderTopWidth, pt: cs.paddingTop }; });
    check('C1 (91)：写真スポットの見出しが区切りの節（22px・罫・14px）で、<small> の説明がない', !!sec && /写真スポット/.test(sec.text) && !sec.small && sec.mt === '22px' && sec.btw === '1px' && sec.pt === '14px', JSON.stringify(sec));
    const spots = await ev(page, () => document.querySelector('#album-body .al-spots')?.textContent ?? '');
    check('C2 (91)：未撮影スポットは「？？？／エリア名」だけ（¥ 表記なし）・撮影済みは名前のまま', !spots.includes('¥') && spots.includes('？？？') && spots.includes('ラグーンの白い砂紋'), spots.slice(0, 120));
    await ev(page, () => document.querySelector('[data-altab="journals"]').click());
    await page.waitForTimeout(400);
    const jr = await ev(page, () => document.querySelector('#album-body .al-count')?.textContent ?? '');
    check('C3 (82)：手記 0 件の表示は「まだ手記を拾っていない。」だけ（宝箱の説明なし）', jr === 'まだ手記を拾っていない。', jr);
    await page.screenshot({ path: path.join(SHOT, 'fix4-f1-album.png') });
    await page.context().close();
  }

  // ============ D. (89) ストーリーカード・(95) ベルの削除
  {
    const page = await boot({ ...base });
    const d = await ev(page, () => ({ bell: !!document.getElementById('hb-bell'), hint: !!document.querySelector('#story-card .sc-hint'), sky: !!document.getElementById('ascent-sky'), card: !!document.getElementById('story-card') }));
    check('D1 (95)(89)(93)：ベル・sc-hint・ascent-sky の要素がない（ストーリーカード自体はある）', !d.bell && !d.hint && !d.sky && d.card, JSON.stringify(d));
    await ev(page, () => document.getElementById('story-card').click());
    await page.waitForFunction(() => !document.getElementById('talk').classList.contains('hidden'), null, { timeout: 30000, polling: 300 });
    check('D2 (89)：ストーリーカードをタップすると編集長の話を聞き直せる（機能は残る）', true);
    await page.context().close();
  }

  check('E ページエラー 0', errors.length === 0, errors.join(' | ').slice(0, 200));
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fail.length ? 1 : 0);
})();
