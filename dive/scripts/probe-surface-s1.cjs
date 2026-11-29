/**
 * S-1 (98) probe：ブイの撤去。新しい artifact と、比較用の旧 artifact（PROBE_OLD）を同じ手順で測る。
 * Usage: PROBE_OLD=<旧 artifact.html> node scripts/probe-surface-s1.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const NEW = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const OLD = process.env.PROBE_OLD;
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

async function measure(file, shots) {
  const html = fs.readFileSync(file);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    const out = { orange: 0, spheres05: 0, colliders: h.collisionTest(0).colliders, heights: [], starts: [] };
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material && o.material.color && o.material.color.getHex() === 0xff7a1a) out.orange++;
      if (o.geometry && o.geometry.type === 'SphereGeometry' && Math.abs(o.geometry.parameters.radius - 0.5) < 1e-6 && Math.abs(o.position.y + 0.1) < 1e-6) out.spheres05++;
    });
    const ids = ['lagoon','reef','rocky','dropoff','cold','ruins','bluehole','cave','kelp','estuary','river','deep'];
    out.points = ids.map((id) => h.divePoint(id)).filter(Boolean).map((d) => ({ id: d.id, x: d.x, z: d.z, req: !!d.requires }));
    for (const p of out.points) for (const [dx, dz] of [[0, 0], [4, 4], [-4, -4], [8, 3]]) out.heights.push(+h.heightAt(p.x + dx, p.z + dz).toFixed(3));
    return out;
  });
  const shot = [];
  for (const p of r.points) {
    await page.evaluate(([x, z]) => { const h = window.__THREE_GAME_TEST_HOOKS__; h.game.state = 'diving'; h.teleport(x + 1, -1.2, z + 1); h.look(Math.atan2(3, 3), 0.1); h.setPausedForScreenshot(false); }, [p.x, p.z]);
    await page.waitForTimeout(500);
    if (shots && ['reef', 'deep'].includes(p.id)) { await page.screenshot({ path: path.join(shots, `s1-${p.id}.png`) }); shot.push(p.id); }
  }
  await browser.close(); server.close();
  return { ...r, errors };
}

(async () => {
  const shots = process.env.SHOTS; if (shots) fs.mkdirSync(shots, { recursive: true });
  const n = await measure(NEW, shots);
  console.log(`新: colliders=${n.colliders} orange=${n.orange} 球=${n.spheres05} points=${n.points.length}`);
  check('S1-1 ブイ（オレンジ 0xff7a1a の面）がシーンに 0 個', n.orange === 0, String(n.orange));
  check('S1-2 y=-0.1・半径 0.5 の球（ブイ）が 0 個', n.spheres05 === 0, String(n.spheres05));
  check('S1-3 ページエラーなし', n.errors.length === 0, n.errors.join('|'));
  if (OLD) {
    const o = await measure(OLD);
    const free = o.orange;
    console.log(`旧: colliders=${o.colliders} orange=${o.orange} 球=${o.spheres05}（ブイ付きの地点 ${free}）`);
    check('S1-4 （旧）ブイが実際に存在した＝プローブが検出できる', o.orange > 0 && o.spheres05 === o.orange, `orange=${o.orange} spheres=${o.spheres05}`);
    const dc = o.colliders - n.colliders;
    check('S1-5 当たり判定の球が減った（ブイ＋重り。コライダは格子に重複登録されるので件数は 1 個＝1 件ではない）', dc >= free, `${o.colliders} → ${n.colliders}（-${dc}、ブイ ${free} 個以上）`);
    check('S1-6 地形 heightAt が全地点で旧と同じ', JSON.stringify(o.heights) === JSON.stringify(n.heights), `${n.heights.length} 点`);
    check('S1-7 DIVE_POINTS の数・座標が旧と同じ', JSON.stringify(o.points) === JSON.stringify(n.points), `${n.points.length} 地点`);
  }
  const ok = results.every(Boolean);
  console.log(ok ? `ALL PASS (${results.length})` : 'SOME FAIL');
  process.exit(ok ? 0 : 1);
})();
