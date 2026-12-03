/**
 * 修正バッチ8 (147) probe: 天気の出現確率の配分（晴れ＝曇り＞雨＞荒天、原料は 37.5/37.5/20/5）と、
 * 天気限定の種の重み（珍しい天気ほど大きい：晴れ・曇り ×1.35、雨 ×1.8、荒天 ×2.5、対象外の天気は 0）、
 * ★3 の種全般の重み（晴れ・曇り ×1.0、雨 ×1.25、荒天 ×1.5）。
 * Usage: node scripts/probe-batch8-h.cjs [dist/artifact.html]
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(process.env.PROBE_CHROME ? { executablePath: process.env.PROBE_CHROME } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);

  // ---- (1) 天気の分布：20000 日走査（決定的ハッシュ＋60 日保証の実測分布）
  const dist = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    const N = 20000;
    const cnt = { sunny: 0, cloudy: 0, rain: 0, storm: 0 };
    const seq = [];
    for (let d = 1; d <= N; d++) { const w = h.weatherOfDay(d); cnt[w]++; seq.push(w); }
    let miss = 0;
    for (let d = 0; d + 60 <= N; d++) for (const k of ['rain', 'storm']) { let ok = false; for (let j = 0; j < 60; j++) if (seq[d + j] === k) ok = true; if (!ok) miss++; }
    let stormStorm = 0;
    for (let d = 0; d + 1 < N; d++) if (seq[d] === 'storm' && seq[d + 1] === 'storm') stormStorm++;
    return { cnt, miss, stormStorm, day1: seq[0], N };
  });
  const pct = (k) => (dist.cnt[k] / dist.N) * 100;
  console.log(JSON.stringify(dist.cnt));
  check('1日目は晴れ', dist.day1 === 'sunny', dist.day1);
  check('どの連続60日にも雨と荒天が1回以上（保証の維持）', dist.miss === 0, `miss=${dist.miss}`);
  check('荒天は連続しない', dist.stormStorm === 0, `stormStorm=${dist.stormStorm}`);
  check('順序：晴れ・曇り＞雨＞荒天', pct('sunny') > pct('rain') && pct('cloudy') > pct('rain') && pct('rain') > pct('storm'),
    `晴${pct('sunny').toFixed(1)} 曇${pct('cloudy').toFixed(1)} 雨${pct('rain').toFixed(1)} 荒${pct('storm').toFixed(1)}`);
  check('晴れと曇りはほぼ同じ（差5ポイント以内）', Math.abs(pct('sunny') - pct('cloudy')) <= 5, `差 ${Math.abs(pct('sunny') - pct('cloudy')).toFixed(1)}pt`);
  check('実測分布が想定の帯の中（晴 34〜40%、曇 35〜41%、雨 17〜23%、荒天 3.5〜6.5%）',
    pct('sunny') >= 34 && pct('sunny') <= 40 && pct('cloudy') >= 35 && pct('cloudy') <= 41 && pct('rain') >= 17 && pct('rain') <= 23 && pct('storm') >= 3.5 && pct('storm') <= 6.5,
    `晴${pct('sunny').toFixed(1)} 曇${pct('cloudy').toFixed(1)} 雨${pct('rain').toFixed(1)} 荒${pct('storm').toFixed(1)}`);

  // ---- (2) 天気限定の種の重み倍率
  const mult = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    const ids = { rain: 'himetsubameuo', storm: 'yoshikiri', cloudy: 'yureikurage' };
    const out = {};
    for (const [own, id] of Object.entries(ids)) {
      out[own] = { id, own: h.weatherMult(id, own), others: ['sunny', 'cloudy', 'rain', 'storm'].filter((w) => w !== own).map((w) => h.weatherMult(id, w)) };
    }
    return out;
  });
  console.log(JSON.stringify(mult));
  check('雨の種：雨の日 ×1.8', mult.rain.own === 1.8, `himetsubameuo rain=${mult.rain.own}`);
  check('荒天の種：荒天の日 ×2.5', mult.storm.own === 2.5, `yoshikiri storm=${mult.storm.own}`);
  check('曇りの種：曇りの日 ×1.35（従来どおり）', mult.cloudy.own === 1.35, `yureikurage cloudy=${mult.cloudy.own}`);
  check('自分の天気以外では 0（出ない）', Object.values(mult).every((m) => m.others.every((v) => v === 0)), JSON.stringify(mult));
  check('倍率の順序：荒天＞雨＞曇り', mult.storm.own > mult.rain.own && mult.rain.own > mult.cloudy.own, `${mult.storm.own} > ${mult.rain.own} > ${mult.cloudy.own}`);

  // ---- (3) 通常の種（★3 でない）の倍率は従来の範囲（0.75〜1.35）のまま
  const normal = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    const def = g.creatures.list.map((r) => r.def).find((d) => !d.weather && d.rarity !== 3);
    if (!def) return null;
    return ['sunny', 'cloudy', 'rain', 'storm'].map((w) => h.weatherMult(def.id, w));
  });
  check('通常の種（★3でない）の倍率は 0.75〜1.35 の範囲内', Array.isArray(normal) && normal.every((v) => v >= 0.75 && v <= 1.35), JSON.stringify(normal));

  // ---- (4) ★3 の種全般：珍しい天気ほど倍率が大きい（晴・曇 ×1.0、雨 ×1.25、荒天 ×1.5）
  // 基礎倍率が全天気で 1 になる ★3 の種（どの天気分岐にも当てはまらない種）を探し、その倍率そのものを比べる。
  const rare3 = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    const defs = g.creatures.list.map((r) => r.def);
    const plain = (d) => !d.weather && d.rarity === 3 && d.hab !== 'surface' && d.depth[1] >= 5 && d.size < 1
      && d.kind !== 'turtle' && d.behavior !== 'pelagic' && d.zone !== 'lagoon' && d.zone !== 'dropoff'
      && d.hab !== 'sandForage' && d.when !== 'night' && !d.name.includes('ボラ') && !(d.aggro && d.aggro.kind === 'shark');
    const def = defs.find(plain);
    if (!def) return null;
    return { id: def.id, name: def.name, mults: ['sunny', 'cloudy', 'rain', 'storm'].map((w) => h.weatherMult(def.id, w)) };
  });
  console.log(JSON.stringify(rare3));
  check('★3 の種：晴れ・曇りは ×1.0（基礎どおり）', !!rare3 && rare3.mults[0] === 1 && rare3.mults[1] === 1, rare3 ? `${rare3.name} ${JSON.stringify(rare3.mults)}` : '対象種なし');
  check('★3 の種：雨 ×1.25・荒天 ×1.5', !!rare3 && rare3.mults[2] === 1.25 && rare3.mults[3] === 1.5, rare3 ? `${rare3.name} ${JSON.stringify(rare3.mults)}` : '対象種なし');
  // 全 ★3 の種について、雨・荒天の倍率が「基礎倍率×軸倍率」になっているか、基礎倍率を ★1 の同種では測れないため、
  // 晴れ（軸 ×1.0）との比で見る：基礎が天気で変わる種もあるので、比の確認は基礎 1 の種（上）で代表し、
  // ここでは ★3 の種が 1 種以上存在し、雨・荒天で倍率 0 にならない（天気限定でない限り）ことだけを確認する。
  const rare3Count = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    const defs = g.creatures.list.map((r) => r.def).filter((d) => d.rarity === 3 && !d.weather);
    return { n: defs.length, zeroInRain: defs.filter((d) => h.weatherMult(d.id, 'rain') === 0).length, zeroInStorm: defs.filter((d) => h.weatherMult(d.id, 'storm') === 0).length };
  });
  check('★3 の種が存在し、雨・荒天でも倍率が 0 にならない', rare3Count.n > 0 && rare3Count.zeroInRain === 0 && rare3Count.zeroInStorm === 0, JSON.stringify(rare3Count));

  check('ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} passed`);
  await browser.close(); server.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
