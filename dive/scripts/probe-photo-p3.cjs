/**
 * P3：目録の全導入種が写真風に差し替わるか／デバッグ一覧で選べるか／GLB の無い種が従来表示か（probe-photo-only.cjs を元にした）。
 * 旧説明：デバッグ「選んだ魚だけ配置」の確認。dive/ を静的配信して play.html を開き、実際の「潜る」ボタンから潜る。
 *   有効：選んだ種だけが近〜中距離に各 per 匹／他の種は 0／撮影の対象判定が動く
 *   無効に戻す：通常の出現に戻る
 * Usage: node scripts/probe-photo-only.cjs [--shots=<dir>]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = path.join(__dirname, '..');
const SH = process.argv.find((a) => a.startsWith('--shots='));
const SHOTS = SH ? path.resolve(SH.slice(8)) : null;
const IDS0 = ['fuurai', 'clownfish', 'chromis', 'kurosuzu', 'tatejima', 'akahata', 'madai', 'nodoguro', 'maaji', 'sardine', 'kawahagi', 'tuna'];
const PER = 1, BATCH = 10;
const MAN = fs.readFileSync(path.join(__dirname, '..', 'src/life/photoManifest.gen.ts'), 'utf8');
const IDS = [...MAN.matchAll(/^  '([\w-]+)': \{ v:/gm)].map((m) => m[1]);
const ONLYARG = process.argv.find((a) => a.startsWith('--ids=')); // 例：--ids=akakukuri,akahata（指定した種だけを 1 バッチで確認）
const ONLY = ONLYARG ? ONLYARG.slice(6).split(',') : null;
const FALLBACK = ['ainame', 'ayu', 'dojou'];
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.PROBE_CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  let page;
  const errors = [];
  const newPage = async (preset) => {
    if (page) await page.close();
    page = await browser.newPage({ viewport: { width: 800, height: 520 } });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    if (preset) await page.addInitScript((v) => { try { localStorage.setItem('blue-depths-debug-only', v); } catch {} }, JSON.stringify(preset));
  };
  await newPage(null);
  const url = `http://127.0.0.1:${server.address().port}/play.html`;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const boot = async () => {
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
    await ev(() => document.getElementById('pr-skip')?.click());
    await page.waitForTimeout(1500);
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title'));
    await page.waitForTimeout(800);
  };
  const dive = async () => {
    // S-2〜S-7 以降：エリア選択 → 水上（自動航行）→ スキップで到着 → 「潜る」→ 入水の演出
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.sailTo('reef'));
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'sailing', null, { timeout: 30000, polling: 300 });
    await page.waitForTimeout(1500);
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.sailSkip());
    await page.waitForTimeout(800);
    // 完全に止まるまで「停止」→ 止まったら「潜る」が出る（水上航行の停止ボタン）
    await ev(() => document.getElementById('sl-stop')?.click());
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().stopped, null, { timeout: 60000, polling: 300 });
    await page.waitForTimeout(500);
    await ev(() => document.getElementById('sl-dive')?.click());
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.sailInfo().state === 'diving', null, { timeout: 60000, polling: 300 });
    await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
    await page.waitForTimeout(1500);
    // 差し替えは「その種が画面に映っていない時」だけ行う設計なので、視線を真下へ向けて待つ
    await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.pitch = -1.5; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); });
  };
  const back = async () => { await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800); };
  /** デバッグ一覧の UI で ids だけを選び、有効にする */
  const select = (ids) => ev((ids) => {
    document.querySelector('[data-only="none"]').click();
    for (const id of ids) { const c = document.querySelector(`input[data-only-id="${id}"]`); if (!c) return 'missing ' + id; c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }
    const o = document.getElementById('dbg-only-on'); o.checked = true; o.dispatchEvent(new Event('change'));
    const p = document.getElementById('dbg-only-per'); p.value = '1'; p.dispatchEvent(new Event('change'));
    return 'ok';
  }, ids);

  await boot();
  await ev(() => { document.getElementById('dbg-fold').open = true; document.getElementById('dbg-panel').open = true; document.getElementById('dbg-only').open = true; });
  const ui = await ev((n) => {
    const rows = [...document.querySelectorAll('.dbg-only-row')];
    return { rows: rows.length, star: rows.filter((r) => r.textContent.includes('★')).length, head: rows.slice(0, n).every((r) => r.textContent.includes('★')) };
  }, IDS.length);
  check(`デバッグ一覧: 全導入種（${IDS.length}）が★付きで先頭に並ぶ`, ui.star === IDS.length && ui.head && ui.rows >= 600, JSON.stringify(ui));
  await ev(() => document.querySelector('[data-only="photo"]').click());
  const st = await ev(() => JSON.parse(localStorage.getItem('blue-depths-debug-only')));
  check('デバッグ一覧: 「写真風の種を全部選ぶ」で全導入種が選ばれる', st.ids.length === IDS.length && IDS.every((i) => st.ids.includes(i)), `${st.ids.length}/${IDS.length}`);

  // 全導入種を BATCH 種ずつ選んで潜り、写真風に差し替わるのを待つ（スマホ相当でなく PC の上限 256MB。同時に全部は取らない）
  const swapped = new Set(), failed = [];
  const batches = [];
  for (let i = 0; i < IDS.length; i += BATCH) batches.push(IDS.slice(i, i + BATCH));
  if (ONLY) { batches.length = 0; batches.push(ONLY); } else batches.push(FALLBACK);
  for (const ids of batches) {
    const isFb = ids === FALLBACK;
    await newPage({ on: true, ids, per: 1 });
    await boot();
    await ev(() => { document.getElementById('dbg-fold').open = true; document.getElementById('dbg-panel').open = true; document.getElementById('dbg-only').open = true; });
    const r = await select(ids); if (r !== 'ok') { check('選択 ' + ids.join(','), false, r); continue; }
    await dive();
    // 差し替え待ち：全種がそろう、または 60 秒進まなくなる（上限 8 分）まで
    let got = [], last = -1, lastAt = Date.now(), flipped = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 480000) {
      got = await ev((ids) => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.filter((rt) => ids.includes(rt.def.id) && rt.photo).map((rt) => rt.def.id), ids);
      if (!isFb && got.length === ids.length) break;
      if (isFb && Date.now() - t0 > 20000) break;
      if (got.length !== last) { last = got.length; lastAt = Date.now(); }
      else if (Date.now() - lastAt > 45000) {
        // 画面に見えている種は差し替えない設計なので、視線を反対（真上）へ向けて一度だけ待ち直す
        if (flipped) break;
        flipped = true; lastAt = Date.now();
        await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.pitch = 1.5; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); });
      }
      await page.waitForTimeout(2000);
    }
    const ps = await ev(() => window.__THREE_GAME_TEST_HOOKS__.photoStats());
    if (ps.failed) failed.push(...ids.map((i) => 'LOADFAIL:' + ps.failed));
    const present = await ev((ids) => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.filter((rt) => ids.includes(rt.def.id) && rt.agents.some((a) => !rt.groups[a.g].absent && !a.taken)).map((rt) => rt.def.id), ids);
    if (isFb) {
      check('フォールバック: GLB の無い種は従来表示（写真風にならず、配置される）', got.length === 0 && present.length === ids.length, `写真風 ${got.length}／配置 ${present.length}/${ids.length}`);
    } else {
      got.forEach((g) => swapped.add(g));
      const miss = ids.filter((i) => !got.includes(i));
      if (miss.length) {
        failed.push(...miss);
        const info = await ev((m) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { st: window.__THREE_GAME_TEST_HOOKS__.photoStats(), sp: g.creatures.list.filter((rt) => m.includes(rt.def.id)).map((rt) => [rt.def.id, rt.def.kind, !!rt.mesh, rt.agents.filter((a) => !rt.groups[a.g].absent).map((a) => a.lod + ':' + a.p.distanceTo(g.camera.position).toFixed(1) + ':s' + a.s.toFixed(2)).join('|')]) }; }, miss);
        console.log('  未差し替えの状態', JSON.stringify(info));
      }
      console.log(`  batch ${ids.join(',')} → 差し替え ${got.length}/${ids.length}${miss.length ? ' 未:' + miss.join(',') : ''}（配置 ${present.length}）`);
    }
    if (SHOTS && !isFb) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `p3-${ids[0]}.png`) }); }
  }
  await newPage(null);
  await boot();
  check(`全導入種（${IDS.length}）が写真風に差し替わる`, swapped.size === IDS.length, `${swapped.size}/${IDS.length}${failed.length ? ' 未:' + failed.join(',') : ''}`);
  // 通常に戻す：通常の出現で潜れる
  await ev(() => { const o = document.getElementById('dbg-only-on'); o.checked = false; o.dispatchEvent(new Event('change')); });
  await dive();
  const n = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.filter((rt) => rt.agents.some((a) => !rt.groups[a.g].absent)).length);
  check('無効に戻すと通常の出現', n > 30, `${n} 種`);
  const uniq = [...new Set(errors)];
  console.log('errors:', uniq.length ? uniq.join('\n') : 'なし');
  await browser.close(); server.close();
  process.exit(results.every(Boolean) && !uniq.length ? 0 : 1);
})();
