import * as THREE from 'three';
import { CARRY_SHARK, SPECIES, SPECIES_BY_ID, type SpeciesDef } from './species';
import { insideSolid, surfaceAt, surfaceRestAt } from '../world/surface';
import { buildFish, buildJelly, buildNudibranch, setAttr, type FishLayout } from './models';
import { buildCephalopod, paintCephMarks } from './cephalopods';
import { batoidSpecOf, buildBatoid } from './rays';
import { buildCrust, paintCrustMarks } from './crustaceans';
import { TURTLE_SPEC, buildSeaTurtle, paintTurtleMarks } from './turtles';
import { Paint, paintSharkExtras } from './paint';
import { underwaterMaterial } from '../render/underwater';
import { makeSoftDot } from '../render/textures';
import { caveRoofAt, caveTopAt, flowAt, heightAt, heightFast, riverDist, SHORE_BLOCK, VENT, zoneAt } from '../world/layout';
import { GARDEN_EEL_PATCH, type Homes } from '../world/flora';
import { whaleHomes } from '../world/whalefall';
/** Phase 9 S3: regions that name an estuary / river `Homes` list */
/** 洞窟の出口側の居場所（これより奥の z）。flora.ts が出口の通路に置いた点 */
const CAVE_EXIT_Z = 966;
const SOUTH_REGIONS = new Set(['estChannel', 'estFlat', 'mangrove', 'reed', 'riverLow', 'riverRiffle', 'riverPool', 'riverUp', 'riverStones', 'riverSand', 'riverBasin', 'riverBasinFloor']);
import { clamp, mulberry32 } from '../utils/noise';
import { KEEP, LOD, SHADOW, THIN } from '../game/render';
import { Impostors, packColor, type ImpostorCell } from './impostors';
import { resolveCapsule, resolveSphere, segmentBlocked } from '../world/colliders';
import { buildCetacean, buildPinniped } from './mammals';
import { paintEyeSwatch } from './eyes';
import { buildShark } from './sharks';
import { buildEel, paintEelExtras } from './eels';
import { buildOdd } from './oddfish';
import { deriveMotion, NF_PHOTO_MOTION } from './photoMotion';
import { PHOTO, PHOTO_NO_EYE, PHOTO_PECT_FLAT, PHOTO_PROC_K, photoEnabled, photoHiExpected, photoHiSettled, photoUnderPressure, photoSizeK, setPhotoPriority, failPhoto, photoAssets, photoIdOf, releasePhoto, releasePhotoHi, requestPhoto, requestPhotoHi, type PhotoAssets, type PhotoLevel } from './photoModels';
import { failLabFish, labFish, labFishExpected, requestLabFish } from './labFish';
import { FIN_LAYER } from '../../lab/src/fish/finpass';
import type { SpeciesRender } from '../../lab/src/fish/fishes';
import { PHOTO_SWIM, SWIM, swimF0, swimFreq, swimModeOf, swimUniforms, type SwimMode } from './swim';

type Group = { c: THREE.Vector3; t: THREE.Vector3; home: THREE.Vector3; v: THREE.Vector3; roam: number; timer: number; absent?: boolean;
  /** 5 m cell key this group is registered under in the crowding map (Phase 4) */
  cell?: string;
  /** 住みかの格子に数えた匹数（散らし用。mixSet が入れる） */
  head?: number;
  /** サンゴの周りの魚：この群れの住みかの近くにあって、この群れが「付いた」サンゴの点（`coralCover`） */
  cov?: THREE.Vector3[];
  /** この群れの住みかを選んだ元の点（Homes の各リストの点。GLB への差し替えで動いた・外れたとき、`syncHomes` が探す） */
  src?: THREE.Vector3;
  /** curious-follow state: 0 idle, 1 following the diver, 2 leaving (Phase 4) */
  cur?: number; curT?: number; curSide?: number;
  /** デバッグ「選んだ魚だけ」で roam を縮める前の値（戻す用） */
  roam0?: number };
type Agent = {
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  s: number;
  g: number;
  off: THREE.Vector3;
  ph: number;
  retract: number;
  /** 岩・サンゴ頭の上面まで含めた足元の高さ（埋まり防止、砂地の巣穴の魚）と、岩上から砂へ寄せ直したか */
  by?: number;
  /** 遠景カードをやめて L1 メッシュで描いている（真上・真下付近からの視線） */
  top?: boolean;
  bmv?: boolean;
  alarm: number;
  yaw: number;
  fixed?: boolean;
  col?: THREE.Color;
  /** 0..1: wary of a slow diver nearby -> turns broadside to keep an eye on it */
  watch?: number;
  /** aggressive individual (see SpeciesDef.aggro): 0 idle, 1 circling, 2 charging, 3 retreating */
  aggro?: boolean; mode?: number; modeT?: number;
  /** A-1 (106)：獲物を運び始めた瞬間に 1 回だけ決まる「運搬中に襲う側か」（SpeciesDef.carryAggro）。ダイブの始めは false */
  cAggro?: boolean;
  /** seconds left of the cooldown after being repelled by a spear thrust (no new aggro while > 0) */
  repelT?: number;
  /** 銛を外されて逃げる残り秒と、逃げる向き（単位ベクトル）。この間は通常の速さの上限を超えて全力で離れる */
  dashT?: number; dash?: THREE.Vector3;
  /** speared by the diver: gone for the rest of this dive */
  taken?: boolean;
  /** time not yet simulated while this far individual was being skipped (PHASE8-DESIGN §6.3-⑦) */
  pend?: number;
  /** drawn to the scattered bait right now (Phase 4) */
  lured?: boolean;
  /** octopus: seconds spent inside grab reach / grab cooldown / the arm warning was shown (Phase 4) */
  octT?: number; octCd?: number; octWarned?: boolean;
  /** cached surface under a crawler: x, z, y */
  gx?: number; gh?: number; gz?: number; gy?: number;
  /** swim v2 (PHASE8-DESIGN §4.2): tail-beat phase, pectoral phase, amplitude factor, beat/glide timer and state,
   *  heading of the last write, smoothed turn rate, C-start timer, inside flight distance last frame */
  /** te＝進みたい向きとの差（rad）、yr＝体の向きの角速度（rad/s） */
  te?: number; yr?: number;
  swPh?: number; flPh?: number; ak?: number; gl?: number; gs?: number; pyaw?: number; tn?: number; cst?: number; fl?: boolean;
  /** level of detail chosen last time it was drawn (0 L0 / 1 L1 / 2 atlas card), for the hysteresis (§1.1) */
  lod?: 0 | 1 | 2;
};

export type SpeciesRuntime = {
  def: SpeciesDef;
  mesh?: THREE.InstancedMesh;
  /** この mesh が写真風モデル（photoModels.ts）で作ってある */
  photo?: boolean;
  /** 写真風：いまのメッシュが本体（高精細）の形・画像を使っているか。false なら軽量版だけ（段階読み込み） */
  photoHi?: boolean;
  /** lab の描画（labFish.ts）：形を全長 1・中心原点にそろえる倍率と前後のずれ、体の曲がり（iBend） */
  lab?: { k: number; z: number };
  labBend?: THREE.InstancedBufferAttribute;
  /** lab の描画：えら呼吸の位相・明るさ・色の濃さの個体差・呼吸の強さ（iVar） */
  labVar?: THREE.InstancedBufferAttribute;
  /** 写真風の見た目の長さの倍率（`photoSizeK`）。写真風でなければ 1。LOD の h と描画の大きさの両方に使う（組み立て時に決める） */
  sizeK?: number;
  /** 写真風：本体を使わなくなった（L0 に近い個体がいない）時刻。一定時間続いたら本体を捨てる */
  hiIdleSince?: number;
  /** 本体（高精細）がそろうまで描かない種（このフレームの beginSpecies で決める）。写真風の姿が整うまで、軽量版・手続き生成の姿は見せない */
  hidden?: boolean;
  agents: Agent[];
  groups: Group[];
  active: boolean;
  bounds: THREE.Box3;
  halo?: THREE.Points;
  haloPos?: Float32Array;
  lureOffset?: THREE.Vector3;
  slot: number;
  minD?: number;
  /** creature time when an individual was last within drawing range (PHASE8-DESIGN §6.3-⑥) */
  lastNear?: number;
  /** swim v2: per-instance (phase, ampK, turn, flapPhase), written with the instance matrices (§4.2) */
  swimAttr?: THREE.InstancedBufferAttribute;
  swimF0?: number;
  /** labriform: always "beat then glide" */
  swimGlide?: boolean;
  /** L1 geometry (§1.1: generated fish rings 8 · segs 12, ≤ 400 triangles; other kinds a coarser build), made with L0 */
  geo1?: THREE.BufferGeometry;
  /** L1 mesh (§1.3): the same texture and uniforms as L0, its own instances; and its packing slot */
  mesh1?: THREE.InstancedMesh;
  slot1?: number;
  swimAttr1?: THREE.InstancedBufferAttribute;
  /** instances of the glow halo (all levels) */
  slotH?: number;
  /** L2: the species' cell in the shared atlas */
  cell?: ImpostorCell;
  /** body height / body length, for the on-screen size that picks the level */
  hR?: number;
  /** swim v2 wave number and tail amplitude (for the bend of the L2 card) */
  swimK?: number;
  swimTail?: number;
  /** 尾の振りの下限（Hz）：海生哺乳類は小魚より遅くてよい */
  swimFMin?: number;
};

/** kinds whose builder makes an L1 (generated fish and the coarser builds of buildGeometry) */
const L1_KINDS = new Set(['fish', 'ray', 'jelly', 'squid', 'octopus', 'dumbo', 'turtle', 'lobster', 'isopod']);
/** kinds whose L2 card is the top view lying in the body plane (§1.2; turtles too, see §9.6) */
const FLAT_CARD = new Set(['ray', 'turtle']);
const UPRIGHT = new Set(['jelly', 'octopus', 'dumbo', 'nudi', 'isopod', 'lobster', 'gardenEel', 'inv']);
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _eStage = new THREE.Euler();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _fl = { x: 0, z: 0 };
const _qt = new THREE.Quaternion();
const _sc = new THREE.Vector3();

/** PHASE8-DESIGN §1.1 / BG: triangle budgets of a generated fish — L0 by body length, and its L1. */
export const FISH_TRIS = { smallSize: 0.4, small: 1500, large: 2500, l1: 400 };
/** S4: generated model v2 for every fish on the new swim (false: only the trial body plans that set `xs`) */
const MODEL_V2_ALL = true;

/** Generated model v2 (§3) applies to the fish on swim v2; sea mammals, penguins and the sea snake keep the old body. */
export function fishV2(def: SpeciesDef): boolean {
  if (def.kind !== 'fish' || !def.fish || !swimModeOf(def)) return false;
  return MODEL_V2_ALL || def.fish.xs !== undefined;
}

const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/**
 * L0 and L1 geometry of a generated fish (§3.1 subdivisions, §1.1 budgets). Over budget, the fin grids are thinned
 * first, then the body rings along the length.
 */
function fishGeometries(def: SpeciesDef): { geo: THREE.BufferGeometry; geo1: THREE.BufferGeometry; layout: FishLayout } {
  const f = def.fish!;
  if (f.cet || f.pin) {
    // 海生哺乳類（F12a）の専用の体：L1 は同じ作り方で細かさだけ落とす（画像の範囲は L0 に合わせる）
    const mk = (d: 0 | 1, fixed?: FishLayout) => (f.cet ? buildCetacean(f.cet, f, d, fixed) : buildPinniped(f.pin!, f, d, fixed));
    const a = mk(0);
    return { geo: a.geo, geo1: mk(1, a.layout).geo, layout: a.layout };
  }
  if (f.shark) {
    // サメ（F12b）の専用の体：L1 は同じ作り方で細かさだけ落とす（画像の範囲は L0 に合わせる）
    const a = buildShark(f.shark, f, 0);
    return { geo: a.geo, geo1: buildShark(f.shark, f, 1, a.layout).geo, layout: a.layout };
  }
  if (f.eel) {
    // ウツボ・ウナギ・ウミヘビ・リボン型（M-3）の専用の体：L1 は同じ作り方で細かさだけ落とす（画像の範囲は L0 に合わせる）
    const a = buildEel(f.eel, f, 0);
    return { geo: a.geo, geo1: buildEel(f.eel, f, 1, a.layout).geo, layout: a.layout };
  }
  if (f.odd) {
    // 特別な形の魚（M-6：タツノオトシゴ・ヨウジウオ・ヤガラ・フグ・ハコフグ・アンコウ）の専用の体：L1 は同じ作り方で細かさだけ落とす
    const a = buildOdd(f.odd, f, 0);
    return { geo: a.geo, geo1: buildOdd(f.odd, f, 1, a.layout).geo, layout: a.layout };
  }
  const v2 = fishV2(def);
  const small = def.size < FISH_TRIS.smallSize;
  const limit = small ? FISH_TRIS.small : FISH_TRIS.large;
  let out: { geo: THREE.BufferGeometry; layout: FishLayout } | null = null;
  if (v2) {
    const rings = Math.max(f.rings ?? 0, small ? 16 : 18);
    const segs0 = Math.max(f.segs ?? 0, small ? 28 : 32);
    // over budget: first a few body rings along the length (hardly visible), then the fin grids
    const steps: [number, number][] = [[0, 1], [2, 1], [4, 1], [4, 0.8], [6, 0.8], [6, 0.65], [8, 0.65], [10, 0.5], [12, 0.5]];
    for (let k = 0; k < steps.length && !out; k++) {
      const [ds, finK] = steps[k];
      const r = buildFish({ ...f, rings, segs: Math.max(16, segs0 - ds) }, { v2, finK, small });
      if (triCount(r.geo) <= limit || k === steps.length - 1) out = r;
      else r.geo.dispose();
    }
  } else {
    // the old subdivisions (sea mammals etc. keep their look)
    const old = def.size < 0.3;
    out = buildFish({ ...f, rings: f.rings ?? (old ? 8 : 12), segs: f.segs ?? (old ? 12 : 18) }, { v2, small });
  }
  let geo1: THREE.BufferGeometry | null = null;
  for (const finK of [1, 0.6, 0.3]) {
    const r = buildFish({ ...f, rings: 8, segs: 12 }, { v2, detail: 1, finK });
    if (triCount(r.geo) <= FISH_TRIS.l1 || finK === 0.3) { geo1 = r.geo; break; }
    r.geo.dispose();
  }
  return { geo: out!.geo, geo1: geo1!, layout: out!.layout };
}

function buildGeometry(def: SpeciesDef): { geo: THREE.BufferGeometry; geo1?: THREE.BufferGeometry; paint: Paint } {
  const [tw, th] = def.tex ?? (def.kind === 'fish' && def.size >= 0.4 ? [320, 160] : [160, 80]);
  switch (def.kind) {
    case 'fish': {
      const { geo, geo1, layout } = fishGeometries(def);
      return { geo, geo1, paint: new Paint(tw, th, layout) };
    }
    case 'gardenEel': {
      const { geo, layout } = buildFish(def.fish!);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0.5, 0);
      setAttr(geo, 'aBend', (_x, y) => Math.pow(clamp(y, 0, 1), 1.5));
      return { geo, paint: new Paint(tw, th, layout) };
    }
    // other kinds: L1 is the same builder with fewer subdivisions (§1.2; the uv mapping is the same function of position)
    case 'ray':
      { const bs = batoidSpecOf(def.id, def.ray!); return { geo: buildBatoid(def.ray!, bs, 0, def.size).geo, geo1: buildBatoid(def.ray!, bs, 1, def.size).geo, paint: new Paint(tw, th) }; }
    case 'jelly':
      return { geo: buildJelly(def.jelly!), geo1: buildJelly(def.jelly!, 1), paint: new Paint(tw, th) };
    case 'squid':
    case 'octopus':
    case 'dumbo':
      // M-5：イカ・タコは型ごとの体。種ごとの数値は cephalopods.ts の CEPH_SPEC
      return { geo: buildCephalopod(def.id, def.kind, 0), geo1: buildCephalopod(def.id, def.kind, 1), paint: new Paint(tw, th) };
    case 'turtle':
      { const ts = TURTLE_SPEC[def.id] ?? TURTLE_SPEC.turtle; return { geo: buildSeaTurtle(ts), geo1: buildSeaTurtle(ts, 1), paint: new Paint(tw, th) }; }
    case 'lobster':
    case 'isopod':
      // M-4：甲殻類は 3 系統（カニ・エビ・グソクムシ／三葉虫）。種ごとの振り分けは crustaceans.ts の CRUST_SPEC
      return { geo: buildCrust(def.id, def.kind, 0), geo1: buildCrust(def.id, def.kind, 1), paint: new Paint(tw, th) };
    case 'nudi':
      return { geo: buildNudibranch(), paint: new Paint(tw, th) };
    case 'inv':
      return { geo: def.build!(), paint: new Paint(tw, th) };
    default:
      throw new Error('no geometry for ' + def.kind);
  }
}

/** 図鑑・ホームのシルエット用：種の実際の体（L0）のジオメトリだけを作る（呼んだ側が dispose する） */
export function speciesBodyGeometry(def: SpeciesDef): THREE.BufferGeometry {
  return buildGeometry(def).geo;
}

/** Distance beyond which an individual of body length `s` is not drawn (lost in the haze). */
function drawCut(s: number): number {
  return s < 0.12 ? 20 : s < 0.35 ? 34 : s < 1 ? 46 : 52 + s * 3;
}

/** half body height at t = k / 16 for the v2 scale rows (§3.4: rows follow the body envelope) */
function envSamples(lay: FishLayout): number[] {
  const out: number[] = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16;
    const e = (lay.shape.H / 2) * lay.env(t);
    out.push(Math.max(0.004, (e * lay.top(t) + e * (1 + (lay.shape.belly ?? 0.08) * 0.4)) / 2));
  }
  return out;
}

/**
 * Creature material. `lod1`: the L1 variant (§6.3-③): the same texture and look without the caustic pattern (its
 * average light stays) and without the scale relief (CR_LOD1), which only reads up close.
 */
function makeMaterial(def: SpeciesDef, map: THREE.Texture, uvAspect = 0.3, lay?: FishLayout, lod1 = false, photo = false, bendZ = false): THREE.MeshStandardMaterial {
  const m = def.mat ?? {};
  const v2 = !photo && !(def.fish?.cet || def.fish?.pin) && (lay ? !!lay.v2 : fishV2(def));
  const mode: SwimMode | null = swimModeOf(def);
  const translucent = m.translucent !== undefined;
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: m.rough ?? 0.55,
    metalness: m.metal ?? 0.05,
    side: THREE.DoubleSide,
    transparent: translucent,
    opacity: translucent ? m.translucent : 1,
    depthWrite: !translucent,
    envMapIntensity: 0.9,
  });
  // 魚以外の写真風モデルは GLB の重み（`_BEND`・`_PULSE`）で動くので、種の定義に係数が無い種には既定の係数を当てる（photoMotion.ts）
  const nfm = photo ? NF_PHOTO_MOTION[def.kind] : undefined;
  const swim = def.swim ?? nfm?.swim ?? [0, 0, 0];
  const flap = def.flap ?? [0, 0, 0];
  const pulse = def.pulse ?? nfm?.pulse ?? [0, 0];
  const glow = new THREE.Color(m.glow ?? 0x000000);
  if (def.fish?.bendY) mat.defines = { BEND_Y: '' };
  if (photo && bendZ) mat.defines = { ...(mat.defines ?? {}), BEND_Z: '' }; // 上から撮った形（カニ型）：脚は左右に広がるので、波打ちは前後へ振る
  if (def.id === 'atolla') mat.defines = { ...(mat.defines ?? {}), GLOW_SPIN: '' };
  // flashlight fish blink their light organ on and off, each on its own phase (see GLOW_BLINK below)
  const blink = def.id === 'hikarikinme' || def.id === 'hikarikinme2';
  if (blink) mat.defines = { ...(mat.defines ?? {}), GLOW_BLINK: '' };
  if (def.rainbow) mat.defines = { ...(mat.defines ?? {}), RAINBOW: '' };
  if (mode) mat.defines = { ...(mat.defines ?? {}), SWIM_V2: '' };
  if (lod1) mat.defines = { ...(mat.defines ?? {}), CR_LOD1: '' };
  // §5.2: v2 fish carry their sheen strength in the texture alpha (§3.4 sheenMask).
  // Keyed on the same v2 the cache key uses (lay when built, fishV2(def) otherwise) so the
  // §6.3-⑧ warm-up builds the same program the first real fish would (S8 review fix).
  const sheenMap = v2 && !translucent;
  if (sheenMap) mat.defines = { ...(mat.defines ?? {}), SHEEN_MAP: '' };
  const su = mode ? swimUniforms(mode, def, photo) : { a: [0, 0, 0, 0] as [number, number, number, number], k: 0, tail: 0, flap: 0 };
  const mam = !!(def.fish?.cet || def.fish?.pin);
  // 写真風：うろこ・ひれの塗り分けは写真にあるので重ねない。ひれの周りは切り抜く
  const scaly = !photo && !mam && (def.kind === 'fish' || def.kind === 'gardenEel');
  if (photo) {
    mat.defines = { ...(mat.defines ?? {}), PHOTO_GLB: '', FIN_SWAY_LAG: FIN_SWAY.lag.toFixed(3), FIN_SWAY_GAIN: FIN_SWAY.gain.toFixed(3), FIN_SWAY_MAX: FIN_SWAY.max.toFixed(3), ...(def.id === 'houbou' ? { PHOTO_FAN: '' } : {}), ...(PHOTO_GRAY[def.id] !== undefined ? { PHOTO_GRAY: PHOTO_GRAY[def.id][0].toFixed(3), PHOTO_GRAY_GAIN: PHOTO_GRAY[def.id][1].toFixed(3) } : {}), ...(def.id === 'gardeneel' ? { PHOTO_ARCH: '', PHOTO_ARCH_Z0: ARCH.z0.toFixed(3), PHOTO_ARCH_TH: ARCH.th.toFixed(3) } : {}), ...(PHOTO_FOLD_FINS.has(def.id) ? { PHOTO_FOLD: '', PHOTO_FOLD_Y: FOLD_FIN.y.toFixed(3), PHOTO_FOLD_K: FOLD_FIN.k.toFixed(3), PHOTO_FOLD_X: FOLD_FIN.x.toFixed(3) } : {}) };
    mat.alphaTest = 0.5;
    // テカり対策：写真にはもう光と影が焼き込まれているので、鏡面は弱く（粗く・非金属・環境反射を絞る）
    // 全種一律（調整値は photoModels.ts の PHOTO.matte。2026-12-12：0.8 / 0.35 → 0.95 / 0.12）
    mat.roughness = Math.max(mat.roughness, PHOTO.matte.roughness);
    mat.metalness = PHOTO.matte.metalness;
    mat.envMapIntensity = PHOTO.matte.envMapIntensity;
  }
  if (mam) {
    mat.defines = { ...(mat.defines ?? {}), MAMMAL: '' };
    // 濡れた滑らかな肌（うろこの模様・ひれの透け感は使わない）
    mat.roughness = Math.min(mat.roughness, 0.42);
  }
  if (scaly) {
    mat.defines = { ...(mat.defines ?? {}), FISH_SCALES: '' };
    if (v2) mat.defines.FISH_V2 = '';
    // wet, glossy skin; silver species keep their metal value
    mat.roughness = Math.min(mat.roughness, (m.metal ?? 0) > 0.3 ? 0.28 : 0.38);
  }
  return underwaterMaterial(mat, {
    key: 'cr-' + def.kind + (translucent ? '-t' : '') + (blink ? '-blink' : '') + (mode ? '-sw' : '') + (mam ? '-mm' : '') + (v2 ? '-v2' : '') + (sheenMap ? '-sh' : '') + (lod1 ? '-l1' : '') + (photo ? '-ph' : '') + (photo && bendZ ? '-bz' : ''),
    caustic: 0.9,
    noCaustic: lod1,
    uniforms: {
      uSwim: { value: new THREE.Vector3(...swim) },
      uFlap: { value: new THREE.Vector3(...flap) },
      uPulse: { value: new THREE.Vector2(...pulse) },
      uGlowCol: { value: glow },
      uGlowAmt: { value: 1 },
      // Phase 9 S4: eye-only emissive (the estuary's guardian Akame: red eyes caught in the light); 0 for everything else
      uEyeGlow: { value: new THREE.Color(m.emissive ?? 0x000000) },
      // R-1：海生哺乳類は sheen なし（R-3：ウミガメも同じ）（板状のひれ全体に水面の反射が乗って、黒いひれが白っぽく浮くため。体の光沢は PBR の鏡面のまま）
      uSheen: { value: photo || mam || def.kind === 'turtle' ? 0 : (m.metal ?? 0.05) },
      // R-3：縁の逆光（rim）。平らなひれを真横から見ると白く浮くので、ウミガメは弱める
      uRim: { value: def.kind === 'turtle' ? 0.15 : photo ? 0.5 : 1 },
      uUvAspect: { value: uvAspect },
      uFishSize: { value: def.size },
      // swim v2: A(q) coefficients (A(1) = 1) and s0; wave number 2π/λ, tail amplitude, pectoral flap, C-bend κ
      uSwimA: { value: new THREE.Vector4(...su.a) },
      uSwimB: { value: new THREE.Vector4(su.k, su.tail, su.flap, photo ? PHOTO_SWIM.kappa : SWIM.kappa) },
      // model v2 (§3.3-3.4): scale columns per unit length, half heights along the body, gill cover edge (u)
      uScaleN: { value: lay?.shape.scaleN ?? 48 },
      uEnvH: { value: lay ? envSamples(lay) : new Array(17).fill(0.1) },
      uHalfH: { value: lay ? lay.shape.H / 2 : 0.1 },
      uBodyLen: { value: lay ? lay.zMax - lay.zMin : 1 },
      uGillU: { value: lay ? ((lay.gillT ?? 0.76) - 0.5 - lay.zMin) / (lay.zMax - lay.zMin) : 0.7 },
    },
    vertexHead: `attribute float aBend; attribute float aFlap; attribute float aPulse; attribute float aGlow; attribute float aFin; attribute float aAO;
      uniform vec3 uSwim; uniform vec3 uFlap; uniform vec2 uPulse; varying float vGlow; varying float vFin; varying float vPh; varying float vAO;
      #ifdef SWIM_V2
        attribute vec4 aSwim; uniform vec4 uSwimA; uniform vec4 uSwimB;
      #endif
      #ifdef PHOTO_GLB
        attribute vec3 aPiv;
      #endif
      #ifdef FISH_V2
        uniform float uEnvH[ 17 ]; varying float vScaleV;
      #endif`,
    vertexBody: `
      float ph = 0.0;
      #ifdef USE_INSTANCING
        ph = instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.53 + instanceMatrix[3].y * 0.37;
      #endif
      vPh = ph;
      #ifdef FISH_V2
      {
        // height across the body normalised by the local half height: scale rows follow the envelope (§3.4)
        float et = clamp( position.z + 0.5, 0.0, 1.0 ) * 16.0;
        int ei = int( min( floor( et ), 15.0 ) );
        vScaleV = position.y / mix( uEnvH[ ei ], uEnvH[ ei + 1 ], et - float( ei ) );
      }
      #endif
      #ifdef SWIM_V2
      {
        // Swim v2 (PHASE8-DESIGN §4.2): the body follows a travelling wave along the spine x = o(s, t), and every
        // cross-section turns with the spine's slope instead of sliding sideways (the caudal fin stays square to it).
        // aSwim = (tail-beat phase, amplitude factor, turn rate, pectoral phase), integrated per individual on the CPU.
        vec4 sw = vec4( 0.0, 1.0, 0.0, 0.0 );
        #ifdef USE_INSTANCING
          sw = aSwim;
        #endif
        // pectoral fins row fore and aft and fold in (aFlap: 0 at the root .. ±1 at the tip, sign = side)
        #ifdef PHOTO_GLB
        // 写真風：胸びれ（aPiv が非 0 の頂点）をヒンジ点のまわりで回す。uSwimB.z は振れ角（rad）。左右は同じ位相で漕ぐ：
        //   漕ぎ＝体の横軸（X）まわり（左右同じ向き）／開閉＝縦軸（Y）・体軸（Z）まわり（左右対称に外へ開く）。
        //   振れ角は aFlap の重み（付け根 0 → 先端 1）で付け根側を小さく、sw.y（速さ・滑空）で止まっている時も小さく動かす。
        #ifdef PHOTO_FOLD
        // トビウオ類（2026-12-14 写真チェック「泳いでいるときは羽根は畳まれているはず」）：写真から起こしたモデルの羽根（胸びれ）は、体の上へ扇状に立っている
        // （一部は体の部位、一部はヒンジ付きの胸びれ）。背の高さ PHOTO_FOLD_Y より上で、羽根のある前後の範囲（Z）の頂点を、背の面へ押しつぶして畳んだ見た目にする
        if ( transformed.y > PHOTO_FOLD_Y && transformed.z > -0.3 && transformed.z < 0.35 ) {
          transformed.y = PHOTO_FOLD_Y + ( transformed.y - PHOTO_FOLD_Y ) * PHOTO_FOLD_K;
          transformed.x *= PHOTO_FOLD_X;
        }
        #endif
        if ( aFin > 2.5 ) {
          // 分離した背びれ・臀びれ：付け根（aPiv＝その列の付け根の点）を通る前後軸（Z）まわりに回す＝ひれの横倒れ（sway）。
          // 付け根の位置の体の波打ち（横ずれ）に位相を少し遅らせて同期。aFlap＝重み（付け根 0 → 先端 1）、符号＝背びれ＋・臀びれ−
          // （先端が両方とも体の横ずれと同じ側へ流れるよう、背びれと臀びれで回す向きを逆にする）
          float spf = clamp( 0.5 - aPiv.z, 0.0, 1.0 );
          float qf = max( 0.0, spf - uSwimA.w ) / ( 1.0 - uSwimA.w );
          float Af = uSwimA.x + uSwimA.y * qf + uSwimA.z * qf * qf;
          float dsp = uSwimB.y * sw.y * Af * sin( sw.x - uSwimB.x * spf - FIN_SWAY_LAG );
          float fang = clamp( dsp * FIN_SWAY_GAIN * aFlap, -FIN_SWAY_MAX, FIN_SWAY_MAX );
          vec3 fd = transformed - aPiv;
          vec3 fn = objectNormal;
          float fc = cos( fang ), fs = sin( fang );
          fd = vec3( fd.x * fc - fd.y * fs, fd.x * fs + fd.y * fc, fd.z );
          fn = vec3( fn.x * fc - fn.y * fs, fn.x * fs + fn.y * fc, fn.z );
          transformed = aPiv + fd;
          objectNormal = normalize( fn );
        } else if ( dot( aPiv, aPiv ) > 0.0 ) {
          #ifdef PHOTO_FOLD
          // トビウオ類：胸びれは羽ばたかせない（畳んだまま。形は下の「畳み込み」で作る）
          #else
          float fsd = aPiv.x < 0.0 ? -1.0 : 1.0;
          float fa0 = uSwimB.z * ( 0.35 + 0.65 * sw.y ) * ( 0.4 + 0.6 * abs( aFlap ) );
          float frow = fa0 * sin( sw.w );
          float fopen = 0.5 + 0.5 * sin( sw.w - 1.2 );
          float fay = -fsd * fa0 * 0.6 * fopen;
          #ifdef PHOTO_FAN
          // ホウボウ：胸びれは水平に扇状に開く（縦の羽ばたきはしない）。開閉を大きく、漕ぎを小さく
          frow *= 0.15; fay *= 2.2;
          #endif
          float faz = fsd * fa0 * 0.3 * fopen;
          vec3 fd = transformed - aPiv;
          vec3 fn = objectNormal;
          float fc = cos( frow ), fs = sin( frow );
          fd = vec3( fd.x, fd.y * fc - fd.z * fs, fd.y * fs + fd.z * fc );
          fn = vec3( fn.x, fn.y * fc - fn.z * fs, fn.y * fs + fn.z * fc );
          fc = cos( fay ); fs = sin( fay );
          fd = vec3( fd.x * fc + fd.z * fs, fd.y, -fd.x * fs + fd.z * fc );
          fn = vec3( fn.x * fc + fn.z * fs, fn.y, -fn.x * fs + fn.z * fc );
          fc = cos( faz ); fs = sin( faz );
          fd = vec3( fd.x * fc - fd.y * fs, fd.x * fs + fd.y * fc, fd.z );
          fn = vec3( fn.x * fc - fn.y * fs, fn.x * fs + fn.y * fc, fn.z );
          transformed = aPiv + fd;
          objectNormal = normalize( fn );
          #endif
        }
        #else
        float fa = abs( aFlap );
        float fk = uSwimB.z * sw.y * fa;
        transformed.z += fk * sin( sw.w );
        transformed.x -= sign( aFlap ) * fk * 0.6 * ( 0.5 + 0.5 * cos( sw.w ) );
        #endif
        float s = 0.5 - position.z;
        float sc = clamp( s, 0.0, 1.0 );
        float span = 1.0 - uSwimA.w;
        float q = max( 0.0, sc - uSwimA.w ) / span;
        float dq = ( sc > uSwimA.w && s < 1.0 && s > 0.0 ) ? 1.0 / span : 0.0;
        float A = uSwimA.x + uSwimA.y * q + uSwimA.z * q * q;
        float dA = ( uSwimA.y + 2.0 * uSwimA.z * q ) * dq;
        float amp = uSwimB.y * sw.y;
        float arg = sw.x - uSwimB.x * sc;
        float sn = sin( arg ), cs = cos( arg );
        float o = amp * A * sn;
        float dods = amp * ( dA * sn - A * uSwimB.x * cs );
        // turning: C-shaped bend toward the side the fish turns to, pivoting about the first third
        float cb = sc - 0.35;
        o += uSwimB.w * sw.z * cb * cb;
        dods += uSwimB.w * sw.z * 2.0 * cb;
        // beyond the spine (caudal fin, snout) the shape is carried rigidly along the end tangent
        o += dods * ( s - sc );
        float th = atan( -dods );
        float ct = cos( th ), st = sin( th );
        #ifdef BEND_Y
          float lat = transformed.y;
          transformed.y = o + lat * ct;
          transformed.z -= lat * st;
          objectNormal = vec3( objectNormal.x, objectNormal.y * ct + objectNormal.z * st, -objectNormal.y * st + objectNormal.z * ct );
        #else
          float lat = transformed.x;
          transformed.x = o + lat * ct;
          transformed.z -= lat * st;
          objectNormal = vec3( objectNormal.x * ct + objectNormal.z * st, objectNormal.y, -objectNormal.x * st + objectNormal.z * ct );
        #endif
        // the lit normal was already derived from objectNormal before <begin_vertex>: derive it again
        transformedNormal = objectNormal;
        #ifdef USE_INSTANCING
          transformedNormal = mat3( instanceMatrix ) * transformedNormal;
        #endif
        transformedNormal = normalMatrix * transformedNormal;
        #ifdef FLIP_SIDED
          transformedNormal = - transformedNormal;
        #endif
        #ifndef FLAT_SHADED
          vNormal = normalize( transformedNormal );
        #endif
      }
      #else
      #ifdef PHOTO_ARCH
      {
        // チンアナゴ：穴から立ち上がった体の上のほうを、前（腹側。体を立てたとき進行方向）へ緩やかに曲げる（Γ 字）。体の途中（Z＝PHOTO_ARCH_Z0）から頭まで、一定の曲率で PHOTO_ARCH_TH だけ曲がる。
        // 貼った写真（UV）は頂点に付いてくる。曲げは体の縦断面（Y–Z）の中だけで、板の厚み（X）は変えない
        float az0 = PHOTO_ARCH_Z0;
        if ( transformed.z > az0 ) {
          float ak = PHOTO_ARCH_TH / ( 0.5 - az0 );
          float aph = ak * ( transformed.z - az0 );
          float asn = sin( aph ), acs = cos( aph );
          float ay = transformed.y;
          transformed.y = -( 1.0 - acs ) / ak + ay * acs;
          transformed.z = az0 + asn / ak + ay * asn;
        }
      }
      #endif
      float wave = sin( uTime * uSwim.x + ph - position.z * uSwim.z );
      #ifdef BEND_Y
        transformed.y += wave * uSwim.y * aBend;
      #elif defined( BEND_Z )
        transformed.z += wave * uSwim.y * aBend;
      #else
        transformed.x += wave * uSwim.y * aBend;
      #endif
      float fl = sin( uTime * uFlap.x + ph * 1.3 - position.z * uFlap.z );
      transformed.y += fl * uFlap.y * aFlap;
      #endif
      float pu = sin( uTime * uPulse.x + ph );
      transformed.xz *= 1.0 - pu * uPulse.y * aPulse;
      transformed.y += max( pu, 0.0 ) * uPulse.y * aPulse * 0.25;
      vGlow = aGlow;
      vFin = aFin > 2.5 ? 1.0 : aFin; // 3＝分離した背・臀びれ（FIN_SEP）は色・艶では通常のひれ
      vAO = aAO == 0.0 ? 1.0 : aAO;
      #ifdef GLOW_SPIN
        vGlow *= 0.15 + pow( 0.5 + 0.5 * sin( atan( position.z, position.x ) * 2.0 - uTime * 4.0 ), 3.0 ) * 1.6;
      #endif`,
    fragHead: `uniform vec3 uEyeGlow; uniform vec3 uGlowCol; uniform float uGlowAmt; varying float vGlow; varying float vFin; varying float vPh; varying float vAO; uniform float uSheen; uniform float uRim; uniform float uUvAspect; uniform float uFishSize;
      #ifdef FISH_V2
        varying float vScaleV; uniform float uScaleN; uniform float uHalfH; uniform float uBodyLen; uniform float uGillU;
      #endif`,
    fragFuncs: `
      #if defined( FISH_SCALES ) && defined( USE_MAP )
      float fishScale( vec2 uv ) {
        #ifdef FISH_V2
          // §3.4: columns per body length by species (scaleN), rows across the local body height
          if ( uScaleN <= 0.0 ) return 0.0;
          vec2 q = vec2( uv.x * uScaleN * uBodyLen, vScaleV * uScaleN * uHalfH );
        #else
          vec2 q = uv * vec2( 58.0, 58.0 * uUvAspect );
        #endif
        float row = floor( q.y );
        q.x += mod( row, 2.0 ) * 0.5;
        vec2 f = fract( q ) - vec2( 0.62, 0.5 );
        return smoothstep( 0.66, 0.15, length( f * vec2( 0.85, 1.0 ) ) );
      }
      #endif`,
    fragDiffuse: `
      diffuseColor.rgb *= vAO;
      #ifdef PHOTO_GRAY
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) ), PHOTO_GRAY ) * PHOTO_GRAY_GAIN;
      #endif
      #ifdef FISH_SCALES
        // fins are thin membranes: lighter and a little desaturated where light passes through
        if ( vFin > 0.5 && vFin < 1.5 ) {
          float fe = clamp( ( vFin - 1.0 ) / 0.49, 0.0, 1.0 );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.33 ) ) ), 0.15 ) * 1.12;
          // thin margins: paler, light passes through
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.035, fe * 0.55 );
        }
      #endif
      #if defined( FISH_SCALES ) && defined( USE_MAP ) && !defined( CR_LOD1 )
      if ( vFin < 0.5 ) diffuseColor.rgb *= 0.985 + 0.02 * fishScale( vMapUv );
      else if ( vFin < 1.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * ( 0.9 + 0.14 * abs( sin( vMapUv.y * 150.0 ) ) ), 0.7 * ( 1.0 - smoothstep( 0.8, 2.5, uFishSize ) ) );
      #endif`,
    fragBeforeLights: `
      #ifndef CR_LOD1
      #if defined( FISH_SCALES ) && defined( USE_MAP )
      {
        // relief fades with size: on big animals a texture-space pattern turns into coarse banding
        float big = 1.0 - smoothstep( 0.6, 2.0, uFishSize );
        float hb = vFin < 0.5 ? fishScale( vMapUv ) * uFishSize * 0.0006 * ( 0.3 + 0.7 * big ) : vFin < 1.5 ? abs( sin( vMapUv.y * 150.0 ) ) * uFishSize * 0.00035 * big : 0.0;
        #ifdef FISH_V2
          // §3.3: the gill cover stands a little proud of the flank behind it (light only, the shape is unchanged)
          if ( vFin < 0.5 ) {
            float av = clamp( abs( vScaleV ), 0.0, 1.0 );
            float ge = uGillU - 0.012 * ( 1.0 - av * av );
            hb += smoothstep( ge - 0.004, ge + 0.004, vMapUv.x ) * ( 1.0 - smoothstep( 0.6, 0.9, av ) ) * uFishSize * 0.0012;
          }
        #endif
        normal = uwBump( normal, hb );
      }
      #endif
      #endif`,
    fragRough: `
      #ifdef FISH_SCALES
        roughnessFactor = vFin > 1.5 ? 0.06 : vFin > 0.5 ? 0.55 : roughnessFactor;
      #elif defined( MAMMAL ) || defined( PHOTO_GLB )
        roughnessFactor = vFin > 1.5 ? 0.06 : roughnessFactor;
      #endif`,
    fragEmissive: `
      {
        // water back-scatter rim: silhouettes glow faintly against the blue, like in real underwater photos
        float rim = pow( 1.0 - clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 ), 3.0 );
        totalEmissiveRadiance += uSunCol * rim * 0.22 * uRim * exp( min( vUwPos.y, 0.0 ) / 30.0 ) * ( 1.0 - step( 1.5, vFin ) );
        // fin translucency: sunlight scattering through the membrane, strongest at the thin margin
        if ( vFin > 0.5 && vFin < 1.5 ) totalEmissiveRadiance += diffuseColor.rgb * uSunCol * clamp( ( vFin - 1.0 ) / 0.49, 0.0, 1.0 ) * 0.3 * exp( min( vUwPos.y, 0.0 ) / 30.0 );
      }
      totalEmissiveRadiance += uEyeGlow * step( 1.5, vFin );
      if ( vFin > 1.5 ) {
        // MF-E 目の光：太陽（夜はライトも）の向きと視線から決まる映り込みの点（小さくはっきり）と、角膜の縁の浅い角度の「ぬれた光」。
        // 絵に白い点は描かない。深さでの弱め方は体の縁の光と同じ。新しい材質・defines は足さない
        vec3 eyN = normalize( normal );
        vec3 eyV = normalize( vViewPosition );
        vec3 eyR = reflect( -eyV, eyN );
        float eyDep = exp( min( vUwPos.y, 0.0 ) / 30.0 );
        vec3 eyGl = vec3( 0.0 );
        #if NUM_DIR_LIGHTS > 0
          eyGl += directionalLights[ 0 ].color * pow( max( dot( eyR, directionalLights[ 0 ].direction ), 0.0 ), 120.0 ) * 1.3 * eyDep;
        #endif
        #if NUM_SPOT_LIGHTS > 0
          {
            vec3 eyL = spotLights[ 0 ].position + vViewPosition;
            float eyD = length( eyL );
            eyL /= max( eyD, 1e-4 );
            float eyCone = smoothstep( spotLights[ 0 ].coneCos, spotLights[ 0 ].penumbraCos, dot( eyL, spotLights[ 0 ].direction ) );
            eyGl += spotLights[ 0 ].color * pow( max( dot( eyR, eyL ), 0.0 ), 120.0 ) * 1.3 * eyCone * getDistanceAttenuation( eyD, spotLights[ 0 ].distance, spotLights[ 0 ].decay );
          }
        #endif
        totalEmissiveRadiance += eyGl;
        totalEmissiveRadiance += uSunCol * pow( 1.0 - clamp( dot( eyN, eyV ), 0.0, 1.0 ), 2.5 ) * 0.12 * eyDep * uRim;
      }
      #ifdef RAINBOW
        vec3 hue = 0.5 + 0.5 * cos( 6.2831 * ( vUwPos.y * 4.0 - uTime * 0.9 + vec3( 0.0, 0.33, 0.67 ) ) );
        totalEmissiveRadiance += hue * vGlow * 1.4;
      #elif defined( GLOW_BLINK )
        // per-instance blink: phase from the instance position, so the school winks on and off
        // one fish at a time and each light drops to fully dark for part of the cycle
        float blk = smoothstep( -0.3, 0.4, sin( uTime * 1.9 + vPh * 6.2831 ) );
        totalEmissiveRadiance += uGlowCol * vGlow * uGlowAmt * blk * 2.6;
      #else
        totalEmissiveRadiance += uGlowCol * vGlow * uGlowAmt * ( 2.2 + 0.6 * sin( uTime * 2.7 ) );
      #endif
      #ifndef CR_LOD1
      {
        // §5.2 sheen: the flank mirrors the bright surface when the body rolls; strength from the
        // texture alpha on v2 fish (§3.4), otherwise from the species' metal value (photo fish too)
        #ifdef SHEEN_MAP
          float shn = clamp( ( 1.0 - diffuseColor.a ) * 2.0, 0.0, 1.0 );
        #else
          float shn = uSheen;
        #endif
        float sSpec = pow( max( dot( reflect( -normalize( vViewPosition ), normalize( normal ) ), normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ), 0.0 ), 8.0 );
        totalEmissiveRadiance += uSunCol * sSpec * shn * exp( min( vUwPos.y, 0.0 ) / 25.0 );
      }
      #endif`,
  });
}

export type PhotoTarget = {
  rt: SpeciesRuntime; agent: Agent; dist: number; angle: number; inRange: boolean; reason: 'ok' | 'small' | 'murky' | 'dark' | 'hidden'; frac: number;
  /** 0..1: how close to the middle of the frame */
  centred: number;
  /** share of the body (head to tail, top to bottom) that lies inside the photo crop, 0..1 */
  fit: number;
  /** how much of the crop the subject's outline spans (0..1+, by its larger side): above ~0.9 it crowds the edges */
  fill: number;
  /** (130): the outline still overflows the crop at the sharp distance, so no framing can hold the whole
   * body (a sperm whale and the like). Such a subject is never deducted for being cut off. */
  tooBig?: boolean;
  /** 0..1: 1 = perfect side view (fish), always 1 for animals without a "side" */
  side: number;
  /** the individual is circling / charging the diver right now */
  danger: boolean;
  /** sharp-photo distance used for this subject (lens dependent) */
  clear: number;
};

/**
 * Escape direction from away-vector `away` (player -> fish): a mix of a horizontal tangent (on the side the fish
 * is already moving) and the radial direction weighted by `radialW`. Writes a unit vector into `out`.
 */
function fleeDir(away: THREE.Vector3, vel: THREE.Vector3, radialW: number, out: THREE.Vector3, side = 0): THREE.Vector3 {
  const L = away.length() || 1;
  const rx = away.x / L, ry = away.y / L, rz = away.z / L;
  const h = Math.hypot(rx, rz) || 1;
  let tx = -rz / h, tz = rx / h;
  // Phase 4: with a fixed per-individual `side`, half the school veers left and half right,
  // so a fleeing school no longer piles onto one point beside the diver
  if (side !== 0) { if (side < 0) { tx = -tx; tz = -tz; } }
  else if (tx * vel.x + tz * vel.z < 0) { tx = -tx; tz = -tz; }
  out.set(tx + rx * radialW * 1.4, ry * radialW, tz + rz * radialW * 1.4);
  return out.normalize();
}

export type CreatureEvent = { type: 'warn' | 'charge' | 'hit' | 'repel' | 'octoWarn' | 'grab' | 'approach'; def: SpeciesDef; p: THREE.Vector3; agent?: Agent; /** A-1 (106)：運搬中の攻撃（carryAggro）によるイベント。文言を分ける */ carry?: true };

/** Night dive risk: daytime fish sleep (fewer groups show), and needlefish rush at the diver's light. */
export const NIGHT = {
  /** chance multiplier for a daytime species' group to be out at night (rarity-1 species keep one group) */
  dayPresence: 0.4,
  /** 'light' aggro only reacts to a diver shallower than this (m) */
  lightDepth: 8,
  /** seconds a needlefish hangs in the beam before it charges */
  lightWind: 0.8,
};
/** A rescued animal swimming with the diver. */
const COMPANION = { ahead: 2.2, side: 1.6, minSpeed: 1.2, warp: 25, warpBack: 4 };

/** Phase 4: how schools spread over habitat points and how residents react to the diver. */
/** サンゴの周りの魚の寄せ方（住みかの選び方だけ。魚の数は変えない）。r＝「サンゴに付く」距離（m）、gain＝まだ魚のいないサンゴ 1 つ分の得点、mismatch＝形が合わない罰点、tries＝候補の数 */
export const CORAL_FISH = { r: 2, gain: 0.6, mismatch: 0.8, tries: 24 };
/** 床の高さを正確（heightAt）に測る、ダイバーからの距離（m）。これより遠くは 1 m 格子の heightFast（見えないので誤差は気にしない） */
export const FLOOR_EXACT = 45;
/** 埋まった個体の寄せ直し：試す輪の半径（m）と、元の高さからの最大のずれ（m） */
export const UNBURY = { rings: [0.4, 0.8, 1.2, 1.8, 2.5, 3.5], maxDy: 2.5 };
export const SPREAD = { cell: 5, maxSpecies: 3, maxHead: 28, hideSpread: 0.7, linger: 0.15, residentFlee: 0.75, leash: 4, leashSize: 3 };
/** 1 ダイブで会える種の数の上限（エリアごと。レア度 4・3・2 の種の数）と、絞った 1 種につき呼び戻すレア度 1 の群れの数（fill） */
/** 魚の旋回：向きの変わる速さの上限（rad/s。大型 big〜小型 small、`size` が sizeK 倍で大型寄り）・逃げの倍率・横滑りを消す速さ */
export const TURN = { big: 0.9, small: 2.6, sizeK: 1.5, burst: 2.4, minSpeed: 0.12, lateral: 3.2, lateralBurst: 0.8, acc: 6, accBurst: 18 };
export const SPECIES_CAP = { 4: 1, 3: 3, 2: 12, fill: 2 } as const;
/** Phase 4: curious species (dolphins, turtles, seals...) follow the diver for a while, then leave. */
export const CURIOUS = { startR: 25, follow: 30, leaveR: 45, cooldown: 120, side: 5, away: 60 };
/**
 * (107) 近寄ってくる種（エラブウミヘビ）。`curiousStep` の状態機械を数値だけ変えて使う（`def.approach` で上書き可）。
 * `sideSize` が 0 なら体長を横の距離に足さない。追従中の速さは `minSpeed` 以上にする。危害なし（aggro なし・追従中は押さない）。
 */
export const APPROACH = {
  startR: 10, follow: 10, leaveR: 20, cooldown: 90, side: 0.8, away: 20,
  sideSize: 0, ahead: 0.6, aheadVar: 0.4, below: 0.3, belowVar: 0.3, minSpeed: 2.0,
};
type CuriousCfg = typeof CURIOUS & Partial<typeof APPROACH>;
/** Phase 4: octopus grab (air loss, shake free with shutter taps). */
export const OCTO = { minSize: 0.3, grabR: 0.5, grabRSize: 0.8, dwell: 1.0, fleeSpeed: 0.9, first: 3, perSec: 1.5, big: 1.5, taps: 6, tapsBig: 9, maxHold: 6, cooldown: 20 };
/** Phase 4: photo targeting only counts animals the diver can actually see in the frame. */
export const PHOTO_VIS = { fogCut: 1.3, darkSeen: 4, minFit: 0.4, occTests: 8 };
/** Phase 4: bait lure limits (never too many fish, never more than 2-3 species at once). */
export const LURE = { radius: 15, maxFish: 10, maxSpecies: 3, refill: 2, fear: 0.3 };

/**
 * 写真風の体の法線に「断面の丸み」を足す（実機フィードバック 2026-12-06：横から見ると立体感がない）。
 * 取り込んだ体はほぼ平らな板で、法線の 8 割が真横を向くため、横から見ると全面が同じ明るさになる。
 * 体の断面を楕円と見なし、体長方向の区間ごとの上下の幅から高さの位置 t（-1 下 … +1 上）を出して、
 * 法線の y に t·|t|·ROUND を足す（中央はそのまま、上下の縁だけ上向き／下向きへ寄る）。
 * テクスチャの色は変えない。ひれ・目（aFin≠0）は触らない。
 */
export const PHOTO_ROUND = { k: 0.5, bins: 40 };
function roundBodyNormals(position: Float32Array, normal: Float32Array, aFin: Float32Array): Float32Array {
  const out = Float32Array.from(normal);
  const B = PHOTO_ROUND.bins, n = aFin.length;
  const lo = new Float32Array(B).fill(1e9), hi = new Float32Array(B).fill(-1e9);
  const bin = (z: number) => Math.min(B - 1, Math.max(0, Math.floor((z + 0.5) * B)));
  for (let k = 0; k < n; k++) {
    if (aFin[k] !== 0) continue;
    const b = bin(position[k * 3 + 2]), y = position[k * 3 + 1];
    if (y < lo[b]) lo[b] = y;
    if (y > hi[b]) hi[b] = y;
  }
  for (let k = 0; k < n; k++) {
    if (aFin[k] !== 0) continue;
    const b = bin(position[k * 3 + 2]), h = (hi[b] - lo[b]) / 2;
    if (!(h > 1e-4)) continue;
    const t = Math.max(-1, Math.min(1, (position[k * 3 + 1] - (hi[b] + lo[b]) / 2) / h));
    const nx = out[k * 3], ny = out[k * 3 + 1] + t * Math.abs(t) * PHOTO_ROUND.k, nz = out[k * 3 + 2];
    const l = Math.hypot(nx, ny, nz) || 1;
    out[k * 3] = nx / l; out[k * 3 + 1] = ny / l; out[k * 3 + 2] = nz / l;
  }
  return out;
}

/** 胸びれの部品を体の表面へ沿わせるときの、表面からの浮き（体長 1 に対する割合。めり込みで消えない程度） */
const PECT_FLAT_GAP = 0.004;
/** 胸びれを動かす種：海生哺乳類（クジラ・アザラシなど）だけ。サメを含む魚の胸びれは動かさない（2026-12-14 ユーザー決定、2026-12-15 にサメも動かさない指示。部品は残す） */
const photoPectMoves = (def: SpeciesDef): boolean => !!(def.fish && (def.fish.cet || def.fish.pin));
const photoPect = (def: SpeciesDef): 'move' | 'still' | 'flat' => def.kind !== 'fish' || photoPectMoves(def) ? 'move' : PHOTO_PECT_FLAT.has(def.id) ? 'flat' : 'still';

/** 読み込んだ写真風モデルから、今の泳ぎのシェーダが使う属性を持つ形を作る */
function photoGeometry(l: PhotoLevel, kind = 'fish', noEye = false, pect: 'move' | 'still' | 'flat' = 'move'): THREE.BufferGeometry {
  const m = l.model, n = m.aFin.length;
  // 胸びれ（aFin=1 で aPiv が非 0 の頂点）：魚は動かさない（still：aPiv を 0 にする＝シェーダが回さない）。部品は消さない。
  // flat：さらに写真の胸びれと二重に見える種で、部品の頂点を体の表面へ沿わせる（体の外へ張り出させない）
  let piv = m.piv, pos0: Float32Array | null = null;
  if (piv && pect !== 'move') {
    const isP = (k: number) => m.aFin[k] === 1 && (piv![k * 3] !== 0 || piv![k * 3 + 1] !== 0 || piv![k * 3 + 2] !== 0);
    if (pect === 'flat') {
      const body: number[] = [];
      for (let k = 0; k < n; k++) if (m.aFin[k] === 0) body.push(k);
      const p2 = Float32Array.from(m.position);
      for (let k = 0; k < n; k++) {
        if (!isP(k)) continue;
        const sx = piv[k * 3] < 0 ? -1 : 1;
        let best = -1, bd = Infinity;
        for (const j of body) {
          if (m.position[j * 3] * sx <= 0) continue;
          const dy = m.position[j * 3 + 1] - m.position[k * 3 + 1], dz = m.position[j * 3 + 2] - m.position[k * 3 + 2], d = dy * dy + dz * dz;
          if (d < bd) { bd = d; best = j; }
        }
        if (best >= 0) p2[k * 3] = sx * (Math.abs(m.position[best * 3]) + PECT_FLAT_GAP);
      }
      pos0 = p2;
    }
    const p3 = new Float32Array(piv.length);
    for (let k = 0; k < n; k++) if (!isP(k)) p3.set(piv.subarray(k * 3, k * 3 + 3), k * 3);
    piv = p3;
  }
  // 写真に描かれた目と別に、モデルの目の部品（aFin=2）が別の位置に出て「目が 4 つ」に見える種：目の部品を体の中心線へ引き込んで隠す（PHOTO_NO_EYE）
  let pos = pos0 ?? m.position;
  if (noEye) { pos = Float32Array.from(pos); for (let k = 0; k < n; k++) if (m.aFin[k] === 2) pos[k * 3] = 0; }
  // 魚以外（クラゲ・エイ・ウミガメ・タコなど）：GLB に動きの重みが無いので、形から推定する（photoMotion.ts。重みが GLB にあればそちらを使う）
  const mo = kind === 'fish' ? null : deriveMotion(kind, m.position, m.aFin);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(roundBodyNormals(m.position, m.normal, m.aFin), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  g.setAttribute('aFin', new THREE.BufferAttribute(m.aFin, 1));
  g.setAttribute('aFlap', new THREE.BufferAttribute(mo && m.aFlap.every((v) => v === 0) ? mo.aFlap : m.aFlap, 1));
  g.setAttribute('aBend', new THREE.BufferAttribute(m.aBendG ?? mo?.aBend ?? new Float32Array(n), 1));
  g.setAttribute('aPulse', new THREE.BufferAttribute(m.aPulseG ?? mo?.aPulse ?? new Float32Array(n), 1));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  g.setAttribute('aPiv', new THREE.BufferAttribute(piv ?? new Float32Array(n * 3), 3)); // 胸びれのヒンジ点（無ければ 0＝動かさない）
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  return g;
}
function photoTexture(l: PhotoLevel): THREE.Texture {
  const tex = new THREE.Texture(l.image);
  tex.flipY = false; // glTF の UV のまま貼る
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const PHOTO_SMALL = 0.04;
/** 頭だけを砂から出す種（メガネアゴアマダイ・ハナヒゲウツボの幼魚。`headOnly`）の中心の高さ：傾けた体の後ろの端が砂の面に来る（pitch が立つほど高い） */
const buriedLift = (def: { pitch?: number }, s: number): number => s * 0.5 * Math.sin(-(def.pitch ?? -1.2)) - s * 0.06;
/** 分離した背びれ・臀びれの横倒れ（sway）。回転角＝付け根の位置の体の横ずれ（体長比）× gain × 重み（付け根 0 → 先端 1）。lag＝体の波より遅らせる位相（rad）、max＝角の上限（rad） */
const FIN_SWAY = { gain: 4, lag: 0.9, max: 0.45 };
/** 腹を砂につけて休む平たい魚（写真風の寝かせた板。2026-12-14 写真チェック「アンコウ…砂に埋もれる想定？」）：普通の魚の休む高さ s×0.1（約 6cm 浮く）だと砂から浮いて見えるので、ほぼ接地（s×0.02）にする。埋もれさせない */
/** チンアナゴの曲げ（写真風）：z0＝曲げ始め（体長 1 に対し頭が +0.5）、th＝頭までに曲がる角（rad）。2026-12-14 写真チェック「Γみたいな形で出るべき（直角じゃなくて緩やか）」 */
const ARCH = { z0: -0.1, th: 1.0 };
const FLAT_REST = new Set(['anko', 'magochi']);
/** 写真風モデルの色を灰色へ寄せる量 [灰色への寄せ 0＝そのまま〜1＝完全な灰色, 明るさの倍率]。モデルの写真を作り直さずに、種ごとに色味を調える（2026-12-15 ユーザー指示：ラブカをもっと灰色っぽく） */
const PHOTO_GRAY: Record<string, [number, number]> = { rabuka: [0.8, 2.1] };
/** 写真風：胸びれ（羽根）を畳んで泳ぐ種（2026-12-14 写真チェック：トビウオ・ハマトビウオ「泳いでいるときは羽根は畳まれているはず」）。y＝背の高さ（これより上を押しつぶす。体長 1 に対する値。両種とも体の背は約 0.09）、k＝上の部分を残す割合、x＝その部分の横幅の残し方 */
const PHOTO_FOLD_FINS = new Set(['tobiuo', 'offshoreflying']);
const FOLD_FIN = { y: 0.1, k: 0.1, x: 0.6 };
/** 遠景カードを使う視線の仰角の上限（体の横軸から。tan 40°＝0.84 が入る側、tan 36°＝0.73 が戻る側）。これより上や下から見る遠景は L1 メッシュ */
export const CARD_TOP = { enter: Math.tan((40 * Math.PI) / 180), leave: Math.tan((36 * Math.PI) / 180), range: 28 };
/** 遠景の魚の出現数の絞り：from m より遠い小〜中型の魚は、決まった個体を keep の割合だけ描く（近景の賑わいは残す。当たり・撮影の対象にもしない） */
export const FAR_THIN = { from: 14, keep: 0.5 }; // 2026-12-14：16 m 以遠で 70%→14 m 以遠で 50%（高精細化の相殺。ユーザー許可）
const _qv = new THREE.Vector3();
const _mLab = new THREE.Matrix4();
/** 砂地の巣穴の魚（ハゼ類）：岩への埋まり防止と、撮影できる距離の窓。hide=隠れる半径(m)（旧 flee 3.2 は小型種だと撮れる距離より遠く、近づくと必ず隠れて撮れなかった） */
const BURY_FIX = { range: 45, every: 8, rockOver: 0.12, rings: [0.6, 1.2, 2.0], hide: 1.0, minFrac: 0.015 };
export class Creatures {
  /** encounters for the game layer (warnings, charges, bites); drained every frame */
  events: CreatureEvent[] = [];
  /** time budget per frame for lazily building species meshes (raised while a loading screen is up) */
  buildBudgetMs = 6;
  /** gear effects set by the game: rebreather (no bubbles) shrinks flight distance; shark shield turns charges away */
  stealth = 1;
  shield = false;
  /** night dive: nocturnal species come out */
  night = false;
  /** staged individuals for a special sight: species id -> fixed poses (head-up sleeping whales, ...) */
  stage = new Map<string, { p: THREE.Vector3; yaw: number; pitch: number; s?: number; still?: boolean }[]>();
  /**
   * デバッグ（dive/RESUME.md の除去手順）：選んだ種だけを潜り始めの周囲に置くモード。null なら通常。
   * ids＝選んだ種、per＝種ごとの匹数。ここが入っている間は通常の出現（presence・群れの再配置・夜の入れ替わり）を使わない。
   */
  only: { ids: Set<string>; per: number } | null = null;
  /** test-only: pin agent 0 of a species */
  pin: { id: string; p: THREE.Vector3; yaw: number } | null = null;
  /** a rescued animal that swims beside the diver for the rest of the dive (agent 0 of that species) */
  companion: { id: string; p: THREE.Vector3; v: THREE.Vector3; yaw: number } | null = null;
  /** the diver's light is on (set by the game each frame); 'light' aggro species react to it at night */
  lightOn = false;
  /** A-1 (106)：獲物（銛で突いた魚）を運んでいる（Game が毎フレーム入れる。チュートリアル・ウニ漁・ADS・浮上中は false）。false→true で `cAggro` を決める */
  carrying = false;
  /** A-1：いま運搬中の攻撃で周回・突進している個体の数（毎フレームの始めに数え直す。上限は CARRY_SHARK.maxAtOnce） */
  private carryBusy = 0;
  /** the diver is in the ADS (deep dive): curious followers turn back (set by the game, Phase 4) */
  ads = false;
  /** F3-2 (53)：チュートリアルのダイブでは、好奇心のある生き物がついてくる動きを止める（教えている最中に別の刺激を入れない） */
  noCurious = false;
  readonly group = new THREE.Group();
  readonly list: SpeciesRuntime[] = [];
  private rnd = mulberry32(77);
  private haloTex = makeSoftDot('rgba(255,255,255,1)', 'rgba(255,255,255,0.25)');
  time = 0;
  /** the individual in the viewfinder (set by the game): always simulated every frame */
  focus: Agent | null = null;

  private homes!: Homes;
  constructor(homes: Homes) {
    this.homes = homes;
    this.imp = new Impostors(this.group);
    for (const def of SPECIES) this.list.push(this.spawn(def, homes));
    this.settleAll();
  }

  /** how many groups were sent to each habitat point this dive (spreads species out instead of stacking them) */
  private homeUse = new Map<THREE.Vector3, number>();

  /** Phase 4: presence multiplier from the day's weather, set by the game at dive start (1 = no effect). */
  weatherMult: (def: SpeciesDef) => number = () => 1;
  /** F4-5 (81)：海図のないゲートのエリア。zone＝そのエリアの種は全群れを出さない。inside＝その地点がゲートの内側（壁より少し外から）。Game が潜る前に設定 */
  gate: { zone: (z: string) => boolean; inside: (x: number, z: number) => boolean } = { zone: () => false, inside: () => false };
  /** ゲートの内側で出さない群れか（種のエリアが閉じている、または住みかが内側） */
  private gated(def: SpeciesDef, g: Group): boolean {
    return this.gate.zone(def.zone) || this.gate.inside(g.home.x, g.home.z);
  }
  /** Phase 4: the bait cloud in the water right now, if any. */
  bait: { p: THREE.Vector3; t: number; kind: string; eats: (def: SpeciesDef) => boolean; fish: Set<Agent>; species: Set<string>; refill: number; life: number } | null = null;
  /** Phase 4: the octopus holding the diver right now, if any (the game drains the air and counts taps). */
  grab: { rt: SpeciesRuntime; a: Agent; t: number; taps: number; need: number } | null = null;

  /** Phase 4 crowding map: 5 m cell -> species id -> number of groups living there (swimming kinds only). */
  private spotMix = new Map<string, Map<string, number>>();
  /** 散らし：5 m 格子ごとの住みかの匹数（群れの平均の匹数の合計）。SPREAD.maxHead を超える格子は最後の手段 */
  private spotHead = new Map<string, number>();
  private coralAllCache: THREE.Vector3[] | null = null;

  private cellKey(x: number, z: number): string {
    return Math.floor(x / SPREAD.cell) + ',' + Math.floor(z / SPREAD.cell);
  }

  /** Would one more group of `id` overcrowd this cell (already SPREAD.maxSpecies other swimming species)? */
  private mixFull(id: string, x: number, z: number): boolean {
    const k = this.cellKey(x, z);
    const def = SPECIES_BY_ID.get(id);
    if (def && def.behavior !== 'pelagic' && id !== 'sardine' && (this.spotHead.get(k) ?? 0) + Math.ceil(def.count / Math.max(1, def.groups)) > SPREAD.maxHead) return true;
    const m = this.spotMix.get(k);
    if (!m) return false;
    let n = 0;
    for (const k of m.keys()) if (k !== id) n++;
    return n >= SPREAD.maxSpecies;
  }

  /** Register a group's home cell (and unregister the old one). Only swimming kinds count toward crowding. */
  private mixSet(def: SpeciesDef, g: Group, p: THREE.Vector3): void {
    if (def.region === 'coralTops') this.coralCover(g, p);
    if (g.cell) {
      const m = this.spotMix.get(g.cell);
      if (m) {
        const n = (m.get(def.id) ?? 1) - 1;
        if (n <= 0) m.delete(def.id); else m.set(def.id, n);
        if (!m.size) this.spotMix.delete(g.cell);
      }
      const h = (this.spotHead.get(g.cell) ?? 0) - (g.head ?? 0);
      if (h > 0) this.spotHead.set(g.cell, h); else this.spotHead.delete(g.cell);
      g.cell = undefined; g.head = 0;
    }
    if (!(def.kind === 'fish' || def.kind === 'ray' || def.kind === 'squid' || def.kind === 'turtle')) return;
    const k = this.cellKey(p.x, p.z);
    let m = this.spotMix.get(k);
    if (!m) this.spotMix.set(k, (m = new Map()));
    m.set(def.id, (m.get(def.id) ?? 0) + 1);
    g.head = Math.ceil(def.count / Math.max(1, def.groups));
    this.spotHead.set(k, (this.spotHead.get(k) ?? 0) + g.head);
    g.cell = k;
  }

  /** Habitat list for a region name; 'coralTops' also draws on every coral colony top (Phase 4). */
  private homeList(reg: string): THREE.Vector3[] {
    if (reg === 'coralTops') {
      if (!this.coralAllCache) this.coralAllCache = [...this.homes.coralTops, ...this.homes.coralAll];
      return this.coralAllCache;
    }
    return (this.homes as unknown as Record<string, THREE.Vector3[]>)[reg];
  }

  /**
   * サンゴの周りの魚（住みかが coralTops の群れ）：サンゴ礁の 7 割ほどのサンゴに魚が付くよう、住みかの選び方だけを寄せる（魚の数は増やさない）。
   * 候補の点ごとに「半径 CORAL_FISH.r m 以内の、まだ群れが付いていないサンゴの数」（`coralGain`）が多い点を選ぶ（集合の被覆）。
   * 付いた印は群れごとに持ち（`Group.cov`）、群れが引っ越せば外す。形の合わない候補（小さなスズメダイ類＝枝状・ブッシュ以外、ハタ・ゴンベ類＝テーブル・塊以外）は罰点。
   */
  private coralCovCount = new Map<THREE.Vector3, number>();
  private coralGrid: Map<string, THREE.Vector3[]> | null = null;
  private coralCellKey(x: number, z: number): string { return Math.floor(x / CORAL_FISH.r) + ',' + Math.floor(z / CORAL_FISH.r); }
  /** 点 (x,z) の半径 CORAL_FISH.r m 以内にあるサンゴの点 */
  private coralWithin(x: number, z: number): THREE.Vector3[] {
    if (!this.coralGrid) {
      this.coralGrid = new Map();
      for (const q of this.homeList('coralTops')) {
        const k = this.coralCellKey(q.x, q.z);
        let a = this.coralGrid.get(k);
        if (!a) this.coralGrid.set(k, (a = []));
        a.push(q);
      }
    }
    const cx = Math.floor(x / CORAL_FISH.r), cz = Math.floor(z / CORAL_FISH.r), out: THREE.Vector3[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = this.coralGrid.get((cx + i) + ',' + (cz + j));
      if (a) for (const q of a) if (Math.hypot(q.x - x, q.z - z) <= CORAL_FISH.r) out.push(q);
    }
    return out;
  }
  private coralGain(x: number, z: number): number {
    let n = 0;
    for (const q of this.coralWithin(x, z)) if (!this.coralCovCount.get(q)) n++;
    return n;
  }
  /** 群れ g の住みかが p になった：前の印を外し、p の近くのサンゴに印をつける */
  private coralCover(g: Group, p: THREE.Vector3): void {
    if (g.cov) for (const q of g.cov) { const n = (this.coralCovCount.get(q) ?? 1) - 1; if (n > 0) this.coralCovCount.set(q, n); else this.coralCovCount.delete(q); }
    g.cov = this.coralWithin(p.x, p.z);
    for (const q of g.cov) this.coralCovCount.set(q, (this.coralCovCount.get(q) ?? 0) + 1);
  }
  private coralFit(def: SpeciesDef, q: THREE.Vector3): number {
    const kind = this.homes.coralKind.get(q);
    if (!kind) return 0;
    if (def.hab === 'coralHover') return kind === 'branch' || kind === 'bush' ? 0 : CORAL_FISH.mismatch;
    if (def.hab === 'perch') return kind === 'table' || kind === 'brain' ? 0 : CORAL_FISH.mismatch;
    return 0;
  }

  /** Of a few random candidates, take the least crowded habitat point. */
  private pickSpread(arr: THREE.Vector3[], ok: (q: THREE.Vector3) => boolean = () => true, tries = 8, id?: string): THREE.Vector3 | null {
    if (id) tries *= 2; // Phase 4: with a species id, sample more so the crowding check can bite
    const coral = !!id && arr === this.coralAllCache;
    const def = coral ? SPECIES_BY_ID.get(id!) : undefined;
    if (coral) tries = CORAL_FISH.tries;
    let best: THREE.Vector3 | null = null, bestUse = Infinity;
    for (let k = 0, found = 0; k < tries * 5 && found < tries; k++) {
      const q = arr[Math.floor(this.rnd() * arr.length)];
      if (!q || !ok(q)) continue;
      found++;
      let u = (this.homeUse.get(q) ?? 0) + this.rnd() * 0.5;
      if (id && this.mixFull(id, q.x, q.z)) u += 50; // crowded cell: last resort only
      if (coral) u += -this.coralGain(q.x, q.z) * CORAL_FISH.gain + (def ? this.coralFit(def, q) : 0);
      if (u < bestUse) { bestUse = u; best = q; }
    }
    if (best) this.homeUse.set(best, (this.homeUse.get(best) ?? 0) + 1);
    this.lastPick = best;
    return best;
  }

  /**
   * Phase 9 S5: the home points a river / estuary species may use. `reed` is shared by the estuary and the river's lower reach (own zone only);
   * an estuary species keeps 15 m off the river's mouth, a river species off the first 12 m of the river and the bank-side 25% of the channel (its group would leave the zone).
   */
  private southHomes(def: SpeciesDef, all: THREE.Vector3[]): THREE.Vector3[] {
    const reg = def.region as string;
    let own = reg === 'reed' ? all.filter((q) => zoneAt(q.x, q.z) === def.zone) : all;
    if (def.zone === 'estuary') own = own.filter((q) => q.z > -285); // the last 15 m of the estuary meet the river's mouth: a group roaming 20 m would swim into the river zone
    if (def.zone === 'river' && reg !== 'riverBasin' && reg !== 'riverBasinFloor') own = own.filter((q) => { if (q.z > -312) return false; const r = riverDist(q.x, q.z); return r.d < 0.75 * r.w; });
    return own.length ? own : all;
  }

  private whaleList: THREE.Vector3[] | null = null;
  /** 直前の pickSpread／pickHome が選んだ元の点（群れの `src` に入れる） */
  private lastPick: THREE.Vector3 | null = null;

  private pickHome(def: SpeciesDef, homes: Homes, i: number): THREE.Vector3 {
    const r = this.rnd;
    const reg = def.region;
    const fromList = (arr: THREE.Vector3[]) => (this.pickSpread(arr, () => true, 8, def.id) ?? arr[Math.floor(r() * arr.length) % Math.max(1, arr.length)]).clone();
    let p: THREE.Vector3;
    this.lastPick = null;
    if (reg === 'whale' || (def.whale !== undefined && i < def.whale)) {
      p = fromList(this.whaleList ??= whaleHomes());
    } else if (reg === 'anemones') {
      // each anemonefish species keeps its own host anemones
      const off: Record<string, number> = { clownfish: 0, hamakumanomi: 9, kumanomi: 14, hanabirakuma: 19 };
      this.lastPick = homes.anemones[((off[def.id] ?? 0) + i) % homes.anemones.length];
      p = this.lastPick.clone();
    }
    else if (reg === 'crevices') p = homes.crevices[(i * 7) % homes.crevices.length].clone();
    else if (reg === 'reefSpots') p = fromList(homes.reefSpots);
    else if (reg === 'rockSpots') p = fromList(homes.rockSpots);
    else if (reg === 'coralTops') p = fromList(this.homeList('coralTops'));
    else if (reg === 'underTables') p = fromList(homes.underTables);
    else if (reg === 'wallSpots') p = fromList(homes.wallSpots);
    else if (reg === 'sandSpots') p = fromList(homes.sandSpots);
    else if (reg === 'grassSpots') p = fromList(homes.grassSpots);
    else if (reg === 'bommieSpots') p = fromList(homes.bommieSpots);
    else if (reg === 'coldSpots') p = fromList(homes.coldSpots);
    else if (reg === 'caveSpots') {
      // 洞窟の奥（出口の通路）にも群れを置く：3 群れに 1 つは出口側の居場所（z>966）から選ぶ。この群れは動かさない（relocate が洞窟の外側へ引き戻さない）
      const exitList = i % 3 === 0 ? homes.caveSpots.filter((q) => q.z > CAVE_EXIT_Z) : [];
      p = fromList(exitList.length ? exitList : homes.caveSpots);
    }
    else if (reg === 'caveTopSpots') p = fromList(homes.caveTopSpots);
    else if (reg === 'kelpSpots') p = fromList(homes.kelpSpots);
    else if (reg === 'yagiSpots') p = fromList(homes.yagiSpots);
    else if (typeof reg === 'string' && SOUTH_REGIONS.has(reg)) {
      p = fromList(this.southHomes(def, homes[reg as keyof Homes] as THREE.Vector3[]));
    }
    else if (reg === 'vent') {
      const a = r() * Math.PI * 2, d = 5 + r() * 18;
      const x = VENT.x + Math.cos(a) * d, z = VENT.z + Math.sin(a) * d;
      p = new THREE.Vector3(x, heightFast(x, z), z);
    } else if (reg === 'eelPatch') {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * GARDEN_EEL_PATCH.r;
      const x = GARDEN_EEL_PATCH.x + Math.cos(a) * d, z = GARDEN_EEL_PATCH.z + Math.sin(a) * d;
      p = new THREE.Vector3(x, heightFast(x, z), z);
    } else {
      let x = 0, z = 0, ground = 0, y = 0;
      for (let k = 0; k < 40; k++) {
        const rg = reg as [number, number, number, number];
        x = rg[0] + r() * (rg[1] - rg[0]);
        z = rg[2] + r() * (rg[3] - rg[2]);
        ground = heightFast(x, z);
        y = -(def.depth[0] + r() * (def.depth[1] - def.depth[0]));
        if (k <= 30 && this.mixFull(def.id, x, z)) continue; // Phase 4: don't stack into a crowded cell
        if (y > ground + 1) break;
      }
      p = new THREE.Vector3(x, Math.max(y, ground + 0.8), z);
    }
    return p;
  }

  /** Altitude band [min,max] and its anchor for a habitat. 'home' = relative to the habitat point (coral top etc.). */
  private band(def: SpeciesDef): { lo: number; hi: number; anchor: 'home' | 'ground' | 'abs' } | null {
    switch (def.hab) {
      case 'coralHover': return { lo: 0.25, hi: 1.0, anchor: 'home' };
      case 'coralPick': return { lo: 0.05, hi: 0.6, anchor: 'home' };
      case 'cleaner': return { lo: 0.25, hi: 0.6, anchor: 'home' };
      case 'under': return { lo: -0.25, hi: 0.05, anchor: 'home' };
      case 'wall': return { lo: -1.5, hi: 3, anchor: 'home' };
      case 'reefRoam': case 'rockyRoam': return { lo: 0.6 + def.size, hi: 2.5 + def.size, anchor: 'ground' };
      case 'midwater': return { lo: 3 + def.size, hi: 10 + def.size * 2, anchor: 'ground' };
      case 'sandForage': return { lo: 0.12 + def.size * 0.15, hi: 0.4 + def.size * 0.3, anchor: 'ground' };
      case 'seagrass': return { lo: 0.3, hi: 1.1, anchor: 'ground' };
      case 'surface': return { lo: -1.8, hi: -0.35, anchor: 'abs' };
      default: return null;
    }
  }

  private nearFrom(list: THREE.Vector3[], c: THREE.Vector3, rad: number): THREE.Vector3 | null {
    const r = this.rnd;
    for (let k = 0; k < 24; k++) {
      const q = list[Math.floor(r() * list.length)];
      if (q && Math.abs(q.x - c.x) < rad && Math.abs(q.z - c.z) < rad) return q;
    }
    return null;
  }

  private habTarget(def: SpeciesDef, g: Group, out: THREE.Vector3): boolean {
    const b = this.band(def);
    if (!b) return false;
    const r = this.rnd;
    const H = this.homes;
    const rnd = (a: number, c: number) => a + r() * (c - a);
    switch (def.hab) {
      case 'coralHover': case 'cleaner': out.set(g.home.x + rnd(-0.4, 0.4), 0, g.home.z + rnd(-0.4, 0.4)); break;
      case 'under': out.set(g.home.x + rnd(-0.3, 0.3), 0, g.home.z + rnd(-0.3, 0.3)); break;
      case 'wall': out.set(g.home.x + rnd(-2, 2), 0, g.home.z + rnd(-1, 1)); break;
      case 'coralPick': {
        const q = this.nearFrom(H.coralTops, g.home, 9) ?? g.home;
        out.set(q.x + rnd(-0.3, 0.3), 0, q.z + rnd(-0.3, 0.3));
        out.y = q.y + rnd(b.lo, b.hi);
        return true;
      }
      case 'sandForage': {
        const q = this.nearFrom(H.sandSpots, g.home, 16);
        if (q) out.set(q.x + rnd(-2, 2), 0, q.z + rnd(-2, 2));
        else out.set(g.home.x + rnd(-8, 8), 0, g.home.z + rnd(-8, 8));
        break;
      }
      case 'seagrass': {
        const q = this.nearFrom(H.grassSpots, g.home, 18) ?? g.home;
        out.set(q.x + rnd(-2, 2), 0, q.z + rnd(-2, 2));
        break;
      }
      default: out.set(g.home.x + rnd(-1, 1) * g.roam, 0, g.home.z + rnd(-1, 1) * g.roam);
    }
    if (SOUTH_REGIONS.has(def.region as string) && heightFast(out.x, out.z) > -0.9) out.set(g.home.x, 0, g.home.z); // Phase 9 S4: never target the bank
    if (b.anchor === 'home') out.y = g.home.y + rnd(b.lo, b.hi);
    else if (b.anchor === 'abs') out.y = rnd(b.lo, b.hi);
    else out.y = Math.min(this.groundY(def, out.x, out.z) + rnd(b.lo, b.hi), -0.8);
    return true;
  }

  /** Ground under an animal: cave-top sand species stand on the plateau, not in the trench below. */
  private groundY(def: SpeciesDef, x: number, z: number, exact = true): number {
    return def.region === 'caveTopSpots' ? (caveTopAt(x, z) ?? (exact ? heightAt(x, z) : heightFast(x, z))) : exact ? heightAt(x, z) : heightFast(x, z);
  }

  /** Animals that live on the bottom and must sit on it (sand, rock or coral), never hover. */
  private benthic(def: SpeciesDef): boolean {
    if (def.kind === 'none') return false;
    return def.behavior === 'static' || (def.behavior === 'bottom' && def.kind !== 'ray' && def.kind !== 'dumbo');
  }

  /** Height at which a benthic animal rests on the real surface (terrain or rock / coral top). */
  private restY(def: SpeciesDef, x: number, z: number, s: number, yaw?: number): number {
    // 修正バッチ4 F4-105 (105): ウニ・ナマコなどの無脊椎は体の下の点の最大値に置く（最小値だと斜面・岩の縁でめり込んだ）。這うナマコは向き yaw があれば体の幅の輪と前後の線、なければ体の長さの半分の輪
    const base = def.region === 'caveTopSpots' ? (caveTopAt(x, z) ?? surfaceAt(x, z)) : def.kind === 'inv' ? (yaw !== undefined ? surfaceRestAt(x, z, s * 0.12, yaw, s * 0.4) : surfaceRestAt(x, z, Math.min(0.4, s * 0.4))) : surfaceAt(x, z);
    return base + (def.kind === 'fish' ? s * (FLAT_REST.has(def.id) ? 0.02 : 0.1) : def.kind === 'octopus' ? s * 0.08 : 0.005);
  }

  /**
   * Phase 9 S5: where a river / estuary animal rests when its first spot is a boulder top or bank above the water: the nearest spot (1–3 m
   * round its home point) whose surface is under water, else the floor itself. Writes x, z and y into `out`.
   */
  private restSouth(def: SpeciesDef, home: THREE.Vector3, s: number, out: THREE.Vector3): void {
    for (let rad = 1; rad <= 3; rad += 1) {
      for (let k = 0; k < 8; k++) {
        const x = home.x + Math.cos((k / 8) * Math.PI * 2) * rad, z = home.z + Math.sin((k / 8) * Math.PI * 2) * rad;
        if (heightFast(x, z) > -0.9) continue;
        const y = this.restY(def, x, z, s);
        if (y < -0.4) { out.set(x, y, z); return; }
      }
    }
    out.set(home.x, heightFast(home.x, home.z) + 0.02, home.z);
  }

  /** Same, cached per agent while it crawls (re-sampled every 10 cm or 0.15 rad of turn). */
  private crawlY(def: SpeciesDef, a: Agent): number {
    const yaw = Math.atan2(2 * (a.q.x * a.q.z + a.q.w * a.q.y), 1 - 2 * (a.q.x * a.q.x + a.q.y * a.q.y)); // 今の体の前方
    const turned = a.gh === undefined || Math.abs(Math.atan2(Math.sin(yaw - a.gh), Math.cos(yaw - a.gh))) > 0.15;
    if (a.gx === undefined || turned || Math.abs(a.p.x - a.gx) + Math.abs(a.p.z - a.gz!) > 0.1) {
      a.gx = a.p.x; a.gz = a.p.z; a.gh = yaw; a.gy = this.restY(def, a.p.x, a.p.z, a.s, yaw);
    }
    return a.gy!;
  }

  private altitude(def: SpeciesDef): number {
    if (def.kind === 'inv' && (def.behavior === 'bottom' || def.behavior === 'static')) return 0.0;
    switch (def.behavior) {
      case 'bottom': return def.kind === 'isopod' ? 0.02 : def.kind === 'dumbo' ? 0.6 : 0.35;
      case 'static': return def.kind === 'ray' ? 0.02 : 0;
      case 'buried': return 0;
      case 'anemone': return 0.35;
      case 'crevice': return 0;
      case 'school': case 'solo': return def.region === 'reefSpots' ? 1.2 + def.size * 2 : 0.8 + def.size;
      default: return 1.5 + def.size * 0.5;
    }
  }

  private spawn(def: SpeciesDef, homes: Homes): SpeciesRuntime {
    const r = this.rnd;
    const rt: SpeciesRuntime = { def, agents: [], groups: [], active: false, bounds: new THREE.Box3(), slot: 0 };
    for (let gi = 0; gi < def.groups; gi++) {
      const home = this.pickHome(def, homes, gi);
      if (def.behavior !== 'static' && def.behavior !== 'buried' && def.behavior !== 'crevice' && def.behavior !== 'anemone') {
        const g0 = heightAt(home.x, home.z);
        home.y = Math.max(home.y, g0 + this.altitude(def));
      }
      const roam = def.behavior === 'pelagic' ? 60 : def.behavior === 'drift' ? 14 : def.region === 'reefSpots' ? 5 : def.zone === 'river' ? 9 : 20; // the river is 14–22 m wide: a group stays near its pool
      const gNew: Group = { c: home.clone(), t: home.clone(), home, v: new THREE.Vector3(), roam, timer: 0, src: this.lastPick ?? undefined };
      rt.groups.push(gNew);
      this.mixSet(def, gNew, home);
    }
    // (133) formation points already placed, per group: a swimmer's target is its offset swung by
    // its own phase, and that pattern rotates rigidly (every offset turns at the same rate), so the
    // distance between two groupmates' formation points never changes after spawn. Keeping those
    // points apart here keeps the bodies apart for the whole dive.
    const formPts: { raw: THREE.Vector3; eff: THREE.Vector3 }[][] = rt.groups.map(() => []);
    for (let i = 0; i < def.count; i++) {
      const gi = i % def.groups;
      const g = rt.groups[gi];
      const spread = def.spread ?? (def.behavior === 'anemone' ? 0.45 : 0.6);
      const ph = r() * 100;
      // (133): the formation box grows with the body. With the old fixed ±0.6 m box, every groupmate
      // of a big species sat on nearly the same point — three 15 m sperm whales (or eight 2 m
      // dolphins) in a 1.2 m box — and the bodies merged into one blob for the whole dive.
      const box = Math.max(spread, def.size * 0.9);
      const drawOff = (b: number): THREE.Vector3 => {
        const o = new THREE.Vector3((r() - 0.5) * 2, (r() - 0.5) * 2 * 0.5, (r() - 0.5) * 2).multiplyScalar(b);
        if (def.id === 'sardine') o.setFromSphericalCoords(b * (0.35 + 0.65 * Math.cbrt(r())), Math.acos(2 * r() - 1), r() * Math.PI * 2);
        return o;
      };
      let off = drawOff(box);
      if (def.id !== 'sardine' && formPts[gi].length) {
        // (133): keep this individual at least ~0.8 body lengths — horizontally — from every
        // groupmate, both at its spawn point (the raw offset: spawn and relocate place the body
        // there) and at its formation point (the offset swung by its phase). Widen the box a
        // little rather than give up, and keep the best candidate if the group is truly crowded.
        const minSep = def.size * 0.8;
        const cp = Math.cos(ph), sp = Math.sin(ph);
        let best = off, bestD = -1;
        for (let k = 0; k < 40; k++) {
          const cand = k === 0 ? off : drawOff(box * (1 + Math.floor(k / 8) * 0.5));
          let d = Infinity;
          for (const q of formPts[gi]) {
            d = Math.min(d, Math.hypot(cand.x - q.raw.x, cand.z - q.raw.z)); // spawn point
            d = Math.min(d, Math.hypot(cand.x * cp - cand.z * sp - q.eff.x, cand.x * sp + cand.z * cp - q.eff.z)); // formation point
          }
          if (d > bestD) { bestD = d; best = cand; }
          if (d >= minSep) break;
        }
        off = best;
      }
      if (def.id !== 'sardine') formPts[gi].push({ raw: new THREE.Vector3(off.x, 0, off.z), eff: new THREE.Vector3(off.x * Math.cos(ph) - off.z * Math.sin(ph), 0, off.x * Math.sin(ph) + off.z * Math.cos(ph)) });
      const a: Agent = {
        p: g.c.clone().add(off),
        v: new THREE.Vector3(r() - 0.5, 0, r() - 0.5).multiplyScalar(def.speed),
        q: new THREE.Quaternion(),
        s: def.size * (0.85 + r() * 0.3),
        g: gi,
        off,
        ph,
        retract: 0,
        alarm: 0,
        yaw: r() * Math.PI * 2,
      };
      // fixed placements
      if (def.behavior === 'buried') {
        if (def.region === 'eelPatch') {
          const a2 = r() * Math.PI * 2, d = Math.sqrt(r()) * GARDEN_EEL_PATCH.r;
          a.p.set(GARDEN_EEL_PATCH.x + Math.cos(a2) * d, 0, GARDEN_EEL_PATCH.z + Math.sin(a2) * d);
          a.p.y = heightAt(a.p.x, a.p.z) - 0.12 * a.s;
          a.fixed = true;
        } else {
          // goby hovering over its burrow (or a tube worm fixed on coral)
          a.p.set(g.home.x + (r() - 0.5) * 1.2, 0, g.home.z + (r() - 0.5) * 1.2);
          a.p.y = def.anchorHome ? g.home.y + (r() - 0.5) * 0.2 : this.groundY(def, a.p.x, a.p.z) + (def.headOnly ? buriedLift(def, a.s) : 0.12 + a.s * 0.3);
          if (def.anchorHome) a.fixed = true;
        }
      } else if (def.behavior === 'crevice' && SOUTH_REGIONS.has(def.region as string)) {
        // Phase 9 S5: river eels / catfish / the giant salamander hide among the stones of their own Homes list, not the reef's crevices
        a.p.set(g.home.x + (r() - 0.5) * 0.8, 0, g.home.z + (r() - 0.5) * 0.8);
        a.p.y = heightAt(a.p.x, a.p.z) + 0.06 + a.s * 0.08;
        a.yaw = r() * Math.PI * 2;
        a.fixed = true;
      } else if (def.behavior === 'crevice') {
        const idx = (i * 7 + 3) % homes.crevices.length;
        const c = homes.crevices[idx];
        const rad = homes.creviceR[idx] ?? 3;
        a.yaw = r() * Math.PI * 2;
        const dir = new THREE.Vector3(Math.sin(a.yaw), 0, Math.cos(a.yaw));
        const d = rad * (def.kind === 'lobster' ? 1.05 : 0.95) + (def.kind === 'lobster' ? 0 : def.size * 0.25);
        a.p.set(c.x + dir.x * d, 0, c.z + dir.z * d);
        a.p.y = heightAt(a.p.x, a.p.z) + (def.kind === 'lobster' ? 0.05 : 0.35 + r() * 0.4);
        a.fixed = true;
      } else if (def.behavior === 'static') {
        const onTop = def.region === 'rockSpots' || def.region === 'coralTops' || def.region === 'bommieSpots' || def.region === 'coldSpots' || def.region === 'riverStones' || def.region === 'whale';
        const spread = onTop ? 1.2 : 3;
        a.p.copy(g.home).add(new THREE.Vector3((r() - 0.5) * spread, 0, (r() - 0.5) * spread));
        a.p.y = this.restY(def, a.p.x, a.p.z, a.s);
        // Phase 9 S5: a river animal never sits on a boulder that breaks the surface: back to its home point under the water
        if (SOUTH_REGIONS.has(def.region as string) && a.p.y > -0.4) this.restSouth(def, g.home, a.s, a.p);
        if (def.kind === 'none') a.p.set(VENT.x, heightFast(VENT.x, VENT.z) + 1.5, VENT.z);
      }
      if (def.instColors) a.col = new THREE.Color(def.instColors[Math.floor(r() * def.instColors.length)]);
      if (def.behavior === 'bottom' && this.benthic(def) && !SOUTH_REGIONS.has(def.region as string)) a.p.y = this.restY(def, a.p.x, a.p.z, a.s); // F4-105 (105)
      if (SOUTH_REGIONS.has(def.region as string) && def.behavior !== 'static' && def.behavior !== 'buried' && def.behavior !== 'bottom' && def.behavior !== 'crevice') {
        // Phase 9 S4: a swimmer starts inside the water column of the estuary / river (the first update would do this, but far groups are not stepped yet)
        const fl = heightAt(a.p.x, a.p.z);
        a.p.y = Math.min(-0.5, Math.max(a.p.y, fl + Math.max(0.1, a.s * 0.3)));
      }
      rt.agents.push(a);
    }
    for (const g of rt.groups) rt.bounds.expandByPoint(g.home);
    rt.bounds.expandByScalar(Math.max(...rt.groups.map((g) => g.roam)) + def.size * 2 + 10);

    return rt;
  }

  /**
   * Mesh, painted texture and material for a species, built on first need (when it comes near the diver)
   * instead of for all ~375 species at start-up.
   */
  private buildMesh(rt: SpeciesRuntime): void {
    const lab = labFishExpected(rt.def.id) ? labFish(rt.def.id) : undefined;
    if (lab) {
      try {
        this.assembleLab(rt, lab);
        return;
      } catch (err) {
        console.warn('lab の魚を組み立てられません:', rt.def.id, err);
        failLabFish(rt.def.id);
      }
    }
    const assets = photoAssets(rt.def.id);
    if (assets) {
      try {
        this.assemble(rt, assets);
        return;
      } catch (err) {
        console.warn('写真風モデルを組み立てられません:', rt.def.id, err);
        failPhoto(rt.def.id);
      }
    }
    this.assemble(rt, null);
  }

  private assemble(rt: SpeciesRuntime, photo: PhotoAssets | null): void {
    const def = rt.def;
    let geo: THREE.BufferGeometry;
    let mat: THREE.MeshStandardMaterial;
    let mat1: THREE.MeshStandardMaterial | undefined;
    let lay: FishLayout | undefined;
    if (photo) {
      // 段階読み込み：本体がまだ無い種は軽量版の形・画像を L0 にも使う（本体が届いたら photoStep が作り直す）
      const hiLv = photo.hi ?? photo.lo;
      // 本体を持つ種は L1・板を使わない（全距離 L0。軽量版の画像は本体が届いた時に閉じてある）
      const texLo = photo.hi ? null : photoTexture(photo.lo);
      geo = photoGeometry(hiLv, def.kind, PHOTO_NO_EYE.has(def.id), photoPect(def));
      if (texLo) rt.geo1 = photoGeometry(photo.lo, def.kind, PHOTO_NO_EYE.has(def.id), photoPect(def));
      mat = makeMaterial(def, photo.hi ? photoTexture(photo.hi) : texLo!, 0.3, undefined, false, true, hiLv.model.top);
      if (texLo) mat1 = makeMaterial(def, texLo, 0.3, undefined, true, true, hiLv.model.top);
      rt.photoHi = !!photo.hi;
    } else {
    const b = buildGeometry(def);
    geo = b.geo;
    rt.geo1 = b.geo1;
    def.paint?.(b.paint);
    if (def.kind === 'lobster' || def.kind === 'isopod') paintCrustMarks(b.paint);
    if (def.kind === 'squid' || def.kind === 'octopus' || def.kind === 'dumbo') paintCephMarks(b.paint);
    if (def.kind === 'turtle') paintTurtleMarks(b.paint, TURTLE_SPEC[def.id] ?? TURTLE_SPEC.turtle);
    // エイ・カレイの目（MF-E）：画像の左上の隅の見本（角膜の UV が引く。瞳孔の前に小さな切れ込み）
    if (def.kind === 'ray') paintEyeSwatch(b.paint.g, b.paint.W, b.paint.H, { iris: '#3a2c14', ring: '#b8943c', pupil: 'notch' });
    lay = b.paint.fish;
    if (lay?.shk) paintSharkExtras(b.paint);
    if (lay?.eel) paintEelExtras(b.paint);
    // §3.4: silver flanks and belly marked in the texture's alpha (read by the §5.2 sheen), opaque species only
    if (lay?.v2 && def.mat?.translucent === undefined) b.paint.sheenMask(b.paint.sheen ?? Math.min(1, (def.mat?.metal ?? 0.05) * 1.4));
    const tex = new THREE.CanvasTexture(b.paint.c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // S8 texture budget (§6.1): painted maps get no mipmaps. L0 is near-only by the LOD
    // rules, so minification is mild; the saving is a quarter of every painted map.
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    const uvA = lay ? (2 * lay.yMax) / (lay.zMax - lay.zMin) : 0.3;
    mat = makeMaterial(def, tex, uvA, lay);
    if (rt.geo1) mat1 = makeMaterial(def, tex, uvA, lay, true);
    }
    rt.photo = !!photo;
    // 写真風なら種ごとの倍率。手続き生成でも、写真風のある種（あとで差し替わる）は同じ見た目（図鑑値の 1.2 倍）にそろえて、差し替えで大きさが跳ばないようにする
    rt.sizeK = photo ? photoSizeK(def.id, def.kind) : photoIdOf(def.id) && photoEnabled() ? PHOTO_PROC_K : 1;
    if (def.fish && def.kind === 'fish') rt.hR = def.fish.H;
    else {
      // seen from above (rays, turtles: the span), from the side (squid: the height), else the larger of the two
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y;
      rt.hR = clamp(FLAT_CARD.has(def.kind) ? sx : def.kind === 'squid' ? sy : Math.max(sx, sy), 0.05, 1.2);
    }
  
    const mode = swimModeOf(def);
    const swimAttr = () => new THREE.InstancedBufferAttribute(new Float32Array(def.count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    if (mode) {
      // per-instance swim state (PHASE8-DESIGN §4.2): phase, amplitude factor, turn rate, pectoral phase
      rt.swimAttr = swimAttr();
      geo.setAttribute('aSwim', rt.swimAttr);
      rt.swimF0 = swimF0(def);
      rt.swimGlide = mode === 'labriform' && !photo;
      rt.swimFMin = mode === 'cetacean' || mode === 'pinniped' ? SWIM.fMinMam : undefined;
      const su = swimUniforms(mode, def, !!photo);
      rt.swimK = su.k;
      rt.swimTail = su.tail;
    }
    const inst = (g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, name: string) => {
      const mesh = new THREE.InstancedMesh(g, m, def.count);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name = name;
      if (def.instColors) mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      this.group.add(mesh);
      return mesh;
    };
    rt.mesh = inst(geo, mat, def.id);
    if (rt.geo1 && mat1) {
      // L1 (§1.3): its own instances, the same texture
      if (mode) { rt.swimAttr1 = swimAttr(); rt.geo1.setAttribute('aSwim', rt.swimAttr1); }
      rt.mesh1 = inst(rt.geo1, mat1, def.id + '-l1');
    } else if (rt.geo1) {
      rt.geo1.dispose();
      rt.geo1 = undefined;
    }
    // L2 (§1.2): fish and squid from the side, rays and turtles from above; the other kinds have no card
    const card = (def.kind === 'fish' || def.kind === 'ray' || def.kind === 'squid' || def.kind === 'turtle') && !(photo && rt.photoHi); // 本体を持つ種は板を使わない
    if (card) this.allocCell(rt, geo, mat.map!, FLAT_CARD.has(def.kind), !!photo);
    if (def.mat?.glow) {
      rt.haloPos = new Float32Array(def.count * 3);
      const hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.BufferAttribute(rt.haloPos, 3));
      const hm = this.haloMaterial(def.mat.glow, def.id === 'atolla' ? def.size * 3.2 : Math.max(0.2, Math.min(0.7, def.size * 2)));
      rt.halo = new THREE.Points(hg, hm);
      rt.halo.frustumCulled = false;
      this.group.add(rt.halo);
      if (def.id === 'angler') rt.lureOffset = new THREE.Vector3(0, def.fish!.H / 2 + 0.22, 0.54);
    }
    rt.lastNear = this.time;
    this.held.add(rt);
    this.writeAll(rt);
  }

  /**
   * lab の描画の魚（labFish.ts）。全距離 L0（L1・板なし）。材質は lab の魚の材質（水の光学は本編と共有）、
   * 透けるひれは子のメッシュにして FIN_LAYER へ入れ、水の描画（labwater/pipeline.ts）が霧の後に描く。
   */
  private assembleLab(rt: SpeciesRuntime, sp: SpeciesRender): void {
    const def = rt.def;
    const geo = sp.geometry.clone();
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    // 本編のモデルと同じ「全長 1・中心が原点」にそろえる（大きさは sizeK で本編の写真風と同じ）
    rt.lab = { k: 1 / Math.max(1e-4, bb.max.z - bb.min.z), z: (bb.max.z + bb.min.z) / 2 };
    const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(def.count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    rt.swimAttr = attr();
    rt.labBend = attr();
    rt.labVar = attr();
    geo.setAttribute('iSwim', rt.swimAttr);
    geo.setAttribute('iBend', rt.labBend);
    geo.setAttribute('iVar', rt.labVar);
    let fins: THREE.InstancedMesh | undefined;
    if (sp.fin) {
      geo.setIndex(sp.fin.body);
      const fg = new THREE.BufferGeometry();
      for (const k of Object.keys(geo.attributes)) fg.setAttribute(k, geo.attributes[k]);
      fg.setIndex(sp.fin.fins);
      fins = new THREE.InstancedMesh(fg, sp.fin.material, def.count);
      fins.layers.set(FIN_LAYER);
    }
    const mesh = new THREE.InstancedMesh(geo, sp.material, def.count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = def.id;
    if (def.instColors) mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    if (fins) {
      fins.instanceMatrix = mesh.instanceMatrix;
      fins.frustumCulled = false;
      fins.receiveShadow = true;
      mesh.add(fins);
    }
    this.group.add(mesh);
    rt.mesh = mesh;
    rt.photo = true;
    rt.photoHi = true;
    rt.sizeK = photoSizeK(def.id, def.kind);
    rt.hR = def.fish?.H ?? 0.3;
    rt.swimF0 = swimF0(def);
    rt.swimGlide = false;
    rt.swimFMin = undefined;
    rt.swimK = 0;
    rt.swimTail = 0;
    rt.lastNear = this.time;
    this.held.add(rt);
    this.writeAll(rt);
  }

  /** the shared L2 atlas and its one InstancedMesh (§1.3) */
  readonly imp: Impostors;
  /** set by the game: draws the atlas cells (without it, far individuals stay on L1) */
  renderer: THREE.WebGLRenderer | null = null;
  /** px per metre at 1 m, for the on-screen body height: screen height at the device's top resolution / (2 tan(fov / 2)) */
  lodFocal = (844 * 1.5) / (2 * Math.tan((74 * Math.PI) / 360));

  /** Reserve the species' atlas cell; a full atlas gives up the cell of the species away the longest. */
  private allocCell(rt: SpeciesRuntime, geo: THREE.BufferGeometry, map: THREE.Texture, flat: boolean, cut = false): void {
    let cell = this.imp.alloc(geo, map, { flat, cut });
    if (!cell) {
      let victim: SpeciesRuntime | null = null;
      for (const o of this.held) if (o !== rt && o.cell && (!victim || (o.lastNear ?? 0) < (victim.lastNear ?? 0))) victim = o;
      if (victim) {
        this.imp.release(victim.cell);
        victim.cell = undefined;
        cell = this.imp.alloc(geo, map, { flat, cut });
      }
    }
    rt.cell = cell ?? undefined;
  }

  /** Species whose mesh, texture and material exist right now. */
  private held = new Set<SpeciesRuntime>();

  /** Free everything buildMesh made; the species is built again when it comes near. */
  private disposeMesh(rt: SpeciesRuntime): void {
    const mesh = rt.mesh;
    if (!mesh) return;
    this.group.remove(mesh);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.map?.dispose(); // painted texture, one per species (shared by L1)
    mat.dispose();
    mesh.geometry.dispose();
    const fins = mesh.children[0] as THREE.InstancedMesh | undefined;
    if (rt.lab && fins) {
      (fins.material as THREE.MeshStandardMaterial).dispose(); // 画像は体と共有
      fins.geometry.dispose();
    }
    rt.lab = undefined;
    rt.labBend = undefined;
    rt.labVar = undefined;
    mesh.dispose(); // instance matrices and colours
    if (rt.mesh1) {
      this.group.remove(rt.mesh1);
      // 写真風は軽量版が別の画像を持つ
      if (rt.photo) (rt.mesh1.material as THREE.MeshStandardMaterial).map?.dispose();
      (rt.mesh1.material as THREE.Material).dispose();
      rt.mesh1.dispose();
    }
    rt.geo1?.dispose();
    rt.geo1 = undefined;
    rt.mesh1 = undefined;
    rt.swimAttr1 = undefined;
    this.imp.release(rt.cell); // the atlas cell goes back (a waiting one is forgotten)
    rt.cell = undefined;
    if (rt.halo) {
      this.group.remove(rt.halo);
      rt.halo.geometry.dispose();
      (rt.halo.material as THREE.Material).dispose(); // its texture (haloTex) is shared: kept
    }
    rt.mesh = undefined;
    rt.swimAttr = undefined;
    rt.halo = undefined;
    rt.haloPos = undefined;
    rt.lureOffset = undefined;
    this.held.delete(rt);
  }

  /**
   * 写真風モデル（§3.2）：近くの種は読み込みを予約し、読めたら（またはオフにしたら）作り直して差し替える。
   * 差し替えは、その種が画面に見えていない時か、潜り始めの暗転中（buildBudgetMs を上げている間）だけ。
   */
  private photoStep(rt: SpeciesRuntime): void {
    if (labFishExpected(rt.def.id)) {
      if (rt.lab || !this.photoWanted(rt)) return;
      requestLabFish(rt.def.id);
      if (!rt.mesh || !labFish(rt.def.id)) return;
      if (this.buildBudgetMs <= 6 && !this.hiHidden(rt) && this.onScreen(rt)) return;
      this.disposeMesh(rt);
      this.buildMesh(rt);
      return;
    }
    if (!photoIdOf(rt.def.id)) return;
    {
      // 読み込みの順番：その種の一番近い個体が近い順（近くの種を先に。遠い種で待ち行列が埋まらないように）
      let md = 1e9;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || a.taken) continue;
        let d = Math.hypot(a.p.x - this.viewPos.x, a.p.y - this.viewPos.y, a.p.z - this.viewPos.z);
        // 視線の後ろにいる個体は少し遠い扱い（予算が足りない時は、前方に見えている種を先に高精細にする）
        if (d > 3 && (a.p.x - this.viewPos.x) * this.viewDir.x + (a.p.y - this.viewPos.y) * this.viewDir.y + (a.p.z - this.viewPos.z) * this.viewDir.z < 0) d *= 1.5;
        if (d < md) md = d;
      }
      setPhotoPriority(rt.def.id, md);
    }
    const loading = this.buildBudgetMs > 6;
    if (!rt.mesh) {
      if (this.photoWanted(rt)) {
        requestPhoto(rt.def.id);
        // メッシュを作る前から本体まで取る（本体がそろうまで描かない方式。そろってから作る）
        if (photoAssets(rt.def.id) && this.photoNeedsHi(rt)) requestPhotoHi(rt.def.id);
      } else releasePhoto(rt.def.id); // 読み込んだのに使われないまま遠ざかった・不在の種は枠を返す
      return;
    }
    if (!rt.photo) {
      // 近くにいる（描ける距離の個体がいる）種だけが枠を取る。不在・遠い種が先に読み込んで上限を埋めないように（P3：205 種で実測）。
      // 読み込み済みでまだ差し替えていない種が遠ざかったら、枠を返す（差し替え済みの種はメッシュの破棄で解放される）
      if (this.photoWanted(rt)) requestPhoto(rt.def.id);
      else { releasePhoto(rt.def.id); return; }
    }
    // 本体（高精細）：L0 に近い個体がいる間だけ持つ。遠ざかって 10 秒たったら捨てる（軽量版は残る）
    const as = photoAssets(rt.def.id);
    if (as) { // 差し替え前（まだ手続き生成）の種でも、軽量版が届いたら本体を先に取る（差し替える時に最初から本体で作れる）
      if (this.photoNeedsHi(rt)) { rt.hiIdleSince = undefined; requestPhotoHi(rt.def.id); }
      else if (as.hi) { rt.hiIdleSince ??= this.time; if (this.time - rt.hiIdleSince > (photoUnderPressure() ? 0 : 10)) releasePhotoHi(rt.def.id); } // 軽量版の枠が埋まりかけたら、遠い種の本体はすぐ手放す
    }
    const now = photoAssets(rt.def.id);
    // 本体が届いたら、写真風のまま L0 だけを高精細に差し替える（作り直さない。画面に映っていても、近くにいても行う：
    // 同じ魚の細部が増えるだけで、別の姿に変わる差し替えとは違う）。作り直しは「画面外でだけ」のまま
    if (now?.hi && rt.photo && !rt.photoHi && this.upgradeHi(rt, now)) return;
    if (!!now === !!rt.photo && (!now || !!now.hi === !!rt.photoHi)) return;
    // 映っている間は差し替えない（ユーザー決定 2026-12-14：画面外のときだけ差し替える）。
    // ただし本体がそろうまで描かない種（hidden）は、何も映っていないので、いつ作り直しても見た目は変わらない
    if (!loading && !this.hiHidden(rt) && this.onScreen(rt)) return;
    this.disposeMesh(rt);
    if (this.hiGate(rt) !== 2) this.buildMesh(rt); // 本体待ちなら作らない（そろったら build ループが作る）
  }

  /**
   * 写真風の種の L0 を、軽量版の形・画像から本体（hi）へその場で差し替える。L1 とカード（板）は軽量版のまま。
   * 板の絵がまだ描かれていない間（旧 L0 の形を参照している）は延ばす。成功したら true。
   */
  private upgradeHi(rt: SpeciesRuntime, photo: PhotoAssets): boolean {
    const mesh = rt.mesh;
    const hi = photo.hi;
    if (!mesh || !hi || (rt.cell && !rt.cell.ready && rt.cell.geo)) return false;
    try {
      const geo = photoGeometry(hi, rt.def.kind, PHOTO_NO_EYE.has(rt.def.id), photoPect(rt.def));
      const mat = makeMaterial(rt.def, photoTexture(hi), 0.3, undefined, false, true, hi.model.top);
      if (rt.swimAttr) geo.setAttribute('aSwim', rt.swimAttr);
      const oldGeo = mesh.geometry, oldMat = mesh.material as THREE.MeshStandardMaterial;
      mesh.geometry = geo;
      mesh.material = mat;
      oldGeo.dispose();
      oldMat.dispose(); // 旧 L0 の画像は軽量版（L1・板と共有）なので、画像は捨てない
      rt.photoHi = true;
      return true;
    } catch (err) {
      console.warn('本体への差し替えに失敗:', rt.def.id, err);
      return false;
    }
  }

  /**
   * 本体（高精細）の関門（2026-12-14、ユーザー目標「視界に入る魚はすべて高精細」）。
   * 0＝関門なし（モデルが無い・オフ・失敗・同行/演出/テスト固定の種。従来どおり描く）、1＝本体が届いている、2＝本体待ち（描かない）。
   * 写真風モデルがある種は、本体が届くまで描かない。軽量版・手続き生成の姿で視界に入って、見ている間は差し替えられない、を無くす。
   */
  private hiGate(rt: SpeciesRuntime): 0 | 1 | 2 {
    const id = rt.def.id;
    if (labFishExpected(id)) {
      if (this.pin?.id === id || this.companion?.id === id || this.stage.has(id)) return 0;
      return labFish(id) ? 1 : 2;
    }
    if (!photoHiExpected(id) || this.pin?.id === id || this.companion?.id === id || this.stage.has(id)) return 0;
    return photoAssets(id)?.hi ? 1 : 2;
  }
  /** いま描かない種：本体待ち、または本体は届いたがメッシュがまだ軽量版・手続き生成（次の photoStep で作り直す） */
  private hiHidden(rt: SpeciesRuntime): boolean {
    const g = this.hiGate(rt);
    return g === 2 || (g === 1 && !rt.photoHi);
  }
  /** 本体を取りに行く距離：描く距離（drawCut）のさらに外側（LOD.pre）まで。近づく前に届いているように */
  private preloadReach(a: Agent): number { return drawCut(a.s) * 1.1 + LOD.pre; }

  /** 本体（高精細）の画像がほしい種：L0 に近い個体がいる（画面上の高さが L0 の閾値の 1/4 以上。早めに取り始める）、ファインダーの対象がいる、またはテストで固定（pin）している種 */
  private photoNeedsHi(rt: SpeciesRuntime): boolean {
    if (this.pin?.id === rt.def.id || this.companion?.id === rt.def.id || this.stage.has(rt.def.id)) return true;
    // ファインダーで狙った個体は常に L0 で描くので、遠くて小さくても本体を取る（LOD 判定 2026-12-13）
    if (this.focus && rt.agents.includes(this.focus)) return true;
    for (const a of rt.agents) {
      if (rt.groups[a.g].absent || a.taken) continue;
      const d = Math.hypot(a.p.x - this.viewPos.x, a.p.y - this.viewPos.y, a.p.z - this.viewPos.z);
      if (d <= this.preloadReach(a)) return true; // 描く距離の外側（LOD.pre）まで先に取る。本体がそろうまで描かないので、近づく前に届いているのが前提
      if ((a.s * (rt.sizeK ?? 1) * (rt.hR ?? 0.3) * this.lodFocal) / Math.max(d, 0.05) >= LOD.l0 * 0.25) return true;
    }
    return false;
  }

  /** 直近の先読みの結果（測定・記録用） */
  preloadInfo: { ms: number; done: boolean; need: number; got: number } | null = null;

  /**
   * ダイブ開始のローディング中の先読み（2026-12-14）。入水地点（player）の近く（`LOD.preload` 以内）に個体がいる種の本体（hi）を、
   * 近い順に（`setPhotoPriority`）取り、その種が本体の L0 になるまで待つ。そろったら即終了、そろわなければ maxMs で打ち切る（続きは入水後）。
   * 読み込みそのものは photoStep が進める（暗転中は buildBudgetMs が高く、映っている種も差し替える）。
   */
  photoPreload(player: THREE.Vector3, maxMs: number): Promise<void> {
    if (!photoEnabled() || this.only) return Promise.resolve();
    const t0 = performance.now();
    const R = LOD.preload; // 先読みで待つのは入水地点の近く（12 m）の種だけ。その外は入水後に続ける
    const check = (): { need: number; got: number } => {
      let need = 0, got = 0;
      for (const rt of this.list) {
        if (!photoIdOf(rt.def.id)) continue;
        let near = false;
        for (const a of rt.agents) {
          if (rt.groups[a.g].absent || a.taken) continue;
          if (Math.hypot(a.p.x - player.x, a.p.y - player.y, a.p.z - player.z) <= R) { near = true; break; }
        }
        if (!near) continue;
        need++;
        if (rt.photoHi || (!labFishExpected(rt.def.id) && photoHiSettled(rt.def.id))) got++;
      }
      return { need, got };
    };
    return new Promise((resolve) => {
      const tick = (): void => {
        const ms = performance.now() - t0, c = check();
        const done = c.got >= Math.ceil(c.need * 0.9); // 9 割そろえば打ち切る（最後の 1〜2 種のために待たない）
        if (done || ms >= maxMs) { this.preloadInfo = { ms: Math.round(ms), done, ...c }; resolve(); return; }
        window.setTimeout(tick, 100);
      };
      tick();
    });
  }

  /** 写真風の枠を取ってよい種：近くに描ける個体がいる、またはテストで固定（pin）している種 */
  private photoWanted(rt: SpeciesRuntime): boolean {
    if (this.pin?.id === rt.def.id || this.drawable(rt) > 0) return true;
    // 描く距離の外側（LOD.pre）に近づいてきた個体がいる種も、先に取っておく
    for (const a of rt.agents) {
      if (rt.groups[a.g].absent || a.taken) continue;
      if (Math.hypot(a.p.x - this.viewPos.x, a.p.y - this.viewPos.y, a.p.z - this.viewPos.z) <= this.preloadReach(a)) return true;
    }
    // 暗転中（読み込み画面）は、近くにいる種の軽量版を先に取っておく（潜った直後の差し替えを早める。枠の上限は requestPhoto が守る）
    // ただし全種ではなく、入水地点から 45 m 以内に個体がいる種だけ（全種を並べると待ち行列の見積もりが予算を埋め、近くの種が断られた：2026-12-14 の測定）
    if (this.buildBudgetMs <= 6) return false;
    for (const a of rt.agents) {
      if (rt.groups[a.g].absent || a.taken) continue;
      if (Math.hypot(a.p.x - this.viewPos.x, a.p.y - this.viewPos.y, a.p.z - this.viewPos.z) <= 45) return true;
    }
    return false;
  }

  /** その種の個体が L0 / L1 で画面に見えているか（広めに判定する）。同行・演出・ファインダーの対象は常に見えている扱い */
  private onScreen(rt: SpeciesRuntime): boolean {
    const id = rt.def.id;
    if (this.companion?.id === id || this.stage.has(id)) return true;
    for (const a of rt.agents) {
      if (a === this.focus) return true;
      if (rt.groups[a.g].absent || a.taken || a.lod === 2) continue;
      const dx = a.p.x - this.viewPos.x, dy = a.p.y - this.viewPos.y, dz = a.p.z - this.viewPos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > drawCut(a.s)) continue;
      // 視線から 70° 以内（横持ちの画面の隅より広い）か、すぐそば
      const dot = dx * this.viewDir.x + dy * this.viewDir.y + dz * this.viewDir.z;
      // すぐそばは、前〜横（視線から約 100° 以内）なら映っている扱い。真後ろのそばは映らない（以前は距離だけで「映っている」にしていて、近くにいる間は差し替わらなかった）
      if ((d <= a.s * 1.5 + 2 && dot > -d * 0.2) || dot > d * 0.34) return true;
    }
    return false;
  }

  /** Keep at most KEEP.species built: drop those that have been away the longest, if away long enough. */
  private evict(): void {
    const overTex = this.heldTexBytes() > KEEP.texMB * 1048576;
    if (this.held.size <= KEEP.species && !overTex) return;
    const away: SpeciesRuntime[] = [];
    for (const rt of this.held) {
      const id = rt.def.id;
      if (this.stage.has(id) || this.pin?.id === id || this.companion?.id === id) continue;
      const idle = this.time - (rt.lastNear ?? 0);
      if (idle >= KEEP.idleSec || (overTex && idle >= KEEP.idleTexSec)) away.push(rt);
    }
    away.sort((a, b) => (a.lastNear ?? 0) - (b.lastNear ?? 0));
    for (const rt of away) {
      if (this.held.size <= KEEP.species && !this.texOver()) break;
      const photo = rt.photo;
      this.disposeMesh(rt);
      if (photo) releasePhoto(rt.def.id);
    }
  }

  /** bytes of the painted / photo maps of the species built right now (the shared atlas is not counted) */
  private heldTexBytes(): number {
    let b = 0;
    for (const rt of this.held) {
      if (rt.photo) continue; // 写真風は別の予算（PHOTO）
      const map = (rt.mesh?.material as THREE.MeshStandardMaterial | undefined)?.map;
      const im = map?.image as { width?: number; height?: number } | undefined;
      b += (im?.width ?? 0) * (im?.height ?? 0) * 4 * (map?.generateMipmaps ? 4 / 3 : 1); // photo maps keep their mipmaps
    }
    return b;
  }
  private texOver(): boolean { return this.heldTexBytes() > KEEP.texMB * 1048576; }

  /**
   * Is any individual of an unbuilt species within drawing range? 2: and not behind the camera (it would be
   * drawn this frame), 1: only behind, 0: none.
   */
  private drawable(rt: SpeciesRuntime): 0 | 1 | 2 {
    let found: 0 | 1 = 0;
    for (const a of rt.agents) {
      if (rt.groups[a.g].absent || a.taken) continue;
      const dx = a.p.x - this.viewPos.x, dy = a.p.y - this.viewPos.y, dz = a.p.z - this.viewPos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > drawCut(a.s) * 1.1) continue;
      const reach = a.s * 1.5 + 2;
      if (d <= reach || dx * this.viewDir.x + dy * this.viewDir.y + dz * this.viewDir.z >= -reach) return 2;
      found = 1;
    }
    return found;
  }

  /**
   * One tiny instanced mesh per distinct kind of creature shader, so that all of them can be compiled
   * before a dive (PHASE8-DESIGN §6.3-⑧). The caller keeps these objects: while their materials live,
   * the compiled programs are not released when species meshes are disposed.
   */
  warmupObjects(): THREE.Object3D[] {
    const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    const geo = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aBend', 1], ['aFlap', 1], ['aPulse', 1], ['aGlow', 1], ['aFin', 1], ['aAO', 1]] as const) {
      geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    }
    geo.setAttribute('aSwim', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    const seen = new Set<string>();
    const out: THREE.Object3D[] = [];
    let halo = false;
    for (const def of SPECIES) {
      if (def.kind === 'none') continue;
      const sig = [def.kind, def.mat?.translucent !== undefined, def.id.startsWith('hikarikinme'), def.id === 'atolla', !!def.rainbow, !!def.fish?.bendY, !!(def.fish?.cet || def.fish?.pin), !!def.instColors, !!swimModeOf(def), fishV2(def)].join('|');
      if (!seen.has(sig)) {
        seen.add(sig);
        // L0, and the L1 variant for the kinds that have one (§6.3-③)
        for (const lod1 of !L1_KINDS.has(def.kind) ? [false] : [false, true]) {
          const mesh = new THREE.InstancedMesh(geo, makeMaterial(def, map, 0.3, undefined, lod1), 1);
          if (def.instColors) mesh.setColorAt(0, new THREE.Color(1, 1, 1));
          mesh.castShadow = def.kind !== 'jelly';
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          out.push(mesh);
        }
      }
      if (def.mat?.glow && !halo) {
        halo = true;
        const pts = new THREE.Points(geo, this.haloMaterial(def.mat.glow, 0.2));
        pts.frustumCulled = false;
        out.push(pts);
      }
    }
    // 写真風の材質（目録にある種があれば、L0 と L1）
    const ph = SPECIES.find((d) => d.kind === 'fish' && photoIdOf(d.id));
    if (ph) {
      for (const lod1 of [false, true]) {
        const mesh = new THREE.InstancedMesh(geo, makeMaterial(ph, map, 0.3, undefined, lod1, true), 1);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        out.push(mesh);
      }
    }
    out.push(this.imp.warmupObject());
    return out;
  }

  private haloMaterial(color: number, size: number): THREE.PointsMaterial {
    return new THREE.PointsMaterial({
      map: this.haloTex,
      color,
      size,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      opacity: 0.85,
    });
  }

  private writeAll(rt: SpeciesRuntime) {
    const wdt = this.wdt;
    this.wdt = 0;
    // cards are only listed by the frame's main pass (this fill may run before or outside it)
    this.noCards = true;
    this.beginSpecies(rt);
    rt.agents.forEach((a, i) => {
      this.orient(rt, a, 1);
      this.writeInstance(rt, a, i);
    });
    this.finishSpecies(rt, true);
    this.noCards = false;
    this.wdt = wdt;
  }
  private noCards = false;

  private beginSpecies(rt: SpeciesRuntime): void {
    rt.slot = 0;
    rt.slot1 = 0;
    rt.slotH = 0;
    rt.minD = 1e9;
    rt.hidden = this.hiHidden(rt);
  }

  /** Instance counts, uploads, visibility and shadows of the L0 / L1 meshes and the halo after packing. */
  private finishSpecies(rt: SpeciesRuntime, keepVisible = false): void {
    for (const [m, n, sa] of [[rt.mesh, rt.slot, rt.swimAttr], [rt.mesh1, rt.slot1 ?? 0, rt.swimAttr1]] as const) {
      if (!m) continue;
      m.count = n;
      const fins = m.children[0] as THREE.InstancedMesh | undefined;
      if (fins) fins.count = n;
      if (!keepVisible) m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      if (sa) sa.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (rt.halo) {
      const n = rt.slotH ?? 0;
      if (!keepVisible) rt.halo.visible = n > 0;
      rt.halo.geometry.setDrawRange(0, n);
      rt.halo.geometry.attributes.position.needsUpdate = true;
    }
    this.shadowFor(rt);
  }

  /** Only large animals close to the diver cast a sun shadow (PHASE8-DESIGN §6.3-①). */
  private shadowFor(rt: SpeciesRuntime): void {
    const cast = rt.def.kind !== 'jelly' && rt.def.size >= SHADOW.creatureSize && (rt.minD ?? 1e9) < SHADOW.creatureDist;
    rt.mesh!.castShadow = cast;
    if (rt.mesh1) rt.mesh1.castShadow = cast;
  }

  /** Always drawn on L0 (§1.1): the individual in the viewfinder, and the pinned, companion and staged ones. */
  private forcedL0(rt: SpeciesRuntime, a: Agent, i: number): boolean {
    const id = rt.def.id;
    if (a === this.focus) return true;
    if (i === 0 && (this.pin?.id === id || this.companion?.id === id)) return true;
    const st = this.stage.get(id);
    return !!st && i < st.length;
  }

  /**
   * Level of detail by the body's height on screen (§1.1): L0 from LOD.l0 px, L2 below LOD.l2 px, 15% hysteresis on the
   * way down. A level the species does not have (no L1 mesh, atlas cell not drawn yet) falls back to more detail.
   */
  private levelOf(rt: SpeciesRuntime, a: Agent, i: number, d: number): 0 | 1 | 2 {
    let lv: 0 | 1 | 2;
    if (this.forcedL0(rt, a, i) || rt.photoHi) lv = 0; // 本体を持つ種は、描く距離のすべてを L0（軽量版・板に落とさない）
    else if (LOD.near > 0 && d <= LOD.near * (a.lod === 0 ? 1.15 : 1)) lv = 0; // 範囲方式：近くは全部高精細
    else {
      const h = (a.s * (rt.sizeK ?? 1) * (rt.hR ?? 0.3) * this.lodFocal) / Math.max(d, 0.05);
      const dn = 1 - LOD.hyst;
      const p = a.lod;
      const t0 = p === 0 ? LOD.l0 * dn : LOD.l0;
      const t2 = p === 0 || p === 1 ? LOD.l2 * dn : LOD.l2;
      lv = h >= t0 ? 0 : h >= t2 ? 1 : 2;
    }
    a.lod = lv;
    // 真上・真下付近から見る遠景は、板（カード）だと側面の絵が水平に寝て 90° ロールして見える。軽量メッシュ（L1）で描く
    // （カードは体の横軸からの仰角 CARD_TOP.enter 以内、または range より遠い（豆粒で気づかれない）ときに使う。出入りは a.top の履歴でヒステリシス）
    if (lv === 2 && rt.cell && !rt.cell.flat && d < CARD_TOP.range) {
      _qv.set(1, 0, 0).applyQuaternion(a.q);
      const tx = Math.abs(_qv.x * (this.viewPos.x - a.p.x) + _qv.y * (this.viewPos.y - a.p.y) + _qv.z * (this.viewPos.z - a.p.z));
      _qv.set(0, 1, 0).applyQuaternion(a.q);
      const ty = Math.abs(_qv.x * (this.viewPos.x - a.p.x) + _qv.y * (this.viewPos.y - a.p.y) + _qv.z * (this.viewPos.z - a.p.z));
      const lim = a.top ? CARD_TOP.leave : CARD_TOP.enter;
      a.top = ty > tx * lim;
      if (a.top) lv = 1;
    } else a.top = false;
    if (lv === 2 && !rt.cell?.ready) lv = 1;
    if (lv === 1 && !rt.mesh1) lv = 0;
    return lv;
  }

  /** 速度の横成分（体の向きに直角な分）を減らし、向きの食い違いが大きいほど前進の速さも落とす（魚の旋回の弧） */
  private alignVelocity(a: Agent, dt: number, burst: boolean): void {
    const sp = a.v.length();
    if (sp < TURN.minSpeed) return;
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    const along = a.v.x * fx + a.v.z * fz;
    const lx = a.v.x - fx * along, lz = a.v.z - fz * along;
    const kk = Math.min(1, dt * (burst ? TURN.lateralBurst : TURN.lateral));
    a.v.x -= lx * kk; a.v.z -= lz * kk;
    if (along < 0) { const bk = Math.min(1, dt * 4); a.v.x -= fx * along * bk; a.v.z -= fz * along * bk; } // 魚は後ろへ泳がない：止まって向きを変えてから進む
    // 向きの食い違い（0〜π）が大きいほど、その分の速さを落とす
    const miss = Math.atan2(Math.hypot(lx, lz), along);
    if (miss > 0.5 && !burst) { const slow = 1 - Math.min(0.6, (miss - 0.5) * 0.35) * Math.min(1, dt * 4); a.v.x *= slow; a.v.z *= slow; }
  }

  private orient(rt: SpeciesRuntime, a: Agent, k: number, dt = 0) {
    const def = rt.def;
    const sp = a.v.length();
    // Phase 9 S5 (PHASE9-DESIGN §3.3): a river fish holding station (slow) faces upstream; the faster it swims, the more its own heading wins
    let wUp = 0;
    if (def.zone === 'river' && def.kind === 'fish' && !a.fixed && (def.behavior === 'school' || def.behavior === 'solo') && sp < 0.35) {
      flowAt(a.p.x, a.p.z, _fl, a.p.y);
      if (Math.hypot(_fl.x, _fl.z) > 0.05) {
        const up = Math.atan2(-_fl.x, -_fl.z);
        let du = up - a.yaw;
        while (du > Math.PI) du -= Math.PI * 2;
        while (du < -Math.PI) du += Math.PI * 2;
        wUp = 0.6 + 0.4 * (1 - sp / 0.35);
        a.yaw += du * k * wUp;
      }
    }
    if (sp > 0.02 && !a.fixed) {
      const yaw = Math.atan2(a.v.x, a.v.z);
      let dy = yaw - a.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      a.te = dy; // 進みたい向きとのずれ（泳ぎの更新が、頭を先に曲げる量に使う）
      let step = dy * k * (1 - wUp);
      // 魚は向きの変わる速さに上限があり、しかも急には回り出さない（角速度がなめらかに立ち上がる）。
      // 大きい魚ほどゆっくり、逃げ始め（C スタート）・全力の逃げは速い
      if (dt > 0 && def.kind === 'fish' && sp > TURN.minSpeed) {
        const burst = (a.cst ?? 0) > 0 || (a.dashT ?? 0) > 0;
        const w = (TURN.big + (TURN.small - TURN.big) / (1 + def.size * TURN.sizeK)) * (burst ? TURN.burst : 1);
        const want = clamp(step / dt, -w, w);
        a.yr = (a.yr ?? 0) + (want - (a.yr ?? 0)) * Math.min(1, dt * (burst ? TURN.accBurst : TURN.acc));
        step = a.yr * dt;
      } else a.yr = 0;
      a.yaw += step;
    }
    if (a.watch && a.watch > 0) {
      // broadside to the diver: steer toward the nearer of the two tangent headings
      const ty = Math.atan2(-(a.p.z - this.viewPos.z), a.p.x - this.viewPos.x);
      let best = ty - a.yaw;
      while (best > Math.PI) best -= Math.PI * 2;
      while (best < -Math.PI) best += Math.PI * 2;
      if (best > Math.PI / 2) best -= Math.PI;
      else if (best < -Math.PI / 2) best += Math.PI;
      a.yaw += best * k * a.watch * 0.7;
    }
    let pitch = 0;
    let roll = 0;
    // 写真風の魚：旋回の内側へ体を傾ける（板状の体でも曲がっているのが読み取れる。a.tn は泳ぎの積分で更新される向きの変化率）
    if (rt.photo && a.tn && def.pitch === undefined) roll = clamp(-a.tn * PHOTO_SWIM.roll, -PHOTO_SWIM.rollMax, PHOTO_SWIM.rollMax);
    if (!UPRIGHT.has(def.kind) && sp > 0.02) {
      pitch = -Math.asin(clamp(a.v.y / sp, -0.8, 0.8)) * 0.8;
    }
    if (def.id === 'oarfish') pitch = -1.25;
    if (def.pitch !== undefined) pitch = def.pitch;
    if (def.kind === 'ray' && def.ray?.flounder) pitch = 0;
    if (def.invert) roll += Math.PI; // 上下逆さに泳ぐ種（ツバメタナバタウオ）。モデルは通常の姿勢で作ってある
    _e.set(pitch, a.yaw, roll);
    a.q.setFromEuler(_e);
  }

  /** 遠景の出現数の絞り（FAR_THIN）：遠くの小〜中型の魚のうち、個体ごとに決まった一部を描かない。撮影・当たりの対象にもしない */
  private farThinned(rt: SpeciesRuntime, a: Agent, d: number): boolean {
    if (d <= FAR_THIN.from || FAR_THIN.keep >= 1 || rt.def.kind !== 'fish' || a.s >= 0.6 || a.fixed || a === this.focus || a.taken) return false;
    return (a.ph * 7.31) % 1 > FAR_THIN.keep;
  }

  private viewPos = new THREE.Vector3(0, -1e5, 0);
  private viewDir = new THREE.Vector3(0, 0, -1);

  /** Pack only on-screen, nearby agents into the instance buffer (mesh.count trims the draw). */
  private writeInstance(rt: SpeciesRuntime, a: Agent, _i: number) {
    let s = a.s;
    const dx = a.p.x - this.viewPos.x, dy = a.p.y - this.viewPos.y, dz = a.p.z - this.viewPos.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const reach = s * 1.5 + 2;
    if (d > drawCut(s)) return;
    if (this.farThinned(rt, a, d)) return;
    rt.lastNear = this.time;
    if (!rt.mesh || rt.hidden) return; // not built yet (nothing of it has been in sight) / 本体がそろうまで描かない
    if (d > reach && (dx * this.viewDir.x + dy * this.viewDir.y + dz * this.viewDir.z) < -reach) return;
    if (d < (rt.minD ?? 1e9)) rt.minD = d;
    // 見た目の長さだけの倍率（写真風の魚。当たり・評価は a.s のまま。LOD の h も同じ倍率で数える）
    const sv = s * (rt.sizeK ?? 1);
    if (rt.def.behavior === 'buried') {
      _v.copy(a.p);
      _v.y -= a.retract * s * 1.05;
      _m.compose(_v, a.q, _sc.setScalar(sv));
    } else {
      _m.compose(a.p, a.q, _sc.setScalar(sv));
    }
    if (rt.lab) _m.scale(_sc.setScalar(rt.lab.k)).multiply(_mLab.makeTranslation(0, 0, -rt.lab.z));
    if (rt.swimAttr) this.swimStep(rt, a);
    const lv = this.levelOf(rt, a, _i, d);
    if (lv === 2) {
      // L2: a card in the shared atlas mesh, bent with the same wave (amplitude × tail, turn × κ)
      if (!this.noCards) {
        const amp = rt.swimAttr ? (a.ak ?? 1) * (rt.swimTail ?? 0) : 0;
        const bend = rt.swimAttr ? (a.tn ?? 0) * ((a.cst ?? 0) > 0 ? SWIM.cStartTurn : 1) * (rt.photo ? PHOTO_SWIM.kappa : SWIM.kappa) : 0;
        this.imp.add(_m, rt.cell!, a.swPh ?? 0, amp, bend, rt.swimK ?? 0, packColor(a.col));
      }
    } else {
      const m = lv === 1 ? rt.mesh1! : rt.mesh;
      const k = lv === 1 ? (rt.slot1 = (rt.slot1 ?? 0) + 1) - 1 : rt.slot++;
      if (a.col) m.setColorAt(k, a.col);
      m.setMatrixAt(k, _m);
      const sa = lv === 1 ? rt.swimAttr1 : rt.swimAttr;
      if (rt.lab) this.writeLabSwim(rt, k, a);
      else if (sa) this.writeSwim(sa, k, a);
    }
    if (rt.haloPos) {
      const i = (rt.slotH = (rt.slotH ?? 0) + 1) - 1;
      _v.set(0, 0, 0);
      if (rt.lureOffset) _v.copy(rt.lureOffset).multiplyScalar(s).applyQuaternion(a.q);
      _v.add(a.p);
      rt.haloPos[i * 3] = _v.x;
      rt.haloPos[i * 3 + 1] = _v.y;
      rt.haloPos[i * 3 + 2] = _v.z;
    }
  }

  /** frame time handed to the swim integrator by writeInstance (0 while a mesh is first filled) */
  private wdt = 0;

  /**
   * Swim v2 (PHASE8-DESIGN §4.2): integrate this individual's tail-beat phase from its speed, the amplitude factor
   * (with "beat then glide" for pectoral swimmers and idling fish), the smoothed turn rate and the C-start.
   * Once per individual and frame, whatever level it is drawn at (`writeSwim` puts it into a mesh's slot).
   */
  private swimStep(rt: SpeciesRuntime, a: Agent): void {
    const dt = this.wdt;
    const def = rt.def;
    let ph = a.swPh ?? a.ph * 6.2831853, fph = a.flPh ?? a.ph * 4.1, ak = a.ak ?? SWIM.ampLo;
    let gl = a.gl ?? 0, gs = a.gs ?? 0, tn = a.tn ?? 0, cst = a.cst ?? 0;
    if (dt > 0) {
      const U = a.v.length();
      const f = swimFreq(rt.swimF0 ?? 1, U, a.s, rt.swimFMin);
      const cruise = Math.max(0.1, def.speed * 1.6);
      let target = SWIM.ampLo + (SWIM.ampHi - SWIM.ampLo) * clamp(U / cruise, 0, 1);
      const slow = U < Math.max(SWIM.slowMin, def.speed * SWIM.slowK);
      if (rt.swimGlide || slow) {
        gl -= dt;
        if (gl <= 0) {
          gs = gs ? 0 : 1;
          const [lo, hi] = gs ? SWIM.glide : SWIM.beat;
          gl = lo + this.rnd() * (hi - lo);
        }
        if (gs) target = rt.photo ? PHOTO_SWIM.glideAmp : SWIM.glideAmp;
      } else gs = 0;
      if (cst > 0) { cst -= dt; target *= SWIM.cStartAmp; }
      ak += (target - ak) * Math.min(1, dt * 4);
      // integrated, so a change of speed never makes the phase jump (a glide only lowers the amplitude)
      ph = (ph + 2 * Math.PI * f * dt) % (2 * Math.PI * 64);
      fph = (fph + 2 * Math.PI * f * 0.9 * dt) % (2 * Math.PI * 64);
      let dy = a.yaw - (a.pyaw ?? a.yaw);
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      // 頭が先に曲がる：曲げの量は「体の向きが進みたい向きからどれだけずれているか」で決める（向きが追いつくにつれて戻る）。
      // 曲げが戻る間は尾をひと振り強くして、体をまっすぐに蹴り戻す
      const lead = clamp((a.te ?? 0) * SWIM.leadK, -SWIM.leadMax, SWIM.leadMax);
      const rate = clamp(dy / dt, -SWIM.turnMax, SWIM.turnMax) * 0.4;
      const tnT = clamp(lead + rate, -SWIM.leadMax, SWIM.leadMax);
      tn += (tnT - tn) * Math.min(1, dt * (Math.abs(tnT) > Math.abs(tn) ? SWIM.leadIn : SWIM.leadOut));
      if (Math.abs(tn) > 0.5 && Math.abs(tnT) < Math.abs(tn)) ak = Math.min(1.3, ak + SWIM.kick * dt * 6);
    }
    a.swPh = ph; a.flPh = fph; a.ak = ak; a.gl = gl; a.gs = gs; a.tn = tn; a.cst = cst;
    a.pyaw = a.yaw;
  }

  /** lab の材質の泳ぎの値：iSwim＝(尾の位相, 振幅, 胸びれの位相, ひれの縁の位相)、iBend＝体の 4 か所の旋回の曲がり（後ろほど大きい） */
  private writeLabSwim(rt: SpeciesRuntime, i: number, a: Agent): void {
    const s = rt.swimAttr!.array as Float32Array, b = rt.labBend!.array as Float32Array;
    s[i * 4] = a.swPh ?? 0;
    s[i * 4 + 1] = a.ak ?? SWIM.ampLo;
    s[i * 4 + 2] = a.flPh ?? 0;
    s[i * 4 + 3] = (a.flPh ?? 0) * 1.1;
    const tn = clamp((a.tn ?? 0) * ((a.cst ?? 0) > 0 ? SWIM.cStartTurn : 1), -1.2, 1.2);
    b[i * 4] = 0;
    b[i * 4 + 1] = -tn * 0.2;
    b[i * 4 + 2] = -tn * 0.45;
    b[i * 4 + 3] = -tn * 0.7;
    rt.labBend!.needsUpdate = true;
    // えら呼吸（速く泳ぐほど動きは小さい）と、1 匹ずつの明るさ・色の濃さの差（大きさの差は a.s）
    const v = rt.labVar!.array as Float32Array, h = (k: number) => ((a.ph * k) % 1) + ((a.ph * k * 1.7) % 1) - 1;
    v[i * 4] = a.ph + this.time * 6.283 * Math.min(2, 1.05 * Math.pow(0.25 / a.s, 0.25));
    v[i * 4 + 1] = h(5.13) * 0.08;
    v[i * 4 + 2] = h(9.71) * 0.11;
    v[i * 4 + 3] = 1 - 0.7 * clamp((a.v.length() / a.s - 1.2) / 1.2, 0, 1);
    rt.labVar!.needsUpdate = true;
  }

  /** (phase, ampK, turn, pectoral phase) of an individual into instance slot `i` of a swim attribute */
  private writeSwim(attr: THREE.InstancedBufferAttribute, i: number, a: Agent): void {
    const arr = attr.array as Float32Array;
    arr[i * 4] = a.swPh ?? 0;
    arr[i * 4 + 1] = a.ak ?? SWIM.ampLo;
    arr[i * 4 + 2] = (a.tn ?? 0) * ((a.cst ?? 0) > 0 ? SWIM.cStartTurn : 1);
    arr[i * 4 + 3] = a.flPh ?? 0;
  }

  private relocT = 0;
  private relocIdx = 0;

  private canRelocate(def: SpeciesDef): boolean {
    if (def.kind === 'none' || def.behavior === 'anemone' || def.behavior === 'crevice') return false;
    if (def.region === 'eelPatch' || def.region === 'vent' || def.region === 'whale' || def.region === 'anemones' || def.region === 'crevices' || def.region === 'reefSpots') return false;
    return true;
  }

  /** Move a far-away group into matching habitat 30-75 m from the diver (outside the visible range). */
  private relocate(rt: SpeciesRuntime, gi: number, player: THREE.Vector3, minD = 32): boolean {
    const def = rt.def;
    if (def.whale !== undefined && gi < def.whale) return false; // F9 (30): 鯨骨に住む群れは動かさない
    if (def.region === 'caveSpots' && gi % 3 === 0) return false; // 洞窟の奥（出口側）に住む群れは動かさない
    const r = this.rnd;
    const reg = def.region;
    let p: THREE.Vector3 | null = null, srcPick: THREE.Vector3 | undefined;
    const ok = (x: number, z: number) => {
      const d = Math.hypot(x - player.x, z - player.z);
      return d > minD && d < 75 && !this.gate.inside(x, z);
    };
    if (typeof reg === 'string') {
      let list = this.homeList(reg);
      if (SOUTH_REGIONS.has(reg) && list?.length) list = this.southHomes(def, list);
      if (!list?.length) return false;
      const q = this.pickSpread(list, (h) => ok(h.x, h.z), 8, def.id);
      if (q) { p = q.clone(); srcPick = q; }
    } else {
      const x0 = Math.max(reg[0], player.x - 75), x1 = Math.min(reg[1], player.x + 75);
      const z0 = Math.max(reg[2], player.z - 75), z1 = Math.min(reg[3], player.z + 75);
      if (x0 >= x1 || z0 >= z1) return false;
      for (let k = 0; k < 30 && !p; k++) {
        const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
        if (!ok(x, z)) continue;
        if (k < 24 && this.mixFull(def.id, x, z)) continue; // Phase 4: keep cells at 2-3 species
        const ground = heightAt(x, z);
        const y = -(def.depth[0] + r() * (def.depth[1] - def.depth[0]));
        if (y < ground + 0.5 && def.behavior !== 'bottom' && def.behavior !== 'static') continue;
        p = new THREE.Vector3(x, Math.max(y, ground + this.altitude(def)), z);
      }
    }
    if (!p) return false;
    this.putGroup(rt, gi, p, srcPick);
    return true;
  }

  /**
   * 景色の GLB への差し替えが終わって、住みか点が動いた・外れた（Flora.movedHomes／removedHomes）。すでに住みかを決めた群れを直す：
   * 外れた点に住んでいた群れは選び直し、動いた点に住んでいた群れは新しい点へ置き直す。控え（サンゴの一覧・被覆）も作り直す。
   */
  syncHomes(moved: Set<THREE.Vector3>, removed: Set<THREE.Vector3>): void {
    this.coralAllCache = null; this.coralGrid = null; this.coralCovCount.clear();
    let fixed = 0, repicked = 0;
    for (const rt of this.list) {
      const reg = rt.def.region;
      if (typeof reg !== 'string') continue;
      rt.groups.forEach((g, gi) => {
        const src = g.src;
        if (!src) return;
        if (removed.has(src)) {
          const list = this.homeList(reg);
          const q = list?.length ? this.pickSpread(list, () => true, 8, rt.def.id) : null;
          if (q) { this.putGroup(rt, gi, q.clone(), q); repicked++; }
        } else if (moved.has(src)) { this.putGroup(rt, gi, src.clone(), src); fixed++; }
      });
      if (reg === 'coralTops') for (const g of rt.groups) { g.cov = undefined; this.coralCover(g, g.home); }
    }
    this.syncStats = { moved: fixed, repicked };
    this.settleAll();
  }
  syncStats = { moved: 0, repicked: 0 };

  /**
   * 泳いでいる途中でエリアの地形が入れ替わり、住みか点が作り直された。プレイヤーから far m 以上離れた群れのうち、
   * 住みか点がなくなったものを、いちばん近い新しい点へ移す（見えている魚は動かさない）。
   */
  rehome(player: THREE.Vector3, far = 50): void {
    this.coralAllCache = null; this.coralGrid = null; this.coralCovCount.clear();
    for (const rt of this.list) {
      const reg = rt.def.region;
      if (typeof reg !== 'string') continue;
      const list = this.homeList(reg);
      if (!list?.length) continue;
      const have = new Set(list);
      rt.groups.forEach((g, gi) => {
        const src = g.src;
        if (!src || have.has(src) || Math.hypot(g.c.x - player.x, g.c.z - player.z) < far) return;
        let best: THREE.Vector3 | null = null, bd = 60;
        for (const q of list) { const d = Math.hypot(q.x - src.x, q.z - src.z) + this.rnd() * 6; if (d < bd) { bd = d; best = q; } }
        if (best) this.putGroup(rt, gi, best.clone(), best);
      });
    }
    this.settleAll();
  }

  /** 埋まりの寄せ直しの集計（試験用）：調べた個体・寄せた・持ち上げた・直せなかった */
  unburyStats = { checked: 0, moved: 0, lifted: 0, failed: 0 };
  /** 寄せ直しの対象にしない個体：隠れる設計（砂に潜る・岩穴・テーブルの下）・固定の置き方・川や洞窟の上など */
  private unburySkip(def: SpeciesDef, a: Agent): boolean {
    return a.fixed || def.behavior === 'buried' || def.behavior === 'crevice' || def.hab === 'under' || !!def.anchorHome || def.region === 'caveTopSpots' || SOUTH_REGIONS.has(def.region as string) || def.kind === 'none';
  }
  /**
   * 埋まった個体（地形の下・岩やサンゴの中）を、近くの空いた足元へ寄せ直す。0.4〜3.5 m の輪を内側から 8 方向ずつ試し、
   * 中に入らない最初の点へ移す（底生は足元に座らせ、遊泳は今の高さを保つか足元より上へ）。見つからなければ真上へ持ち上げる。
   */
  private unbury(def: SpeciesDef, a: Agent): void {
    if (this.unburySkip(def, a)) return;
    this.unburyStats.checked++;
    const ground = heightAt(a.p.x, a.p.z);
    if (!(a.p.y < ground - 0.03 || insideSolid(a.p.x, a.p.y, a.p.z))) return;
    const rest = def.behavior === 'static' || (def.behavior === 'bottom' && this.benthic(def));
    const yAt = (x: number, z: number) => rest ? this.restY(def, x, z, a.s) : Math.max(a.p.y, surfaceAt(x, z) + a.s * 0.3 + 0.06);
    for (const rad of UNBURY.rings) for (let k = 0; k < 8; k++) {
      const ang = a.ph + (k * Math.PI) / 4, nx = a.p.x + Math.cos(ang) * rad, nz = a.p.z + Math.sin(ang) * rad;
      const ny = yAt(nx, nz);
      if (ny > -0.45 || Math.abs(ny - a.p.y) > UNBURY.maxDy || insideSolid(nx, ny, nz)) continue;
      a.p.set(nx, ny, nz); a.gx = undefined; a.by = undefined;
      this.unburyStats.moved++;
      return;
    }
    if (!rest) { a.p.y = Math.min(-0.45, surfaceAt(a.p.x, a.p.z) + a.s * 0.3 + 0.06); this.unburyStats.lifted++; return; }
    this.unburyStats.failed++;
  }
  /** 全個体を調べて埋まりを直す（住みかを決めた後・景色の GLB への差し替えの後に 1 回） */
  settleAll(): void {
    for (const rt of this.list) for (const a of rt.agents) if (!rt.groups[a.g]?.absent) this.unbury(rt.def, a);
  }

  /** 群れを点 p に置く（住みかの点・群れの中心・各個体の位置をそろえる）。relocate と、デバッグの「選んだ魚だけ」の配置が使う */
  private putGroup(rt: SpeciesRuntime, gi: number, p: THREE.Vector3, src?: THREE.Vector3): void {
    const def = rt.def;
    const r = this.rnd;
    const g = rt.groups[gi];
    g.src = src;
    this.mixSet(def, g, p);
    g.cur = 0; g.curT = 0;
    g.home.copy(p);
    if (def.hab && def.behavior !== 'static' && def.behavior !== 'buried') this.habTarget(def, g, g.t);
    else g.t.copy(p);
    g.c.copy(def.hab ? g.t : p);
    g.v.set(0, 0, 0);
    for (const a of rt.agents) {
      if (a.g !== gi) continue;
      if (def.behavior === 'static') {
        a.p.copy(p);
        // benthic animals scatter over several metres rather than piling up on one rock
        const south = SOUTH_REGIONS.has(def.region as string);
        const spread = south ? 1.2 : def.region === 'rockSpots' || def.region === 'coralTops' || def.region === 'bommieSpots' || def.region === 'coldSpots' ? 3.5 : 6;
        a.p.x += (r() - 0.5) * spread; a.p.z += (r() - 0.5) * spread;
        a.p.y = this.restY(def, a.p.x, a.p.z, a.s);
        if (south && a.p.y > -0.4) this.restSouth(def, p, a.s, a.p); // never onto a bank or a boulder that breaks the surface
        a.gx = undefined;
        a.alarm = 0;
      } else if (def.behavior === 'buried') {
        a.p.set(p.x + (r() - 0.5) * 1.2, 0, p.z + (r() - 0.5) * 1.2);
        a.p.y = def.anchorHome ? p.y + (r() - 0.5) * 0.2 : heightAt(a.p.x, a.p.z) + (def.headOnly ? buriedLift(def, a.s) : 0.12 + a.s * 0.3);
        a.retract = 0; a.by = undefined; a.bmv = false;
      } else {
        a.p.copy(g.c).add(a.off);
        if (SOUTH_REGIONS.has(def.region as string) && heightFast(a.p.x, a.p.z) > -0.9) { a.p.x = g.c.x; a.p.z = g.c.z; } // the formation's offset must not put it on a bank
        const gy = heightAt(a.p.x, a.p.z) + 0.1;
        if (a.p.y > -0.4) a.p.y = -0.4; // a school's vertical spread never starts above the surface (the per-frame clamp does the same once it is updated)
        if (a.p.y < gy) a.p.y = gy;
        // F4-105 (105): 這う底生（ナマコなど）は、まだ動かす前の位置でも表面の上に置く
        if (def.behavior === 'bottom' && this.benthic(def) && !SOUTH_REGIONS.has(def.region as string)) { a.gx = undefined; a.p.y = this.restY(def, a.p.x, a.p.z, a.s); }
      }
      this.unbury(def, a);
    }
  }

  /**
   * Phase 4 curious-follow state machine (per group): idle -> following the diver's side for
   * CURIOUS.follow seconds -> leaving to a point 60 m away, with a long cooldown. No more
   * endless circling around the diver.
   */
  private curiousStep(def: SpeciesDef, g: Group, player: THREE.Vector3, playerVel: THREE.Vector3, dt: number, C: CuriousCfg = CURIOUS, baited = false): void {
    const dist = player.distanceTo(g.c);
    g.curT = (g.curT ?? 0) - dt;
    if (!g.cur) {
      // (107) 餌に寄せられている個体がいる群れは始めない（baited）
      if (!g.absent && !baited && g.curT <= 0 && dist < C.startR && dist > def.size * 1.5 + 2) {
        g.cur = 1; g.curT = C.follow; g.curSide = this.rnd() < 0.5 ? -1 : 1;
        if (def.approach) this.events.push({ type: 'approach', def, p: g.c.clone() });
      }
      return;
    }
    if (g.cur === 1) {
      if (g.curT <= 0 || dist > C.leaveR || this.ads) {
        g.cur = 2; g.curT = C.cooldown; g.timer = C.cooldown;
        _v.copy(g.c).sub(player); _v.y = 0;
        if (_v.lengthSq() < 0.01) _v.set(1, 0, 0);
        _v.normalize();
        g.t.copy(g.c).addScaledVector(_v, C.away);
        return;
      }
      // follow at the diver's side: heading from the swim direction, or the view when barely moving
      let fx = playerVel.x, fz = playerVel.z;
      if (Math.hypot(fx, fz) < 0.3) { fx = this.viewDir.x; fz = this.viewDir.z; }
      const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
      const side = (C.side + (C.sideSize ?? 1) * def.size) * (g.curSide ?? 1);
      const ahead = (C.ahead ?? 1.5) + Math.sin(this.time * 0.25 + g.home.x) * (C.aheadVar ?? 2);
      g.t.set(
        player.x + fz * side + fx * ahead,
        player.y - (C.below ?? 1) + Math.sin(this.time * 0.3 + g.home.z) * (C.belowVar ?? 0.8),
        player.z - fx * side + fz * ahead,
      );
      g.timer = Math.max(g.timer, 1);
    } else if (g.curT <= 0) {
      g.cur = 0; g.curT = 0; g.timer = 0;
    }
  }

  /** Phase 4: octopus big enough to grab the diver (the tiny blue-ringed and the dumbo are exempt). */
  private grabber(def: SpeciesDef): boolean {
    return def.kind === 'octopus' && def.size >= OCTO.minSize;
  }

  /**
   * Phase 4 octopus grab: a slow approach does not scare it off; stay inside grab reach for
   * OCTO.dwell seconds and it wraps its arms around the diver (the game drains air and counts
   * shutter taps; releaseGrab lets it go). Returns true when this agent is fully handled here.
   */
  private octoStep(rt: SpeciesRuntime, a: Agent, player: THREE.Vector3, playerVel: THREE.Vector3, dt: number): boolean {
    const def = rt.def;
    if (!this.grabber(def)) return false;
    a.octCd = Math.max(0, (a.octCd ?? 0) - dt);
    if (this.grab && this.grab.a === a) {
      // held against the diver's front, arms waving
      let fx = this.viewDir.x, fz = this.viewDir.z;
      const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
      _v.set(player.x + fx * 0.55, player.y - 0.45, player.z + fz * 0.55);
      a.p.lerp(_v, Math.min(1, dt * 6));
      a.q.setFromEuler(_e.set(0.4 + Math.sin(this.time * 7) * 0.12, Math.atan2(fx, fz), Math.sin(this.time * 6) * 0.15));
      return true;
    }
    if (a.alarm > 0 || (a.octCd ?? 0) > 0 || this.grab) { a.octT = 0; return false; }
    const reach = OCTO.grabR + def.size * OCTO.grabRSize;
    const d = a.p.distanceTo(player);
    if (d > reach * 3) a.octWarned = false;
    if (d < reach * 2 && !a.octWarned) {
      a.octWarned = true;
      this.events.push({ type: 'octoWarn', def, p: a.p.clone(), agent: a });
    }
    if (d < reach && playerVel.length() <= OCTO.fleeSpeed) {
      a.octT = (a.octT ?? 0) + dt;
      if (a.octT >= OCTO.dwell) {
        a.octT = 0;
        this.grab = { rt, a, t: 0, taps: 0, need: def.size >= 1 ? OCTO.tapsBig : OCTO.taps };
        this.events.push({ type: 'grab', def, p: a.p.clone(), agent: a });
        return true;
      }
    } else a.octT = 0;
    return false;
  }

  /** The diver shakes free (or the octopus lets go): it inks off a few metres and keeps away for a while. */
  releaseGrab(from: THREE.Vector3): void {
    const g = this.grab;
    if (!g) return;
    this.grab = null;
    const a = g.a;
    a.octCd = OCTO.cooldown;
    a.alarm = 3.5;
    _v.copy(a.p).sub(from); _v.y = 0;
    if (_v.lengthSq() < 0.01) _v.set(1, 0, 0);
    a.v.copy(_v.normalize().multiplyScalar(2.2));
    a.gx = undefined;
  }

  /** Scatter bait at a point: any old cloud is cleared first (only one cloud at a time). */
  dropBait(p: THREE.Vector3, kind: string, eats: (def: SpeciesDef) => boolean, life: number): void {
    this.clearBait();
    this.bait = { p: p.clone(), t: 0, kind, eats, fish: new Set(), species: new Set(), refill: 0, life };
  }

  clearBait(): void {
    if (!this.bait) return;
    for (const a of this.bait.fish) a.lured = false;
    this.bait = null;
  }

  /** Which species may be drawn to bait at all (no sharks, no fixed/nest/legendary/curious animals). */
  private lurable(def: SpeciesDef): boolean {
    return def.kind === 'fish' && def.rarity < 4 && !def.aggro && !def.curious
      && (def.behavior === 'school' || def.behavior === 'solo' || def.behavior === 'bottom')
      && !this.benthic(def);
  }

  private baitStep(dt: number): void {
    const b = this.bait;
    if (!b) return;
    b.t += dt;
    if (b.t >= b.life) { this.clearBait(); return; }
    for (const a of [...b.fish]) if (a.taken) { a.lured = false; b.fish.delete(a); }
    // the full scan runs once per LURE.refill seconds, not every frame; only fish that are active (drawn) count (Fix batch 1, P4-4)
    b.refill -= dt;
    if (b.refill > 0) return;
    b.refill = LURE.refill;
    b.species.clear();
    for (const rt of this.list) {
      for (const a of rt.agents) {
        if (!b.fish.has(a)) continue;
        if (!rt.active) { a.lured = false; b.fish.delete(a); } else b.species.add(rt.def.id);
      }
    }
    if (b.fish.size >= LURE.maxFish) return;
    const cands: { a: Agent; def: SpeciesDef; d: number }[] = [];
    for (const rt of this.list) {
      const def = rt.def;
      if (!rt.active || !this.lurable(def) || !b.eats(def)) continue;
      for (const a of rt.agents) {
        if (a.lured || a.taken || a.aggro || rt.groups[a.g].absent) continue;
        const d = a.p.distanceTo(b.p);
        if (d < LURE.radius) cands.push({ a, def, d });
      }
    }
    cands.sort((x, y) => x.d - y.d);
    for (const c of cands) {
      if (b.fish.size >= LURE.maxFish) break;
      if (!b.species.has(c.def.id) && b.species.size >= LURE.maxSpecies) continue;
      c.a.lured = true;
      b.fish.add(c.a);
      b.species.add(c.def.id);
    }
  }

  /** Bait cloud state for the HUD and tests. */
  baitInfo(): { kind: string; t: number; fish: number; species: string[]; near: number } | null {
    const b = this.bait;
    if (!b) return null;
    let near = 0;
    for (const a of b.fish) if (a.p.distanceTo(b.p) < 2.5) near++;
    return { kind: b.kind, t: b.t, fish: b.fish.size, species: [...b.species], near };
  }

  /** Night dives: daytime species are asleep (hidden in the reef), so fewer of them show up. */
  private nightGate(def: SpeciesDef): number {
    return this.night && def.when !== 'night' ? (def.aggro?.kind === 'light' ? 1 : NIGHT.dayPresence) : 1;
  }

  /** Rescued animal: swims at the diver's right front, easing toward a point ahead of the camera. */
  private stepCompanion(rt: SpeciesRuntime, a: Agent, i: number, player: THREE.Vector3, playerVel: THREE.Vector3, viewDir: THREE.Vector3 | undefined, dt: number): void {
    const c = this.companion!;
    rt.groups[a.g].absent = false;
    a.taken = false;
    let fx = viewDir ? viewDir.x : 0, fz = viewDir ? viewDir.z : 1;
    const fl = Math.hypot(fx, fz);
    if (fl < 0.05) { fx = Math.sin(c.yaw); fz = Math.cos(c.yaw); } else { fx /= fl; fz /= fl; }
    if (a.p.distanceTo(player) > COMPANION.warp) {
      a.p.set(player.x - fx * COMPANION.warpBack, player.y, player.z - fz * COMPANION.warpBack);
      a.v.set(0, 0, 0);
    }
    const tx = player.x + fx * COMPANION.ahead + fz * COMPANION.side + Math.sin(this.time * 0.7) * 0.4;
    const tz = player.z + fz * COMPANION.ahead - fx * COMPANION.side + Math.cos(this.time * 0.6) * 0.4;
    const gy = heightFast(tx, tz);
    const ty = clamp(player.y - 0.3 + Math.sin(this.time * 0.9) * 0.25, gy + 0.6, -0.8);
    _v2.set(tx - a.p.x, ty - a.p.y, tz - a.p.z);
    a.v.addScaledVector(_v2, dt * 2.2);
    a.v.multiplyScalar(1 - Math.min(0.9, dt * 1.6));
    const maxV = Math.max(COMPANION.minSpeed, playerVel.length() + 0.6);
    const vl = a.v.length();
    if (vl > maxV) a.v.multiplyScalar(maxV / vl);
    a.p.addScaledVector(a.v, dt);
    const want = vl > 0.15 ? Math.atan2(a.v.x, a.v.z) : Math.atan2(fx, fz);
    let dy = want - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c.yaw += dy * Math.min(1, dt * 2.5);
    a.yaw = c.yaw;
    a.q.setFromEuler(_e.set(clamp(-a.v.y * 0.15, -0.3, 0.3), c.yaw, 0));
    this.writeInstance(rt, a, i);
  }

  /** Chance that a group shows up on a given dive, by rarity — mildly shifted by the day's weather (Phase 4). */
  private presence(def: SpeciesDef): number {
    const base = def.rarity >= 4 ? 0.07 : def.rarity === 3 ? 0.3 : def.rarity === 2 ? 0.6 : 0.9;
    return Math.min(0.95, base * this.weatherMult(def));
  }

  /**
   * Phase 4: a species with a fixed home (a coral head, a rock, a patch of sand) must not be
   * chased tens of metres away from it. Roamers (pelagic / drift / curious visitors) are exempt.
   */
  private resident(def: SpeciesDef): boolean {
    if (def.behavior === 'pelagic' || def.behavior === 'drift' || def.curious) return false;
    if (def.hab) return !(def.hab === 'midwater' || def.hab === 'surface' || def.hab === 'perch' || def.hab === 'burrow');
    return typeof def.region === 'string';
  }

  /**
   * New dive: reseed, roll which groups are present (by rarity) and scatter every movable
   * group to fresh habitat around the diver, so no dive looks the same.
   */
  /** A-1 (106)：運搬中かどうかを入れる。false→true の瞬間に、対象の種の各個体で「襲う側か」を 1 回だけ決める */
  setCarrying(on: boolean): void {
    if (on && !this.carrying) {
      for (const rt of this.list) {
        const c = rt.def.carryAggro;
        if (!c || rt.def.aggro) continue;
        for (const a of rt.agents) a.cAggro = this.rnd() < c.chance;
      }
    }
    this.carrying = on;
  }

  /** この種は運搬中の攻撃の対象になれるか（運搬中で、主役にしている光景の種でない） */
  private carryOn(def: SpeciesDef): boolean { return this.carrying && !!def.carryAggro && !def.aggro && !this.stage.has(def.id); }

  /** この個体の攻撃の定義（なければ undefined）。aggro 種は今まで通り、それ以外は運搬中の攻撃（A-1） */
  aggroOf(def: SpeciesDef, a: Agent): SpeciesDef['aggro'] {
    if (def.aggro) return a.aggro ? def.aggro : undefined;
    return a.cAggro && this.carryOn(def) ? def.carryAggro : undefined;
  }

  reshuffle(player: THREE.Vector3, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0): void {
    this.rnd = mulberry32(seed);
    this.homeUse.clear();
    for (const rt of this.list) {
      const p = rt.def.when === 'night' && !this.night ? 0 : rt.def.aggro?.kind === 'light' && this.night ? 1 : this.presence(rt.def) * this.nightGate(rt.def);
      const movable = this.canRelocate(rt.def);
      rt.groups.forEach((g, gi) => {
        g.absent = this.rnd() > p;
        g.cur = 0; g.curT = 0; // curiosity state does not carry across dives (P4-7)
        if (!g.absent && movable) this.relocate(rt, gi, player, 4);
        if (!g.absent && this.gated(rt.def, g)) g.absent = true; // F4-5 (81)
      });
      const ag = rt.def.aggro;
      for (const a of rt.agents) { a.aggro = !!ag && this.rnd() < ag.chance; a.mode = 0; a.modeT = 0; a.repelT = 0; a.taken = false; a.cAggro = false; }
      // always keep at least one group of common species（ゲートで消した群れは戻さない）
      if (rt.def.rarity === 1 && rt.groups.every((g) => g.absent)) {
        const keep = rt.groups.find((g) => !this.gated(rt.def, g));
        if (keep) keep.absent = false;
      }
    }
    this.limitSpecies(player);
  }

  /**
   * 1 回のダイブで会える種の数の上限（「この種に会えた」の特別感を保つ）。エリア（`def.zone`）ごとに、
   * 抽選で出ることになった種のうちレア度の高いものを `SPECIES_CAP` 種までに絞る（どの種を残すかは抽選。光景の主役・デバッグで選んだ種は対象外）。
   * 絞った分だけ、同じエリアのレア度 1 の種の「いなかった群れ」を `fill` 群ずつ呼び戻して、海がさみしくならないようにする。
   */
  private limitSpecies(player: THREE.Vector3): void {
    this.roster.clear();
    if (this.only) return;
    const zones = new Map<string, SpeciesRuntime[]>();
    for (const rt of this.list) {
      if (rt.def.kind === 'none' || rt.def.noPhoto || this.stage.has(rt.def.id) || rt.def.aggro?.kind === 'light') continue;
      if (rt.groups.some((g) => !g.absent)) { const z = String(rt.def.zone); (zones.get(z) ?? zones.set(z, []).get(z)!).push(rt); }
    }
    for (const [zone, present] of zones) {
      let dropped = 0;
      for (const rar of [4, 3, 2] as const) {
        const cap = SPECIES_CAP[rar];
        const ofRar = present.filter((rt) => rt.def.rarity === rar);
        for (let i = ofRar.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [ofRar[i], ofRar[j]] = [ofRar[j], ofRar[i]]; }
        for (const rt of ofRar.slice(cap)) { for (const g of rt.groups) g.absent = true; dropped++; }
      }
      if (!dropped) continue;
      // 呼び戻す：同じエリアのレア度 1 の種の、いなかった群れ
      const pool: { rt: SpeciesRuntime; gi: number }[] = [];
      for (const rt of this.list) if (rt.def.rarity === 1 && String(rt.def.zone) === zone && rt.def.when !== 'night' && !rt.def.aggro) rt.groups.forEach((g, gi) => { if (g.absent && !this.gated(rt.def, g)) pool.push({ rt, gi }); });
      for (let n = dropped * SPECIES_CAP.fill; n > 0 && pool.length; n--) {
        const k = Math.floor(this.rnd() * pool.length);
        const { rt, gi } = pool.splice(k, 1)[0];
        const g = rt.groups[gi];
        g.absent = false;
        if (this.canRelocate(rt.def)) this.relocate(rt, gi, player, 4);
      }
    }
    // このダイブの顔ぶれ：レア度 2 以上は、はじめに決まった種だけ（遠い群れの再抽選や夜の入れ替わりでも増やさない）
    for (const rt of this.list) if (rt.def.rarity >= 2 && rt.groups.some((g) => !g.absent)) this.roster.add(rt.def.id);
  }

  /** このダイブの顔ぶれ（レア度 2 以上の種）。`limitSpecies` が決める */
  private roster = new Set<string>();
  /** 再抽選（遠い群れ・夜の入れ替わり）でこの種を出してよいか。レア度 1 は常に可。夜だけの種は、エリアごとの上限の空きがあれば顔ぶれに加える */
  private rosterAllows(def: SpeciesDef): boolean {
    if (this.only || def.rarity === 1 || this.roster.has(def.id)) return true;
    if (def.when !== 'night' || !this.night || def.rarity < 2) return false;
    const zone = String(def.zone);
    let n = 0;
    for (const rt of this.list) if (rt.def.rarity === def.rarity && String(rt.def.zone) === zone && this.roster.has(rt.def.id)) n++;
    if (n >= SPECIES_CAP[def.rarity as 2 | 3 | 4]) return false;
    this.roster.add(def.id);
    return true;
  }

  /** A random species with an individual within `radius` (for photo requests). */
  randomNear(p: THREE.Vector3, radius: number, minSize = 0.06): SpeciesDef | null {
    const cands: SpeciesDef[] = [];
    for (const rt of this.list) {
      const d = rt.def;
      if (!rt.active || d.noPhoto || d.kind === 'none' || d.size < minSize || d.behavior === 'buried' || this.stage.has(d.id)) continue;
      if (rt.agents.some((a) => !rt.groups[a.g].absent && a.p.distanceTo(p) < radius)) cands.push(d);
    }
    return cands.length ? cands[Math.floor(Math.random() * cands.length)] : null;
  }

  /** Fish finder: nearest individual of each not-yet-photographed species within `radius`. */
  sonar(p: THREE.Vector3, radius: number, known: (id: string) => boolean): { x: number; z: number; rare: boolean }[] {
    const out: { x: number; z: number; rare: boolean }[] = [];
    for (const rt of this.list) {
      if (!rt.active || known(rt.def.id) || rt.def.noPhoto || rt.def.kind === 'none') continue;
      let best: Agent | null = null, bd = radius;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || a.taken) continue;
        const d = a.p.distanceTo(p);
        if (d < bd) { bd = d; best = a; }
      }
      if (best) out.push({ x: best.p.x, z: best.p.z, rare: rt.def.rarity >= 2 });
    }
    return out;
  }

  /** Put one group of a species at a spot (first-dive showpiece). */
  placeNear(id: string, p: THREE.Vector3): void {
    const rt = this.list.find((r) => r.def.id === id);
    if (!rt) return;
    const g = rt.groups[0];
    g.absent = false;
    g.home.copy(p); g.c.copy(p); g.t.copy(p); g.v.set(0, 0, 0);
    for (const a of rt.agents) if (a.g === 0) { a.p.copy(p).add(a.off); a.v.set(0, 0, 0); }
  }

  /**
   * デバッグ「選んだ魚だけ」：潜り始めの位置 player の周囲（前方寄り・近〜中距離）に、選んだ種だけを per 匹ずつ置く。
   * 選ばなかった種は全群れを不在にする。通常の出現テーブル・群れの配置は使わない（体の向き・泳ぎ・逃げる動きは通常どおり）。
   * 余った個体は `taken`（見えない・当たらない。次の reshuffle で戻る）にする。
   */
  applyOnly(player: THREE.Vector3, yaw: number): void {
    const only = this.only;
    for (const rt of this.list) {
      const sel = !!only && only.ids.has(rt.def.id);
      for (const g of rt.groups) {
        if (g.roam0 !== undefined) { g.roam = g.roam0; g.roam0 = undefined; }
        if (only && !sel) g.absent = true;
      }
    }
    if (!only) return;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const chosen = this.list.filter((rt) => only.ids.has(rt.def.id) && rt.def.kind !== 'none');
    chosen.forEach((rt, k) => {
      const def = rt.def;
      // 前方の ±70° に、種ごとに角度と距離（4〜12 m）をずらして置く。群れが複数ある種は群れごとに別の点
      let left = Math.max(1, Math.round(only.per));
      rt.groups.forEach((g, gi) => {
        const mine = rt.agents.filter((a) => a.g === gi);
        const n = Math.min(left, mine.length);
        for (const a of mine) a.taken = true;
        for (let i = 0; i < n; i++) mine[i].taken = false;
        left -= n;
        g.absent = n === 0;
        if (!n) return;
        const u = (k * 0.618034 + gi * 0.37) % 1, w = (k * 0.381966 + gi * 0.61) % 1;
        const ang = (u - 0.5) * (Math.PI * 70 / 90), dist = 4 + w * 8;
        const dx = fx * Math.cos(ang) - fz * Math.sin(ang), dz = fx * Math.sin(ang) + fz * Math.cos(ang);
        const x = player.x + dx * dist, z = player.z + dz * dist;
        const ground = heightAt(x, z);
        const y = Math.min(-0.8, Math.max(player.y - 0.8 + (w - 0.5) * 1.6, ground + this.altitude(def)));
        g.roam0 = g.roam;
        g.roam = Math.min(g.roam, 5); // 遠くへ泳ぎ去らない（群れ・回遊魚の既定は 20〜60 m）
        this.putGroup(rt, gi, new THREE.Vector3(x, y, z));
      });
    });
  }

  /** After a teleport (dive start): populate the surroundings immediately. */
  primeAround(player: THREE.Vector3): void {
    if (this.only) return; // デバッグ：配置は applyOnly が行う
    for (const rt of this.list) {
      if (!this.canRelocate(rt.def)) continue;
      if (rt.def.rarity >= 3 && this.rnd() > 0.3) continue;
      rt.groups.forEach((g, gi) => {
        if (Math.hypot(g.c.x - player.x, g.c.z - player.z) > 100) this.relocate(rt, gi, player, 6);
      });
    }
  }

  private frameNo = 0;

  update(dt0: number, player: THREE.Vector3, playerVel: THREE.Vector3, viewDir?: THREE.Vector3): void {
    const dt = dt0;
    this.wdt = dt0;
    this.frameNo++;
    this.carryBusy = 0;
    if (this.carrying) for (const rt of this.list) if (rt.def.carryAggro && !rt.def.aggro && rt.active) for (const a of rt.agents) if (a.cAggro && (a.mode === 1 || a.mode === 2) && !a.taken && !rt.groups[a.g].absent && this.carryOn(rt.def)) this.carryBusy++;
    // re-home far groups (a few species per frame)
    this.relocT += dt;
    if (this.relocT > 0.05 && !this.only) {
      this.relocT = 0;
      for (let n = 0; n < 4; n++) {
        const rt = this.list[this.relocIdx++ % this.list.length];
        if (!this.canRelocate(rt.def)) continue;
        if (rt.def.rarity >= 3 && this.rnd() > 0.15) continue;
        rt.groups.forEach((g, gi) => {
          if (Math.hypot(g.c.x - player.x, g.c.z - player.z) > 100) {
            g.absent = !this.rosterAllows(rt.def) || this.rnd() > this.presence(rt.def) * this.nightGate(rt.def);
            if (!g.absent) this.relocate(rt, gi, player);
            if (!g.absent && this.gated(rt.def, g)) g.absent = true;
          }
        });
      }
    }
    this.viewPos.copy(player);
    if (viewDir) this.viewDir.copy(viewDir);
    this.time += dt;
    this.baitStep(dt);
    this.imp.begin();
    const r = this.rnd;
    const pFast = Math.min(1, playerVel.length() / 1.4);
    let buildMs = 0, built = 0; // 0 = drifting / slow, 1 = finning hard
    /** species in range only behind the camera: built after the others, when there is time and room */
    const later: SpeciesRuntime[] = [];
    for (const rt of this.list) {
      let near = false;
      for (const g of rt.groups) if (Math.abs(g.c.x - player.x) < 68 && Math.abs(g.c.z - player.z) < 68) { near = true; break; }
      const forced = this.pin?.id === rt.def.id || this.companion?.id === rt.def.id || this.stage.has(rt.def.id);
      if (forced) near = true;
      if (near) this.photoStep(rt);
      if (near && !rt.mesh && rt.def.kind !== 'none' && this.hiGate(rt) !== 2) { // 本体待ちの種は作らない（そろってから作る）
        // lazy build, a few species per frame so a dive never stalls on texture painting
        // (the budget counts build time only, and at least one species is built every frame).
        // A species is built once it could be drawn, not merely because it lives within 68 m (§6.3-⑥).
        const want = forced ? 2 : this.drawable(rt);
        if (want) rt.lastNear = this.time;
        if (want === 1) later.push(rt);
        else if (want === 2 && (forced || built === 0 || buildMs <= this.buildBudgetMs)) {
          const t0 = performance.now();
          this.buildMesh(rt);
          buildMs += performance.now() - t0;
          built++;
        }
      }
      rt.active = near;
      if (rt.mesh) rt.mesh.visible = near;
      if (rt.mesh1) rt.mesh1.visible = near;
      if (rt.halo) rt.halo.visible = near;
      // an unbuilt species is still simulated (sonar, requests and bait see it); it just draws nothing
      if (!near) continue;
      this.beginSpecies(rt);
      const def = rt.def;
      // Flight distance shrinks for a slow diver (fish tolerate a gentle approach), and a slow diver
      // mostly makes them swim across the view (side-on) instead of turning tail.
      const fleeR = def.flee * (0.4 + 0.6 * pFast) * this.stealth;
      const radialW = 0.25 + 0.75 * pFast;
      const apr = !!def.approach && !def.curious; // (107) 近寄ってくる種（数値は APPROACH を def.approach で上書き）

      // ---- group centers
      for (const g of rt.groups) {
        g.timer -= dt;
        const toT = _v.copy(g.t).sub(g.c);
        const dist = toT.length();
        if ((def.curious || apr) && !this.noCurious) {
          if (apr) this.curiousStep(def, g, player, playerVel, dt, { ...CURIOUS, ...APPROACH, ...def.approach }, rt.agents.some((a) => a.lured && rt.groups[a.g] === g));
          else this.curiousStep(def, g, player, playerVel, dt);
        }
        if (!((def.curious || apr) && g.cur) && (dist < 1.0 || g.timer <= 0)) {
          g.timer = (def.hab === 'coralHover' || def.hab === 'under' ? 3 : 8) + r() * 12;
          if (!this.habTarget(def, g, g.t)) {
            const rr = g.roam;
            g.t.set(g.home.x + (r() - 0.5) * 2 * rr, g.home.y + (r() - 0.5) * Math.min(rr * 0.4, 6), g.home.z + (r() - 0.5) * 2 * rr);
            if (SOUTH_REGIONS.has(def.region as string) && heightFast(g.t.x, g.t.z) > -0.9) g.t.set(g.home.x, g.t.y, g.home.z); // Phase 9 S4: never target the bank
          }
        }
        if (def.behavior === 'bottom') {
          // bottom dwellers follow the seafloor wherever it is, regardless of their listed depth range
          g.t.y = heightAt(g.t.x, g.t.z) + this.altitude(def);
        } else if (!def.hab) {
          const ground = heightAt(g.t.x, g.t.z);
          g.t.y = clamp(g.t.y, Math.max(ground + this.altitude(def), -def.depth[1]), Math.min(-def.depth[0], -0.6));
        } else g.t.y = Math.min(g.t.y, -0.3);
        if (def.behavior === 'anemone') g.t.copy(g.home);
        let spd = def.speed * (def.behavior === 'pelagic' ? 1 : 0.6);
        if (apr && g.cur === 1) spd = Math.max(spd, def.approach!.minSpeed ?? APPROACH.minSpeed); // (107) 追従中は通常の遅さでは追いつけない
        _v.copy(g.t).sub(g.c);
        const L = _v.length();
        if (L > 0.01) g.v.lerp(_v.multiplyScalar(Math.min(spd, L) / L), 1 - Math.exp(-dt * 0.8));
        // flee as a group (schools scatter around player)
        const pd = _v2.copy(g.c).sub(player);
        const pl = pd.length();
        const res = this.resident(def);
        const gFlee = res ? fleeR * SPREAD.residentFlee : fleeR;
        // leash (P4-3): beyond it the flee force is dropped and only the pull home applies
        const outside = res && Math.hypot(g.c.x - g.home.x, g.c.z - g.home.z) > SPREAD.leash + def.size * SPREAD.leashSize;
        if (!outside && def.flee > 0 && pl < gFlee * 2.5 && def.behavior !== 'anemone' && def.hab !== 'coralHover' && def.hab !== 'under' && def.hab !== 'cleaner') {
          // schools veer off sideways (keeping their distance) rather than bolting straight away
          fleeDir(pd, g.v, radialW, _v);
          g.v.addScaledVector(_v, dt * def.speed * 2);
        }
        if (outside) {
          // a resident group dragged too far from home swims back instead of fleeing on
          _v.set(g.home.x - g.c.x, 0, g.home.z - g.c.z).normalize();
          g.v.addScaledVector(_v, dt * def.speed * 2.5);
        }
        g.c.addScaledVector(g.v, dt);
        // Phase 9: never swim onto the island's shore: step back and turn toward home (same speed)
        if (g.c.z < -60 && heightFast(g.c.x, g.c.z) > SHORE_BLOCK.creature) {
          g.c.addScaledVector(g.v, -dt);
          const sp = Math.hypot(g.v.x, g.v.z);
          _v.set(g.home.x - g.c.x, 0, g.home.z - g.c.z).normalize();
          g.v.x = _v.x * sp; g.v.z = _v.z * sp;
        }
        const gg = Math.hypot(g.c.x - player.x, g.c.z - player.z) < FLOOR_EXACT ? heightAt(g.c.x, g.c.z) : heightFast(g.c.x, g.c.z); // 近くは正確な高さ（heightFast は 1 m 格子の補間で、礁の頂上・岩場では 0.15 m 以上低く出る）
        const minAlt = def.hab ? (def.hab === 'sandForage' || def.hab === 'under' ? 0.1 : 0.2) : this.altitude(def) * 0.8;
        g.c.y = clamp(g.c.y, gg + minAlt, -0.3);
      }

      // ---- agents
      for (let i = 0; i < rt.agents.length; i++) {
        const a = rt.agents[i];
        const g = rt.groups[a.g];
        const staged = this.stage.get(def.id);
        if (staged && i < staged.length) {
          const st = staged[i];
          g.absent = false;
          a.taken = false;
          if (st.still) a.p.set(st.p.x, st.p.y + Math.sin(this.time * 0.25 + i * 2) * 0.12, st.p.z);
          else a.p.copy(st.p);
          if (st.s) a.s = st.s;
          a.v.set(0, 0.01, 0);
          a.yaw = st.yaw;
          a.q.setFromEuler(_eStage.set(st.pitch, st.yaw + Math.sin(this.time * 0.05 + i) * 0.05, def.invert ? Math.PI : 0, 'YXZ'));
          this.writeInstance(rt, a, i);
          continue;
        }
        if (this.companion && this.companion.id === def.id && i === 0) {
          this.stepCompanion(rt, a, i, player, playerVel, viewDir, dt0);
          continue;
        }
        if (this.pin && this.pin.id === def.id && i === 0) {
          // test showcase: hold one individual side-on in front of the camera
          g.absent = false;
          a.p.copy(this.pin.p);
          a.v.set(Math.sin(this.pin.yaw), 0, Math.cos(this.pin.yaw)).multiplyScalar(0.25);
          a.yaw = this.pin.yaw;
          a.q.setFromEuler(_e.set(def.pitch ?? 0, a.yaw, def.invert ? Math.PI : 0)); // 立って泳ぐ種（タツノオトシゴ・ヘコアユ）は撮影でも種の pitch のまま
          this.writeInstance(rt, a, i);
          continue;
        }
        if (g.absent || a.taken) continue;
        if (Math.abs(g.c.x - player.x) > 100 || Math.abs(g.c.z - player.z) > 100) continue;
        // far individuals are simulated every 2nd or 4th frame, with the skipped time added up (§6.3-⑦);
        // anything the diver is interacting with is simulated every frame
        const dPlayer = a.p.distanceTo(player);
        const agr = this.aggroOf(def, a);
        if (!agr && a.mode && !def.aggro) { a.mode = 0; a.modeT = 0; } // 運搬中の攻撃が終わった（光景の演出など）
        const busy = !!agr || a.alarm > 0 || a.lured || (a.watch ?? 0) > 0 || !!g.cur || a === this.focus || this.grab?.a === a
          || (def.flee > 0 && dPlayer < Math.max(fleeR * 2.6, 2.6));
        const every = busy ? 1 : dPlayer > THIN.far ? 4 : dPlayer > THIN.mid ? 2 : 1;
        a.pend = Math.min(THIN.maxDt, (a.pend ?? 0) + dt0);
        if (every > 1 && (this.frameNo + i) % every !== 0) { this.writeInstance(rt, a, i); continue; }
        const dt = a.pend;
        a.pend = 0;
        if (def.behavior === 'buried') {
          const want = dPlayer < (def.region === 'sandSpots' ? BURY_FIX.hide : def.flee) + playerVel.length() * 1.5 ? 1 : 0;
          a.retract += (want - a.retract) * Math.min(1, dt * (want ? 6 : 0.35));
          // face roughly toward the current (gobies hover and slowly turn)
          a.yaw = def.region === 'eelPatch' ? 0.6 + Math.sin(a.ph) * 0.4 : a.ph + Math.sin(this.time * 0.3 + a.ph) * 0.6;
          if (def.region !== 'eelPatch' && !def.anchorHome) {
            // 岩・サンゴ頭の上面（surfaceAt）まで含めた足元に合わせる。岩に埋まる不具合の修正。散布物の当たりはプレイヤー近くしか登録されないので近いときだけ測り直す
            if (dPlayer < BURY_FIX.range && (a.by === undefined || (this.frameNo + i) % BURY_FIX.every === 0)) {
              let sy = surfaceAt(a.p.x, a.p.z);
              if (!a.bmv && sy - heightFast(a.p.x, a.p.z) > BURY_FIX.rockOver) {
                // 岩の上・岩の中に出ていたら、近くの砂地へ寄せ直す（一度だけ）
                a.bmv = true;
                search: for (const rad of BURY_FIX.rings) for (let k = 0; k < 8; k++) {
                  const ang = a.ph + (k * Math.PI) / 4, nx = a.p.x + Math.cos(ang) * rad, nz = a.p.z + Math.sin(ang) * rad;
                  if (surfaceAt(nx, nz) - heightFast(nx, nz) < BURY_FIX.rockOver) { a.p.x = nx; a.p.z = nz; sy = surfaceAt(nx, nz); break search; }
                }
              }
              a.by = Math.max(sy, heightFast(a.p.x, a.p.z));
            }
            a.p.y = (a.by ?? heightFast(a.p.x, a.p.z)) + (def.headOnly ? buriedLift(def, a.s) : 0.1 + a.s * 0.3) + Math.sin(this.time * 1.3 + a.ph) * 0.02;
          }
          this.orient(rt, a, 1);
          this.writeInstance(rt, a, i);
          continue;
        }
        if (def.behavior === 'crevice' && !agr) {
          a.q.setFromEuler(_e.set(-0.25 + Math.sin(this.time * 0.5 + a.ph) * 0.05, a.yaw + Math.sin(this.time * 0.3 + a.ph) * 0.12, 0));
          this.writeInstance(rt, a, i);
          continue;
        }
        if (def.behavior === 'static' && !agr) { // A-1：運搬中の攻撃に入った底生のサメは泳ぐ側へ
          if (this.octoStep(rt, a, player, playerVel, dt)) { this.writeInstance(rt, a, i); continue; }
          if (def.flee > 0 && dPlayer < def.flee && a.alarm <= 0 && (!this.grabber(def) || playerVel.length() > OCTO.fleeSpeed)) {
            a.alarm = 3.5;
            const away = _v.copy(a.p).sub(player).setY(0).normalize();
            a.v.copy(away).multiplyScalar(1.6);
          }
          if (a.alarm > 0) {
            a.alarm -= dt;
            a.p.addScaledVector(a.v, dt);
            a.v.multiplyScalar(1 - dt * 0.6);
            if (SOUTH_REGIONS.has(def.region as string) && this.crawlY(def, a) > -0.4) { a.p.addScaledVector(a.v, -dt); a.v.set(0, 0, 0); a.gx = undefined; } // fleeing onto a boulder / bank that breaks the surface: stop
            const gy = this.crawlY(def, a);
            a.p.y += (gy + (a.alarm > 0.5 && def.kind === 'fish' ? 0.4 : 0) - a.p.y) * Math.min(1, dt * 3);
            this.orient(rt, a, 1 - Math.exp(-dt * 4));
          } else if (!a.fixed) {
            a.q.setFromEuler(_e.set(0, a.yaw, 0));
          }
          this.writeInstance(rt, a, i);
          continue;
        }
        // swimmers
        let tx: number, ty: number, tz: number;
        if (def.behavior === 'anemone') {
          const t = this.time * (def.hab === 'cleaner' ? 1.6 : 0.9) + a.ph;
          tx = g.home.x + Math.sin(t) * 0.35 + a.off.x * 0.3;
          ty = g.home.y + 0.12 + Math.sin(t * 1.7) * 0.1;
          tz = g.home.z + Math.cos(t * 0.8) * 0.35 + a.off.z * 0.3;
        } else {
          const spin = this.time * (def.id === 'sardine' ? 0.35 : 0.08) + a.ph;
          const ox = a.off.x * Math.cos(spin) - a.off.z * Math.sin(spin);
          const oz = a.off.x * Math.sin(spin) + a.off.z * Math.cos(spin);
          tx = g.c.x + ox;
          ty = g.c.y + a.off.y + Math.sin(this.time * 0.5 + a.ph) * 0.2;
          tz = g.c.z + oz;
        }
        // Individual wander: reef residents keep finning around their home in slow loops instead of hanging
        // motionless at one point (the group target itself only moves a few decimetres).
        if (def.kind === 'fish' && def.behavior !== 'anemone' && !(apr && g.cur === 1) && (def.behavior === 'solo' || def.hab === 'coralHover' || def.hab === 'under' || def.hab === 'cleaner' || def.hab === 'coralPick')) {
          const hover = def.hab === 'coralHover' || def.hab === 'cleaner';
          const A = hover ? 0.3 + def.size * 2 : def.hab === 'under' ? 0.35 + def.size * 1.6 : 0.5 + def.size * 3;
          const w = 0.26 / (0.5 + def.size);
          tx += Math.sin(this.time * w + a.ph * 3.1) * A;
          tz += Math.cos(this.time * w * 0.83 + a.ph * 1.7) * A;
          ty += Math.sin(this.time * w * 0.6 + a.ph) * A * (hover ? 0.25 : 0.12);
        }
        if (a.lured && this.bait) {
          // Phase 4: lured fish circle the bait cloud, too busy feeding to mind the diver
          const bt = this.time * (0.7 + (a.ph % 1) * 0.6) + a.ph * 5;
          const rr = 0.4 + (a.ph % 0.8);
          tx = this.bait.p.x + Math.cos(bt) * rr;
          ty = this.bait.p.y + Math.sin(bt * 1.3) * 0.3;
          tz = this.bait.p.z + Math.sin(bt) * rr;
        }
        let charging = false;
        if (agr) {
          const ag = agr;
          const carry = !def.aggro; // A-1：運搬中の攻撃
          a.modeT = (a.modeT ?? 0) - dt;
          if (a.repelT) a.repelT = Math.max(0, a.repelT - dt);
          const mode = a.mode ?? 0;
          const homeD = Math.hypot(player.x - g.home.x, player.z - g.home.z);
          if (mode === 0) {
            const rng = ag.range * (ag.kind === 'territory' ? this.stealth * 0.4 + 0.6 : 1);
            const trig = ag.kind === 'territory' ? dPlayer < rng && homeD < rng * 1.8
              : ag.kind === 'light' ? this.night && this.lightOn && player.y > -NIGHT.lightDepth && dPlayer < rng
              : dPlayer < rng;
            if (trig && a.modeT <= 0 && !a.repelT && (!carry || this.carryBusy < CARRY_SHARK.maxAtOnce)) {
              if (carry) this.carryBusy++;
              a.mode = ag.kind === 'territory' ? 2 : 1;
              a.modeT = ag.kind === 'territory' ? 1.2 : ag.kind === 'light' ? NIGHT.lightWind : 5 + r() * 6;
              this.events.push({ type: 'warn', def, p: a.p.clone(), carry: carry || undefined });
            }
          } else if (mode === 1) {
            // shark: tightening circles around the diver, then a bumping pass
            if (ag.kind === 'light') {
              // needlefish: hang in the beam for a moment, then dash straight at the light
              tx = a.p.x; ty = a.p.y; tz = a.p.z;
              if (!this.lightOn) { a.mode = 0; a.modeT = 4; }
              else if (a.modeT <= 0) { a.mode = 2; a.modeT = 0; this.events.push({ type: 'charge', def, p: a.p.clone() }); }
            } else {
              const ang = this.time * (0.9 / (1 + def.size * 0.3)) + a.ph * 6;
              const R = 3 + def.size * 1.2 + Math.max(0, a.modeT) * 0.25;
              tx = player.x + Math.cos(ang) * R; tz = player.z + Math.sin(ang) * R; ty = player.y - 0.6;
              if (dPlayer > ag.range * 1.8) { a.mode = 0; a.modeT = 10; }
              else if (a.modeT <= 0) { a.mode = 2; a.modeT = 0; this.events.push({ type: 'charge', def, p: a.p.clone(), carry: carry || undefined }); }
            }
          } else if (mode === 2) {
            if (ag.kind === 'light' && !this.lightOn) { a.mode = 3; a.modeT = 5; } // light out: it loses the target
            else if (ag.kind === 'territory' && a.modeT > 0) {
              // threat display: turn to face the intruder, fins raised
              tx = a.p.x + (player.x - a.p.x) * 0.05; ty = a.p.y; tz = a.p.z + (player.z - a.p.z) * 0.05;
              if (a.modeT - dt <= 0) this.events.push({ type: 'charge', def, p: a.p.clone() });
            } else {
              tx = player.x; ty = player.y - 0.1; tz = player.z; charging = true;
              if (this.shield && dPlayer < def.size * 0.45 + 1.8) {
                // electric shark shield: the charge veers off just short of the diver
                this.events.push({ type: 'repel', def, p: a.p.clone(), carry: carry || undefined });
                a.mode = 3; a.modeT = ag.kind === 'territory' ? 3 : 6;
              } else if (dPlayer < def.size * 0.45 + 0.55) {
                this.events.push({ type: 'hit', def, p: a.p.clone(), carry: carry || undefined });
                a.mode = 3; a.modeT = ag.kind === 'territory' ? 3 : 6;
              } else if (a.modeT < -3.5 || (ag.kind === 'territory' && homeD > ag.range * 2.4)) { a.mode = 3; a.modeT = 3; }
            }
          } else {
            if (ag.kind === 'territory') { tx = g.home.x; ty = g.home.y; tz = g.home.z; }
            else { _v2.copy(a.p).sub(player).setY(0).normalize(); tx = a.p.x + _v2.x * 6; ty = a.p.y; tz = a.p.z + _v2.z * 6; }
            if (a.modeT <= 0) { a.mode = 0; a.modeT = ag.kind === 'territory' ? 5 : 14; }
          }
        }
        // Phase 4: this individual's flight distance — residents flee less far, lured fish barely flee at all
        const fr = a.lured ? fleeR * LURE.fear : this.resident(def) ? fleeR * SPREAD.residentFlee : fleeR;
        const hiding = !agr && !a.lured && (def.hab === 'coralHover' || def.hab === 'under') && dPlayer < fr * 1.6;
        if (hiding) {
          // keep each fish's own offset (scaled, not collapsed) so the school hugs the coral surface spread out
          tx = g.home.x + a.off.x * SPREAD.hideSpread;
          // nestle just above the coral surface (still visible) instead of disappearing inside it
          ty = g.home.y + (def.hab === 'coralHover' ? 0.08 : -0.05);
          tz = g.home.z + a.off.z * SPREAD.hideSpread;
        }
        _v.set(tx - a.p.x, ty - a.p.y, tz - a.p.z);
        const k = charging ? 4 : apr && g.cur === 1 ? 2.5 : a.lured ? 1.8 : def.behavior === 'anemone' || hiding ? 3 : def.hab === 'coralHover' || def.hab === 'under' || def.hab === 'cleaner' ? 1.6 : 0.9;
        const acc = _v.multiplyScalar(k);
        const watchR = Math.max(fr * 2.6, a.lured ? 1.2 : 2.6);
        a.watch = !agr && def.flee > 0 && !hiding && dPlayer < watchR && dPlayer > def.size * 0.6 && pFast < 0.6 ? (1 - pFast / 0.6) * Math.min(1, (watchR - dPlayer) / (watchR * 0.4)) : 0;
        if (def.flee > 0 && dPlayer < watchR && !hiding && !(agr && a.mode)) {
          // Phase 4: each fish veers to its own fixed side, so the school splits instead of bunching
          const side = (a.ph % 2) < 1 ? 1 : -1;
          if (dPlayer < fr) {
            // swim v2: the first moment of a flight is a C-start (a hard bend and a strong beat, §4.2)
            if (!a.fl) a.cst = SWIM.cStart;
            fleeDir(_v2.copy(a.p).sub(player), a.v, radialW, _v2, side);
            acc.addScaledVector(_v2, (fr - dPlayer) * 4);
          } else if (pFast < 0.6) {
            // wary but not frightened: drift sideways round the diver, keeping one eye on it (broadside view)
            fleeDir(_v2.copy(a.p).sub(player), a.v, 0, _v2, side);
            acc.addScaledVector(_v2, (watchR - dPlayer) * 1.2 * (1 - pFast));
            acc.addScaledVector(_v, -SPREAD.linger * (1 - pFast)); // linger rather than rejoin the school's heading
          }
        }
        a.fl = def.flee > 0 && dPlayer < fr && !hiding && !(agr && a.mode);
        a.v.addScaledVector(acc, dt);
        a.v.multiplyScalar(1 - Math.min(0.9, dt * 1.2));
        let maxV = charging ? agr!.speed : agr && a.mode === 1 ? Math.max(def.speed * 1.6, 1.6) : def.speed * (dPlayer < fr ? 1.6 + 1.2 * radialW : 1.6) + 0.15 + (a.lured ? 0.4 : 0);
        if (apr && g.cur === 1) maxV = Math.max(maxV, def.approach!.minSpeed ?? APPROACH.minSpeed); // (107)
        const vl = a.v.length();
        if (vl > maxV) a.v.multiplyScalar(maxV / vl);
        if (a.dashT && a.dashT > 0 && a.dash) { // 銛を外された：はっきり全力で逃げる（後半はだんだん落ち着く）
          a.dashT -= dt;
          const k = Math.min(1, a.dashT / 1.0);
          a.v.copy(a.dash).multiplyScalar(Math.max(def.speed * 3.5, 4.2) * (0.35 + 0.65 * k));
        }
        // keep a minimum cruising speed for pelagics so they never hover
        if (def.behavior === 'pelagic' && vl < def.speed * 0.4) a.v.add(_v2.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)).multiplyScalar(def.speed * 0.4 * dt * 3));
        a.p.addScaledVector(a.v, dt);
        let gy = this.groundY(def, a.p.x, a.p.z, dPlayer < FLOOR_EXACT);
        if (a.p.z < -50 && gy > -0.8) {
          // Phase 9 S4: the south's banks and flats are land: a fish that drifts onto one is eased back toward its group (the water is never left)
          const k = gy > -0.5 ? 1 : Math.min(1, dt * 3); // on dry land: straight back into the water
          a.p.x += (g.c.x - a.p.x) * k; a.p.z += (g.c.z - a.p.z) * k;
          a.v.multiplyScalar(0.5);
          gy = this.groundY(def, a.p.x, a.p.z, dPlayer < FLOOR_EXACT);
        }
        const minY = gy + Math.max(0.06, def.behavior === 'bottom' ? this.altitude(def) : def.hab === 'sandForage' ? a.s * 0.15 : a.s * 0.3);
        if (a.p.y < minY) { a.p.y = minY; a.v.y = Math.max(a.v.y, 0); }
        if (a.p.y > -0.4) { a.p.y = -0.4; a.v.y = Math.min(a.v.y, 0); }
        if (a.p.x < -240 && a.p.z > 820 && def.region !== 'caveTopSpots') {
          const rf = caveRoofAt(a.p.x, a.p.z);
          if (rf !== null && a.p.y > rf - 0.3 && a.p.y < -2) { a.p.y = rf - 0.3; a.v.y = Math.min(a.v.y, 0); }
        }
        if (def.behavior === 'bottom') {
          if (this.benthic(def)) {
            // crawlers stay on the surface they are crossing (sand, rock or coral)
            a.p.y = this.crawlY(def, a);
            a.v.y = 0;
            if (a.p.y > -0.35 && SOUTH_REGIONS.has(def.region as string)) {
              // Phase 9 S5: a crab that crawled onto a boulder breaking the surface goes back to its home stones
              a.p.x = g.home.x; a.p.z = g.home.z; a.gx = undefined; a.p.y = this.crawlY(def, a);
              if (a.p.y > -0.35) a.p.y = heightFast(a.p.x, a.p.z) + 0.02; // the home point itself sits under a boulder: stay on the floor
            }
          } else {
            // rays and dumbo octopus glide just above the floor
            const cap = gy + this.altitude(def) + 0.45;
            if (a.p.y > cap) { a.p.y = cap; a.v.y = Math.min(a.v.y, 0); }
          }
        }
        // near the diver, keep swimmers outside coral heads and rocks
        if (dPlayer < 25 && def.hab !== 'under') resolveSphere(a.p, a.s * 0.25, a.v);
        if (a.p.y > -0.3 && SOUTH_REGIONS.has(def.region as string)) a.p.y = -0.3; // a boulder's push-out must not lift a river fish out of the water
        // 進む向きは体の向きに引かれる（横滑りしない）：曲がるときは弧を描き、向きを変える間は少し速さが落ちる
        if (def.kind === 'fish' && !a.fixed && !(a.dashT && a.dashT > 0)) this.alignVelocity(a, dt, (a.cst ?? 0) > 0);
        this.orient(rt, a, 1 - Math.exp(-dt * (def.size > 3 ? 1.2 : 5)), dt);
        this.writeInstance(rt, a, i);
      }
      if (!rt.mesh) continue;
      this.finishSpecies(rt);
    }
    for (const rt of later) {
      if (this.held.size >= KEEP.species || this.texOver() || (built > 0 && buildMs > this.buildBudgetMs)) break;
      const t0 = performance.now();
      this.buildMesh(rt);
      buildMs += performance.now() - t0;
      built++;
      rt.mesh!.visible = false; // behind the camera: shown by the next frame that packs it
      if (rt.mesh1) rt.mesh1.visible = false;
      if (rt.halo) rt.halo.visible = false;
    }
    this.evict();
    // draw budget: only the nearest species meshes are drawn (far small schools are lost in the haze anyway);
    // the L2 cards are one shared draw and do not count (§1.3)
    const drawn = this.list.filter((rt) => rt.mesh?.visible || rt.mesh1?.visible);
    if (drawn.length > this.maxDrawn) {
      drawn.sort((a, b) => (a.minD ?? 1e9) - (b.minD ?? 1e9));
      for (let i = this.maxDrawn; i < drawn.length; i++) {
        drawn[i].mesh!.visible = false;
        if (drawn[i].mesh1) drawn[i].mesh1!.visible = false;
        if (drawn[i].halo) drawn[i].halo!.visible = false;
      }
    }
    // atlas cells of newly built species (a few per frame), then the frame's cards
    if (this.renderer) this.imp.flush(this.renderer);
    this.imp.end();
  }
  maxDrawn = 70;

  /**
   * Best photographable creature. A shot counts only if the animal is inside the photo crop,
   * large enough in frame, close enough to be sharp through the water, not hidden by terrain,
   * and lit (in the dark deep: inside the dive light's beam or bioluminescent).
   */
  findTarget(cam: THREE.PerspectiveCamera, o: { clear: number; dark: boolean; lightOn: boolean; cropX: number; cropY: number; beam?: number; macro?: boolean; wide?: boolean }): PhotoTarget | null {
    const fwd = _v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const cp = cam.position;
    const fovV = (cam.fov * Math.PI) / 180;
    const ndc = new THREE.Vector3();
    // Phase 4, stage 1: cheap conditions only. Animals the diver cannot actually see —
    // lost in the haze, in darkness beyond arm's reach, or with almost none of the body in
    // the frame — never become candidates at all (no label, no "???").
    type Cand = { rt: SpeciesRuntime; a: Agent; dist: number; angle: number; reason: PhotoTarget['reason']; frac: number; centred: number; side: number; clear: number; score: number };
    const cands: Cand[] = [];
    for (const rt of this.list) {
      if (!rt.active || rt.def.noPhoto || (!rt.mesh && rt.def.kind !== 'none') || rt.hidden) continue; // 描いていない種・景色の種は撮れない
      const def = rt.def;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || a.taken) continue;
        if (def.behavior === 'buried' && a.retract > 0.5) continue;
        _v2.copy(a.p).sub(cp);
        const dist = _v2.length();
        if (dist > 60 || _v2.dot(fwd) <= 0 || this.farThinned(rt, a, dist)) continue;
        // inside the photo crop?
        ndc.copy(a.p).project(cam);
        if (Math.abs(ndc.x) > o.cropX || Math.abs(ndc.y) > o.cropY) continue;
        // how big is it in the frame?
        const span = a.s * (def.kind === 'jelly' || def.kind === 'inv' ? 1.0 : 0.8);
        // macro lens magnifies small subjects; wide lens fits big animals from farther away
        const frac = ((2 * Math.atan(span / 2 / Math.max(dist, 0.05))) / fovV) * (o.macro && def.size < 0.2 ? 1.7 : 1);
        if (frac < (def.behavior === 'buried' ? BURY_FIX.minFrac : 0.025)) continue;
        const clear = o.clear * (o.wide && def.size >= 1 ? 1.35 : 1);
        if (dist > clear * PHOTO_VIS.fogCut) continue; // haze has eaten it: not a candidate
        let reason: PhotoTarget['reason'] = 'ok';
        if (frac < PHOTO_SMALL) reason = 'small'; // 小さい生き物は以前より遠く（約 1.5 倍）から撮れる。0.06 未満の写真は評価 C 止まり（photoScore.ts の PHOTO.farFrac）
        if (dist > clear) reason = 'murky';
        if (o.dark) {
          const glows = !!def.mat?.glow;
          const inBeam = o.lightOn && _v2.angleTo(fwd) < 0.5 * (o.beam ?? 1) && dist < 14 * (o.beam ?? 1);
          if (!inBeam && !(glows && dist < 9)) {
            if (dist > PHOTO_VIS.darkSeen) continue; // too dark to see at all
            reason = 'dark'; // close enough that its shadow shows: "too dark, use the light"
          }
        }
        const centred = 1 - Math.min(1, Math.hypot(ndc.x / o.cropX, ndc.y / o.cropY));
        let side = 1;
        if (def.kind === 'fish' || def.kind === 'turtle') {
          const f = _v3.set(0, 0, 1).applyQuaternion(a.q);
          const c = Math.abs(f.dot(_v2) / Math.max(dist, 1e-3));
          side = Math.sqrt(Math.max(0, 1 - c * c));
        }
        const score = (reason === 'ok' ? 3 : 0) + Math.min(frac, 0.5) * 4 + centred + (def.rarity - 1) * 0.1;
        cands.push({ rt, a, dist, angle: _v2.angleTo(fwd), reason, frac, centred: Math.max(0, centred), side, clear, score });
      }
    }
    if (!cands.length) return null;
    // Stage 2: the expensive checks (body-in-frame share, occlusion by terrain and solids)
    // run on the best few candidates only.
    cands.sort((x, y) => y.score - x.score);
    let fallback: PhotoTarget | null = null;
    for (const c of cands.slice(0, PHOTO_VIS.occTests)) {
      const { rt, a } = c;
      const def = rt.def;
      // framing: sample the body outline and count how much of it is inside the crop
      const ax = _v3.set(0, 0, 1).applyQuaternion(a.q);
      const half = a.s * 0.5;
      const up = def.kind === 'fish' ? a.s * 0.18 : a.s * 0.3;
      let inside = 0, total = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (let k = -2; k <= 2; k++) {
        for (const h of k === 0 ? [-1, 0, 1] : [0]) {
          ndc.copy(a.p).addScaledVector(ax, (half * k) / 2);
          ndc.y += up * h;
          ndc.project(cam);
          total++;
          x0 = Math.min(x0, ndc.x); x1 = Math.max(x1, ndc.x); y0 = Math.min(y0, ndc.y); y1 = Math.max(y1, ndc.y);
          if (Math.abs(ndc.x) <= o.cropX && Math.abs(ndc.y) <= o.cropY && ndc.z < 1) inside++;
        }
      }
      const fit = inside / total;
      if (fit < PHOTO_VIS.minFit) continue; // the body is barely in the frame: not a candidate
      const fill = Math.max((x1 - x0) / (2 * o.cropX), (y1 - y0) / (2 * o.cropY));
      // (130): the outline's span shrinks in proportion to distance. If it still overflows the crop at the
      // sharp distance for this subject (c.clear, lens included), no framing at a usable distance can hold
      // the whole body — the subject is exempt from cut-off deductions (see evaluateShot).
      const tooBig = fill * (c.dist / Math.max(c.clear, 0.05)) > 1;
      // occlusion at head / middle / tail: fully covered means unseen; partly means "hidden"
      let blocked = 0;
      for (const s of [-0.4, 0, 0.4]) {
        _v2.copy(a.p).addScaledVector(ax, a.s * s);
        if (this.occluded(cp, _v2, a.s * 0.3 + 0.25)) blocked++;
      }
      if (blocked === 3) continue;
      let reason = c.reason;
      if (blocked > 0 && reason === 'ok') reason = 'hidden';
      const t: PhotoTarget = { rt, agent: a, dist: c.dist, angle: c.angle, inRange: reason === 'ok', reason, frac: c.frac, centred: c.centred, fit, fill, tooBig, side: c.side, danger: !!a.aggro && (a.mode === 1 || a.mode === 2), clear: c.clear };
      if (t.inRange) return t;
      fallback ??= t;
    }
    return fallback;
  }

  /** Spearfishing: the creature nearest the aim line within reach (any kind; the caller decides what may be taken). */
  findSpearTarget(cam: THREE.PerspectiveCamera, reach: number, maxAng = 0.3): { rt: SpeciesRuntime; agent: Agent; dist: number; ang: number; speed: number } | null {
    const fwd = _v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const cp = cam.position;
    let best: { rt: SpeciesRuntime; agent: Agent; dist: number; ang: number; speed: number } | null = null;
    let bestScore = Infinity;
    for (const rt of this.list) {
      if (!rt.active || !rt.mesh) continue;
      const def = rt.def;
      if (def.kind !== 'fish' && def.kind !== 'squid' && def.kind !== 'octopus' && def.kind !== 'turtle' && !(def.kind === 'ray' && def.ray?.flounder)) continue;
      if (this.stage.has(def.id)) continue;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || a.taken) continue;
        _v2.copy(a.p).sub(cp);
        const dist = Math.max(0, _v2.length() - a.s * 0.3);
        if (dist > reach * 2) continue;
        const ang = _v2.angleTo(fwd);
        if (ang > maxAng + Math.atan2(a.s * 0.4, Math.max(dist, 0.2))) continue;
        const score = ang * 4 + dist / reach;
        if (score < bestScore && !this.occluded(cp, a.p)) {
          bestScore = score;
          best = { rt, agent: a, dist, ang: Math.max(0, ang - Math.atan2(a.s * 0.3, Math.max(dist, 0.2))), speed: a.v.length() / (def.speed * 1.6 + 0.3) };
        }
      }
    }
    return best;
  }

  /** The speared individual leaves the scene; its school bolts. */
  take(rt: SpeciesRuntime, a: Agent, from: THREE.Vector3): void {
    a.taken = true;
    for (const b of rt.agents) {
      if (b === a || b.taken || b.p.distanceTo(a.p) > 12) continue;
      _v.copy(b.p).sub(from).setY(0).normalize().multiplyScalar(3);
      b.v.add(_v);
      b.alarm = 3;
    }
  }

  /** F3-7 (72)：前方 reach m 以内の図鑑のウニ（`def.urchin` つき）で一番近い個体。ウニ漁の間だけ Game が呼ぶ */
  urchinTarget(player: THREE.Vector3, fwd: THREE.Vector3, reach: number, ok?: (a: Agent) => boolean): { rt: SpeciesRuntime; agent: Agent } | null {
    let best: { rt: SpeciesRuntime; agent: Agent } | null = null, bd = Infinity;
    for (const rt of this.list) {
      if (!rt.def.urchin) continue;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || a.taken) continue;
        _v.copy(a.p).sub(player);
        const d = _v.length();
        if (d > reach || d >= bd || _v.normalize().dot(fwd) < 0.55) continue;
        if (ok && !ok(a)) continue;
        bd = d; best = { rt, agent: a };
      }
    }
    return best;
  }

  /** F3-7 (72)：はがした図鑑のウニはそのダイブの間だけ消える（`taken` は次のダイブの `reset` で戻る）。群れは逃げない */
  pluck(a: Agent): void { a.taken = true; }

  /** Phase 11: a spear thrust drove off a charging aggro animal — it retreats at once and stays calm for `cooldown` s. */
  repel(a: Agent, cooldown: number): void {
    a.mode = 3;
    a.modeT = 6;
    a.repelT = cooldown;
  }

  /** A missed thrust: the fish darts away. */
  startle(a: Agent, from: THREE.Vector3): void {
    const scare = (b: Agent, dur: number): void => {
      _v.copy(b.p).sub(from).setY(0.15).normalize();
      b.dash = (b.dash ?? new THREE.Vector3()).copy(_v);
      b.dashT = dur;
      b.v.addScaledVector(_v, 4);
      b.alarm = 3;
    };
    scare(a, 2.4);
    // まわりの仲間も驚いて散る
    for (const rt of this.list) for (const b of rt.agents) if (b !== a && !b.taken && b.p.distanceToSquared(a.p) < 36) scare(b, 1.4);
  }

  /** Blood in the water: some roaming sharks nearby come to circle the diver. Returns how many. */
  bloodIn(p: THREE.Vector3, range: number, chance: number): number {
    let n = 0;
    for (const rt of this.list) {
      const carry = !rt.def.aggro && this.carryOn(rt.def); // A-1 (106)：運搬中の攻撃を持つサメも血の匂いに寄る（上限 2 頭）
      const ag = rt.def.aggro ?? (carry ? rt.def.carryAggro : undefined);
      if (!rt.active || !ag || ag.kind !== 'shark') continue;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || a.taken || a.repelT || a.p.distanceTo(p) > range || Math.random() > chance) continue;
        if (carry && !a.mode && this.carryBusy >= CARRY_SHARK.maxAtOnce) continue;
        if (carry) a.cAggro = true; else a.aggro = true;
        if (!a.mode) { a.mode = 1; a.modeT = 6 + Math.random() * 5; n++; if (carry) this.carryBusy++; this.events.push({ type: 'warn', def: rt.def, p: a.p.clone(), carry: carry || undefined }); }
      }
    }
    return n;
  }

  /** Dusk turned to night during a dive: nocturnal species come out around the diver. */
  nightFall(player: THREE.Vector3): void {
    this.night = true;
    if (this.only) return; // デバッグ：選んだ種だけ。夜の入れ替わりは使わない
    for (const rt of this.list) {
      if (rt.def.when !== 'night') {
        // daytime species go to sleep: some groups vanish (keep one of the common ones)
        const gate = this.nightGate(rt.def);
        if (gate < 1) {
          for (const g of rt.groups) if (!g.absent && Math.random() > gate) g.absent = true;
          if (rt.def.rarity === 1 && rt.groups.every((g) => g.absent)) rt.groups[0].absent = false;
        } else if (rt.def.aggro?.kind === 'light') {
          const mv = this.canRelocate(rt.def);
          rt.groups.forEach((g, gi) => { if (g.absent) { g.absent = false; if (mv) this.relocate(rt, gi, player, 4); } });
        }
        continue;
      }
      const movable = this.canRelocate(rt.def);
      rt.groups.forEach((g, gi) => {
        g.absent = !this.rosterAllows(rt.def) || Math.random() > this.presence(rt.def);
        if (!g.absent && movable) this.relocate(rt, gi, player, 4);
      });
    }
    for (const rt of this.list) for (const g of rt.groups) if (!g.absent && this.gated(rt.def, g)) g.absent = true;
  }

  /** The diver bumps into large animals instead of swimming through them (capsule along the body). */
  collideBig(p: THREE.Vector3, rad: number, vel?: THREE.Vector3): void {
    const fwd = new THREE.Vector3();
    for (const rt of this.list) {
      const def = rt.def;
      if (!rt.active || def.size < 0.9 || def.kind === 'jelly' || def.kind === 'none') continue;
      for (let ai = 0; ai < rt.agents.length; ai++) {
        const a = rt.agents[ai];
        if (rt.groups[a.g].absent || a.taken) continue;
        if (ai === 0 && this.companion?.id === def.id) continue; // the rescued animal does not shove the diver
        if (def.approach && rt.groups[a.g].cur === 1) continue; // (107) 寄ってきている間は体で押さない
        const reach = a.s * 0.7 + rad + 1;
        if (Math.abs(a.p.x - p.x) > reach || Math.abs(a.p.z - p.z) > reach || Math.abs(a.p.y - p.y) > reach) continue;
        fwd.set(0, 0, 1).applyQuaternion(a.q);
        let half = a.s * 0.38, cr = a.s * 0.1;
        if (def.kind === 'fish' && def.fish) cr = Math.max(0.08, (a.s * def.fish.H) / 2);
        if (def.kind === 'ray') { half = a.s * 0.2; cr = a.s * (def.ray?.manta ? 0.35 : 0.3); }
        if (def.kind === 'turtle') { half = a.s * 0.2; cr = a.s * 0.3; }
        if (def.kind === 'squid') { half = a.s * 0.25; cr = a.s * 0.1; }
        resolveCapsule(p, rad, a.p.x - fwd.x * half, a.p.y - fwd.y * half, a.p.z - fwd.z * half, a.p.x + fwd.x * half, a.p.y + fwd.y * half, a.p.z + fwd.z * half, cr, vel);
      }
    }
  }

  /** Terrain or a solid (rock, coral head, wreck) between camera and subject? */
  private occluded(from: THREE.Vector3, to: THREE.Vector3, skip = 0.3): boolean {
    // Inside the cave the heightfield is the seabed above the roof, so it must not
    // count as an obstacle between two points that are both under the roof —
    // otherwise nothing in the cave can ever be targeted (pre-Phase-4, occlusion
    // only softened the reason to "hidden"; Phase 4 made it an exclusion).
    const roof = caveRoofAt((from.x + to.x) / 2, (from.z + to.z) / 2);
    const inCave = roof !== null && from.y < roof && to.y < roof;
    if (!inCave) {
      const n = 10;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
        if (heightFast(x, z) > y + 0.15) return true;
      }
    }
    return segmentBlocked(from, to, skip);
  }

  nearestOf(id: string, from: THREE.Vector3): number {
    const rt = this.list.find((r) => r.def.id === id);
    if (!rt) return Infinity;
    let d = Infinity;
    for (const a of rt.agents) d = Math.min(d, a.p.distanceTo(from));
    return d;
  }

  /** Individuals drawn per level of detail (§1.3), for the diagnostics readout. */
  lodCounts(): { l0: number; l1: number; l2: number } {
    let l0 = 0, l1 = 0;
    for (const rt of this.list) {
      if (rt.mesh?.visible) l0 += rt.mesh.count;
      if (rt.mesh1?.visible) l1 += rt.mesh1.count;
    }
    return { l0, l1, l2: this.imp.mesh.visible ? this.imp.mesh.count : 0 };
  }

  stats() {
    let instances = 0;
    let active = 0;
    for (const rt of this.list) {
      instances += rt.agents.length;
      if (rt.active) active++;
    }
    return { species: this.list.length, instances, active };
  }
}
