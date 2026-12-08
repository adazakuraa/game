import * as THREE from 'three';
import { ARCH, heightAt, MYSTERY, RUINS, VENT, WRECK } from '../world/layout';
import { whaleWorld } from '../world/whalefall';
import type { WeatherId } from './weather';

const WHALE_SPOT = whaleWorld(0, 0);

/**
 * Photo spots (Phase 3): famous views of the island. Shooting one from inside its circle, with the
 * viewfinder on its focus, pays once (the first time only) when the diver surfaces, like a creature photo.
 * Places, sizes and pay are tuning values (PHASE3-DESIGN §5.2).
 * F4-103：円の中心はどれもエントリーポイントから `SPOT_MIN_FROM_ENTRY` (m) 以上離す（潜った直後に撮れてしまわないように）。
 */
/** F4-103：写真スポットの円の中心・光景の中心が、エントリーポイントから最低これだけ離れていること (m) */
export const SPOT_MIN_FROM_ENTRY = 40;

export const SPOT = {
  /** 【スポットの円】radius (m) drawn on the map; the shot must be taken inside it */
  r: 20,
  /** 【向き】max angle (deg) between the view and the focus */
  cone: 30,
  /** 【距離】max distance (m) from the camera to the focus */
  maxDist: 35,
  /** 【ヒントが出る距離】F8 (4)：スポットの中心からこの距離 (m) まで近づくと「見どころが近い…」が出て、そこから円を出す（円の半径 + 10 より近いときは円の外側 10m） */
  hint: 45,
};

/** 撮れる条件（F8 (4)）：時間帯と天気。条件に合わない日は、ヒントも円も出ず、撮っても写らない */
export type SpotWhen = { day?: boolean; weather?: WeatherId[] };

export type SpotDef = {
  id: string;
  name: string;
  /** dive point (map) it belongs to: shown on the map only once that point is known */
  point: string;
  x: number;
  z: number;
  /** focus point, when it differs from the circle's centre (the ruins' staircase) */
  fx?: number;
  fz?: number;
  /** focus height: metres above the floor, or an absolute y when `y` is set */
  h?: number;
  y?: number;
  r?: number;
  pay: number;
  desc: string;
  /** (116改)：近づいたときのズームインで編集長が言うひとこと */
  zoom: string;
  /** F8 (4)：撮れる条件（なければいつでも）。12 か所のうち 4 か所：ラグーン・ケルプ・セノーテ・滝つぼ */
  when?: SpotWhen;
};

export const SPOTS: SpotDef[] = [
  { id: 'lagoon', name: 'ラグーンの白い砂紋', point: 'lagoon', x: MYSTERY.x, z: MYSTERY.z, h: 0.3, pay: 300, desc: '砂の上にできた円形の模様。放射状の畝が、アマミホシゾラフグの産卵床のように広がる', zoom: '白い砂紋が広がっているぞ', when: { day: true, weather: ['sunny'] } },
  // (117)：サンゴの根の写真スポットは廃止（ユーザーの指示）。既存セーブに 'reef' の記録が残っても、読み込み時に取り除く
  { id: 'arch', name: '岩のアーチ', point: 'rocky', x: ARCH.x, z: ARCH.z, h: 3, pay: 500, desc: '岩礁にぽっかり開いた天然のアーチ', zoom: '岩のアーチがあるぞ' },
  { id: 'wreck', name: '沈没船', point: 'dropoff', x: WRECK.x, z: WRECK.z, h: 2, pay: 600, desc: '傾いたまま眠る古い船。魚たちの住みかになっている', zoom: '沈没船があるぞ' },
  { id: 'ruins', name: '海底遺跡の石段', point: 'ruins', x: RUINS.x, z: RUINS.z + 40, fx: RUINS.x, fz: RUINS.z + 20, y: -15, pay: 800, desc: 'ピラミッドの正面に伸びる、苔むした大階段', zoom: '海底遺跡の石段だぞ' },
  // 修正バッチ2 F9 (30)：鯨骨生物群集（いつ行ってもある場所なので光景にはしない）
  { id: 'whalefall', name: '鯨骨生物群集', point: 'deep', x: WHALE_SPOT[0], z: WHALE_SPOT[1], h: 1.2, pay: 1200, desc: '沈んだクジラの骨に、白いバクテリアと赤いホネクイハナムシがびっしり群がる', zoom: 'クジラの骨に生き物が群がっているぞ' },
  { id: 'vent', name: '熱水噴出孔', point: 'deep', x: VENT.x, z: VENT.z, h: 4, pay: 2000, desc: '深海の煙突から、黒い熱水が噴き上がる', zoom: '熱水が噴き上がっているぞ' },
];

/** 今の時間帯・天気でこのスポットが撮れるか（night は 0〜1 の夜の度合い。0.5 以上で夜） */
export function spotOpen(s: SpotDef, weather: WeatherId, night: number): boolean {
  const w = s.when;
  if (!w) return true;
  if (w.day && night >= 0.5) return false;
  if (w.weather && !w.weather.includes(weather)) return false;
  return true;
}

/** ヒントを出す距離 (m) */
export function spotHintDist(s: SpotDef): number {
  return Math.max(SPOT.hint, (s.r ?? SPOT.r) + 10);
}

const _v = new THREE.Vector3();
const _f = new THREE.Vector3();

export function spotFocus(s: SpotDef, out = new THREE.Vector3()): THREE.Vector3 {
  const fx = s.fx ?? s.x, fz = s.fz ?? s.z;
  return out.set(fx, s.y ?? heightAt(fx, fz) + (s.h ?? 1), fz);
}

/** The spot this camera is framing right now (inside its circle, looking at its focus), if any. */
export function spotInView(cam: THREE.Camera, open?: (s: SpotDef) => boolean): SpotDef | null {
  const p = cam.position;
  cam.getWorldDirection(_f);
  const cos = Math.cos((SPOT.cone * Math.PI) / 180);
  for (const s of SPOTS) {
    if (open && !open(s)) continue;
    if (Math.hypot(p.x - s.x, p.z - s.z) > (s.r ?? SPOT.r)) continue;
    spotFocus(s, _v).sub(p);
    const d = _v.length();
    if (d > SPOT.maxDist) continue;
    // standing right on top of the focus counts as framing it
    if (d < 3 || _v.normalize().dot(_f) >= cos) return s;
  }
  return null;
}
