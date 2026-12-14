/**
 * ダイブ開始の内訳の記録（実機で「どこで固まるか」を切り分けるため。2026-12-14）。
 * 毎回、軽く記録して localStorage（blue-depths-divestart-v1、直近 8 回）に残す。URL に ?perf=1 を付けると、
 * 潜水が始まって 6 秒後に内訳を画面の隅に出す（タップで消える）。ゲームの動きは変えない。
 *  stages：段の名前 → 開始からの ms と、その段の長さ（同期で止まった時間）
 *  gaps：開始から 12 秒間の「コマの間隔が 120ms を超えた」ところ（開始からの ms, 間隔 ms）
 *  newProgs：暗転が明けたあとに作られたシェーダの数（0 が理想。増えると潜水中にカクつく）
 */
const KEY = 'blue-depths-divestart-v1';
export interface DiveProbeReport {
  at: string; area: string; ua: string; stages: [string, number, number][]; gaps: [number, number][]; readyMs: number; newProgs: number;
}
export class DiveProbe {
  private t0 = 0;
  private stages: [string, number, number][] = [];
  private gaps: [number, number][] = [];
  private area = '';
  private running = false;
  private progs0 = 0;

  constructor(private getProgramCount: () => number) {}

  begin(area: string): void {
    this.t0 = performance.now();
    this.stages = [];
    this.gaps = [];
    this.area = area;
    this.running = true;
    this.progs0 = 0;
    let last = this.t0;
    const loop = (): void => {
      const n = performance.now();
      if (n - last > 120) this.gaps.push([Math.round(last - this.t0), Math.round(n - last)]);
      last = n;
      if (this.running && n - this.t0 < 12000) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** 同期の段を計る（例外はそのまま通す） */
  time<T>(name: string, fn: () => T): T {
    const t = performance.now();
    try { return fn(); } finally { this.stages.push([name, Math.round(t - this.t0), Math.round((performance.now() - t) * 10) / 10]); }
  }

  /** 非同期の段の節目（長さ 0 の印） */
  mark(name: string): void {
    if (this.running) this.stages.push([name, Math.round(performance.now() - this.t0), 0]);
  }

  /** 暗転が明けた時点 */
  ready(): void {
    if (!this.running) return;
    this.mark('操作可能（暗転が明けた）');
    this.progs0 = this.getProgramCount();
    window.setTimeout(() => this.finish(), 6000);
  }

  private finish(): void {
    if (!this.running) return;
    this.running = false;
    const ready = this.stages.find((s) => s[0].startsWith('操作可能'));
    const rep: DiveProbeReport = {
      at: new Date().toISOString(), area: this.area, ua: navigator.userAgent.slice(0, 120),
      stages: this.stages, gaps: this.gaps, readyMs: ready ? ready[1] : -1, newProgs: Math.max(0, this.getProgramCount() - this.progs0),
    };
    (window as unknown as Record<string, unknown>).__diveStartReport = rep;
    try {
      const old = JSON.parse(localStorage.getItem(KEY) ?? '[]') as DiveProbeReport[];
      localStorage.setItem(KEY, JSON.stringify([...old, rep].slice(-8)));
    } catch { /* 保存できなくても続ける */ }
    if (/[?&]perf=1/.test(location.search)) this.show(rep);
  }

  private show(r: DiveProbeReport): void {
    const el = document.createElement('pre');
    el.style.cssText = 'position:fixed;left:4px;top:4px;z-index:99999;margin:0;padding:6px 8px;max-width:92vw;max-height:70vh;overflow:auto;background:#000c;color:#9ff;font:10px/1.35 monospace;border-radius:6px;white-space:pre-wrap';
    el.textContent = [`ダイブ開始 ${r.area}  操作可能まで ${r.readyMs}ms  あとから作られたシェーダ ${r.newProgs}`,
      ...r.stages.map(([n, t, d]) => `${String(t).padStart(6)}ms  ${n}${d ? '  ' + d + 'ms' : ''}`),
      `止まったコマ（開始ms,間隔ms）: ${r.gaps.map((g) => g.join(',')).join(' / ') || 'なし'}`, '（タップで消える）'].join('\n');
    el.onclick = () => el.remove();
    document.body.appendChild(el);
  }
}
