// 立体区画（volumes.ts）の距離場を、カメラの近くから区画（20 m）ごとにマーチングキューブでメッシュにして並べる。
// 近く（<55 m）は 0.5 m、遠くは 1.0 m の格子。区画ができあがるのは 1 フレームに 1 つまで。
import * as THREE from 'three';
import { underwaterMaterial } from '../render/underwater';
import { allPatches, type VolumePatch } from './volumes';
import { buildTile } from './sdfTiles';

const TILE = 20;
const NEAR = 55;
const HOLD = 150; // これより遠い区画は捨てる

let rockMat: THREE.MeshStandardMaterial | null = null;
function defaultMaterial(): THREE.Material {
  if (!rockMat) {
    rockMat = underwaterMaterial(new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.94, metalness: 0 }), { key: 'volume-rock' });
  }
  return rockMat;
}

type Entry = { mesh: THREE.Mesh | null; vs: number };

export class VolumeTerrain {
  readonly group = new THREE.Group();
  private tiles = new Map<string, Entry>();

  /** 区画の範囲内で、(x,z) の近くの区画をひとつ作る。戻り値：まだ作っていない（範囲内の）区画があるか */
  update(x: number, z: number, budget = 1): boolean {
    let pending = false;
    let built = 0;
    for (const p of allPatches()) {
      const gx0 = Math.max(p.x0, Math.floor((x - HOLD) / TILE) * TILE), gx1 = Math.min(p.x1, x + HOLD);
      const gz0 = Math.max(p.z0, Math.floor((z - HOLD) / TILE) * TILE), gz1 = Math.min(p.z1, z + HOLD);
      const want: [number, number, number, number][] = [];
      for (let tz = gz0; tz < gz1; tz += TILE) for (let tx = gx0; tx < gx1; tx += TILE) {
        const d = Math.hypot(tx + TILE / 2 - x, tz + TILE / 2 - z);
        if (d > HOLD) continue;
        const vs = d < NEAR ? 0.5 : 1.0;
        const k = `${p.id}:${tx}:${tz}`;
        const e = this.tiles.get(k);
        if (!e || e.vs !== vs) want.push([d, tx, tz, vs]);
      }
      want.sort((a, b) => a[0] - b[0]);
      for (const [, tx, tz, vs] of want) {
        if (built >= budget) { pending = true; break; }
        this.build(p, tx, tz, vs);
        built++;
      }
    }
    // 遠くの区画を捨てる
    for (const [k, e] of this.tiles) {
      const [, sx, sz] = k.split(':');
      if (Math.hypot(+sx + TILE / 2 - x, +sz + TILE / 2 - z) > HOLD * 1.3) { this.drop(e); this.tiles.delete(k); }
    }
    return pending;
  }

  private drop(e: Entry): void {
    if (e.mesh) { e.mesh.geometry.dispose(); this.group.remove(e.mesh); }
  }

  private build(p: VolumePatch, tx: number, tz: number, vs: number): void {
    const k = `${p.id}:${tx}:${tz}`;
    const old = this.tiles.get(k);
    if (old) this.drop(old);
    const geo = p.hidden ? null : buildTile(p.sdf, tx, tz, TILE, vs, p.yLo, p.yHi);
    let mesh: THREE.Mesh | null = null;
    if (geo) {
      mesh = new THREE.Mesh(geo, p.material ?? defaultMaterial());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
    this.tiles.set(k, { mesh, vs });
  }

  /** 範囲内の区画を全部、同期で作る（潜り始めと検査用） */
  prime(x: number, z: number): void {
    for (let i = 0; i < 2000 && this.update(x, z, 8); i++);
  }
}
