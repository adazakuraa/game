// lab のエリアを、通常版の世界の配置表（areaPlace.ts）の場所へそのまま組み込む（エリア移植 PR-4〜）。
// lab のエリアの build 関数（dive/lab/src/world/areas/*.ts）をそのまま呼び、世界座標へ平行移動して置く。
//  ・床の高さ `floor` → heightAt（箱の中＝lab の床、接続帯＝今の地形となめらかに混ぜる。areaHeight.ts）
//  ・地面・景色は lab のメッシュが描く。今の地形（Terrain）と景色（ScatterSet）は箱の中だけ描かない
//  ・lab の材質は lab の水の光学（OPTICS）を使うので、?labareas を付けると lab の水の描画（?labwater）も有効になる
// 既定は全エリア（2026-12-23 本人決定）。URL：?labareas=0（従来の世界）・?labareas=lagoon,reef（一部だけ）
import * as THREE from 'three';
import type { Area, AreaDef } from '../../lab/src/world/area';
import { setTexBase } from '../../lab/src/world/reef';
import { buildLagoonArea } from '../../lab/src/world/areas/lagoon';
import { buildOffshoreArea } from './offshoreArea';
import { buildReefArea } from '../../lab/src/world/areas/reef';
import { buildRockyArea } from '../../lab/src/world/areas/rocky';
import { buildDropoffArea } from '../../lab/src/world/areas/dropoff';
import { buildBlueholeArea } from '../../lab/src/world/areas/bluehole';
import { buildCaveArea } from '../../lab/src/world/areas/cave';
import { buildRuinsArea } from '../../lab/src/world/areas/ruins';
import { buildKelpArea } from '../../lab/src/world/areas/kelp';
import { buildColdArea } from '../../lab/src/world/areas/cold';
import { buildEstuaryArea } from '../../lab/src/world/areas/estuary';
import { buildRiverArea } from '../../lab/src/world/areas/river';
import { buildDeepArea } from '../../lab/src/world/areas/deep';
import { allPatches, patchPrioSort, removePatchesById } from './volumes';
import { areaWeight, AREA_PLACE, AREA_PLACE_BY_ID, distOutside, placeKey, worldToLocal, type AreaPlace } from './areaPlace';
import { addReplacedBox, registerAreaHeight, removeReplacedBox, unregisterAreaHeight } from './areaHeight';
import { registerAreaVolume } from './areaVolume';
import { applyHostedGameplay, revertHostedGameplay } from './areaGame';
import { DIVE_POINTS, type ZoneId } from './layout';

/** 組み込み済みのエリア（lab の build 関数）。エリア別 PR で 1 つずつ増える */
export const LAB_AREA_DEFS: Record<string, AreaDef> = {
  offshore: { id: 'offshore', name: '沖', sub: '開けた海', build: (ctx) => { const p = AREA_PLACE_BY_ID.get('offshore')!; return buildOffshoreArea(p.cx, p.cz)(ctx); } },
  amazon: { id: 'amazon', name: 'アマゾンの川', sub: '茶色く濁った広い流れ', build: buildRiverArea },
  lagoon: { id: 'lagoon', name: '浅瀬ラグーン', sub: '砂地と海草', build: buildLagoonArea },
  reef: { id: 'reef', name: 'サンゴ礁', sub: '色とりどりの魚', build: buildReefArea },
  rocky: { id: 'rocky', name: '岩礁', sub: '岩の隙間に潜む', build: buildRockyArea },
  dropoff: { id: 'dropoff', name: 'ドロップオフ／沖', sub: '大物と出会う', build: buildDropoffArea },
  bluehole: { id: 'bluehole', name: 'ブルーホール', sub: '底なしの青い穴', build: buildBlueholeArea },
  cave: { id: 'cave', name: '水中洞窟', sub: 'セノーテから洞窟へ', build: buildCaveArea },
  ruins: { id: 'ruins', name: '海底遺跡', sub: '石の階段と沈船の墓場', build: buildRuinsArea },
  kelp: { id: 'kelp', name: '海藻の森', sub: 'ジャイアントケルプの森', build: buildKelpArea },
  cold: { id: 'cold', name: '流氷の入り江', sub: '水温2℃', build: buildColdArea },
  estuary: { id: 'estuary', name: '河口', sub: 'マングローブと干潟', build: buildEstuaryArea },
  river: { id: 'river', name: '川', sub: '瀬と淵', build: buildRiverArea },
  deep: { id: 'deep', name: '深海', sub: '大気圧潜水服が必要', build: buildDeepArea },
};

/** URL から、組み込むエリアの id（なければ空） */
export function labAreaIds(): string[] {
  if (typeof location === 'undefined') return [];
  const m = /[?&]labareas=([^&]*)/.exec(location.search);
  if (!m) return Object.keys(LAB_AREA_DEFS); // 既定：全エリア（2026-12-23 本人決定）。?labareas=0 で従来の世界
  if (m[1] === '0') return [];
  const all = Object.keys(LAB_AREA_DEFS);
  if (m[1] === '1') return all;
  return m[1].split(',').filter((id) => all.includes(id));
}

const ROT_Y_PI = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
export const BUILD_MS: Record<string, number> = {};
if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__LAB_BUILD_MS__ = BUILD_MS;
type Host = { place: AreaPlace; area: Area; group: THREE.Group };

/** ダイブポイント → 置くエリアの組（lab の箱の key）。洞窟はブルーホールの横穴の先なので 2 つ。川は PC ならアマゾンの枝も */
export function areaKeysForPoint(id: string, mobile: boolean): string[] {
  if (id === 'cave') return ['bluehole', 'cave'];
  if (id === 'estuary') return ['estuary', 'river']; // 川と河口はつながっているので、両方置く
  if (id === 'river') return mobile ? ['river', 'estuary'] : ['river', 'estuary', 'amazon'];
  if (id === 'dropoff') return ['dropoff', 'offshore'];
  return [id];
}

/** 泳いでいる間のエリアの出し入れ（m）。load＝箱までの距離がここより近づいたら作る、keep＝これより離れたら外す、max＝同時に置く数（洞窟は別） */
export const STREAM = { load: 45, keep: 100, maxMobile: 3, maxPc: 5 };

export class LabAreas {
  readonly group = new THREE.Group();
  readonly hosts: Host[] = [];
  private proxy = new THREE.PerspectiveCamera();
  private allowed: Set<string>;

  /**
   * エリアは潜るときに必要な分だけ作る（全部を起動時に作ると、スマホでは起動のローディングから進まない＝2026-12-23 の不具合）。
   * 作っていない箱は昔の地形のまま（世界はつながっている）。
   */
  constructor(ids: string[], private mobile: boolean) {
    setTexBase('lab/tex/'); // lab の質感は dive/lab/tex/（play.html は dive/ にある）
    this.allowed = new Set(ids);
  }

  /** 今の箱の一覧（key） */
  get keys(): string[] { return this.hosts.map((h) => placeKey(h.place)); }

  /**
   * ダイバーの位置から、置いておくべきエリアを決める（泳いで行った先も同じ地形にする）。今と同じなら null。
   * 新しい地面は箱の周り AREA_BAND m までしか高さを変えないので、load 以上離れて作れば足元は動かない。
   */
  wantedAround(x: number, y: number, z: number): string[] | null {
    const have = this.keys;
    const cave = AREA_PLACE_BY_ID.get('cave')!;
    // 洞窟の箱はブルーホールの箱の外まで伸びるので、洞窟の中にいる間は両方そのまま
    if (have.includes('cave') && distOutside(cave, x, z) === 0 && y < -20) return null;
    const near: { key: string; d: number }[] = [];
    for (const a of AREA_PLACE) {
      const key = placeKey(a);
      if (key === 'cave' || !this.allowed.has(key) || (key === 'amazon' && this.mobile)) continue;
      const d = distOutside(a, x, z);
      if (d < STREAM.load || (have.includes(key) && d < STREAM.keep)) near.push({ key, d });
    }
    near.sort((a, b) => a.d - b.d);
    const want = near.slice(0, this.mobile ? STREAM.maxMobile : STREAM.maxPc).map((n) => n.key);
    // 洞窟はブルーホールの深い所まで降りたら足す
    if (want.includes('bluehole') && this.allowed.has('cave') && (have.includes('cave') || y < -20)) want.push('cave');
    return want.length === have.length && want.every((k) => have.includes(k)) ? null : want;
  }

  /** wanted のエリアだけを置く（足りない分を作り、要らない分を外す）。1 つ作るごとに 1 回、制御を返す。変わった箱を onChange に渡す */
  async ensure(wanted: string[], onChange: (changed: AreaPlace[]) => void): Promise<void> {
    const want = wanted.filter((k) => this.allowed.has(k));
    const changed: AreaPlace[] = [];
    for (const h of [...this.hosts]) if (!want.includes(placeKey(h.place))) { this.unload(h); changed.push(h.place); }
    for (const key of want) {
      if (this.hosts.some((h) => placeKey(h.place) === key)) continue;
      await new Promise<void>((r) => setTimeout(r, 0));
      const h = this.load(key);
      if (h) changed.push(h.place);
    }
    if (changed.length) { this.linkCave(); onChange(changed); }
  }

  private load(key: string): Host | null {
    const def = LAB_AREA_DEFS[key], place = AREA_PLACE_BY_ID.get(key);
    if (!def || !place) return null;
    const t0 = performance.now();
    const area = def.build({ mobile: this.mobile, floraBase: 'flora/' });
    BUILD_MS[key] = Math.round(performance.now() - t0);
    const g = new THREE.Group();
    g.position.set(place.cx, 0, place.cz);
    if (place.rot) g.rotation.y = Math.PI;
    g.add(area.group);
    this.group.add(g);
    if (area.solid) {
      // 立体（庇・横穴）：当たり判定と高さは距離場の区画（メッシュは lab のものが描くので hidden）
      let lo = 0;
      for (let x = -place.half; x <= place.half; x += 10) for (let z = -place.half; z <= place.half; z += 10) lo = Math.min(lo, area.floor(x, z));
      registerAreaVolume(place, area.solid, area.floor, { yLo: lo - 8, yHi: 2 }, undefined, true);
    } else registerAreaHeight(place, area.floor);
    addReplacedBox(place);
    applyHostedGameplay(place, area);
    const host = { place, area, group: g };
    this.hosts.push(host);
    return host;
  }

  private unload(h: Host): void {
    const key = placeKey(h.place);
    this.hosts.splice(this.hosts.indexOf(h), 1);
    this.group.remove(h.group);
    removeReplacedBox(h.place);
    unregisterAreaHeight(h.place);
    removePatchesById(h.place.id);
    revertHostedGameplay(key);
    h.area.dispose?.();
    h.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      for (const mt of m.material ? ([] as THREE.Material[]).concat(m.material) : []) mt.dispose();
    });
  }

  /** 洞窟の箱はブルーホールの箱と重なる（横穴の先）。重なりの中の距離場は洞窟を優先。ダイブの開始は、洞窟もブルーホールの縁 */
  private linkCave(): void {
    const cvHost = this.hosts.find((h) => h.place.id === 'cave'), bhHost = this.hosts.find((h) => h.place.id === 'bluehole');
    if (!cvHost || !bhHost) return;
    const cp = allPatches().find((p) => p.id === 'cave'), bp = allPatches().find((p) => p.id === 'bluehole');
    if (cp && bp) {
      const c = cvHost.place, hf = c.half, cave = cvHost.area, blueOrig = bp.sdf, caveOrig = cp.sdf, caveTop = cp.top, blueTop = bp.top;
      cp.prio = 1;
      cp.sdf = (x, y, z) => {
        if (Math.abs(x - c.cx) <= hf && Math.abs(z - c.cz) <= hf) return cave.solid!(x - c.cx, y, z - c.cz);
        return areaWeight(bhHost.place, x, z) > 0 ? blueOrig(x, y, z) : caveOrig(x, y, z);
      };
      cp.top = (x, z) => (Math.abs(x - c.cx) <= hf && Math.abs(z - c.cz) <= hf ? caveTop(x, z) : areaWeight(bhHost.place, x, z) > 0 ? blueTop(x, z) : caveTop(x, z));
      patchPrioSort();
    }
    const bh = DIVE_POINTS.find((d) => d.id === 'bluehole'), cv = DIVE_POINTS.find((d) => d.id === 'cave');
    if (bh && cv) { cv.x = bh.x; cv.z = bh.z; cv.yaw = bh.yaw; }
  }

  /** 毎フレーム。lab のエリアはローカル座標のカメラを期待するので、置いた分だけずらしたカメラを渡す */
  update(t: number, dt: number, cam: THREE.PerspectiveCamera): void {
    for (const h of this.hosts) {
      if (!h.area.update) continue;
      const p = this.proxy;
      const [lx, lz] = worldToLocal(h.place, cam.position.x, cam.position.z);
      p.position.set(lx, cam.position.y, lz);
      p.quaternion.copy(cam.quaternion);
      if (h.place.rot) p.quaternion.premultiply(ROT_Y_PI);
      p.fov = cam.fov; p.aspect = cam.aspect; p.near = cam.near; p.far = cam.far;
      p.updateProjectionMatrix(); p.updateMatrixWorld(true);
      h.area.update(t, dt, p);
    }
  }

  /** 非同期に増える物（GLB のサンゴなど）がそろうまで待つ */
  ready(): Promise<void> {
    return Promise.all(this.hosts.map((h) => h.area.ready ?? Promise.resolve())).then(() => undefined);
  }
}

/** 組み込みのエリアがあるか（深海の名目水深などの切り替え） */
export const labAreasOn = (): boolean => labAreaIds().length > 0;
