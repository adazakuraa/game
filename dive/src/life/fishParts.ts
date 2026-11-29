import * as THREE from 'three';
import { finGrid, setAttr } from './models';
import type { FishShape, FinTrace } from './models';

/**
 * (123) P-2：種の目印になる小さな部品（吻の剣・角・舵びれ・厚い唇・くちばし・小離鰭）。
 * `FishShape.parts` に数値で指定し、`buildFish` の最後（目のあと）で同じジオメトリに足す
 * （1 種＝1 InstancedMesh のまま）。指定がなければ今までとまったく同じ体。M-6（特別な形の魚）も使ってよい。
 *
 *  - 体の側面の投影（体と同じ UV の約束）を引く：`uvMode` が 'snout'（体の吻の色）・'beak'（隅の色見本）・省略（体と同じ）。
 *  - aFin：bill / horn / lips / beak は 0（体の一部）、clavus / finlets は 1〜1.49（ひれの膜）。aBend は buildFish が位置から付ける。
 *  - L1（detail 1）では bill・horn・clavus だけを粗くして残し、lips・beak・finlets は省く。
 */

export type FishPart =
  /** 吻の剣：根元の太さ r（H に対する比）、長さ len（体長に対する比）。上あごのつけ根から前へ細く伸びる */
  | { k: 'bill'; len: number; r?: number; drop?: number }
  /** 角：額（t）から前上へ。len は体長の比、r は H に対する根元の太さ、ang は上向きの角度（rad） */
  | { k: 'horn'; len: number; r?: number; t?: number; ang?: number }
  /** 舵びれ（マンボウ）：体の後縁に付く縁が波打つ薄い板。len は後縁の波の深さ（体長の比）、lobes は波の数、a は背・しりびれが体につながる前端（t）、fin は後縁での背・しりびれの高さ（体長の比） */
  | { k: 'clavus'; len: number; lobes?: number; a?: number; fin?: number }
  /** 厚い唇：上下のあごの先のふくらみ。size は H に対する比 */
  | { k: 'lips'; size?: number }
  /** くちばし：上下のあごの先を合わせた白い板。size は H に対する比 */
  | { k: 'beak'; size?: number }
  /** 小離鰭：背としりの後ろに並ぶ小さな三角。n 枚ずつ、a〜b（t）の間、h は高さ（体長に対する比） */
  | { k: 'finlets'; n?: number; a?: number; b?: number; h?: number };

export type PartCtx = {
  s: FishShape;
  detail: 0 | 1;
  topAt: (t: number) => number;
  botAt: (t: number) => number;
  mid: (t: number) => number;
  surfX: (t: number, y: number) => number;
  mouthY: (t: number) => number;
};

export type PartBuild = { parts: THREE.BufferGeometry[]; fins: FinTrace[] };

/** 隅の色見本（くちばしの UV。塗りの `paintLook` がこの隅を白く塗る） */
export const BEAK_PATCH = { w: 0.04, h: 0.08 };
export const beakUV = (): [number, number] => [1 - BEAK_PATCH.w / 2, 1 - BEAK_PATCH.h / 2];

const tag = (g: THREE.BufferGeometry, fin: number, uvMode?: 'snout' | 'beak') => {
  const gg = g.index ? g.toNonIndexed() : g;
  setAttr(gg, 'aFin', () => fin);
  if (uvMode) gg.userData.uvMode = uvMode;
  return gg;
};

/** 先へ細くなる円錐（+z へ向く）。根元が原点 */
function taper(len: number, rBase: number, rTip: number, radial: number, hs: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTip, rBase, len, radial, hs, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, len / 2);
  return g;
}

export function buildFishParts(specs: FishPart[], c: PartCtx): PartBuild {
  const out: PartBuild = { parts: [], fins: [] };
  const L1 = c.detail === 1;
  const H = c.s.H;
  for (const p of specs) {
    switch (p.k) {
      case 'bill': {
        // 上あごの先（t≈0.96）から前へ。根元は体の吻の太さに合わせて体に埋める
        const rB = (p.r ?? 0.12) * H;
        const g = taper(p.len + 0.05, rB, rB * 0.08, L1 ? 6 : 10, L1 ? 2 : 4);
        g.translate(0, c.mid(0.96) + (p.drop ?? 0.02) * H, 0.45);
        out.parts.push(tag(g, 0));
        break;
      }
      case 'horn': {
        const rB = (p.r ?? 0.06) * H;
        const t = p.t ?? 0.86;
        const g = taper(p.len, rB, rB * 0.1, L1 ? 5 : 8, L1 ? 1 : 3);
        g.rotateX(-(p.ang ?? 0.35));
        g.translate(0, c.topAt(t) * 0.9 + c.mid(t), t - 0.5 - 0.02);
        out.parts.push(tag(g, 0));
        break;
      }
      case 'clavus': {
        // 舵びれ：背びれ・しりびれの後ろ半分と体の後縁を 1 枚につないだ板（マンボウ）。
        // 根 = 体の上の輪郭（t = a → 0）→ 後縁の垂直線 → 体の下の輪郭（t = 0 → a）。縁 = 背・しりびれの縁（後ろへ向けて高くなる）→
        // 後縁（lobes 個の波）→ しりびれの縁。fin は後縁での背・しりびれの高さ（体長に対する比）
        const lobes = p.lobes ?? 8;
        const a = p.a ?? 0.38, hf = p.fin ?? 0.4;
        const nf = L1 ? 5 : 10, nr = lobes * (L1 ? 2 : 3);
        const rz = -0.5 + 0.005;
        const pedT = Math.max(0.02, c.topAt(0.0)), pedB = Math.max(0.02, c.botAt(0.0));
        const root: [number, number][] = [], edge: [number, number][] = [];
        for (let k = 0; k <= nf; k++) {
          const w = k / nf, t = a * (1 - w);
          const y = c.topAt(t) * 0.97 + c.mid(t);
          root.push([t - 0.5, y]);
          edge.push([t - 0.5 - 0.1 * hf * w, y + hf * Math.pow(w, 1.1)]);
        }
        const yt = root[nf][1] + hf, yb = -(c.botAt(0) * 0.97) - hf;
        for (let k = 1; k < nr; k++) {
          const u = k / nr;
          root.push([rz, pedT - (pedT + pedB) * u + c.mid(0)]);
          const wv = 0.5 - 0.5 * Math.cos(2 * Math.PI * lobes * u);
          edge.push([rz - p.len * wv, yt + (yb - yt) * u]);
        }
        for (let k = nf; k >= 0; k--) {
          const w = k / nf, t = a * (1 - w);
          const y = -c.botAt(t) * 0.97 + c.mid(t);
          root.push([t - 0.5, y]);
          edge.push([t - 0.5 - 0.1 * hf * w, y - hf * Math.pow(w, 1.1)]);
        }
        const g = finGrid({ root, edge, rows: L1 ? 1 : 2, map: (q, r) => [0, r, q] });
        out.parts.push(g);
        out.fins.push({ root, edge });
        break;
      }
      case 'lips': {
        if (L1) break;
        const r = (p.size ?? 0.07) * H;
        const t = 0.965, my = c.mouthY(t);
        const wx = Math.max(r * 1.2, c.surfX(t, my) * 0.85);
        for (const dy of [r * 0.5, -r * 0.5]) {
          const g = new THREE.SphereGeometry(1, 10, 5);
          g.scale(wx, r, r * 1.4);
          g.translate(0, my + dy, t - 0.5 + r * 0.4);
          out.parts.push(tag(g, 0, 'snout'));
        }
        break;
      }
      case 'beak': {
        if (L1) break;
        const r = (p.size ?? 0.09) * H;
        const t = 0.97, my = c.mouthY(t);
        const g = new THREE.SphereGeometry(1, 10, 5);
        g.scale(Math.max(r * 0.8, c.surfX(t, my) * 0.7), r, r * 1.6);
        g.translate(0, my, t - 0.5 + r * 0.3);
        out.parts.push(tag(g, 0, 'beak'));
        break;
      }
      case 'finlets': {
        if (L1) break;
        const n = p.n ?? 7, a = p.a ?? 0.1, b = p.b ?? 0.3, h = p.h ?? 0.035;
        const pos: number[] = [];
        for (const top of [true, false]) {
          for (let i = 0; i < n; i++) {
            const t = a + ((b - a) * (i + 0.5)) / n;
            const w = (b - a) / n * 0.55;
            const y0 = (top ? c.topAt(t) : -c.botAt(t)) * 0.97 + c.mid(t);
            const sg = top ? 1 : -1;
            const z = t - 0.5;
            pos.push(0, y0, z + w * 0.5, 0, y0, z - w * 0.5, 0, y0 + sg * h * (0.8 + 0.2 * (1 - i / n)), z - w * 0.9);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        setAttr(g, 'aFin', (_x, _y, _z) => 1.3);
        out.parts.push(g);
        break;
      }
    }
  }
  return out;
}
