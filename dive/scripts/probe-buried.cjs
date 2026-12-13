// 生き物が景色モデル・地形に埋まって見えない個体の数（種類別・原因別）。
//  使い方: node scripts/probe-buried.cjs [--url=http://127.0.0.1:5190/] [--places=reef,rocky,...] [--secs=3] [--json=out.json]
//  個体＝その時点の位置（a.p）。景色の中＝置いた景色モデル（岩・サンゴ・GLB）の三角形に対し、+Y と +X の 2 本の光線の交差数がどちらも奇数。
//  地形の下＝heightAt より下。住みか点（群れの home）も同じ検査をする。隠れる設計の種（behavior buried／crevice、hab under）は「設計どおり」に分けて数える。
const { chromium } = require('playwright');
const arg = (k, d) => ((process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3)) || d;
const url = arg('url', 'http://127.0.0.1:5190/'), secs = +arg('secs', 3);
const RAD = +arg('rad', 60);
const places = arg('places', 'reef,reefdown,lagoon,rocky,wall,kelp,cold,ruins,wreck,cave').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto(url + (url.includes('?') ? '&' : '?') + arg('q', 'x=1'));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
  await page.waitForFunction(() => window.__floraModels && window.__floraModels.length > 0, null, { timeout: 150000 }).catch(() => {});
  await page.waitForTimeout(2000);
  // 検査の関数を page に入れる
  await page.evaluate((RAD) => {
    window.__RAD = RAD;
    const T = window.__THREE_GAME_TEST_HOOKS__, g = T.game;
    const V = g.camera.position.constructor, M4 = g.camera.matrixWorld.constructor;
    const slotOf = new Map();
    for (const sl of g.flora.slotted) sl.set.group.children.forEach(m => slotOf.set(m, sl.slot));
    const meshes = [];
    g.flora.group.traverse(o => { if (o.isInstancedMesh && o.count > 0) { o.geometry.computeBoundingBox(); meshes.push(o); } });
    const inv = new M4(), tmp = new V();
    const rad = new Map();
    const crossY = (pos, idx, px, py, pz) => { let n = 0; for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ax = pos[a], az = pos[a + 2], bx = pos[b], bz = pos[b + 2], cx = pos[c], cz = pos[c + 2];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-12) continue;
      const u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d, v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue; const y = u * pos[a + 1] + v * pos[b + 1] + w * pos[c + 1]; if (y > py) n++; } return n; };
    const crossX = (pos, idx, px, py, pz) => { let n = 0; for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ay = pos[a + 1], az = pos[a + 2], by = pos[b + 1], bz = pos[b + 2], cy = pos[c + 1], cz = pos[c + 2];
      const d = (bz - cz) * (ay - cy) + (cy - by) * (az - cz); if (Math.abs(d) < 1e-12) continue;
      const u = ((bz - cz) * (py - cy) + (cy - by) * (pz - cz)) / d, v = ((cz - az) * (py - cy) + (ay - cy) * (pz - cz)) / d, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue; const x = u * pos[a] + v * pos[b] + w * pos[c]; if (x > px) n++; } return n; };
    // 点 (x,y,z) が入っている置き物の名前（なければ null）
    window.__insideScenery = (x, y, z) => {
      for (const m of meshes) {
        const bs = m.boundingSphere; if (!bs || Math.hypot(bs.center.x - x, bs.center.z - z) > bs.radius + 1) continue;
        const geo = m.geometry, bb = geo.boundingBox, pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null; if (!idx) continue;
        let r = rad.get(geo); if (!r) { r = Math.hypot(Math.max(-bb.min.x, bb.max.x), Math.max(-bb.min.z, bb.max.z), bb.max.y - bb.min.y); rad.set(geo, r); }
        const e = m.instanceMatrix.array;
        for (let i = 0; i < m.count; i++) {
          const o = i * 16, sc = Math.max(Math.hypot(e[o], e[o + 1], e[o + 2]), Math.hypot(e[o + 8], e[o + 9], e[o + 10]));
          if (Math.abs(e[o + 12] - x) > r * sc + 0.1 || Math.abs(e[o + 14] - z) > r * sc + 0.1) continue;
          inv.fromArray(e, o).invert(); tmp.set(x, y, z).applyMatrix4(inv);
          if (tmp.x < bb.min.x || tmp.x > bb.max.x || tmp.y < bb.min.y || tmp.y > bb.max.y || tmp.z < bb.min.z || tmp.z > bb.max.z) continue;
          const nm = slotOf.get(m) || ''; if (/^(seagrass|kelp)/.test(nm)) continue; // 草・海藻は薄い板の束で、交差数の判定が合わない（埋まりとは数えない）
          if (crossY(pos, idx, tmp.x, tmp.y, tmp.z) % 2 === 1 && crossX(pos, idx, tmp.x, tmp.y, tmp.z) % 2 === 1) return slotOf.get(m) || 'その他（岩ほか）';
        }
      }
      return null;
    };
    window.__buriedSeen = new Map();
    window.__buriedSnap = (label) => {
      const cam = g.camera.position; let n = 0;
      for (const rt of g.creatures.list) {
        const d = rt.def;
        rt.agents.forEach((a, k) => {
          const grp = rt.groups[a.g]; if (!grp || grp.absent || a.taken) return;
          if (Math.hypot(a.p.x - cam.x, a.p.z - cam.z) > window.__RAD) return;
          const key = d.id + '#' + k; if (window.__buriedSeen.has(key)) return; n++;
          const sink = T.heightAt(a.p.x, a.p.z) - a.p.y;
          const inS = window.__insideScenery(a.p.x, a.p.y, a.p.z);
          const hs = T.heightAt(grp.home.x, grp.home.z) - grp.home.y;
          const hIn = window.__insideScenery(grp.home.x, grp.home.y, grp.home.z);
          window.__buriedSeen.set(key, { id: d.id, name: d.name, kind: d.kind, beh: d.behavior, hab: d.hab || '-', reg: typeof d.region === 'string' ? d.region : 'box', zone: d.zone, size: d.size,
            by: d.behavior === 'buried' || d.behavior === 'crevice' || d.hab === 'under', bottom: d.behavior === 'bottom' || d.behavior === 'static' || d.behavior === 'buried' || d.behavior === 'crevice' || ['perch', 'coralPick', 'under', 'burrow', 'sandForage'].includes(d.hab || ''),
            sink: +sink.toFixed(3), inS, hSink: +hs.toFixed(3), hIn, place: label });
        });
      }
      return n;
    };
  }, RAD);
  for (const pl of places) {
    try { await page.evaluate((p) => window.__THREE_GAME_TEST_HOOKS__.setState(p), pl); } catch (e) { console.log('skip', pl, String(e).slice(0, 80)); continue; }
    await page.waitForTimeout(secs * 1000);
    const n = await page.evaluate((p) => window.__buriedSnap(p), pl);
    console.log(pl, '新たに数えた個体', n);
  }
  const rows = await page.evaluate(() => [...window.__buriedSeen.values()]);
  const out = arg('json', '');
  if (out) require('fs').writeFileSync(out, JSON.stringify(rows));
  const TOL = 0.03; // 地形の下の許容（m）
  const cause = (r) => r.sink > TOL ? '地形の下' : r.inS ? '景色の中：' + r.inS : null;
  const tally = (list, keyf) => { const m = {}; for (const r of list) { const k = keyf(r); m[k] = (m[k] || 0) + 1; } return m; };
  const designed = rows.filter(r => r.by), normal = rows.filter(r => !r.by);
  const bad = normal.filter(cause);
  console.log(`\n数えた個体 ${rows.length}（設計どおりに隠れる種 ${designed.length} を除く ${normal.length}）。埋まっている個体 ${bad.length}（${(100 * bad.length / normal.length).toFixed(1)}%）`);
  const grpOf = (r) => r.bottom ? '底生・付着' : '遊泳';
  console.log('\n## 底生/遊泳 × 原因'); console.table(tally(bad, r => grpOf(r) + ' / ' + cause(r)));
  console.log('## 底生/遊泳の母数'); console.table(tally(normal, grpOf));
  console.log('## 種類（kind）別'); console.table(tally(bad, r => r.kind + ' / ' + r.beh));
  console.log('## 住みか（region）別'); console.table(tally(bad, r => r.reg));
  const sp = tally(bad, r => r.name + '（' + r.id + '）'); console.log('## 種別 上位 25');
  console.table(Object.entries(sp).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => ({ 種: k, 個体: v })));
  const hb = normal.filter(r => r.hSink > TOL || r.hIn);
  console.log(`## 住みか点が埋まっている個体（群れの home）: ${hb.length}`); console.table(tally(hb, r => (r.hSink > TOL ? '地形の下' : '景色の中：' + r.hIn) + ' / ' + r.reg));
  console.log('errors:', errs.join('|') || 'なし');
  await b.close();
})();
