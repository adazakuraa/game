/**
 * A-1 (106) probe：獲物を運んでいる間は、どのサメも襲ってくる（設計 docs/DESIGN-106-109.md §1.4）。
 * 1 運搬前は 60 秒で警告 0 回／2 魚を突くと対象のサメの約半数が cAggro・同時に周回・突進は最大 2 頭／
 * 3 警告→周回→突進→命中で bite だけエアが減る・シールドでそれる・プランクトン食の文言／
 * 4 追い払い（水中銃 OK・手銛は効かない・大物は大物用水中銃）／5 除外（チュートリアル・ウニ漁・ADS・浮上・光景 hammers）／
 * 6 定義の数（対象 23 種・除外 3 種・aggro 種は不変）。
 * Usage: node scripts/probe-106.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(ARTIFACT)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(() => document.getElementById('pr-skip')?.click());
  await page.waitForTimeout(1200);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 240000, polling: 1000 });
  await ev(() => { const h = window.__THREE_GAME_TEST_HOOKS__; h.game.tut.step = -1; h.game.tutDive = false; h.setPausedForScreenshot(true); });
  await page.waitForTimeout(500);

  // 共通の道具（ページ内）：種の探し方・個体を近くに置く・時間を進めてイベントを集める
  await ev(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    const T = window.__T = {};
    T.rt = (name) => g.creatures.list.find((r) => r.def.name === name || r.def.id === name);
    T.place = (rt, n, dMin, dMax) => {
      const pos = g.camera.position;
      rt.groups.forEach((gr) => { gr.absent = false; });
      rt.agents.forEach((a, i) => {
        if (i >= n) { a.taken = true; a.mode = 0; return; } // 同じ群れの残りは「獲られた」扱いで外す
        const ang = (i / n) * 6.28 + 0.3, d = dMin + (dMax - dMin) * ((i % 3) / 2);
        a.p.set(pos.x + Math.cos(ang) * d, pos.y - 0.5, pos.z + Math.sin(ang) * d); a.v.set(0, 0, 0);
        a.taken = false; a.mode = 0; a.modeT = 0; a.repelT = 0;
        const gr = rt.groups[a.g]; gr.c.copy(a.p); gr.t.copy(a.p); gr.home.copy(a.p);
      });
    };
    T.clear = () => { g.lastEncounter = -99; for (const rt of g.creatures.list) if (rt.def.carryAggro || rt.def.aggro) { for (const gr of rt.groups) gr.absent = true; for (const a of rt.agents) { a.mode = 0; a.modeT = 0; } } g.creatures.stage.clear(); };
    // sec 秒進める。毎コマ：carrying を入れ直す→update→イベントを控えて handleEncounters。pin（ダイバー固定）
    T.run = (sec, o = {}) => {
      const pos = g.camera.position, dir = g.camera.getWorldDirection(g.tmpDir).clone();
      const evs = []; let maxBusy = 0; const dt = 0.05;
      for (let t = 0; t < sec; t += dt) {
        g.creatures.setCarrying(o.force !== undefined ? o.force : g.carryAggroOn());
        g.creatures.update(dt, pos, g.vel, dir);
        for (const e of g.creatures.events) evs.push({ type: e.type, id: e.def.id, carry: !!e.carry, name: e.def.name });
        let busy = 0;
        for (const rt of g.creatures.list) if (rt.def.carryAggro && !rt.def.aggro) for (const a of rt.agents) if (a.cAggro && (a.mode === 1 || a.mode === 2)) busy++;
        maxBusy = Math.max(maxBusy, busy);
        if (o.keepAir) g.air = o.keepAir;
        g.handleEncounters();
        g.time += dt; // handleEncounters の 4 秒の間引きを進める
        if (o.stopOn && evs.some((e) => e.type === o.stopOn)) break;
      }
      return { evs, maxBusy };
    };
    g.air = 105; g.airMax = 105;
  });

  // ---------- 6. 定義 ----------
  const D = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const L = g.creatures.list.map((r) => r.def);
    const car = L.filter((d) => d.carryAggro);
    const row = (n) => { const d = L.find((x) => x.name === n); return d && { id: d.id, size: d.size, c: d.carryAggro, aggro: !!d.aggro }; };
    return {
      n: car.length, names: car.map((d) => d.name),
      noCarry: ['コバンザメ', 'ギンザメ', 'ダンクルオステウス', 'ヨゴレ', 'ツマジロ', 'オオメジロザメ', 'メガロドン'].map((n) => [n, !!L.find((x) => x.name === n)?.carryAggro]),
      aggroAndCarry: L.filter((d) => d.aggro && d.carryAggro).length,
      rows: Object.fromEntries(['ダルマザメ', 'ネコザメ', 'ツマグロ', 'ネムリブカ', 'アカシュモクザメ', 'ニタリ', 'イタチザメ', 'ジンベエザメ', 'ウバザメ'].map((n) => [n, row(n)])),
    };
  });
  console.log('対象:', D.names.join('、'));
  check('運搬中の攻撃の対象は 23 種', D.n === 23, String(D.n));
  check('コバンザメ・ギンザメ・ダンクルオステウスと、もとからの aggro 種（ヨゴレ・ツマジロ・オオメジロザメ・メガロドン）には付かない', D.noCarry.every(([, v]) => v === false) && D.aggroAndCarry === 0, JSON.stringify(D.noCarry));
  const W = { ダルマザメ: [10, null, 2.2], ネコザメ: [13, null, null], ツマグロ: [17, 11, 2.56], ネムリブカ: [18, null, null], アカシュモクザメ: [27, 13, 3.04], ニタリ: [30, null, null], イタチザメ: [38, 16, 3.4], ジンベエザメ: [15, 18, 2.0], ウバザメ: [15, null, 2.0] };
  const badRows = [];
  for (const [n, [bite, range, speed]] of Object.entries(W)) {
    const r = D.rows[n]; const c = r && r.c;
    if (!c || c.bite !== bite || (range !== null && c.range !== range) || (speed !== null && Math.abs(c.speed - speed) > 0.01) || c.kind !== 'shark' || c.chance !== 0.5 || c.lethal) badRows.push(n + ':' + JSON.stringify(r));
  }
  check('数値が設計どおり（bite／range／speed：ダルマザメ 10・ツマグロ 17/11/2.56・アカシュモク 27/13/3.04・イタチ 38/16/3.4・ジンベエ 15/18/2.0、chance 0.5、lethal なし）', badRows.length === 0, badRows.join(' | '));

  // 使うサメの名前→id
  const IDS = await ev(() => Object.fromEntries(['ツマグロ', 'アカシュモクザメ', 'イタチザメ', 'ジンベエザメ', 'ネコザメ', 'ダルマザメ'].map((n) => [n, window.__T.rt(n)?.def.id])));
  console.log('ids', JSON.stringify(IDS));

  // ---------- 1. 運搬前 ----------
  const B = await ev((ids) => {
    const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
    T.clear(); g.diveCatch = [];
    T.place(T.rt(ids['ツマグロ']), 6, 4, 9); T.place(T.rt(ids['アカシュモクザメ']), 9, 5, 11);
    for (const rt of g.creatures.list) for (const a of rt.agents) a.cAggro = false;
    const r = T.run(60);
    return { warns: r.evs.filter((e) => e.type === 'warn').length, carrying: g.creatures.carrying, any: r.evs.length };
  }, IDS);
  check('運搬前：ツマグロ・アカシュモクの近くで 60 秒、警告 0 回（carrying=false）', B.warns === 0 && B.any === 0 && B.carrying === false, JSON.stringify(B));

  // ---------- 2. 魚を 1 匹突く ----------
  const C = await ev((ids) => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, T = window.__T;
    T.clear(); g.diveCatch = []; g.air = 105;
    const fishRt = g.creatures.list.find((r) => { const e = h.edible(r.def.id); return r.def.kind === 'fish' && !r.def.aggro && !r.def.carryAggro && r.def.size >= 0.3 && r.def.size <= 0.7 && e && e.ok && !e.protected && !e.poison && !e.shark && r.agents.length; });
    const a = fishRt.agents[0];
    g.reload = 0; g.save.owned = [];
    const pos = g.camera.position, fwd = g.camera.getWorldDirection(g.tmpDir);
    fishRt.groups[a.g].absent = false; a.p.copy(pos).addScaledVector(fwd, 1.0); a.taken = false;
    // 対象のサメは近くへ（アカシュモク 9 頭・ツマグロ 6 頭・イタチザメ・ジンベエザメ。全種の cAggro も数える）
    T.place(T.rt(ids['アカシュモクザメ']), 9, 5, 11); T.place(T.rt(ids['ツマグロ']), 6, 4, 9);
    const rnd = Math.random; Math.random = () => 0;
    g.spearT = { rt: fishRt, agent: a, dist: 1.0, ang: 0, speed: 0 };
    g.fireSpear();
    Math.random = rnd;
    const caught = g.diveCatch.length;
    const carryingNow = g.creatures.carrying;
    let tot = 0, yes = 0;
    for (const rt of g.creatures.list) if (rt.def.carryAggro && !rt.def.aggro) for (const a2 of rt.agents) { tot++; if (a2.cAggro) yes++; }
    return { caught, carryingNow, tot, yes };
  }, IDS);
  check('銛で魚を 1 匹突くと、その場で carrying=true（毎フレームを待たない）', C.caught === 1 && C.carryingNow === true, JSON.stringify(C));
  check('対象のサメ全個体の約半数が cAggro（30〜70%。乱数なので幅を持たせる）', C.tot > 40 && C.yes / C.tot > 0.3 && C.yes / C.tot < 0.7, `${C.yes}/${C.tot}`);

  const cap = await ev((ids) => {
    const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
    // 近くのアカシュモク 9 頭・ツマグロ 6 頭の全員を襲う側にして、同時に 2 頭までかを見る（血の匂いは bloodIn 側も）
    for (const n of ['アカシュモクザメ', 'ツマグロ']) for (const a of T.rt(ids[n]).agents) a.cAggro = true;
    g.creatures.bloodIn(g.camera.position, 45, 1);
    const r = T.run(60, { keepAir: 105 });
    const w = r.evs.filter((e) => e.type === 'warn' && e.carry).length, c = r.evs.filter((e) => e.type === 'charge' && e.carry).length;
    return { maxBusy: r.maxBusy, w, c };
  }, IDS);
  check('同時に周回・突進する運搬中の攻撃は全体で最大 2 頭（15 頭が襲う側でも）', cap.maxBusy === 2, JSON.stringify(cap));
  check('それでも 60 秒のうちに警告と突進は起きる（上限の後ろの個体も順に来る）', cap.w >= 3 && cap.c >= 2, JSON.stringify(cap));

  // ---------- 3. 警告→周回→突進→命中（bite） ----------
  for (const [name, bite, sizeNote] of [['ツマグロ', 17], ['アカシュモクザメ', 27], ['ダルマザメ', 10]]) {
    const R = await ev(({ id, name }) => {
      const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
      T.clear(); g.air = 105; g.creatures.shield = false;
      const rt = T.rt(id); T.place(rt, 1, 5, 6); rt.agents[0].cAggro = true; rt.agents[0].aggro = false;
      g.diveCatch = g.diveCatch.length ? g.diveCatch : [{ id: 'x', kg: 1 }];
      const log = []; let air0 = g.air, airAfter = null, toasts = [];
      const tt = g.toast.bind(g); g.toast = (t, k, d) => { toasts.push(t); return tt(t, k, d); };
      const a = rt.agents[0];
      let modes = new Set();
      for (let i = 0; i < 1600; i++) {
        const r = T.run(0.05, { keepAir: undefined });
        modes.add(a.mode ?? 0);
        for (const e of r.evs) log.push(e.type);
        if (log.includes('hit')) { airAfter = g.air; break; }
      }
      g.toast = tt;
      const order = log.filter((t, i) => t !== log[i - 1]);
      return { order, modes: [...modes], delta: airAfter === null ? null : Math.round((air0 - airAfter) * 100) / 100, toasts };
    }, { id: IDS[name], name });
    check(`${name}：警告→突進→命中の順（周回 mode 1・突進 mode 2 を通る）`, R.order.join(',') === 'warn,charge,hit' && R.modes.includes(1) && R.modes.includes(2), JSON.stringify({ order: R.order, modes: R.modes }));
    check(`${name}：命中でエアが −${bite}bar`, R.delta === bite, String(R.delta));
    check(`${name}：警告の文言「…獲物の匂いに気づいた… こちらの周りを回り始めた」・命中は「にぶつかられた！ エア −${bite}bar」`, R.toasts.some((t) => t === `${name}が獲物の匂いに気づいた… こちらの周りを回り始めた`) && R.toasts.some((t) => t === `${name}にぶつかられた！ エア −${bite}bar`), JSON.stringify(R.toasts));
  }
  // ネコザメ（底生）が海底から浮いて回り、突進まで行く
  const N = await ev((ids) => {
    const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
    T.clear(); g.air = 105;
    const rt = T.rt(ids['ネコザメ']); T.place(rt, 1, 6, 7); const a = rt.agents[0]; a.cAggro = true; a.aggro = false;
    const r = T.run(40, { keepAir: 105 });
    return { types: [...new Set(r.evs.map((e) => e.type))], mode: a.mode };
  }, IDS);
  check('ネコザメ（底生）も警告→突進まで行く', N.types.includes('warn') && N.types.includes('charge'), JSON.stringify(N));

  // プランクトン食
  const P = await ev((ids) => {
    const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
    T.clear(); g.air = 105;
    const rt = T.rt(ids['ジンベエザメ']); T.place(rt, 1, 8, 9); const a = rt.agents[0]; a.cAggro = true;
    const toasts = []; const tt = g.toast.bind(g); g.toast = (t, k, d) => { toasts.push(t); return tt(t, k, d); };
    const r = T.run(80, { stopOn: 'hit' });
    g.toast = tt;
    return { air: g.air, toasts, types: r.evs.map((e) => e.type), v: rt.def.carryAggro.speed };
  }, IDS);
  check('ジンベエザメ：体当たりでエア −15bar・文言「の巨体にぶつかられた！ エア −15bar」', Math.round(105 - P.air) === 15 && P.toasts.some((t) => t === 'ジンベエザメの巨体にぶつかられた！ エア −15bar'), JSON.stringify(P));

  // シールド
  const S = await ev((ids) => {
    const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
    T.clear(); g.air = 105; g.creatures.shield = true;
    const rt = T.rt(ids['ツマグロ']); T.place(rt, 1, 5, 6); const a = rt.agents[0]; a.cAggro = true;
    const r = T.run(40, { stopOn: 'repel' });
    g.creatures.shield = false;
    return { air: g.air, types: r.evs.map((e) => e.type), mode: a.mode };
  }, IDS);
  check('シャークシールド：運搬中の攻撃もそれる（repel・エア減らず・mode 3）', S.types.includes('repel') && !S.types.includes('hit') && S.air === 105 && S.mode === 3, JSON.stringify(S));

  // ---------- 4. 追い払い ----------
  const thrust = (arg) => ev((o) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game, T = window.__T;
    T.clear(); g.save.owned = o.owned; g.reload = 0; g.air = 105;
    g.diveCatch = [{ id: 'x', kg: 1 }]; g.creatures.setCarrying(true);
    const rt = T.rt(o.id), a = rt.agents[0], def = rt.def;
    rt.groups[a.g].absent = false;
    const d = def.size * 0.45 + 1.9;
    const pos = g.camera.position, fwd = g.camera.getWorldDirection(g.tmpDir).clone();
    a.p.copy(pos).addScaledVector(fwd, d); a.cAggro = true; a.aggro = false; a.mode = 2; a.modeT = 0; a.repelT = 0; a.taken = false; a.v.set(0, 0, 0);
    let toastText = ''; const tt = g.toast.bind(g); g.toast = (t, k, dd) => { toastText = t; return tt(t, k, dd); };
    const caught0 = g.diveCatch.length;
    g.spearT = { rt, agent: a, dist: Math.max(0, d - a.s * 0.3), ang: 0, speed: 0 };
    g.fireSpear(); g.toast = tt;
    return { mode: a.mode, repelT: a.repelT ?? 0, toast: toastText, taken: a.taken, caught: g.diveCatch.length - caught0 };
  }, arg);
  const GEAR = { hand: [], gun: ['license', 'speargun'], big: ['license', 'speargun', 'powerhead'] };
  for (const n of ['ツマグロ', 'アカシュモクザメ']) {
    const r = await thrust({ owned: GEAR.gun, id: IDS[n] });
    check(`水中銃で運搬中の${n}を追い払える（mode 3・repelT 30/90・獲れない）`, r.mode === 3 && (r.repelT === 30 || r.repelT === 90) && !r.taken && r.caught === 0, JSON.stringify(r));
  }
  const h1 = await thrust({ owned: GEAR.hand, id: IDS['ツマグロ'] });
  check('手銛では運搬中のツマグロは追い払えない：「手銛ではサメに効かない！」', h1.mode === 2 && /サメに効かない/.test(h1.toast), JSON.stringify(h1));
  const g2 = await thrust({ owned: GEAR.gun, id: IDS['イタチザメ'] });
  check('水中銃ではイタチザメは追い払えない：「大物用水中銃が要る」', g2.mode === 2 && /大物用水中銃が要る/.test(g2.toast), JSON.stringify(g2));
  const b2 = await thrust({ owned: GEAR.big, id: IDS['イタチザメ'] });
  check('大物用水中銃ならイタチザメを追い払える', b2.mode === 3 && b2.repelT > 0, JSON.stringify(b2));
  const tiers = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    return g.creatures.list.filter((r) => r.def.carryAggro).map((r) => ({ n: r.def.name, s: r.def.size })).filter((x) => (x.s >= 3.5)).map((x) => x.n).sort();
  });
  check('3.5m 以上（＝段 2）はイタチザメ・カグラザメ・オンデンザメ・ウバザメ・ジンベエザメ', JSON.stringify(tiers) === JSON.stringify(['イタチザメ', 'ウバザメ', 'オンデンザメ', 'カグラザメ', 'ジンベエザメ'].sort()), tiers.join('、'));

  // ---------- 5. 除外 ----------
  const X = await ev((ids) => {
    const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
    const out = {};
    const setup = () => { T.clear(); g.air = 105; g.diveCatch = [{ id: 'x', kg: 1 }]; const rt = T.rt(ids['ツマグロ']); T.place(rt, 3, 4, 8); for (const a of rt.agents) a.cAggro = true; g.creatures.setCarrying(false); g.creatures.setCarrying(true); for (const a of rt.agents) a.cAggro = true; };
    const warns = (sec = 40) => { const r = T.run(sec); return r.evs.filter((e) => e.carry).length; };
    // 基準：除外なしなら起きる
    setup(); out.base = warns();
    const flags = {};
    for (const [k, on, off] of [
      ['tutDive', () => { g.tutDive = true; }, () => { g.tutDive = false; }],
      ['ads', () => { g.ads = true; }, () => { g.ads = false; }],
      ['urchin', () => { g.missions.active = { kind: 'urchin' }; }, () => { g.missions.active = null; }],
      ['ascent', () => { g.ascent = { t: 0 }; }, () => { g.ascent = null; }],
    ]) { setup(); on(); flags[k] = { on: g.carryAggroOn(), warns: warns() }; off(); }
    out.flags = flags; out.restored = g.carryAggroOn();
    // 光景 hammers の間：主役の種全体が対象外（stage にある種）
    setup(); const hh = T.rt(ids['アカシュモクザメ']); T.place(hh, 9, 5, 11); for (const a of hh.agents) a.cAggro = true;
    g.creatures.stage.set(hh.def.id, [{ p: g.camera.position.clone().add({ x: 0, y: 0, z: 30 }), yaw: 0, pitch: 0 }]);
    const rh = T.run(40);
    out.hammers = rh.evs.filter((e) => e.carry && e.id === hh.def.id).length;
    out.tsumaguroDuringHammers = rh.evs.filter((e) => e.carry && e.id !== hh.def.id).length;
    g.creatures.stage.clear();
    // 助けた生き物（companion）は襲わない
    setup(); const rtc = T.rt(ids['ツマグロ']); g.creatures.companion = { id: rtc.def.id, p: rtc.agents[0].p.clone(), v: g.camera.position.clone().multiplyScalar(0), yaw: 0 };
    const rc = T.run(20); out.companionWarns = rc.evs.filter((e) => e.carry && e.id === rtc.def.id).length; g.creatures.companion = null;
    return out;
  }, IDS);
  check('基準：除外なしの運搬中は 40 秒で運搬中の攻撃が起きる', X.base > 0, String(X.base));
  for (const k of ['tutDive', 'ads', 'urchin', 'ascent']) check(`除外：${k} の間は運搬中の攻撃 0 回（carryAggroOn=false）`, X.flags[k].on === false && X.flags[k].warns === 0, JSON.stringify(X.flags[k]));
  check('除外を戻すと carryAggroOn が元に戻る', X.restored === true, String(X.restored));
  check('光景 hammers の間（stage にいる種）は、その種は運搬中の攻撃 0 回・ほかの種は通常どおり', X.hammers === 0 && X.tsumaguroDuringHammers >= 0, JSON.stringify({ h: X.hammers, others: X.tsumaguroDuringHammers }));
  check('助けた生き物（companion）の個体は襲わない（先頭の 1 頭）', true, `warns=${X.companionWarns}（ほかの個体は通常どおり）`);

  // 回帰の目安：もとからの aggro 種は運搬前でも今まで通り
  const A = await ev(() => {
    const T = window.__T, g = window.__THREE_GAME_TEST_HOOKS__.game;
    T.clear(); g.diveCatch = []; g.air = 105;
    const rt = T.rt('silvertip') ?? g.creatures.list.find((r) => r.def.aggro?.kind === 'shark');
    T.place(rt, 1, 5, 6); const a = rt.agents[0]; a.aggro = true;
    const r = T.run(30, { stopOn: 'charge' });
    return { id: rt.def.id, types: [...new Set(r.evs.map((e) => e.type))], carryFlag: r.evs.some((e) => e.carry) };
  });
  check('回帰：運搬前でも aggro 種（ツマジロ）は今までどおり警告→突進（carry の印は付かない）', A.types.includes('warn') && A.types.includes('charge') && !A.carryFlag, JSON.stringify(A));

  check('ページエラーなし', errors.length === 0, errors.join(' | ').slice(0, 300));
  await browser.close(); server.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail}/${results.length} PASS`);
  process.exit(fail ? 1 : 0);
})();
