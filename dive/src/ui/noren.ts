/**
 * しおさい亭の出入りの演出（N7 改：暖簾を頭でくぐる。下の文字なし・1.7 秒）。
 * 入るとき：外の暖簾をくぐって、温かい店の中へ。出るとき：くぐった先の空と海がそのときの時間帯（朝方・昼・夕方・夜）の色になる。
 * 暗転で隠さず、暖簾の布そのものが画面いっぱいに広がって切り替わりを隠す。切り替え（swap）は演出の最初、布が画面を覆っているあいだに行う。
 * 数値は NOREN にまとめる。設計と見本は docs/ui-proposals/round7/N7-Duck.dc.html。
 */
export type NorenTod = 'asa' | 'hiru' | 'yu' | 'yoru';

export const NOREN = {
  /** 全体の長さ s */
  sec: 1.7,
  /** 終わりで画面を明けるフェード s */
  fadeOut: 0.25,
  /** 暖簾の 3 枚の x の範囲 */
  panels: [[24, 134], [138, 252], [256, 366]] as [number, number][],
  topY: 156,
  hemY: 600,
};

const TOD: Record<NorenTod, { sky: string; sun: [number, number, number, string, string]; refl: string; sea: string }> = {
  asa: { sky: 'linear-gradient(#2b3d63 0,#c98a86 30%,#f2b07e 50%,#f9dcae 58.5%,#3a6a86 58.6%,#173246)', sun: [70, 470, 64, '#ffe2b0', 'rgba(255,200,140,.55)'], refl: '#ffd9a0', sea: 'linear-gradient(#3a6a86,#173246)' },
  hiru: { sky: 'linear-gradient(#3f9fd8 0,#8fcff0 45%,#cdeaf6 58.5%,#2f8fb0 58.6%,#145a78)', sun: [290, 110, 56, '#fffbe8', 'rgba(255,250,220,.8)'], refl: '#fff6d8', sea: 'linear-gradient(#2f8fb0,#145a78)' },
  yu: { sky: 'linear-gradient(#2e2244 0,#8a3f58 25%,#e0663a 45%,#f6a54a 58.5%,#5a2e26 58.6%,#1c1620)', sun: [250, 494, 92, '#ff8a3a', 'rgba(255,120,50,.6)'], refl: '#ff9a4a', sea: 'linear-gradient(#5a2e26,#1c1620)' },
  yoru: { sky: 'linear-gradient(#050b14 0,#0b1a2a 58%,#0e2436 59%,#04101a)', sun: [300, 150, 38, '#ece8d6', 'rgba(230,230,210,.35)'], refl: '#ffc88c', sea: 'linear-gradient(#0e2436,#04101a)' },
};
const INSIDE = 'radial-gradient(ellipse at 50% 62%,#ffcf8f 0,#d98a45 22%,#5a2e14 52%,#160b05 80%)';

const cl = (x: number) => Math.max(0, Math.min(1, x));
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const ez = (x: number) => x * x * (3 - 2 * x);
const r1 = (n: number) => Math.round(n * 10) / 10;

type Pose = number[];
function pose(t: number) {
  const dip = ez(seg(t, 0, 0.3)), press = ez(seg(t, 0.2, 0.55)), go = ez(seg(t, 0.4, 1));
  const P: Pose[] = [
    [0, 0, -22 * press, 36 * press, 4 * press, 0.35 * press],
    [-6 * press, 110 * press + 140 * go, 6 * press, 110 * press + 140 * go, 46 * press, 0.6 * press],
    [22 * press, 36 * press, 0, 0, 4 * press, 0.35 * press],
  ];
  return { P, s: 1 + 0.15 * dip + 1.5 * go, ty: 70 * dip - 260 * go, blur: 7 * seg(t, 0.55, 0.85), fade: seg(t, 0.8, 1), open: go };
}

function cloth(a: number, b: number, p: Pose): string {
  const [dxL, liftL, dxR, liftR, sag] = p;
  const Y0 = NOREN.topY, Y1 = NOREN.hemY, h = Y1 - Y0, w = b - a;
  const rx = b + dxR, ry = Y1 - liftR, lx = a + dxL, ly = Y1 - liftL;
  return `M${a} ${Y0}L${b} ${Y0}C${b} ${r1(Y0 + h * 0.45)} ${r1(b + dxR * 0.75)} ${r1(Y0 + h * 0.8 - liftR * 0.5)} ${r1(rx)} ${r1(ry)}C${r1(rx - w * 0.33)} ${r1(ry + sag)} ${r1(lx + w * 0.33)} ${r1(ly + sag)} ${r1(lx)} ${r1(ly)}C${r1(a + dxL * 0.75)} ${r1(Y0 + h * 0.8 - liftL * 0.5)} ${a} ${r1(Y0 + h * 0.45)} ${a} ${Y0}Z`;
}

const CHARS = ['しお', 'さい', '亭'];

export class NorenFx {
  private root: HTMLElement;
  private bg: HTMLElement;
  private sun: HTMLElement;
  private sea: HTMLElement;
  private horizon: HTMLElement;
  private refl: HTMLElement;
  private lamp: SVGElement;
  private cam: SVGElement;
  private svg: SVGElement;
  private shapes: { d1: SVGElement; d2: SVGElement; shade: SVGElement; g: SVGElement }[] = [];
  private busy = false;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'noren-fx';
    this.root.className = 'hidden';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `<div class="nf-bg"></div><div class="nf-sun"></div><div class="nf-sea"></div><div class="nf-hz"></div><div class="nf-refl"></div>
      <svg class="nf-svg" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="nf-ai" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22355a"/><stop offset="1" stop-color="#17253f"/></linearGradient>
          <pattern id="nf-wv" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="1" height="3" fill="rgba(255,255,255,.035)"/><rect y="2" width="3" height="1" fill="rgba(0,0,0,.08)"/></pattern>
          <linearGradient id="nf-fold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></linearGradient>
          <radialGradient id="nf-lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient>
        </defs>
        <g class="nf-cam">
          <rect class="nf-lamp" x="0" y="600" width="390" height="244" fill="url(#nf-lamp)"/>
          <rect x="14" y="144" width="362" height="9" rx="4" fill="#5a3b22"/><rect x="14" y="144" width="362" height="3" rx="1.5" fill="#8a6440"/>
          ${NOREN.panels.map((_, i) => `<g class="nf-p"><path class="nf-d1" fill="url(#nf-ai)"/><path class="nf-d2" fill="url(#nf-wv)"/><path class="nf-sh" fill="url(#nf-fold)"/><g class="nf-t"><text x="${(NOREN.panels[i][0] + NOREN.panels[i][1]) / 2}" y="320" text-anchor="middle" font-family="Shippori Mincho, serif" font-weight="800" font-size="56" fill="#ebe4d4">${CHARS[i]}</text></g></g>`).join('')}
        </g>
      </svg>`;
    host.appendChild(this.root);
    const q = <T extends Element>(s: string) => this.root.querySelector(s) as unknown as T;
    this.bg = q('.nf-bg'); this.sun = q('.nf-sun'); this.sea = q('.nf-sea'); this.horizon = q('.nf-hz'); this.refl = q('.nf-refl');
    this.lamp = q('.nf-lamp'); this.cam = q('.nf-cam'); this.svg = q('.nf-svg');
    this.root.querySelectorAll('.nf-p').forEach((g) => this.shapes.push({ d1: g.querySelector('.nf-d1')!, d2: g.querySelector('.nf-d2')!, shade: g.querySelector('.nf-sh')!, g: g.querySelector('.nf-t')! }));
  }

  get playing(): boolean { return this.busy; }

  /** mode 'in'：外から入る。'out'：店から出る（tod の空と海へ）。swap は布が画面を覆った最初の瞬間に 1 回呼ぶ */
  play(mode: 'in' | 'out', tod: NorenTod, swap: () => void): Promise<void> {
    if (this.busy) return Promise.resolve();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { swap(); return Promise.resolve(); }
    this.busy = true;
    const out = mode === 'out';
    const T = TOD[tod];
    const [sx, sy, sr, sc, sg] = T.sun;
    this.bg.style.background = out ? T.sky : INSIDE;
    this.sun.style.cssText = `display:${out ? 'block' : 'none'};left:calc(${(sx / 390) * 100}% - ${sr / 2}px);top:calc(${(sy / 844) * 100}% - ${sr / 2}px);width:${sr}px;height:${sr}px;background:${sc};box-shadow:0 0 ${sr}px ${sr / 2}px ${sg}`;
    this.sea.style.display = out ? 'block' : 'none'; this.sea.style.background = T.sea;
    this.horizon.style.display = out ? 'block' : 'none';
    this.refl.style.cssText = `display:${out ? 'block' : 'none'};left:calc(${(sx / 390) * 100}% - ${sr * 0.35}px);width:${sr * 0.7}px;background:repeating-linear-gradient(transparent 0 7px,${T.refl} 7px 9px);opacity:${sy > 400 ? 0.7 : 0.35}`;
    this.root.classList.remove('hidden', 'nf-out');
    this.root.classList.toggle('nf-notext', out); // 出るとき（裏から見る）は文字なし
    this.root.style.opacity = '1';
    this.draw(0, out);
    swap();
    return new Promise<void>((resolve) => {
      const t0 = performance.now();
      const step = (): void => {
        const t = Math.min(1, (performance.now() - t0) / (NOREN.sec * 1000));
        this.draw(t, out);
        if (t < 1) { requestAnimationFrame(step); return; }
        this.root.classList.add('nf-out');
        window.setTimeout(() => { this.root.classList.add('hidden'); this.root.classList.remove('nf-out'); this.busy = false; resolve(); }, NOREN.fadeOut * 1000);
      };
      requestAnimationFrame(step);
    });
  }

  private draw(t: number, out: boolean): void {
    const ps = pose(t);
    this.shapes.forEach((sh, i) => {
      const [a, b] = NOREN.panels[i], p = ps.P[i], cx = (a + b) / 2;
      const d = cloth(a, b, p);
      sh.d1.setAttribute('d', d); sh.d2.setAttribute('d', d); sh.shade.setAttribute('d', d);
      sh.shade.setAttribute('opacity', String(r1(0.15 + p[5] * 0.7)));
      const tx = r1(((p[0] + p[2]) / 2) * 0.3), ty = r1(-((p[1] + p[3]) / 2) * 0.12), sk = r1((p[2] - p[0]) * 0.04);
      sh.g.setAttribute('transform', `translate(${tx} ${ty}) translate(${cx} 300) skewX(${sk}) scale(${out ? -1 : 1} 1) translate(${-cx} -300)`);
    });
    this.cam.setAttribute('transform', `translate(0 ${r1(ps.ty)}) translate(195 420) scale(${Math.round(ps.s * 100) / 100}) translate(-195 -420)`);
    this.lamp.setAttribute('opacity', String(r1(0.55 + 0.45 * ps.open)));
    (this.svg as unknown as HTMLElement).style.cssText = `filter:blur(${r1(ps.blur)}px);opacity:${r1(1 - ps.fade)}`;
  }
}
