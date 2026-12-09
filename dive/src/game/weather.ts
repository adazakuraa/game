import { SPECIES, type SpeciesDef } from '../life/species';

/**
 * The day's weather (Phase 4): fixed by the day number (no save field, so re-loading
 * cannot re-roll it). It mildly shifts which species show up, dims the light, thickens the
 * haze (visibility: sunny = cloudy > rain > storm) and the landlady announces it in the morning.
 * 修正バッチ2 F11 (32)：天気限定の種が 8 種いる（`SpeciesDef.weather`）。章・依頼の対象にはせず、
 * 雨・荒天は 60 日以内に必ず来るように `weatherOf` が調整する。
 */
export type WeatherId = 'sunny' | 'cloudy' | 'rain' | 'storm';

/** 修正バッチ2 F11 (48)：視程は fog で割る。晴れ＝曇り（1）＞雨（約 20% 減）＞荒天（約 33% 減） */
const FOG = { rain: 1.25, storm: 1.5 };

export const WEATHER: Record<WeatherId, { name: string; icon: string; light: number; fog: number; morning: string }> = {
  sunny: { name: '晴れ', icon: '☀', light: 1, fog: 1, morning: 'おはよう。今日はいい天気だよ。浅いところの魚がよく見えるってさ' },
  cloudy: { name: '曇り', icon: '☁', light: 0.9, fog: 1, morning: 'おはよう。今日は曇りだね。こういう日は沖の大きいのが寄ってくるって漁師が言ってたよ' },
  rain: { name: '雨', icon: '☂', light: 0.8, fog: FOG.rain, morning: 'おはよう。今日は大雨だよ。ボラが浅場に寄ってくる日さ。濡れるのは潜れば同じだけどね' },
  storm: { name: '荒天', icon: '🌀', light: 0.7, fog: FOG.storm, morning: 'おはよう。今日は海が荒れてるよ。深い所の大物は元気だけど、無理はしないでおくれ' },
};

/**
 * cumulative shares: sunny 37.5 %, cloudy 37.5 %, rain 20 %, storm 5 %
 * 修正バッチ8 (147)：晴れ＝曇り＞雨＞荒天 の順に変更（従来は晴れ40・曇り30・雨20・荒天10）。
 */
const SHARES: [WeatherId, number][] = [['sunny', 0.375], ['cloudy', 0.75], ['rain', 0.95], ['storm', 1]];

function hash01(n: number): number {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = (x * 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

function rawOf(day: number): WeatherId {
  const r = hash01(day + 1013);
  for (const [id, cum] of SHARES) if (r < cum) return id;
  return 'storm';
}

/**
 * 天気限定の種がいる天気（雨・荒天）は、どの連続 60 日にも必ず 1 回来る。直近でその天気から WEATHER_GAP 日あいたら、その日をその天気にする。
 * 荒天を先に決めるので、同じ日に両方が必要なら雨は翌日にずれる。その分、雨だけ 1 日早めに（59）決める。
 * 修正バッチ8 (147) 補足（2026-11-30 ユーザー決定）：保証間隔を荒天 7 日・雨 6 日から荒天 60 日・雨 59 日へ延ばした。7 日保証では実測の荒天が 15.9% と原料 5% から大きく外れていたため。60 日保証での 20000 日実測は 晴37.2%・曇38.0%・雨19.8%・荒天5.0%（LV-3）。
 */
export const WEATHER_GAP: Partial<Record<WeatherId, number>> = { storm: 60, rain: 59 };
const WEATHER_FORCED: WeatherId[] = ['storm', 'rain'];
const days: WeatherId[] = [];
const last: Partial<Record<WeatherId, number>> = {};

/**
 * Day 1 (the tutorial) is always sunny; two stormy days never follow each other.
 * F11：雨と荒天は、どの連続 60 日にも必ず 1 回ある（来ない期間が荒天 59 日・雨 58 日を超えない。同じ日に両方必要なら荒天を先に、雨は翌日）。
 */
export function weatherOf(day: number): WeatherId {
  if (day <= 1) return 'sunny';
  for (let d = days.length + 1; d <= day; d++) {
    let w: WeatherId = d <= 1 ? 'sunny' : rawOf(d);
    if (d > 1) {
      if (w === 'storm' && days[d - 2] === 'storm') w = 'cloudy';
      for (const f of WEATHER_FORCED) {
        if (w !== f && d - (last[f] ?? 0) >= WEATHER_GAP[f]! && days[d - 2] !== f && !(f === 'rain' && w === 'storm')) { w = f; break; }
      }
    }
    days.push(w);
    last[w] = d;
  }
  return days[day - 1];
}

/** 女将さんの朝のひとこと：天気＋その天気限定の生き物（その日の分から 2 種まで） */
export function weatherMorning(day: number): string {
  const w = weatherOf(day);
  const only = SPECIES.filter((s) => s.weather?.includes(w));
  if (!only.length) return WEATHER[w].morning;
  const names = [0, 1].map((k) => only[(day + k) % only.length].name).filter((n, i, a) => a.indexOf(n) === i);
  return `${WEATHER[w].morning}。${names.join('や')}が出るかもね`;
}

const clampM = (v: number) => Math.max(0.75, Math.min(1.35, v));

/**
 * 天気限定の種の、その天気での出現の重み。修正バッチ8 (147)：その天気の出現確率が低いほど大きくする
 * （晴れ・曇り ×1.35 は従来どおり、雨 ×1.8、荒天 ×2.5）。自分の天気以外では 0（出ない）。
 */
const ONLY_MULT: Record<WeatherId, number> = { sunny: 1.35, cloudy: 1.35, rain: 1.8, storm: 2.5 };

/**
 * ★3 の種全般の重み（修正バッチ8 (147) 補足）：天気限定かどうかによらず、出現確率が低い天気ほど大きくする。
 * 晴れ・曇り ×1.0（変更なし）、雨 ×1.25、荒天 ×1.5。ONLY_MULT とは別の軸で、両方に当てはまる種では掛け合わせる。
 * 対象はレア度 3 のみ（★4 は含まない）。
 */
const RARE3_MULT: Record<WeatherId, number> = { sunny: 1, cloudy: 1, rain: 1.25, storm: 1.5 };

/** Presence multiplier for a species under a weather (0.75..1.35 for ordinary species; a weather-only species gets ONLY_MULT on its own weather and 0 on any other; ★3 species are further multiplied by RARE3_MULT). */
export function weatherMult(def: SpeciesDef, w: WeatherId): number {
  const base = weatherBaseMult(def, w);
  return def.rarity === 3 ? base * RARE3_MULT[w] : base;
}

function weatherBaseMult(def: SpeciesDef, w: WeatherId): number {
  if (def.weather) return def.weather.includes(w) ? ONLY_MULT[w] : 0;
  const surface = def.hab === 'surface';
  const shallow = def.depth[1] < 5;
  const big = def.size >= 1;
  switch (w) {
    case 'sunny':
      if (surface || shallow) return clampM(1.3);
      if (def.kind === 'turtle') return clampM(1.25);
      if (big && def.depth[0] >= 30) return clampM(0.8);
      return 1;
    case 'cloudy':
      if (def.behavior === 'pelagic' || big) return clampM(1.3);
      if (def.zone === 'dropoff' && def.behavior === 'school') return clampM(1.25);
      if (surface) return clampM(0.8);
      return 1;
    case 'rain':
      if (def.name.includes('ボラ')) return clampM(1.35);
      if (def.zone === 'lagoon' || def.hab === 'sandForage') return clampM(1.25);
      if (def.when === 'night') return clampM(1.25);
      if (surface) return clampM(0.8);
      return 1;
    case 'storm':
      if (def.aggro?.kind === 'shark') return clampM(1.3);
      if (big && (def.depth[0] >= 20 || def.zone === 'dropoff' || def.zone === 'offshore')) return clampM(1.3);
      if (surface || shallow) return clampM(0.78);
      if (def.zone === 'lagoon' && def.size < 0.3) return clampM(0.8);
      return 1;
  }
}

/** 朝の暗転画面の天気マークの色 */
export const WEATHER_COLOR: Record<WeatherId, string> = { sunny: '#ffc83d', cloudy: '#b4c2ce', rain: '#6cb8ee', storm: '#a49cf2' };
