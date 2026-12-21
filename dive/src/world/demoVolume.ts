// 検査用の立体区画（?sdfdemo=1）。サンゴ礁の西寄りの一角（x −40〜40、z 200〜280）に、岩のアーチ（下をくぐれる）と庇を 1 つずつ置く。
// 範囲の縁では形が消えて、距離場が高さ場（y − 自然な海底）と一致する＝継ぎ目が出ない。移植の本番では、エリアごとの区画がこの形で登録される。
import { AREA_PLACE_BY_ID } from './areaPlace';
import { registerAreaHeight } from './areaHeight';
import { heightAtBase } from './layout';
import { smin } from './sdfMath';
import { registerPatch, type Sdf } from './volumes';

export const DEMO = { x0: -40, x1: 40, z0: 200, z1: 280, cx: 0, cz: 240 };

const box = (px: number, py: number, pz: number, hx: number, hy: number, hz: number, r: number) => {
  const qx = Math.abs(px) - hx + r, qy = Math.abs(py) - hy + r, qz = Math.abs(pz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

export function registerDemoVolume(): void {
  const h0 = heightAtBase(DEMO.cx, DEMO.cz);
  /** 縁（40 m 手前）から内側へ 0→1。縁では形を消す */
  const mask = (x: number, z: number) => {
    const e = Math.min(x - DEMO.x0, DEMO.x1 - x, z - DEMO.z0, DEMO.z1 - z);
    const t = Math.min(1, Math.max(0, e / 18));
    return t * t * (3 - 2 * t);
  };
  // アーチ：脚 2 本（x=±5、幅 3 m）＋まぐさ（高さ h0+3.2〜h0+6）。くぐれる隙間は幅 7 m・高さ約 3 m
  const arch = (x: number, y: number, z: number): number => {
    const px = x - DEMO.cx, pz = z - DEMO.cz, py = y - h0;
    const legs = Math.min(box(px - 5, py - 3, pz, 1.5, 4.5, 2.5, 0.6), box(px + 5, py - 3, pz, 1.5, 4.5, 2.5, 0.6));
    const lintel = box(px, py - 5.0, pz, 7.4, 1.4, 2.5, 0.8);
    return smin(legs, lintel, 1.0);
  };
  // 庇：岩の壁から横へ張り出す板（その下に潜れる）
  const ledge = (x: number, y: number, z: number): number => {
    const px = x - (DEMO.cx + 22), pz = z - (DEMO.cz - 14), py = y - h0;
    return box(px, py - 2.6, pz, 7, 0.7, 5, 0.5);
  };
  const shapes: Sdf = (x, y, z) => Math.min(arch(x, y, z), ledge(x, y, z));
  const sdf: Sdf = (x, y, z) => {
    const base = y - heightAtBase(x, z);
    const m = mask(x, z);
    if (m <= 0) return base;
    return Math.min(base, shapes(x, y, z) + (1 - m) * 12);
  };
  registerPatch({
    id: 'demo', x0: DEMO.x0, x1: DEMO.x1, z0: DEMO.z0, z1: DEMO.z1, yLo: h0 - 14, yHi: h0 + 14,
    sdf,
    top(x, z) {
      const b = heightAtBase(x, z);
      const m = mask(x, z);
      if (m <= 0) return b;
      // 上から見た面：形の上面（距離場を上から走査）。形の外は自然な海底
      let y = h0 + 12;
      const f = (yy: number) => shapes(x, yy, z) + (1 - m) * 12;
      if (f(y) <= 0) return y;
      for (; y > b; y -= 0.5) {
        if (f(y - 0.5) <= 0) { let lo = y - 0.5, hi = y; for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) hi = mid; else lo = mid; } return Math.max(b, (lo + hi) / 2); }
      }
      return b;
    },
  });
}

/** 検査用（?areademo=1）：サンゴ礁の箱に、ゆるい起伏の「lab の床」を差し込む。箱の中は lab の床、接続帯でなめらかに今の地形へ */
export function registerDemoAreaHeight(): void {
  const reef = AREA_PLACE_BY_ID.get('reef')!;
  registerAreaHeight(reef, (lx, lz) => -9 + 3 * Math.sin(lx * 0.09) * Math.cos(lz * 0.09));
}
