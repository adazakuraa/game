/**
 * しおさい亭の出入りの演出（N7 改：暖簾を頭でくぐる。下の文字なし・1.7 秒）。
 * 入るとき：外の暖簾をくぐって、店の中へ（奥は店の画面と同じ暗い木の色、上に提灯 3 つ分の小さな明かり）。
 * 出るとき（2026-12-08）：くぐった先は外の景色ではなく、ホーム画面そのもの（後ろの画面をぼかして暗くし、抜けるにつれてピントが合う）。
 *   暖簾は店の中から見た裏側なので、外の光を背にして暗く少し青みに寄せ、縁に海の青い光がにじむ（逆光）。
 * 暖簾の色は店の画面の暖簾（#kitchen .noren：茶色・生成りの字）と同じ。暖簾の高さは NOREN.lift で上へずらす。
 * 入るときは暖簾の布そのものが画面いっぱいに広がって切り替わりを隠す。切り替え（swap）は演出の最初に行う。
 * 数値は NOREN にまとめる。設計と見本は docs/ui-proposals/round7/N7-Duck.dc.html、色と高さの見直しは DESIGN.md（2026-12-08）。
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
  /** 暖簾を上へずらす量（390×844 の座標）。入るとき・出るとき */
  lift: { in: -90, out: -150 },
  /** 出るとき：後ろのホーム画面のぼかし px と明るさ（最初 → 抜けたあと） */
  backBlur: 10, backDim: 0.45,
};

/** 布の色：入るとき＝店の暖簾と同じ茶色、出るとき＝裏から見た逆光の暗い色 */
const CLOTH = { front: ['#7a4a32', '#5a3626'], back: ['#553a2c', '#2b2427'], text: '#f5ecd9', rim: '#8fe3ee', rimOpacity: 0.32 };
/** 店の中：店の画面（#kitchen の背景）と同じ暗い木の色に、提灯 3 つ分の小さな明かり */
const INSIDE = [21, 50, 79].map((x) => `radial-gradient(circle at ${x}% 21%,rgba(255,214,160,.30) 0,rgba(255,214,160,0) 13%)`).join(',') + ',radial-gradient(ellipse at 50% 55%,#4a3a2c 0,#30251d 35%,#1d1712 70%,#120e0b 100%)';

const cl = (x: number) => Math.max(0, Math.min(1, x));
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const ez = (x: number) => x * x * (3 - 2 * x);
const ease = ez;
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
  private lamp: SVGElement;
  private cam: SVGElement;
  private svg: SVGElement;
  private stops: SVGStopElement[];
  private shapes: { d1: SVGElement; d2: SVGElement; shade: SVGElement; rim: SVGElement; g: SVGElement }[] = [];
  private busy = false;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'noren-fx';
    this.root.className = 'hidden';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `<div class="nf-bg"></div>
      <svg class="nf-svg" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="nf-ai" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${CLOTH.front[0]}"/><stop offset="1" stop-color="${CLOTH.front[1]}"/></linearGradient>
          <pattern id="nf-wv" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="1" height="3" fill="rgba(255,255,255,.035)"/><rect y="2" width="3" height="1" fill="rgba(0,0,0,.08)"/></pattern>
          <linearGradient id="nf-fold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></linearGradient>
          <radialGradient id="nf-lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f0dcc0" stop-opacity=".35"/><stop offset="1" stop-color="#f0dcc0" stop-opacity="0"/></radialGradient>
          <filter id="nf-gl" x="-30%" y="-10%" width="160%" height="130%"><feGaussianBlur stdDeviation="4"/></filter>
        </defs>
        <g class="nf-cam">
          <rect class="nf-lamp" x="0" y="600" width="390" height="244" fill="url(#nf-lamp)"/>
          <rect x="14" y="144" width="362" height="9" rx="4" fill="#7b6040"/><rect x="14" y="144" width="362" height="3" rx="1.5" fill="#a98a5d"/>
          ${NOREN.panels.map((_, i) => `<g class="nf-p"><path class="nf-rim" fill="none" stroke="${CLOTH.rim}" stroke-opacity="${CLOTH.rimOpacity}" stroke-width="6" filter="url(#nf-gl)"/><path class="nf-d1" fill="url(#nf-ai)"/><path class="nf-d2" fill="url(#nf-wv)"/><path class="nf-sh" fill="url(#nf-fold)"/><g class="nf-t"><text x="${(NOREN.panels[i][0] + NOREN.panels[i][1]) / 2}" y="320" text-anchor="middle" font-family="Shippori Mincho, serif" font-weight="800" font-size="56" fill="${CLOTH.text}">${CHARS[i]}</text></g></g>`).join('')}
        </g>
      </svg>`;
    host.appendChild(this.root);
    const q = <T extends Element>(s: string) => this.root.querySelector(s) as unknown as T;
    this.bg = q('.nf-bg');
    this.lamp = q('.nf-lamp'); this.cam = q('.nf-cam'); this.svg = q('.nf-svg');
    this.stops = [...this.root.querySelectorAll<SVGStopElement>('#nf-ai stop')];
    this.root.querySelectorAll('.nf-p').forEach((g) => this.shapes.push({ d1: g.querySelector('.nf-d1')!, d2: g.querySelector('.nf-d2')!, shade: g.querySelector('.nf-sh')!, rim: g.querySelector('.nf-rim')!, g: g.querySelector('.nf-t')! }));
  }

  get playing(): boolean { return this.busy; }

  /** mode 'in'：外から入る。'out'：店から出る（くぐった先はホーム画面）。swap は演出の最初に 1 回呼ぶ。tod は今は使わない（呼び出し側の互換のため残す） */
  play(mode: 'in' | 'out', tod: NorenTod, swap: () => void): Promise<void> {
    if (this.busy) return Promise.resolve();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { swap(); return Promise.resolve(); }
    this.busy = true;
    const out = mode === 'out';
    // 出るとき：背景を透かして、後ろのホーム画面をぼかす（swap で店が閉じ、ホームが後ろに来る）
    this.root.classList.toggle('nf-back', out);
    this.bg.style.background = out ? 'transparent' : INSIDE;
    const cols = out ? CLOTH.back : CLOTH.front;
    this.stops[0].setAttribute('stop-color', cols[0]); this.stops[1].setAttribute('stop-color', cols[1]);
    this.shapes.forEach((sh) => { (sh.rim as unknown as HTMLElement).style.display = out ? '' : 'none'; });
    (this.lamp as unknown as HTMLElement).style.display = out ? 'none' : '';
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
        window.setTimeout(() => { this.root.classList.add('hidden'); this.root.classList.remove('nf-out'); this.setBack(''); this.busy = false; resolve(); }, NOREN.fadeOut * 1000);
      };
      requestAnimationFrame(step);
    });
  }

  private setBack(f: string): void {
    const s = this.bg.style as CSSStyleDeclaration & { webkitBackdropFilter?: string };
    s.backdropFilter = f; s.webkitBackdropFilter = f;
  }

  private draw(t: number, out: boolean): void {
    const ps = pose(t);
    const lift = out ? NOREN.lift.out : NOREN.lift.in;
    this.shapes.forEach((sh, i) => {
      const [a, b] = NOREN.panels[i], p = ps.P[i], cx = (a + b) / 2;
      const d = cloth(a, b, p);
      sh.d1.setAttribute('d', d); sh.d2.setAttribute('d', d); sh.shade.setAttribute('d', d); sh.rim.setAttribute('d', d);
      sh.shade.setAttribute('opacity', String(r1(0.15 + p[5] * 0.7)));
      const tx = r1(((p[0] + p[2]) / 2) * 0.3), ty = r1(-((p[1] + p[3]) / 2) * 0.12), sk = r1((p[2] - p[0]) * 0.04);
      sh.g.setAttribute('transform', `translate(${tx} ${ty}) translate(${cx} 300) skewX(${sk}) scale(${out ? -1 : 1} 1) translate(${-cx} -300)`);
    });
    this.cam.setAttribute('transform', `translate(0 ${r1(ps.ty + lift)}) translate(195 420) scale(${Math.round(ps.s * 100) / 100}) translate(-195 -420)`);
    this.lamp.setAttribute('opacity', String(r1(0.55 + 0.45 * ps.open)));
    (this.svg as unknown as HTMLElement).style.cssText = `filter:blur(${r1(ps.blur)}px);opacity:${r1(1 - ps.fade)}`;
    if (out) {
      // 奥のホーム：最初はぼけて暗く、暖簾を抜けるにつれてピントが合って明るくなる
      const k = ease(seg(t, 0.3, 1));
      this.setBack(`blur(${r1(NOREN.backBlur * (1 - k))}px) brightness(${Math.round((NOREN.backDim + (1 - NOREN.backDim) * k) * 100) / 100})`);
    }
  }
}
