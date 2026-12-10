/**
 * 修正バッチ2 F4：吹き出し（会話）の基盤。
 * - 大きい版：画面下寄りに話し手の顔・名前・本文。吹き出し以外は半透明の黒。指す先がある段では、その要素の周りだけ穴を開けて明るく見せ、脈打つ輪を重ねる。
 *   段の種類：話（どこをタップしても次へ）／選ぶ（吹き出しの中のボタン。結果を Promise で返す）／操作させる（指した要素だけ押せる。押したら次の段へ）。
 * - 小型版（mini）：暗くしない。上部（#coach と同じ場所）、タップで閉じる・数秒で消える。潜水中用。
 * - (142)：説明・セリフは同時に 1 つだけ。小型吹き出しは待ち行列で順に出し、会話（大きい版）と
 *   危険の警告（Game の warn／danger トースト、setMiniHold）が来たら中断して座を譲り、終わったら出し直す。
 * 台本は game/talks.ts。ここは見た目と進行だけ。
 */

export type Who = 'editor' | 'okami' | 'gen';

export type TalkLine = {
  who: Who;
  text: string;
  /** 話者名の上書き（注文した客など、Who にない話者用。顔は who のものを使う） */
  name?: string;
  /** 顔の見た目の種（注文した客など。同じ数なら同じ顔）。指定すると who の顔の代わりに、その人用の似顔を出す */
  face?: number;
  /** CSS セレクタ。指す先（穴を開けて輪を重ねる） */
  target?: string;
  /** 'tap'（既定）＝どこをタップしても次へ／'click'＝指した要素を押したら次へ／'event:名前'＝emit(名前) で次へ */
  wait?: 'tap' | 'click' | `event:${string}`;
  /** 選ぶ段：吹き出しの中のボタン（押した id が結果の choice になる） */
  choices?: { id: string; label: string }[];
  /** この段に入る前に呼ぶ処理の名前（run の hooks から引く。例：しおさい亭を閉じる） */
  pre?: string;
};

export type MiniLine = { who: Who; text: string; target?: string; /** (125)：話者名の上書き（依頼者など、Who にない話者用。顔は who のものを使う） */ name?: string; /** 話し手を示さない（顔も名前も出さず、文だけ） */ anon?: boolean };

export type TalkResult = { done: boolean; skipped: boolean; choice?: string };
export type TalkHooks = Record<string, () => void | Promise<void>>;

export const WHO: Record<Who, { name: string }> = {
  editor: { name: '編集長' },
  okami: { name: '女将のハルさん' },
  gen: { name: '漁師のゲンさん' },
};

/** 手続き描画の簡単な似顔（SVG）。 */
/** 客・町の人用の似顔。n で髪・肌・服・帽子・背景が変わる（同じ n なら同じ顔） */
export function guestFaceSvg(n: number): string {
  const k = Math.abs(Math.floor(n));
  const skins = ['#f3cfae', '#e8b894', '#f6d9bd', '#d9a67e'], hairs = ['#2a2420', '#5a4636', '#8a8a8a', '#7a3a1e', '#1c1c24'];
  const shirts = ['#4f7fa8', '#b5523a', '#5a8a5a', '#8a6aa8', '#c89a3a', '#3a6a7a'], bgs = ['#2c6a8a', '#8a5a3a', '#3a6a52', '#6a4a7a', '#7a6a3a'];
  const skin = skins[k % skins.length], hair = hairs[(k >> 2) % hairs.length], shirt = shirts[(k >> 1) % shirts.length], bg = bgs[(k >> 3) % bgs.length];
  const hat = k % 3 === 0 ? `<path d="M13 22c0-9 7-13 15-13s15 4 15 13z" fill="${shirts[(k + 2) % shirts.length]}"/><path d="M11 23h34" stroke="${shirts[(k + 2) % shirts.length]}" stroke-width="3" stroke-linecap="round"/>` : `<path d="M15 27c-1-11 6-16 13-16s14 5 13 16c-2-6-7-9-13-9s-11 3-13 9z" fill="${hair}"/>`;
  return `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="${bg}"/><path d="M10 56c2-12 10-16 18-16s16 4 18 16z" fill="${shirt}"/><ellipse cx="28" cy="29" rx="12" ry="13.5" fill="${skin}"/>${hat}<circle cx="21" cy="30" r="2" fill="#2a2a2a"/><circle cx="35" cy="30" r="2" fill="#2a2a2a"/><path d="M23 37q5 3 10 0" fill="none" stroke="#8a4b3a" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}

export function faceSvg(who: Who): string {
  const skin = '#f3cfae';
  const base = (inner: string, bg: string) => `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="${bg}"/>${inner}</svg>`;
  const eyes = '<circle cx="21" cy="29" r="2" fill="#2a2a2a"/><circle cx="35" cy="29" r="2" fill="#2a2a2a"/>';
  if (who === 'editor') {
    return base(`<path d="M10 56c2-12 10-16 18-16s16 4 18 16z" fill="#34506a"/><path d="M24 40l4 8 4-8z" fill="#fff"/><ellipse cx="28" cy="29" rx="12" ry="13.5" fill="${skin}"/><path d="M15 26c0-10 7-14 13-14s13 4 13 14c-3-5-8-7-13-7s-10 2-13 7z" fill="#3a2e28"/>${eyes}<g fill="none" stroke="#222" stroke-width="1.6"><circle cx="21" cy="29" r="5"/><circle cx="35" cy="29" r="5"/><path d="M26 29h4"/></g><path d="M23 38q5 3 10 0" fill="none" stroke="#8a4b3a" stroke-width="1.6" stroke-linecap="round"/>`, '#2c6a8a');
  }
  if (who === 'okami') {
    return base(`<path d="M10 56c2-12 10-16 18-16s16 4 18 16z" fill="#e8e0d0"/><path d="M20 42h16l2 14H18z" fill="#fff"/><ellipse cx="28" cy="29" rx="12" ry="13.5" fill="${skin}"/><path d="M15 28c-1-11 6-17 13-17s14 6 13 17c-2-6-7-9-13-9s-11 3-13 9z" fill="#5a4636"/><circle cx="28" cy="9" r="5" fill="#5a4636"/>${eyes}<circle cx="19" cy="34" r="2.6" fill="#f0a090" opacity=".6"/><circle cx="37" cy="34" r="2.6" fill="#f0a090" opacity=".6"/><path d="M23 37q5 4 10 0" fill="none" stroke="#a04a3a" stroke-width="1.6" stroke-linecap="round"/>`, '#8a5a3a');
  }
  return base(`<path d="M10 56c2-12 10-16 18-16s16 4 18 16z" fill="#c8602a"/><ellipse cx="28" cy="29" rx="12" ry="13.5" fill="#d9a67e"/><path d="M14 24c0-9 6-13 14-13s14 4 14 13z" fill="#27465a"/><path d="M12 24h32l-3 3H15z" fill="#1c3444"/>${eyes}<path d="M17 34c2 10 9 12 11 12s9-2 11-12c-3 3-7 4-11 4s-8-1-11-4z" fill="#d8d8d8"/><path d="M23 37q5 2 10 0" fill="none" stroke="#8a4b3a" stroke-width="1.4" stroke-linecap="round"/>`, '#3a6a52');
}

/** 吹き出し 1 つに収まらない長さを、句点で 2〜3 段に分ける（自動）。 */
export function splitText(text: string, max = 46): string[] {
  const sentences = text.match(/[^。！？]+[。！？]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  for (let lim = max; lim < 400; lim += 8) {
    const out: string[] = [];
    for (const s of sentences) {
      if (out.length && out[out.length - 1].length + s.length <= lim) out[out.length - 1] += s;
      else out.push(s);
    }
    if (out.length <= 3) return out;
  }
  return [text];
}

type Run = { lines: TalkLine[]; i: number; res: (r: TalkResult) => void; hooks?: TalkHooks; choice?: string; shownAt: number; missing: number; litAt?: number };

/** (142)：小型吹き出しの 1 まとまり（待ち行列の単位） */
type MiniSeq = { lines: MiniLine[]; sec: number; onDone?: () => void };

/** F3-5 (69)：小型吹き出しの 1 段の時間（秒）。2 段目以降は miniSecNext */
/** swallowMs／swallowPx：スキップで閉じた直後の click を止める時間（ms）と範囲（px）。不具合 110 */
export const TALK = { miniSec: 4.5, miniSecNext: 4, swallowMs: 600, swallowPx: 48 };

export class TalkUI {
  private root: HTMLElement;
  private mini: HTMLElement;
  private cur: Run | null = null;
  private miniTimer = 0;
  private raf = 0;
  private lastRect = '';
  private waitSel: string | null = null;
  private waitEvent: string | null = null;
  private miniRing: HTMLElement;
  private miniQueue: MiniLine[] = [];
  /** (142)：小型吹き出しの待ち行列。表示中・会話中・警告の表示中に出番が来たものは、内容を落とさずここで待つ */
  private miniWait: MiniSeq[] = [];
  /** (142)：危険の警告が出ている間は true。小型吹き出しは座を譲り、警告が消えたら出し直す */
  private miniHold = false;
  private miniSec: number = TALK.miniSec;
  private miniFirst = true;
  private miniRaf = 0;
  private swallow: { x: number; y: number; until: number } | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'talk';
    this.root.className = 'hidden';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-live', 'polite');
    this.root.setAttribute('aria-label', '会話');
    this.root.innerHTML = '<div class="tk-dim"></div><div class="tk-ring"></div><div class="tk-box"><button type="button" class="tk-skip">スキップ</button><div class="tk-head"><span class="tk-face"></span><b class="tk-name"></b></div><p class="tk-text"></p><div class="tk-choices"></div><span class="tk-next" aria-hidden="true">▼</span></div>';
    parent.appendChild(this.root);
    this.mini = document.createElement('div');
    this.mini.id = 'talk-mini';
    this.mini.className = 'hidden';
    this.mini.setAttribute('role', 'status');
    this.mini.setAttribute('aria-live', 'polite');
    this.mini.innerHTML = '<span class="tk-face"></span><div><b class="tk-name"></b><p class="tk-text"></p></div><button type="button" class="tk-mini-skip" aria-label="説明をスキップ">スキップ ▶▶</button>';
    parent.appendChild(this.mini);

    const tap = (e: Event) => {
      if (!this.cur) return;
      const L = this.cur.lines[this.cur.i];
      if (!L || (L.choices && L.choices.length)) return;
      if (this.waitSel || this.waitEvent) return;
      if (performance.now() - this.cur.shownAt < 220) return;
      e.stopPropagation();
      void this.next();
    };
    this.root.querySelector('.tk-dim')!.addEventListener('click', tap);
    this.root.querySelector('.tk-box')!.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('button')) tap(e); });
    this.root.querySelector('.tk-skip')!.addEventListener('click', (e) => {
      e.stopPropagation();
      // 報酬の受け取りがこの先にあるときは、そこまで飛ばして止まる（受け取りまでスキップしない）
      const c = this.cur;
      const j = c ? c.lines.findIndex((l, n) => n > c.i && !!l.choices?.some((x) => x.id === 'claim')) : -1;
      if (c && j >= 0) { c.i = j - 1; void this.next(); return; }
      this.end(true);
    });
    // 「操作させる」段：指した要素を押したら次へ（要素が描き直されても追えるよう、document の捕捉で見る）
    document.addEventListener('click', (e) => {
      if (!this.cur || !this.waitSel) return;
      const t = e.target as Element | null;
      if (t && t.closest(this.waitSel)) window.setTimeout(() => void this.next(), 0);
    }, true);
    document.addEventListener('keydown', (e) => {
      if (!this.cur) return;
      const L = this.cur.lines[this.cur.i];
      if (e.key === 'Escape') { this.end(true); return; }
      if ((e.key === 'Enter' || e.key === ' ') && L && !L.choices?.length && !this.waitSel && !this.waitEvent && !(document.activeElement as HTMLElement | null)?.closest('.tk-skip')) { e.preventDefault(); void this.next(); }
    });
    this.mini.addEventListener('click', () => this.advanceMini());
    // F3-5 (69)：全部の段を飛ばして閉じる（onDone は呼ばない。一度きりの記録は呼び出し側が表示前に付けている）
    const skipBtn = this.mini.querySelector('.tk-mini-skip')!;
    // 別の指でスティックを押さえたままでもすぐ効くよう、pointerup でも閉じる（マルチタッチでは click が出ないことがある）
    // 不具合 110：pointerup で消すと、そのあとブラウザが出す互換の click が、消えた吹き出しの下の要素（HUD の図鑑ボタンなど）に落ちる。
    // 消した位置の近くで直後に来る click は捕捉フェーズで止める（スキップを押す前の通常の操作には影響しない）。
    skipBtn.addEventListener('pointerup', (ev) => { const e = ev as PointerEvent; e.stopPropagation(); this.swallow = { x: e.clientX, y: e.clientY, until: performance.now() + TALK.swallowMs }; this.hideMini(); });
    skipBtn.addEventListener('click', (e) => { e.stopPropagation(); this.hideMini(); });
    document.addEventListener('click', (e: MouseEvent) => {
      const s = this.swallow;
      if (!s) return;
      this.swallow = null;
      if (performance.now() > s.until || Math.hypot(e.clientX - s.x, e.clientY - s.y) > TALK.swallowPx) return;
      if ((e.target as Element | null)?.closest('.tk-mini-skip')) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
    this.miniRing = document.createElement('div');
    this.miniRing.id = 'talk-mini-ring';
    this.miniRing.className = 'hidden';
    parent.appendChild(this.miniRing);
  }

  get active(): boolean { return !!this.cur; }

  /** 台本を最初から出す。終わる（またはスキップされる）と解決する。 */
  run(lines: TalkLine[], hooks?: TalkHooks): Promise<TalkResult> {
    if (this.cur) this.end(true);
    // (142)：会話の間は小型吹き出しを中断し（内容は待ち行列の先頭に戻す）、会話が終わったら出し直す
    this.suspendMini();
    return new Promise((res) => {
      this.cur = { lines, i: -1, res, hooks, shownAt: 0, missing: 0 };
      this.root.classList.remove('hidden');
      this.loop();
      void this.next();
    });
  }

  /** 「event:名前」の段を進める。 */
  emit(name: string): void {
    if (this.cur && this.waitEvent === name) void this.next();
  }

  /** 強制的に閉じる（スキップ扱い）。 */
  abort(): void { if (this.cur) this.end(true); this.hideMini(); }

  private async next(): Promise<void> {
    const c = this.cur;
    if (!c) return;
    c.i++;
    this.waitSel = null; this.waitEvent = null;
    if (c.i >= c.lines.length) { this.end(false); return; }
    const L = c.lines[c.i];
    if (L.pre) {
      // F4-3 (87)：フックを待つ間（夜明けの演出など）は前の段の枠を残さず隠す
      this.root.classList.add('hidden');
      await c.hooks?.[L.pre]?.();
      if (this.cur !== c) return;
      this.root.classList.remove('hidden');
    }
    if (this.cur !== c) return;
    this.show(c, L);
  }

  private show(c: Run, L: TalkLine): void {
    c.shownAt = performance.now(); c.missing = 0; c.litAt = 0; this.lastRect = '';
    const r = this.root;
    r.querySelector('.tk-face')!.innerHTML = L.face !== undefined ? guestFaceSvg(L.face) : faceSvg(L.who);
    r.querySelector('.tk-name')!.textContent = L.name ?? WHO[L.who].name;
    r.querySelector('.tk-text')!.textContent = L.text;
    const box = r.querySelector<HTMLElement>('.tk-choices')!;
    box.innerHTML = '';
    for (const ch of L.choices ?? []) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + (ch === L.choices![0] ? 'pri' : 'sec'); b.textContent = ch.label;
      b.addEventListener('click', (e) => { e.stopPropagation(); c.choice = ch.id; void this.next(); });
      box.appendChild(b);
    }
    const wait = L.wait ?? (L.target && !L.choices ? 'tap' : 'tap');
    if (!L.choices?.length) {
      if (wait === 'click' && L.target) this.waitSel = L.target;
      else if (wait.startsWith('event:')) this.waitEvent = wait.slice(6);
    }
    // 報酬を受け取る段にはスキップを出さない
    r.querySelector<HTMLElement>('.tk-skip')!.style.display = L.choices?.some((x) => x.id === 'claim') ? 'none' : '';
    r.classList.toggle('choosing', !!L.choices?.length);
    r.classList.toggle('acting', !!this.waitSel || !!this.waitEvent);
    r.classList.toggle('pointing', !!L.target);
    if (L.target) document.querySelector(L.target)?.scrollIntoView({ block: 'nearest' });
    this.place();
  }

  private end(skipped: boolean): void {
    const c = this.cur;
    if (!c) return;
    this.cur = null; this.waitSel = null; this.waitEvent = null;
    this.root.classList.add('hidden'); this.root.classList.remove('predim');
    cancelAnimationFrame(this.raf);
    c.res({ done: !skipped, skipped, choice: c.choice });
    // (142)：会話で中断・待機していた小型吹き出しを出し直す
    this.pumpMini();
  }

  private loop(): void {
    cancelAnimationFrame(this.raf);
    const f = () => { if (!this.cur) return; this.place(); this.raf = requestAnimationFrame(f); };
    this.raf = requestAnimationFrame(f);
  }

  /** 穴・輪・吹き出しの位置（毎フレーム。レイアウトが動いても追う）。 */
  private place(): void {
    const c = this.cur;
    if (!c || c.i < 0 || c.i >= c.lines.length) return;
    const L = c.lines[c.i];
    const dim = this.root.querySelector<HTMLElement>('.tk-dim')!;
    const ring = this.root.querySelector<HTMLElement>('.tk-ring')!;
    const box = this.root.querySelector<HTMLElement>('.tk-box')!;
    const el = L.target ? document.querySelector<HTMLElement>(L.target) : null;
    const rc = el ? el.getBoundingClientRect() : null;
    const ok = !!rc && rc.width > 2 && rc.height > 2 && getComputedStyle(el!).visibility !== 'hidden';
    // しおさい亭の中を指す段：画面が見えるようになってから 1.1 秒は、暗幕も輪も出さずに店の中を見せる（そのあとで暗くして指す）
    const inKit = !!el?.closest('#kitchen');
    if (!ok) this.root.classList.toggle('predim', inKit);
    if (!ok) {
      ring.style.display = 'none'; dim.style.clipPath = ''; dim.classList.remove('clear');
      this.root.classList.remove('lit');
      box.classList.remove('top');
      // 操作させる段で指す先がいつまでも見つからないときは、詰まらないよう「話」に落とす
      if (L.target && this.waitSel && ++c.missing > 90) { this.waitSel = null; this.root.classList.remove('acting'); }
      return;
    }
    c.missing = 0;
    if (inKit) {
      c.litAt ||= performance.now();
      if (performance.now() - c.litAt < 1100) { this.root.classList.add('predim'); ring.style.display = 'none'; this.lastRect = ''; this.root.classList.remove('lit'); return; }
    }
    this.root.classList.remove('predim');
    const pad = 6;
    const x = rc!.left - pad, y = rc!.top - pad, w = rc!.width + pad * 2, h = rc!.height + pad * 2;
    const key = `${x | 0},${y | 0},${w | 0},${h | 0},${innerWidth},${innerHeight},${this.waitSel ? 1 : 0}`;
    if (key !== this.lastRect) {
      this.lastRect = key;
      ring.style.display = 'block';
      ring.style.left = `${x}px`; ring.style.top = `${y}px`; ring.style.width = `${w}px`; ring.style.height = `${h}px`;
      this.root.classList.add('lit');
      // 押させる段は、穴の部分だけ暗幕を抜いて指が通るようにする（それ以外は暗幕が受け止める）
      if (this.waitSel) {
        dim.classList.add('clear');
        dim.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x}px ${y}px, ${x}px ${y + h}px, ${x + w}px ${y + h}px, ${x + w}px ${y}px, ${x}px ${y}px)`;
      } else { dim.classList.add('clear'); dim.style.clipPath = ''; }
      box.classList.toggle('top', y + h / 2 > innerHeight * 0.52);
    }
  }

  // ------------------------------------------------------------ 小型版（潜水中）
  /** 暗くしない小さな吹き出し。タップで閉じる・sec 秒で消える。target があれば、その要素に脈打つ輪を重ねる（押せなくはしない）。 */
  showMini(who: Who, text: string, sec = 6, target?: string): void {
    this.showMiniSeq([{ who, text, target }], sec);
  }

  /**
   * 1〜2 段の小型吹き出し。タップか sec 秒で次の段へ、最後で閉じる。onDone は最後まで見たときだけ。
   * (142)：説明・セリフは同時に 1 つだけ。表示中・会話中・危険の警告の表示中は待ち行列に入り、
   * 前のものが閉じてから順に出る（以前は表示中の吹き出しを上書きして内容が落ちていた）。
   */
  showMiniSeq(lines: MiniLine[], sec: number = TALK.miniSec, onDone?: () => void): void {
    const seq: MiniSeq = { lines: lines.slice(), sec, onDone };
    if (this.cur || this.miniHold || this.miniQueue.length) { this.miniWait.push(seq); return; }
    this.startMiniSeq(seq);
  }

  private startMiniSeq(seq: MiniSeq): void {
    this.miniQueue = seq.lines.slice();
    this.miniSec = seq.sec;
    this.miniFirst = true;
    this.miniDone = seq.onDone;
    this.showMiniNow();
  }

  /** (142)：待ち行列の先頭を出す（会話中・警告中・表示中は出さない） */
  private pumpMini(): void {
    if (this.cur || this.miniHold || this.miniQueue.length) return;
    const next = this.miniWait.shift();
    if (next) this.startMiniSeq(next);
  }

  /**
   * (142)：表示中の小型吹き出しを中断し、残り（今の段から）を待ち行列の先頭に戻す。
   * 会話と危険の警告に座を譲るためのもの。出直すときは今の段を最初から（表示時間は数え直し）。
   */
  private suspendMini(): void {
    if (!this.miniQueue.length) return;
    const rest: MiniSeq = { lines: this.miniQueue.slice(), sec: this.miniSec, onDone: this.miniDone };
    window.clearTimeout(this.miniTimer);
    cancelAnimationFrame(this.miniRaf);
    this.miniQueue = [];
    this.miniDone = undefined;
    this.mini.classList.add('hidden');
    this.miniRing.classList.add('hidden');
    this.miniWait.unshift(rest);
  }

  /**
   * (142)：危険の警告の表示に合わせて Game から毎フレーム呼ばれる。
   * 警告が出たら表示中の小型吹き出しを中断して座を譲り、警告が消えたら中断していた吹き出しを出し直す。
   */
  setMiniHold(on: boolean): void {
    this.miniHold = on;
    if (on) this.suspendMini();
    else this.pumpMini();
  }

  private miniDone?: () => void;

  private showMiniNow(): void {
    const L = this.miniQueue[0];
    if (!L) { this.hideMiniEl(); this.pumpMini(); return; }
    this.mini.querySelector('.tk-face')!.innerHTML = faceSvg(L.who);
    this.mini.querySelector('.tk-name')!.textContent = L.name ?? WHO[L.who].name;
    this.mini.querySelector<HTMLElement>('.tk-face')!.style.display = L.anon ? 'none' : '';
    this.mini.querySelector<HTMLElement>('.tk-name')!.style.display = L.anon ? 'none' : '';
    this.mini.querySelector('.tk-text')!.textContent = L.text;
    this.mini.classList.remove('hidden');
    window.clearTimeout(this.miniTimer);
    // 2 段目以降は前の段を読み終えた人が多いので短く
    const sec = this.miniFirst ? this.miniSec : Math.min(this.miniSec, TALK.miniSecNext);
    this.miniFirst = false;
    this.miniTimer = window.setTimeout(() => this.advanceMini(), sec * 1000);
    cancelAnimationFrame(this.miniRaf);
    if (L.target) {
      const f = () => {
        if (this.mini.classList.contains('hidden')) return;
        const el = document.querySelector<HTMLElement>(L.target!);
        const rc = el?.getBoundingClientRect();
        if (el && rc && rc.width > 2 && rc.height > 2 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.hidden')) {
          const pad = 5, r = this.miniRing.style;
          r.left = `${rc.left - pad}px`; r.top = `${rc.top - pad}px`; r.width = `${rc.width + pad * 2}px`; r.height = `${rc.height + pad * 2}px`;
          this.miniRing.classList.remove('hidden');
        } else this.miniRing.classList.add('hidden');
        this.miniRaf = requestAnimationFrame(f);
      };
      f();
    } else this.miniRing.classList.add('hidden');
  }

  private advanceMini(): void {
    this.miniQueue.shift();
    if (this.miniQueue.length) { this.showMiniNow(); return; }
    const d = this.miniDone;
    this.miniDone = undefined;
    this.hideMiniEl();
    d?.();
    // (142)：待っている次の吹き出しを出す
    this.pumpMini();
  }

  /** 小型吹き出しの見た目とタイマーだけを消す（待ち行列は残す） */
  private hideMiniEl(): void {
    window.clearTimeout(this.miniTimer);
    cancelAnimationFrame(this.miniRaf);
    this.mini.classList.add('hidden');
    this.miniRing.classList.add('hidden');
  }

  /** 小型吹き出しを完全に消す（浮上・潜水の終了など。待ち行列も捨てる） */
  hideMini(): void {
    this.hideMiniEl();
    this.miniQueue = [];
    this.miniWait = [];
    this.miniDone = undefined;
  }

  get miniOpen(): boolean { return !this.mini.classList.contains('hidden'); }
}
