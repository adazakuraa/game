import { ARCH, bottomMaterial, chartHeightAt, DIVE_POINTS, GATE, gateWeight, kelpWeight, VENT, WORLD, WRECK, zoneAt } from '../world/layout';
import { simplex2 } from '../utils/noise';

/** F3-6：ボートで向かう演出が使う航路（transit.ts の Route）。pts=折れ線（世界座標）、len=全長 m、pos(u)=進み具合 u(0〜1) の位置、upTo(u)=出発から u までの折れ線 */
export interface RouteView { pts: { x: number; z: number }[]; len: number; pos(u: number): { x: number; z: number }; upTo(u: number): { x: number; z: number }[] }
/** 演出の背景（開始時に 1 回だけ描いた絵と座標変換） */
export interface RouteScene { bg: HTMLCanvasElement; cw: number; ch: number; dpr: number; P: (x: number, z: number) => [number, number] }

const RES = 2.5; // meters per map pixel
/** F3-4 (71): ミニマップに映す範囲（直径 m）。150 → 100 で中身を 1.5 倍に。縁の外の依頼・光景の円は縁の印で示す */
export const MINIMAP = { span: 100, sizePortrait: 112 };
/** chart margin (m) around the world: the sea (and the island to the south) continues,
 * so the map never shows a black edge (PHASE5-DESIGN §1.5) */
const M = 120;
// landmarks are not drawn on the chart (the player finds them); kept for reference
export const LANDMARKS = [
  { x: WRECK.x, z: WRECK.z, label: '沈没船', id: 'dropoff' },
  { x: ARCH.x, z: ARCH.z, label: '岩のアーチ', id: 'rocky' },
  { x: VENT.x, z: VENT.z, label: '熱水噴出孔', id: 'deep' },
];
// each label belongs to a dive point; it is written on the chart once that point is known
const ZONE_LABELS = [
  { x: 0, z: 30, label: '浅瀬ラグーン', id: 'lagoon' },
  { x: -70, z: 235, label: 'サンゴ礁', id: 'reef' },
  { x: 130, z: 170, label: '岩礁', id: 'rocky' },
  { x: 0, z: 410, label: 'ドロップオフ', id: 'dropoff' },
  { x: 0, z: 600, label: '沖の大海原', id: 'dropoff' },
  { x: 0, z: 840, label: '深海', id: 'deep' },
  { x: -320, z: 180, label: '流氷の入り江', id: 'cold' },
  { x: -330, z: 520, label: '海底遺跡', id: 'ruins' },
  { x: 300, z: 610, label: 'ブルーホール', id: 'bluehole' },
  { x: -330, z: 900, label: '水中洞窟', id: 'cave' },
  { x: 330, z: 220, label: '海藻の森', id: 'kelp' },
  { x: 300, z: -160, label: '河口', id: 'estuary' },
  { x: 262, z: -470, label: '川', id: 'river' },
];

/**
 * Bathymetric chart rendered once from the terrain function. Offshore (+z) is up, so the
 * map's right is world -x (as seen when facing offshore).
 */
export class Minimap {
  /** dive points the player knows about */
  private _known: Set<string> = new Set(['lagoon']);
  get known(): Set<string> { return this._known; }
  set known(v: Set<string>) { this._known = v; this.refreshFog(); }
  private chart: HTMLCanvasElement;
  /** F6：海図のないゲートのエリアを霧で隠した絵（隠すものがなければ chart そのもの） */
  private view: HTMLCanvasElement;
  private fogKey = '';
  private W: number;
  private H: number;
  private mini: HTMLCanvasElement;
  private big: HTMLCanvasElement;
  private frame = 0;
  open = false;

  constructor(mini: HTMLCanvasElement, big: HTMLCanvasElement) {
    this.mini = mini;
    this.big = big;
    this.W = Math.ceil((WORLD.maxX - WORLD.minX + 2 * M) / RES);
    this.H = Math.ceil((WORLD.maxZ - WORLD.minZ + 2 * M) / RES);
    this.chart = document.createElement('canvas');
    this.chart.width = this.W;
    this.chart.height = this.H;
    this.buildChart();
    this.view = this.chart;
    this.refreshFog();
  }

  /** F6：海図を得ていない流氷・ブルーホール・水中洞窟（ゲートの内側）を、霧のような暗い塗りで隠す。海図を得ると晴れる */
  private refreshFog(): void {
    if (!this.chart) return;
    const closed = GATE.areas.filter((a) => !this._known.has(a));
    const key = closed.join(',');
    if (key === this.fogKey) return;
    this.fogKey = key;
    if (!closed.length) { this.view = this.chart; return; }
    const v = document.createElement('canvas');
    v.width = this.W; v.height = this.H;
    const g = v.getContext('2d')!;
    g.drawImage(this.chart, 0, 0);
    const img = g.getImageData(0, 0, this.W, this.H);
    for (let j = 0; j < this.H; j++) {
      for (let i = 0; i < this.W; i++) {
        const x = WORLD.maxX + M - i * RES, z = WORLD.maxZ + M - j * RES;
        let w = 0;
        for (const a of closed) w = Math.max(w, gateWeight(a, x, z));
        if (w < GATE.edge) continue;
        // 縁はなだらかに、内側ほど濃く。うっすらむらをつけて霧らしく
        const a = Math.min(0.93, 0.62 + (w - GATE.edge) * 0.4 + 0.06 * simplex2(x * 0.04, z * 0.04));
        const o = (j * this.W + i) * 4;
        img.data[o] += (14 - img.data[o]) * a;
        img.data[o + 1] += (28 - img.data[o + 1]) * a;
        img.data[o + 2] += (46 - img.data[o + 2]) * a;
      }
    }
    g.putImageData(img, 0, 0);
    this.view = v;
  }

  /** map pixel for a world point */
  px(x: number, z: number): [number, number] {
    return [(WORLD.maxX + M - x) / RES, (WORLD.maxZ + M - z) / RES];
  }

  private buildChart(): void {
    const t0 = performance.now();
    const { W, H } = this;
    // world-only height grid (natural terrain: no ruins, no cave trench, no wreck pit)
    const WW = Math.ceil((WORLD.maxX - WORLD.minX) / RES);
    const WH = Math.ceil((WORLD.maxZ - WORLD.minZ) / RES);
    const hts = new Float32Array(WW * WH);
    // Phase 9 S7 (CF): the island far from the river and the estuary (z < -100, x outside 140..460) is smooth
    // land, so it is sampled on a 5 m grid (10 m beyond x < 100 / > 500) and copied (the south made the grid 51% larger)
    for (let j = 0; j < WH; j++) {
      const z = WORLD.maxZ - j * RES;
      const farLand = z < -100;
      for (let i = 0; i < WW; i++) {
        const x = WORLD.maxX - i * RES;
        if (z < -120 && (x < 100 || x > 500) && ((i | j) & 3)) { hts[j * WW + i] = hts[(j & ~3) * WW + (i & ~3)]; continue; } // 10 m
        if (farLand && (x < 140 || x > 460) && ((i | j) & 1)) { hts[j * WW + i] = hts[(j & ~1) * WW + (i & ~1)]; continue; }
        hts[j * WW + i] = chartHeightAt(x, z);
      }
    }
    const tGrid = performance.now() - t0;
    // water colour by depth (aerial photo: the deeper, the more the water hides the bottom)
    const STOPS: [number, [number, number, number]][] = [
      [0, [0xa8, 0xea, 0xdf]], [6, [0x4f, 0xc6, 0xcf]], [15, [0x1f, 0x97, 0xc2]],
      [40, [0x0f, 0x62, 0xa8]], [120, [0x0a, 0x3f, 0x86]], [400, [0x08, 0x2c, 0x6a]],
    ];
    const water = (d: number): [number, number, number] => {
      for (let k = 1; k < STOPS.length; k++) {
        if (d <= STOPS[k][0]) {
          const [d0, c0] = STOPS[k - 1], [d1, c1] = STOPS[k];
          const t = (d - d0) / (d1 - d0);
          return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
        }
      }
      return STOPS[STOPS.length - 1][1];
    };
    // Phase 9: the island to the south. Above the waterline the chart shows land: beach -> green with height
    const LAND = -0.3;
    // Phase 9 S7 (CF, chart build time): the island's mottling noise is sampled once per 2 x 2 px block (5 m; its
    // wavelength is 20 m+), because the south made land a third of the chart and simplex2 per pixel dominated
    const LBW = Math.ceil(W / 2), LBH = Math.ceil(H / 2);
    const landNoise = new Float32Array(LBW * LBH).fill(NaN);
    const land = (h: number, x: number, z: number): [number, number, number] => {
      const bi = Math.min(LBW - 1, (WORLD.maxX + M - x) / RES / 2 | 0), bj = Math.min(LBH - 1, (WORLD.maxZ + M - z) / RES / 2 | 0);
      let nz = landNoise[bj * LBW + bi];
      if (nz !== nz) landNoise[bj * LBW + bi] = nz = simplex2(x * 0.05, z * 0.05);
      const t = Math.min(1, Math.max(0, (h - LAND) / 1.6)) + 0.05 * nz;
      return [0xe8 + (0x5f - 0xe8) * t, 0xdc + (0x8a - 0xdc) * t, 0xc0 + (0x4a - 0xc0) * t];
    };
    const bm = [0, 0, 0, 0, 0, 0];
    // bottom colours are sampled every 2 px (5 m) and shared with the neighbour
    // pixel: bottomMaterial is the expensive part of the build (design §1.6)
    const BW = Math.ceil(W / 2), BH = Math.ceil(H / 2);
    const bmGrid = new Float32Array(BW * BH * 3).fill(-1);
    const bottomRGB = (i: number, j: number, x: number, z: number, h: number): [number, number, number] => {
      const bi = Math.min(BW - 1, Math.round(i / 2)), bj = Math.min(BH - 1, Math.round(j / 2));
      const o = (bj * BW + bi) * 3;
      if (bmGrid[o] < 0) {
        const ii = Math.round((WORLD.maxX - x) / RES), jj = Math.round((WORLD.maxZ - z) / RES);
        const hl = hts[jj * WW + Math.max(0, ii - 1)];
        const hd = hts[Math.min(WH - 1, jj + 1) * WW + ii];
        const slope = Math.min(1, (Math.abs(h - hl) + Math.abs(h - hd)) / RES * 0.5);
        bottomMaterial(x, z, slope, bm);
        bmGrid[o] = (bm[0] * 0.9 + 0.1) * 255;
        bmGrid[o + 1] = (bm[1] * 0.9 + 0.1) * 255;
        bmGrid[o + 2] = (bm[2] * 0.9 + 0.1) * 255;
      }
      return [bmGrid[o], bmGrid[o + 1], bmGrid[o + 2]];
    };
    const g = this.chart.getContext('2d')!;
    const img = g.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const x = WORLD.maxX + M - i * RES;
        const z = WORLD.maxZ + M - j * RES;
        const o = (j * W + i) * 4;
        let r: number, gg: number, b: number;
        if (x < WORLD.minX || x > WORLD.maxX || z < WORLD.minZ || z > WORLD.maxZ) {
          // --- margin: the world goes on. South is the island (beach -> green),
          // elsewhere the sea deepens slowly away from the edge.
          const dxOut = Math.max(WORLD.minX - x, x - WORLD.maxX, 0);
          const dzOut = Math.max(WORLD.minZ - z, z - WORLD.maxZ, 0);
          if (z < WORLD.minZ && dzOut >= dxOut) {
            // the world's south edge is already inland: keep the land colour going
            [r, gg, b] = land(2, x, z);
          } else {
            const cx = Math.max(WORLD.minX, Math.min(WORLD.maxX, x));
            const cz = Math.max(WORLD.minZ, Math.min(WORLD.maxZ, z));
            const ei = Math.round((WORLD.maxX - cx) / RES), ej = Math.round((WORLD.maxZ - cz) / RES);
            const eh = hts[Math.max(0, Math.min(WH - 1, ej)) * WW + Math.max(0, Math.min(WW - 1, ei))];
            if (eh > LAND) {
              [r, gg, b] = land(eh, x, z); // east/west margin beside the island
            } else {
              const d = Math.min(425, -eh + 0.3 * Math.hypot(dxOut, dzOut) + 6 * simplex2(x * 0.02, z * 0.02));
              [r, gg, b] = water(Math.max(0.5, d));
            }
          }
        } else {
          const ii = Math.min(WW - 1, Math.round((WORLD.maxX - x) / RES)), jj = Math.min(WH - 1, Math.round((WORLD.maxZ - z) / RES));
          const h = hts[jj * WW + ii];
          if (h > LAND) {
            [r, gg, b] = land(h, x, z); // island: no water colour, no bottom material
          } else {
            const d = -h;
            const wc = water(d);
            const detail = Math.exp(-d / 9);
            if (detail > 0.02) {
              const bc = bottomRGB(i, j, x, z, h);
              r = wc[0] + (bc[0] - wc[0]) * detail;
              gg = wc[1] + (bc[1] - wc[1]) * detail;
              b = wc[2] + (bc[2] - wc[2]) * detail;
            } else {
              [r, gg, b] = wc;
            }
            // kelp canopy seen from above: dark gold-brown patches
            const kw = kelpWeight(x, z);
            if (kw > 0.15) {
              const a = 0.45 * kw * kw * (0.6 + 0.4 * simplex2(x * 0.05 + 9, z * 0.05));
              r = r + (0x5a - r) * a; gg = gg + (0x5a - gg) * a; b = b + (0x30 - b) * a;
            }
            // drift ice in the cold cove: irregular white fragments
            if (zoneAt(x, z) === 'cold' && simplex2(x * 0.11 + 4, z * 0.11) > 0.25) {
              r = r + (0xe8 - r) * 0.8; gg = gg + (0xf4 - gg) * 0.8; b = b + (0xf8 - b) * 0.8;
            }
            const rip = 1 + 0.06 * simplex2(x * 0.03 + 2, z * 0.03);
            r *= rip; gg *= rip; b *= rip;
          }
        }
        img.data[o] = Math.max(0, Math.min(255, r));
        img.data[o + 1] = Math.max(0, Math.min(255, gg));
        img.data[o + 2] = Math.max(0, Math.min(255, b));
        img.data[o + 3] = 255;
      }
    }
    const tLoop = performance.now() - t0;
    g.putImageData(img, 0, 0);
    try {
      g.filter = 'blur(0.6px)';
      g.drawImage(this.chart, 0, 0);
      g.filter = 'none';
    } catch { /* filter unsupported: keep the sharp chart */ }
    console.info(`[minimap] chart built in ${Math.round(performance.now() - t0)} ms (grid ${Math.round(tGrid)}, loop ${Math.round(tLoop)})`);
  }

  private arrow(g: CanvasRenderingContext2D, x: number, y: number, ang: number, s: number) {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = 'rgba(95,227,240,0.22)';
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, s * 3.2, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#03202c';
    g.lineWidth = s * 0.25;
    g.beginPath();
    g.moveTo(0, -s);
    g.lineTo(s * 0.7, s * 0.75);
    g.lineTo(0, s * 0.35);
    g.lineTo(-s * 0.7, s * 0.75);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }

  /** heading angle on the map (clockwise from map-up) for a camera yaw */
  static angle(yaw: number): number {
    return Math.atan2(Math.sin(yaw), -Math.cos(yaw));
  }

  /** fish-finder blips and request marks; with `r` (m) a mark is an area (the goal is somewhere inside), not a point */
  blips: { x: number; z: number; rare: boolean; r?: number; spot?: boolean }[] = [];

  /** a request area: soft fill, dashed rim, so it reads as "somewhere in here" */
  private area(g: CanvasRenderingContext2D, sx: number, sy: number, rad: number, lw: number, t: number, spot = false): void {
    g.save();
    // photo spots (Phase 3) are aqua so they never read as a request
    g.fillStyle = spot ? 'rgba(90,230,255,0.13)' : 'rgba(255,200,60,0.16)';
    g.strokeStyle = spot ? 'rgba(120,235,255,0.9)' : 'rgba(255,205,80,0.9)';
    g.lineWidth = lw;
    g.setLineDash([lw * 3, lw * 2.2]);
    g.lineDashOffset = -t * lw * 4;
    g.beginPath();
    g.arc(sx, sy, rad, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }

  update(x: number, z: number, yaw: number, boat: { x: number; z: number } | null, force = false, compass = false): void {
    if (!force && this.frame++ % 4 !== 0) return;
    const c = this.mini;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const size = Math.round(c.clientWidth * dpr);
    if (!size) return;
    if (c.width !== size) { c.width = size; c.height = size; }
    const g = c.getContext('2d')!;
    const span = MINIMAP.span / RES; // map pixels shown across
    const [px, py] = this.px(x, z);
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#0b3a78';
    g.fillRect(0, 0, size, size);
    g.imageSmoothingEnabled = true;
    const sc = size / span;
    g.drawImage(this.view, px - span / 2, py - span / 2, span, span, 0, 0, size, size);
    if (boat) {
      const [bx, by] = this.px(boat.x, boat.z);
      const sx = (bx - px) * sc + size / 2, sy = (by - py) * sc + size / 2;
      const dc = Math.hypot(sx - size / 2, sy - size / 2);
      if (dc <= size / 2) {
        g.fillStyle = '#ff9a3c';
        g.beginPath();
        g.arc(sx, sy, size * 0.035, 0, Math.PI * 2);
        g.fill();
      } else if (compass) {
        // explorer's compass (treasure gear): an orange triangle on the rim points to the boat
        const ang = Math.atan2(sy - size / 2, sx - size / 2);
        const rx = size / 2 + Math.cos(ang) * (size / 2 - size * 0.055), ry = size / 2 + Math.sin(ang) * (size / 2 - size * 0.055);
        g.save();
        g.translate(rx, ry);
        g.rotate(ang + Math.PI / 2);
        g.fillStyle = '#ff9a3c';
        g.beginPath();
        g.moveTo(0, -size * 0.05);
        g.lineTo(size * 0.034, size * 0.04);
        g.lineTo(-size * 0.034, size * 0.04);
        g.closePath();
        g.fill();
        g.restore();
      }
    }
    // request areas under everything else
    const t = performance.now() / 1000;
    for (const b of this.blips) {
      if (!b.r) continue;
      const [lx, ly] = this.px(b.x, b.z);
      const ax = (lx - px) * sc + size / 2, ay = (ly - py) * sc + size / 2;
      const ar = Math.max(size * 0.07, (b.r / RES) * sc);
      this.area(g, ax, ay, ar, 1.6 * dpr, t, b.spot);
      if (Math.hypot(ax - size / 2, ay - size / 2) - ar > size / 2) {
        // circle fully outside the rim: a small marker on the rim, same colour as the circle
        const ang = Math.atan2(ay - size / 2, ax - size / 2), rr = size / 2 - size * 0.05;
        g.save();
        g.translate(size / 2 + Math.cos(ang) * rr, size / 2 + Math.sin(ang) * rr);
        g.rotate(ang + Math.PI / 2);
        g.fillStyle = b.spot ? 'rgba(120,235,255,0.95)' : 'rgba(255,205,80,0.95)';
        g.beginPath();
        g.moveTo(0, -size * 0.045);
        g.lineTo(size * 0.032, size * 0.035);
        g.lineTo(-size * 0.032, size * 0.035);
        g.closePath();
        g.fill();
        g.restore();
      }
    }
    // fish-finder blips (sonar gear): unphotographed species nearby
    for (const b of this.blips) {
      if (b.r) continue;
      const [lx, ly] = this.px(b.x, b.z);
      const sx = (lx - px) * sc + size / 2, sy = (ly - py) * sc + size / 2;
      g.fillStyle = b.rare ? 'rgba(255,200,60,0.95)' : 'rgba(120,255,170,0.85)';
      g.beginPath();
      g.arc(sx, sy, size * (b.rare ? 0.03 : 0.022), 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    this.arrow(g, size / 2, size / 2, Minimap.angle(yaw), size * 0.075);
    g.strokeStyle = 'rgba(150,230,245,0.45)';
    g.lineWidth = 1.5 * dpr;
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - dpr, 0, Math.PI * 2);
    g.stroke();
  }

  drawBig(x: number, z: number, yaw: number, boat: { x: number; z: number } | null): void {
    const c = this.big;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth, ch = c.clientHeight;
    c.width = Math.round(cw * dpr);
    c.height = Math.round(ch * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const WW = (WORLD.maxX - WORLD.minX) / RES, WH = (WORLD.maxZ - WORLD.minZ) / RES;
    // Phase 9 S7 (要確認事項 CF): the world is 860 x 1740 m, so fitting all of it makes the map small on a landscape
    // screen. Zoom to the part the player knows (known dive points, the boat, the diver) plus a margin, never smaller
    // than the whole-world fit; once everything is known this is the whole world again.
    const m0 = M / RES; // the world's corner in chart pixels
    const pts: [number, number][] = [this.px(x, z)];
    if (boat) pts.push(this.px(boat.x, boat.z));
    for (const dp of DIVE_POINTS) if (this.known.has(dp.id)) pts.push(this.px(dp.x, dp.z));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [mx, my] of pts) { x0 = Math.min(x0, mx); x1 = Math.max(x1, mx); y0 = Math.min(y0, my); y1 = Math.max(y1, my); }
    const PAD = 200 / RES;
    const sc = Math.max(Math.min(cw / WW, ch / WH), Math.min(cw / (x1 - x0 + 2 * PAD), ch / (y1 - y0 + 2 * PAD)));
    const centre = (c: number, lo: number, hi: number, half: number): number => (hi - lo <= 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, c)));
    const cx = centre((x0 + x1) / 2, m0, m0 + WW, cw / 2 / sc), cy = centre((y0 + y1) / 2, m0, m0 + WH, ch / 2 / sc);
    const ox = cw / 2 - cx * sc, oy = ch / 2 - cy * sc; // where the chart's pixel (0, 0) goes on screen
    // backdrop in the margin colours (deep navy above, island green below)
    const grad = g.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, '#082c6a');
    grad.addColorStop(0.85, '#0a3f86');
    grad.addColorStop(1, '#5f8a4a');
    g.fillStyle = grad;
    g.fillRect(0, 0, cw, ch);
    const P = (wx: number, wz: number): [number, number] => {
      const [mx, my] = this.px(wx, wz);
      return [ox + mx * sc, oy + my * sc];
    };
    g.imageSmoothingEnabled = true;
    g.drawImage(this.view, ox, oy, this.W * sc, this.H * sc);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.max(11, sc * 6)}px "Zen Kaku Gothic New", sans-serif`;
    for (const l of ZONE_LABELS) {
      if (!this.known.has(l.id)) continue;
      const [sx, sy] = P(l.x, l.z);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillText(l.label, sx + 1, sy + 1);
      g.fillStyle = 'rgba(235,250,255,0.9)';
      g.fillText(l.label, sx, sy);
    }
    for (const dp of DIVE_POINTS) {
      if (!this.known.has(dp.id)) continue;
      const [sx, sy] = P(dp.x, dp.z);
      g.fillStyle = '#ff9a3c';
      g.beginPath();
      g.arc(sx, sy, 3.5, 0, Math.PI * 2);
      g.fill();
    }
    if (boat) {
      const [sx, sy] = P(boat.x, boat.z);
      g.fillStyle = '#ff9a3c';
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(sx, sy, 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    for (const b of this.blips) {
      if (!b.r) continue;
      const [ax, ay] = P(b.x, b.z);
      this.area(g, ax, ay, Math.max(7, (b.r / RES) * sc), 1.5, performance.now() / 1000, b.spot);
    }
    const [sx, sy] = P(x, z);
    this.arrow(g, sx, sy, Minimap.angle(yaw), 9);
    // orientation hints
    g.font = `700 12px "Zen Kaku Gothic New", sans-serif`;
    g.fillStyle = 'rgba(220,240,248,0.75)';
    g.fillText('▲ 沖', cw / 2, Math.max(12, oy + m0 * sc + 12));
    g.fillText('岸 ▼', cw / 2, Math.min(ch - 12, oy + (m0 + WH) * sc - 12));
  }

  /**
   * F3-6 (65)：ボートで向かう演出の背景。演出の開始時に 1 回だけ、海図・エリア名・点線の航路・港と行き先の印を
   * 裏の canvas に描く（毎コマ描き直さない）。航路の全体が収まる拡大率にする。
   */
  buildRouteScene(c: HTMLCanvasElement, route: RouteView, portLabel: string): RouteScene {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth, ch = c.clientHeight;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    const bg = document.createElement('canvas');
    bg.width = c.width; bg.height = c.height;
    const g = bg.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const WW = (WORLD.maxX - WORLD.minX) / RES, WH = (WORLD.maxZ - WORLD.minZ) / RES;
    const PAD = 170 / RES;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of route.pts) { const [mx, my] = this.px(p.x, p.z); x0 = Math.min(x0, mx); x1 = Math.max(x1, mx); y0 = Math.min(y0, my); y1 = Math.max(y1, my); }
    const bw = x1 - x0 + 2 * PAD, bh = y1 - y0 + 2 * PAD;
    // 上は行き先の札、下は「タップで飛ばす」の分をあけて、航路が札に隠れないように収める
    const top = 80, uh = Math.max(60, ch - top - 26);
    const sc = Math.min(1.6, Math.max(Math.min(cw / WW, uh / WH), Math.min(cw / bw, uh / bh)));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const ox = cw / 2 - cx * sc, oy = top + uh / 2 - cy * sc;
    const grad = g.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, '#082c6a'); grad.addColorStop(0.85, '#0a3f86'); grad.addColorStop(1, '#5f8a4a');
    g.fillStyle = grad;
    g.fillRect(0, 0, cw, ch);
    const P = (wx: number, wz: number): [number, number] => { const [mx, my] = this.px(wx, wz); return [ox + mx * sc, oy + my * sc]; };
    g.imageSmoothingEnabled = true;
    g.drawImage(this.view, ox, oy, this.W * sc, this.H * sc);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.max(11, Math.min(15, sc * 6))}px "Zen Kaku Gothic New", sans-serif`;
    for (const l of ZONE_LABELS) {
      if (!this.known.has(l.id)) continue;
      const [sx, sy] = P(l.x, l.z);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(l.label, sx + 1, sy + 1);
      g.fillStyle = 'rgba(235,250,255,0.85)'; g.fillText(l.label, sx, sy);
    }
    // 予定の航路（点線の折れ線）
    g.setLineDash([6, 7]);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    route.pts.forEach((p, i) => { const [sx, sy] = P(p.x, p.z); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    g.stroke();
    g.setLineDash([]);
    // 出発点（港は小さな桟橋の印）
    const a = route.pts[0], b = route.pts[route.pts.length - 1];
    const [fx, fy] = P(a.x, a.z), [tx, ty] = P(b.x, b.z);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(fx, fy, 4, 0, Math.PI * 2); g.fill();
    if (portLabel) { g.font = '700 12px "Zen Kaku Gothic New", sans-serif'; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillText(portLabel, fx + 1, fy + 15); g.fillStyle = '#fff'; g.fillText(portLabel, fx, fy + 14); }
    // 行き先の印（輪は毎コマ脈打たせる）
    g.fillStyle = '#ff9a3c'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.arc(tx, ty, 6, 0, Math.PI * 2); g.fill(); g.stroke();
    return { bg, cw, ch, dpr, P };
  }

  /**
   * F3-6 (65)：演出の 1 コマ。背景を貼って、行き先の輪・走った跡・航跡・ボートだけを描く。
   * u は航路の進み具合 0〜1、dark は 0〜1 の暗幕。ボートの向きは前後 30m の点から求める（曲がり角でなめらかに回る）。
   */
  drawRouteFrame(c: HTMLCanvasElement, s: RouteScene, route: RouteView, u: number, dark: number): void {
    const g = c.getContext('2d')!;
    const { cw, ch, dpr, P } = s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(s.bg, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const at = (v: number): [number, number] => { const p = route.pos(Math.min(1, Math.max(0, v))); return P(p.x, p.z); };
    const [tx, ty] = at(1);
    const pulse = (performance.now() / 700) % 1;
    g.strokeStyle = `rgba(255,154,60,${0.9 - pulse * 0.7})`;
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(tx, ty, 8 + pulse * 18, 0, Math.PI * 2); g.stroke();
    const [bx, by] = at(u);
    // 走った跡（細い淡い線。(94)：太い白線はペンの線に見えたので、航跡の泡の下に敷く程度にした）
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.beginPath();
    route.upTo(u).forEach((p, i) => { const [sx, sy] = P(p.x, p.z); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    g.stroke();
    // ボートの向き（前後 30m の点から。曲がり角でなめらかに回る）
    const d = 30 / route.len;
    const [hx, hy] = at(u + d), [kx, ky] = at(u - d);
    const ang = Math.atan2(hy - ky, hx - kx);
    const T = performance.now() / 1000;
    const k = 1.5; // ボートの大きさ（(94)：以前は長さ 22px で印のようだった）
    // 航跡：航路に沿って後ろへ広がる泡の帯（ふちは白く、中は水色）。左右に V 字に開く
    const wake = 22, span = Math.min(u, 0.32);
    for (let i = 1; i < wake; i++) {
      const [px, py] = at(u - (i / wake) * span);
      const [qx, qy] = at(u - (i / wake) * span + d * 0.5);
      const a2 = Math.atan2(qy - py, qx - px), nx = -Math.sin(a2), ny = Math.cos(a2);
      const f = i / wake, al = (1 - f) * 0.8, spread = (3 + f * 15) * k * 0.8;
      g.fillStyle = `rgba(235,250,255,${al * 0.28})`;
      g.beginPath(); g.arc(px, py, spread * 0.85, 0, Math.PI * 2); g.fill();
      for (const sg of [-1, 1]) {
        const w = Math.sin(T * 5 + i * 1.3 + sg) * 0.8;
        g.fillStyle = `rgba(255,255,255,${al})`;
        g.beginPath(); g.arc(px + nx * (spread + w) * sg, py + ny * (spread + w) * sg, (2.6 - f * 1.6) * k * 0.8, 0, Math.PI * 2); g.fill();
      }
    }
    // ボート（真上から見た小型クルーザー）。水面にゆらぎ（ロール）をつける
    g.save();
    g.translate(bx, by);
    g.rotate(ang + Math.sin(T * 3.1) * 0.03);
    g.scale(k, k);
    // 影（水面に落ちる）
    g.fillStyle = 'rgba(0,20,50,0.35)';
    g.beginPath(); g.ellipse(1.5, 2.5, 17, 8, 0, 0, Math.PI * 2); g.fill();
    // 船体：とがった舳先と平らな船尾
    const hull = () => { g.beginPath(); g.moveTo(18, 0); g.bezierCurveTo(12, -5.5, 4, -7.5, -9, -7); g.lineTo(-12, -6); g.lineTo(-12, 6); g.lineTo(-9, 7); g.bezierCurveTo(4, 7.5, 12, 5.5, 18, 0); g.closePath(); };
    hull();
    g.fillStyle = '#f4f7fa'; g.fill();
    g.lineWidth = 1; g.strokeStyle = '#0a3f86'; g.stroke();
    // 舷の赤い帯（ふちどり）
    g.save(); hull(); g.clip();
    g.strokeStyle = '#e2563a'; g.lineWidth = 2.4; hull(); g.stroke();
    g.restore();
    // 甲板（木目の色）と前の小さな甲板
    g.fillStyle = '#c99a62';
    g.beginPath(); g.moveTo(-10, -4.6); g.lineTo(-3, -4.8); g.lineTo(-3, 4.8); g.lineTo(-10, 4.6); g.closePath(); g.fill();
    // キャビン（屋根・窓）
    g.fillStyle = '#ffffff'; g.strokeStyle = '#6b7f95'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(8, 0); g.bezierCurveTo(6, -3, 3, -4, -2, -4); g.lineTo(-2, 4); g.bezierCurveTo(3, 4, 6, 3, 8, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3b6f9a';
    g.beginPath(); g.moveTo(6.4, 0); g.bezierCurveTo(5, -2.2, 3.4, -2.9, 2, -2.9); g.lineTo(2, 2.9); g.bezierCurveTo(3.4, 2.9, 5, 2.2, 6.4, 0); g.closePath(); g.fill();
    g.fillStyle = '#ff9a3c';
    g.fillRect(-2, -1.1, 3.5, 2.2);
    // 舳先の波（白いしぶき）
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(18, 0); g.quadraticCurveTo(13, -7.5, 6, -10.5); g.moveTo(18, 0); g.quadraticCurveTo(13, 7.5, 6, 10.5); g.stroke();
    g.restore();
    if (dark > 0) { g.fillStyle = `rgba(1,10,18,${Math.min(1, dark)})`; g.fillRect(0, 0, cw, ch); }
  }
}
