// サンゴの周りの魚：サンゴ（coralTops＋coralAll）のうち、半径 R m 以内に礁の魚がいる割合と、近くの匹数の分布。
//  使い方: node scripts/probe-coral-fish.cjs [--url=http://127.0.0.1:5190/] [--r=3] [--q=fish=0 のような追加クエリ] [--secs=3]
const { chromium } = require('playwright');
const arg = (k, d) => ((process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3)) || d;
const BOUND = process.argv.includes('--bound');
const url = arg('url', 'http://127.0.0.1:5190/'), R = +arg('r', 3), extra = arg('q', ''), secs = +arg('secs', 3);
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto(url + (extra ? (url.includes('?') ? '&' : '?') + extra : ''));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
  await page.waitForFunction(() => window.__floraModels && window.__floraModels.length > 0, null, { timeout: 150000 }).catch(() => {});
  await page.waitForTimeout(secs * 1000);
  const r = await page.evaluate(({ R, BOUND }) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const homes = g.flora.homes;
    const SL = new Set((window.__CORAL_SLOTS || ['brain','branch-1','branch-2','branch-3','table','bush']));
    const vis = [];
    for (const sl of g.flora.slotted) { if (!SL.has(sl.slot)) continue; for (const it of sl.items) { const e = it.m.elements; vis.push({ x: e[12], y: e[13], z: e[14], sc: Math.hypot(e[0], e[1], e[2]), slot: sl.slot }); } }
    const carpet = [];
    for (const sl of g.flora.slotted) { if (!sl.slot.startsWith('carpet')) continue; for (const it of sl.items) { const e = it.m.elements; carpet.push({ x: e[12], y: e[13], z: e[14] }); } }
    const corals = [...homes.coralTops, ...homes.coralAll];
    const cam = g.camera.position;
    // 礁の魚 = reef ゾーンの kind fish（底生・付着は除く）
    const fish = [];
    const byHab = {};
    for (const rt of g.creatures.list) {
      const d = rt.def;
      if (d.zone !== 'reef' || d.kind !== 'fish' || d.when === 'night') continue;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || a.taken) continue;
        if (BOUND && !['coralHover','coralPick','cleaner','under','perch'].includes(d.hab || '')) continue;
        fish.push({ x: a.p.x, y: a.p.y, z: a.p.z, id: d.id, hab: d.hab || '-', reg: typeof d.region === 'string' ? d.region : 'box' });
      }
    }
    for (const f of fish) { const k = f.reg + '/' + f.hab; byHab[k] = (byHab[k] || 0) + 1; }
    // 潜水地点周辺 80 m 以内のサンゴだけ数える（遠くは群れが休眠・再配置される）
    const near = corals.filter(c => Math.hypot(c.x - cam.x, c.z - cam.z) < 80);
    const hist = {}; let withFish = 0;
    for (const c of near) {
      let n = 0;
      for (const f of fish) if (Math.hypot(f.x - c.x, f.z - c.z) < R && f.y > c.y - 1.2 && f.y < c.y + 2.2) n++;
      if (n) withFish++;
      const k = n >= 10 ? '10+' : String(n); hist[k] = (hist[k] || 0) + 1;
    }
    // 群れの住みか（home）から見た被覆：サンゴの点のうち、半径 R m 以内に住みかが coralTops の群れの home がある割合
    const gh = []; for (const rt of g.creatures.list) { const d = rt.def; if (d.zone !== 'reef' || d.region !== 'coralTops' || d.when === 'night') continue; for (const q of rt.groups) if (!q.absent) gh.push(q.home); }
    let hc = 0; for (const c of near) if (gh.some(h => Math.hypot(h.x - c.x, h.z - c.z) <= R)) hc++;
    const homeCover = { groups: gh.length, covered: hc, of: near.length };
    const nearFish = fish.filter(f => Math.hypot(f.x - cam.x, f.z - cam.z) < 80).length;
    const vnear = vis.filter(c => Math.hypot(c.x - cam.x, c.z - cam.z) < 80);
    const vh = {}; let vwith = 0;
    for (const c of vnear) { let n = 0; for (const f of fish) if (Math.hypot(f.x - c.x, f.z - c.z) < R && f.y > c.y - 1.2 && f.y < c.y + 2.5) n++; if (n) vwith++; const k = n >= 10 ? '10+' : String(n); vh[k] = (vh[k] || 0) + 1; }
    const cnear = carpet.filter(c => Math.hypot(c.x - cam.x, c.z - cam.z) < 80).length;
    return { homeCover, visible: vis.length, visNear: vnear.length, visWith: vwith, visHist: vh, carpetNear: cnear, corals: corals.length, near: near.length, withFish, hist, fishTotal: fish.length, nearFish, byHab };
  }, { R, BOUND });
  console.log(JSON.stringify(r, null, 1));
  console.log(`見えるサンゴ ${r.visNear} 個のうち 半径${R}m に魚: ${(100 * r.visWith / r.visNear).toFixed(0)}%`);
  console.log(`住みか点 ${r.near} 個のうち 半径${R}m に魚がいる: ${(100 * r.withFish / r.near).toFixed(0)}%`);
  console.log('errors:', errs.join('|') || 'なし');
  await b.close();
})();
