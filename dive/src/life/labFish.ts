// lab で「ok」になった種を、本編でも lab の描画（板＋背骨の泳ぎ＋透けるひれ）で出す（2026-12-25 の lab コメントの「ok」20 種と、2026-12-27 の 6 種。2026-12-24 本人指示「okの種は本編に入れて」）。
// 行動・撮影・出現は本編のまま。板は dive/lab/plates/ を読む。読めない時は今までの写真風モデル（GLB）に戻る。
import { loadSpecies, type SpeciesEntry, type SpeciesRender } from '../../lab/src/fish/fishes';
import { LABWATER } from '../render/labwater/flag';
import { photoEnabled } from './photoModels';

/** lab/species.json・catalog.json の該当分の写し。足す時は lab/ok.json（lab の一覧の「OK」欄）にも足す */
const ENTRIES: Record<string, SpeciesEntry> = {
  herayagara: {"id": "herayagara", "name": "ヘラヤガラ", "grp": "-", "size": 0.6, "depth": [1, 120]},
  hekoayu: {"id": "hekoayu", "name": "ヘコアユ", "grp": "-", "size": 0.14, "depth": [1, 20]},
  lagoonpipefish: {"id": "lagoonpipefish", "name": "オイランヨウジ", "grp": "-", "size": 0.15, "depth": [2, 40]},
  kanmonhata: {"id": "kanmonhata", "name": "カンモンハタ", "grp": "HA", "size": 0.25, "depth": [0.5, 20]},
  sarasahata: {"id": "sarasahata", "name": "サラサハタ", "grp": "HA", "size": 0.7, "depth": [3, 30]},
  issentakasago: {"id": "issentakasago", "name": "イッセンタカサゴ", "grp": "TA", "size": 0.22, "depth": [2, 50]},
  akahimeji: {"id": "akahimeji", "name": "アカヒメジ", "grp": "SN", "size": 0.3, "depth": [1, 50]},
  sarasagonbe: {"id": "sarasagonbe", "name": "サラサゴンベ", "grp": "HN", "size": 0.07, "depth": [3, 45]},
  onihatatate: {"id": "onihatatate", "name": "オニハタタテダイ", "grp": "CH", "size": 0.22, "depth": [2, 25]},
  chouchouuo: {"id": "chouchouuo", "name": "チョウチョウウオ", "grp": "CH", "size": 0.18, "depth": [1, 20]},
  chouhan: {"id": "chouhan", "name": "チョウハン", "grp": "CH", "size": 0.18, "depth": [1, 30]},
  nisefuurai: {"id": "nisefuurai", "name": "ニセフウライチョウチョウウオ", "grp": "CH", "size": 0.28, "depth": [2, 170]},
  hatatatedai: {"id": "hatatatedai", "name": "ハタタテダイ", "grp": "CH", "size": 0.22, "depth": [2, 75]},
  mikadocho: {"id": "mikadocho", "name": "ミカドチョウチョウウオ", "grp": "CH", "size": 0.14, "depth": [1, 15]},
  renten: {"id": "renten", "name": "レンテンヤッコ", "grp": "CH", "size": 0.12, "depth": [3, 35]},
  tatejima: {"id": "tatejima", "name": "タテジマキンチャクダイ", "grp": "CH", "size": 0.32, "depth": [3, 70]},
  clownfish: {"id": "clownfish", "name": "カクレクマノミ", "grp": "SZ", "size": 0.1, "depth": [3, 15]},
  sorasuzu: {"id": "sorasuzu", "name": "ソラスズメダイ", "grp": "SZ", "size": 0.07, "depth": [1, 20]},
  nisemochi: {"id": "nisemochi", "name": "ニセモチノウオ", "grp": "BE", "size": 0.07, "depth": [1, 35]},
  kugibera: {"id": "kugibera", "name": "クギベラ", "grp": "BE", "size": 0.25, "depth": [1, 35]},
  zebrautsubo: {"id": "zebrautsubo", "name": "ゼブラウツボ", "grp": "-", "size": 1, "depth": [1, 40]},
  akaei2: {"id": "akaei2", "name": "ホウセキキントキ", "grp": "ME", "size": 0.35, "depth": [10, 100]},
  kinsenishimochi: {"id": "kinsenishimochi", "name": "キンセンイシモチ", "grp": "ME", "size": 0.09, "depth": [1, 20]},
  indohimeji: {"id": "indohimeji", "name": "インドヒメジ", "grp": "SN", "size": 0.1, "depth": [3, 40]},
  kinchakudai2: {"id": "kinchakudai2", "name": "タキゲンロクダイ", "grp": "CH", "size": 0.14, "depth": [5, 40]},
  misujicho: {"id": "misujicho", "name": "ミスジチョウチョウウオ", "grp": "CH", "size": 0.13, "depth": [1, 20]},
};

const ready = new Map<string, SpeciesRender>();
const loading = new Set<string>();
const failed = new Set<string>();

/** この種を lab の描画で出すか（lab の水の描画が要る。写真風の設定を切った時・読み込みに失敗した時は出さない） */
export function labFishExpected(id: string): boolean {
  return LABWATER && photoEnabled() && Object.prototype.hasOwnProperty.call(ENTRIES, id) && !failed.has(id);
}

/** 読み込み済みなら返す */
export function labFish(id: string): SpeciesRender | undefined { return ready.get(id); }

export function requestLabFish(id: string): void {
  if (ready.has(id) || loading.has(id) || !labFishExpected(id)) return;
  loading.add(id);
  loadSpecies('lab/plates/', ENTRIES[id]).then(
    (sp) => { ready.set(id, sp); },
    (err) => { failed.add(id); console.warn('lab の魚を読み込めません:', id, err); },
  ).finally(() => loading.delete(id));
}

/** 読み込んだものが組み立てに使えなかった時 */
export function failLabFish(id: string): void { failed.add(id); ready.delete(id); }
