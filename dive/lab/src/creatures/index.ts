// 魚の板では作れない体形の生き物（2026-12-24 追加の試作 14 種）。エリアごとの一覧に入れ、観察で見る。
import { turtle } from './turtles';
import { bigfinSquid, blueRinged, cuttlefish, giantOctopus, giantSquid, vampireSquid } from './cephalopods';
import { moonJelly, nomura, seaNettle, stygiomedusa } from './jellies';
import { seaSnake } from './snake';
import type { Creature } from './common';
import type { SpeciesEntry } from '../fish/fishes';

export type { Creature };
export { GLASS_LAYER } from './common';
export type Special = SpeciesEntry & { zones: string[]; build: () => Creature; floor?: boolean };

const S = (id: string, name: string, size: number, depth: [number, number], ord: string, fam: string, zones: string[], build: () => Creature, floor = false): Special => ({ id, name, grp: '-', size, depth, ord, fam, zones, zone: zones[0], build, floor });
export const SPECIALS: Special[] = [
  S('akaumigame', 'アカウミガメ', 1.0, [0, 40], 'カメ目', 'ウミガメ科', ['reef', 'rocky'], () => turtle('loggerhead')),
  S('aoumigame', 'アオウミガメ', 1.1, [0, 30], 'カメ目', 'ウミガメ科', ['reef', 'lagoon'], () => turtle('green')),
  S('osagame', 'オサガメ', 1.8, [0, 200], 'カメ目', 'オサガメ科', ['dropoff'], () => turtle('leatherback')),
  S('erabuumihebi', 'エラブウミヘビ', 1.2, [1, 30], '有鱗目', 'コブラ科', ['reef', 'cave'], seaSnake),
  S('aoriika', 'アオリイカ', 0.55, [1, 50], 'ツツイカ目', 'ヤリイカ科', ['rocky', 'reef'], bigfinSquid),
  S('daiouika', 'ダイオウイカ', 6, [300, 900], '開眼目', 'ダイオウイカ科', ['deep'], giantSquid),
  S('kobushime', 'コブシメ', 0.6, [1, 40], 'コウイカ目', 'コウイカ科', ['reef', 'lagoon'], cuttlefish),
  S('mizudako', 'ミズダコ', 1.6, [5, 200], '八腕形目', 'マダコ科', ['cold'], giantOctopus, true),
  S('hyoumondako', 'ヒョウモンダコ', 0.18, [0, 20], '八腕形目', 'マダコ科', ['lagoon', 'rocky'], blueRinged, true),
  S('koumoridako', 'コウモリダコ', 0.35, [600, 1200], 'コウモリダコ目', 'コウモリダコ科', ['deep'], vampireSquid),
  S('mizukurage', 'ミズクラゲ', 0.35, [0, 20], '旗口クラゲ目', 'ミズクラゲ科', ['estuary', 'lagoon'], moonJelly),
  S('akakurage', 'アカクラゲ', 0.9, [0, 30], '旗口クラゲ目', 'オキクラゲ科', ['rocky'], seaNettle),
  S('daioukurage', 'ダイオウクラゲ', 3, [300, 1000], '旗口クラゲ目', 'ミズクラゲ科', ['deep'], stygiomedusa),
  S('echizenkurage', 'エチゼンクラゲ', 1.6, [0, 200], '根口クラゲ目', 'ビゼンクラゲ科', ['dropoff'], nomura),
];
