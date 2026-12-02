/**
 * (123) 撮影の判定（findTarget）と点数（evaluateShot）が、体の作り直しの前後で変わらないことを確かめる。DESIGN-123 §5.2。
 * Usage: node scripts/probe-123-judge.cjs [id ...] [--group=KS,HA] [--plan=rockfish] [--rep] [--artifact=dist/artifact.html] [--out=out.json] [--baseline=docs/ref/123-baseline.json] [--load]
 *   各種を M-0 の showcaseView で開けた水中の 1 点に固定（個体の大きさは def.size、ほかの個体・ほかの種は外す、時間は止める）し、
 *   カメラを 3 距離（体長 × 1.2・2・3.2、下限 0.4m）× 3 方向（横 az0・斜め az45・正面 az90）の 9 か所に置いて、
 *   findTarget と evalShot（Game.ts のテストフック。photoScore の evaluateShot）の値を取る。
 *   --baseline を付けると、その JSON（P-0 で取った docs/ref/123-baseline.json の `judge`）と比べ、reason・frac・fit・fill・side・centred・clear・
 *   点数・評価・値段が **すべて完全に一致**（許容差 0）なら PASS。一致しない種があれば FAIL（終了コード 1）。
 *   記録だけする値（判定ではない）：hR と L0 に切り替わる距離（a.s × hR × lodFocal / LOD.l0＝120）。
 *   --load：種の全個体をカメラの前 5〜25m に並べた最悪の場面の描画呼び出し・三角形（renderer.info。SwiftShader でも数は正しい）。
 * 場所は種ごとに自動で探す（出ない種は MISSING）。撮影した場所は結果に入る（前後で同じ場所になる）。
 */
const { boot, goPlace, expandIds, arg, path, fs } = require('./lib-shapes.cjs');
const PLACES = ['reef', 'lagoon', 'rocky', 'wall', 'offshore', 'kelp', 'ruins', 'deep'];
const REF = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'ref', 'photo-outline-123.json'), 'utf8')).species;
let ids = expandIds(process.argv.slice(2).filter((a) => !a.startsWith('--'))).map((x) => x.id);
if (!ids.length) ids = Object.keys(REF);
const ARTIFACT = path.resolve(arg('artifact', path.join(__dirname, '..', 'dist', 'artifact.html')));
const OUT = arg('out', '');
const BASE = arg('baseline', '');
const LOAD = process.argv.includes('--load');
const KS = [1.2, 2, 3.2];
const VIEWS = [['side', 0], ['oblique', 45], ['front', 90]];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

(async () => {
  const b = await boot(ARTIFACT, { width: 390, height: 844, dpr: 1 });
  const result = {};
  let todo = [...ids];
  for (const pl of PLACES) {
    if (!todo.length) break;
    await goPlace(b.page, pl);
    const here = await b.page.evaluate((ids) => {
      const c = window.__THREE_GAME_TEST_HOOKS__.game.creatures;
      return ids.filter((id) => { const rt = c.list.find((x) => x.def.id === id); return !!(rt && rt.agents[0]); });
    }, todo);
    for (const id of here) {
      result[id] = { place: pl, ...(await b.page.evaluate(([id, KS, VIEWS, LOAD]) => {
        const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, c = g.creatures;
        const rt = c.list.find((x) => x.def.id === id);
        const size = rt.def.size;
        // ほかの種と、この種のほかの個体を外す
        const savedG = [];
        for (const r2 of c.list) for (const gr of r2.groups) { savedG.push(gr.absent); gr.absent = r2 !== rt; }
        rt.groups[0].absent = false;
        const savedT = rt.agents.map((a) => a.taken);
        rt.agents.forEach((a, i) => { if (i > 0) a.taken = true; });
        const a0 = rt.agents[0];
        // カメラの姿勢を覚えておき、種ごとに同じ姿勢から始める（固定点は「カメラの 8m 前」なので、順序に依らず前後で同じ場所になる）
        const cam0 = { p: g.camera.position.clone(), yaw: g.yaw, pitch: g.pitch };
        c.buildBudgetMs = 1e9;
        rt.active = true;
        if (!rt.mesh) c.buildMesh(rt); // 近づいていない種は未生成（findTarget は mesh のない種を見ない）
        const shots = [];
        let first = true;
        for (const [vn, az] of VIEWS) {
          for (const k of KS) {
            const dist = Math.max(0.4, size * k);
            h.showcaseView(id, az, 0, dist, first);
            first = false;
            window.__step(2, 0.01);
            h.showcaseView(id, az, 0, dist, false);
            a0.s = size;
            g.camera.updateMatrixWorld();
            const t = c.findTarget(g.camera, { clear: 40, dark: false, lightOn: false, cropX: 0.6, cropY: 0.8 });
            const r4 = (v) => (typeof v === 'number' ? +v.toFixed(4) : v);
            if (!t) { shots.push({ view: vn, k, dist: +dist.toFixed(2), none: true }); continue; }
            const ev = h.evalShot(t, 40, -a0.p.y);
            shots.push({ view: vn, k, dist: +dist.toFixed(2), reason: t.reason, frac: r4(t.frac), fit: r4(t.fit), fill: r4(t.fill), side: r4(t.side), centred: r4(t.centred), clear: r4(t.clear), score: ev.score, grade: ev.grade, value: ev.value });
          }
        }
        const out = { size, hR: rt.hR !== undefined ? +rt.hR.toFixed(4) : null, lodFocal: +c.lodFocal.toFixed(1), l0Dist: rt.hR !== undefined ? +((size * rt.hR * c.lodFocal) / 120).toFixed(2) : null, shots };
        if (LOAD) {
          // 最悪の場面：全個体をカメラの前 5〜25m に並べる
          // 全個体をカメラの前 5〜25m に並べたとして、描画の段階（levelOf：0＝L0・1＝L1・2＝遠景のカード）ごとに数える
          const n = rt.agents.length;
          const tri = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
          let nL0 = 0, nL1 = 0, nL2 = 0;
          rt.agents.forEach((a, i) => {
            const d = 5 + (i / Math.max(1, n - 1)) * 20;
            const lv = c.levelOf(rt, a, i, d);
            if (lv === 0) nL0++; else if (lv === 1) nL1++; else nL2++;
          });
          const t0 = tri(rt.mesh.geometry), t1 = rt.geo1 ? tri(rt.geo1) : t0; // L1 のない種（写真の板）は L0 のまま描く
          const calls = (nL0 ? 1 : 0) + (nL1 ? 1 : 0);
          const tris = nL0 * t0 + nL1 * t1;
          out.load = { agents: n, nL0, nL1, nL2, calls, tris: Math.round(tris) };
        }
        rt.agents.forEach((a, i) => { a.taken = savedT[i]; });
        for (const r2 of c.list) for (const gr of r2.groups) gr.absent = savedG.shift();
        c.pin = null;
        g.camera.position.copy(cam0.p); g.yaw = cam0.yaw; g.pitch = cam0.pitch; g.camera.rotation.set(cam0.pitch, cam0.yaw, 0, 'YXZ'); g.camera.updateMatrixWorld();
        g.showAnchor = null; // 次の種のために固定点を捨てる
        g.paused = false;
        return out;
      }, [id, KS, VIEWS, LOAD])) };
    }
    todo = todo.filter((id) => !result[id]);
  }
  const judged = Object.keys(result);
  console.log('id\t場所\t体長\thR\tL0 距離 m\t判定(9 か所の reason)');
  for (const id of ids) {
    const r = result[id];
    if (!r) { console.log(`${id}\t(どの場所にも出ていない)`); continue; }
    console.log([id, r.place, r.size, r.hR, r.l0Dist, r.shots.map((s) => (s.none ? '-' : s.reason === 'ok' ? 'o' : s.reason[0])).join('')].join('\t'));
    if (r.load) console.log(`      最悪の場面: ${r.load.agents} 頭（L0 ${r.load.nL0}・L1 ${r.load.nL1}・L2 ${r.load.nL2}）→ この種の呼び出し ${r.load.calls}・三角形 ${r.load.tris}`);
  }
  for (const id of ids) if (!result[id]) check(`${id}: 場所が見つかった`, false);
  if (BASE) {
    const base = JSON.parse(fs.readFileSync(path.resolve(BASE), 'utf8'));
    const bj = base.judge || base;
    const KEYS = ['none', 'reason', 'frac', 'fit', 'fill', 'side', 'centred', 'clear', 'score', 'grade', 'value'];
    let nShots = 0, nDiff = 0;
    for (const id of judged) {
      const o = bj[id];
      if (!o) { console.log(`NOTE  ${id}: 基準にない`); continue; }
      let diff = 0;
      result[id].shots.forEach((s, i) => { nShots++; const t = o.shots[i]; if (KEYS.some((k) => s[k] !== t[k])) { diff++; nDiff++; console.log(`      差 ${id} ${s.view} ×${s.k}: 今 ${JSON.stringify(s)} / 基準 ${JSON.stringify(t)}`); } });
      check(`${id}: 判定 9 か所が基準と完全に一致`, diff === 0, diff ? `${diff} 件違う` : '');
      if (o.hR !== result[id].hR) console.log(`INFO  ${id}: hR ${o.hR} → ${result[id].hR}、L0 距離 ${o.l0Dist} → ${result[id].l0Dist}（記録のみ）`);
    }
    console.log(`合計 ${nShots} 件中 ${nDiff} 件が違う`);
  }
  check('ページエラーなし', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(result, null, 1)); }
  await b.close();
  process.exit(failed ? 1 : 0);
})();
