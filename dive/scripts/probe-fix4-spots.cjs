/**
 * 修正バッチ4 (103) probe：写真スポット・光景がエントリーポイントから基準以上離れている
 * Usage: node scripts/probe-fix4-spots.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const MIN = 40;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);

  const info = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    return {
      spots: h.spots().map((s) => ({ id: s.id, point: s.point, cx: s.cx, cz: s.cz, r: s.r, dp: h.divePoint(s.point), h: h.heightAt(s.cx, s.cz), zone: h.zoneAt(s.cx, s.cz) })),
      scenes: h.sceneFixed().map((s) => ({ ...s, h: h.heightAt(s.x, s.z), zone: h.zoneAt(s.x, s.z) })),
    };
  });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const IDS = ['lagoon', 'reef', 'arch', 'wreck', 'kelp', 'ruins', 'cold', 'bluehole', 'cenote', 'mangrove', 'waterfall', 'whalefall', 'vent'];
  check('S1 スポットの ID は 13 個のまま（セーブの撮影済み記録を壊さない）', JSON.stringify(info.spots.map((s) => s.id)) === JSON.stringify(IDS), info.spots.map((s) => s.id).join(','));
  for (const s of info.spots) {
    const d = dist({ x: s.cx, z: s.cz }, s.dp);
    check(`S2 スポット ${s.id}：円の中心がエントリーから ${MIN}m 以上（${d.toFixed(1)}m）`, d >= MIN);
  }
  check('S3 エントリーポイントはどのスポットの円の中にもない', info.spots.every((s) => dist({ x: s.cx, z: s.cz }, s.dp) > s.r), '');
  const moved = { lagoon: [-14, 95], reef: [15, 250], cenote: [-304, 884] };
  for (const [id, [x, z]] of Object.entries(moved)) { const s = info.spots.find((q) => q.id === id); check(`S4 ${id} は新しい座標 (${x},${z})`, s.cx === x && s.cz === z); }
  const lg = info.spots.find((s) => s.id === 'lagoon'), rf = info.spots.find((s) => s.id === 'reef'), cn = info.spots.find((s) => s.id === 'cenote');
  check('S5 移動先の地形：ラグーンは lagoon ゾーンの浅い砂地、サンゴの根は reef ゾーン、セノーテは洞窟ゾーン', lg.zone === 'lagoon' && lg.h > -9 && rf.zone === 'reef' && rf.h > -12 && cn.zone === 'cave', JSON.stringify([lg.zone, lg.h, rf.zone, rf.h, cn.zone]));
  const pts = await page.evaluate(() => ['dropoff', 'reef', 'lagoon', 'akameeyes'].length && ['reef', 'dropoff', 'estuary', 'river'].map((id) => window.__THREE_GAME_TEST_HOOKS__.divePoint(id)));
  const pt = Object.fromEntries(pts.map((p) => [p.id, p]));
  const sceneEntry = { whalesleep: 'dropoff', spawning: 'reef', akameeyes: 'estuary', ayurun: 'river' };
  for (const s of info.scenes) {
    const d = dist(s, pt[sceneEntry[s.id]]);
    const spawnOutside = s.id !== 'spawning' || d > s.r;
    check(`S6 光景 ${s.id}：中心がエントリーから ${MIN}m 以上（${d.toFixed(1)}m）${s.id === 'spawning' ? '・円の外' : ''}`, d >= MIN && spawnOutside);
  }
  const sp = info.scenes.find((s) => s.id === 'spawning');
  check('S7 一斉産卵の円はサンゴ礁の中（浅さ -14 より浅い）', sp.zone === 'reef' && sp.h > -14, JSON.stringify([sp.zone, sp.h]));
  // 運の光景（エントリーの近くに置くもの）：何度置き直しても 40m 以上
  const rnd = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game; let min = 1e9, n = 0;
    const ids = ['baitball', 'mantatrain', 'whaleshark', 'humpback', 'dolphins', 'hammers', 'noctiluca', 'orcas', 'tornado', 'mantanight', 'lanternrise', 'flashlight'];
    for (const pid of ['dropoff', 'reef', 'lagoon', 'kelp', 'rocky', 'bluehole']) {
      const dp = h.divePoint(pid);
      for (let i = 0; i < 25; i++) {
        g.scenes.start(ids, { x: dp.x, z: dp.z });
        for (const [, c] of g.scenes.centre) { min = Math.min(min, Math.hypot(c.x - dp.x, c.z - dp.z)); n++; }
      }
    }
    g.scenes.stop();
    return { min, n };
  });
  check(`S8 運の光景（12 種×6 エリア×25 回 = ${rnd.n} 個）の最短距離 ${rnd.min.toFixed(1)}m ≥ ${MIN}`, rnd.min >= MIN - 1e-6);
  // 実際に撮れるか：円の中のカメラで見どころに向けて spotInView（天気・昼の条件は開けておく）
  const shots = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game; const out = {};
    g.env.night = 0; h.setWeather('sunny'); g.tut.step = -1;
    const at = { lagoon: [-14, 90, -4.5], reef: [15, 235, -5.5], cenote: [-312, 874, -21] };
    for (const [id, [x, z, y]] of Object.entries(at)) {
      const f = h.spots().find((s) => s.id === id);
      g.camera.position.set(x, y, z); g.camera.lookAt(f.x, f.y, f.z); g.camera.updateMatrixWorld(true);
      g.save.spots = []; g.pendingSpots.clear();
      g.spotShot('', false);
      out[id] = g.pendingSpots.has(id);
    }
    return out;
  });
  check('S10 円の中から見どころに向けて撮ると撮れる（ラグーン・サンゴの根・セノーテ（洞窟の中から振り返る））', shots.lagoon && shots.reef && shots.cenote, JSON.stringify(shots));
  check('S9 ページエラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(bad ? `\n${bad} FAIL` : '\nALL PASS');
  process.exit(bad ? 1 : 0);
})();
