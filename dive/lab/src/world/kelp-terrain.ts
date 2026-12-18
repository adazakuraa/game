// 海藻の森の地形：「弱めの岩礁」。岩礁（rocky-terrain.ts）と同じ作り（ボロノイの岩塊＋転石＋砂の溜まり）だが、
// 段差を小さく、割れ目を浅く、穴・アーチ・張り出しは無し。砂の溜まりを広めにとる。
// 写真（ref-kelp/NOTES.md）：ケルプの林の海底は暗い藻に厚く覆われた丸い岩の高まりで、高さの変化は 1 m ほど、岩の間に砂の溜まりがある。
// 水深は x が大きいほど浅くなる（x<10：深さ 11〜15 m のジャイアントケルプの林、x>20：深さ 5〜8 m のカジメ・ワカメ・ホンダワラの藻場）。
import * as THREE from 'three';
import { fbm, hash2 } from './noise';

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Vor = { d1: number; edge: number; cx: number; cz: number; r0: number; r1: number; r2: number; r3: number; r4: number; r5: number };
const V1: Vor = { d1: 0, edge: 0, cx: 0, cz: 0, r0: 0, r1: 0, r2: 0, r3: 0, r4: 0, r5: 0 };
const V2: Vor = { d1: 0, edge: 0, cx: 0, cz: 0, r0: 0, r1: 0, r2: 0, r3: 0, r4: 0, r5: 0 };
function vor(x: number, z: number, S: number, seed: number, o: Vor) {
  const gx = Math.floor(x / S), gz = Math.floor(z / S);
  let d1 = 1e9, d2 = 1e9, p1x = 0, p1z = 0, p2x = 0, p2z = 0, i1 = 0, j1 = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const ci = gx + i, cj = gz + j;
    const px = (ci + 0.15 + 0.7 * hash2(ci, cj, seed)) * S, pz = (cj + 0.15 + 0.7 * hash2(ci, cj, seed + 1)) * S;
    const d = (px - x) * (px - x) + (pz - z) * (pz - z);
    if (d < d1) { d2 = d1; p2x = p1x; p2z = p1z; d1 = d; p1x = px; p1z = pz; i1 = ci; j1 = cj; }
    else if (d < d2) { d2 = d; p2x = px; p2z = pz; }
  }
  const dd = Math.hypot(p2x - p1x, p2z - p1z) + 1e-6;
  o.d1 = Math.sqrt(d1); o.edge = (d2 - d1) / (2 * dd); o.cx = p1x; o.cz = p1z;
  o.r0 = hash2(i1, j1, seed + 2); o.r1 = hash2(i1, j1, seed + 3); o.r2 = hash2(i1, j1, seed + 4);
  o.r3 = hash2(i1, j1, seed + 5); o.r4 = hash2(i1, j1, seed + 6); o.r5 = hash2(i1, j1, seed + 7);
}

export type KelpBedSample = { h: number; sand: number; tone: number };

/** 水深の基準面（水面 y=0）。沖（+z）へ少し下がり、+x へ浅くなる */
export function kelpLevel(x: number, z: number): number {
  return -12.6 - (z + 70) * 0.012 + (x + 70) * 0.043 + fbm(x * 0.02, z * 0.02, 3, 5) * 1.6;
}

export function kelpBed(x: number, z: number, out: KelpBedSample): number {
  const lv = kelpLevel(x, z);
  const wx = x + 8 * fbm(x * 0.022, z * 0.022, 2, 31) + 1.4 * fbm(x * 0.22, z * 0.22, 2, 33);
  const wz = z + 8 * fbm(x * 0.022 + 9, z * 0.022, 2, 32) + 1.4 * fbm(x * 0.22 + 4, z * 0.22, 2, 34);
  // 大きな岩塊（丸い高まり。段差は小さい）
  vor(wx, wz, 8.5, 101, V1);
  let h = (V1.r0 - 0.5) * 1.05 + (V1.r1 - 0.5) * 0.22 * (wx - V1.cx) + (V1.r2 - 0.5) * 0.22 * (wz - V1.cz);
  const q = V1.d1 / 5.0;
  h -= (0.15 + V1.r3 * 0.6) * q * q;
  h -= (0.03 + V1.r4 * V1.r4 * 0.75) * (1 - smooth(0, 0.14 + 0.25 * V1.r5, V1.edge)) * 0.8; // 割れ目：浅い
  h -= 0.4 * Math.pow(1 - smooth(0, 1.2, V1.edge), 2);
  // 転石（丸い岩が盛り上がる）
  vor(wx + 17, wz + 5, 3.0, 202, V2);
  h += ((V2.r3 - 0.5) * 0.22 + (V2.r4 - 0.5) * 0.1 * (wx - V2.cx) * 0.3);
  h -= (0.05 + V2.r1 * V2.r1 * 0.3) * (1 - smooth(0, 0.07 + 0.1 * V2.r5, V2.edge));
  h -= 0.12 * Math.pow(1 - smooth(0, 0.5, V2.edge), 2);
  if (V2.r0 > 0.38) {
    const rad = 0.8 + V2.r1 * 1.1, qq = V2.d1 / rad;
    if (qq < 1) h += (0.2 + V2.r2 * 0.55) * (1 - qq * qq) * (0.85 + 0.3 * smooth(0, 0.2, V2.edge));
  }
  // うねり・溝・細かい起伏
  const gully = 1 - Math.abs(fbm(x * 0.026 + 3, z * 0.026, 2, 9));
  h -= 1.0 * smooth(0.9, 1.0, gully);
  h += fbm(x * 0.75, z * 0.75, 2, 21) * 0.26 + fbm(x * 1.7, z * 1.7, 3, 7) * 0.13 + fbm(x * 6, z * 6, 2, 11) * 0.04;
  h += (1 - Math.abs(fbm(x * 1.1 + 3, z * 1.1, 2, 51))) * 0.14 - 0.07;
  const hr = lv + h;
  // 砂：低い所に溜まる（岩礁より広め）
  const pocket = smooth(-0.1, 0.34, fbm(x * 0.04 + 50, z * 0.04 - 20, 3, 61) + 0.32 * smooth(0.82, 1.0, gully));
  const ripple = Math.sin((x * 0.8 + z * 0.35) * 2.2 + fbm(x * 0.2, z * 0.2, 2, 5) * 5) * 0.025;
  const sandSurf = lv - 0.35 + fbm(x * 0.07, z * 0.07, 2, 6) * 0.3 + ripple - 2.4 * (1 - pocket);
  const hf = Math.max(hr, sandSurf);
  out.h = hf;
  out.sand = Math.min(1, Math.max(0, 0.5 + (sandSurf - hr) * 5));
  out.tone = Math.min(1, Math.max(0, smooth(-0.15, 0.2, fbm(x * 0.02 + 70, z * 0.02, 2, 17)) * 0.5 + V1.r0 * 0.4 - 0.1));
  return hf;
}

export class KelpGrid {
  readonly n: number;
  readonly h: Float32Array;
  readonly sand: Float32Array;
  readonly tone: Float32Array;
  readonly ao: Float32Array;
  constructor(readonly size: number, readonly step: number) {
    this.n = Math.round(size / step) + 1;
    const N = this.n;
    this.h = new Float32Array(N * N); this.sand = new Float32Array(N * N); this.tone = new Float32Array(N * N); this.ao = new Float32Array(N * N);
    const o: KelpBedSample = { h: 0, sand: 0, tone: 0 };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      kelpBed(i * step - size / 2, j * step - size / 2, o);
      const k = j * N + i;
      this.h[k] = o.h; this.sand[k] = o.sand; this.tone[k] = o.tone;
    }
    const rings = [Math.max(1, Math.round(1.0 / step)), Math.max(2, Math.round(3.0 / step))];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let acc = 0;
      for (const r of rings) {
        let s = 0;
        for (let a = 0; a < 8; a++) {
          const ii = Math.min(N - 1, Math.max(0, i + Math.round(Math.cos(a * 0.785) * r))), jj = Math.min(N - 1, Math.max(0, j + Math.round(Math.sin(a * 0.785) * r)));
          s += this.h[jj * N + ii];
        }
        acc += Math.max(0, s / 8 - this.h[j * N + i]) / (r * step * 0.8);
      }
      this.ao[j * N + i] = Math.min(1, acc * 0.55);
    }
  }
  private lerp(a: Float32Array, x: number, z: number): number {
    const N = this.n;
    const fi = Math.min(N - 1.001, Math.max(0, (x + this.size / 2) / this.step)), fj = Math.min(N - 1.001, Math.max(0, (z + this.size / 2) / this.step));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const p = a[j * N + i], q = a[j * N + i + 1], r = a[(j + 1) * N + i], s = a[(j + 1) * N + i + 1];
    return p * (1 - u) * (1 - v) + q * u * (1 - v) + r * (1 - u) * v + s * u * v;
  }
  at(x: number, z: number) { return this.lerp(this.h, x, z); }
  sandAt(x: number, z: number) { return this.lerp(this.sand, x, z); }
  aoAt(x: number, z: number) { return this.lerp(this.ao, x, z); }
  normalAt(x: number, z: number, out: THREE.Vector3) {
    const e = this.step;
    return out.set(this.at(x - e, z) - this.at(x + e, z), 2 * e, this.at(x, z - e) - this.at(x, z + e)).normalize();
  }
}
