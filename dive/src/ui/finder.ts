/**
 * ホームの「ダイブ」→ ダイブ先の選択への演出（2026-12-08 決定：ファインダー＋暗転、1.4 秒）。
 * 画面の四隅からファインダーの角が寄りながら（寄るほど薄くなる）画面が薄く暗くなる。
 * いちばん暗いところで選択画面に替わり（swap）、明けながら写真の枠が「現像」の光で現れ（#home-hero の .dev の動き）、
 * 角がその枠（写真の四隅の印）に収まって消える。ホーム画面・選択画面そのものは変えない。
 * 数値は FINDER にまとめる。見本は会話の修正イメージ（アーティファクト「場面切り替え演出 修正イメージ」）。
 */
export const FINDER = {
  /** 全体の長さ s */
  sec: 1.4,
  /** 選択画面に入れ替える時刻（0〜1。真っ暗のあいだ） */
  swapAt: 0.52,
  /** 角の長さ px（始め → 枠に収まったとき） */
  len: [44, 20] as [number, number],
  /** 角の線の太さ px（始め → 枠） */
  width: [2.2, 1.4] as [number, number],
  /** 始めの角の位置（画面の端からの距離 px） */
  inset: 10,
  /** 暗転のいちばん暗いところの濃さ（0〜1。1 で真っ暗）。2026-12-08 薄い暗転に */
  dim: 0.45,
  /** 角が枠に収まったときの濃さ（始めを 1 として）。絞られるにつれて薄くなる */
  fadeTo: 0.3,
};

const cl = (x: number) => Math.max(0, Math.min(1, x));
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const ez = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** 角を収める先（画面上の座標）。左上と右下 */
export type FinderTarget = { x0: number; y0: number; x1: number; y1: number };

export class FinderFx {
  private root: HTMLElement;
  private cv: HTMLCanvasElement;
  private busy = false;

  constructor(private host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'finder-fx';
    this.root.className = 'hidden';
    this.root.setAttribute('aria-hidden', 'true');
    this.cv = document.createElement('canvas');
    this.root.appendChild(this.cv);
    host.appendChild(this.root);
  }

  get playing(): boolean { return this.busy; }

  /** target は画面（viewport）座標。swap は真っ暗のあいだに 1 回呼ぶ */
  play(target: FinderTarget | null, swap: () => void): Promise<void> {
    if (this.busy) return Promise.resolve();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !target) { swap(); return Promise.resolve(); }
    this.busy = true;
    const hr = this.host.getBoundingClientRect();
    const W = hr.width, H = hr.height, dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    const g = this.cv.getContext('2d')!;
    const T = { x0: target.x0 - hr.left, y0: target.y0 - hr.top, x1: target.x1 - hr.left, y1: target.y1 - hr.top };
    this.root.classList.remove('hidden');
    let swapped = false;
    return new Promise<void>((resolve) => {
      const t0 = performance.now();
      const step = (): void => {
        const t = Math.min(1, (performance.now() - t0) / (FINDER.sec * 1000));
        if (!swapped && t >= FINDER.swapAt) { swapped = true; swap(); }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        // 薄い暗転（2026-12-08：ガッツリ暗くしない）：角が寄るあいだに少し暗く → いちばん暗いところ（FINDER.dim）で入れ替え → 明ける
        const dk = FINDER.dim * Math.max(ez(seg(t, 0, 0.36)) * 0.6, ez(seg(t, 0.3, 0.5))) * (1 - ez(seg(t, 0.56, 0.95)));
        if (dk > 0) { g.fillStyle = `rgba(0,0,0,${dk})`; g.fillRect(0, 0, W, H); }
        // 角：画面の四隅から、写真の四隅の印へ。収まるときに少しだけ弾む
        const m = ez(seg(t, 0.04, 0.46)), bump = Math.sin(seg(t, 0.56, 0.7) * Math.PI) * 4, i = FINDER.inset;
        const x0 = lerp(i, T.x0, m) - bump, y0 = lerp(i, T.y0, m) - bump, x1 = lerp(W - i, T.x1, m) + bump, y1 = lerp(H - i, T.y1, m) + bump;
        // 角は絞られるにつれて色も薄くなる（2026-12-08）
        const a = seg(t, 0, 0.08) * (1 - seg(t, 0.8, 1)) * lerp(1, FINDER.fadeTo, m);
        if (a > 0) {
          const L = lerp(FINDER.len[0], FINDER.len[1], m);
          g.strokeStyle = `rgba(255,255,255,${a * 0.9})`;
          g.lineWidth = lerp(FINDER.width[0], FINDER.width[1], m);
          g.beginPath();
          g.moveTo(x0, y0 + L); g.lineTo(x0, y0); g.lineTo(x0 + L, y0);
          g.moveTo(x1 - L, y0); g.lineTo(x1, y0); g.lineTo(x1, y0 + L);
          g.moveTo(x1, y1 - L); g.lineTo(x1, y1); g.lineTo(x1 - L, y1);
          g.moveTo(x0 + L, y1); g.lineTo(x0, y1); g.lineTo(x0, y1 - L);
          g.stroke();
        }
        if (t < 1) { requestAnimationFrame(step); return; }
        g.clearRect(0, 0, W, H);
        this.root.classList.add('hidden');
        this.busy = false;
        resolve();
      };
      requestAnimationFrame(step);
    });
  }
}
