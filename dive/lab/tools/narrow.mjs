// 狭所への侵入の自動点検（全 12 エリア）。使い方：node lab/tools/narrow.mjs [エリア id,...]
// 環境変数：LAB_URL（lab/play.html の URL）、WALKS（ランダム歩行の本数。既定 80）、FLOOD（距離場エリアの連結探索の上限セル数。既定 120000）
// やること（エリアごと）
//  1. 見どころ・開始位置：その位置が岩の中・床の下・天井の上でないか（gotoSpot と同じ手順で置く）
//  2. 格子の走査：床と天井の差が体（高さ場：0.7+0.35 m、距離場：直径 0.8 m）より小さい所の数を数える（＝入れない所）。
//     距離場のエリアは、縦に見た時の空間の高さが 0.8〜1.6 m の所（狭いくぐり）も数える
//  3. 前進シミュレーション：ランダムな点から、ランダムな向きへ 8 秒前進（斜め上下・横・ブースト混じり）。
//     めり込み（岩の中、床の下、天井の上）、瞬間移動（1 歩が速さの 2 倍以上）、押し戻しの振動（位置の往復）、水面の上・範囲外へ出る、を数える。
//     最後に、そこから 10 方向へ動けるかを見て、固まっていないか確かめる
//  4. 距離場のエリア：開始位置から体が通れる空間を 0.6 m 格子で探索し（連結探索）、遠い点・狭い所の点へ、経路に沿って実際に moveDiver で進んで着けるか確かめる
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.LAB_URL || 'http://127.0.0.1:5300/lab/play.html';
const ALL = ['reef', 'lagoon', 'rocky', 'dropoff', 'cold', 'ruins', 'bluehole', 'cave', 'kelp', 'estuary', 'river', 'deep'];
const ids = process.argv[2] ? process.argv[2].split(',') : ALL;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
const logs = [];
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
await page.goto(`${base}${base.includes('?') ? '&' : '?'}area=${ids[0]}&only=adeyakko`);
await page.waitForFunction(() => window.__lab && window.__lab.ready(), null, { timeout: 600000 });
const results = [];
for (const id of ids) {
  await page.evaluate((i) => window.__lab.setArea(i), id);
  await page.waitForTimeout(1500);
  const r = await page.evaluate(([WALKS, FLOOD]) => {
    const L = window.__lab, A = L.area(), B = L.body();
    const solid = !!A.solid;
    const R = { id: A.id, solid, issues: [] };
    let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const lim = A.half;
    const sd = (x, y, z) => A.solid(x, y, z);
    const fl = (x, z) => A.floor(x, z) + B.eye;
    const ce = (x, z) => (A.ceiling ? A.ceiling(x, z) : 0) - B.head;
    // 位置が「体として有効」か。距離場：岩との距離 >= minClear。高さ場：床+目 <= y <= 天井-頭（少しの誤差を許す）
    const valid = (x, y, z) => solid ? sd(x, y, z) >= B.minClear - 0.01 && y <= B.surfaceY + 0.3
      : (y >= A.floor(x, z) + 0.2 && y <= Math.max(ce(x, z), fl(x, z)) + 0.5 && y <= B.surfaceY + 0.3);
    // 1) 見どころ・開始
    R.views = [];
    const pts = A.views.map((v, i) => ({ name: v.name, i }));
    for (const p of pts) {
      L.gotoSpot(p.i); const q = L.pos();
      const ok = valid(q[0], q[1], q[2]);
      R.views.push(ok);
      if (!ok) R.issues.push(`見どころ ${p.i} ${p.name} が無効な位置（${q.slice(0, 3).map((v) => v.toFixed(1))}）`);
    }
    // 2) 格子の走査
    const gstep = 2.5; let cols = 0, tight = 0, narrowV = 0; const tightEx = [];
    for (let x = -lim; x <= lim; x += gstep) for (let z = -lim; z <= lim; z += gstep) {
      cols++;
      if (solid) {
        // 縦の自由な高さ（体の球が入る最大の連続した空間）を 0.2 m 刻みで調べる
        const y0 = A.floor(x, z) + 6, y1 = A.floor(x, z) - 40;
        let run = 0, runMax = 0, any = false;
        for (let y = Math.min(0, y0 + 30); y > Math.max(-75, y1 - 30); y -= 0.2) {
          if (sd(x, y, z) >= B.r) { run += 0.2; any = true; } else { if (run > 0) { /* 空間が終わった */ if (run < 1.6 && run > 0) { narrowV++; if (tightEx.length < 4) tightEx.push([+x.toFixed(0), +y.toFixed(1), +z.toFixed(0), +run.toFixed(1)]); } } run = 0; }
        }
      } else if (A.ceiling) {
        const c = A.ceiling(x, z);
        if (c < -0.01) { const gap = c - B.head - fl(x, z); if (gap < 0) { tight++; if (tightEx.length < 4) tightEx.push([+x.toFixed(0), +z.toFixed(0), +(gap + B.eye + B.head).toFixed(2)]); } }
      }
    }
    R.scan = { cols, tight, narrowV, tightEx };
    // 3) 前進シミュレーション
    const dt = 1 / 30;
    const randomValid = () => {
      for (let k = 0; k < 400; k++) {
        const x = (rnd() * 2 - 1) * (lim - 3), z = (rnd() * 2 - 1) * (lim - 3);
        const fy = A.floor(x, z);
        const y = solid ? (fy + 0.8 + rnd() * 4) : (fy + 1 + rnd() * 3);
        if (y > B.surfaceY - 0.2) continue;
        if (valid(x, y, z) && (!solid || sd(x, y, z) > 0.6)) return [x, y, z];
      }
      return null;
    };
    const st = { walks: 0, bad: 0, tele: 0, osc: 0, trapped: 0, out: 0, moved: 0 }; const badEx = [];
    for (let w = 0; w < WALKS; w++) {
      const s = randomValid(); if (!s) continue;
      st.walks++;
      let p = s.slice(), v = [0, 0, 0];
      const yaw = rnd() * 6.283, pitch = (rnd() - 0.5) * 1.2, boost = rnd() < 0.2, speed = boost ? 6 : 3.12;
      let flip = 0, lastDir = null, badHere = false, tele = false, outHere = false;
      let path0 = p.slice(); const tr = []; let tj = null;
      for (let k = 0; k < 240; k++) {
        // スティックの前進＋時々旋回（壁に当たって曲がる、を模す）
        const ya = yaw + Math.sin(k * 0.03 + w) * 0.5 * (k > 60 ? 1 : 0);
        const want = [Math.sin(ya) * Math.cos(pitch) * speed, Math.sin(pitch) * speed, Math.cos(ya) * Math.cos(pitch) * speed];
        const a = 1 - Math.exp(-dt * (boost ? 2.4 : 1.6));
        v = v.map((c, i) => c + (want[i] - c) * a);
        const nv = [p[0] + v[0] * dt, p[1] + v[1] * dt, p[2] + v[2] * dt];
        const o = L.mv(p, v, dt);
        const d = Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]);
        if (d > Math.max(0.5, speed * dt * 2.2)) { tele = true; if (!tj) tj = [k, +d.toFixed(2), p.map((x) => +x.toFixed(2)), o.slice(0, 3).map((x) => +x.toFixed(2))]; }
        if (!Number.isFinite(o[0] + o[1] + o[2])) tele = true;
        if (Math.abs(o[0]) > lim + 0.5 || Math.abs(o[2]) > lim + 0.5 || o[1] > 0) outHere = true;
        const dir = [o[0] - p[0], o[1] - p[1], o[2] - p[2]];
        if (lastDir && dir[0] * lastDir[0] + dir[1] * lastDir[1] + dir[2] * lastDir[2] < -1e-5 && d > 0.03) flip++;
        if (k > 100 && k < 112) tr.push([...o.map((x) => +x.toFixed(3)), +(solid ? sd(o[0], o[1], o[2]) : 0).toFixed(3)]);
        lastDir = dir; p = [o[0], o[1], o[2]]; v = [o[3], o[4], o[5]];
        if (!valid(p[0], p[1], p[2])) badHere = true;
        L.place(p[0], p[1], p[2], 0, 0); // エリアの内部（床を選ぶ高さ camY）を現在位置に合わせる（main の update と同じ）
      }
      const moved = Math.hypot(p[0] - path0[0], p[2] - path0[2]); st.moved += moved;
      if (badHere) { st.bad++; if (badEx.length < 5) badEx.push(['めり込み', s.map((x) => +x.toFixed(1)), p.map((x) => +x.toFixed(1))]); }
      if (tele) { st.tele++; if (badEx.length < 5) badEx.push(['瞬間移動', s.map((x) => +x.toFixed(1)), tj]); }
      if (outHere) st.out++;
      if (flip > 20) { st.osc++; if (badEx.length < 5) badEx.push(['振動', s.map((x) => +x.toFixed(1)), flip, tr]); }
      // 固まっていないか：10 方向へ 1 秒
      let free = 0;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7], [0, 1, 0], [0, -1, 0]]) {
        let q = p.slice(), u = [0, 0, 0];
        for (let k = 0; k < 30; k++) { u = [dx * 3.12, dy * 2.3, dz * 3.12]; const o = L.mv(q, u, dt); q = [o[0], o[1], o[2]]; }
        if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > 0.5) free++;
      }
      if (free === 0) { st.trapped++; if (badEx.length < 5) badEx.push(['固まり', p.map((x) => +x.toFixed(1))]); }
    }
    R.walk = st; R.walkEx = badEx;
    // 4) 距離場：連結探索と、経路に沿った走破
    if (solid) {
      const cs = 0.6, need = B.r + 0.1;
      const key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
      L.gotoSpot(0); const s0 = L.pos();
      const c0 = [Math.round(s0[0] / cs), Math.round(s0[1] / cs), Math.round(s0[2] / cs)];
      const seen = new Map(); const q = [[c0, null]]; seen.set(key(...c0), null);
      const nodes = [c0]; let head = 0;
      const nb = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      while (head < nodes.length && nodes.length < FLOOD) {
        const c = nodes[head++];
        for (const [a, b, d] of nb) {
          const n = [c[0] + a, c[1] + b, c[2] + d], kk = key(...n);
          if (seen.has(kk)) continue;
          const x = n[0] * cs, y = n[1] * cs, z = n[2] * cs;
          if (Math.abs(x) > lim || Math.abs(z) > lim || y > B.surfaceY) continue;
          if (sd(x, y, z) < need) continue;
          seen.set(kk, c); nodes.push(n);
        }
      }
      R.flood = { cells: nodes.length };
      // 目的地：到達できたセルのうち、岩に近い（狭い）順と、遠い順から 12 点ずつ
      const clear = (c) => sd(c[0] * cs, c[1] * cs, c[2] * cs);
      const narrow = nodes.filter((c) => clear(c) < need + 0.25);
      const far = nodes.slice().sort((a, b) => (Math.hypot(b[0] - c0[0], b[1] - c0[1], b[2] - c0[2]) - Math.hypot(a[0] - c0[0], a[1] - c0[1], a[2] - c0[2])));
      const pick = [];
      for (let i = 0; i < 14 && narrow.length; i++) pick.push(['狭い', narrow[Math.floor(rnd() * narrow.length)]]);
      for (let i = 0; i < 14; i++) pick.push(['遠い', far[Math.floor(i * Math.min(far.length - 1, 4000) / 14)]]);
      let okN = 0, ng = []; 
      for (const [kind, tgt] of pick) {
        // 経路（親をたどる）→ 先頭から並べ、3 セルごとの通過点にする
        const path = []; let c = tgt; while (c) { path.push(c); c = seen.get(key(...c)); } path.reverse();
        const wp = path.filter((_, i) => i % 3 === 0 || i === path.length - 1).map((c) => [c[0] * cs, c[1] * cs, c[2] * cs]);
        let p = [c0[0] * cs, c0[1] * cs, c0[2] * cs], v = [0, 0, 0], wi = 1, steps = 0, stuck = 0;
        while (wi < wp.length && steps < 6000) {
          const t = wp[wi]; const dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2], dd = Math.hypot(dx, dy, dz);
          if (dd < 0.35) { wi++; stuck = 0; continue; }
          const sp = 3.12; const want = [dx / dd * sp, dy / dd * sp, dz / dd * sp];
          const a = 1 - Math.exp(-dt * 1.6); v = v.map((c2, i) => c2 + (want[i] - c2) * a);
          L.place(p[0], p[1], p[2], 0, 0);
          const o = L.mv(p, v, dt);
          const moved = Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]);
          stuck = moved < 0.004 ? stuck + 1 : 0;
          p = [o[0], o[1], o[2]]; v = [o[3], o[4], o[5]]; steps++;
          if (stuck > 45) break;
        }
        const reached = wi >= wp.length;
        if (reached) okN++; else if (ng.length < 8) ng.push([kind, wp[Math.min(wi, wp.length - 1)].map((x) => +x.toFixed(1)), p.map((x) => +x.toFixed(1)), +clear(path[Math.min(path.length - 1, wi * 3)]).toFixed(2)]);
      }
      R.drive = { tried: pick.length, ok: okN, ng };
    }
    // 5) 高さ場で庇・アーチ・氷の下がある所：屋根の下の列へ 8 方向から（途中の隙間が体より広い直線だけ）向かって、着けるか
    if (!solid && A.ceiling) {
      const roofCols = [];
      L.place(0, -99, 0, 0, 0); // 「屋根の下にいる高さ」で調べる（エリアの床・天井は、ダイバーの高さで選ばれる）
      for (let x = -lim; x <= lim; x += 1.5) for (let z = -lim; z <= lim; z += 1.5) { const c = A.ceiling(x, z); if (c < -0.5 && c - B.head - fl(x, z) > 0.1) roofCols.push([x, z]); }
      R.roofCols = roofCols.length;
      let tried = 0, ok = 0; const ng = [];
      for (let n = 0; n < 40 && roofCols.length; n++) {
        const [tx, tz] = roofCols[Math.floor(rnd() * roofCols.length)];
        const ang = rnd() * 6.283, D = 7;
        const sx = tx + Math.cos(ang) * D, sz = tz + Math.sin(ang) * D;
        if (Math.abs(sx) > lim - 1 || Math.abs(sz) > lim - 1) continue;
        // 直線の途中がずっと体より広い（床 + 目 <= 天井 - 頭）か
        L.place(0, -99, 0, 0, 0);
        let free = true, lastF = fl(sx, sz);
        for (let u = 0; u <= 1; u += 0.02) { const x = sx + (tx - sx) * u, z = sz + (tz - sz) * u; if (ce(x, z) - fl(x, z) < 0.05 || Math.abs(fl(x, z) - lastF) > 0.4) { free = false; break; } lastF = fl(x, z); }
        if (!free) continue;
        tried++;
        L.place(0, -99, 0, 0, 0);
        let p = [sx, Math.max(fl(sx, sz) + 0.2, Math.min(ce(sx, sz) - 0.05, (fl(sx, sz) + Math.min(ce(sx, sz), fl(sx, sz) + 2)) / 2)), sz], v = [0, 0, 0];
        let reached = false;
        for (let k = 0; k < 400; k++) {
          const dx = tx - p[0], dz = tz - p[2], dd = Math.hypot(dx, dz);
          if (dd < 1.0) { reached = true; break; }
          // 目標の高さ：その列の床 + 目 と 天井 - 頭 の間の、今の高さに近い値
          const wy = Math.max(fl(p[0], p[2]), Math.min(ce(p[0], p[2]), p[1])) - p[1];
          const want = [dx / dd * 3.12, Math.max(-1.5, Math.min(1.5, wy * 2)), dz / dd * 3.12];
          const a = 1 - Math.exp(-dt * 1.6); v = v.map((c, i) => c + (want[i] - c) * a);
          L.place(p[0], p[1], p[2], 0, 0);
          const o = L.mv(p, v, dt); p = [o[0], o[1], o[2]]; v = [o[3], o[4], o[5]];
        }
        if (reached) ok++; else if (ng.length < 6) ng.push([[sx, sz].map((x) => +x.toFixed(1)), [tx, tz].map((x) => +x.toFixed(1)), p.map((x) => +x.toFixed(1))]);
      }
      R.roofDrive = { tried, ok, ng };
    }
    return R;
  }, [Number(process.env.WALKS || 80), Number(process.env.FLOOD || 120000)]);
  results.push(r);
  console.log(JSON.stringify(r));
}
console.log(logs.join('\n') || 'エラーなし');
await browser.close();
