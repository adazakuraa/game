// 地図用に、各エリアの実際の地面の高さを測って src/world/areaChart.gen.ts を作る。
// エリアの地形や置き場所を変えたら: npm run artifact → play.html を差し替え → dive/ を http で配信して node scripts/bake-chart.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL_ = process.env.URL || 'http://localhost:8765/play.html';
const root = path.join(__dirname, '..');
const places = [...fs.readFileSync(path.join(root, 'src/world/areaPlace.ts'), 'utf8').matchAll(/\{ id: '(\w+)', (?:key: '(\w+)', )?(?:edge: \[[^\]]*\], )?(?:rot: true, )?cx: ([-\d.]+), cz: ([-\d.]+), half: (\d+)/g)]
  .map((m) => ({ key: m[2] || m[1], cx: +m[3], cz: +m[4], half: +m[5] }));
const DIVES = { lagoon: ['lagoon'], reef: ['reef'], rocky: ['rocky'], kelp: ['kelp'], cold: ['cold'], dropoff: ['dropoff', 'offshore'], ruins: ['ruins'], bluehole: ['bluehole'], river: ['river', 'estuary', 'amazon'], deep: ['deep'] };
const STEP = 2.5;
(async () => {
  const IDS = ['lagoon', 'reef', 'rocky', 'dropoff', 'cold', 'ruins', 'bluehole', 'cave', 'kelp', 'estuary', 'river', 'deep'];
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = [];
  for (const [dive, keys] of Object.entries(DIVES)) {
    const p = await b.newPage({ viewport: { width: 640, height: 320 } });
    await p.goto(URL_);
    await p.evaluate((IDS) => localStorage.setItem('blue-depths-save-v1', JSON.stringify({ found: {}, dives: 3, maxDepth: 10, money: 0, owned: ['drysuit', 'light', 'ads'], tutorial: true, storyMain: 7, storyRead: 7, story: 1, shopOn: true, boardOn: true, boardIntro: true, talked: ['nightRest', 'shopOpen', 'board', 'album', 'tankUp', 'kitchen'], scenes: {}, p1: 1, p2: 1, talkMig: 1, mapFix: 1, discovered: IDS, visited: IDS })), IDS);
    await p.reload(); await p.waitForTimeout(8000);
    await p.evaluate((d) => window.__THREE_GAME_TEST_HOOKS__.startAt(d), dive);
    await p.waitForFunction(() => document.getElementById('fade') && !document.getElementById('fade').classList.contains('on') && !document.getElementById('hud').classList.contains('hidden'), null, { timeout: 240000 });
    for (const key of keys) {
      const pl = places.find((q) => q.key === key);
      const n = Math.round((pl.half * 2) / STEP) + 1;
      const h = await p.evaluate(([pl, n, STEP]) => {
        const hk = window.__THREE_GAME_TEST_HOOKS__, a = new Int16Array(n * n);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const e = 0.01; // 箱の縁ちょうどは外側の扱いになるので、少し内側を測る
          const x = pl.cx - pl.half + Math.min(pl.half * 2 - e, Math.max(e, i * STEP)), z = pl.cz - pl.half + Math.min(pl.half * 2 - e, Math.max(e, j * STEP));
          a[j * n + i] = Math.max(-32000, Math.min(32000, Math.round(hk.heightAt(x, z) * 10)));
        }
        let s = ''; const u = new Uint8Array(a.buffer);
        for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
        return btoa(s);
      }, [pl, n, STEP]);
      out.push({ ...pl, n, h });
      console.log(key, n);
    }
    await p.close();
  }
  await b.close();
  fs.writeFileSync(path.join(root, 'src/world/areaChart.gen.ts'), '// 自動生成（scripts/bake-chart.cjs）。手で直さない\n'
    + `export const CHART_STEP = ${STEP};\n`
    + 'export const AREA_CHART: { cx: number; cz: number; half: number; n: number; h: string }[] = [\n'
    + out.map((o) => `  { cx: ${o.cx}, cz: ${o.cz}, half: ${o.half}, n: ${o.n}, h: '${o.h}' }, // ${o.key}`).join('\n') + '\n];\n');
})();
