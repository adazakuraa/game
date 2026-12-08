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
    this.root.innerHTML = `<div class="dl-page">
      <div class="dl-head"><span class="dl-kick">DIVE LOG</span><span class="dl-no">No.${no}</span></div>
      <div class="dl-name" id="ld-name">${esc(info.name)}</div>
      <div class="dl-sheet">${info.rows.map(([k]) => `<div class="dl-row"><span class="dl-k">${esc(k)}</span><span class="dl-v"></span></div>`).join('')}<div class="dl-wait" aria-hidden="true">準備中 ▍</div></div>
      <div class="dl-msg"><i>編集長のひとこと</i>${esc(EDITOR_TIPS[ti])}</div>
    </div>`;
    const rows = [...this.root.querySelectorAll<HTMLElement>('.dl-row')];
    const vals = rows.map((r) => r.querySelector<HTMLElement>('.dl-v')!);
    const wait = this.root.querySelector<HTMLElement>('.dl-wait')!;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.root.classList.remove('hidden', 'dl-out', 'dl-on');
    void this.root.offsetWidth;
    this.root.classList.add('dl-on');
    const t0 = performance.now();
    const writeEnd = (info.rows.length - 1) * DIVE_LOG.rowGap + DIVE_LOG.rowWrite;
    let ready = false, holdFrom = 0, outFrom = 0, raf = 0;
    return new Promise<void>((resolve) => {
      const step = (): void => {
        const now = performance.now();
        if (holdFrom) {
          // 書き込み（1 行ずつ、文字を左から）
          const s = (now - holdFrom) / 1000;
          info.rows.forEach(([, v], i) => {
            const k = reduce ? 1 : Math.max(0, Math.min(1, (s - i * DIVE_LOG.rowGap) / DIVE_LOG.rowWrite));
            const n = Math.ceil(v.length * k);
            if (vals[i].textContent!.length !== n) vals[i].textContent = v.slice(0, n);
            rows[i].classList.toggle('in', k > 0);
          });
          // 待ち：最低の長さと準備の両方がそろったら出へ。書き終えても準備がまだなら「準備中」を点滅
          const minOk = s >= DIVE_LOG.minSec;
          wait.classList.toggle('on', !outFrom && s >= writeEnd && !ready && Math.floor(s / (DIVE_LOG.blink / 2)) % 2 === 0);
          if (!outFrom && minOk && ready) {
            outFrom = now;
            info.rows.forEach(([, v], i) => { vals[i].textContent = v; rows[i].classList.add('in'); });
            wait.classList.remove('on');
            this.root.classList.add('dl-out');
          }
        } else if (now - t0 >= DIVE_LOG.inSec * 1000) {
          holdFrom = now;
          void onIn().catch(() => undefined).then(() => { ready = true; });
        }
        if (outFrom && now - outFrom >= DIVE_LOG.outSec * 1000) {
          cancelAnimationFrame(raf);
          this.root.classList.add('hidden');
          this.root.classList.remove('dl-on', 'dl-out');
          this.busy = false;
          resolve();
          return;
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
  }
}
