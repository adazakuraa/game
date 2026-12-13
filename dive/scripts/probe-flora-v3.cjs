// 高精細サンプル（v3）の礁全体の負荷：v2 と v3 を同じ地点・向きで測る。
//  使い方: node scripts/probe-flora-v3.cjs [--url=http://127.0.0.1:5190/] [--spots=10]
//  景色（ScatterSet）の各セルについて、視錐台に入るセルの三角形数（その時の LOD の形 × 個数）と描画呼び出し数を数え、
//  あわせてゲーム全体の renderer.triangles / calls / frameMs（生き物などを含む。ばらつく）を出す。
const { chromium } = require('playwright');
const arg = (k, d) => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=') || d;
const url = arg('url', 'http://127.0.0.1:5190/');
const nspots = +arg('spots', 10);
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const run = async (u) => {
    const page = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage();
    await page.goto(u);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.evaluate(() => { const H = window.__THREE_GAME_TEST_HOOKS__; H.setState('reef'); H.hudVisible(false); });
    await page.waitForFunction(() => window.__floraModels && window.__floraModels.length > 0, null, { timeout: 150000 });
    const res = await page.evaluate(async (n) => {
      const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game, f = g.flora;
      const T = await import('/node_modules/three/build/three.module.js');
      const carpet = f.slotted.filter(s => /carpet-(bush|brain)|^bush$|^brain$|^table$/.test(s.slot)).flatMap(s => s.items.map(i => [i.m.elements[12], i.m.elements[14]]));
      carpet.sort((a, b) => a[0] - b[0]);
      const spots = []; for (let i = 0; i < n; i++) spots.push(carpet[Math.floor((i + 0.5) * carpet.length / n)]);
      const out = [];
      for (const [x, z] of spots) for (const yaw of [0, 1.57, 3.14, 4.71]) {
        const y = Math.max(H.heightAt(x, z) + 2.5, -30), cy = Math.min(y, -1.5);
        let diag;
        for (let k = 0; k < 4; k++) { H.teleport(x, cy, z); H.look(yaw, -0.25); g.vel.set(0, 0, 0); await new Promise(r => setTimeout(r, 450)); }
        await new Promise(r => setTimeout(r, 900));
        const cam = g.camera; cam.updateMatrixWorld();
        const M = new T.Matrix4().fromArray(cam.projectionMatrix.elements).multiply(new T.Matrix4().fromArray(cam.matrixWorldInverse.elements));
        const fr = new T.Frustum().setFromProjectionMatrix(M);
        const per = {}; let tris = 0, calls = 0;
        for (const s of f.slotted) for (const c of s.set.cells) {
          const m = c.mesh; if (!m.visible || m.count === 0) continue;
          if (!fr.intersectsSphere(new T.Sphere(new T.Vector3(m.boundingSphere.center.x, m.boundingSphere.center.y, m.boundingSphere.center.z), m.boundingSphere.radius))) continue;
          const t = m.count * m.geometry.index.count / 3; tris += t; calls++;
          per[s.slot] = (per[s.slot] || 0) + t;
        }
        const d = window.__THREE_GAME_DIAGNOSTICS__;
        out.push({ tris, calls, per, total: d.renderer.triangles, allCalls: d.renderer.calls, ms: d.frameMs });
      }
      return out;
    }, nspots);
    await page.close();
    return res;
  };
  const cfg = { 'v2': await run(url + (url.includes('?') ? '&' : '?') + 'flora=v2'), 'v3': await run(url) };
  const stat = (a, k) => ({ avg: a.reduce((s, x) => s + x[k], 0) / a.length, max: Math.max(...a.map(x => x[k])) });
  console.log('## 景色だけの三角形・描画呼び出し（視錐台内のセル。' + cfg.v2.length + ' 視点）\n| | tris 平均 | tris 最大 | calls 平均 | calls 最大 | 全体 tris 平均 | 全体 calls 平均 | frameMs 平均(SwiftShader) |\n|---|---|---|---|---|---|---|---|');
  for (const [k, a] of Object.entries(cfg)) { const t = stat(a, 'tris'), c = stat(a, 'calls'); console.log(`| ${k} | ${t.avg.toFixed(0)} | ${t.max} | ${c.avg.toFixed(0)} | ${c.max} | ${stat(a, 'total').avg.toFixed(0)} | ${stat(a, 'allCalls').avg.toFixed(0)} | ${stat(a, 'ms').avg.toFixed(0)} |`); }
  console.log('\n## 形ごとの平均 tris（v2 → v3）');
  const slots = new Set([...cfg.v2, ...cfg.v3].flatMap(x => Object.keys(x.per)));
  for (const s of slots) { const av = (a) => a.reduce((t, x) => t + (x.per[s] || 0), 0) / a.length; console.log(`- ${s}: ${av(cfg.v2).toFixed(0)} → ${av(cfg.v3).toFixed(0)}`); }
  await b.close();
})();
