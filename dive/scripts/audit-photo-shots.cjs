/**
 * 写真風モデル全種の実機撮影と「高精細版（hi）で表示されているか」の確認（2026-12-14）。
 * 各種を、ゲームの海（種が出る場所）に出し、写真風の本体（hi）が届くのを待ってから、真横と斜め前の 2 角度で撮る。
 * 撮影の時点の状態（photo／photoHi／L0 の三角形数／画像の幅／LOD）を記録し、高精細版になった・ならなかった（理由つき）を判定する。
 * Usage: node scripts/audit-photo-shots.cjs [--out=docs/photo-audit] [--shard=0/3] [--only=id,id] [--wait=40000]
 *   出力: <out>/photos/<id>-side.jpg・<id>-oblique.jpg、<out>/records-<shard>.json（種ごとの記録。再実行で続きから）
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = path.join(__dirname, '..');
const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'docs', 'photo-audit')));
const [SI, SN] = arg('shard', '0/1').split('/').map(Number);
const ONLY = arg('only', '').split(',').filter(Boolean);
const WAIT = parseInt(arg('wait', '40000'), 10);
const LIMIT = parseInt(arg('limit', '0'), 10); // 1 回の起動で撮る種数。読み込み済みの画像が積み上がって予算を使い切るのを避けるため、少数ごとに起動し直す（run-audit-photo-shots.sh）
let shotCount = 0;
const MIND = parseFloat(arg('min', '0.4')), DK = parseFloat(arg('k', '1.5')); // 撮影距離 = max(min, 体長 × k)。小さい種を大きく写すには --min=0.15 --k=1.3
const W = 640, H = 480;
const PLACES = ['reef', 'lagoon', 'rocky', 'wall', 'offshore', 'kelp', 'ruins', 'deep', 'bluehole'];
const ALL_VIEWS = { side: [0, 0], oblique: [40, 14], top: [0, 90] }; // az：0＝個体の右側・90＝正面。斜め前＝右前 40°、少し上から。top＝真上から（el 90°）
const VIEWS = Object.fromEntries(arg('views', 'side,oblique').split(',').map((v) => [v, ALL_VIEWS[v]])); // --views=top で真上だけ撮る（貝・ウニ・ナマコ・ヒトデの確認資料用）
const FIT = process.argv.includes('--fit');
const PROC = process.argv.includes('--proc'); // --proc：写真風モデルを持たない種（手続き生成の体）を、本体の読み込みを待たずに撮る（分類順の一覧 docs/photo-taxon 用）
const FITK = parseFloat(arg("fitk", "0.55"));
const FIRST = Object.keys(VIEWS)[0];
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };

(async () => {
  fs.mkdirSync(path.join(OUT, 'photos'), { recursive: true });
  const TAG = arg('tag', `${SI}of${SN}`); // 記録ファイルの名前（撮り直しは別名にして元の記録を壊さない）
  const recFile = path.join(OUT, `records-${TAG}.json`);
  const rec = fs.existsSync(recFile) ? JSON.parse(fs.readFileSync(recFile, 'utf8')) : {};
  const save = () => fs.writeFileSync(recFile, JSON.stringify(rec, null, 1));
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'warning' && /写真風|本体への差し替え/.test(m.text())) errors.push('W:' + m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => document.getElementById('pr-skip')?.click());
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('title'));
  await page.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    window.__step = (n, dt = 0.05) => {
      const V = g.camera.position.constructor, cp = g.camera.position;
      for (let i = 0; i < n; i++) { g.updateDiver(dt); g.creatures.update(dt, cp, g.vel, g.camera.getWorldDirection(new V())); g.flora.update(cp, g.time); g.terrain.update(cp.x, cp.z, g.terrain.radius, 1); }
      g.env.update(dt, g.camera, g.renderer, g.time);
    };
  });
  const ev = (f, a) => page.evaluate(f, a);
  // 対象：目録に載る種（別名を含む）
  const man = fs.readFileSync(path.join(ROOT, 'src/life/photoManifest.gen.ts'), 'utf8');
  const manifest = {};
  for (const m of man.matchAll(/^\s*'([^']+)': \{ v: '[^']*', hi: \{ bytes: (\d+), tris: (\d+), tex: \[(\d+), (\d+)\] \}, lo: \{ bytes: (\d+), tris: (\d+), tex: \[(\d+), (\d+)\] \}/gm)) manifest[m[1]] = { hiTris: +m[3], hiTex: [+m[4], +m[5]], loTris: +m[7], loTex: [+m[8], +m[9]] };
  const all = await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.map((rt) => ({ id: rt.def.id, name: rt.def.name, kind: rt.def.kind, size: rt.def.size, model: window.__THREE_GAME_TEST_HOOKS__.photoIdOf(rt.def.id) })));
  const targets = all.filter((s) => (PROC ? !s.model : s.model)).sort((a, b) => (a.id < b.id ? -1 : 1)).filter((_, i) => i % SN === SI).filter((s) => !ONLY.length || ONLY.includes(s.id));
  console.log(`対象 ${targets.length} 種（全種 ${all.length}、shard ${SI}/${SN}）`);
  let todo = targets.filter((s) => !rec[s.id]);
  for (const place of PLACES) {
    if (!todo.length) break;
    try {
      await ev((p) => window.__THREE_GAME_TEST_HOOKS__.setState(p), place);
      await page.waitForTimeout(1200);
      await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 60000 });
      await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; g.creatures.buildBudgetMs = 6; for (const rt of g.creatures.list) for (const gr of rt.groups) gr.absent = true; window.__step(20); g.paused = true; window.__camHome = { p: g.camera.position.clone(), r: g.camera.rotation.clone(), yaw: g.yaw, pitch: g.pitch }; });
    } catch (e) { console.log('場所に入れない', place, String(e).slice(0, 100)); continue; }
    const here = await ev((ids) => ids.filter((id) => { const rt = window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((x) => x.def.id === id); return !!(rt && rt.agents[0]); }), todo.map((s) => s.id));
    console.log(`場所 ${place}: ${here.length} 種が出ている`);
    for (const id of here) {
      if (LIMIT && shotCount >= LIMIT) break;
      shotCount++;
      const s = targets.find((x) => x.id === id), mf = manifest[s.model];
      const r = { id, name: s.name, kind: s.kind, size: s.size, model: s.model, alias: s.model !== id, place, manifest: mf || null, shots: {}, ok: false, reason: '' };
      const dist = Math.max(MIND, s.size * DK);
      const view = (name, fresh) => ev(([id, az, el, d, fresh, fit, FITK]) => {
        const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
        h.hudVisible(false);
        if (fresh && window.__camHome) { const c = window.__camHome; g.camera.position.copy(c.p); g.camera.rotation.copy(c.r); g.yaw = c.yaw; g.pitch = c.pitch; g.camera.updateMatrixWorld(); } // 前の種の撮影位置から基準点を取り直すと、種ごとに深く沈んで暗くなる
        if (fit) { // --fit：個体の実際の大きさ（形の外寸 × 個体の倍率）で画面の約 55% になる距離にする
          const rt = g.creatures.list.find((x) => x.def.id === id);
          if (rt && rt.mesh) { const bb = rt.mesh.geometry.boundingBox || (rt.mesh.geometry.computeBoundingBox(), rt.mesh.geometry.boundingBox); const sc = (rt.agents[0] && rt.agents[0].s) || 1; const ext = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * sc; d = Math.max(0.1, ext / (FITK * 2 * Math.tan((g.camera.fov * Math.PI) / 360))); window.__fitDist = window.__fitDist || {}; window.__fitDist[id] = { d, ext }; }
          else if (window.__fitDist && window.__fitDist[id]) d = window.__fitDist[id].d;
        }
        for (const rt of g.creatures.list) { const me = rt.def.id === id; for (const gr of rt.groups) { if (!me) gr.absent = true; } }
        h.showcaseView(id, az, el, d, fresh);
        window.__step(2, 0.01);
        h.showcaseView(id, az, el, d, false);
        g.renderer.render(g.scene, g.camera);
      }, [id, ...VIEWS[name], dist, fresh, FIT, FITK]);
      const state = () => ev((id) => {
        const H = window.__THREE_GAME_TEST_HOOKS__, rt = H.game.creatures.list.find((x) => x.def.id === id);
        if (!rt || !rt.mesh) return { mesh: false, assets: H.photoAssets(id) };
        const g = rt.mesh.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3, map = rt.mesh.material && rt.mesh.material.map, im = map && map.image;
        return { mesh: true, idOf: H.photoIdOf(id), absent: rt.groups.map((x) => x.absent), pin: !!H.game.creatures.pin, photo: !!rt.photo, photoHi: !!rt.photoHi, tris, texW: im ? im.width : 0, texH: im ? im.height : 0, lod: rt.agents[0].lod, assets: H.photoAssets(id), stats: H.photoStats() };
      }, id);
      try {
        await view(FIRST, true);
        const t0 = Date.now(); let st = null;
        while (Date.now() - t0 < WAIT) {
          await page.waitForTimeout(700);
          await view(FIRST, false);
          st = await state();
          if (PROC && st.mesh) break;
          // 手続き生成の体が先にできていると、ゲームは「映っている間は差し替えない」規則で保留する（撮影の個体は常に画面内）。潜り始めの暗転と同じ条件（buildBudgetMs を上げる）で 1 回だけ差し替えを促し、印を残す
          if (st.mesh && st.assets && (!st.photo || (st.assets.hi && !st.photoHi))) { r.swapNudged = true; await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.creatures.buildBudgetMs = 1e9; window.__step(2, 0.01); g.creatures.buildBudgetMs = 6; }); st = await state(); }
          if (st.mesh && st.photo && st.photoHi && st.assets && st.assets.hi) { await page.waitForTimeout(300); await view(FIRST, false); st = await state(); break; }
        }
        r.state = st; r.waitMs = Date.now() - t0;
        const hiOk = st && st.mesh && st.photo && st.photoHi;
        const trisHi = hiOk && mf && Math.abs(st.tris - mf.hiTris) <= Math.max(60, mf.hiTris * 0.05);
        r.ok = !!(hiOk && (trisHi || (mf && st.tris > mf.loTris * 1.5)));
        if (!r.ok) {
          if (!st || !st.mesh) r.reason = 'メッシュが作られなかった（撮影時点で個体の体がない）';
          else if (!st.photo) r.reason = st.assets ? '写真風に差し替わらなかった（軽量版は読み込み済み。手続き生成のまま）' : '写真風の画像が読み込まれなかった（手続き生成のまま。読み込み待ちの時間切れか、予算の枠が足りない）';
          else if (!st.photoHi) r.reason = st.assets && st.assets.hi ? '本体は届いたが L0 に反映されなかった（軽量版のまま）' : '本体（hi）が届かなかった（軽量版のまま。' + (st.stats && st.stats.failed ? '失敗した種あり。' : '') + `${Math.round(r.waitMs / 1000)} 秒待った）`;
          else r.reason = `本体の印は付いたが形が合わない（三角形 ${st.tris}、期待 ${mf && mf.hiTris}）`;
        }
        for (const v of Object.keys(VIEWS)) {
          await view(v, false); await page.waitForTimeout(250); await view(v, false);
          const file = `${id}-${v}.jpg`;
          await page.screenshot({ path: path.join(OUT, 'photos', file), type: 'jpeg', quality: 80 });
          r.shots[v] = 'photos/' + file;
        }
        r.fit = await ev((id) => (window.__fitDist && window.__fitDist[id]) || null, id);
        r.stateAtOblique = await state();
        if (r.ok && r.stateAtOblique && !(r.stateAtOblique.photo && r.stateAtOblique.photoHi)) { r.ok = false; r.reason = '2 枚目の撮影の時点で軽量版に戻っていた'; }
      } catch (e) { r.reason = '撮影中のエラー: ' + String(e).slice(0, 160); }
      await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.creatures.pin = null; g.paused = true; window.__THREE_GAME_TEST_HOOKS__.hudVisible(true); });
      rec[id] = r; save();
      console.log(`${r.ok ? 'HI  ' : 'FAIL'} ${id} (${place}) tris=${r.state && r.state.tris} hi=${r.state && r.state.photoHi}${r.reason ? ' — ' + r.reason : ''}`);
    }
    todo = targets.filter((s) => !rec[s.id]);
  }
  if (!LIMIT || shotCount < LIMIT) for (const s of todo) {
    rec[s.id] = { id: s.id, name: s.name, kind: s.kind, size: s.size, model: s.model, alias: s.model !== s.id, place: null, manifest: manifest[s.model] || null, shots: {}, ok: false, reason: 'どの場所にも個体が出なかったので撮れなかった（出現しない・昼夜や条件つきの可能性）' };
    console.log('MISS', s.id);
  }
  save();
  if (errors.length) console.log('ページの警告/エラー:', errors.slice(0, 10).join(' | '));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
