// エリアの表。順番がボタンの順。名前と説明は build したものを使う（ここは id と build だけ）。
import type { AreaDef } from '../area';
import { buildReefArea } from './reef';
import { buildLagoonArea } from './lagoon';
import { buildRockyArea } from './rocky';
import { buildDropoffArea } from './dropoff';
import { buildColdArea } from './cold';
import { buildRuinsArea } from './ruins';
import { buildBlueholeArea } from './bluehole';
import { buildCaveArea } from './cave';
import { buildKelpArea } from './kelp';
import { buildEstuaryArea } from './estuary';
import { buildRiverArea } from './river';
import { buildDeepArea } from './deep';

export const AREAS: AreaDef[] = [
  { id: 'reef', name: 'サンゴ礁', sub: '色とりどりの魚', build: buildReefArea },
  { id: 'lagoon', name: '浅瀬ラグーン', sub: '砂地と海草', build: buildLagoonArea },
  { id: 'rocky', name: '岩礁', sub: '岩の隙間に潜む', build: buildRockyArea },
  { id: 'dropoff', name: 'ドロップオフ／沖', sub: '大物と出会う', build: buildDropoffArea },
  { id: 'cold', name: '流氷の入り江', sub: '水温2℃', build: buildColdArea },
  { id: 'ruins', name: '海底遺跡', sub: '石の階段と沈船の墓場', build: buildRuinsArea },
  { id: 'bluehole', name: 'ブルーホール', sub: '浅瀬に開いた底なしの青い穴', build: buildBlueholeArea },
  { id: 'cave', name: '水中洞窟', sub: 'セノーテから暗い洞窟へ', build: buildCaveArea },
  { id: 'kelp', name: '海藻の森', sub: '水面まで伸びるジャイアントケルプの森', build: buildKelpArea },
  { id: 'estuary', name: '河口', sub: 'マングローブと干潟', build: buildEstuaryArea },
  { id: 'river', name: '川', sub: '瀬と淵。流れに逆らって上流の滝へ', build: buildRiverArea },
  { id: 'deep', name: '深海', sub: '大気圧潜水服が必要', build: buildDeepArea },
];
