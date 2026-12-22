// lab のエリアを、通常版の世界の配置表（areaPlace.ts）の場所へそのまま組み込む（エリア移植 PR-4〜）。
// lab のエリアの build 関数（dive/lab/src/world/areas/*.ts）をそのまま呼び、世界座標へ平行移動して置く。
//  ・床の高さ `floor` → heightAt（箱の中＝lab の床、接続帯＝今の地形となめらかに混ぜる。areaHeight.ts）
//  ・地面・景色は lab のメッシュが描く。今の地形（Terrain）と景色（ScatterSet）は箱の中だけ描かない
//  ・lab の材質は lab の水の光学（OPTICS）を使うので、?labareas を付けると lab の水の描画（?labwater）も有効になる
// 既定は従来の世界（フラグなし）。URL：?labareas=1（作ってあるエリアすべて）または ?labareas=lagoon,reef
import * as THREE from 'three';
import type { Area, AreaDef } from '../../lab/src/world/area';
import { setTexBase } from '../../lab/src/world/reef';
import { buildLagoonArea } from '../../lab/src/world/areas/lagoon';
import { buildReefArea } from '../../lab/src/world/areas/reef';
import { buildKelpArea } from '../../lab/src/world/areas/kelp';
import { buildColdArea } from '../../lab/src/world/areas/cold';
import { buildEstuaryArea } from '../../lab/src/world/areas/estuary';
import { buildRiverArea } from '../../lab/src/world/areas/river';
import { buildDeepArea } from '../../lab/src/world/areas/deep';
import { AREA_PLACE_BY_ID, type AreaPlace } from './areaPlace';
import { addReplacedBox, registerAreaHeight } from './areaHeight';
import type { ZoneId } from './layout';

/** 組み込み済みのエリア（lab の build 関数）。エリア別 PR で 1 つずつ増える */
export const LAB_AREA_DEFS: Partial<Record<ZoneId, AreaDef>> = {
  lagoon: { id: 'lagoon', name: '浅瀬ラグーン', sub: '砂地と海草', build: buildLagoonArea },
  reef: { id: 'reef', name: 'サンゴ礁', sub: '色とりどりの魚', build: buildReefArea },
  kelp: { id: 'kelp', name: '海藻の森', sub: 'ジャイアントケルプの森', build: buildKelpArea },
  cold: { id: 'cold', name: '流氷の入り江', sub: '水温2℃', build: buildColdArea },
  estuary: { id: 'estuary', name: '河口', sub: 'マングローブと干潟', build: buildEstuaryArea },
  river: { id: 'river', name: '川', sub: '瀬と淵', build: buildRiverArea },
  deep: { id: 'deep', name: '深海', sub: '大気圧潜水服が必要', build: buildDeepArea },
};

/** URL から、組み込むエリアの id（なければ空） */
export function labAreaIds(): ZoneId[] {
  if (typeof location === 'undefined') return [];
  const m = /[?&]labareas=([^&]*)/.exec(location.search);
  if (!m) return [];
  const all = Object.keys(LAB_AREA_DEFS) as ZoneId[];
  if (m[1] === '1') return all;
  return m[1].split(',').filter((id): id is ZoneId => all.includes(id as ZoneId));
}

type Host = { place: AreaPlace; area: Area; group: THREE.Group };

export class LabAreas {
  readonly group = new THREE.Group();
  readonly hosts: Host[] = [];
  private proxy = new THREE.PerspectiveCamera();

  constructor(ids: ZoneId[], mobile: boolean) {
    setTexBase('lab/tex/'); // lab の質感は dive/lab/tex/（play.html は dive/ にある）
    for (const id of ids) {
      const def = LAB_AREA_DEFS[id], place = AREA_PLACE_BY_ID.get(id);
      if (!def || !place) continue;
      const area = def.build({ mobile, floraBase: 'flora/' });
      const g = new THREE.Group();
      g.position.set(place.cx, 0, place.cz);
      g.add(area.group);
      this.group.add(g);
      registerAreaHeight(place, area.floor);
      addReplacedBox(place);
      this.hosts.push({ place, area, group: g });
    }
  }

  /** 毎フレーム。lab のエリアはローカル座標のカメラを期待するので、置いた分だけずらしたカメラを渡す */
  update(t: number, dt: number, cam: THREE.PerspectiveCamera): void {
    for (const h of this.hosts) {
      if (!h.area.update) continue;
      const p = this.proxy;
      p.position.set(cam.position.x - h.place.cx, cam.position.y, cam.position.z - h.place.cz);
      p.quaternion.copy(cam.quaternion);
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
