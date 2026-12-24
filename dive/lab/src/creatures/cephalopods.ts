// イカ（アオリイカ・ダイオウイカ）・コウイカ（コブシメ）・タコ（ミズダコ・ヒョウモンダコ）・コウモリダコ。
import * as THREE from 'three';
import { canvas, eyes, glass, grid, mat, mesh, mottle, smooth, tube, V, type Creature } from './common';

/** 色素胞の肌 */
function skin(base: string, dots: string[], n: number, r0: number, r1: number, extra?: (g: CanvasRenderingContext2D, r: () => number) => void, seed = 3) {
  return canvas(512, 512, (g, r) => { g.fillStyle = base; g.fillRect(0, 0, 512, 512); mottle(g, r, 512, 512, dots, n, r0, r1); extra?.(g, r); }, seed);
}
/** 腕の肌：下側（v＝0.75）に吸盤の列 */
function armTex(base: string, dots: string[], sucker: string, extra?: (g: CanvasRenderingContext2D, r: () => number) => void) {
  return canvas(512, 256, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 256);
    mottle(g, r, 512, 256, dots, 800, 1, 6);
    extra?.(g, r);
    // canvas の y は v の反対：v＝0.75 → y＝64
    g.fillStyle = sucker; g.fillRect(0, 46, 512, 36);
    for (let x = 4, i = 0; x < 512; i++) {
      const rr = 9 * (1 - (x / 512) * 0.75);
      for (const y of [55, 73]) { g.fillStyle = '#f1dccb'; g.beginPath(); g.arc(x + (y > 60 ? rr : 0), y, rr, 0, 6.29); g.fill(); g.fillStyle = 'rgba(120,60,50,0.55)'; g.beginPath(); g.arc(x + (y > 60 ? rr : 0), y, rr * 0.45, 0, 6.29); g.fill(); }
      x += rr * 2 + 1.5;
    }
  });
}

type SquidSpec = { ml: number; mw: number; mh: number; neck: number; fin: { from: number; to: number; w: number; arrow: boolean; wave: number }; arm: number; armR: number; tent: number; eye: number; iris: string; pupil: 'round' | 'w'; skin: THREE.Texture; arms: THREE.Texture; spread: number; flat?: number };
/** 胴（先端 −Z）→首→腕（+Z）。全長がおよそ 1 になるように指定する */
function decapod(q: SquidSpec): Creature {
  const group = new THREE.Group();
  const skinM = mat({ map: q.skin, roughness: 0.3 }), armM = mat({ map: q.arms, roughness: 0.35 });
  const total = q.ml + q.neck + Math.max(q.arm, q.tent * 0.85), zTip = -total / 2, zCol = zTip + q.ml, zHead = zCol + q.neck;
  const prof = (s: number) => (q.flat ? Math.sqrt(1 - Math.max(0, 1 - s / 0.5) ** 2) : Math.min(1, (s / 0.62) ** 0.62)) * (1 - 0.16 * smooth(0.82, 1, s)) + 0.02; // s 0＝先端
  const mantle = tube(48, 36, (s, o) => o.set(0, 0, zTip + q.ml * s), (s) => [q.mw * prof(s), q.mh * prof(s)]);
  mesh(mantle, skinM, group);
  mesh(tube(16, 28, (s, o) => o.set(0, -q.mh * 0.04, zCol - 0.03 + (q.neck + 0.035) * s), (s) => { const k = 0.72 + 0.16 * Math.sin(Math.PI * s) - 0.12 * s; return [q.mw * k, q.mh * k * (q.flat ? 1.1 : 1)]; }), skinM, group);
  eyes(group, q.eye, q.mw * 0.66, q.mh * 0.12, zCol + q.neck * 0.55, q.iris, q.pupil);
  // 漏斗
  mesh(tube(10, 12, (s, o) => o.set(0, -q.mh * (0.7 - 0.12 * s), zCol - 0.02 + 0.09 * s), (s) => q.mw * 0.2 * (1 - 0.45 * s)), skinM, group);
  // ひれ：胴の横の膜。根元は胴に沿い、縁が波打つ
  const F = q.fin, finGeo = [1, -1].map((side) => {
    const f = (t: number, speed: number) => (u: number, v: number, o: THREE.Vector3) => {
      const s = F.from + (F.to - F.from) * u;
      const wid = F.arrow ? F.w * Math.max(0, u < 0.6 ? u / 0.6 : 1 - (u - 0.6) / 0.4) : F.w * Math.sin(Math.PI * (0.04 + 0.92 * u)) ** 0.6;
      const wv = Math.sin(u * F.wave - t * (3 + speed * 4)) * v * v * wid * 0.32 + Math.sin(t * 1.7) * v * wid * 0.08;
      o.set(side * (q.mw * prof(s) * 0.9 + wid * v), wv - q.mh * 0.05, zTip + q.ml * s);
    };
    const g = grid(48, 6, f(0, 0));
    mesh(g, F.arrow ? skinM : glass({ map: q.skin, opacity: 0.8 }), group, 2);
    return { g, f };
  });
  // 腕：先に向かって細く、少し広がる。0〜7＝腕、8・9＝触腕（先にふくらみ）
  const arms: { g: ReturnType<typeof tube>; path: (t: number) => (s: number, o: THREE.Vector3) => void }[] = [];
  const addArm = (ang: number, len: number, r: number, club: boolean, spread: number, ph: number) => {
    const bx = Math.cos(ang), by = Math.sin(ang);
    const path = (t: number) => (s: number, o: THREE.Vector3) => {
      const sp = q.mw * 0.42 + spread * len * s ** 1.6, sway = Math.sin(t * 1.4 + ph + s * 4) * 0.022 * s;
      o.set(bx * sp + sway, by * sp * (q.flat ? 0.6 : 0.85) - q.mh * 0.08 - len * 0.1 * s * s + sway * 0.6, zHead - 0.012 + len * s);
    };
    const g = tube(30, 10, path(0), (s) => (club ? r * (0.5 + 1.3 * smooth(0.74, 0.84, s) * (1 - smooth(0.9, 1, s))) * (1 - 0.7 * smooth(0.93, 1, s)) : r * (1 - 0.92 * s)));
    mesh(g, armM, group); arms.push({ g, path });
  };
  for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + ((i + 0.5) / 8) * Math.PI * 2; addArm(a, q.arm * (0.82 + 0.18 * (1 - Math.abs(Math.cos(a / 2 + 0.4)))), q.armR, false, q.spread * (0.6 + 0.4 * ((i * 3) % 4) / 3), i * 1.7); }
  for (const i of [0, 1]) addArm(i ? Math.PI - 0.25 : 0.25, q.tent, q.armR * 0.75, true, q.spread * 0.8, i * 2.6);
  return {
    group,
    update(t, speed) {
      for (const f of finGeo) f.g.set(f.f(t, speed));
      for (const a of arms) a.g.move(a.path(t));
      mantle.move((s, o) => o.set(0, 0, zTip + q.ml * s));
      group.position.y = Math.sin(t * 1.3) * 0.006;
    },
  };
}

export const bigfinSquid = () => decapod({
  ml: 0.56, mw: 0.095, mh: 0.085, neck: 0.11, fin: { from: 0.04, to: 0.94, w: 0.095, arrow: false, wave: 14 },
  arm: 0.24, armR: 0.024, tent: 0.33, eye: 0.047, iris: '#8fd8a0', pupil: 'round', spread: 0.14,
  skin: skin('#bfa99a', ['rgba(140,70,56,0.8)', 'rgba(176,104,76,0.7)', 'rgba(240,232,214,0.85)', 'rgba(110,60,74,0.6)'], 3200, 1, 6),
  arms: armTex('#c2ada0', ['rgba(150,86,70,0.6)', 'rgba(255,250,235,0.7)'], '#cfbfb4'),
});
export const giantSquid = () => decapod({
  ml: 0.3, mw: 0.044, mh: 0.042, neck: 0.075, fin: { from: 0.02, to: 0.3, w: 0.062, arrow: true, wave: 5 },
  arm: 0.25, armR: 0.018, tent: 0.66, eye: 0.028, iris: '#c9c2a0', pupil: 'round', spread: 0.2,
  skin: skin('#a5443a', ['rgba(100,24,30,0.7)', 'rgba(190,90,70,0.6)', 'rgba(230,170,140,0.45)'], 2400, 1, 6),
  arms: armTex('#a84a40', ['rgba(100,24,30,0.6)', 'rgba(230,170,140,0.4)'], '#c58a78'),
});
export const cuttlefish = () => decapod({
  ml: 0.64, mw: 0.175, mh: 0.11, neck: 0.14, fin: { from: 0.04, to: 0.98, w: 0.07, arrow: false, wave: 26 },
  arm: 0.22, armR: 0.042, tent: 0.2, eye: 0.055, iris: '#d8c060', pupil: 'w', spread: 0.02, flat: 1,
  skin: skin('#8a6a48', ['rgba(60,36,20,0.7)', 'rgba(170,140,100,0.65)', 'rgba(232,220,190,0.8)', 'rgba(96,70,44,0.7)'], 1500, 2, 13, (g, r) => {
    g.lineCap = 'round';
    for (let i = 0; i < 90; i++) { g.strokeStyle = 'rgba(236,226,200,0.7)'; g.lineWidth = 2 + r() * 5; const x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 12, y + 14 + r() * 26); g.stroke(); }
  }),
  arms: armTex('#8f7050', ['rgba(60,36,20,0.7)', 'rgba(232,220,190,0.7)'], '#a98c6c'),
});

type OctoSpec = { base: string; dots: string[]; sucker: string; mantle: [number, number, number]; armLen: number; armR: number; iris: string; ring?: boolean };
/** タコ：床に腕を広げて立つ。胴の袋は頭の後ろ上にふくらむ */
function octopusOf(q: OctoSpec): Creature {
  const group = new THREE.Group();
  const rings = q.ring ? (g: CanvasRenderingContext2D, r: () => number) => {
    for (let y = 0; y < g.canvas.height; y += 62) for (let x = 0; x < 512; x += 66) {
      const px = x + ((y / 62) % 2) * 33 + (r() - 0.5) * 18, py = y + (r() - 0.5) * 16, rr = 11 + r() * 8;
      g.fillStyle = 'rgba(70,40,20,0.75)'; g.beginPath(); g.ellipse(px, py, rr * 1.5, rr * 1.25, 0, 0, 6.29); g.fill();
      g.strokeStyle = '#1e7cff'; g.lineWidth = 5.5; g.beginPath(); g.ellipse(px, py, rr, rr * 0.8, r() * 3, 0.15, 6.1); g.stroke();
      g.strokeStyle = '#8fd4ff'; g.lineWidth = 1.8; g.stroke();
    }
  } : undefined;
  const skinM = mat({ map: skin(q.base, q.dots, 1800, 2, 9, rings), roughness: 0.45 });
  const armM = mat({ map: armTex(q.base, q.dots, q.sucker, rings), roughness: 0.45 });
  const [ml, mw, mh] = q.mantle, H = 0.14, floor = -0.02;
  const lump = (s: number, k: number) => 1 + 0.05 * Math.sin(s * 37 + k) * Math.sin(s * 23);
  // 胴（袋）：頭から後ろ上へ
  const mantlePath = (t: number) => (s: number, o: THREE.Vector3) => o.set(0, floor + H + 0.02 + Math.sin(s * 1.9) * ml * 0.42 + Math.sin(t * 1.2) * 0.008 * s, 0.02 - s * ml * 0.85);
  const mantle = tube(30, 30, mantlePath(0), (s) => {
    const k = s < 0.55 ? 0.62 + 0.38 * smooth(0.05, 0.55, s) : Math.sqrt(Math.max(0, 1 - ((s - 0.55) / 0.45) ** 2));
    return [mw * k * lump(s, 1), mh * k * lump(s, 4)];
  });
  mesh(mantle, skinM, group);
  mesh(tube(14, 26, (s, o) => o.set(0, floor + 0.04 + s * 0.12, 0.05 - s * 0.03), (s) => mw * (0.78 - 0.14 * s) * (s > 0.96 ? 0.5 : 1)), skinM, group);
  // 目：頭の上にこぶのように出る
  for (const s of [1, -1]) mesh(new THREE.SphereGeometry(mw * 0.3, 16, 12).translate(s * mw * 0.48, floor + H + 0.035, 0.055), skinM, group);
  eyes(group, mw * 0.2, mw * 0.66, floor + H + 0.042, 0.068, q.iris, 'bar', 0.6);
  // 漏斗
  mesh(tube(10, 12, (s, o) => o.set(mw * 0.55 + 0.05 * s, floor + H * 0.6, -0.04 + 0.02 * s), (s) => mw * 0.16 * (1 - 0.3 * s)), skinM, group);
  // 腕 8 本
  const angs = Array.from({ length: 8 }, (_, i) => ((i + 0.5) / 8) * Math.PI * 2 + 0.1 * Math.sin(i * 5));
  const armPath = (i: number, t: number) => (s: number, o: THREE.Vector3) => {
    const a = angs[i], len = q.armLen * (0.88 + 0.12 * Math.sin(i * 2.7)), dirC = i % 2 ? 1 : -1, c = 3.6 + Math.sin(t * 0.7 + i * 2) * 0.9;
    // 進む向きを s とともに曲げながら足し合わせる：根元はゆるい S 字、先は渦巻き
    let x = 0, z = 0; const n = 24, ds = s / n;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) * ds, an = a + Math.sin(u * 7 + i * 1.9 + t * 0.5) * 0.3 * u + dirC * c * smooth(0.55, 1, u) ** 2;
      x += Math.sin(an) * len * ds; z += Math.cos(an) * len * ds;
    }
    const y = floor + 0.085 * (1 - smooth(0, 0.3, s)) + q.armR * (1 - s) * 0.9 + 0.004 + Math.max(0, Math.sin(t * 0.9 + i * 1.3 + s * 5)) * 0.03 * s;
    o.set(x + Math.sin(a) * 0.02, y, z + Math.cos(a) * 0.02);
  };
  const arms = angs.map((_, i) => { const g = tube(54, 14, armPath(i, 0), (s) => q.armR * (1 - 0.93 * s ** 0.85) * lump(s, i)); mesh(g, armM, group); return g; });
  // 腕の付け根の膜（傘膜）
  const a1 = new THREE.Vector3(), a2 = new THREE.Vector3();
  const webF = (i: number, t: number) => (u: number, v: number, o: THREE.Vector3) => {
    const s = 0.02 + v * 0.3; armPath(i, t)(s, a1); armPath((i + 1) % 8, t)(s, a2);
    const sag = Math.sin(Math.PI * u); o.lerpVectors(a1, a2, u); o.x *= 1 - 0.16 * sag * v; o.z *= 1 - 0.16 * sag * v; o.y += sag * 0.012 * (1 - v);
  };
  const webs = angs.map((_, i) => { const g = grid(8, 8, webF(i, 0)); mesh(g, skinM, group); return g; });
  return {
    group,
    update(t) {
      mantle.move(mantlePath(t));
      arms.forEach((g, i) => g.move(armPath(i, t)));
      webs.forEach((g, i) => g.set(webF(i, t)));
    },
  };
}
export const giantOctopus = () => octopusOf({ base: '#a8492c', dots: ['rgba(110,36,20,0.75)', 'rgba(204,110,70,0.65)', 'rgba(236,190,160,0.45)'], sucker: '#d9a692', mantle: [0.34, 0.13, 0.12], armLen: 0.66, armR: 0.048, iris: '#c8a050' });
export const blueRinged = () => octopusOf({ base: '#d8ad4e', dots: ['rgba(150,100,40,0.6)', 'rgba(240,214,140,0.6)'], sucker: '#e8d2a0', mantle: [0.3, 0.11, 0.11], armLen: 0.56, armR: 0.042, iris: '#6a4a20', ring: true });

/** コウモリダコ：黒赤の体、青い大きな目、耳のようなひれ、腕を結ぶ傘膜とトゲのような触毛 */
export function vampireSquid(): Creature {
  const group = new THREE.Group();
  const tex = skin('#4a0f14', ['rgba(20,2,6,0.7)', 'rgba(110,30,30,0.6)', 'rgba(150,60,50,0.3)'], 1600, 2, 9);
  const skinM = mat({ map: tex, roughness: 0.4 });
  const zN = -0.02;
  mesh(tube(36, 32, (s, o) => o.set(0, 0, -0.42 + s * 0.46), (s) => { const k = Math.min(1, (s / 0.6) ** 0.55) * (1 - 0.12 * smooth(0.7, 1, s)) + 0.02; return [0.15 * k, 0.14 * k]; }), skinM, group);
  eyes(group, 0.052, 0.116, 0.04, zN, '#4a9cff');
  // 発光器（目の後ろの白い点と、胴の先の 2 点）
  const lure = new THREE.MeshBasicMaterial({ color: 0x8fdcff });
  for (const s of [1, -1]) for (const [x, y, z, r] of [[0.09, 0.11, -0.2, 0.014], [0.05, 0.02, -0.405, 0.008]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), lure); m.position.set(s * x, y, z); group.add(m); }
  // 耳のようなひれ
  const ears = [1, -1].map((side) => {
    const g = new THREE.Group(); g.position.set(side * 0.1, 0.07, -0.25);
    const m = mesh(grid(14, 10, (u, v, o) => { const a = v * Math.PI * 2, w = 0.06 * Math.sin(Math.PI * (0.12 + 0.83 * u)); o.set(u * 0.17, Math.sin(a) * 0.012 * (1 - u), Math.cos(a) * w - u * 0.04); }), skinM, g);
    m.scale.x = side; group.add(g); return { g, side };
  });
  // 腕と傘膜
  const N = 8, L = 0.42;
  const armPath = (i: number, t: number) => (s: number, o: THREE.Vector3) => {
    const a = ((i + 0.5) / N) * Math.PI * 2, open = 0.55 + 0.45 * Math.sin(t * 1.5);
    const r = 0.11 + s * (0.1 + 0.16 * open) - s * s * 0.1 * (1 - open);
    o.set(Math.cos(a) * r, Math.sin(a) * r - 0.04 * s, zN + 0.02 + L * s * (1 - 0.12 * open * s));
  };
  const arms = Array.from({ length: N }, (_, i) => { const g = tube(30, 8, armPath(i, 0), (s) => 0.022 * (1 - 0.85 * s)); mesh(g, skinM, group); return g; });
  const a1 = new THREE.Vector3(), a2 = new THREE.Vector3();
  const webF = (i: number, t: number) => (u: number, v: number, o: THREE.Vector3) => {
    const edge = 0.82 - 0.2 * Math.sin(Math.PI * u), s = v * edge;
    armPath(i, t)(s, a1); armPath((i + 1) % N, t)(s, a2); o.lerpVectors(a1, a2, u);
    const k = 1 + 0.1 * Math.sin(Math.PI * u) * v; o.x *= k; o.y *= k;
  };
  const webs = Array.from({ length: N }, (_, i) => { const g = grid(10, 14, webF(i, 0)); mesh(g, mat({ map: tex, roughness: 0.5 }), group); return g; });
  const cone = new THREE.ConeGeometry(0.0065, 0.05, 5).translate(0, 0.025, 0), pale = mat({ color: '#c9877a' });
  const cirri: { m: THREE.Mesh; i: number; s: number }[] = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < 7; k++) { const m = mesh(cone, pale, group); cirri.push({ m, i, s: 0.3 + k * 0.1 }); }
  const q = new THREE.Vector3(), inward = new THREE.Vector3(), up = V(0, 1, 0);
  const update = (t: number) => {
    arms.forEach((g, i) => g.move(armPath(i, t)));
    webs.forEach((g, i) => g.set(webF(i, t)));
    for (const c of cirri) { armPath(c.i, t)(c.s, q); c.m.position.copy(q); inward.set(-q.x, -q.y, 0.25 * Math.hypot(q.x, q.y)).normalize(); c.m.quaternion.setFromUnitVectors(up, inward); }
    for (const e of ears) e.g.rotation.z = e.side * (0.25 + Math.sin(t * 2.4) * 0.45);
  };
  update(0);
  return { group, update };
}
