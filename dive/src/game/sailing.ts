/** S-5・S-6：水上モードの進行。手動の操船、自動航行（港 → 行き先の航路）、カメラ、到着・潜る地点の決定。 */
import * as THREE from 'three';
import type { Input } from '../core/input';
import { BOAT, newBoat, stepBoat, type BoatBlock, type BoatState } from './boatSim';
import { siteAt, siteOfPoint, type DiveSite } from './diveSite';
import { routeFor, PORT, Route } from '../ui/transit';
import { SURF, waveAt, type SeaSurface } from '../world/seaSurface';
import { chartHeightAt, type DivePoint } from '../world/layout';

export const SAIL = {
  /** 自動航行の時間 = clamp(航路の長さ / autoDiv, autoMin, autoMax) 秒 */
  autoDiv: 18, autoMin: 8, autoMax: 20,
  /** 到着とみなす行き先までの距離 m */
  arriveDist: 3,
  /** 普段のカメラ：後ろ・高さ・前方の見る点 */
  camBack: 22, camUp: 9, camLook: 8,
  /** 自動航行中のカメラ（少し引いて高く） */
  autoBack: 30, autoUp: 14,
  /** 停止ボタン：完全に止まるまでの秒 */
  brakeSec: 2,
  /** 視点を上下に振れる仰角の範囲 rad */
  elevMin: 0.12, elevMax: 1.2,
  /** 手動で視点をふったあと、真後ろに戻るまでの秒 */
  camReturn: 1.5,
  /** 潜れる条件 */
  minDiveDepth: 2.5, maxDiveSpeed: 1.5,
  fov: SURF.fov,
};

export type SailDeps = {
  camera: THREE.PerspectiveCamera;
  input: Input;
  surface: SeaSurface;
  boatObj: THREE.Group;
  /** そこへは行けない理由（浅い・ゲート・世界の端・滝）。なければ null */
  blocked: (x: number, z: number) => BoatBlock;
  onBlock: (why: Exclude<BoatBlock, null>) => void;
};

export class Sailing {
  b: BoatState = newBoat(PORT.x, PORT.z, 0);
  mode: 'auto' | 'manual' = 'manual';
  route: Route | null = null;
  target: DivePoint | null = null;
  /** 自動航行の経過 s と全体の時間 s */
  private t = 0;
  private T = 10;
  arrived = false;
  /** 到着した瞬間（HUD の札用。1 コマだけ true） */
  justArrived = false;
  /** 到着してからボートを動かしていないか（動かしていなければ、メニューどおりの地点で潜る） */
  private sinceArrive = 0;
  /** 画面に出す前後の速さ m/s */
  speedNow = 0;
  private camYawOff = 0;
  private camElevOff = 0;
  /** 停止ボタン：いまの速さから brakeSec で止める（スティックに触れると解除） */
  braking = false;
  private brakeRate = 0;
  private camIdle = 0;
  private camPos = new THREE.Vector3();
  private camInit = false;
  private time = 0;
  private lastBlock = -99;
  /** 潜るための減速中 */
  stopping = false;
  /** 潜る演出のカメラの寄り（0〜1） */
  dive = 0;

  constructor(private d: SailDeps) {}

  /** 港から行き先 dp へ自動で向かう（dp が null なら、港で止まった手動） */
  enter(dp: DivePoint | null): void {
    const first = dp ? siteOfPoint(dp).boat : null;
    this.target = dp;
    this.arrived = false; this.justArrived = false; this.stopping = false; this.dive = 0; this.braking = false; this.camElevOff = 0;
    this.sinceArrive = 0;
    this.camYawOff = 0; this.camIdle = 0; this.camInit = false;
    this.t = 0;
    this.d.surface.setTarget(null);
    if (dp && first) {
      this.route = routeFor(dp.id, first);
      this.T = Math.min(SAIL.autoMax, Math.max(SAIL.autoMin, this.route.len / SAIL.autoDiv));
      this.mode = 'auto';
      const p1 = this.route.pos(0.01);
      this.b = newBoat(PORT.x, PORT.z, Math.atan2(p1.x - PORT.x, p1.z - PORT.z));
      this.d.surface.setTarget(first);
    } else {
      this.route = null;
      this.mode = 'manual';
      this.b = newBoat(PORT.x, PORT.z, 0);
    }
  }

  /** 別のエリアへ（途中から・到着後でも今の位置から新しい航路）。港からの航路の途中に合流せず、今の位置から直線＋その航路 */
  retarget(dp: DivePoint): void {
    const goal = siteOfPoint(dp).boat;
    const full = routeFor(dp.id, goal);
    // 港のそば（60m 以内）なら港からの航路どおり。それ以外は、今の位置から行き先へ（途中の浅瀬は手動で避ける）
    const near = Math.hypot(this.b.x - PORT.x, this.b.z - PORT.z) < 60;
    this.target = dp;
    this.route = near ? full : new Route([{ x: this.b.x, z: this.b.z }, goal]);
    this.T = Math.min(SAIL.autoMax, Math.max(SAIL.autoMin, this.route.len / SAIL.autoDiv));
    this.t = 0; this.mode = 'auto'; this.arrived = false; this.stopping = false; this.sinceArrive = 0;
    this.d.surface.setTarget(siteOfPoint(dp).boat);
  }

  /** 残りの距離 m（自動航行中） */
  remaining(): number {
    if (!this.route || this.mode !== 'auto') return 0;
    return Math.max(0, (1 - this.progress()) * this.route.len);
  }
  private progress(): number { const k = Math.min(1, this.t / this.T); return k * k * (3 - 2 * k); }

  /** 停止ボタン：自動航行は手動に切り替えてから、いまの速さを brakeSec 秒で 0 にする */
  brake(): void {
    this.takeOver();
    this.braking = true;
    this.brakeRate = Math.max(2, Math.abs(this.b.v)) / SAIL.brakeSec;
  }

  /** 完全に止まっているか（このときだけ「潜る」を出す） */
  get stopped(): boolean { return this.mode === 'manual' && !this.braking && Math.abs(this.b.v) < 0.05 && Math.abs(this.b.lat) < 0.05; }

  /** スキップ：行き先にすぐ置く */
  skip(): void {
    if (this.mode !== 'auto' || !this.route) return;
    this.t = this.T;
    this.finishAuto();
  }

  private finishAuto(): void {
    if (!this.route) return;
    const e = this.route.pos(1), p = this.route.pos(0.985);
    this.b.x = e.x; this.b.z = e.z;
    if (this.target) this.b.yaw = siteOfPoint(this.target).boat.yaw;
    else this.b.yaw = Math.atan2(e.x - p.x, e.z - p.z);
    this.b.v = 0; this.b.lat = 0;
    this.mode = 'manual'; this.arrived = true; this.justArrived = true; this.sinceArrive = 0;
    this.camInit = false;
  }

  /** 自動航行を手動に切り替える（スティックに触れたとき）。速さは連続のまま top へ落としていく */
  takeOver(): void {
    if (this.mode !== 'auto') return;
    this.mode = 'manual';
    this.d.surface.setTarget(null);
  }

  update(dt: number, time: number): void {
    this.time = time;
    const inp = this.d.input;
    inp.poll();
    const [lx, ly] = inp.takeLook();
    if (lx !== 0 || ly !== 0) {
      this.camYawOff = Math.max(-2.4, Math.min(2.4, this.camYawOff - lx * 1.2));
      this.camElevOff = Math.max(-0.5, Math.min(0.7, this.camElevOff + ly * 0.8));
      this.camIdle = 0;
    } else { this.camIdle += dt; if (this.camIdle > 0.4) { const k = Math.exp(-dt / (SAIL.camReturn / 3)); this.camYawOff *= k; this.camElevOff *= k; } }
    this.dive = Math.max(0, this.dive);

    if (this.mode === 'auto' && this.route) {
      if (Math.abs(inp.moveX) > 0.25 || Math.abs(inp.moveY) > 0.25) this.takeOver();
    }
    if (this.mode === 'auto' && this.route) {
      this.t += dt;
      const u0 = this.progress();
      const p = this.route.pos(u0), ahead = this.route.pos(Math.min(1, u0 + 25 / this.route.len));
      const prev = { x: this.b.x, z: this.b.z };
      this.b.x = p.x; this.b.z = p.z;
      const want = Math.atan2(ahead.x - p.x, ahead.z - p.z);
      let dy = want - this.b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      if (Math.hypot(ahead.x - p.x, ahead.z - p.z) > 1) this.b.yaw += dy * Math.min(1, dt * 3);
      this.b.v = Math.hypot(this.b.x - prev.x, this.b.z - prev.z) / Math.max(dt, 1e-4);
      this.b.lat = 0;
      if (this.t >= this.T) this.finishAuto();
    } else {
      if (this.braking && (Math.abs(inp.moveX) > 0.25 || Math.abs(inp.moveY) > 0.25)) this.braking = false; // スティックで解除
      if (this.braking) {
        // 一定の割合で減速し、brakeSec で完全に止まる
        this.b.v = Math.sign(this.b.v) * Math.max(0, Math.abs(this.b.v) - this.brakeRate * dt);
        if (this.b.v === 0) this.braking = false;
      }
      const hit = stepBoat(this.b, { throttle: this.braking ? 0 : inp.moveY, steer: this.braking ? 0 : inp.moveX }, dt, this.d.blocked);
      if (this.braking) { this.b.lat *= 0.9; }
      if (hit && this.time - this.lastBlock > 4) { this.lastBlock = this.time; this.d.onBlock(hit); }
      if (this.b.v > BOAT.top) this.b.v = Math.max(BOAT.top, this.b.v - 8 * dt);
      if (this.arrived) { this.sinceArrive += Math.abs(this.b.v) * dt; }
    }
    this.speedNow = this.b.v;
    this.updateBoatObject(dt);
    this.updateCamera(dt);
    this.d.surface.wake(dt, this.b.x, this.b.z, this.b.yaw, this.b.v);
  }

  private updateBoatObject(dt: number): void {
    const o = this.d.boatObj, b = this.b, amp = this.d.surface.amp;
    const t = this.time;
    const y = waveAt(b.x, b.z, t, amp);
    // 揺れ：前後 5.5m の高さの差でピッチ、左右 2m でロール。速いと船首が少し上がる
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), rx = -Math.cos(b.yaw), rz = Math.sin(b.yaw);
    const hb = waveAt(b.x + fx * 5, b.z + fz * 5, t, amp), hs = waveAt(b.x - fx * 5, b.z - fz * 5, t, amp);
    const hr = waveAt(b.x + rx * 2, b.z + rz * 2, t, amp), hl = waveAt(b.x - rx * 2, b.z - rz * 2, t, amp);
    const bowUp = Math.min(1, Math.abs(b.v) / BOAT.top) * 0.07;
    o.position.set(b.x, y, b.z);
    o.rotation.set(-Math.atan2(hb - hs, 10) * 1.3 - bowUp, b.yaw, Math.atan2(hr - hl, 4) * 1.2 + Math.sin(t * 0.6) * 0.01, 'YXZ');
    o.updateMatrixWorld(true);
  }

  /** カメラ：常にボートを画面の真ん中に置き、ボートのまわりを回る（横ドラッグ＝回る、縦ドラッグ＝高さ） */
  private updateCamera(dt: number): void {
    const b = this.b, cam = this.d.camera;
    const auto = this.mode === 'auto';
    const back = auto ? SAIL.autoBack : SAIL.camBack, up = auto ? SAIL.autoUp : SAIL.camUp;
    const D0 = Math.hypot(back, up);
    const yaw = b.yaw + this.camYawOff;
    // 潜る演出：船尾の上へ寄って真下を向く
    const k = this.dive;
    const D = D0 * (1 - 0.6 * k);
    const e = Math.max(SAIL.elevMin, Math.min(SAIL.elevMax, Math.atan2(up, back) + this.camElevOff)) * (1 - k) + 1.25 * k;
    const cx = b.x - Math.sin(yaw) * Math.cos(e) * D, cz = b.z - Math.cos(yaw) * Math.cos(e) * D;
    const target = new THREE.Vector3(cx, Math.max(1.2, Math.sin(e) * D + waveAt(cx, cz, this.time, this.d.surface.amp) * 0.6), cz);
    if (!this.camInit) { this.camPos.copy(target); this.camInit = true; }
    else this.camPos.lerp(target, 1 - Math.exp(-dt * (auto ? 3 : 7)));
    cam.position.copy(this.camPos);
    // 見る点＝ボート（潜る演出では船尾のほうへ）
    cam.lookAt(b.x - Math.sin(b.yaw) * 5 * k, 1.5 * (1 - k), b.z - Math.cos(b.yaw) * 5 * k);
    const fov = SAIL.fov + Math.min(10, Math.abs(b.v) * 0.35);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }

  /** いま潜れるか。理由があれば文言を返す */
  diveBlock(): string | null {
    const s = this.diveSite(false);
    if (-chartHeightAt(s.x, s.z) < SAIL.minDiveDepth) return '浅すぎて潜れない';
    return null;
  }

  /** いまのボートの位置から潜る地点。到着したままなら、メニューの地点そのまま */
  diveSite(ads: boolean): DiveSite {
    if (this.arrived && this.target && this.sinceArrive < 3) return siteOfPoint(this.target);
    return siteAt(this.b.x, this.b.z, this.b.yaw, ads);
  }
}
