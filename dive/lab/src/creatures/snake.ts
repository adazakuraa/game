// エラブウミヘビ：青灰の地に黒い帯。体を横にくねらせて泳ぎ、尾は縦に平たい櫂。
import * as THREE from 'three';
import { canvas, eyes, mat, mesh, mottle, smooth, tube, type Creature } from './common';

export function seaSnake(): Creature {
  const group = new THREE.Group();
  const tex = canvas(2048, 256, (g, r) => {
    const W = 2048;
    g.fillStyle = '#8fb0c2'; g.fillRect(0, 0, W, 256);
    g.fillStyle = '#d8d0a8'; g.fillRect(0, 160, W, 64); // 腹は黄みがかった色（v＝0.75 → y＝64 の反対側は背）
    g.fillStyle = '#8fb0c2'; g.fillRect(0, 160, W, 64);
    g.fillStyle = '#dcd4b0'; g.fillRect(0, 34, W, 60);
    // 黒い帯（頭の後ろから尾まで）
    g.fillStyle = '#10141c';
    for (let x = 70; x < W - 180; x += 56) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 25, 0); g.lineTo(x + 28, 256); g.lineTo(x - 3, 256); g.fill(); }
    g.fillRect(W - 130, 0, 40, 256); g.fillRect(W - 40, 0, 40, 256);
    // 頭：上は黒く、鼻先と口のまわりは黄色（x＝W が頭）
    g.fillStyle = '#e4c850'; g.fillRect(W - 90, 0, 90, 256);
    g.fillStyle = '#10141c'; g.fillRect(W - 70, 132, 46, 124); g.fillRect(W - 70, 0, 46, 28);
    // 鱗
    g.strokeStyle = 'rgba(30,40,50,0.22)'; g.lineWidth = 1;
    for (let y = 0; y < 256; y += 8) for (let x = (y % 16) / 2; x < W; x += 9) { g.beginPath(); g.arc(x, y, 5, -1.2, 1.2); g.stroke(); }
    mottle(g, r, W, 256, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.08)'], 2000, 1, 3);
  }, 5);
  const m = mat({ map: tex, roughness: 0.3 });
  // s＝0 が尾の先、1 が鼻先
  const rad = (s: number): [number, number] => {
    const body = 0.026 * Math.min(1, 0.45 + 0.55 * smooth(0.05, 0.45, s)) * (1 - 0.3 * smooth(0.72, 0.9, s));
    const headK = smooth(0.91, 0.955, s), end = s > 0.975 ? Math.sqrt(Math.max(0.04, 1 - ((s - 0.975) / 0.026) ** 2)) : 1;
    let rx = (body * (1 - headK) + 0.024 * headK) * end, ry = (body * (1 - headK) + 0.019 * headK) * end;
    const paddle = 1 - smooth(0.06, 0.16, s); // 尾：縦に広く横に薄い
    rx *= 1 - 0.75 * paddle; ry = ry * (1 - paddle) + 0.032 * paddle * Math.sin(Math.PI * Math.min(0.92, 0.08 + s * 7));
    return [Math.max(0.0015, rx), Math.max(0.0015, ry)];
  };
  const path = (t: number, speed: number) => (s: number, o: THREE.Vector3) => {
    const amp = 0.085 * (1 - 0.75 * smooth(0.6, 1, s)) * (0.6 + 0.4 * speed);
    o.set(Math.sin(s * 11 + t * (2.2 + speed * 2.5)) * amp, Math.sin(s * 4 + t * 0.8) * 0.01, -0.5 + s);
  };
  const body = tube(200, 24, path(0, 1), rad);
  mesh(body, m, group);
  const head = new THREE.Group(); group.add(head);
  eyes(head, 0.0062, 0.019, 0.006, 0, '#20160c');
  const tongue = mat({ color: '#2a1a20' }), tg = new THREE.Group(); head.add(tg);
  for (const s of [1, -1]) { const c = mesh(new THREE.CylinderGeometry(0.0006, 0.001, 0.022, 4).rotateX(Math.PI / 2), tongue, tg); c.position.set(s * 0.003, -0.006, 0.048); c.rotation.y = s * 0.25; }
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    group,
    update(t, speed) {
      const p = path(t, speed);
      body.move(p); p(0.955, a); p(0.93, b);
      head.position.copy(a); head.rotation.y = Math.atan2(a.x - b.x, a.z - b.z);
      tg.visible = Math.sin(t * 1.1) > 0.8;
    },
  };
}
