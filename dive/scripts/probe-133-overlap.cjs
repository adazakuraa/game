/**
 * (133) probe：複数の魚が同じ場所に重なって表示される不具合の確認
 * - 原因：群れのフォーメーションのずれ（off）が体の大きさに関係なく ±0.6 m の箱から取られていたため、
 *   大きな種（マッコウクジラ15m×3、イルカ2m×8 など）では群れの全員がほぼ同じ点に座り、体が重なっていた。
 *   フォーメーションは位相で回るが相対距離は spawn 以降ずっと変わらないので、重なりは潜水中ずっと続いた。
 * - 修正：箱を体の大きさに比例させ（max(spread, size×0.9)）、同じ群れの個体どうしは出現位置でも
 *   フォーメーション位置でも水平に size×0.8 以上離れるよう spawn 時に候補を選ぶ（イワシの群れは対象外）。
 * - このプローブは、全種について「出現位置（off そのもの）」と「フォーメーション位置（off を位相 ph で回した点）」の
 *   群れ内の最小ペア距離を測り、体の大きさで割った比率が基準以上であることを確認する。
 * Usage: node scripts/probe-133-overlap.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__ && window.__THREE_GAME_TEST_HOOKS__.game && window.__THREE_GAME_TEST_HOOKS__.game.creatures && window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.length > 600, null, { timeout: 180000 });

  const scan = await page.evaluate(() => {
    const c = window.__THREE_GAME_TEST_HOOKS__.game.creatures;
    const out = [];
    for (const rt of c.list) {
      const def = rt.def;
      if (def.id === 'sardine') continue; // 密集した群れが自然な種（球状に分布させる専用処理がある）
      // buried / crevice / static は off でなく専用の配置（巣穴・岩の隙間・定位置）で置かれるので、off の距離は重なりの指標にならない
      if (def.behavior === 'buried' || def.behavior === 'crevice' || def.behavior === 'static') continue;
      // group index -> agents
      const byGroup = new Map();
      for (const a of rt.agents) {
        if (!byGroup.has(a.g)) byGroup.set(a.g, []);
        byGroup.get(a.g).push(a);
      }
      let minRaw = Infinity, minEff = Infinity, pairs = 0;
      for (const agents of byGroup.values()) {
        for (let i = 0; i < agents.length; i++) for (let j = i + 1; j < agents.length; j++) {
          const A = agents[i], B = agents[j];
          const dRaw = Math.hypot(A.off.x - B.off.x, A.off.z - B.off.z);
          const eax = A.off.x * Math.cos(A.ph) - A.off.z * Math.sin(A.ph), eaz = A.off.x * Math.sin(A.ph) + A.off.z * Math.cos(A.ph);
          const ebx = B.off.x * Math.cos(B.ph) - B.off.z * Math.sin(B.ph), ebz = B.off.x * Math.sin(B.ph) + B.off.z * Math.cos(B.ph);
          const dEff = Math.hypot(eax - ebx, eaz - ebz);
          if (dRaw < minRaw) minRaw = dRaw;
          if (dEff < minEff) minEff = dEff;
          pairs++;
        }
      }
      if (pairs) out.push({ id: def.id, size: def.size, behavior: def.behavior, minRaw, minEff, ratio: Math.min(minRaw, minEff) / def.size });
    }
    return out;
  });

  check('種の走査ができた', scan.length > 300, `${scan.length} 種（群れ内に複数個体がいる種）`);

  // 修正前に重なっていた種（±0.6m の箱に大きな体が複数）：最小ペア距離が size×0.7 以上あること
  const flagged = ['makkou', 'humpback', 'shachi', 'hashinaga', 'hanagondou', 'calsealion', 'todo', 'gomafuazarashi', 'kitaottosei', 'ushibanatobiei', 'batray', 'manta', 'anomalocaris'];
  for (const id of flagged) {
    const s = scan.find((x) => x.id === id);
    if (!s) { check(`重なり種 ${id}`, false, '走査に無い'); continue; }
    const d = Math.min(s.minRaw, s.minEff);
    check(`重なり種 ${id}（size ${s.size}）`, d >= s.size * 0.7, `最小ペア距離 ${d.toFixed(2)} m（比率 ${(d / s.size).toFixed(2)}）`);
  }

  // 全種：出現位置でもフォーメーション位置でも、体の半分未満まで近づくペアが無いこと
  const worst = [...scan].sort((a, b) => a.ratio - b.ratio).slice(0, 8);
  console.log('  比率の低い順:', worst.map((w) => `${w.id}=${w.ratio.toFixed(2)}`).join(' '));
  const bad = scan.filter((x) => x.ratio < 0.5);
  check('全種で最小ペア距離が size×0.5 以上', bad.length === 0, bad.length ? bad.map((b) => `${b.id}=${b.ratio.toFixed(2)}`).join(' ') : `最低は ${worst[0].id} の ${worst[0].ratio.toFixed(2)}`);

  check('ページエラーなし', errors.length === 0, errors.slice(0, 2).join(' | '));

  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
