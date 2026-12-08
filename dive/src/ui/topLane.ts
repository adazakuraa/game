/**
 * F4-6 (90)：画面の上の文言の列（上の列）。
 * 上の真ん中に出る要素（依頼の進み・チュートリアルのコーチ・光景のバナー・新しいマップ・
 * 小型吹き出し・トースト）を優先度の順に持ち、表示中の物だけを上から順に積む（下端＋gap に次を置く）。
 * CSS の `#app:has(...)` の組み合わせずらしは廃止し、位置はここが `style.top` で決める。
 * - 列の始まり：ボート画面は上の帯（.home-bar）の下端＋gap。縦画面（幅 portraitW 以下）は
 *   左上の水深の箱（#hud-depth）の下端＋gap。横画面は画面の上（topPad＋safe-area）。
 *   （(135)：当初はミニマップを含む #hud-tl 全体の下端から積んでいたが、ミニマップ（112px）の
 *   分だけ列が下がりすぎた。列は中央寄せで、ミニマップとの重なりはユーザーが了承したため、
 *   縦画面の始まりは水深の箱の下端に変えた。積む順序・保留の仕組みは従来どおり）
 * - 再配置のきっかけ：対象の class・style・中身の変化（MutationObserver）、大きさの変化
 *   （ResizeObserver）、画面の回転・リサイズ。毎フレームは計算しない。
 * - トーストだけは「保留」できる：列（トースト込み）が画面の高さの maxRatio を超えるときは
 *   visibility:hidden＋data-lane-hold にして、Game 側に空き待ちをさせる（HQ-2）。
 * - 縦画面で列の下端が右の撮影結果（#discover）の定位置より下がるときは、#discover を列の下へ下げる。
 * 要素の中身・文言・出す条件は変えない。ここは「積む位置と順序」だけを持つ。
 */
export const TOPLANE = {
  gap: 6, // 要素どうしの間隔（px）
  topPad: 10, // 横画面の列の始まり（画面の上から。safe-area は別に足す）
  toastMin: 1.2, // トースト 1 件の最低表示（秒）
  toastQueue: 3, // トーストの待ち行列の最大（古い物から捨てる）
  maxRatio: 0.45, // 列の長さの上限（画面の高さの割合）。トーストの保留の判定に使う
  portraitW: 560, // これ以下の幅は縦画面の扱い（CSS の 560px の規則に合わせる）
};

type LaneMode = 'hidden' | 'show'; // 'hidden'＝.hidden で消える要素／'show'＝.show のときだけ出る要素
type LaneItem = { el: HTMLElement; mode: LaneMode; gated: boolean };

export class TopLane {
  private items: LaneItem[] = [];
  private mo: MutationObserver;
  private ro: ResizeObserver;
  private raf = 0;
  private safeEl: HTMLDivElement;
  /** #discover を下げたときに覚えておく本来の top（px）。下げていないときは null */
  private discoverNatural: number | null = null;

  constructor() {
    // safe-area-inset-top の実測用（CSS 変数は env() が解決されないので要素で測る）
    this.safeEl = document.createElement('div');
    this.safeEl.style.cssText = 'position:fixed;left:0;top:env(safe-area-inset-top,0px);width:0;height:0;visibility:hidden;pointer-events:none;';
    document.body.appendChild(this.safeEl);
    this.mo = new MutationObserver(() => this.schedule());
    this.ro = new ResizeObserver(() => this.schedule());
    window.addEventListener('resize', () => this.schedule());
  }

  /** 優先度の順（上から積む順）に登録する。gated＝列が長すぎるとき保留にする要素（トースト） */
  add(el: HTMLElement, mode: LaneMode = 'hidden', gated = false): void {
    this.items.push({ el, mode, gated });
    this.mo.observe(el, { attributes: true, attributeFilter: ['class', 'style'], childList: true, subtree: true, characterData: true });
    this.ro.observe(el);
  }

  /** 列の始まりの目印になる要素（左上 HUD・ボート画面の上の帯）の大きさの変化も見る */
  watchAnchor(el: HTMLElement | null): void {
    if (el) this.ro.observe(el);
  }

  /** 保留中か（Game がトーストの表示時間を数え始める判定に使う） */
  isHeld(el: HTMLElement): boolean {
    return el.dataset.laneHold === '1';
  }

  private schedule(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.layout();
    });
  }

  private startY(): number {
    const bar = document.getElementById('home-bar');
    if (bar && bar.getClientRects().length) {
      const b = bar.getBoundingClientRect();
      if (b.height > 0) {
        // ホームは章のカードの下から積む（トーストがカードに重ならないように）
        const card = document.getElementById('story-card');
        const cb = card && card.getClientRects().length ? card.getBoundingClientRect() : null;
        return Math.max(b.bottom, cb && cb.height > 0 ? cb.bottom : 0) + TOPLANE.gap;
      }
    }
    if (window.innerWidth <= TOPLANE.portraitW) {
      // (135)：水深の箱の下端から積む（ミニマップの下端まで下げない。理由は冒頭の注記）
      const depth = document.getElementById('hud-depth');
      if (depth && depth.getClientRects().length) {
        const r = depth.getBoundingClientRect();
        if (r.height > 0) return r.bottom + TOPLANE.gap;
      }
      const hud = document.getElementById('hud-tl');
      if (hud && hud.getClientRects().length) {
        const r = hud.getBoundingClientRect();
        if (r.height > 0) return r.bottom + TOPLANE.gap;
      }
    }
    return TOPLANE.topPad + this.safeEl.getBoundingClientRect().top;
  }

  private visible(it: LaneItem): boolean {
    const el = it.el;
    if (el.offsetParent === null) return false; // display:none の画面の中にいる
    if (it.mode === 'show' ? !el.classList.contains('show') : el.classList.contains('hidden')) return false;
    return el.offsetHeight > 0;
  }

  private setHold(el: HTMLElement, on: boolean): void {
    if (on === this.isHeld(el)) return;
    if (on) {
      el.dataset.laneHold = '1';
      el.style.visibility = 'hidden';
    } else {
      delete el.dataset.laneHold;
      el.style.visibility = '';
    }
  }

  /** 要素の上端が viewport の y になるよう style.top を書く（offsetParent の分を差し引く） */
  private place(el: HTMLElement, viewportTop: number): void {
    const op = el.offsetParent as HTMLElement | null;
    const opTop = op ? op.getBoundingClientRect().top + op.clientTop : 0;
    const top = Math.round((viewportTop - opTop) * 10) / 10;
    const cur = parseFloat(el.style.top);
    if (!Number.isFinite(cur) || Math.abs(cur - top) > 0.5) el.style.top = `${top}px`;
  }

  layout(): void {
    const start = this.startY();
    const limit = window.innerHeight * TOPLANE.maxRatio;
    let y = start;
    let bottom = Number.NEGATIVE_INFINITY; // 置いた要素がなければ下端なし（#discover を下げない）
    for (const it of this.items) {
      const el = it.el;
      if (!this.visible(it)) {
        if (it.gated) this.setHold(el, false);
        continue;
      }
      const h = el.offsetHeight;
      if (it.gated && y + h - start > limit) {
        this.setHold(el, true); // 列に入りきらない：場所は取らず、空き待ちにする
        continue;
      }
      this.setHold(el, false);
      this.place(el, y);
      y += h + TOPLANE.gap;
      bottom = y - TOPLANE.gap;
    }
    this.placeDiscover(bottom);
  }

  /** 縦画面で列が右の撮影結果（#discover）の定位置まで伸びたら、その下へ下げる。収まったら戻す */
  private placeDiscover(laneBottom: number): void {
    const d = document.getElementById('discover');
    if (!d) return;
    const usable = window.innerWidth <= TOPLANE.portraitW && !d.classList.contains('hidden') && d.offsetParent !== null && d.offsetHeight > 0;
    if (!usable) {
      if (this.discoverNatural !== null) {
        d.style.top = '';
        this.discoverNatural = null;
      }
      return;
    }
    const csTop = parseFloat(getComputedStyle(d).top);
    const rectTop = d.getBoundingClientRect().top;
    if (this.discoverNatural === null) this.discoverNatural = csTop;
    const naturalRectTop = rectTop + (this.discoverNatural - csTop);
    if (laneBottom + TOPLANE.gap > naturalRectTop) {
      const want = csTop + (laneBottom + TOPLANE.gap - rectTop);
      if (Math.abs(csTop - want) > 0.5) d.style.top = `${Math.round(want * 10) / 10}px`;
    } else if (d.style.top) {
      d.style.top = '';
      this.discoverNatural = null;
    }
  }
}
