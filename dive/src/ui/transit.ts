/**
 * 修正バッチ2 F7：場面の切り替えの演出。
 * - Dawn（(10)）：寝たとき・夜の潜水の後。0.6 秒で暗転 → 中央に「◯日目の朝」と天気のアイコンを 1.2 秒 → 明けてボート画面へ。タップで早送り。
 *   (128)：しおさい亭で「夜にする」ときも、同じ暗転を「夜」の札で出す（Dawn.playNight）。
 * - BoatTravel（(17)(29)）：海図の上をボートが走る 2D の演出（1.2〜2.0 秒、ウニ漁は 1.0 秒）。タップで飛ばせる。
 *   潜水の準備（シェーダの事前コンパイル・生き物の生成）はこの演出の裏で進める（onPrepare）。
 * 時間は定数 TRAVEL / DAWN にまとめる。
 */
import type { Minimap, RouteScene, RouteView } from './minimap';
import { estuaryCentreX } from '../world/layout';

/** F3-5 (68)：浮上の演出の数値（秒）。F4-1 (93)：水上の 2D の絵はやめ、ゆっくり上がりながら暗転する。sec=全体（上がる間も兼ねる）、fadeFrom=暗転し始める割合（0〜1、終わりで真っ暗）、skipOut=飛ばしたときの結果画面のフェード */
export const ASCENT = { sec: 1.9, fadeFrom: 0.35, skipOut: 0.2 };

export const DAWN = {
  /** 暗転にかかる時間 s */
  fadeIn: 0.6,
  /** 「◯日目の朝」を出している時間 s */
  hold: 1.2,
  /** 明けてボート画面が見えるまで s */
  fadeOut: 0.5,
  /** タップで早送りしたときの明けるまで s */
  skipOut: 0.2,
  /** F4-3 (87)：ボート画面に戻ってから「おはよう」の吹き出しを出すまでの間 s */
  talkDelay: 0.7,
};

export const TRAVEL = {
  /** 航路の長さに応じた走る時間 s：近い所 min、遠い所 max（distFar m 以上で max） */
  min: 1.2, max: 2.0, distFar: 650,
  /** ウニ漁（店の前から岩礁へ）の走る時間 s */
  urchin: 1.0,
  /** F3-6 (65)：出航の暗転 s（暗くなりながら「出航」の札）／札を出している時間 s（海図が明ける間も重ねて出す）／海図が明ける時間 s */
  introFade: 0.4, introCard: 0.5, reveal: 0.3,
  /** 着いた札「◯◯に到着」を出している時間 s／そのあと暗転して潜水へ s */
  arriveCard: 0.6, outFade: 0.5,
  /** ウニ漁は前後を短く（前 0.2・後 0.4 秒の方針）。値はそれぞれ introFade / introCard / reveal / arriveCard / outFade の置き換え */
  urchinCards: { introFade: 0.2, introCard: 0.3, reveal: 0.2, arriveCard: 0.3, outFade: 0.35 },
  /** 札のあいだの海図の暗さ 0〜1（札を読めるように少し暗くする） */
  cardDim: 0.4,
  /** タップで飛ばしたときの暗転 s（今いる暗さから） */
  skipOut: 0.25,
};

/** 港（しおさい亭の前）。海図の南の岸辺 */
export const PORT = { x: -10, z: -62 };
export const PORT_NAME = '港';

export type RoutePt = { x: number; z: number };

/** 河口〜川の中心線を z0 から z1 へ step m おきに（エリアの川は estuaryCentreX の上を下る） */
const channel = (z0: number, z1: number, step = 40): RoutePt[] => {
  const out: RoutePt[] = [];
  for (let z = z0; z > z1; z -= step) out.push({ x: estuaryCentreX(z), z });
  return out;
};

/**
 * F3-6 (65)：行き先 id → 港と行き先のあいだの経由点。書いていないエリアは港から行き先への直線（外海は陸がない）。
 * 河口・川は島の南の岸（z < -70 が陸）に沿って東へ出て、河口の口（z=-50）から水路の中心線を下る。滝の手前（z<-300）は水路が東に寄るので、2 点で東の岸寄りを通ってから行き先（300,-340）へ。陸を通らないことは probe-fix3-f6 が 1m 刻みで確かめる。
 */
export const ROUTES: Record<string, RoutePt[]> = {
  estuary: [{ x: 150, z: -45 }, { x: 300, z: -50 }],
  river: [{ x: 150, z: -45 }, { x: 300, z: -50 }, ...channel(-100, -280), { x: 310, z: -300 }, { x: 309, z: -320 }],
};

export class Route implements RouteView {
  readonly pts: RoutePt[];
  readonly len: number;
  private cum: number[] = [0];
  constructor(pts: RoutePt[]) {
    this.pts = pts;
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    this.len = Math.max(1, this.cum[this.cum.length - 1]);
  }
  /** 全長の割合 u（0〜1）の位置 */
  pos(u: number): RoutePt {
    const d = Math.min(1, Math.max(0, u)) * this.len;
    let i = 1;
    while (i < this.pts.length - 1 && this.cum[i] < d) i++;
    const seg = Math.max(1e-6, this.cum[i] - this.cum[i - 1]);
    const k = Math.min(1, Math.max(0, (d - this.cum[i - 1]) / seg));
    const a = this.pts[i - 1], b = this.pts[i];
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
  }
  /** 出発から u までの折れ線（最後は u の位置） */
  upTo(u: number): RoutePt[] {
    const d = Math.min(1, Math.max(0, u)) * this.len;
    const out: RoutePt[] = [this.pts[0]];
    for (let i = 1; i < this.pts.length && this.cum[i] < d; i++) out.push(this.pts[i]);
    out.push(this.pos(u));
    return out;
  }
}

/** 港から行き先までの航路（ウニ漁も港から） */
export function routeFor(id: string, to: RoutePt): Route {
  return new Route([PORT, ...(ROUTES[id] ?? []), { x: to.x, z: to.z }]);
}

/** 航路の長さ m から走る時間 s */
export function travelSeconds(lenM: number, urchin = false): number {
  if (urchin) return TRAVEL.urchin;
  return TRAVEL.min + (TRAVEL.max - TRAVEL.min) * Math.min(1, lenM / TRAVEL.distFar);
}

const $ = (id: string) => document.getElementById(id)!;

export class Dawn {
  private timers: number[] = [];
  private finish: (() => void) | null = null;
  get active(): boolean { return this.finish !== null; }

  constructor(private root: HTMLElement) {
    root.addEventListener('click', () => this.finish?.());
  }

  /** onBlack：真っ暗になった時点で呼ぶ（画面の切り替え：しおさい亭を閉じる・ボート画面を出す）。終わったら resolve */
  play(info: { day: number; icon: string; weather: string; color?: string }, onBlack: () => void): Promise<void> {
    return this.run(`${info.day}日目の朝`, `<span class="dw-icon" style="color:${info.color ?? '#ffe9b0'}">${info.icon}</span><span>${info.weather}</span>`, onBlack);
  }

  /** (128)：夜にする暗転。朝（play）と同じ流れ・同じ時間で、札は「夜」にする */
  playNight(onBlack: () => void): Promise<void> {
    return this.run('', '<span class="dw-icon" style="color:#f1e6a8">☾</span><span class="dw-night">夜になった</span>', onBlack);
  }

  private run(dayText: string, weatherHtml: string, onBlack: () => void): Promise<void> {
    return new Promise((resolve) => {
      const r = this.root;
      r.style.setProperty('--dw-in', `${DAWN.fadeIn}s`);
      r.style.setProperty('--dw-out', `${DAWN.fadeOut}s`);
      $('dw-day').textContent = dayText;
      $('dw-weather').innerHTML = weatherHtml;
      r.classList.remove('hidden', 'card', 'on');
      void r.offsetWidth;
      r.classList.add('on');
      let black = false;
      const toBlack = () => { if (!black) { black = true; onBlack(); } };
      const clear = () => { this.timers.forEach((t) => window.clearTimeout(t)); this.timers = []; };
      const end = () => { clear(); r.classList.add('hidden'); r.classList.remove('on', 'card', 'quick'); this.finish = null; resolve(); };
      const later = (ms: number, f: () => void) => this.timers.push(window.setTimeout(f, ms));
      // 暗転が終わってから「◯日目の朝」を出し、そこから hold 秒（画面の切り替えで時間がかかっても、カードは hold 秒ぶん見える）
      later(DAWN.fadeIn * 1000, () => {
        toBlack();
        r.classList.add('card');
        later(DAWN.hold * 1000, () => {
          r.classList.remove('card', 'on');
          later(DAWN.fadeOut * 1000, end);
        });
      });
      // タップで早送り：暗転を済ませ、すぐ明ける
      this.finish = () => {
        clear();
        toBlack();
        r.classList.add('quick');
        r.classList.remove('card', 'on');
        this.finish = () => undefined;
        this.timers.push(window.setTimeout(end, DAWN.skipOut * 1000 + 30));
      };
    });
  }
}

export type TravelInfo = { id: string; route: Route; name: string; depth: number; urchin?: boolean };
export type TravelSounds = { engine: (sec: number) => void; horn: () => void; anchor: () => void };

/** 走る間の進み具合：出だしはゆっくり、着く手前で減速（全長に対する割合 0〜1） */
export const travelEase = (k: number): number => 0.5 * k + 0.5 * k * k * (3 - 2 * k);

export class BoatTravel {
  private raf = 0;
  private skip: (() => void) | null = null;
  get active(): boolean { return this.skip !== null; }

  constructor(private root: HTMLElement, private canvas: HTMLCanvasElement, private getMap: () => Minimap, private sounds: TravelSounds) {
    root.addEventListener('click', () => this.skip?.());
  }

  /** 段階（秒）：暗転(introFade) → 明ける(reveal) → 走る(sec) → 到着の札(arriveCard) → 暗転(outFade)。
   *  重い潜水の準備（onPrepare）は走っている間には呼ばず、最後の真っ暗な瞬間に呼ぶ。resolve は onPrepare の直後。 */
  play(info: TravelInfo, onPrepare: () => void): Promise<void> {
    return new Promise((resolve) => {
      const r = this.root;
      const T = info.urchin ? { ...TRAVEL, ...TRAVEL.urchinCards } : TRAVEL;
      const run = travelSeconds(info.route.len, info.urchin);
      const tMove = T.introFade + T.reveal;          // 走り出す時刻
      const tArrive = tMove + run;                    // 着いた時刻
      const tOut = tArrive + T.arriveCard;            // 暗転を始める時刻
      const tEnd = tOut + T.outFade;
      const card = $('tv-card');
      const setCard = (title: string, sub: string, on: boolean) => {
        if (title) { $('tv-card-t').textContent = title; $('tv-card-s').textContent = sub; }
        card.classList.toggle('show', on);
      };
      $('tv-name').textContent = info.name;
      $('tv-depth').textContent = info.urchin ? '岩礁のウニ漁' : `水深 ${info.depth}m`;
      $('tv-name').parentElement!.classList.remove('show');
      const map = this.getMap();
      r.style.opacity = '0';
      r.classList.remove('hidden');
      const scene: RouteScene = map.buildRouteScene(this.canvas, info.route, PORT_NAME);
      const t0 = performance.now();
      let phase = 0; // 0 出航前 0.5 出航の札 1 走る 2 到着の札 3 暗転
      let skipT = -1, skipFrom = 0;
      let lastDark = 1;
      let finishing = false;
      setCard('出航', `${PORT_NAME} → ${info.name}`, false);
      const frame = () => {
        const t = (performance.now() - t0) / 1000;
        let dark: number, u: number;
        if (skipT >= 0) {
          // 飛ばした：いまの位置のまま、今の暗さから暗転して着く
          const k = Math.min(1, (t - skipT) / TRAVEL.skipOut);
          dark = skipFrom + (1 - skipFrom) * k;
          u = travelEase(Math.min(1, Math.max(0, (skipT - tMove) / run)));
          if (k >= 1) return finish(u);
        } else {
          // 出航：暗くなりながら画面が出る（opacity）→ 明ける
          if (t < T.introFade) { dark = 1; r.style.opacity = String(Math.min(1, t / T.introFade)); }
          else { r.style.opacity = '1'; dark = Math.max(0, 1 - (t - T.introFade) / T.reveal); }
          // 札のあいだは少し暗くして読めるようにする
          if (t >= tArrive && t < tOut) dark = TRAVEL.cardDim * Math.min(1, (t - tArrive) / 0.15);
          if (t >= tOut) dark = TRAVEL.cardDim + (1 - TRAVEL.cardDim) * Math.min(1, (t - tOut) / T.outFade);
          u = travelEase(Math.min(1, Math.max(0, (t - tMove) / run)));
          // 場面の切り替え
          if (phase === 0 && t >= 0.12) { setCard('', '', true); this.sounds.horn(); phase = 0.5; }
          if (phase === 0.5 && t >= T.introFade + T.introCard * 0.6) { setCard('', '', false); phase = 1 - 1e-3; }
          if (phase < 1 && t >= tMove) { phase = 1; this.sounds.engine(run); }
          if (phase === 1 && u > 0.55) $('tv-name').parentElement!.classList.add('show');
          if (phase === 1 && t >= tArrive) { phase = 2; setCard(`${info.name}に到着`, info.urchin ? '岩礁のウニ漁' : `水深 ${info.depth}m`, true); this.sounds.anchor(); }
          if (phase === 2 && t >= tOut) { phase = 3; setCard('', '', false); }
          if (t >= tEnd) return finish(1);
        }
        lastDark = dark;
        map.drawRouteFrame(this.canvas, scene, info.route, u, dark);
        this.raf = requestAnimationFrame(frame);
      };
      // 真っ暗な 1 コマを描いて、画面に出てから（次のコマで）重い準備を呼ぶ。ボートが走っている間は呼ばない
      const finish = (u: number) => {
        if (finishing) return;
        finishing = true;
        map.drawRouteFrame(this.canvas, scene, info.route, u, 1);
        this.skip = null;
        requestAnimationFrame(() => window.setTimeout(() => {
          onPrepare();
          r.classList.add('hidden');
          r.style.opacity = '';
          setCard('', '', false);
          resolve();
        }, 0));
      };
      this.skip = () => {
        if (skipT >= 0 || finishing) return;
        skipT = (performance.now() - t0) / 1000;
        skipFrom = lastDark;
        setCard('', '', false);
        r.style.opacity = '1';
      };
      this.raf = requestAnimationFrame(frame);
    });
  }
}
