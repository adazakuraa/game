/**
 * デバッグ「選んだ魚だけ配置」の確認。dive/ を静的配信して play.html を開き、実際の「潜る」ボタンから潜る。
 *   有効：選んだ種だけが近〜中距離に各 per 匹／他の種は 0／撮影の対象判定が動く
 *   無効に戻す：通常の出現に戻る
 * Usage: node scripts/probe-photo-only.cjs [--shots=<dir>]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = path.join(__dirname, '..');
const SH = process.argv.find((a) => a.startsWith('--shots='));
const SHOTS = SH ? path.resolve(SH.slice(8)) : null;
const IDS = ['fuurai', 'clownfish', 'chromis', 'kurosuzu', 'tatejima', 'akahata', 'madai', 'nodoguro', 'maaji', 'sardine', 'kawahagi', 'tuna'];
const PER = 3;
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
  const page = await browser.newPage({ viewport: { width: 800, height: 520 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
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
  /** 実際の「潜る」ボタンで reef に潜り、潜水中になるまで待つ */
  const dive = async () => {
    await ev(() => document.querySelector('#points [data-dp="reef"]').click());
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 60000, polling: 300 });
    await page.waitForTimeout(3000);
  };
  const census = () => ev((ids) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game, cam = g.camera.position;
    const present = [];
    for (const rt of g.creatures.list) for (const a of rt.agents) if (!rt.groups[a.g].absent && !a.taken) present.push({ id: rt.def.id, d: a.p.distanceTo(cam) });
    const per = {};
    for (const p of present) per[p.id] = (per[p.id] ?? 0) + 1;
    const sel = present.filter((p) => ids.includes(p.id));
    return { total: present.length, species: Object.keys(per).length, per, others: present.filter((p) => !ids.includes(p.id)).length, minD: Math.min(...sel.map((p) => p.d)), maxD: Math.max(...sel.map((p) => p.d)) };
  }, IDS);
  const backToTitle = async () => { await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800); };

  await boot();
  // --- パネル：UI から選べる（チェックボックス一覧・絞り込み・全選択）
  await ev(() => { document.getElementById('dbg-fold').open = true; document.getElementById('dbg-panel').open = true; document.getElementById('dbg-only').open = true; });
  const ui = await ev(() => ({ rows: document.querySelectorAll('.dbg-only-row').length, photo: document.querySelectorAll('.dbg-only-row').length && [...document.querySelectorAll('.dbg-only-row')].slice(0, 12).every((r) => r.textContent.includes('★')) }));
  check('パネル: 全種のチェックボックス一覧が出る（写真風の種が先頭）', ui.rows >= 600 && ui.photo, JSON.stringify(ui));
  await ev(() => document.getElementById('dbg-only-q').dispatchEvent(new Event('input')));
  await ev(() => { const q = document.getElementById('dbg-only-q'); q.value = 'madai'; q.dispatchEvent(new Event('input')); });
  const shown = await ev(() => [...document.querySelectorAll('.dbg-only-row')].filter((r) => !r.hidden).length);
  check('パネル: 絞り込みが効く', shown >= 1 && shown < 10, `表示 ${shown}`);
  await ev(() => { const q = document.getElementById('dbg-only-q'); q.value = ''; q.dispatchEvent(new Event('input')); });
  // 実際にチェックボックスを操作して保存される
  await ev((per) => { document.querySelector('[data-only="none"]').click(); const c = document.querySelector('input[data-only-id="tuna"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); const o = document.getElementById('dbg-only-on'); o.checked = true; o.dispatchEvent(new Event('change')); const p = document.getElementById('dbg-only-per'); p.value = String(per); p.dispatchEvent(new Event('change')); }, PER);
  let st = await ev(() => JSON.parse(localStorage.getItem('blue-depths-debug-only')));
  check('パネル: チェックボックスの操作が保存される', st.on && st.ids.length === 1 && st.ids[0] === 'tuna' && st.per === PER, JSON.stringify(st));
  await ev(() => document.querySelector('[data-only="photo"]').click());
  st = await ev(() => JSON.parse(localStorage.getItem('blue-depths-debug-only')));
  check('パネル: 「写真風の種を全部選ぶ」で 12 種', st.ids.length === 12 && IDS.every((i) => st.ids.includes(i)), String(st.ids.length));

  // --- 有効で潜る
  await dive();
  let c = await census();
  check('有効: 選んだ 12 種だけが出ていて、他の種は 0', c.species === 12 && c.others === 0, `種 ${c.species}／他 ${c.others}／合計 ${c.total}`);
  const wrong = IDS.filter((i) => c.per[i] !== PER);
  check(`有効: 各種 ${PER} 匹ずつ`, wrong.length === 0, wrong.length ? wrong.map((i) => `${i}=${c.per[i]}`).join(' ') : '');
  check('有効: 潜り始めの位置の近〜中距離（3〜18 m。置く距離 4〜12 m＋群れの広がり＋3 秒ぶんの動き）に置かれる', c.minD >= 2.5 && c.maxD <= 18, `${c.minD.toFixed(1)}〜${c.maxD.toFixed(1)} m`);
  // 泳がせても遠くへ行かない（20 秒分）
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.paused = false; });
  await page.waitForTimeout(15000);
  c = await census();
  check('有効: しばらく泳いでも周囲にとどまる', c.maxD <= 30 && c.others === 0, `最大 ${c.maxD.toFixed(1)} m／他 ${c.others}`);
  // 写真風の差し替え
  await page.waitForTimeout(8000);
  const ph = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.filter((rt) => rt.photo).map((rt) => rt.def.id));
  check('有効: 選んだ種が写真風で表示される', ph.length >= 6, `${ph.length} 種が差し替え済み（${ph.join(',')}）`);
  // 撮影の対象判定：マダイの 1 匹の方を向いて対象が取れる
  const tgt = await ev(async () => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    const rt = g.creatures.list.find((r) => r.def.id === 'tuna'), a = rt.agents.find((x) => !rt.groups[x.g].absent && !x.taken);
    g.paused = true;
    g.camera.position.copy(a.p).add(new a.p.constructor(0, 0, 0));
    const f = new a.p.constructor(-Math.sin(a.yaw) * 2.5, 0.2, -Math.cos(a.yaw) * 2.5); // 魚の前方 2.5 m
    g.camera.position.copy(a.p).add(new a.p.constructor(Math.sin(a.yaw), 0, Math.cos(a.yaw)).multiplyScalar(2.2));
    const d = a.p.clone().sub(g.camera.position);
    g.yaw = Math.atan2(-d.x, -d.z); g.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ');
    g.paused = false;
    await new Promise((r) => setTimeout(r, 1500));
    return h.targetInfo();
  });
  check('有効: 撮影の対象判定が通常どおり動く', !!tgt && tgt.id === 'tuna', JSON.stringify(tgt));
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'only-on.png') }); }

  // --- 無効に戻す → 通常
  await backToTitle();
  await ev(() => { const o = document.getElementById('dbg-only-on'); o.checked = false; o.dispatchEvent(new Event('change')); });
  await dive();
  c = await census();
  check('無効: 通常の出現に戻る（多くの種が出る）', c.species > 30 && c.others > 30, `種 ${c.species}／合計 ${c.total}`);
  const base = (await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.creatures.only === null; }));
  check('無効: only が null', base);
  // 再読み込み後も設定が残り、有効に戻して潜れる（反復）
  await ev(() => { const o = document.getElementById('dbg-only-on'); o.checked = true; o.dispatchEvent(new Event('change')); });
  await backToTitle();
  await dive();
  c = await census();
  check('再有効: もう一度選んだ種だけになる', c.species === 12 && c.others === 0, `種 ${c.species}／他 ${c.others}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'なし');
  await browser.close(); server.close();
  process.exit(results.every(Boolean) && !errors.length ? 0 : 1);
})();
