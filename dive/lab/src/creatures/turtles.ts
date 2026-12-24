// ウミガメ 3 種。甲（上から見た形を回した面）・腹甲・首と頭・ひれ 4 枚。前ひれで羽ばたいて進む。
import * as THREE from 'three';
import { canvas, eyes, grid, mat, mesh, mottle, smooth, tube, V, type Creature } from './common';

type Kind = 'loggerhead' | 'green' | 'leatherback';
const P = {
  // W＝甲の半分の幅、front/back＝甲の前後、H＝背の高さ、head＝[太さ, 長さ]、flip＝前ひれの長さ
  loggerhead: { W: 0.27, front: 0.27, back: -0.34, H: 0.14, head: [0.085, 0.2], flip: 0.4, hind: 0.19, skin: ['#8a4a22', '#e8cf98'], belly: '#d8bc78' },
  green: { W: 0.27, front: 0.27, back: -0.35, H: 0.13, head: [0.062, 0.17], flip: 0.43, hind: 0.19, skin: ['#4a4a2a', '#d9d2a4'], belly: '#e2d9a8' },
  leatherback: { W: 0.23, front: 0.3, back: -0.45, H: 0.14, head: [0.085, 0.17], flip: 0.6, hind: 0.2, skin: ['#14171c', '#7f8890'], belly: '#7d8288' },
} as const;

function shellTex(kind: Kind) {
  return canvas(512, 768, (g, r) => {
    const W = 512, H = 768;
    if (kind === 'leatherback') {
      g.fillStyle = '#181b22'; g.fillRect(0, 0, W, H);
      mottle(g, r, W, H, ['#20242d', '#101218'], 900, 3, 14);
      mottle(g, r, W, H, ['rgba(220,228,236,0.75)', 'rgba(190,200,215,0.55)'], 420, 2, 8);
      return;
    }
    const green = kind === 'green';
    g.fillStyle = green ? '#4e4a26' : '#7e3c1c'; g.fillRect(0, 0, W, H);
    // 鱗板：中央の列（椎甲板）・左右の肋甲板・縁の縁甲板
    const cx = W / 2, plates: [number, number][][] = [];
    const nv = 5, y0 = 70, y1 = 690, vw = green ? 74 : 68;
    for (let i = 0; i < nv; i++) {
      const a = y0 + ((y1 - y0) * i) / nv, b = y0 + ((y1 - y0) * (i + 1)) / nv, m = (a + b) / 2;
      plates.push([[cx - vw * 0.7, a], [cx + vw * 0.7, a], [cx + vw, m], [cx + vw * 0.7, b], [cx - vw * 0.7, b], [cx - vw, m]]);
    }
    const nc = green ? 4 : 5, c0 = green ? 110 : 80, c1 = 660;
    for (const s of [1, -1]) for (let i = 0; i < nc; i++) {
      const a = c0 + ((c1 - c0) * i) / nc, b = c0 + ((c1 - c0) * (i + 1)) / nc;
      const out = (y: number) => cx + s * 205 * Math.sqrt(Math.max(0.15, 1 - ((y - 384) / 390) ** 2));
      plates.push([[cx + s * vw * 0.85, a + 8], [out(a), a - 8], [out((a + b) / 2) + s * 6, (a + b) / 2], [out(b), b + 8], [cx + s * vw * 0.85, b + 8]]);
    }
    for (const pl of plates) {
      g.save(); g.beginPath(); pl.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
      const mx = pl.reduce((a, p) => a + p[0], 0) / pl.length, my = pl.reduce((a, p) => a + p[1], 0) / pl.length + 30;
      if (green) { // 放射状の筋
        for (let k = 0; k < 90; k++) {
          const an = r() * 6.29, len = 30 + r() * 100;
          g.strokeStyle = ['rgba(196,160,74,0.55)', 'rgba(30,30,14,0.55)', 'rgba(150,104,40,0.5)'][(r() * 3) | 0]; g.lineWidth = 2 + r() * 6;
          g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + Math.cos(an) * len, my + Math.sin(an) * len); g.stroke();
        }
      } else {
        for (let k = 0; k < 40; k++) { g.fillStyle = ['rgba(60,20,8,0.45)', 'rgba(184,98,40,0.45)', 'rgba(132,66,30,0.5)'][(r() * 3) | 0]; g.beginPath(); g.arc(mx + (r() - 0.5) * 130, my - 30 + (r() - 0.5) * 140, 4 + r() * 18, 0, 6.29); g.fill(); }
      }
      g.restore();
      g.strokeStyle = green ? '#a89a5c' : '#d29a5c'; g.lineWidth = 3.5;
      g.beginPath(); pl.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
    }
    // 縁甲板
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(cx, 384, 212, 340, 0, 0, 6.29); g.stroke();
    for (let k = 0; k < 24; k++) {
      const an = (k / 24) * 6.283 + 0.13;
      g.beginPath(); g.moveTo(cx + Math.cos(an) * 212, 384 + Math.sin(an) * 340); g.lineTo(cx + Math.cos(an) * 290, 384 + Math.sin(an) * 440); g.stroke();
    }
    mottle(g, r, W, H, ['rgba(20,14,6,0.25)', 'rgba(220,200,150,0.12)'], 700, 1, 4);
  });
}
/** 頭とひれの鱗：暗い大きな鱗と、明るい目地 */
function skinTex(kind: Kind) {
  const [dark, light] = P[kind].skin;
  return canvas(512, 256, (g, r) => {
    if (kind === 'leatherback') {
      g.fillStyle = dark; g.fillRect(0, 0, 512, 256);
      mottle(g, r, 512, 256, ['rgba(200,208,220,0.6)'], 160, 2, 7);
      return;
    }
    g.fillStyle = light; g.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 30) for (let x = 0; x < 512; x += 34) {
      const px = x + ((y / 30) % 2) * 17 + (r() - 0.5) * 8, py = y + (r() - 0.5) * 8;
      for (const ox of [-512, 0, 512]) {
        g.fillStyle = dark; g.beginPath();
        for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283, rr = 15.5 + ((k * 7 + x + y) % 5) - 2; g.lineTo(px + ox + Math.cos(a) * rr, py + Math.sin(a) * rr); }
        g.fill();
      }
    }
    mottle(g, r, 512, 256, ['rgba(0,0,0,0.25)', 'rgba(255,230,180,0.18)'], 500, 1, 5);
  });
}

export function turtle(kind: Kind): Creature {
  const p = P[kind], group = new THREE.Group(), leather = kind === 'leatherback';
  const shellM = mat({ map: shellTex(kind), roughness: leather ? 0.3 : 0.5 }), bellyM = mat({ color: p.belly }), skinM = mat({ map: skinTex(kind) });
  const mid = (p.front + p.back) / 2, half = (p.front - p.back) / 2;
  // 甲の輪郭：a＝0 が前。後ろはすぼまる
  const outline = (a: number): [number, number] => {
    const c = Math.cos(a), s = Math.sin(a), back = Math.max(0, -c);
    const w = p.W * (1 - (leather ? 0.55 : 0.3) * back ** 2);
    return [w * Math.sign(s) * Math.abs(s) ** 0.85, mid + half * Math.sign(c) * Math.abs(c) ** (leather ? 0.95 : 0.85)];
  };
  const dome = (v: number, x: number) => {
    let h = p.H * Math.max(0, 1 - v ** 2.2) ** 0.62;
    if (leather) { const q = x / p.W; let ridge = 0; for (const k of [0, 0.38, -0.38, 0.72, -0.72]) ridge = Math.max(ridge, Math.max(0, 1 - Math.abs(q - k * (1 - 0.1 * v)) / 0.09)); h += ridge * 0.012 * (1 - v ** 6); }
    return h;
  };
  const uvTop = (_u: number, _v: number, q: THREE.Vector3): [number, number] => [q.x / (2 * p.W) + 0.5, (q.z - p.back) / (p.front - p.back)];
  mesh(grid(72, 20, (u, v, o) => { const [x, z] = outline(u * Math.PI * 2); const xx = x * v, zz = mid + (z - mid) * v; o.set(xx, dome(v, xx), zz); }, uvTop), shellM, group);
  mesh(grid(72, 8, (u, v, o) => { const [x, z] = outline(u * Math.PI * 2); o.set(x * v, -p.H * 0.45 * Math.max(0, 1 - v ** 3) ** 0.5, mid + (z - mid) * v); }, undefined, true), bellyM, group);
  // 首と頭（1 本の管）。くちばしの先は少し下がる
  const [hr, hl] = p.head, z0 = p.front - 0.06, z1 = p.front + hl;
  const headRad = (s: number): [number, number] => {
    const w = s < 0.45 ? 0.78 + 0.22 * smooth(0.2, 0.55, s) : 1 - 0.8 * smooth(0.6, 1, s) ** 2;
    const tip = s > 0.985 ? 0.25 : 1;
    return [hr * w * tip, hr * w * 0.82 * tip];
  };
  const head = new THREE.Group(); group.add(head);
  mesh(tube(32, 24, (s, o) => o.set(0, -0.012 + 0.02 * smooth(0, 0.6, s) - 0.028 * smooth(0.82, 1, s), z0 + (z1 - z0) * s), headRad), skinM, head);
  // くちばし（口の線）
  const beak = mat({ color: leather ? '#4a4f55' : '#b79b5e', roughness: 0.3 });
  for (const s of [1, -1]) mesh(tube(16, 6, (t, o) => { const k = 0.68 + 0.31 * t, r = headRad(k)[0]; o.set(s * r * 0.9 * (1 - t ** 4 * 0.9), -0.012 + 0.02 - 0.028 * smooth(0.82, 1, k) - hr * 0.3 * (1 - t * 0.6), z0 + (z1 - z0) * k); }, () => hr * 0.07), beak, head);
  eyes(head, hr * 0.2, hr * 0.76, 0.03 + (leather ? 0 : 0.005), z0 + (z1 - z0) * 0.76, '#2c1c10', 'round', 0.5);
  // 尾
  mesh(tube(12, 10, (s, o) => o.set(0, -p.H * 0.2, p.back + 0.03 - s * 0.09), (s) => 0.028 * (1 - s * 0.85)), skinM, group);
  // ひれ：付け根を原点に、外（+X）へ伸びる薄い板。前ひれは長い鎌の形、後ろひれは短い櫂
  const flipper = (len: number, chord: number, front: boolean) => grid(24, 12, (u, v, o) => {
    const a = v * Math.PI * 2, c = Math.cos(a), t = Math.sin(a);
    const w = chord * (front ? (0.55 + 0.45 * smooth(0, 0.28, u)) * (1 - u ** 2.4) ** 0.8 + 0.04 * (1 - u) : (0.45 + 0.75 * smooth(0, 0.6, u)) * (1 - u ** 5) ** 0.6);
    const lead = front ? -len * 0.42 * u ** 2.2 : -len * 0.1 * u; // 先へ行くほど後ろへ
    o.set(len * u, t * (front ? 0.02 : 0.014) * (1 - u * 0.8), lead - w * 0.5 + c * w * 0.5);
  });
  const fins: { g: THREE.Group; s: number; front: boolean }[] = [];
  for (const s of [1, -1]) for (const front of [true, false]) {
    const g = new THREE.Group();
    g.position.set(s * p.W * (front ? 0.62 : 0.55), -p.H * 0.18, front ? p.front - 0.09 : p.back + 0.13);
    const m = mesh(flipper(front ? p.flip : p.hind, front ? 0.13 : 0.1, front), leather ? mat({ map: skinTex(kind), roughness: 0.35 }) : skinM, g);
    m.scale.x = s;
    group.add(g); fins.push({ g, s, front });
  }
  return {
    group,
    update(t, speed) {
      const w = 1.1 + speed * 1.4, amp = 0.25 + speed * 0.2;
      for (const f of fins) {
        const ph = t * w * 1.6;
        if (f.front) f.g.rotation.set(Math.cos(ph) * amp * 0.55, f.s * (0.22 + Math.sin(ph) * 0.18), f.s * (Math.sin(ph) * amp - 0.12), 'YZX');
        else f.g.rotation.set(Math.sin(ph + 1) * 0.12, f.s * (0.95 + Math.sin(ph + 1.5) * 0.12), f.s * -0.08, 'YZX');
      }
      head.position.y = Math.sin(t * w * 1.6) * 0.004;
      group.position.y = -Math.sin(t * w * 1.6) * 0.008;
      void V;
    },
  };
}
