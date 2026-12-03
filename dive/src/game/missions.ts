import * as THREE from 'three';
import { chestModel } from './gearModels';
import { PROP_VIEW } from './render';
import { buildUrchin } from '../life/models';
import type { SpeciesDef } from '../life/species';
import type { ZoneId } from '../world/layout';
import { surfaceAt, surfaceFootAt, surfaceRestAt } from '../world/surface';

/**
 * Occasional in-dive requests (mini-games). At most a couple per dive, never a penalty for ignoring or
 * failing one: they are a burst of tension ("ギュッと") with a clear payoff ("パッと").
 * All tuning lives in MISSION.
 * (126)：依頼に時間制限はない（時間切れで失敗にはならない）。進捗・状態の表示（近づいている／円の中に
 * いるかどうか）も出さない——現場に着いたことは (125) の依頼者の吹き出しで伝わる。出すのは目的と、
 * 集めた数などの目的の進み具合だけ。
 * (136)：ウニ漁だけは制限時間を復活させた（ユーザーの指示「今まで通りあってよい」）。秒数・減り方・
 * 時間切れの挙動・表示の形は (126) 以前のとおり。ほかの依頼には制限時間はないまま。
 */
export const MISSION = {
  /** 【最初の依頼までの潜水時間】s */
  firstAfter: 40,
  /** 【依頼の最短間隔】s */
  gap: 120,
  /** 【1ダイブの依頼上限】 */
  maxPerDive: 1,
  /** 【発生判定の間隔】s and 【発生確率】per check */
  checkEvery: 10,
  chance: 0.3,
  /** 【ウニ漁】points needed (ムラサキウニ 1, アカウニ 2), bonus yen per high-grade アカウニ */
  urchin: {
    need: 8, reward: 1500, coldReward: 2200, akaBonus: 400,
    /** 【制限時間】s。(136)：(126) で全廃した制限時間をウニ漁だけ復活。値は (126) 以前と同じ 150。円の中にいる間だけ減り、時間切れで失敗扱い（また挑戦できる） */
    time: 150,
    /** 【夜の報酬】F7 (29)：夜に潜るウニ漁の報酬の倍率（昼 ¥1,500 → 夜 ¥2,250、冷たい海 ¥3,300）。掲示板のウニ漁も潜水中の達成時に同じ倍率 */
    nightMult: 1.5,
    /** 【群れ】F7 (35)：岩の割れ目に 3〜6 個ずつ。中心は依頼の場所（潜る位置の 6m 前）から radius m 以内、群れの広がり spread m（個体は潜る位置から 20m 以内に収まる）。
        45 個を 1 群れ 6 個までで置くと 8 か所になる（7 か所では最大 42）。群れの中のガンガゼ・ラッパウニは maxSpiny 個まで */
    cluster: { count: 8, min: 3, max: 6, radius: 10.5, spread: 1.5, gap: 5.5, maxSpiny: 2 },
    /** 【見つけやすさ】近づいたウニの縁の光（昼 glow m・夜 glowNight m、最大の強さ glowMax）と、群れの周りの白い食み跡（半径 scarR m） */
    glow: 6, glowNight: 4, glowMax: 0.55, scarR: 2.6,
  },
  trash: { spawn: 8, need: 6, reward: 1200 },
  photo: { rewardMult: 4, minGrade: ['S', 'A', 'B'] },
  lost: { reward: 2500, radius: 22 },
  treasure: { reward: 4500, radius: 30 },
  /** 【ウミガメ救出】Phase 3: rarer (after 60 s, 5 % per check, never two dives in a row); tap within reach to cut the net (cutTime s of knife strokes) */
  rescue: { reward: 3500, radius: 28, after: 60, chance: 0.05, restDives: 1, reach: 2.4, cutTime: 1.8, strokes: 3 },
  /** 【生き物調査】different species, grade B or better */
  survey: { need: 3, reward: 2200 },
  /** 【標識の読み取り】keep a large animal in the viewfinder within this distance for this long */
  tag: { dist: 4, hold: 2, reward: 3000, minSize: 0.8 },
  /** 【依頼の返事を待つ時間】s: ignoring an offer simply lets it lapse */
  offerTime: 15,
  /** 【銛ではがす】F7 (36)：銛（持ち替えボタン）で突く回数と届く距離 (m) */
  pry: { hits: 3, reach: 1.8 },
  /** 【拾える距離】m */
  pickR: 1.15,
  /** 【マップの範囲の円】radius (m) of the area drawn for one hidden target; the target is somewhere inside, never at the centre */
  area: { r: 18, offset: 0.7 },
};

/**
 * Four urchins on the same rocks. Two are eaten (the purple is the everyday one, the red-brown one is the
 * prized grade and only a little shorter-spined and warmer in colour); two must not be touched.
 */
export const URCHINS = [
  { id: 'murasaki', name: 'ムラサキウニ', edible: true, pts: 1, n: 24, geo: { spine: 0.62, n: 90, thin: 0.03 }, color: 0x2a1832, emissive: 0x12061a, scale: 0.16, sting: 0, text: '' },
  { id: 'aka', name: 'アカウニ', edible: true, pts: 2, n: 10, geo: { spine: 0.46, n: 110, thin: 0.03 }, color: 0x4e2422, emissive: 0x1a0806, scale: 0.17, sting: 0, text: '' },
  { id: 'gangaze', name: 'ガンガゼ', edible: false, pts: 0, n: 6, geo: { spine: 1.7, n: 70, thin: 0.016 }, color: 0x141018, emissive: 0x06040a, scale: 0.15, sting: 10, text: 'ガンガゼの長いトゲが刺さった！ 痛い…（エア -10）' },
  { id: 'rappa', name: 'ラッパウニ', edible: false, pts: 0, n: 5, geo: { spine: 0.2, n: 170, thin: 0.045 }, color: 0xc8a0ac, emissive: 0x2a1418, scale: 0.17, sting: 14, text: 'ラッパウニの毒でしびれる！（エア -14）' },
] as const;

/** F8 (22)：依頼の表示（#mission）に出すウミガメのアイコン */
const TURTLE_ICON = '<svg class="ms-turtle" viewBox="0 0 32 24" aria-hidden="true"><ellipse cx="15" cy="12" rx="9" ry="7" fill="#5a9a4a" stroke="#d8f0b8" stroke-width="1.4"/><path d="M9 8l6 4-6 4M15 5v14M21 8l-6 4 6 4" fill="none" stroke="#d8f0b8" stroke-width="1" opacity=".7"/><circle cx="27" cy="12" r="3.2" fill="#8ac070"/><circle cx="28" cy="11" r=".7" fill="#12301a"/><path d="M8 5l-4-3M8 19l-4 3M20 5l3-3M20 19l3 3" stroke="#8ac070" stroke-width="2.4" stroke-linecap="round"/></svg>';

export type Kind = 'urchin' | 'trash' | 'photo' | 'lost' | 'treasure' | 'rescue' | 'survey' | 'tag';

export type MissionCtx = {
  dt: number;
  time: number;
  diveTime: number;
  player: THREE.Vector3;
  forward: THREE.Vector3;
  zone: ZoneId;
  /** F7 (29)：夜の海か（ウニ漁の報酬と見つけやすさが変わる） */
  night?: boolean;
  /** F6：海図のないゲートの内側（依頼の置き場所にしてはいけない所） */
  blocked?: (x: number, z: number) => boolean;
  /** a species with an individual within ~25 m, for photo requests */
  nearbySpecies: () => SpeciesDef | null;
  toast: (text: string, kind?: '' | 'warn' | 'danger', dur?: number) => void;
  /** (127)：達成の知らせをゲーム側が保留したいときに呼ぶ。true が返ったら toast は呼ばない（吹き出しが閉じてからゲーム側が出す） */
  holdToast?: (text: string) => boolean;
  chime: (big: boolean) => void;
  reward: (yen: number, label: string) => void;
  /** touched something that stings: lose air, shake */
  sting: (bar: number, text: string) => void;
  /** a large animal near the diver (for tag reading) */
  nearbyBig: () => SpeciesDef | null;
  /** what the viewfinder is on right now */
  aim: () => { id: string; dist: number } | null;
  /** pose a creature in place (the netted turtle), or release it */
  stage: (id: string, pose: { p: THREE.Vector3; yaw: number; pitch: number } | null) => void;
  /** the rescued animal frees itself and swims with the diver for the rest of the dive */
  companion: (id: string, from: THREE.Vector3) => void;
  /** F8 (22)：ウミガメが見つかったとき、潜水を止めて［助ける］［今はやめる］を聞く（true＝助ける）。なければ今までどおり自動で始まる */
  askRescue?: () => Promise<boolean>;
  /** (136)：ウニ漁の初回チュートリアルを行う潜水か（ゲーム側がセーブの実施済みフラグを見て入れる）。true なら開始時にムラサキウニを 1 個、目の前へ移す */
  urchinTutorial?: boolean;
  /** (136)：制限時間を止める（ウニ漁のチュートリアル中）。true の間はウニ漁の残り時間が減らない */
  freezeTime?: boolean;
  // (114)：ウミガメ救助の操作チュートリアル（旧 rescueTip）は廃止した。潜水中には操作説明を出さない
};

type Active = { kind: Kind; need: number; got: number; reward: number; aka?: number; hold?: number; seen?: Set<string>; title: string; target?: SpeciesDef; spot?: THREE.Vector3; area?: Area; inside?: boolean; cut?: number; hintAt?: number; /** (136)：ウニ漁だけが持つ制限時間（残り t／全体 time、秒） */ t?: number; time?: number };
/** a circle (world m) drawn on the map: the goal is somewhere inside it */
export type Area = { x: number; z: number; r: number };

export class Missions {
  readonly group = new THREE.Group();
  active: Active | null = null;
  /** called when a request or happening is finished (ok) or given up (dive over) */
  onEnd: ((kind: string, ok: boolean) => void) | null = null;
  /** where a request taken on land takes place */
  private startAt: THREE.Vector3 | null = null;

  /**
   * Begin a request at its place (the diver has just arrived there).
   * Returns whether a mission actually started: start() can decline (e.g. a tag request whose
   * species cannot be resolved), and the caller must not treat the request as running then (143).
   */
  begin(kind: Kind, c: MissionCtx, at: THREE.Vector3, sp?: SpeciesDef, reward?: number): boolean {
    if (this.active) return false;
    this.startAt = at.clone();
    this.start(c, kind, sp, true);
    this.startAt = null;
    const act = this.active as Active | null;
    if (act && reward) { act.reward = kind === 'urchin' && c.night ? Math.round(reward * MISSION.urchin.nightMult) : reward; this.renderHud(); }
    return !!act;
  }

  /** called when a staged animal must be let go (mission ended) */
  onRelease: (() => void) | null = null;
  /** test hook: start this kind at the next update */
  force: Kind | null = null;
  /** A request waiting for the player's yes/no. Nothing starts until they accept. */
  offer: { kind: Kind; t: number; sp?: SpeciesDef } | null = null;
  private answer: 'yes' | 'no' | null = null;
  /** test hook: make the next update propose a request */
  forceOffer = false;
  private count = 0;
  /** dives since the last netted turtle (Phase 3: never two in a row) */
  private restDives = 99;
  private rescuedThisDive = false;
  /** F8 (22)：ウミガメの［助ける］［今はやめる］を聞いている間（asking）／答え（yes・no）／このダイブでは断った */
  private rescueAsk: 'none' | 'asking' | 'yes' | 'no' = 'none';
  private rescueDeclined = false;
  /** test hook (F8)：次の更新でウミガメの［助ける］［今はやめる］を出す */
  forceRescueAsk = false;
  private lastEnd = -1e9;
  private nextCheck = 0;
  private items: THREE.Vector3[] = [];
  private taken: boolean[] = [];
  private urchinMeshes: THREE.InstancedMesh[] = [];
  /** F7 (35)：近づいたウニの縁の光（裏面の少し大きい殻を加算合成。個体ごとの instanceColor が強さ）、群れの周りの白い食み跡、群れの中心 */
  private rimMeshes: THREE.InstancedMesh[] = [];
  private scarMesh: THREE.Mesh | null = null;
  private scarTex: THREE.CanvasTexture | null = null;
  private glowR: number = MISSION.urchin.glow;
  private glowT = 0;
  /** 群れの中心（テストと食み跡用） */
  clusters: { x: number; z: number; n: number }[] = [];
  /** (136)：ウニ漁チュートリアル用に目の前へ移したムラサキウニの items の番号（なければ -1） */
  tutIdx = -1;

  /** (136)：チュートリアル用のウニをはがし終えたか */
  tutTaken(): boolean { return this.tutIdx >= 0 && !!this.taken[this.tutIdx]; }

  /** (136)：ムラサキウニを 1 個だけ、プレイヤーの目の前（前方 2.5m の岩の上）へ移す。総数・種類の内訳・点数の数え方は変えない（移した 1 個も通常どおり銛ではがして点になる） */
  private placeTutUrchin(c: MissionCtx): void {
    const i = this.itemType.indexOf(0); // ムラサキウニ
    if (i < 0) return;
    const f = c.forward.clone().setY(0);
    if (f.lengthSq() < 0.01) f.set(0, 0, -1); else f.normalize();
    let x = c.player.x + f.x * 2.5, z = c.player.z + f.z * 2.5;
    if (c.blocked?.(x, z)) { x = c.player.x; z = c.player.z; }
    const pos = new THREE.Vector3(x, surfaceRestAt(x, z, 0.07) + 0.03, z);
    this.items[i].copy(pos);
    const m = this._m.compose(pos, this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(f.x, f.z)), new THREE.Vector3(1, 1, 1));
    this.urchinMeshes[0].setMatrixAt(this.itemSlot[i], m);
    this.urchinMeshes[0].instanceMatrix.needsUpdate = true;
    this.rimMeshes[0].setMatrixAt(this.itemSlot[i], m);
    this.rimMeshes[0].instanceMatrix.needsUpdate = true;
    this.tutIdx = i;
  }
  /** per collected item: urchin type, instance slot, sting cooldown */
  private itemType: number[] = [];
  private itemSlot: number[] = [];
  private stingT: number[] = [];
  private pried: number[] = [];
  private trashMesh: THREE.InstancedMesh;
  private camMesh: THREE.Mesh;
  private chestMesh: THREE.Mesh;
  private netMesh: THREE.LineSegments;
  /** Phase 10: the ropes that bind the turtle (one per knife stroke): each snaps at its stroke and the halves fly apart */
  private ropes = new THREE.Group();
  private ropeData: { a: THREE.Vector3; b: THREE.Vector3; m: THREE.Vector3; snapT: number; up: number; ra: THREE.Mesh; rb: THREE.Mesh }[] = [];
  private _m = new THREE.Matrix4();
  private _col = new THREE.Color();
  private _q = new THREE.Quaternion();
  private el = {
    root: document.getElementById('mission')!,
    title: document.getElementById('ms-title')!,
    prog: document.getElementById('ms-prog')!,
    bar: document.getElementById('ms-bar-fill')!,
    ask: document.getElementById('ms-ask')!,
  };

  constructor() {
    for (const id of ['ms-yes', 'ms-no']) for (const ev of ['pointerdown', 'touchstart']) document.getElementById(id)!.addEventListener(ev, (e) => e.stopPropagation());
    document.getElementById('ms-yes')!.addEventListener('click', (e) => { e.stopPropagation(); this.answer = 'yes'; });
    document.getElementById('ms-no')!.addEventListener('click', (e) => { e.stopPropagation(); this.answer = 'no'; });
    for (const u of URCHINS) {
      const ug = buildUrchin({ ...u.geo });
      ug.scale(u.scale, u.scale, u.scale);
      const m = new THREE.InstancedMesh(ug, new THREE.MeshStandardMaterial({ color: u.color, roughness: u.id === 'rappa' ? 0.8 : 0.5, emissive: u.emissive }), u.n);
      this.urchinMeshes.push(m);
      const hg = buildUrchin({ ...u.geo });
      hg.scale(u.scale * 1.28, u.scale * 1.28, u.scale * 1.28);
      const rm = new THREE.InstancedMesh(hg, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), u.n);
      for (let i = 0; i < u.n; i++) rm.setColorAt(i, new THREE.Color(0, 0, 0));
      this.rimMeshes.push(rm);
    }
    // litter: a crumpled plastic bottle shape
    const tg = new THREE.CylinderGeometry(0.07, 0.08, 0.36, 8, 3);
    const tp = tg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) tp.setX(i, tp.getX(i) * (1 + 0.35 * Math.sin(tp.getY(i) * 30 + i)));
    tg.computeVertexNormals();
    this.trashMesh = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0x303030, transparent: true, opacity: 0.9 }), MISSION.trash.spawn);
    for (let i = 0; i < MISSION.trash.spawn; i++) this.trashMesh.setColorAt(i, new THREE.Color().setHSL([0.55, 0.1, 0.0, 0.33][i % 4], 0.6, 0.6));
    const cg = new THREE.BoxGeometry(0.22, 0.14, 0.11);
    this.camMesh = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0xf2c400, roughness: 0.4, emissive: 0x2a2000 }));
    // treasure chest: the shared model (Phase 5: chests.ts uses the same one)
    this.chestMesh = chestModel().mesh;
    // ghost net: a tangle of torn mesh draped over a turtle
    const np: number[] = [];
    const nr = (k: number) => Math.sin(k * 12.9898) * 43758.5453 % 1;
    for (let i = 0; i < 260; i++) {
      const a1 = nr(i) * Math.PI * 2, b1 = Math.abs(nr(i + 7)) * Math.PI * 0.6;
      const a2 = a1 + (nr(i + 3) - 0.5) * 0.9, b2 = b1 + (nr(i + 5) - 0.5) * 0.6;
      const R1 = 0.75 + nr(i + 9) * 0.15, R2 = 0.75 + nr(i + 11) * 0.15;
      np.push(Math.cos(a1) * Math.sin(b1) * R1, Math.cos(b1) * R1 * 0.6, Math.sin(a1) * Math.sin(b1) * R1, Math.cos(a2) * Math.sin(b2) * R2, Math.cos(b2) * R2 * 0.6, Math.sin(a2) * Math.sin(b2) * R2);
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(np, 3));
    this.netMesh = new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0x5a8a6a, transparent: true }));
    for (const m of [this.netMesh, ...this.urchinMeshes, ...this.rimMeshes, this.trashMesh, this.camMesh, this.chestMesh]) { m.visible = false; m.frustumCulled = false; this.group.add(m); }
    // ropes: thin tan cylinders (unit length along Y), two halves per strand so the cut can open the middle
    const rg = new THREE.CylinderGeometry(0.026, 0.026, 1, 6, 1, true);
    for (let i = 0; i < MISSION.rescue.strokes; i++) {
      const mk = () => { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xc9b27a, transparent: true })); m.frustumCulled = false; this.ropes.add(m); return m; };
      this.ropeData.push({ a: new THREE.Vector3(), b: new THREE.Vector3(), m: new THREE.Vector3(), snapT: -1, up: 0, ra: mk(), rb: mk() });
    }
    this.ropes.visible = false;
    this.group.add(this.ropes);
    this.chestMesh.frustumCulled = true; // one mesh with its own bounds: it can be culled like any other
  }

  /** A new dive begins (Phase 3: a netted turtle never turns up two dives in a row). */
  newDive(): void {
    if (this.rescuedThisDive) this.restDives = 0;
    else this.restDives++;
    this.rescuedThisDive = false;
    this.rescueAsk = 'none';
    this.rescueDeclined = false;
  }

  /** Within reach of the netted turtle, before the cutting has begun: the shutter button cuts. */
  cutReady(player: THREE.Vector3): boolean {
    const a = this.active;
    return a?.kind === 'rescue' && !!a.spot && a.cut === undefined && a.got < a.need && a.spot.distanceTo(player) < MISSION.rescue.reach;
  }

  /** Tap: the knife comes out and the strokes begin (the motion runs on its own). */
  startCut(): void {
    const a = this.active;
    if (a?.kind !== 'rescue' || a.cut !== undefined) return;
    a.cut = 0;
    a.hold = 0;
  }

  /** 0..1 through the cutting motion, or null when not cutting. */
  cutProgress(): number | null {
    const a = this.active;
    return a?.kind === 'rescue' && a.cut !== undefined ? Math.min(1, a.cut / MISSION.rescue.cutTime) : null;
  }

  reset(): void {
    this.end(false, true);
    this.offer = null;
    this.answer = null;
    this.rescueAsk = 'none';
    this.count = 0;
    this.lastEnd = -1e9;
    this.nextCheck = 0;
  }

  /** Areas to show on the minimap while a request is running: a circle, with the goal somewhere inside (never a pin). */
  marks(): { x: number; z: number; rare: boolean; r: number }[] {
    const a = this.active;
    return a?.area ? [{ ...a.area, rare: true }] : [];
  }

  /** A circle around one hidden spot, its centre pushed off the spot so the circle says "around here", not "here". */
  private areaAround(p: THREE.Vector3): Area {
    const A = MISSION.area;
    const ang = Math.random() * Math.PI * 2, d = A.r * A.offset * (0.45 + 0.55 * Math.random());
    return { x: p.x + Math.cos(ang) * d, z: p.z + Math.sin(ang) * d, r: A.r };
  }

  /** The smallest-ish circle around scattered items (urchin rocks, trash patch), with a margin. */
  private areaOver(ps: THREE.Vector3[]): Area | undefined {
    if (!ps.length) return undefined;
    const x = ps.reduce((s, p) => s + p.x, 0) / ps.length, z = ps.reduce((s, p) => s + p.z, 0) / ps.length;
    const r = Math.max(10, ...ps.map((p) => Math.hypot(p.x - x, p.z - z))) + 4;
    return { x, z, r };
  }

  /** Phase 10: tie the strands from the seabed around the spot to the turtle's shell. */
  private placeRopes(spot: THREE.Vector3): void {
    const n = this.ropeData.length;
    this.ropeData.forEach((r, i) => {
      const ang = (i / n) * Math.PI * 2 + 0.6;
      r.a.set(spot.x + Math.cos(ang) * 1.5, spot.y - 0.45, spot.z + Math.sin(ang) * 1.5);
      r.b.set(spot.x + Math.cos(ang) * 0.25, spot.y + 0.3, spot.z + Math.sin(ang) * 0.25);
      r.m.lerpVectors(r.a, r.b, 0.55);
      r.snapT = -1;
      r.up = 0;
    });
    this.ropes.visible = true;
    this.drawRopes(0);
  }

  private static seg(mesh: THREE.Mesh, p: THREE.Vector3, q: THREE.Vector3, op: number): void {
    const d = new THREE.Vector3().subVectors(q, p), L = d.length();
    mesh.visible = op > 0.02 && L > 0.01;
    if (!mesh.visible) return;
    mesh.position.copy(p).addScaledVector(d, 0.5);
    mesh.scale.set(1, L, 1);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L));
    (mesh.material as THREE.MeshBasicMaterial).opacity = op;
  }

  /** Snapped halves: the turtle side springs back and up, the seabed side drops; both fade within ~0.8 s. */
  private drawRopes(dt: number): void {
    for (const r of this.ropeData) {
      if (r.snapT >= 0) r.snapT += dt;
      const t = r.snapT;
      if (t < 0) {
        Missions.seg(r.ra, r.a, r.m, 1);
        Missions.seg(r.rb, r.m, r.b, 1);
      } else {
        const k = Math.min(1, t / 0.8), ease = 1 - (1 - k) * (1 - k);
        const op = Math.max(0, 1 - k * k);
        const ma = new THREE.Vector3(r.m.x, r.m.y - ease * 0.9, r.m.z);          // seabed half sinks
        const mb = new THREE.Vector3().copy(r.m).lerp(r.b, 0.55 * ease);         // shell half recoils toward the turtle
        mb.y += ease * 0.35;
        Missions.seg(r.ra, r.a, ma, op);
        Missions.seg(r.rb, mb, r.b, op);
      }
    }
  }

  /** Ropes snapped so far (probe / test hook) and the net's current opacity. */
  cutFx(): { k: number | null; snapped: number; ropesVisible: boolean; net: number } {
    return { k: this.cutProgress(), snapped: this.ropeData.filter((r) => r.snapT >= 0).length, ropesVisible: this.ropes.visible, net: (this.netMesh.material as THREE.LineBasicMaterial).opacity };
  }

  update(c: MissionCtx): void {
    if (this.ropes.visible) { this.drawRopes(c.dt); if (!this.active && this.ropeData.every((r) => r.snapT > 1)) this.ropes.visible = false; }
    if (!this.active && this.force) { const k = this.force; this.force = null; this.offer = null; this.start(c, k); return; }
    if (!this.active && this.offer) {
      const o = this.offer;
      o.t -= c.dt;
      const ans = this.answer;
      this.answer = null;
      if (ans === 'yes') { this.offer = null; this.el.ask.classList.add('hidden'); this.start(c, o.kind, o.sp, true); return; }
      if (ans === 'no' || o.t <= 0) {
        this.offer = null;
        this.lastEnd = c.time;
        this.end(false, true);
        if (ans === 'no') c.toast('依頼を断った', '', 1.5);
        return;
      }
      this.el.bar.style.width = `${Math.max(0, (o.t / MISSION.offerTime) * 100)}%`;
      return;
    }
    if (!this.active && this.forceOffer) { this.forceOffer = false; this.propose(c); return; }
    if (!this.active) {
      this.answer = null;
      // F8 (22)：［助ける］の返事が来た → 救出が始まる。［今はやめる］ならこのダイブでは出ない
      if (this.rescueAsk === 'yes') { this.rescueAsk = 'none'; this.start(c, 'rescue'); return; }
      if (this.rescueAsk === 'no') { this.rescueAsk = 'none'; this.rescueDeclined = true; this.lastEnd = c.time; return; }
      if (this.rescueAsk === 'asking') return;
      if (this.forceRescueAsk && c.askRescue) {
        this.forceRescueAsk = false;
        this.rescueAsk = 'asking';
        void c.askRescue().then((ok) => { this.rescueAsk = ok ? 'yes' : 'no'; });
        return;
      }
      this.nextCheck -= c.dt;
      if (this.count >= MISSION.maxPerDive || c.diveTime < Math.max(MISSION.firstAfter, MISSION.rescue.after) || c.time - this.lastEnd < MISSION.gap || this.nextCheck > 0) return;
      this.nextCheck = MISSION.checkEvery;
      // only happenings start by themselves at sea (requests are taken on land); Phase 3: rarer, never two dives in a row
      if (this.restDives < MISSION.rescue.restDives || this.rescueDeclined) return;
      if (Math.random() < MISSION.rescue.chance && (c.zone === 'lagoon' || c.zone === 'reef' || c.zone === 'rocky')) {
        if (!c.askRescue) { this.start(c, 'rescue'); return; }
        this.rescueAsk = 'asking';
        void c.askRescue().then((ok) => { this.rescueAsk = ok ? 'yes' : 'no'; });
      }
      return;
    }
    const a = this.active;
    if (a.kind === 'urchin') this.updateGlow(c);
    // (125) の現場の吹き出しの判定に使う（円の中かどうか）
    a.inside = !a.area || Math.hypot(c.player.x - a.area.x, c.player.z - a.area.z) <= a.area.r;
    // (136)：ウニ漁だけ制限時間を復活。(126) 以前と同じく、円の中にいる間だけ減る。チュートリアル中（freezeTime）は止める
    if (a.kind === 'urchin' && a.t !== undefined && a.inside && !c.freezeTime) a.t -= c.dt;
    // collect by swimming close
    if (a.kind === 'urchin' || a.kind === 'trash') {
      for (let i = 0; i < this.items.length; i++) {
        if (this.taken[i]) continue;
        const p = this.items[i];
        if (a.kind === 'trash') { p.y += Math.sin(c.time * 0.8 + i) * 0.002; }
        if (a.kind === 'urchin') {
          this.stingT[i] = Math.max(0, (this.stingT[i] ?? 0) - c.dt);
          const u = URCHINS[this.itemType[i]];
          // swimming into a spiny one hurts; edible ones are taken with the spear (see pry)
          if (!u.edible && p.distanceTo(c.player) < 0.7 + u.geo.spine * u.scale && this.stingT[i] <= 0) { this.stingT[i] = 3; c.sting(u.sting, u.text); }
          continue;
        }
        if (p.distanceTo(c.player) < MISSION.pickR) {
          this.taken[i] = true;
          a.got++;
          this.trashMesh.setMatrixAt(i, this._m.makeScale(0, 0, 0));
          this.trashMesh.instanceMatrix.needsUpdate = true;
          c.chime(false);
        }
      }
      if (a.kind === 'trash') this.writeTrash(c.time);
    }
    if ((a.kind === 'lost' || a.kind === 'treasure') && a.spot) {
      // (126)：近づいている／遠いといった状態の知らせは出さない（ミニマップの円が案内になる）
      const d = a.spot.distanceTo(c.player);
      (a.kind === 'lost' ? this.camMesh : this.chestMesh).visible = d < PROP_VIEW;
      if (d < MISSION.pickR + 0.3) a.got = 1;
    }
    if (a.kind === 'rescue' && a.spot) {
      const R = MISSION.rescue;
      const d = a.spot.distanceTo(c.player);
      // (114)：初めて助けるときの操作チュートリアルは出さない。(126)：近づいている等の状態の知らせも出さない。
      // 残すのは、手の届く所まで来たときの「網を切ろう」の案内だけ（目的の進め方であって状態表示ではない）
      if (a.cut !== undefined) {
        // the knife strokes: each one tears the net open a little more, the last one sets the turtle free
        a.cut += c.dt;
        const k = Math.min(1, a.cut / R.cutTime);
        const stroke = Math.min(R.strokes, Math.floor(k * R.strokes + 0.35));
        if (stroke > (a.hold ?? 0)) { a.hold = stroke; c.chime(stroke >= R.strokes); }
        this.ropeData.forEach((r, i) => { if (r.snapT < 0 && k >= (i + 0.5) / R.strokes - 0.02) { r.snapT = 0; c.chime(false); } });
        const torn = (a.hold ?? 0) / R.strokes;
        const sc = 1 + torn * 0.9 + Math.max(0, k - 0.8) * 2;
        this.netMesh.scale.set(sc, 1 + torn * 0.4, sc);
        this.netMesh.position.y = a.spot.y + torn * 0.5;
        this.netMesh.rotation.y += c.dt * torn * 0.8;
        (this.netMesh.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - torn * 0.55 - Math.max(0, k - 0.8) * 2.2);
        if (a.cut >= R.cutTime) {
          a.got = 1;
          this.netMesh.visible = false;
          c.companion('turtle', a.spot);
        }
      } else if (d < R.reach) {
        if ((a.hintAt ?? 0) <= c.time - 5) { a.hintAt = c.time; c.toast('ボタンをタップして、ナイフで網を切ろう', 'warn', 2.5); }
      }
    }
    if (a.kind === 'tag' && a.target) {
      const aim = c.aim();
      if (aim && aim.id === a.target.id && aim.dist <= MISSION.tag.dist) {
        a.hold = (a.hold ?? 0) + c.dt;
        if (a.hold >= MISSION.tag.hold) a.got = 1;
      } else a.hold = Math.max(0, (a.hold ?? 0) - c.dt * 0.5);
    }
    this.renderHud();
    if (a.got >= a.need) {
      c.reward(a.reward, a.title);
      // (127)：掲示板の依頼の達成では、この後に onEnd → completeQuest がお礼の吹き出しを出す。知らせが吹き出しと
      // 被らないよう、ゲーム側が保留する（holdToast が true）ときはここでは出さない
      const doneText = a.kind === 'rescue' ? `ウミガメがついてくる！（このダイブの間いっしょに泳ぐ） 漁協からお礼 ¥${a.reward.toLocaleString('ja-JP')}` : `依頼達成！ ${a.title}　報酬 ¥${a.reward.toLocaleString('ja-JP')}`;
      if (!c.holdToast?.(doneText)) c.toast(doneText, '', 3.5);
      c.chime(true);
      const k = a.kind;
      this.end(true);
      this.lastEnd = c.time;
      this.onEnd?.(k, true);
    } else if (a.kind === 'urchin' && a.t !== undefined && a.t <= 0) {
      // (136)：ウニ漁の時間切れ。(126) 以前の挙動の復元：失敗扱いで終わり、また挑戦できる（ほかの依頼は (126) のまま時間切れなし）
      c.toast(`時間切れ… 「${a.title}」はまた挑戦できる`, 'warn', 3);
      const k = a.kind;
      this.end(false);
      this.lastEnd = c.time;
      this.onEnd?.(k, false);
    }
    // (126)：ウニ漁以外は時間切れはない。終われなければ潜水が終わるまで残り、次に潜ったときにまた挑戦できる
  }

  /** The urchin in front of the diver within reach of the spear, if any. */
  pryTarget(player: THREE.Vector3, fwd: THREE.Vector3): number | null {
    const a = this.active;
    if (a?.kind !== 'urchin') return null;
    let best: number | null = null, bd = Infinity;
    const v = new THREE.Vector3();
    for (let i = 0; i < this.items.length; i++) {
      if (this.taken[i]) continue;
      v.copy(this.items[i]).sub(player);
      const d = v.length();
      if (d > MISSION.pry.reach || v.normalize().dot(fwd) < 0.55) continue;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /** F3-7 (72)：ウニ漁の間（円の中）だけ、図鑑のウニも銛で突ける */
  get wildOk(): boolean { const a = this.active; return a?.kind === 'urchin' && (a.inside ?? true); }

  /** 図鑑のウニを突いた回数（個体ごと。ウニ漁が終わると捨てる） */
  private wildPried = new Map<object, number>();

  wildLeft(key: object): number { return MISSION.pry.hits - (this.wildPried.get(key) ?? 0); }

  /** F3-7 (72)：図鑑のウニを 1 回突く。はがれたら true（呼んだ側が個体を消す）。食べられない種は刺さる */
  pryWild(key: object, def: { name: string; urchin?: { edible: boolean; pts: number; sting: number; text: string } }, c: Pick<MissionCtx, 'chime' | 'toast' | 'sting'>): boolean {
    const a = this.active, u = def.urchin;
    if (a?.kind !== 'urchin' || !u) return false;
    if (!u.edible) { c.sting(u.sting, `${def.name}は銛ではがしても食べられない… ${u.text}`); return false; }
    const n = (this.wildPried.get(key) ?? 0) + 1;
    this.wildPried.set(key, n);
    if (n < MISSION.pry.hits) { c.chime(false); return false; }
    this.wildPried.delete(key);
    a.got += u.pts;
    this.renderHud();
    c.chime(u.pts >= 2);
    c.toast(u.pts >= 2 ? `高級な${def.name}がとれた！（${u.pts}点）` : `${def.name}がとれた！（${u.pts}点）`, '', 1.4);
    return true;
  }

  /** Presses left before the urchin comes off the rock. */
  pryLeft(i: number): number {
    return MISSION.pry.hits - (this.pried[i] ?? 0);
  }

  /** One thrust of the spear. Edible urchins come off after a few; the spiny ones fight back. */
  pry(i: number, c: Pick<MissionCtx, 'chime' | 'toast' | 'sting'>): void {
    const a = this.active;
    if (a?.kind !== 'urchin' || this.taken[i]) return;
    const u = URCHINS[this.itemType[i]];
    if (!u.edible) { c.sting(u.sting, `${u.name}は銛ではがしても食べられない… ${u.text}`); return; }
    this.pried[i] = (this.pried[i] ?? 0) + 1;
    if (this.pried[i] < MISSION.pry.hits) { c.chime(false); return; }
    this.taken[i] = true;
    a.got += u.pts;
    if (u.id === 'aka') { a.aka = (a.aka ?? 0) + 1; a.reward += MISSION.urchin.akaBonus; }
    const mesh = this.urchinMeshes[this.itemType[i]];
    mesh.setMatrixAt(this.itemSlot[i], this._m.makeScale(0, 0, 0));
    mesh.instanceMatrix.needsUpdate = true;
    const rim = this.rimMeshes[this.itemType[i]];
    rim.setMatrixAt(this.itemSlot[i], this._m.makeScale(0, 0, 0));
    rim.instanceMatrix.needsUpdate = true;
    c.chime(u.id === 'aka');
    c.toast(u.id === 'aka' ? '高級なアカウニがとれた！（2点）' : 'ムラサキウニがとれた！（1点）', '', 1.4);
  }

  /** Called on every in-range shot. */
  onPhoto(id: string, grade: string): void {
    const a = this.active;
    if (a?.kind === 'photo' && a.target?.id === id && MISSION.photo.minGrade.includes(grade)) a.got = 1;
    if (a?.kind === 'survey' && MISSION.photo.minGrade.includes(grade)) {
      (a.seen ??= new Set()).add(id);
      a.got = a.seen.size;
    }
  }

  /** Ask first: show what the request is and let the player accept or decline. */
  private propose(c: MissionCtx): void {
    const opts: Kind[] = ['photo'];
    if (c.zone === 'rocky' || c.zone === 'cold' || c.zone === 'kelp') opts.push('urchin', 'urchin');
    if (c.zone === 'lagoon' || c.zone === 'reef' || c.zone === 'estuary') opts.push('trash', 'trash');
    if (c.zone === 'river') opts.push('trash');
    if (c.zone === 'reef' || c.zone === 'dropoff') opts.push('lost');
    if (c.zone === 'ruins') opts.push('treasure', 'treasure', 'treasure');
    if (c.zone === 'lagoon' || c.zone === 'reef' || c.zone === 'rocky') opts.push('rescue');
    opts.push('survey');
    if (c.zone === 'dropoff' || c.zone === 'offshore' || c.zone === 'reef' || c.zone === 'kelp' || c.zone === 'cold') opts.push('tag');
    let kind = opts[Math.floor(Math.random() * opts.length)];
    if (kind === 'tag' && !c.nearbyBig()) kind = 'survey';
    let sp: SpeciesDef | undefined;
    let text: string, reward: number;
    if (kind === 'photo') {
      sp = c.nearbySpecies() ?? undefined;
      if (!sp) return;
      reward = [0, 300, 900, 2400, 8000][sp.rarity] * MISSION.photo.rewardMult;
      text = `雑誌から：${sp.name}の写真がほしい`;
    } else if (kind === 'urchin') {
      reward = c.zone === 'cold' ? MISSION.urchin.coldReward : MISSION.urchin.reward;
      text = `漁協から：食べられるウニを${MISSION.urchin.need}点ぶん獲って`;
    } else if (kind === 'trash') {
      reward = MISSION.trash.reward; text = `海のごみを${MISSION.trash.need}個拾って`;
    } else if (kind === 'treasure') {
      reward = MISSION.treasure.reward; text = '遺跡に沈んだ宝箱を探して';
    } else if (kind === 'rescue') {
      reward = MISSION.rescue.reward; text = '漁師から：網に絡まったウミガメを助けて';
    } else if (kind === 'survey') {
      reward = MISSION.survey.reward; text = `研究所から：ちがう生き物を${MISSION.survey.need}種類、B評価以上で撮って`;
    } else if (kind === 'tag' && (sp = c.nearbyBig() ?? undefined)) {
      reward = MISSION.tag.reward; text = `研究所から：${sp.name}の標識番号を読み取って`;
    } else {
      reward = MISSION.lost.reward; text = '落とした水中カメラを探して';
    }
    this.offer = { kind, t: MISSION.offerTime, sp };
    this.answer = null;
    this.count++;
    this.el.title.textContent = `依頼が来た！ ${text}`;
    // (136)：ウニ漁だけ制限時間が戻ったので、誘いの表示も (126) 以前と同じく秒数を出す（ほかの依頼は報酬だけ）
    this.el.prog.textContent = kind === 'urchin' ? `${MISSION.urchin.time}秒・報酬 ¥${reward.toLocaleString('ja-JP')}` : `報酬 ¥${reward.toLocaleString('ja-JP')}`;
    this.el.bar.style.width = '100%';
    (this.el.bar.parentElement as HTMLElement).style.visibility = '';
    this.el.ask.classList.remove('hidden');
    this.el.root.classList.remove('hidden');
    c.chime(false);
  }

  private start(c: MissionCtx, forced?: Kind, sp0?: SpeciesDef, fromOffer = false): void {
    const kind = forced ?? 'photo';
    const ahead = this.startAt ? this.startAt.clone() : c.player.clone().addScaledVector(c.forward.clone().setY(0).normalize(), 8);
    const near = this.startAt ?? c.player;
    this.items = [];
    this.taken = [];
    if (kind === 'photo') {
      const sp = sp0 ?? c.nearbySpecies();
      if (!sp) { this.end(false, true); return; }
      const base = [0, 300, 900, 2400, 8000][sp.rarity];
      this.active = { kind, need: 1, got: 0, reward: base * MISSION.photo.rewardMult, title: `雑誌の依頼：${sp.name}をB以上で撮影`, target: sp };
      c.toast(`【依頼】海洋雑誌から「${sp.name}の写真がほしい！」 B評価以上で撮ろう`, 'warn', 4.5);
    } else if (kind === 'urchin') {
      const U = MISSION.urchin;
      this.layUrchins(c, ahead, near);
      // (136)：初回チュートリアルの潜水では、ムラサキウニを 1 個だけ目の前へ移す（総数・内訳は変えない）
      this.tutIdx = -1;
      if (c.urchinTutorial) this.placeTutUrchin(c);
      const night = !!c.night;
      this.glowR = night ? U.glowNight : U.glow;
      const base = c.zone === 'cold' ? U.coldReward : U.reward;
      const reward = Math.round(base * (night ? U.nightMult : 1));
      this.active = { kind, t: U.time, time: U.time, need: U.need, got: 0, reward, aka: 0, title: 'ウニ漁（磯焼け対策）', area: this.areaOver(this.items) };
      // (136)：やり方の説明は初回チュートリアルに寄せ、開始の文は目的と制限時間だけに縮めた
      c.toast(`ウニ漁の場所に着いた。${U.time}秒で${U.need}点とれば達成${night ? '（夜は報酬×' + U.nightMult + '）' : ''}`, 'warn', 5);
    } else if (kind === 'trash') {
      const T = MISSION.trash;
      for (let i = 0; i < T.spawn; i++) {
        let x = ahead.x, z = ahead.z, g = surfaceAt(x, z);
        // the estuary's flats and the river's banks are shallow or dry: keep the rubbish in the water (Phase 9 S6)
        for (let tr = 0; tr < 30; tr++) {
          const a = Math.random() * Math.PI * 2, d = 2 + Math.random() * 12;
          x = ahead.x + Math.cos(a) * d; z = ahead.z + Math.sin(a) * d; g = surfaceAt(x, z);
          if ((c.zone !== 'estuary' && c.zone !== 'river' || g < -1.2) && !c.blocked?.(x, z)) break;
        }
        if (c.blocked?.(x, z)) { x = near.x; z = near.z; g = surfaceAt(x, z); }
        this.items.push(new THREE.Vector3(x, Math.min(-0.8, g + 0.3 + Math.random() * Math.max(0, -g - 1.5)), z));
        this.taken.push(false);
      }
      this.writeTrash(c.time);
      this.trashMesh.visible = true;
      this.active = { kind, need: T.need, got: 0, reward: T.reward, title: '海のごみ拾い', area: this.areaOver(this.items) };
      c.toast(`ごみがたまっている場所に着いた。${T.need}個拾おう（近づくと拾える）`, 'warn', 4.5);
    } else if (kind === 'rescue') {
      const T = MISSION.rescue;
      let spot: THREE.Vector3 | null = null;
      for (let k = 0; k < 30 && !spot; k++) {
        const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * T.radius;
        const x = c.player.x + Math.cos(a) * d, z = c.player.z + Math.sin(a) * d;
        const g = surfaceAt(x, z);
        if (g < -30 || g > -2 || c.blocked?.(x, z)) continue;
        spot = new THREE.Vector3(x, g + 0.55, z);
      }
      if (!spot) { this.end(false, true); return; }
      this.netMesh.position.copy(spot);
      this.netMesh.scale.set(1, 1, 1);
      this.netMesh.rotation.set(0, 0, 0);
      (this.netMesh.material as THREE.LineBasicMaterial).opacity = 1;
      this.netMesh.visible = true;
      this.placeRopes(spot);
      this.rescuedThisDive = true;
      c.stage('turtle', { p: spot.clone(), yaw: Math.random() * 6, pitch: 0.15 });
      this.active = { kind, need: 1, got: 0, reward: T.reward, title: '網に絡まったウミガメ', spot, hold: 0, area: this.areaAround(spot) };
      c.toast(`ウミガメの救出がはじまった。金色の円の中にいるウミガメを助けよう`, 'warn', 4);
    } else if (kind === 'survey') {
      const T = MISSION.survey;
      this.active = { kind, need: T.need, got: 0, reward: T.reward, title: '生き物調査', seen: new Set() };
      c.toast(`【依頼】研究所の生き物調査。ちがう種類の生き物を${T.need}種類、B評価以上で撮ろう（撮ったことのある種でもOK）`, 'warn', 4.5);
    } else if (kind === 'tag') {
      const T = MISSION.tag;
      const sp = sp0 ?? c.nearbyBig();
      if (!sp) { this.end(false, true); return; }
      // Phase 3: a circle around the place (taken on land); (126) で時間制限はなくなったが、円は (125) の現場の吹き出しとミニマップの案内に使う
      this.active = { kind, need: 1, got: 0, reward: T.reward, title: `${sp.name}の標識読み取り`, target: sp, hold: 0, area: this.startAt ? { x: near.x, z: near.z, r: 22 } : undefined };
      c.toast(`このあたりに標識のついた${sp.name}がいる。${T.dist}m以内まで近づいて、照準に${T.hold}秒収め続けて番号を読み取ろう`, 'warn', 4.5);
    } else if (kind === 'treasure') {
      const T = MISSION.treasure;
      const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 12;
      let x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
      if (c.blocked?.(x, z)) { x = near.x; z = near.z; }
      const spot = new THREE.Vector3(x, surfaceAt(x, z) + 0.2, z);
      this.chestMesh.position.copy(spot);
      this.chestMesh.rotation.set(0.15, a, 0.1);
      this.chestMesh.visible = true;
      this.active = { kind, need: 1, got: 0, reward: T.reward, title: '遺跡の宝探し', spot, area: this.areaAround(spot) };
      c.toast(`このあたりに宝箱が沈んでいるはず。探し出そう（石の陰もよく見て）`, 'warn', 4.5);
    } else {
      const L = MISSION.lost;
      const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 12;
      let x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
      if (c.blocked?.(x, z)) { x = near.x; z = near.z; }
      const spot = new THREE.Vector3(x, surfaceAt(x, z) + 0.06, z);
      this.camMesh.position.copy(spot);
      this.camMesh.rotation.set(0.3, a, 0.2);
      this.camMesh.visible = true;
      this.active = { kind, need: 1, got: 0, reward: L.reward, title: '落とし物のカメラ探し', spot, area: this.areaAround(spot) };
      c.toast(`このあたりに黄色い水中カメラが落ちているはず。見つけよう`, 'warn', 4.5);
    }
    if (!fromOffer) this.count++;
    this.el.ask.classList.add('hidden');
    this.el.root.classList.remove('hidden');
    this.renderHud();
  }

  /** F7 (35)：ウニを群れで置く。開始地点から radius m 以内の 8 か所に 3〜6 個ずつ（合計は URCHINS の数どおり）、群れの中のとげ付きは maxSpiny 個まで */
  private layUrchins(c: MissionCtx, ahead: THREE.Vector3, near: THREE.Vector3): void {
    const K = MISSION.urchin.cluster;
    this.itemType = []; this.itemSlot = []; this.stingT = []; this.pried = [];
    const centres: THREE.Vector3[] = [];
    for (let tr = 0; tr < 600 && centres.length < K.count; tr++) {
      const a = Math.random() * Math.PI * 2, d = 3 + Math.sqrt(Math.random()) * (K.radius - 3);
      const x = ahead.x + Math.cos(a) * d, z = ahead.z + Math.sin(a) * d;
      if (this.gateNear(c, x, z, K.spread + 0.3)) continue;
      const gy = surfaceFootAt(x, z);
      if (gy > -1.5 && tr < 400) continue;
      const gap = tr < 300 ? K.gap : K.gap * 0.6;
      if (centres.some((q) => Math.hypot(q.x - x, q.z - z) < gap)) continue;
      centres.push(new THREE.Vector3(x, gy, z));
    }
    // 置き場所が足りないとき（海図のないゲートの縁など）は、依頼を受けた場所の近くに詰める
    for (let k = 0; centres.length < K.count; k++) {
      const a = k * 2.4, d = k < 20 ? 1 + k * 0.7 : 0;
      const x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
      const ok = d === 0 || !this.gateNear(c, x, z, K.spread + 0.3);
      centres.push(new THREE.Vector3(ok ? x : near.x, surfaceFootAt(ok ? x : near.x, ok ? z : near.z), ok ? z : near.z));
    }
    // sizes: max each, shaved down (min 3) until the total is the number of urchins
    const total = URCHINS.reduce((s, u) => s + u.n, 0);
    const size = centres.map(() => K.max);
    let extra = size.reduce((s, v) => s + v, 0) - total;
    for (let guard = 0; extra > 0 && guard < 500; guard++) { const i = Math.floor(Math.random() * size.length); if (size[i] > K.min) { size[i]--; extra--; } }
    // which urchin goes in which slot: the spiny ones first, at most maxSpiny to a cluster
    const slots: number[][] = centres.map(() => []);
    const spiny: number[] = [], edible: number[] = [];
    URCHINS.forEach((u, ti) => { for (let k = 0; k < u.n; k++) (u.edible ? edible : spiny).push(ti); });
    const shuffle = (arr: number[]) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    const spinyIn = (i: number) => slots[i].filter((t) => !URCHINS[t].edible).length;
    for (const ti of shuffle(spiny)) {
      let open = slots.map((_, i) => i).filter((i) => slots[i].length < size[i] && spinyIn(i) < K.maxSpiny);
      if (!open.length) open = slots.map((_, i) => i).filter((i) => slots[i].length < size[i]);
      slots[open[Math.floor(Math.random() * open.length)]].push(ti);
    }
    shuffle(edible);
    slots.forEach((sl, i) => { while (sl.length < size[i] && edible.length) sl.push(edible.pop()!); });
    const slotOf: number[] = URCHINS.map(() => 0);
    this.clusters = centres.map((q, i) => ({ x: q.x, z: q.z, n: slots[i].length }));
    centres.forEach((q, ci) => {
      const here: THREE.Vector3[] = [];
      for (const ti of slots[ci]) {
        let x = q.x, z = q.z, a = 0;
        for (let tr = 0; tr < 30; tr++) {
          a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * K.spread;
          x = q.x + Math.cos(a) * d; z = q.z + Math.sin(a) * d;
          if (here.every((h) => Math.hypot(h.x - x, h.z - z) > 0.5) && !c.blocked?.(x, z)) break;
          if (tr === 29) { x = q.x; z = q.z; }
        }
        const pos = new THREE.Vector3(x, surfaceRestAt(x, z, 0.07) + 0.03, z); // F4-105 (105): 足の下の最大値（最小値だと岩にめり込んだ）
        here.push(pos);
        const k = slotOf[ti]++;
        this.pried.push(0); this.items.push(pos); this.taken.push(false); this.itemType.push(ti); this.itemSlot.push(k); this.stingT.push(0);
        const m = this._m.compose(pos, this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(1, 1, 1));
        this.urchinMeshes[ti].setMatrixAt(k, m);
        this.rimMeshes[ti].setMatrixAt(k, m);
      }
    });
    for (let ti = 0; ti < URCHINS.length; ti++) {
      this.urchinMeshes[ti].instanceMatrix.needsUpdate = true;
      this.urchinMeshes[ti].visible = true;
      this.rimMeshes[ti].instanceMatrix.needsUpdate = true;
      this.rimMeshes[ti].visible = true;
    }
    this.layScars(centres);
  }

  /** (x, z) とそのまわり（半径 r m の 8 点）に、海図のないゲートの内側が含まれるか（群れを縁にまたがせない） */
  private gateNear(c: MissionCtx, x: number, z: number, r: number): boolean {
    if (!c.blocked) return false;
    if (c.blocked(x, z)) return true;
    for (let i = 0; i < 8; i++) if (c.blocked(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r)) return true;
    return false;
  }

  /** F7 (35)：群れの周りの岩の白い食み跡（磯焼けの白い岩肌）。地面の高さに沿わせた薄い斑 */
  private layScars(centres: THREE.Vector3[]): void {
    this.clearScars();
    if (!this.scarTex) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 128;
      const g = cv.getContext('2d')!;
      let seed = 7;
      const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 26; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 42;
        const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 7 + r() * 17 * (1 - d / 70);
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(238,234,222,0.92)');
        gr.addColorStop(0.7, 'rgba(226,222,208,0.6)');
        gr.addColorStop(1, 'rgba(220,216,200,0)');
        g.fillStyle = gr;
        g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      }
      this.scarTex = new THREE.CanvasTexture(cv);
    }
    const R = MISSION.urchin.scarR, N = 9;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    centres.forEach((q, ci) => {
      const rot = (ci * 1.7) % (Math.PI * 2), cs = Math.cos(rot), sn = Math.sin(rot);
      const base = pos.length / 3;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1;
        const x = q.x + u * R, z = q.z + v * R;
        pos.push(x, surfaceFootAt(x, z) + 0.04, z);
        uv.push(0.5 + (u * cs - v * sn) * 0.5, 0.5 + (u * sn + v * cs) * 0.5);
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = base + j * (N + 1) + i, b = a + 1, c2 = a + N + 1, d = c2 + 1;
        idx.push(a, c2, b, b, c2, d);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    this.scarMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.scarTex, color: 0xf2eee0, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.scarMesh.frustumCulled = false;
    this.scarMesh.renderOrder = 1;
    this.group.add(this.scarMesh);
  }

  private clearScars(): void {
    if (!this.scarMesh) return;
    this.group.remove(this.scarMesh);
    this.scarMesh.geometry.dispose();
    (this.scarMesh.material as THREE.Material).dispose();
    this.scarMesh = null;
  }

  /** テスト用：縁の光の今の最大の強さ（0〜glowMax） */
  glowNow(): number {
    let mx = 0;
    for (const m of this.rimMeshes) if (m.instanceColor) for (let i = 0; i < m.count; i++) mx = Math.max(mx, m.instanceColor.getX(i));
    return mx;
  }

  /** F7 (35)：glowR m 以内に近づいたウニ（取れるものもとげのあるものも）に薄い縁の光。遠いほど弱く、夜は縮む */
  private updateGlow(c: MissionCtx): void {
    this.glowT -= c.dt;
    if (this.glowT > 0) return;
    this.glowT = 0.08;
    const R = this.glowR, mx = MISSION.urchin.glowMax;
    for (let i = 0; i < this.items.length; i++) {
      const rim = this.rimMeshes[this.itemType[i]];
      const d = this.taken[i] ? 1e9 : this.items[i].distanceTo(c.player);
      const k = d < R ? mx * Math.min(1, (1 - d / R) * 1.6 + 0.12) : 0;
      this._col.setRGB(k, k, k);
      rim.setColorAt(this.itemSlot[i], this._col);
      if (rim.instanceColor) rim.instanceColor.needsUpdate = true;
    }
  }

  private writeTrash(time: number): void {
    for (let i = 0; i < this.items.length; i++) {
      if (this.taken[i]) continue;
      this._q.setFromEuler(new THREE.Euler(Math.sin(time * 0.5 + i) * 0.6, i * 1.3 + time * 0.2, 1.2 + Math.cos(time * 0.4 + i) * 0.4));
      this.trashMesh.setMatrixAt(i, this._m.compose(this.items[i], this._q, new THREE.Vector3(1, 1, 1)));
    }
    this.trashMesh.instanceMatrix.needsUpdate = true;
  }

  private renderHud(): void {
    const a = this.active!;
    // F8 (22)：ウミガメの救出は、専用の表示（ウミガメのアイコン）
    this.el.root.classList.toggle('rescue', a.kind === 'rescue');
    if (a.kind === 'rescue') this.el.title.innerHTML = `${TURTLE_ICON}<span>ウミガメを助ける</span>`;
    else this.el.title.textContent = a.title;
    // (126)：残り時間と「円の中へ」のような状態表示は出さない。バーは依頼の返事待ち（offer）専用にする。
    // 出すのは目的の進み具合（集めた数・読み取りの進み）だけ
    // (136)：ウニ漁だけは制限時間の表示を (126) 以前の形に戻す（残り秒＋バー。バーは円の中だけ、文は「金色の円の中へ」）。
    // 表示の位置（CSS）は触らない
    const pct = (v: number, of: number) => `${Math.min(100, Math.round((v / of) * 100))}%`;
    const detail = a.kind === 'rescue' ? (a.cut !== undefined ? `網を切っている… ${pct(a.cut, MISSION.rescue.cutTime)}` : '')
      : a.kind === 'survey' ? `${a.got} / ${a.need}種類`
      : a.kind === 'tag' ? `読み取り ${pct(a.hold ?? 0, MISSION.tag.hold)}`
      : a.kind === 'urchin' ? `${Math.min(a.got, a.need)} / ${a.need}点${a.aka ? `（アカウニ×${a.aka}）` : ''}`
      : a.kind === 'trash' ? `${a.got} / ${a.need}個` : '';
    if (a.kind === 'urchin' && a.t !== undefined && a.time !== undefined) {
      const inside = a.inside ?? true;
      const left = inside ? `残り${Math.ceil(a.t)}秒` : '金色の円の中へ';
      (this.el.bar.parentElement as HTMLElement).style.visibility = inside ? '' : 'hidden';
      this.el.bar.style.width = `${Math.max(0, (a.t / a.time) * 100)}%`;
      this.el.prog.textContent = detail ? `${left}　${detail}` : left;
    } else {
      (this.el.bar.parentElement as HTMLElement).style.visibility = 'hidden';
      this.el.prog.textContent = detail;
    }
  }

  private end(_ok: boolean, silent = false): void {
    this.active = null;
    this.tutIdx = -1;
    this.wildPried.clear();
    this.items = [];
    this.taken = [];
    for (const m of [...this.urchinMeshes, ...this.rimMeshes]) m.visible = false;
    this.clearScars();
    this.clusters = [];
    if (this.netMesh.visible) { this.netMesh.visible = false; this.ropes.visible = false; this.onRelease?.(); }
    this.trashMesh.visible = false;
    this.camMesh.visible = false;
    this.chestMesh.visible = false;
    if (!silent || this.el.root) this.el.root.classList.add('hidden');
    this.el.ask.classList.add('hidden');
  }
}
