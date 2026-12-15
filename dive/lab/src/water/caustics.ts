// 集光模様（コースティクス）を、波で屈折した光線の行き先から CPU で毎フレーム作る。
// 光線を格子に並べ、水面の傾きで横にずらし（屈折）、行き先の画素に配る。波のひだで光が集まり、明るい筋になる。
// 汎用の模様（三角関数のゆがみ）と違い、水面の波と同じ式から作るので、水面の揺れと底の光が一致する。
import * as THREE from 'three';
import { TILE, WAVES } from './waves';

const N = 128; // テクスチャの大きさ（TILE m を N 画素）
const RAYS = 256; // 一辺の光線の数（1 画素に 4 本）
const TABLE = 1024;
const SIN = new Float32Array(TABLE);
for (let i = 0; i < TABLE; i++) SIN[i] = Math.sin((i / TABLE) * Math.PI * 2);

export class Caustics {
  readonly texture: THREE.DataTexture;
  private data = new Uint8Array(N * N * 4);
  private energy = new Float32Array(N * N);
  /** 光線が集まる深さの目安（m）。浅いと模様がぼやけ、深いと細い筋になる */
  focus = 2.6;
  amp = 1;
  private frame = 0;

  constructor() {
    this.texture = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat);
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.needsUpdate = true;
  }

  /** t: 秒。every: 何フレームに 1 回作り直すか（スマホでは 2） */
  update(t: number, every = 1) {
    if (this.frame++ % every) return;
    const e = this.energy;
    e.fill(0);
    const k = this.focus * 0.25 * this.amp; // 屈折による横ずれの係数（(1 - 1/1.33) × 深さ）
    // 波ごとに、格子の各位置での cos(位相) を表引きで求める（x と z に分けられないので位相を直接）
    const waves = WAVES.map((w) => ({
      ax: (w.kx * TILE) / RAYS, // 1 光線あたりの位相の進み
      az: (w.kz * TILE) / RAYS,
      p0: w.phase - t * w.omega,
      gx: w.kx * w.amp,
      gz: w.kz * w.amp,
    }));
    const scale = N / RAYS;
    const toIdx = TABLE / (Math.PI * 2);
    for (let j = 0; j < RAYS; j++) {
      for (let i = 0; i < RAYS; i++) {
        let sx = 0, sz = 0;
        for (let w = 0; w < waves.length; w++) {
          const q = waves[w];
          const ph = q.ax * i + q.az * j + q.p0;
          // cos = sin(ph + π/2)
          let idx = ((ph * toIdx + TABLE / 4) % TABLE) | 0;
          if (idx < 0) idx += TABLE;
          const c = SIN[idx];
          sx += q.gx * c;
          sz += q.gz * c;
        }
        // 光線の行き先（画素単位）。傾きに沿って横にずれる
        const X = i * scale - sx * k * (N / TILE);
        const Z = j * scale - sz * k * (N / TILE);
        const xi = Math.floor(X), zi = Math.floor(Z);
        const fx = X - xi, fz = Z - zi;
        const x0 = xi & (N - 1), x1 = (xi + 1) & (N - 1), z0 = (zi & (N - 1)) * N, z1 = ((zi + 1) & (N - 1)) * N;
        e[z0 + x0] += (1 - fx) * (1 - fz);
        e[z0 + x1] += fx * (1 - fz);
        e[z1 + x0] += (1 - fx) * fz;
        e[z1 + x1] += fx * fz;
      }
    }
    // 平均は 1 画素 4 本。明るい集まりは潰して、石が真っ白にならないように（WildTank と同じ考え）
    const d = this.data;
    for (let p = 0; p < N * N; p++) {
      const v = e[p] / 4; // 平均 1
      const m = v < 1 ? v : 1 + Math.log(v) * 1.15;
      const b = Math.min(255, m * 64); // 平均 ≒ 64
      d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = b;
      d[p * 4 + 3] = 255;
    }
    this.texture.needsUpdate = true;
  }
}

export const CAUSTIC_MEAN = 64 / 255;
