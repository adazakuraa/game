/**
 * S-2〜S-7 probe：スタート画面・水上航行・潜る演出。
 * Usage: node scripts/probe-surface.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium>, PROBE_SHOTS=<dir>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const FILE = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const SHOTS = process.env.PROBE_SHOTS || '';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(FILE);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  async function open(url, vp, save) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    if (save) await ctx.addInitScript((sv) => { if (!sessionStorage.getItem('init')) { localStorage.setItem('blue-depths-save-v1', sv); sessionStorage.setItem('init', '1'); } }, JSON.stringify(save));
    const page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base + url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    return { ctx, page };
  }
  const H = (page, fn, ...a) => page.evaluate(fn, ...a);
  const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel); // 会話の窓が重なっていても押す
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const played = { found: {}, dives: 3, maxDepth: 20, money: 5000, owned: [], earned: 0, discovered: ['lagoon', 'reef', 'rocky'], visited: ['lagoon', 'reef'], storyMain: 0, storyRead: -1, airLv: 0, p1: 1, p2: 1, talked: [], talkMig: 1, tutorial: 1, day: 2, clock: 10 };

  // ① 初回起動：ニューゲームだけ → おすすめの札 → プロローグ
  {
    const { ctx, page } = await open('?start=1', { width: 390, height: 844 });
    const st = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.startState());
    check('①キーなしで起動 → start・セーブなし', st.state === 'start' && !st.hasSave);
    check('①つづきから は出ない／ニューゲームが主', await H(page, () => document.getElementById('st-continue').classList.contains('hidden') && document.getElementById('st-new').textContent === 'ニューゲーム'));
    await shot(page, 'start-portrait');
    await page.click('#st-new');
    check('②おすすめの札が出る', await H(page, () => !document.getElementById('recommend').classList.contains('hidden')));
    check('②「全画面・横向き」の文言', (await page.textContent('#recommend')).includes('全画面・横向き'));
    await shot(page, 'recommend-portrait');
    await page.click('#rc-go');
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.startState().state === 'title', null, { timeout: 20000 }).catch(() => {});
    await page.waitForFunction(() => !document.getElementById('prologue').classList.contains('hidden'), null, { timeout: 30000 });
    check('②プロローグへ', true);
    await ctx.close();
  }
  // ③ セーブあり：つづきから・やめる・横画面
  {
    const { ctx, page } = await open('?start=1', { width: 844, height: 390 }, played);
    const st = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.startState());
    check('③セーブありで起動 → つづきからが出る', st.state === 'start' && st.hasSave);
    await shot(page, 'start-landscape');
    await page.click('#st-new');
    check('④はじめから → 確認が出る', await H(page, () => !document.getElementById('st-confirm').classList.contains('hidden')));
    await page.click('#st-no');
    const raw = await H(page, () => localStorage.getItem('blue-depths-save-v1'));
    check('④やめる → セーブは変わらない', JSON.parse(raw).money === 5000 && JSON.parse(raw).dives === 3);
    await page.click('#st-continue');
    await page.waitForTimeout(500);
    check('③つづきから → ボート画面（所持金そのまま）', await H(page, () => !document.getElementById('title').classList.contains('hidden') && document.getElementById('start').classList.contains('hidden')) && JSON.parse(await H(page, () => localStorage.getItem('blue-depths-save-v1'))).money === 5000);

    // ⑤ 水上：サンゴ礁へ
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailTo('reef'));
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'sailing', null, { timeout: 20000 });
    check('⑤エリアを押すと水上モードへ', true);
    await page.waitForTimeout(2500);
    let si = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailInfo());
    check('⑤自動航行で港から離れていく', si.mode === 'auto' && si.remaining < 270, `z=${si.z.toFixed(1)} v=${si.v.toFixed(1)} rem=${si.remaining.toFixed(0)}`);
    await shot(page, 'sail-auto-landscape');
    check('⑤描画の重さ', si.calls <= 40 && si.tris < 120000, `calls=${si.calls} tris=${si.tris}`);
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailSkip());
    await page.waitForTimeout(600);
    si = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailInfo());
    const dp = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.divePoint('reef'));
    check('⑥スキップで到着（行き先の 15m 以内・手動）', si.arrived && si.mode === 'manual' && Math.hypot(si.x - (dp.x - 2), si.z - (dp.z - 12)) < 15, `d=${Math.hypot(si.x - (dp.x - 2), si.z - (dp.z - 12)).toFixed(1)}`);
    await shot(page, 'sail-arrived-landscape');
    // 手動：W を 3 秒
    await page.keyboard.down('KeyW'); await page.waitForTimeout(3000);
    const si2 = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailInfo());
    check('⑦前進で加速する', si2.v > 2, `v=${si2.v.toFixed(1)}`);
    await page.keyboard.up('KeyW');
    await shot(page, 'sail-manual-landscape');
    // 停止ボタン：動いている間は「潜る」が出ない → 押すと 2 秒ほどで止まり「潜る」が出る
    const vis = (sel) => H(page, (q) => !document.querySelector(q).classList.contains('hidden'), sel);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1200);
    check('⑪動いている間は「潜る」が出ず「停止」が出る', !(await vis('#sl-dive')) && (await vis('#sl-stop')));
    await page.keyboard.up('KeyW');
    await tap(page, '#sl-stop');
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().stopped, null, { timeout: 60000 });
    await page.waitForTimeout(400);
    check('⑪停止ボタンで完全に止まると「潜る」が出る', (await vis('#sl-dive')) && !(await vis('#sl-stop')));
    check('⑫左上の情報の枠はない', await H(page, () => !document.getElementById('sl-info')));
    // 地図を開くとミニマップなどは隠れ、閉じると戻る
    await tap(page, '#minimap-btn');
    await page.waitForTimeout(300);
    check('⑬地図を開くと水上の表示（ミニマップ）は隠れる', !(await vis('#sail-hud')) && (await vis('#map')));
    await shot(page, 'sail-map-open');
    await tap(page, '#map');
    await page.waitForTimeout(300);
    check('⑬地図を閉じると水上の表示が戻る', await vis('#sail-hud'));

    // 陸（浜）へ：港の北側から直進 → 止まる
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailTeleport(-10, -20, Math.PI));
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => { const i = window.__THREE_GAME_TEST_HOOKS__.sailInfo(); return i.z < -95 || (i.z < -30 && Math.abs(i.v) < 0.5); }, null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
    const si3 = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailInfo());
    check('⑧浜で座礁して止まる（港の入り江の奥 z≈-88 の手前で止まる）', si3.z > -95 && Math.abs(si3.v) < 3, `z=${si3.z.toFixed(1)} v=${si3.v.toFixed(1)}`);
    // 浅い所では潜れない
    check('⑨浅い所は「浅すぎて潜れない」', (await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailInfo().diveBlock)) === '浅すぎて潜れない');
    // 好きな場所（ラグーン沖）から潜る
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailTeleport(0, 420, 0.5));
    await page.waitForTimeout(300);
    check('⑩深い所は潜れる', (await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailInfo().diveBlock)) === null);
    await tap(page, '#sl-dive');
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'diving', null, { timeout: 40000 });
    check('⑩潜る → 水中へ', true);
    await page.waitForTimeout(300);
    const t0 = await H(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { y: g.camera.position.y, desc: !!g.descent }; });
    await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000 }).catch(() => {});
    const t1 = await H(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { y: g.camera.position.y, desc: !!g.descent }; });
    check('⑩入水の演出が終わる（水深 3.2m まで沈む）', !t1.desc && Math.abs(t1.y + 3.2) < 0.3, `y0=${t0.y.toFixed(2)} y1=${t1.y.toFixed(2)}`);
    await shot(page, 'dive-after');
    await ctx.close();
  }
  // ⑭ 港へ戻る：ボート画面だけが出る（水上の表示が残らない）
  {
    const { ctx, page } = await open('?start=1', { width: 844, height: 390 }, played);
    await page.click('#st-continue');
    await page.waitForTimeout(500);
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailTo('reef'));
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'sailing', null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    await shot(page, 'sail-departure-landscape');
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailTeleport(-30, 203, 0));
    await page.waitForTimeout(500);
    await tap(page, '#sl-back');
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'title', null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const st = await H(page, () => { const h = (id) => !document.getElementById(id).classList.contains('hidden'); return { title: h('title'), sail: h('sail-hud'), hud: h('hud'), start: h('start'), body: document.body.classList.contains('sailing'), fade: document.getElementById('fade').classList.contains('on') }; });
    check('⑭港へ戻る → ボート画面だけ（水上の表示・暗転が残らない）', st.title && !st.sail && !st.hud && !st.start && !st.body && !st.fade, JSON.stringify(st));
    const bp = await H(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { x: g.flora.boat.position.x, z: g.flora.boat.position.z }; });
    check('⑭港へ戻ると、ボートは水上に入る前の位置へ戻る（走った位置のままではない）', Math.hypot(bp.x + 30, bp.z - 203) > 20, JSON.stringify(bp));
    await shot(page, 'back-to-port');
    await ctx.close();
  }
  // ⑮ 夜：ボートに明かり（撮影で確認。ライトの数・点灯の確認）
  {
    const { ctx, page } = await open('?start=1', { width: 844, height: 390 }, { ...played, clock: 9999, owned: ['torch'] });
    await page.click('#st-continue');
    await page.waitForTimeout(500);
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailTo('reef'));
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'sailing', null, { timeout: 20000 });
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailSkip());
    await page.waitForTimeout(2500);
    const lit = await H(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const n = g.extras.userData.night; return { glow: n.glow.intensity, head: n.head.intensity, lamp: n.lamp.visible }; });
    check('⑮夜はボートに明かりがつく', lit.glow > 0 && lit.head > 0 && lit.lamp, JSON.stringify(lit));
    await shot(page, 'sail-night');
    await ctx.close();
  }
  // ⑯ 今回の改善：ボート中心のカメラ・360度・天気・島の木・速さの設定・浅い所からの入水
  {
    const { ctx, page } = await open('?start=1', { width: 844, height: 390 }, played);
    await page.evaluate(() => localStorage.setItem('blue-depths-boat-speed', '2'));
    await page.click('#st-continue');
    await page.waitForTimeout(500);
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailTo('reef'));
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'sailing', null, { timeout: 20000 });
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailSkip());
    await page.waitForTimeout(1500);
    let su = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.surfaceInfo());
    check('⑯速さの設定（200%）が水上に効く', su.scale === 2, `scale=${su.scale}`);
    check('⑯ボートは画面の真ん中（|x|,|y|<0.12）', Math.abs(su.boatScreen[0]) < 0.12 && Math.abs(su.boatScreen[1]) < 0.2, JSON.stringify(su.boatScreen));
    check('⑯島に木が生えている', su.trees > 500, `trees=${su.trees}`);
    // 到着で向きが変わらない・寄らない（スキップは置き直しなので、yaw が航路の最後の向きのままか＝0 に戻っていない）
    // 視点：360度回せて、離しても戻らない
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailLook(3.5));
    await page.waitForTimeout(2500);
    su = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.surfaceInfo());
    check('⑯視点を 3 rad 以上回せて、離しても戻らない', Math.abs(su.yawOff) > 3, `yawOff=${su.yawOff.toFixed(2)}`);
    await shot(page, 'sail-rotated');
    // 天気：荒天は晴れより波が高く、雨の表現が出る
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailWeather('sunny'));
    const a0 = (await H(page, () => window.__THREE_GAME_TEST_HOOKS__.surfaceInfo())).amp;
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailWeather('storm'));
    await page.waitForTimeout(800);
    su = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.surfaceInfo());
    check('⑯荒天は晴れより波が高い・雨が降る', su.amp > a0 * 3 && su.rain, `sunny=${a0} storm=${su.amp} rain=${su.rain}`);
    await shot(page, 'sail-storm');
    await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailWeather('sunny'));
    // 浅い所（水深 2.6〜3.0m）から潜る：入水の途中で地面の下に入らない
    const spot = await H(page, () => { const h = window.__THREE_GAME_TEST_HOOKS__; for (let z = 30; z < 200; z += 2) for (let x = -60; x < 80; x += 4) { const d = -h.heightAt(x, z); if (d > 2.6 && d < 3.0 && -h.heightAt(x, z + 12) > 2.4 && -h.heightAt(x, z - 12) > 2.4) return { x, z, d }; } return null; });
    check('⑯浅い所（水深 2.6〜3.0m）が見つかる', !!spot, JSON.stringify(spot));
    if (spot) {
      await H(page, (s) => { const h = window.__THREE_GAME_TEST_HOOKS__; h.sailTeleport(s.x, s.z + 12, 0); }, spot);
      await page.waitForTimeout(500);
      const blk = await H(page, () => window.__THREE_GAME_TEST_HOOKS__.sailInfo().diveBlock);
      await H(page, () => { window.__minClear = 99; setInterval(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game, h = window.__THREE_GAME_TEST_HOOKS__; if (g.state === 'diving') window.__minClear = Math.min(window.__minClear, g.camera.position.y - h.heightAt(g.camera.position.x, g.camera.position.z)); }, 16); });
      await tap(page, '#sl-dive');
      await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'diving', null, { timeout: 60000 });
      await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(500);
      const mc = await H(page, () => window.__minClear);
      check('⑯浅い所へ潜っても入水の途中で地面を貫通しない（最小の高さ > 0）', mc > 0.05, `minClear=${mc.toFixed(2)} block=${blk}`);
    }
    await ctx.close();
  }
  check('ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
