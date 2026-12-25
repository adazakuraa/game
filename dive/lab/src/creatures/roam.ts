// 特殊体形の生き物を「泳ぐ」の海にも放す。カメ・イカ・ウミヘビはゆっくり泳ぎ回り、クラゲは漂い、タコは底にいる。
// 形の計算（毎フレームの組み直し）が重いので、近くて画面に入っている時だけ動かす。
import * as THREE from 'three';
import type { Area } from '../world/area';
import { moveDiver, unstick } from '../world/diver-move';
import type { Creature, Special } from './index';

type Life = { v: number; n: number; up: [number, number]; drift?: boolean };
// v＝速さ（m/秒）、n＝放す数、up＝床からの高さ（m）
const LIFE: Record<string, Life> = {
  akaumigame: { v: 0.5, n: 1, up: [1.2, 5] }, aoumigame: { v: 0.5, n: 1, up: [0.8, 4] }, osagame: { v: 0.8, n: 1, up: [3, 9] },
  erabuumihebi: { v: 0.35, n: 1, up: [0.4, 2.5] }, aoriika: { v: 0.3, n: 3, up: [1, 3] }, daiouika: { v: 0.5, n: 1, up: [1.8, 3.2] },
  kobushime: { v: 0.18, n: 1, up: [0.5, 1.2] }, mizudako: { v: 0, n: 1, up: [0, 0] }, hyoumondako: { v: 0, n: 1, up: [0, 0] },
  koumoridako: { v: 0.12, n: 1, up: [1.5, 4] }, mizukurage: { v: 0.05, n: 4, up: [1, 4], drift: true }, akakurage: { v: 0.06, n: 2, up: [1.5, 4], drift: true },
  echizenkurage: { v: 0.08, n: 1, up: [3, 7], drift: true }, daioukurage: { v: 0.08, n: 1, up: [2.4, 3.8], drift: true },
};

type One = { e: Special; c: Creature; life: Life; obj: THREE.Group; home: THREE.Vector3; target: THREE.Vector3; yaw: number; yawV: number; pitch: number; roll: number; t: number; k: number; hold: number; vel: THREE.Vector3; skip: number };

export class Roamers {
  readonly list: One[] = [];
  private q: Special[] = [];
  private area: Area | null = null;
  constructor(private scene: THREE.Scene, private mobile: boolean) {}

  /** エリアを変えた時：前の生き物を片付けて、そのエリアの種を並べる（組み立ては 1 フレーム 1 匹ずつ） */
  reset(area: Area, list: Special[]) {
    for (const o of this.list) {
      this.scene.remove(o.obj);
      o.obj.traverse((m) => { const x = m as THREE.Mesh; if (x.isMesh) { x.geometry.dispose(); const a = x.material as THREE.MeshStandardMaterial; a.map?.dispose(); a.dispose(); } });
    }
    this.list.length = 0;
    this.area = area;
    this.q = list.flatMap((e) => { const n = LIFE[e.id]?.n ?? 0; return Array.from({ length: this.mobile ? Math.ceil(n / 2) : n }, () => e); });
  }

  private spot(o: One, near: number) {
    const a = this.area!, u = o.life.up;
    for (let k = 0; k < 12; k++) {
      const an = Math.random() * 6.283, r = near * Math.sqrt(Math.random());
      const x = o.home.x + Math.cos(an) * r, z = o.home.z + Math.sin(an) * r, m = a.half * 0.8;
      if (Math.abs(x) > m || Math.abs(z) > m) continue;
      const fl = a.floor(x, z);
      if (fl > -0.8 - o.e.size * 0.6) continue; // 浅すぎる
      o.target.set(x, Math.min(-0.5 - o.e.size * 0.35, fl + u[0] + (u[1] - u[0]) * Math.random()), z);
      return true;
    }
    return false;
  }

  private add(e: Special) {
    const area = this.area!, life = LIFE[e.id], c = e.build(), obj = new THREE.Group();
    obj.add(c.group); obj.scale.setScalar(e.size * (0.9 + Math.random() * 0.2)); obj.rotation.order = 'YXZ';
    const o: One = { e, c, life, obj, home: new THREE.Vector3(area.start.x, 0, area.start.z), target: new THREE.Vector3(), yaw: Math.random() * 6.28, yawV: 0, pitch: 0, roll: 0, t: Math.random() * 40, k: Math.random() * 6.28, hold: 0, vel: new THREE.Vector3(), skip: 0 };
    // 同じ種は 1 匹目の近くに
    const mate = this.list.find((x) => x.e.id === e.id);
    if (mate) o.home.copy(mate.home);
    if (!this.spot(o, mate ? 3 + e.size * 3 : area.solid ? 8 : 26)) { obj.clear(); return; }
    obj.position.copy(o.target);
    if (area.solid && !mate && !e.floor) obj.position.set(o.home.x, area.floor(o.home.x, o.home.z) + 2, o.home.z); // 洞窟・穴の地形は、確実に開けている出発点の近くから
    if (!e.floor) unstick(area, obj.position); else obj.position.y = area.floor(o.target.x, o.target.z) + e.size * 0.05;
    o.home.copy(obj.position);
    c.update(o.t, 0.5);
    this.scene.add(obj); this.list.push(o);
  }

  update(dt: number, cam: THREE.PerspectiveCamera, show: boolean) {
    for (const o of this.list) o.obj.visible = show;
    if (!show || !this.area) return;
    if (this.q.length) this.add(this.q.shift()!);
    const fwd = cam.getWorldDirection(new THREE.Vector3()), d = new THREE.Vector3();
    for (const o of this.list) {
      const p = o.obj.position, S = o.e.size;
      d.subVectors(p, cam.position);
      const dist = d.length(), seen = dist < 30 + S * 6 && (dist < S * 2 + 1 || d.dot(fwd) > -S);
      o.obj.visible = seen;
      if (!o.e.floor) {
        // 泳ぎ：目的地へ、ゆるく曲がりながら。着いたら次を選ぶ
        d.subVectors(o.target, p);
        const flat = Math.hypot(d.x, d.z);
        if (flat < 0.6 + S * 0.6 || o.hold > 40) { this.spot(o, 12 + S * 4); o.hold = 0; }
        o.hold += dt * (o.life.v / 0.5);
        if (o.life.drift) {
          // クラゲ：流れに乗って漂い、拍動でわずかに上下する。体を少し傾ける
          o.vel.set(Math.sin(o.k), 0, Math.cos(o.k)).multiplyScalar(o.life.v * 0.6);
          o.vel.y = Math.max(-0.06, Math.min(0.06, d.y * 0.1)) + Math.sin(o.t * 1.2) * 0.02;
          o.k += Math.sin(o.t * 0.11) * dt * 0.1 + (flat > 10 ? wrap(Math.atan2(d.x, d.z) - o.k) * dt * 0.1 : 0);
          o.obj.rotation.set(Math.sin(o.t * 0.17 + 1) * 0.16, o.yaw + o.t * 0.02, Math.sin(o.t * 0.21) * 0.16);
        } else {
          const rate = 0.7 / Math.max(0.7, Math.sqrt(S)), w = Math.max(-rate, Math.min(rate, wrap(Math.atan2(d.x, d.z) - o.yaw) * 1.2));
          o.yawV += (w - o.yawV) * Math.min(1, dt * 1.5);
          o.yaw = wrap(o.yaw + o.yawV * dt);
          o.pitch += (Math.max(-0.45, Math.min(0.45, Math.atan2(d.y, Math.max(1, flat)))) - o.pitch) * Math.min(1, dt * 0.8);
          o.roll += (Math.max(-0.4, Math.min(0.4, -o.yawV * 0.6)) - o.roll) * Math.min(1, dt * 1.5);
          const cp = Math.cos(o.pitch);
          o.vel.set(Math.sin(o.yaw) * cp, Math.sin(o.pitch), Math.cos(o.yaw) * cp).multiplyScalar(o.life.v);
          o.obj.rotation.set(-o.pitch, o.yaw, o.roll);
        }
        const bx = p.x, bz = p.z;
        moveDiver(this.area, p, o.vel, dt);
        p.y = Math.max(p.y, this.area.floor(p.x, p.z) + S * (o.life.drift ? 0.7 : 0.2)); // クラゲは長い腕が床に付かない高さ
        // 岩に当たって進めない時は、行き先を変える
        if (!o.life.drift && Math.hypot(p.x - bx, p.z - bz) < o.life.v * dt * 0.2) o.hold += dt * 15;
      }
      o.t += dt;
      // 形の組み直しは見えている時だけ。遠いほど間引く（スマホは近くても 2 回に 1 回）
      if (seen && --o.skip <= 0) { o.c.update(o.t, 0.5); o.skip = (dist > 12 + S * 2 ? 3 : 1) * (this.mobile ? 2 : 1); }
    }
  }
}
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
