/**
 * M-0：撮影（shot-species.cjs）と計測（probe-shapes.cjs）の共通部品。
 * artifact を一時サーバで配って Chromium で開き、潜水中の状態にして、種 id の個体が出る場所を探す。
 * PROBE_CHROME で Chromium を指定できる。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }

const PLACES = ['reef', 'lagoon', 'rocky', 'wall', 'offshore', 'kelp', 'ruins', 'deep'];
// 'bluehole' は希望の場所として指定したときだけ行く（自動の探索には入れない。ここへ移ると既存の主ループ側で isReady の例外が出る＝この手順の変更とは無関係）

async function boot(artifact, { width = 640, height = 480, dpr = 1, url = null } = {}) {
  // url を渡すと artifact の代わりに開発サーバー等の URL を開く（写真風 GLB は fish/ を配るサーバーでだけ読める）
  const server = url ? http.createServer() : http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync(artifact)); });
  if (!url) await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.PROBE_CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(url ?? `http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('pr-skip')?.click());
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('title'));
  await page.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    window.__step = (n, dt = 0.05) => {
      const V = g.camera.position.constructor, cp = g.camera.position;
      for (let i = 0; i < n; i++) {
        g.updateDiver(dt);
        g.creatures.update(dt, cp, g.vel, g.camera.getWorldDirection(new V()));
        g.flora.update(cp, g.time);
        g.terrain.update(cp.x, cp.z, g.terrain.radius, 1);
      }
      g.env.update(dt, g.camera, g.renderer, g.time);
    };
  });
  return { page, errors, close: async () => { await browser.close(); if (!url) server.close(); } };
}

async function goPlace(page, pl) {
  await page.evaluate((p) => window.__THREE_GAME_TEST_HOOKS__.setState(p), pl);
  await page.waitForTimeout(1200);
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 60000 });
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; g.creatures.time += 100; g.creatures.buildBudgetMs = 1e9; window.__step(40); g.paused = true; });
}

/** id の個体が出ている場所へ移る（希望の場所→ほかの場所の順）。見つけた場所を返す。なければ null */
async function findSpecies(page, id, hint) {
  const order = [...(hint ? [hint] : []), ...PLACES.filter((p) => p !== hint)];
  for (const pl of order) {
    await goPlace(page, pl);
    const ok = await page.evaluate((id) => {
      const rt = window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((x) => x.def.id === id);
      return !!(rt && rt.agents[0]);
    }, id);
    if (ok) return pl;
  }
  return null;
}

/** "id" または "id:place" を { id, place } に */
const parseSpec = (s) => { const [id, place] = s.split(':'); return { id, place }; };
const arg = (name, def) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : def; };

/**
 * (109) MF-0：魚のグループ単位の指定。docs/ref/fish-groups.json（scripts/fish-groups-list.mts が書く）から種 id を展開する。
 *   --group=KS,HA   グループの記号（DESIGN-FISH-GROUPS §2）の全種
 *   --plan=rockfish 下位プラン（species2.ts の B のキー）の全種
 *   --rep           上の指定を、下位プランごとに体長が中央の 1 種だけにする（代表種。前後の撮影・計測を短くする）
 * 位置引数の id（"id" か "id:place"）と合わせて使える。重複は除く。
 */
function expandIds(positional) {
  const out = positional.map(parseSpec);
  const gArg = arg('group', ''), pArg = arg('plan', '');
  if (gArg || pArg) {
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'ref', 'fish-groups.json'), 'utf8')).groups;
    const gs = gArg ? gArg.split(',') : null, ps = pArg ? pArg.split(',') : null;
    const byPlan = new Map();
    for (const [g, v] of Object.entries(data)) {
      if (gs && !gs.includes(g)) continue;
      for (const r of v.species) {
        if (ps && !ps.includes(r.plan)) continue;
        const k = g + '/' + r.plan;
        if (!byPlan.has(k)) byPlan.set(k, []);
        byPlan.get(k).push(r);
      }
    }
    if (gs && !gs.every((g) => data[g])) { console.error(`--group に未知の記号があります（${Object.keys(data).join(' ')}）`); process.exit(2); }
    for (const rows of byPlan.values()) {
      const sel = process.argv.includes('--rep') ? [[...rows].sort((a, b) => a.size - b.size)[Math.floor((rows.length - 1) / 2)]] : rows;
      for (const r of sel) out.push({ id: r.id, place: undefined });
    }
  }
  const seen = new Set();
  return out.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
}

module.exports = { boot, goPlace, findSpecies, parseSpec, expandIds, arg, path, fs };
