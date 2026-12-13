/**
 * LOD 分布の実測：潜って視界内の個体の「画面上の体の高さ」と実際のレベル（L0/L1/板）を数え、
 * しきい値 LOD.l0 を変えたときの三角形・描画呼び出し・テクスチャ容量・フレーム時間を測る。
 * Usage: node scripts/probe-lod-dist.cjs [--areas=reef,rocky] [--l0=120,80,60,40] [--out=file.json] [--mobile]
 * 注意：フレーム時間は SwiftShader（ソフトウェア描画）の値で、実機の fps ではない。比べるときの相対値として見る。
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = process.env.PROBE_ROOT || path.join(__dirname, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const AREAS = arg('areas', 'reef,rocky,kelp,ruins,river').split(',');
const L0S = arg('l0', '120,80,60,40').split(',').filter(Boolean).map(Number);
const TELE = +arg('teleport', 0);
const OUT = arg('out', '');
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.PROBE_CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const url = `http://127.0.0.1:${server.address().port}/play.html`;
  const all = {};
  for (const area of AREAS) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
    await ev(() => document.getElementById('pr-skip')?.click());
    await page.waitForTimeout(1500);
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title'));
    await page.waitForTimeout(800);
    await ev((a) => window.__THREE_GAME_TEST_HOOKS__.startAt(a), area);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
    await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
    await page.waitForTimeout(4000);
    // 1 回のサンプル：視界内の個体の高さ h（px）・距離・実際のレベル・写真風かどうか
    const sample = () => ev(() => {
      const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game, cr = g.creatures;
      g.camera.updateMatrixWorld(); const cam = g.camera;
      const out = [];
      const v = new g.camera.position.constructor();
      for (const rt of cr.list) {
        if (!rt.agents) continue;
        for (const a of rt.agents) {
          if (rt.groups[a.g]?.absent || a.taken) continue;
          v.copy(a.p).project(cam);
          if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
          const d = a.p.distanceTo(cam.position);
          out.push([+(a.s * (rt.hR ?? 0.3) * cr.lodFocal / Math.max(d, 0.05)).toFixed(1), +d.toFixed(1), a.lod, rt.photo ? 1 : 0, rt.def.id, rt.photoHi ? 1 : 0, rt.mesh ? Math.round((rt.mesh.geometry.index ? rt.mesh.geometry.index.count : rt.mesh.geometry.attributes.position.count) / 3) : 0, rt.mesh1 ? Math.round((rt.mesh1.geometry.index ? rt.mesh1.geometry.index.count : rt.mesh1.geometry.attributes.position.count) / 3) : 0, rt.def.size]);
        }
      }
      return out;
    });
    const frameStats = () => ev(() => {
      const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game, t = JSON.parse(window.render_game_to_text?.() || '{}');
      const i = g.renderer.info;
      return { tris: i.render.triangles, calls: i.render.calls, frameMs: g.frameAvg, geos: i.memory.geometries, texs: i.memory.textures, photo: H.photoStats(), lod: g.creatures.lodCounts() };
    });
    // 画像の取得が落ち着くまで待つ（読み込み中の種の数が 3 回続けて同じ、最大 60 秒）。落ち着く前の分布は写真風の割合が低く出る
    const settle = async () => {
      let last = -1, same = 0;
      for (let i = 0; i < 30 && same < 3; i++) {
        await page.waitForTimeout(2000);
        const p = await ev(() => { const s = window.__THREE_GAME_TEST_HOOKS__.photoStats(); return s.loading * 1000 + s.ready; });
        same = p === last ? same + 1 : 0; last = p;
      }
    };
    await settle();
    const dirs = 8;
    const sweep = async (n) => {
      const res = [];
      for (let k = 0; k < n; k++) {
        await ev((k) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.yaw = (k * Math.PI * 2) / 8; g.pitch = -0.15; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); }, k);
        await page.waitForTimeout(900);
        const s = await sample(), f = await frameStats();
        res.push({ s, f });
      }
      return res;
    };
    // 現状（しきい値そのまま）
    let base;
    if (TELE > 0) {
      // 潜水地点の周り（半径 R m）のあちこちへ移して見る。止まって見るだけだと遠い個体ばかりで、実際に泳ぎ回った時の近さを表さない
      base = [];
      const home = await ev(() => { const c = window.__THREE_GAME_TEST_HOOKS__.game.camera.position; return { x: c.x, y: c.y, z: c.z }; });
      let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let k = 0; k < TELE; k++) {
        const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 45;
        await ev((o) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.position.set(o.x, o.y, o.z); g.terrain.prime(o.x, o.z, 80); g.yaw = o.yaw; g.pitch = -0.1; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); }, { x: home.x + Math.cos(ang) * rr, y: home.y, z: home.z + Math.sin(ang) * rr, yaw: rnd() * Math.PI * 2 });
        await page.waitForTimeout(1500);
        base.push({ s: await sample(), f: await frameStats() });
      }
    } else base = await sweep(dirs);
    const baseL0 = await ev(() => window.__THREE_GAME_TEST_HOOKS__.lod.l0);
    // しきい値を変えて測る
    const variants = {};
    for (const l0 of L0S) {
      await ev((l0) => { window.__THREE_GAME_TEST_HOOKS__.lod.l0 = l0; }, l0);
      await settle();
      variants[l0] = await sweep(dirs);
      await page.waitForTimeout(500);
    }
    await ev((l0) => { window.__THREE_GAME_TEST_HOOKS__.lod.l0 = l0; }, baseL0);
    all[area] = { base, variants, errors, ps: await ev(() => window.__THREE_GAME_TEST_HOOKS__.photoStats()) };
    console.log('done', area, 'errors', errors.length);
    await page.close();
  }
  await browser.close(); server.close();
  fs.writeFileSync(OUT || path.join(process.env.TMPDIR || '/tmp', 'lod-dist.json'), JSON.stringify(all));
})().catch((e) => { console.error(e); process.exit(1); });
