/**
 * 潜る前のローディング（2026-12-08 決定：ダイブログ）。
 * 撮影記録の帳面に、その回の条件（日付・天気・ポイント・水深・タンク・まかない）が 1 行ずつ書き込まれる。
 *
 * 「入り → 待ち → 出」の 3 段。
 * - 入り（DIVE_LOG.inSec）：選択画面の上に帳面が明ける。終わったら onIn() を呼び、潜水の準備を始めてもらう（準備の完了を返す）。
 * - 待ち：書き込みを最低 DIVE_LOG.minSec 見せ、かつ準備が終わるまで続く。書き終えても準備が終わらないときは最後の行に「準備中」が点滅する。
 * - 出（DIVE_LOG.outSec）：帳面が上へ抜けながら暗くなる。最後の色は暗転の幕（#fade）と同じなので、そのあと幕が明けて海の中へ。
 * 準備が早く終わっても演出は途中で切れない（以前は 2 秒で画面が消え、現像の途中で切れることがあった）。
 * 「出発」の判は付けない（2026-12-08 本人決定）。
 */
export const DIVE_LOG = {
  /** 入り s */
  inSec: 0.35,
  /** 待ちの最低の長さ s（書き込みが終わって一呼吸置くまで） */
  minSec: 1.8,
  /** 出 s */
  outSec: 0.6,
  /**
   * 入水地点の近くの写真風モデルの先読みの上限 ms（入りの後から数える。入り 0.35 s＋これ＋出 0.6 s＋幕 ≒ 全体で約 5 秒）。
   * 固定では待たず、近い種（`LOD.preload`＝12 m 以内）の本体が全部そろった時点で打ち切る（そろわなければこの上限）。収まらない分は入水後に続く。
   */
  preloadMs: 3800,
  /** 1 行ずつ書き始める間隔 s／1 行を書く長さ s */
  rowGap: 0.2, rowWrite: 0.3,
  /** 「準備中」の点滅の周期 s */
  blink: 0.8,
};

/** 編集長のひとこと（毎回ひとつ。前回と同じものは続けて出さない） */
export const EDITOR_TIPS = [
  '生き物の正面から、画面いっぱいに。近づきすぎると逃げるぞ。',
  '珍しいのは群れの外れにいる。よく見ろ。',
  '同じ魚でも、横からと正面からじゃ値段が違う。',
  '慌てて近づくな。じっと待てば向こうから来る。',
  'エアは早めに見ておけ。いい写真は、生きて帰ってからだ。',
];

export type DiveLogInfo = { no: number; name: string; rows: [string, string][] };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export class DiveLog {
  private busy = false;
  private lastTip = -1;

  constructor(private root: HTMLElement) {}

  get playing(): boolean { return this.busy; }

  /** onIn は入りが終わったときに 1 回呼ばれ、準備の完了（Promise）を返す。戻り値は出が終わって画面が暗くなったとき */
  play(info: DiveLogInfo, onIn: () => Promise<unknown>): Promise<void> {
    this.busy = true;
    let ti = Math.floor(Math.random() * EDITOR_TIPS.length);
    if (ti === this.lastTip) ti = (ti + 1) % EDITOR_TIPS.length;
    this.lastTip = ti;
    const no = String(Math.max(1, info.no)).padStart(3, '0');
    // 書き込みは CSS のアニメーション（不透明度と transform だけ）で動かす。潜水の準備（シーンを組む・シェーダを温める）で
    // メインのスレッドが詰まっても、合成のスレッドで動くので止まらない（2026-12-08：以前は 1 文字ずつ JS で書いていて、重いとカクついた）
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = (i: number) => (reduce ? 0 : DIVE_LOG.inSec + i * DIVE_LOG.rowGap);
    this.root.innerHTML = `<div class="dl-page">
      <div class="dl-head"><span class="dl-kick">DIVE LOG</span><span class="dl-no">No.${no}</span></div>
      <div class="dl-name" id="ld-name">${esc(info.name)}</div>
      <div class="dl-sheet">${info.rows.map(([k, v], i) => `<div class="dl-row" style="--dl-d:${delay(i)}s;--dl-w:${reduce ? 0 : DIVE_LOG.rowWrite}s"><span class="dl-k">${esc(k)}</span><span class="dl-v">${esc(v)}</span></div>`).join('')}<div class="dl-wait" aria-hidden="true">準備中 ▍</div></div>
      <div class="dl-msg"><i>編集長のひとこと</i>${esc(EDITOR_TIPS[ti])}</div>
    </div>`;
    const wait = this.root.querySelector<HTMLElement>('.dl-wait')!;
    wait.style.setProperty('--dl-blink', `${DIVE_LOG.blink}s`);
    this.root.classList.remove('hidden', 'dl-out', 'dl-on');
    void this.root.offsetWidth;
    this.root.classList.add('dl-on');
    const t0 = performance.now();
    const writeEnd = DIVE_LOG.inSec + (info.rows.length - 1) * DIVE_LOG.rowGap + DIVE_LOG.rowWrite;
    let ready = false, started = false, outFrom = 0;
    return new Promise<void>((resolve) => {
      const step = (): void => {
        const now = performance.now(), s = (now - t0) / 1000;
        // 入りが終わったら潜水の準備を始めてもらう
        if (!started && s >= DIVE_LOG.inSec) { started = true; void Promise.resolve().then(() => onIn()).catch(() => undefined).then(() => { ready = true; }); } // onIn が同期で例外を投げても、この更新（rAF）の連鎖を止めない
        // 書き終えても準備がまだなら「準備中」を点滅（点滅そのものは CSS）
        if (!outFrom) wait.classList.toggle('on', s >= writeEnd && !ready);
        // 待ち：最低の長さ（入り＋minSec）と準備の両方がそろったら出へ
        if (!outFrom && started && ready && s >= DIVE_LOG.inSec + DIVE_LOG.minSec) {
          outFrom = now;
          wait.classList.remove('on');
          this.root.classList.add('dl-out');
        }
        if (outFrom && now - outFrom >= DIVE_LOG.outSec * 1000) {
          this.root.classList.add('hidden');
          this.root.classList.remove('dl-on', 'dl-out');
          this.busy = false;
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
}
