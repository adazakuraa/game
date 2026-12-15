import { SPECIES, type SpeciesDef } from '../life/species';
import { DIVE_POINTS, heightAt, zoneAt, ZONE_NAMES, type ZoneId } from '../world/layout';

/**
 * Requests taken on land (the notice board at the harbour). Each has a place, marked on the chart;
 * the instructions appear when the diver gets there. Happenings met by chance at sea (a netted turtle)
 * are not requests and never show up here.
 */
export type QuestKind = 'urchin' | 'trash' | 'lost' | 'treasure' | 'tag' | 'photo' | 'survey';

export type Quest = {
  id: string;
  kind: QuestKind;
  giver: string;
  title: string;
  desc: string;
  zone: ZoneId;
  x: number;
  z: number;
  reward: number;
  species?: string;
  /** newly put up on the board (shown as NEW until the board is looked at) — Phase 3 */
  fresh?: boolean;
  /** 受けた日（この日の翌日の終わりまでに達成できなければ失敗） */
  day?: number;
};

/** 【依頼】offers on the board, requests held at once, reward per kind (yen) */
export const QUEST = {
  /** 【掲示板の枠】board + held together (Phase 3): taking or dropping moves a request, clearing one frees a slot and one new request is put up */
  board: 3,
  /** 【同時に受けられる数】(145)：2 → 3 */
  maxHeld: 3,
  /** distance (m) at which the instructions appear and a timed request begins */
  arrive: 22,
  /** 【エントリーからの距離】(144): a request circle's centre is at least this far (m) from every dive
   * entry point — the (103) rule for photo spots, so a request never begins the moment a dive starts */
  fromEntry: 40,
  reward: { urchin: 1500, trash: 1200, lost: 2500, treasure: 4500, tag: 3000, survey: 2200, photo: 0 } as Record<QuestKind, number>,
  photoMult: 4,
  surveyNeed: 3,
};

/**
 * (125)：現場の円に入ったときに依頼者から届くひとこと。依頼は掲示板で動的に作られるので、
 * 文は種類（＝依頼者）と対象の生き物で変える（汎用の文の使い回しにしない）。
 * photo／survey は円を持たないので入り口の文は使わない（お礼だけ使う）。
 */
export function questArriveLine(q: Quest): string {
  const sp = q.species ? SPECIES.find((s) => s.id === q.species)?.name : undefined;
  switch (q.kind) {
    case 'urchin': return 'ここがウニの群れの場所だよ。食べられるウニだけ、よろしく頼むよ。';
    case 'trash': return 'ごみはこのあたりにたまっているはずだよ。よろしく頼むね。';
    case 'lost': return 'カメラはこのあたりで落としたはずなんだ。お願い、探してほしい。';
    case 'treasure': return '地図の場所はここらだよ。箱が沈んでいるはずだ、頼んだよ。';
    case 'tag': return `標識の${sp ?? '生き物'}はこのあたりにいるはずだ。番号の読み取りを頼むよ。`;
    default: return 'このあたりが依頼の場所だよ。よろしく頼むね。';
  }
}

/** (125)：達成したときの、依頼者からのお礼のひとこと */
export function questThanksLine(q: Quest): string {
  const sp = q.species ? SPECIES.find((s) => s.id === q.species)?.name : undefined;
  switch (q.kind) {
    case 'urchin': return 'ありがとう！ ウニが減れば、磯も元気になるよ。';
    case 'trash': return 'ありがとう！ 海がきれいになったよ。';
    case 'lost': return '見つけてくれたんだね！ 本当にありがとう、大事なカメラなんだ。';
    case 'treasure': return 'おお、それだ！ よく見つけたね、ありがとう。';
    case 'tag': return `ありがとう。${sp ?? '生き物'}の標識の記録、研究に役立てるよ。`;
    case 'survey': return 'ありがとう。いい記録がそろったよ。';
    case 'photo': return `ありがとう！ ${sp ?? '生き物'}の写真、誌面で使わせてもらうよ。`;
  }
}

const pointOf = (zone: ZoneId) => DIVE_POINTS.find((d) => d.id === (zone === 'offshore' ? 'dropoff' : zone));

/** (144)：円の中心が、どのエントリーポイントからも QUEST.fromEntry (m) 以上離れているか */
export function questFarFromEntries(x: number, z: number): boolean {
  return DIVE_POINTS.every((d) => Math.hypot(x - d.x, z - d.z) >= QUEST.fromEntry);
}

function placeOk(zone: ZoneId, x: number, z: number, minD: number, maxD: number): boolean {
  const z0 = zoneAt(x, z);
  if (z0 !== zone && !(zone === 'dropoff' && z0 === 'offshore')) return false;
  const h = heightAt(x, z);
  return h > minD && h < maxD && questFarFromEntries(x, z);
}

/**
 * A place inside a zone, at a diveable depth, and (144) at least QUEST.fromEntry m from every dive
 * entry point. The old version fell back to the dive point itself when nothing matched, which put
 * the circle on the entry point (the request began the moment the dive started); now the search
 * widens (random, then a deterministic scan, then a deeper depth window) and returns null instead.
 */
export function placeQuestIn(zone: ZoneId, rnd: () => number): { x: number; z: number } | null {
  const dp = pointOf(zone);
  if (!dp) return null;
  const minD = zone === 'estuary' ? -8 : zone === 'river' ? -6 : -26;
  const maxD = zone === 'estuary' ? -1.5 : zone === 'river' ? -1.2 : -3;
  for (let k = 0; k < 240; k++) {
    const a = rnd() * Math.PI * 2, d = QUEST.fromEntry + 2 + rnd() * 78;
    const x = dp.x + Math.cos(a) * d, z = dp.z + Math.sin(a) * d;
    if (placeOk(zone, x, z, minD, maxD)) return { x, z };
  }
  for (const relax of [0, 10]) {
    for (let r = QUEST.fromEntry + 5; r <= 200; r += 10) {
      for (let s = 0; s < 24; s++) {
        const a = (s / 24) * Math.PI * 2 + r * 0.37;
        const x = dp.x + Math.cos(a) * r, z = dp.z + Math.sin(a) * r;
        if (placeOk(zone, x, z, minD - relax, maxD)) return { x, z };
      }
    }
  }
  return null;
}

export function makeQuest(known: Set<string>, rnd: () => number = Math.random, taken: QuestKind[] = []): Quest | null {
  const has = (z: string) => known.has(z);
  const kinds: QuestKind[] = ['photo', 'survey'];
  if (has('rocky') || has('kelp') || has('cold')) kinds.push('urchin', 'urchin');
  if (has('lagoon') || has('reef') || has('estuary') || has('river')) kinds.push('trash');
  if (has('reef') || has('dropoff')) kinds.push('lost', 'tag');
  if (has('ruins')) kinds.push('treasure', 'treasure');
  const pool = kinds.filter((k) => taken.filter((t) => t === k).length < 1);
  const kind = (pool.length ? pool : kinds)[Math.floor(rnd() * (pool.length ? pool : kinds).length)];
  const id = `q${Date.now().toString(36)}${Math.floor(rnd() * 1e6).toString(36)}`;
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const zones = (list: ZoneId[]) => list.filter((z) => has(z === 'offshore' ? 'dropoff' : z));
  const base = (zone: ZoneId) => {
    const p = placeQuestIn(zone, rnd);
    return p ? { id, kind, zone, ...p } : null;
  };
  /** (144)：候補のゾーンを混ぜた順に試し、円の置き場所（エントリーから 40m 以上）が取れたゾーンを使う。どこも無理なら null */
  const placed = (list: ZoneId[]) => {
    const zs = zones(list);
    for (let i = zs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [zs[i], zs[j]] = [zs[j], zs[i]]; }
    for (const zone of zs) { const b = base(zone); if (b) return b; }
    return null;
  };
  switch (kind) {
    case 'urchin': {
      const b = placed(['rocky', 'kelp', 'cold']);
      if (!b) return null;
      return { ...b, giver: '漁協', title: 'ウニ漁', desc: '増えすぎたウニを獲ってほしい。漁協のヤスを貸す（夜に潜ると報酬 ×1.5）', reward: QUEST.reward.urchin * (b.zone === 'cold' ? 1.5 : 1) };
    }
    case 'trash': {
      const b = placed(['lagoon', 'reef', 'estuary', 'river']);
      if (!b) return null;
      return { ...b, giver: '町内会', title: '海のごみ拾い', desc: '流れ着いたごみが海底にたまっている場所がある。拾い集めてきてほしい', reward: QUEST.reward.trash };
    }
    case 'lost': {
      const b = placed(['reef', 'dropoff']);
      if (!b) return null;
      return { ...b, giver: '観光客のダイバー', title: '落とし物の水中カメラ', desc: '潜っているときにカメラを落としてしまった。だいたいこのあたりのはず', reward: QUEST.reward.lost };
    }
    case 'treasure': {
      const b = base('ruins');
      if (!b) return null;
      return { ...b, giver: '骨董屋', title: '遺跡の宝探し', desc: '古い地図によると、遺跡のこのあたりに箱が沈んでいるらしい', reward: QUEST.reward.treasure };
    }
    case 'tag': {
      const b = placed(['reef', 'dropoff']);
      if (!b) return null;
      const zone = b.zone;
      const big = SPECIES.filter((s) => !s.noPhoto && (s.zone === zone || (zone === 'dropoff' && s.zone === 'offshore')) && s.size >= 0.8 && s.size < 8 && s.rarity <= 2 && s.kind !== 'none' && !s.weather);
      const sp = pick(big.length ? big : SPECIES.filter((s) => s.id === 'turtle'));
      return { ...b, giver: '海洋研究所', title: `${sp.name}の標識読み取り`, desc: `このあたりにいる${sp.name}に研究用の標識をつけてある。近づいて番号を読み取ってきてほしい`, reward: QUEST.reward.tag, species: sp.id };
    }
    case 'survey': {
      const zone = pick(zones(['lagoon', 'reef', 'rocky', 'dropoff', 'kelp', 'cold', 'ruins', 'estuary', 'river']).concat('lagoon'));
      const dp = pointOf(zone)!;
      return { id, kind, zone, x: dp.x, z: dp.z, giver: '海洋研究所', title: `${ZONE_NAMES[zone]}の生き物調査`, desc: `${ZONE_NAMES[zone]}で、ちがう種類の生き物を${QUEST.surveyNeed}種類、B評価以上で撮ってきてほしい`, reward: QUEST.reward.survey };
    }
    default: {
      const zone = pick(zones(['lagoon', 'reef', 'rocky', 'dropoff', 'kelp', 'cold', 'estuary', 'river']).concat('lagoon'));
      const cand: SpeciesDef[] = SPECIES.filter((s) => !s.noPhoto && (s.zone === zone || (zone === 'dropoff' && s.zone === 'offshore')) && s.rarity <= 2 && s.kind !== 'none' && s.when !== 'night' && !s.weather);
      const sp = pick(cand);
      const dp = pointOf(zone)!;
      return { id, kind: 'photo', zone, x: dp.x, z: dp.z, giver: '月刊うみなか 編集部', title: `${sp.name}の写真`, desc: `誌面で使う${sp.name}の写真がほしい。B評価以上で撮ってきてほしい`, reward: [0, 300, 900, 2400, 8000][sp.rarity] * QUEST.photoMult, species: sp.id };
    }
  }
}
