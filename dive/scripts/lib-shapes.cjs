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

async function boot(artifact, { width = 640, height = 480, dpr = 1 } = {}) {
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync(artifact)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.PROBE_CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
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
  return { page, errors, close: async () => { await browser.close(); server.close(); } };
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

module.exports = { boot, goPlace, findSpecies, parseSpec, arg, path, fs };
