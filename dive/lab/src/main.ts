// BLUE DEPTHS LAB：新しい作り方（魚・水・岩・海草）の試作。サンゴ礁 1 エリアと、見本の魚 90 種だけ。
// 「泳ぐ」＝自由に泳いで見る。「観察」＝1 種を前・上・横などから見る（旧モデルと並べられる）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BODY, moveDiver, unstick } from './world/diver-move';
import { Input } from '../../src/core/input';
import { Caustics } from './water/caustics';
import { OPTICS, bindCaustics, refractedSun, underwater, WATER } from './water/optics';
import { Surface } from './water/surface';
import { Pipeline } from './render/pipeline';
import { AREAS } from './world/areas';
import type { Area } from './world/area';
import { buildSnow } from './world/snow';
import { denOf, modeOf } from './fish/swim';
import { FishGroup, loadSpecies, schoolList, schoolSize, type SpeciesEntry, type SpeciesRender } from './fish/fishes';
import SPECIES from '../species.json';
import CATALOG from '../catalog.json';
import { GLASS_LAYER, SPECIALS, type Creature, type Special } from './creatures';
import { Roamers } from './creatures/roam';
import { OFF } from './flags';
import HIDDEN from '../hidden.json';
import OK_IDS from '../ok.json';

const PLATES = 'plates/', FLORA = '../flora/', OLDFISH = '../fish/';
const q = new URLSearchParams(location.search);
const mobile = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || q.has('mobile');
const $ = (id: string) => document.getElementById(id)!;

// ---------------- 描画の準備
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.info.autoReset = false; // 計測：1 フレーム（影・本体・後処理）を合計する
renderer.shadowMap.type = mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 色の仕上げは自前（pipeline の最後）
$('view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const surfaceScene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(68, 1, 0.05, 900); // 画角は本編と同じ
cam.position.set(0, -6, -30);
const pipe = new Pipeline(renderer);
pipe.scale = 1; // 内部の解像度は画面と同じ（遅い時だけ自動で下げる）
const surface = new Surface(pipe.rtCopy.texture, pipe.fogMat.uniforms.uRes.value);
surfaceScene.add(surface.mesh);
scene.add(surface.sky);

const caustics = new Caustics();
bindCaustics(caustics);

// 光：太陽（屈折した向きから差す）と空の光
const sunRefr = refractedSun();
const sun = new THREE.DirectionalLight(0xfff3dc, 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
const sc = sun.shadow.camera as THREE.OrthographicCamera;
sc.left = sc.bottom = -22; sc.right = sc.top = 22; sc.near = 1; sc.far = 120;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
sun.layers.enable(GLASS_LAYER);
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xa8dcff, 0x4a5058, 1.1);
hemi.layers.enable(GLASS_LAYER);
scene.add(hemi);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const pr = renderer.getPixelRatio();
  pipe.setSize(w * pr, h * pr);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------- 世界
let area!: Area;
const areaHolder = new THREE.Group();
scene.add(areaHolder);
const snow = buildSnow(mobile);
const overlay = new THREE.Scene();
overlay.add(snow.points);
pipe.overlay = overlay;

// ---------------- 光と水の調整（スライダー）と、エリアの切り替え
// LIGHT は見る人が動かす倍率。エリアごとの水の見え方（AreaEnv）はその上に掛かる
const LIGHT = { sun: 1, sky: 1, exposure: 1, clarity: 1, rays: 0.25, caus: 0.5, deep: 0.3, water: 1 }; // rays：光の筋（上から差し込む光）。既定は前の版の 0.4 倍（強すぎた）。water：海の水そのものの明るさ（遠くの青）
const ENV_DEFAULT = { sigma: [WATER.sigma.x, WATER.sigma.y, WATER.sigma.z], scatter: [WATER.scatter.r, WATER.scatter.g, WATER.scatter.b], turb: 0.022 };
function applyLight() {
  const env = area?.env ?? {};
  const sg = env.sigma ?? ENV_DEFAULT.sigma, sc2 = env.scatter ?? ENV_DEFAULT.scatter;
  // 透明度：1＝そのエリアの既定。小さいほど濁る（吸収と濁りの両方を増やす）
  const k = 1 / Math.max(0.2, LIGHT.clarity);
  OPTICS.uSigma.value.set(sg[0] * k, sg[1] * k, sg[2] * k);
  OPTICS.uTurb.value = (env.turb ?? ENV_DEFAULT.turb) * k;
  pipe.fogMat.uniforms.uScatter.value.set(sc2[0] * LIGHT.water, sc2[1] * LIGHT.water, sc2[2] * LIGHT.water);
  (surface.material.uniforms.uScatter.value as THREE.Vector3).set(sc2[0] * LIGHT.water, sc2[1] * LIGHT.water, sc2[2] * LIGHT.water);
  pipe.fogMat.uniforms.uRays.value = 0.2 * LIGHT.rays;
  OPTICS.uCausticAmt.value = LIGHT.caus;
  OPTICS.uAmbFloor.value = LIGHT.deep;
  sun.intensity = 2.8 * LIGHT.sun * (env.sun ?? 1);
  hemi.intensity = 1.1 * LIGHT.sky * (env.hemi ?? 1);
  hemi.color.setHex(env.hemiColors?.[0] ?? 0xa8dcff);
  hemi.groundColor.setHex(env.hemiColors?.[1] ?? 0x4a5058);
  surface.mesh.visible = !env.noSurface;
  surface.sky.visible = !env.noSurface;
}

// ---------------- 魚
// ?only=id,id で読み込む種を絞る（確認を速くする）
const ONLY = new URLSearchParams(location.search).get('only')?.split(',');
const entries = (SPECIES as SpeciesEntry[]).filter((e) => !ONLY || ONLY.includes(e.id));
const loaded = new Map<string, SpeciesRender>();
// 全エリア分のカタログ（板データがある全種）。一覧のエリア別表示と、どの種でも観察できるようにするために使う
const catalog = CATALOG as SpeciesEntry[];
const allById = new Map<string, SpeciesEntry>();
for (const e of catalog) allById.set(e.id, e);
for (const e of entries) if (!allById.has(e.id)) allById.set(e.id, e);
// 観察で「前の種／次の種」がたどる並び（一覧で選んだエリアの並び。既定は species.json の並び）
let listContext: SpeciesEntry[] = entries;
// ?audit：全種の検査用。海に魚を放さない（観察の 1 匹だけを描く。読み込みと撮影が速い）
const AUDIT = new URLSearchParams(location.search).has('audit');
const groups: FishGroup[] = [];
// 海に放す種はエリアごと（2026-12-25。前はどのエリアでもサンゴ礁の種だった。?off=zonefish で前の版）。
// 種の少ないエリアは、実際に一緒に見られる近い海の種を足す
const EXTRA_FISH: Record<string, string[]> = { kelp: ['rocky'], ruins: ['lagoon'], bluehole: ['dropoff'] };
let areaFish: SpeciesEntry[] = entries;
function fishOf(id: string): SpeciesEntry[] {
  if (OFF.has('zonefish')) return entries;
  if (ONLY) return ONLY.map((x) => allById.get(x)!).filter(Boolean);
  const z = [...(AREA_LIST.find((a) => a.id === id)?.zones ?? []), ...(EXTRA_FISH[id] ?? [])];
  const list = id === 'reef' ? entries : catalog.filter((e) => z.includes(e.zone ?? ''));
  return list.length ? list : entries;
}
/** 今のエリアにいない種の画像と形を片付ける（スマホのメモリ） */
function dropFar() {
  const keep = new Set(areaFish.map((e) => e.id));
  for (const [id, sp] of loaded) {
    if (keep.has(id)) continue;
    loaded.delete(id);
    sp.geometry.dispose();
    for (const m of [sp.material, sp.fin?.material]) if (m) { for (const v of Object.values(m)) if (v instanceof THREE.Texture && v !== (scene.environment as unknown)) v.dispose(); m.dispose(); }
  }
}
/** 「群れ」メニューで見ている群れ。g は読み込みが済むと入る */
let watch: { id: string; g: FishGroup | null; c: THREE.Vector3; r: number; dist: number; zoom: number; scare: number } | null = null;
let loadedCount = 0;
let loadRun = 0;
async function loadAll() {
  const run = ++loadRun, entries = areaFish;
  loadedCount = entries.filter((e) => loaded.has(e.id)).length;
  const queue = entries.filter((e) => !loaded.has(e.id));
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length && run === loadRun) {
      const e = queue.splice(Math.max(0, queue.findIndex((x) => x.id === watch?.id)), 1)[0]; // 「群れ」で選んだ種を先に
      try {
        const sp = await loadSpecies(PLATES, e);
        if (run !== loadRun) return; // 読み込み中にエリアが変わった
        loaded.set(e.id, sp);
        if (!AUDIT) spawn(sp);
      } catch (err) {
        console.warn('魚の読み込みに失敗', e.id, err);
      }
      loadedCount++;
      ($('lbar') as HTMLElement).style.width = `${(loadedCount / entries.length) * 100}%`;
      $('ltext').textContent = `魚 ${loadedCount} / ${entries.length}`;
      if (loadedCount >= Math.min(12, entries.length)) $('loading').style.display = 'none';
    }
  });
  await Promise.all(workers);
}

function schoolCount(id: string) { const n = schoolSize(id); return Math.max(1, Math.round(n * (mobile && n > 3 ? 0.6 : 1))); }
function spawn(sp: SpeciesRender) {
  // 住みか：岩の近く（底の魚は岩の根元、群れは少し上）
  const e = sp.entry;
  const big = e.size > 0.9;
  let center: THREE.Vector3;
  if (isDeep(e)) {
    // 深場の魚：沖の斜面の深い所（25〜30 m）。底近くから少し上
    const h = hashStr(e.id);
    const SZ = area.half * 2;
    const x = ((h % 1000) / 1000 - 0.5) * SZ * 0.8, z = SZ * 0.36 + ((h >> 10) % 100) / 100 * SZ * 0.1;
    const fl = area.floor(x, z);
    center = new THREE.Vector3(x, fl + (big ? 3 : 0.8 + ((h >> 4) % 10) * 0.25), z);
  } else {
    const rk = area.rocks.length ? area.rocks[(hashStr(e.id) % area.rocks.length)] : { x: ((hashStr(e.id) % 1000) / 1000 - 0.5) * area.half, z: ((hashStr(e.id) >> 10) % 1000) / 1000 * area.half - area.half * 0.5, r: 2 };
    center = new THREE.Vector3(rk.x + (big ? 0 : rk.r * 1.2), 0, rk.z);
    const fl = area.floor(center.x, center.z);
    center.y = Math.min(-1.5, fl + (big ? 3.5 : 1.2 + Math.random() * 1.5));
  }
  if (!OFF.has('zonefish') && !denOf(e) && area.id !== 'reef') {
    // 出発点のまわりで、体が入る深さがあり、岩の中でない所を探す
    let best = -1e9; const s = area.start, m = area.half * 0.82 - Math.min(10, e.size);
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * 6.283, q = area.solid && area.id !== 'dropoff' ? 2 + Math.random() * 12 : 5 + e.size + Math.random() * 34;
      const x = Math.max(-m, Math.min(m, s.x + Math.sin(a) * q)), z = Math.max(-m, Math.min(m, s.z + Math.cos(a) * q)), fl = area.floor(x, z);
      const y = Math.max(area.id === 'dropoff' ? area.floor(s.x, s.z) - 12 : -1e9, Math.min(-1.3 - e.size * 0.2, fl + (big ? 1.5 + e.size * 0.5 : 0.8 + Math.random() * 2)));
      const room = Math.min(2, y - fl - e.size * 0.25, area.solid ? area.solid(x, y, z) - e.size * 0.2 : 9);
      if (room > best + 0.01) { best = room; center.set(x, y, z); }
      if (room > 0.7) break;
    }
  }
  const n = schoolCount(e.id);
  const den = denOf(e); let face = 0;
  if (den) { // 穴の種：岩のすぐ脇の床（砂の種は岩から少し離す）
    // いくつかの岩のまわりを見て、床が平らで、口の前が開けている所を選ぶ
    let best = 1e9; const h0 = hashStr(e.id);
    for (let k = 0; k < 60; k++) {
      const c = area.rocks.length ? area.rocks[(h0 + (k >> 3) * 7) % area.rocks.length] : { x: center.x, z: center.z, r: 0 };
      const a = ((h0 + k * 45) % 360) * Math.PI / 180 + (k >> 3) * 0.3, q = c.r + e.size * (den.rock ? 0.35 : 3), x = c.x + Math.sin(a) * q, z = c.z + Math.cos(a) * q, f0 = area.floor(x, z);
      let bad = Math.max(0, Math.abs(x) - area.half * 0.85, Math.abs(z) - area.half * 0.85) + (f0 > -2 ? 5 : 0);
      for (let i = -2; i <= 2; i++) for (const d of [0.4, 0.9]) bad += Math.abs(area.floor(x + Math.sin(a + i * 0.5) * d * e.size, z + Math.cos(a + i * 0.5) * d * e.size) - f0);
      if (area.rocks.some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) bad += 1;
      if (bad < best) { best = bad; face = a; center.set(x, f0, z); }
    }
  }
  const g = new FishGroup(sp, n, { center, face, radius: big ? 25 : 4 + Math.min(8, n * 0.3), floor: (x, z) => area.floor(x, z), solid: area.solid && !OFF.has('zonefish') ? (x, y, z) => area.solid!(x, y, z) : undefined, half: area.half, deep: area.id === 'dropoff' ? area.floor(area.start.x, area.start.z) - 12 : undefined, top: isDeep(e) ? center.y + 5 : -1.2 });
  groups.push(g);
  scene.add(g.mesh);
}

// 深場の魚（本来は深海や深い所にすむ種）。この実験の海は浅いので、いちばん深い斜面に置く
const DEEP = new Set(['houraieso', 'onikinme', 'demenigisu', 'hadakaiwashi', 'muneeso', 'yokoeso', 'mizuuo', 'mehikari', 'yokozunaiwashi',
  'oarfish', 'sakegashira', 'akanamada', 'akamanbou', 'anko', 'angler', 'sodara', 'noro', 'itachiuo', 'kinmedai', 'hiuchidai', 'nodoguro',
  'ubemehamata', 'ginmedai', 'medai', 'aburabouzu', 'shinkaikusauo', 'mitsukurizame', 'rabuka', 'kagurazame', 'ondenzame', 'yoroizame',
  'ginzame', 'coelacanth', 'nutaunagi', 'madara', 'kooriuo', 'hikarikinme', 'akaei2']);
function isDeep(e: SpeciesEntry) { return DEEP.has(e.id) || e.depth[0] >= 40; }
function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------------- パネルを閉じる（✕ 閉じる、または画面の何もない所をタップ）
function closePanels() { for (const id of ['panel', 'list', 'areas', 'schools']) $(id).classList.remove('show'); }
function addClose(box: HTMLElement) {
  const b = document.createElement('button');
  b.textContent = '✕ 閉じる';
  b.style.cssText = 'position:sticky;top:0;display:block;width:100%;margin:0 0 6px;z-index:2;background:rgba(40,100,130,.95)';
  b.addEventListener('click', closePanels);
  box.insertBefore(b, box.firstChild);
}
renderer.domElement.addEventListener('pointerdown', closePanels);

// ---------------- エリア
let spotIdx = -1;
let spotTimer = 0;
// 特殊体形の生き物を海に放す（?off=roam で出さない）
const roamers = new Roamers(scene, mobile);
function respawnSpecials() { const z = AREA_LIST.find((a) => a.id === area.id)?.zones ?? []; roamers.reset(area, AUDIT || OFF.has('roam') ? [] : SPECIALS.filter((e) => e.zones.some((k) => z.includes(k)))); }
// 画面の外と、水でかすんで見えない遠さの群れは描かない（匹数を増やした分の描く重さを戻す。?off=groupcull で全部描く）
const cullF = new THREE.Frustum(), cullM = new THREE.Matrix4(), cullB = new THREE.Box3(), cullS = new THREE.Sphere();
function cullGroups() {
  cam.updateMatrixWorld();
  cullF.setFromProjectionMatrix(cullM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const g of groups) {
    cullB.makeEmpty(); for (const f of g.fish) { cullB.expandByPoint(f.pos); if (f.home) cullB.expandByPoint(f.home.pos); }
    cullB.getBoundingSphere(cullS); cullS.radius += g.sp.entry.size * 1.2 + 0.4;
    g.mesh.visible = cullS.distanceToPoint(cam.position) < 60 && cullF.intersectsSphere(cullS);
  }
}
function respawnFish() {
  for (const g of groups) { scene.remove(g.mesh); g.dispose(); }
  groups.length = 0;
  if (AUDIT) return;
  areaFish = fishOf(area.id);
  dropFar();
  for (const sp of loaded.values()) spawn(sp);
  loadAll();
}
function setArea(id: string, first = false) {
  endWatch();
  const def = AREAS.find((d) => d.id === id) ?? AREAS[0];
  if (area) { areaHolder.remove(area.group); area.dispose?.(); }
  const t0 = performance.now();
  area = def.build({ mobile, floraBase: FLORA });
  areaHolder.add(area.group);
  console.log(`エリア ${def.id} を作った ${(performance.now() - t0).toFixed(0)} ms`);
  OPTICS.uDeep.value = def.id === 'deep' ? 1 : 0;
  applyLight();
  apply();
  if (!first) { if (mode === 'view') setMode('dive'); respawnFish(); }
  cam.position.set(area.start.x, area.floor(area.start.x, area.start.z) + 2.5, area.start.z);
  unstick(area, cam.position);
  diverVel.set(0, 0, 0);
  yaw = area.start.yaw; pitch = -0.1;
  respawnSpecials();
  spotIdx = -1;
  $('bArea').textContent = area.name;
  document.querySelectorAll('#areas button[data-a]').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.a === def.id));
  const u = new URL(location.href); u.searchParams.set('area', def.id); u.searchParams.delete('spot'); history.replaceState(null, '', u);
}
function gotoSpot(i: number) {
  endWatch();
  if (!area.views.length) return;
  spotIdx = ((i % area.views.length) + area.views.length) % area.views.length;
  const v = area.views[spotIdx];
  if (mode === 'view') setMode('dive');
  cam.position.set(v.x, Math.max(v.y, area.floor(v.x, v.z) + 0.9), v.z);
  unstick(area, cam.position);
  diverVel.set(0, 0, 0);
  yaw = v.yaw; pitch = v.pitch;
  const el = $('spotname');
  el.textContent = `${area.name}　${spotIdx + 1} / ${area.views.length}　${v.name}`;
  el.classList.add('show'); spotTimer = 3;
  const u = new URL(location.href); u.searchParams.set('spot', String(spotIdx)); history.replaceState(null, '', u);
}
function stepArea(d: number) {
  const i = AREAS.findIndex((a) => a.id === area.id);
  setArea(AREAS[(i + d + AREAS.length) % AREAS.length].id);
}
{
  const box = $('areas');
  addClose(box);
  addClose($('list'));
  for (const d of AREAS) {
    const b = document.createElement('button');
    b.dataset.a = d.id;
    b.innerHTML = `${d.name}<small>${d.sub}</small>`;
    b.addEventListener('click', () => { box.classList.remove('show'); setArea(d.id); });
    box.appendChild(b);
  }
}
$('bArea').addEventListener('click', () => { $('schools').classList.remove('show'); $('areas').classList.toggle('show'); $('list').classList.remove('show'); $('panel').classList.remove('show'); });
$('bAPrev').addEventListener('click', () => stepArea(-1));
$('bANext').addEventListener('click', () => stepArea(1));
$('bSpot').addEventListener('click', () => gotoSpot(spotIdx + 1));

// ---------------- 観察モード
type Mode = 'dive' | 'view';
let mode: Mode = 'dive';
let viewGroup: FishGroup | null = null;
// 魚の板では作れない体形（src/creatures）。観察中はこれか viewGroup のどちらか
let viewSp: { e: Special; c: Creature; obj: THREE.Group } | null = null;
const curEntry = (): SpeciesEntry | undefined => viewSp?.e ?? viewGroup?.sp.entry;
function clearSpecial() { if (viewSp) { scene.remove(viewSp.obj); viewSp = null; } }
function openSpecial(e: Special) {
  if (viewGroup) { scene.remove(viewGroup.mesh); viewGroup = null; }
  if (viewOld) { scene.remove(viewOld); viewOld = null; }
  clearSpecial();
  viewSpot(e.size);
  if (e.floor) VIEW_AT.y = area.floor(VIEW_AT.x, VIEW_AT.z) + e.size * 0.05; // タコは床に置く
  const c = e.build(), obj = new THREE.Group();
  obj.add(c.group); obj.scale.setScalar(e.size); obj.position.copy(VIEW_AT);
  scene.add(obj);
  viewSp = { e, c, obj };
  viewDen = false;
  viewDist = Math.max(0.3, e.size > 2 ? e.size * 0.85 + 1 : e.size * 1.5);
  pipe.focus = viewDist;
  setMode('view');
  showInfo(e);
}
function showInfo(e: SpeciesEntry) {
  const ctx = listContext.some((s) => s.id === e.id) ? listContext : catalog;
  const i = ctx.findIndex((s) => s.id === e.id);
  $('info').textContent = `${e.name}（${e.ord ? e.ord + '・' : ''}${e.fam ?? e.grp}・${Math.round(e.size * 100)} cm）${i >= 0 ? `  ${i + 1} / ${ctx.length}` : ''}`;
  ($('cmt') as HTMLTextAreaElement).value = cmts[e.id] ?? '';
  syncUrl();
}
let viewOld: THREE.Object3D | null = null;
let showOld = false;
let oldOnly = false; // 検査用：旧モデルだけを新しい魚の位置に出す
let viewYaw = Math.PI / 2, viewPitch = 0.05, viewDist = 1;
let viewSwim = 1; // 0 止まる 1 ゆっくり 2 速く
let viewTurn = false;
let viewDen = false; // 穴にすむ種を見ている（「速く」で全身を出して泳ぐ）
const VIEW_AT = new THREE.Vector3(0, 0, 0);
function viewSpot(size: number) {
  // 岩から離れた砂地。大きい魚ほど広く深い所（カメラが岩に埋まったり水面より上に出たりしない）
  const need = Math.max(3, size * 1.8 + 2);
  let best = { x: -20, z: -45, d: -1 };
  for (let i = 0; i < 120; i++) {
    const x = -60 + (i % 12) * 11, z = -60 + Math.floor(i / 12) * 13;
    const fl = area.floor(x, z);
    const room = -fl - 1; // 水面までの高さ
    if (room < size * 1.2 + 3) continue;
    let d = 1e9;
    for (const r of area.rocks) d = Math.min(d, Math.hypot(r.x - x, r.z - z) - r.r);
    // 浅い方を少し優先（明るい）
    const score = Math.min(d, need * 1.5) - (-fl) * 0.05;
    if (score > best.d) best = { x, z, d: score };
  }
  const fl = area.floor(best.x, best.z);
  VIEW_AT.set(best.x, Math.min(-size * 0.6 - 1.2, fl + Math.max(2.2, size * 0.7 + 0.8)), best.z);
}
async function openView(id: string) {
  const special = SPECIALS.find((s) => s.id === id);
  if (special) { openSpecial(special); return; }
  clearSpecial();
  const e = allById.get(id) ?? entries.find((s) => s.id === id)!;
  let sp = loaded.get(id);
  if (!sp) { sp = await loadSpecies(PLATES, e); loaded.set(id, sp); }
  if (viewGroup) { scene.remove(viewGroup.mesh); viewGroup = null; }
  // 見る大きさ：体長か、平たい魚は翼の幅（広い方）
  const ext = e.size * Math.max(1, (2 * Math.max(sp.build.bounds.max.x, -sp.build.bounds.min.x)) / sp.build.length);
  viewSpot(ext);
  const den = denOf(e), fy = area.floor(VIEW_AT.x, VIEW_AT.z);
  if (den) VIEW_AT.y = fy + e.size * (den.rock ? 0.17 : 0.22);
  viewGroup = new FishGroup(sp, 1, { center: VIEW_AT.clone(), radius: 0.01, floor: () => (den ? fy : -100), top: 0 }, Math.random, false);
  viewGroup.hover = true;
  if (den) viewGroup.enterDen();
  viewDen = !!den;
  const f = viewGroup.fish[0];
  f.pos.copy(VIEW_AT);
  f.yaw = 0;
  f.hist.fill(0);
  scene.add(viewGroup.mesh);
  viewDist = Math.max(0.16, ext > 2 ? ext * 0.85 + 1 : ext * 2.6); // 大きい魚は全身が画面に入る近さ（遠いと霧で見えない）
  pipe.focus = viewDist;
  setMode('view');
  if (den) { viewDist = e.size * (den.rock ? 0.85 : 1.1); pipe.focus = viewDist; }
  showInfo(e);
  loadOld();
}
function loadOld() {
  if (viewOld) { scene.remove(viewOld); viewOld = null; }
  if (viewGroup) viewGroup.mesh.visible = true;
  if (!showOld || !viewGroup) return;
  const e = viewGroup.sp.entry;
  new GLTFLoader().load(`${OLDFISH}${e.id}.glb`, (g) => {
    const obj = g.scene;
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const old = m.material as THREE.MeshStandardMaterial;
        m.material = underwater(new THREE.MeshStandardMaterial({ map: old.map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 }), {}, 'old');
      }
    });
    const bb = new THREE.Box3().setFromObject(obj);
    const len = bb.max.x - bb.min.x;
    const s = (e.size / len) * 1.0;
    obj.scale.setScalar(s);
    obj.rotation.y = -Math.PI / 2; // 頭 +X → +Z
    // 外接箱の中心を置き場所に合わせる（GLB の原点は魚の中心とは限らない）
    obj.position.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    const c0 = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    obj.position.copy(VIEW_AT).sub(c0).add(new THREE.Vector3(oldOnly ? 0 : e.size * 1.6, 0, 0));
    if (viewGroup) viewGroup.mesh.visible = !oldOnly;
    viewOld = obj;
    scene.add(obj);
  });
}

function setMode(m: Mode) {
  endWatch();
  mode = m;
  $('bDive').classList.toggle('on', m === 'dive');
  $('bView').classList.toggle('on', m === 'view');
  $('views').classList.toggle('show', m === 'view');
  $('updown').style.display = m === 'dive' ? 'flex' : 'none';
  if (m === 'dive') {
    if (viewGroup) { scene.remove(viewGroup.mesh); viewGroup = null; }
    if (viewOld) { scene.remove(viewOld); viewOld = null; }
    clearSpecial();
    $('info').textContent = '';
  }
}
const VIEWS: Record<string, [number, number]> = { side: [Math.PI / 2, 0.02], front: [0, 0.02], top: [0, 1.45], below: [0, -1.3], back: [Math.PI, 0.05], quarter: [0.75, 0.35] };
let viewName = 'side';
function setViewName(n: string) {
  const v = VIEWS[n]; if (!v) return;
  viewName = n; viewYaw = v[0]; viewPitch = v[1];
  syncUrl();
}
document.querySelectorAll('#views button[data-v]').forEach((b) => b.addEventListener('click', () => { stopTour(); setViewName((b as HTMLElement).dataset.v!); }));

// ---------------- 実機での確認を助ける機能
// URL：?fish=<id>&v=<向き> で直接開く。観察中は URL を今の種と向きに書き換える（そのまま共有すれば同じ画面が出る）
function syncUrl() {
  const u = new URL(location.href);
  const e = curEntry();
  if (mode === 'view' && e) { u.searchParams.set('fish', e.id); u.searchParams.set('v', viewName); }
  else { u.searchParams.delete('fish'); u.searchParams.delete('v'); }
  history.replaceState(null, '', u);
}
function stepSpecies(d: number) {
  const id = curEntry()?.id;
  const base = listContext.some((e) => e.id === id) ? listContext : catalog;
  const c = id ? base.findIndex((e) => e.id === id) : -1;
  const i = (c + d + base.length) % base.length;
  openView(base[i].id);
}
$('bPrev').addEventListener('click', () => { stopTour(); stepSpecies(-1); });
$('bNext').addEventListener('click', () => { stopTour(); stepSpecies(1); });
// 自動めぐり：向きを 6 つ順に見せ、終わったら次の種へ（置いて眺めるだけで全種を確かめられる）
const TOUR_VIEWS = ['side', 'quarter', 'front', 'top', 'below', 'back'];
let tourT = -1, tourI = 0;
function stopTour() { tourT = -1; $('bTour').classList.remove('on'); }
$('bTour').addEventListener('click', () => {
  if (tourT >= 0) { stopTour(); return; }
  tourT = 0; tourI = 0; $('bTour').classList.add('on');
  if (!curEntry()) stepSpecies(1);
  setViewName(TOUR_VIEWS[0]);
});
function tourStep(dt: number) {
  if (tourT < 0 || mode !== 'view') return;
  tourT += dt;
  if (tourT < 2.6) return;
  tourT = 0; tourI++;
  if (tourI >= TOUR_VIEWS.length) { tourI = 0; stepSpecies(1); }
  setViewName(TOUR_VIEWS[tourI]);
}
// 写真：描いた直後の画面を PNG で保存（気になった所をそのまま送れる）
let snapReq = false;
$('bSnap').addEventListener('click', () => { snapReq = true; });
function snapNow() {
  snapReq = false;
  const name = (curEntry() ? curEntry()!.id + '-' + viewName : 'dive') + '.png';
  renderer.domElement.toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'lab-' + name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}
// 計測：fps・1 フレームの時間（平均と最悪）・描画の回数・三角形の数・解像度・端末の GPU
let perfOn = q.has('perf');
const ftimes: number[] = [];
let perfT = 0, adaptT = 0;
const gpuName = (() => {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '（不明）';
})();
$('bPerf').addEventListener('click', () => { perfOn = !perfOn; $('bPerf').classList.toggle('on', perfOn); $('perf').classList.toggle('show', perfOn); });
if (perfOn) { $('bPerf').classList.add('on'); $('perf').classList.add('show'); }
function perfStep(dt: number) {
  ftimes.push(dt * 1000); if (ftimes.length > 120) ftimes.shift();
  perfT += dt;
  adaptT += dt;
  // 画質「自動」：2 秒ごとに平均の時間を見て、遅ければ内部の解像度を 0.1 ずつ下げる（0.6 まで）。速ければ戻す
  if (SET.quality === 0 && adaptT > 2 && ftimes.length >= 60) {
    adaptT = 0;
    const avg = ftimes.reduce((a, b) => a + b, 0) / ftimes.length;
    const before = pipe.scale;
    if (avg > 24 && pipe.scale > 0.6) pipe.scale = Math.round((pipe.scale - 0.1) * 10) / 10;
    else if (avg < 15 && pipe.scale < 1) pipe.scale = Math.round((pipe.scale + 0.1) * 10) / 10;
    if (pipe.scale !== before) resize();
  }
  if (!perfOn || perfT < 0.5) return;
  perfT = 0;
  const avg = ftimes.reduce((a, b) => a + b, 0) / ftimes.length;
  const worst = Math.max(...ftimes);
  const info = renderer.info;
  const c = renderer.domElement;
  $('perf').textContent = [
    `fps ${(1000 / avg).toFixed(0)}  平均 ${avg.toFixed(1)} ms  最悪 ${worst.toFixed(0)} ms`,
    `描画 ${info.render.calls} 回  三角形 ${(info.render.triangles / 1000).toFixed(0)} k`,
    `画面 ${c.width}×${c.height}（倍率 ${renderer.getPixelRatio().toFixed(2)}・内部 ${pipe.scale}）`,
    `魚 ${loadedCount} / ${areaFish.length} 種  群れ ${groups.length}`,
    `水深 ${Math.max(0, -cam.position.y).toFixed(1)} m  位置 ${cam.position.x.toFixed(0)}, ${cam.position.z.toFixed(0)}`,
    `GPU ${gpuName.slice(0, 48)}`,
    mobile ? 'スマホ向けの設定' : 'PC 向けの設定',
  ].join('\n');
}
$('bOld').addEventListener('click', () => { showOld = !showOld; $('bOld').classList.toggle('on', showOld); loadOld(); });
$('bSwim').addEventListener('click', () => { viewSwim = (viewSwim + 1) % 3; $('bSwim').textContent = '泳ぎ：' + ['止まる', 'ゆっくり', '速く'][viewSwim]; });
$('bTurn').addEventListener('click', () => { viewTurn = !viewTurn; $('bTurn').classList.toggle('on', viewTurn); });

// 種ごとのコメント：この端末のブラウザ（localStorage）に保存し、まとめて出力できる
const CMT_KEY = 'dive-lab-comments-v1';
const cmts: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(CMT_KEY) ?? '{}') as Record<string, string>; } catch { return {}; } })();
const listBtns = new Map<string, HTMLButtonElement>();
function cmtCount() { return Object.values(cmts).filter((c) => c.trim()).length; }
function saveCmts() { try { localStorage.setItem(CMT_KEY, JSON.stringify(cmts)); } catch { /* 保存できない環境では何もしない */ } }
// エリアごとの「追加してほしい魚」メモ（エリアID → 本文）。コメント出力にまとめて含める
const ANOTE_KEY = 'dive-lab-area-notes-v1';
const areaNotes: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(ANOTE_KEY) ?? '{}') as Record<string, string>; } catch { return {}; } })();
function saveANotes() { try { localStorage.setItem(ANOTE_KEY, JSON.stringify(areaNotes)); } catch { /* 保存できない環境では何もしない */ } }
function refreshCmtUi() {
  $('bExport').textContent = cmtCount() ? `コメント出力（${cmtCount()}）` : 'コメント出力';
  for (const [id, b] of listBtns) b.dataset.cmt = (cmts[id] ?? '').trim() ? '1' : '';
}
function buildExportText(): string {
  const parts: string[] = [`# labコメント ${new Date().toLocaleDateString('ja-JP')}（${cmtCount()}種）`];
  const seen = new Set<string>();
  for (const e of catalog) {
    const c = (cmts[e.id] ?? '').trim();
    if (!c) continue;
    seen.add(e.id);
    parts.push(`■ ${e.name}（${e.ord ?? ''}・${e.fam ?? e.grp}）\n${c}`);
  }
  for (const e of SPECIALS) {
    const c = (cmts[e.id] ?? '').trim();
    if (!c) continue;
    seen.add(e.id);
    parts.push(`■ ${e.name}（${e.ord}・${e.fam}）\n${c}`);
  }
  const hiddenById = new Map((HIDDEN as unknown as SpeciesEntry[]).map((e) => [e.id, e]));
  for (const id of Object.keys(cmts)) {
    if (seen.has(id)) continue;
    const c = (cmts[id] ?? '').trim();
    if (!c) continue;
    const h = hiddenById.get(id);
    parts.push(h ? `■ ${h.name}（現在は非表示）\n${c}` : `■ ${id}\n${c}`);
  }
  const withN = AREA_LIST.filter((a) => (areaNotes[a.id] ?? '').trim());
  if (withN.length) {
    parts.push('# エリアへの追加希望');
    for (const a of withN) parts.push(`■ ${a.name}\n${areaNotes[a.id].trim()}`);
  }
  return parts.join('\n\n');
}

// 一覧：まずエリアを選び、そのエリアの魚を分類順（目 → 科）で出す。並びは catalog.json の収録順（エリア別・分類順に整列済み）
const AREA_LIST: { id: string; name: string; zones: string[] }[] = [
  { id: 'reef', name: 'サンゴ礁', zones: ['reef'] },
  { id: 'lagoon', name: '浅瀬ラグーン', zones: ['lagoon'] },
  { id: 'rocky', name: '岩礁', zones: ['rocky'] },
  { id: 'dropoff', name: 'ドロップオフ／沖', zones: ['dropoff', 'offshore'] },
  { id: 'cold', name: '流氷の入り江', zones: ['cold'] },
  { id: 'ruins', name: '海底遺跡', zones: ['ruins'] },
  { id: 'bluehole', name: 'ブルーホール', zones: ['bluehole'] },
  { id: 'cave', name: '水中洞窟', zones: ['cave'] },
  { id: 'kelp', name: '海藻の森', zones: ['kelp'] },
  { id: 'estuary', name: '河口', zones: ['estuary'] },
  { id: 'river', name: '川', zones: ['river'] },
  { id: 'deep', name: '深海', zones: ['deep'] },
];
let listArea: string | null = null;
// 「ok」になって本編に入れた種（ok.json）は、エリアの一覧から外して別の欄に出す
const OK = new Set<string>(OK_IDS);
function okSpecies() { return AREA_LIST.flatMap((a) => catalog.filter((e) => OK.has(e.id) && a.zones.includes(e.zone ?? '')).map((e) => ({ a, e }))); }
function areaSpecies(a: { zones: string[] }): SpeciesEntry[] {
  return [...catalog.filter((e) => !OK.has(e.id) && a.zones.includes(e.zone ?? '')), ...SPECIALS.filter((s) => s.zones.some((z) => a.zones.includes(z)))];
}
// 形サンプル：風船感対策（体型別）と特殊体形の代表種を、型・グループつきで選べるリスト（2026-12-22 追加）
const SAMPLE_LIST: { id: string; label: string; sec: string }[] = [
  { id: 'piraruku', label: 'F1', sec: '通常魚（体型別サンプル）' },
  { id: 'ainame', label: 'F2', sec: '通常魚（体型別サンプル）' },
  { id: 'adeyakko', label: 'F3 側扁・高体', sec: '通常魚（体型別サンプル）' },
  { id: 'sardine', label: 'F4', sec: '通常魚（体型別サンプル）' },
  { id: 'houbou', label: 'F5', sec: '通常魚（体型別サンプル）' },
  { id: 'kasago', label: 'F5（追加）', sec: '通常魚（体型別サンプル）' },
  { id: 'denkinamazu', label: 'F6', sec: '通常魚（体型別サンプル）' },
  { id: 'moray', label: 'F7 ウツボ型', sec: '通常魚（体型別サンプル）' },
  { id: 'angler', label: 'F8', sec: '通常魚（体型別サンプル）' },
  { id: 'hakofugu', label: 'F9 箱型', sec: '通常魚（体型別サンプル）' },
  { id: 'nekozame', label: 'F10', sec: '通常魚（体型別サンプル）' },
  { id: 'gar', label: 'F12', sec: '通常魚（体型別サンプル）' },
  { id: 'madaraei', label: 'エイ類', sec: '特殊体形サンプル' },
  { id: 'manta', label: 'エイ類', sec: '特殊体形サンプル' },
  { id: 'shachi', label: 'クジラ類', sec: '特殊体形サンプル' },
  { id: 'humpback', label: 'クジラ類', sec: '特殊体形サンプル' },
  { id: 'plesiosaurus', label: '絶滅種', sec: '特殊体形サンプル' },
  { id: 'tatsunootoshigo', label: 'ヨウジウオ類', sec: '特殊体形サンプル' },
  { id: 'gomafuazarashi', label: '鰭脚類', sec: '特殊体形サンプル' },
];
function sampleSpecies() { return SAMPLE_LIST.map((s) => ({ s, e: catalog.find((c) => c.id === s.id)! })).filter((x) => x.e); }
function renderList() {
  const list = $('list');
  list.innerHTML = '';
  listBtns.clear();
  if (!listArea) {
    const nh = document.createElement('div'); nh.className = 'ord'; nh.textContent = '新しく追加した種'; list.appendChild(nh);
    const nb = document.createElement('button');
    nb.textContent = `新しい種を見る（${SPECIALS.length}種）`;
    nb.addEventListener('click', () => { listArea = 'new'; renderList(); });
    list.appendChild(nb);
    const h = document.createElement('div'); h.className = 'ord'; h.textContent = '確認中の種（エリアを選んでください）'; list.appendChild(h);
    for (const a of AREA_LIST) {
      const b = document.createElement('button');
      b.textContent = `${a.name}（${areaSpecies(a).length}種）${(areaNotes[a.id] ?? '').trim() ? ' ●' : ''}`;
      b.addEventListener('click', () => { listArea = a.id; renderList(); });
      list.appendChild(b);
    }
    const okh = document.createElement('div'); okh.className = 'ord'; okh.textContent = 'OK の種（本編に入れた）'; list.appendChild(okh);
    const ob = document.createElement('button');
    ob.textContent = `OK の種を見る（${okSpecies().length}種）`;
    ob.addEventListener('click', () => { listArea = 'ok'; renderList(); });
    list.appendChild(ob);
    const oh = document.createElement('div'); oh.className = 'ord'; oh.textContent = '形の見本'; list.appendChild(oh);
    const sb = document.createElement('button');
    sb.textContent = `形サンプル（${sampleSpecies().length}種）`;
    sb.addEventListener('click', () => { listArea = 'samples'; renderList(); });
    list.appendChild(sb);
  } else if (listArea === 'new') {
    const back = document.createElement('button');
    back.textContent = '← 一覧の選択に戻る';
    back.addEventListener('click', () => { listArea = null; renderList(); });
    list.appendChild(back);
    let cur = '';
    for (const e of SPECIALS) {
      if (e.ord !== cur) {
        cur = e.ord!;
        const h = document.createElement('div'); h.className = 'ord'; h.textContent = cur; list.appendChild(h);
      }
      const b = document.createElement('button');
      b.textContent = `${e.name}（${AREA_LIST.filter((a) => e.zones.some((z) => a.zones.includes(z))).map((a) => a.name).join('・')}）`;
      b.addEventListener('click', () => { listContext = SPECIALS; list.classList.remove('show'); openView(e.id); });
      list.appendChild(b);
      listBtns.set(e.id, b);
    }
  } else if (listArea === 'ok') {
    const back = document.createElement('button');
    back.textContent = '← 一覧の選択に戻る';
    back.addEventListener('click', () => { listArea = null; renderList(); });
    list.appendChild(back);
    const items = okSpecies(), es = items.map((x) => x.e);
    let cur = '';
    for (const { a, e } of items) {
      if (a.name !== cur) {
        cur = a.name;
        const h = document.createElement('div'); h.className = 'ord'; h.textContent = cur; list.appendChild(h);
      }
      const b = document.createElement('button');
      b.textContent = e.name;
      b.addEventListener('click', () => { listContext = es; list.classList.remove('show'); openView(e.id); });
      list.appendChild(b);
      listBtns.set(e.id, b);
    }
  } else if (listArea === 'samples') {
    const back = document.createElement('button');
    back.textContent = '← 一覧の選択に戻る';
    back.addEventListener('click', () => { listArea = null; renderList(); });
    list.appendChild(back);
    const items = sampleSpecies();
    const es = items.map((x) => x.e);
    let curSec = '';
    for (const { s, e } of items) {
      if (s.sec !== curSec) {
        curSec = s.sec;
        const h = document.createElement('div'); h.className = 'ord'; h.textContent = curSec; list.appendChild(h);
      }
      const b = document.createElement('button');
      b.textContent = `${e.name}（${s.label}）`;
      b.addEventListener('click', () => { listContext = es; list.classList.remove('show'); openView(e.id); });
      list.appendChild(b);
      listBtns.set(e.id, b);
    }
  } else {
    const a = AREA_LIST.find((x) => x.id === listArea)!;
    const back = document.createElement('button');
    back.textContent = '← エリア選択に戻る';
    back.addEventListener('click', () => { listArea = null; renderList(); });
    list.appendChild(back);
    const lab = document.createElement('div'); lab.className = 'grp'; lab.textContent = 'このエリアに追加してほしい魚'; list.appendChild(lab);
    const ta = document.createElement('textarea');
    ta.className = 'anote';
    ta.placeholder = '追加してほしい魚を書いてください（入力すると自動で保存されます）';
    ta.value = areaNotes[a.id] ?? '';
    ta.addEventListener('input', () => { areaNotes[a.id] = ta.value; saveANotes(); });
    list.appendChild(ta);
    const es = areaSpecies(a);
    let curOrd = '', curFam = '';
    for (const e of es) {
      const ord = e.ord ?? 'その他';
      if (ord !== curOrd) {
        curOrd = ord; curFam = '';
        const h = document.createElement('div'); h.className = 'ord'; h.textContent = ord; list.appendChild(h);
      }
      const fam = e.fam ?? '';
      if (fam && fam !== curFam) {
        curFam = fam;
        const h = document.createElement('div'); h.className = 'grp'; h.textContent = fam; list.appendChild(h);
      }
      const b = document.createElement('button');
      b.textContent = e.name;
      b.addEventListener('click', () => { listContext = es; list.classList.remove('show'); openView(e.id); });
      list.appendChild(b);
      listBtns.set(e.id, b);
    }
  }
  refreshCmtUi();
}
renderList();
$('bList').addEventListener('click', () => { $('schools').classList.remove('show'); $('areas').classList.remove('show'); $('list').classList.toggle('show'); $('panel').classList.remove('show'); });

// コメントの入力・出力まわり
($('cmt') as HTMLTextAreaElement).addEventListener('input', (ev) => {
  const id = curEntry()?.id;
  if (!id) return;
  const v = (ev.target as HTMLTextAreaElement).value;
  if (v.trim()) cmts[id] = v; else delete cmts[id];
  saveCmts();
  refreshCmtUi();
});
function openExport() {
  ($('expText') as HTMLTextAreaElement).value = buildExportText();
  $('expHead').textContent = `コメント一覧（${cmtCount()}種）`;
  $('export').classList.add('show');
}
$('bExport').addEventListener('click', openExport);
$('bExpClose').addEventListener('click', () => $('export').classList.remove('show'));
$('bCopy').addEventListener('click', async () => {
  const t = $('expText') as HTMLTextAreaElement;
  try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); }
  $('bCopy').textContent = 'コピーしました';
  setTimeout(() => { $('bCopy').textContent = 'コピー'; }, 1500);
});
$('bDl').addEventListener('click', () => {
  const blob = new Blob([buildExportText()], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'lab-comments.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});
$('bClear').addEventListener('click', () => {
  if (!confirm('書いたコメントを全て消します。よいですか？')) return;
  for (const k of Object.keys(cmts)) delete cmts[k];
  saveCmts();
  refreshCmtUi();
  ($('cmt') as HTMLTextAreaElement).value = '';
  openExport();
});
// 入力欄に打ったキーがゲーム側のキー操作（Space の preventDefault 等）に化けないようにする
for (const evName of ['keydown', 'keyup'] as const) {
  window.addEventListener(evName, (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) e.stopPropagation();
  }, true);
}
refreshCmtUi();
$('bView').addEventListener('click', () => { if (!curEntry()) openView('adeyakko'); else setMode('view'); });
$('bDive').addEventListener('click', () => setMode('dive'));

// 設定
const SET = { caustics: true, rays: true, dof: true, fog: true, shadows: true, grass: true, quality: 0, waves: 1, snow: true }; // quality 0＝自動（遅い時だけ内部の解像度を下げ、速くなったら戻す）
function panel() {
  const p = $('panel');
  p.innerHTML = '';
  addClose(p);
  const tog = (key: keyof typeof SET, label: string) => {
    const l = document.createElement('label');
    l.innerHTML = `<span>${label}</span>`;
    const b = document.createElement('button');
    const upd = () => { b.textContent = SET[key] ? '入' : '切'; b.classList.toggle('on', !!SET[key]); };
    b.addEventListener('click', () => { (SET as any)[key] = !SET[key]; upd(); apply(); });
    upd();
    l.appendChild(b);
    p.appendChild(l);
  };
  tog('caustics', '集光模様（波から計算）');
  tog('rays', '光の筋');
  tog('dof', 'レンズのボケ');
  tog('fog', '水の色と吸収');
  tog('shadows', '影');
  tog('grass', '海草');
  tog('snow', '浮遊物');
  const slider = (label: string, key: keyof typeof LIGHT, min: number, max: number) => {
    const l = document.createElement('label');
    l.innerHTML = `<span>${label}</span>`;
    const r = document.createElement('input');
    r.type = 'range'; r.min = String(min); r.max = String(max); r.step = '0.05'; r.value = String(LIGHT[key]);
    const v = document.createElement('small'); v.textContent = LIGHT[key].toFixed(2);
    r.addEventListener('input', () => { LIGHT[key] = +r.value; v.textContent = (+r.value).toFixed(2); applyLight(); });
    l.append(r, v);
    p.appendChild(l);
  };
  const head = document.createElement('div'); head.style.cssText = 'font-size:11px;opacity:.7;margin:8px 0 2px'; head.textContent = '光の明るさ（1＝標準）'; p.appendChild(head);
  slider('太陽の光', 'sun', 0, 2.5);
  slider('空の光（全体の明るさ）', 'sky', 0, 3);
  slider('露出（画面の明るさ）', 'exposure', 0.4, 2.5);
  slider('海の明るさ（水の色の明るさ）', 'water', 0.2, 3);
  slider('光の筋（上から差す光）', 'rays', 0, 2);
  slider('床の光の模様（集光）', 'caus', 0, 2);
  slider('水中の底上げ（深い所の明るさ）', 'deep', 0, 0.9);
  slider('水の透明度', 'clarity', 0.3, 3);
  const rb = document.createElement('button'); rb.textContent = '光を標準に戻す';
  rb.addEventListener('click', () => { LIGHT.sun = LIGHT.sky = LIGHT.exposure = LIGHT.clarity = LIGHT.water = 1; LIGHT.rays = 0.25; LIGHT.caus = 0.5; LIGHT.deep = 0.3; applyLight(); panel(); });
  p.appendChild(rb);
  const ql = document.createElement('label');
  ql.innerHTML = '<span>画質</span>';
  const qs = document.createElement('select');
  for (const [v, t] of [[0, '自動'], [0.5, '低'], [0.75, '中'], [1, '高']] as const) { const o = document.createElement('option'); o.value = String(v); o.textContent = t; if (v === SET.quality) o.selected = true; qs.appendChild(o); }
  qs.addEventListener('change', () => { SET.quality = +qs.value; apply(); });
  ql.appendChild(qs);
  p.appendChild(ql);
  const wl = document.createElement('label');
  wl.innerHTML = '<span>波の強さ</span>';
  const ws = document.createElement('select');
  for (const [v, t] of [[0.4, 'なぎ'], [1, 'ふつう'], [1.8, '荒れ']] as const) { const o = document.createElement('option'); o.value = String(v); o.textContent = t; if (v === SET.waves) o.selected = true; ws.appendChild(o); }
  ws.addEventListener('change', () => { SET.waves = +ws.value; apply(); });
  wl.appendChild(ws);
  p.appendChild(wl);
  const note = document.createElement('div');
  note.style.cssText = 'font-size:11px;opacity:.7;margin-top:8px;line-height:1.5';
  note.textContent = '試作版です。本編（dive/play.html）とは別のページで、セーブはありません。左下をドラッグで移動、右側をドラッグで向き、右下のボタンで上下。';
  p.appendChild(note);
}
function apply() {
  OPTICS.uCausticOn.value = SET.caustics ? 1 : 0;
  pipe.fogMat.uniforms.uRaysOn.value = SET.rays ? 1 : 0;
  pipe.fogMat.uniforms.uFogOn.value = SET.fog ? 1 : 0;
  pipe.dofOn = SET.dof && mode === 'view'; // ボケは観察（写真）の時だけ。泳ぐ時は目で見るのと同じくくっきり
  sun.castShadow = SET.shadows;
  if (area?.grass) area.grass.visible = SET.grass;
  surface.material.uniforms.uAmp.value = SET.waves;
  caustics.amp = SET.waves;
  if (SET.quality > 0 && pipe.scale !== SET.quality) { pipe.scale = SET.quality; resize(); }
  if (SET.quality === 0 && pipe.scale < 0.6) { pipe.scale = 1; resize(); }
}
panel();
apply();
$('bSet').addEventListener('click', () => { $('schools').classList.remove('show'); $('panel').classList.toggle('show'); $('list').classList.remove('show'); $('areas').classList.remove('show'); });

// ---------------- 群れ：一覧から選ぶと、その群れの所へ行って追いかける
type SchoolItem = { id: string; e: SpeciesEntry; n: number; kind: string; area: string; areaName: string };
const KINDS: [string, string][] = [['travel', '泳ぎ回る'], ['hold', '浮かぶ'], ['pair', '2匹で連れ立つ']];
const schoolItems: SchoolItem[] = AREA_LIST.flatMap((a) => schoolList().flatMap((s) => {
  const e = allById.get(s.id);
  return e && s.n > 1 && !modeOf(e).rest && a.zones.includes(e.zone ?? 'reef') ? [{ id: s.id, e, n: schoolCount(s.id), kind: s.kind, area: a.id, areaName: a.name }] : [];
}));
let schoolKind = 'travel';
function renderSchools() {
  const box = $('schools');
  box.innerHTML = '';
  addClose(box);
  const tabs = document.createElement('div'); tabs.className = 'tabs'; box.appendChild(tabs);
  for (const [k, name] of KINDS) {
    const b = document.createElement('button');
    b.textContent = `${name}（${schoolItems.filter((x) => x.kind === k).length}）`; b.classList.toggle('on', k === schoolKind);
    b.addEventListener('click', () => { schoolKind = k; renderSchools(); box.scrollTop = 0; });
    tabs.appendChild(b);
  }
  let cur = '', grid: HTMLElement | null = null;
  for (const it of schoolItems.filter((x) => x.kind === schoolKind)) {
    if (it.area !== cur) {
      cur = it.area;
      const h = document.createElement('div'); h.className = 'ord'; h.textContent = it.areaName; box.appendChild(h);
      grid = document.createElement('div'); grid.className = 'grid'; box.appendChild(grid);
    }
    const b = document.createElement('button');
    b.innerHTML = `${it.e.name}<small>${it.n}匹</small>`; b.dataset.s = it.id;
    b.classList.toggle('on', watch?.id === it.id);
    b.addEventListener('click', () => { closePanels(); watchSchool(it.id); });
    grid!.appendChild(b);
  }
}
function openSchools() { closePanels(); renderSchools(); $('schools').classList.add('show'); $('schools').querySelector('.grid .on')?.scrollIntoView({ block: 'center' }); }
$('bSchool').addEventListener('click', () => { if ($('schools').classList.contains('show')) closePanels(); else openSchools(); });
function watchSchool(id: string) {
  const it = schoolItems.find((x) => x.id === id);
  if (!it) return;
  schoolKind = it.kind;
  if (mode === 'view') setMode('dive');
  const next = { id, g: null, c: new THREE.Vector3(), r: 1, dist: 3, zoom: 1, scare: 0 };
  $('wName').textContent = `${it.e.name}　読み込み中…`;
  $('watch').classList.add('show'); $('updown').style.display = 'none'; $('bSchool').classList.add('on');
  watch = next;
  if (area.id !== it.area) setTimeout(() => { // 読み込み中の表示を出してから、エリアを作る
    if (watch !== next) return;
    setArea(it.area);
    watch = next; $('watch').classList.add('show'); $('updown').style.display = 'none'; $('bSchool').classList.add('on');
  }, 60);
}
function endWatch() {
  if (!watch) return;
  watch = null;
  $('watch').classList.remove('show'); $('bSchool').classList.remove('on');
  $('updown').style.display = mode === 'dive' ? 'flex' : 'none';
  unstick(area, cam.position); diverVel.set(0, 0, 0);
}
function stepSchool(d: number) {
  const l = schoolItems.filter((x) => x.kind === schoolKind), i = l.findIndex((x) => x.id === watch?.id);
  if (l.length) watchSchool(l[(i + d + l.length) % l.length].id);
}
$('wPrev').addEventListener('click', () => stepSchool(-1));
$('wNext').addEventListener('click', () => stepSchool(1));
$('wList').addEventListener('click', openSchools);
$('wEnd').addEventListener('click', endWatch);
$('wScare').addEventListener('click', () => { if (watch?.g) watch.scare = 0.25; });
/** 「おどかす」：カメラに近い側の端の 1 匹のすぐそばに、少しの間だけ相手がいることにする */
const scareV = new THREE.Vector3();
function scareAt(): THREE.Vector3 | null {
  if (!watch?.g || watch.scare <= 0) return null;
  let f = watch.g.fish[0];
  for (const o of watch.g.fish) if (o.pos.distanceToSquared(cam.position) < f.pos.distanceToSquared(cam.position)) f = o;
  return scareV.copy(cam.position).sub(f.pos).setLength(0.4).add(f.pos);
}
/** 群れの中心と広がり（はぐれた 1 匹に引っぱられないよう、平均の距離から） */
function schoolBox(g: FishGroup, c: THREE.Vector3) {
  c.set(0, 0, 0);
  for (const f of g.fish) c.add(f.pos);
  c.divideScalar(g.fish.length);
  let r = 0; for (const f of g.fish) r += f.pos.distanceTo(c);
  return (r / g.fish.length) * 1.5 + g.sp.entry.size * 0.6;
}
/** c から dir の向きへ、岩や床・水面に当たらずに離れられる距離 */
const clearP = new THREE.Vector3();
function clearLen(c: THREE.Vector3, dir: THREE.Vector3, max: number) {
  const N = 12, near = area.solid ? Math.min(0.25, area.solid(c.x, c.y, c.z) * 0.6) : 0;
  for (let k = 2; k <= N; k++) {
    clearP.copy(c).addScaledVector(dir, (max * k) / N);
    const top = (area.ceiling ? area.ceiling(clearP.x, clearP.z) : 0) - 0.3;
    // 床が少し高いだけなら、カメラを持ち上げて越える（watchStep）。底の群れで寄りすぎない
    const bad = area.solid ? area.solid(clearP.x, clearP.y, clearP.z) < near || clearP.y > -0.3 : area.floor(clearP.x, clearP.z) + 0.25 > Math.max(clearP.y, c.y) + ((max * k) / N) * 0.5 || clearP.y > top;
    if (bad) return (max * (k - 1)) / N;
  }
  return max;
}
const lookV = (y: number, p: number, v: THREE.Vector3) => v.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
const watchV = new THREE.Vector3(), watchC = new THREE.Vector3();
function watchStep(dt: number, lx: number, ly: number) {
  const w = watch!;
  if (!w.g) {
    const g = groups.find((x) => x.sp.entry.id === w.id);
    if (!g) return;
    w.g = g; w.r = schoolBox(g, w.c);
    const it = schoolItems.find((x) => x.id === w.id)!;
    $('wName').textContent = `${it.e.name}　${g.fish.length}匹・${it.areaName}`;
    // 横から見る向き。岩に近い側は避ける
    let best = -1; const want = watchDist(w), y0 = g.fish[0].yaw;
    for (const a of [1.35, -1.35, 0.8, -0.8, 2.2, -2.2, 0, Math.PI]) {
      const q = clearLen(w.c, lookV(y0 + a, -0.12, watchV).negate(), want) / want + (Math.abs(a) === 1.35 ? 0.15 : 0);
      if (q > best) { best = q; yaw = y0 + a; }
    }
    pitch = -0.12; w.dist = clearLen(w.c, lookV(yaw, pitch, watchV).negate(), want);
  }
  w.scare = Math.max(0, w.scare - dt);
  yaw -= lx; pitch = Math.max(-1.3, Math.min(1.3, pitch - ly));
  w.zoom = Math.max(0.35, Math.min(2.5, w.zoom * Math.exp(-input.moveY * dt * 1.2)));
  const r = schoolBox(w.g, watchC), c = watchC;
  w.c.lerp(c, 1 - Math.exp(-dt * 4)); w.r += (r - w.r) * Math.min(1, dt * 1.5);
  const dir = lookV(yaw, pitch, watchV).negate(), len = clearLen(w.c, dir, watchDist(w));
  w.dist += (len - w.dist) * Math.min(1, dt * (len < w.dist ? 8 : 2)); // 岩が間に入る時は早く寄る
  cam.position.copy(w.c).addScaledVector(dir, w.dist);
  if (!area.solid) cam.position.y = Math.min(-0.3, Math.max(cam.position.y, area.floor(cam.position.x, cam.position.z) + 0.25));
  cam.rotation.set(Math.atan2(w.c.y - cam.position.y, Math.hypot(w.c.x - cam.position.x, w.c.z - cam.position.z)), yaw + Math.PI, 0, 'YXZ');
}
/** 群れ全体が画面に入る距離（縦持ちは横幅が狭いので遠め） */
function watchDist(w: { r: number; zoom: number; g: FishGroup | null }) {
  const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * Math.min(1, cam.aspect * 1.15);
  return (w.r / (half * 0.62) + (w.g?.sp.entry.size ?? 0.2) * 0.6 + 0.25) * w.zoom;
}

// ---------------- 入力と更新
const input = new Input(renderer.domElement, $('stick'), $('knob'));
input.bindButton($('bUp'), 'up', true);
input.bindButton($('bDown'), 'down', true);
let yaw = 0, pitch = -0.1;
const diverVel = new THREE.Vector3();
let lastT = performance.now();
let t = 0, frames = 0, fpsT = 0;
let focusTarget = 4;
const halfBuf = new Uint16Array(4);

// 検査用：入力を差し替えて、描画なしで update を回す（tools/narrow.mjs）
let simIn: { mx: number; my: number; up: boolean; down: boolean; boost: boolean; lx: number } | null = null;
function update(dt: number) {
  input.poll();
  const [lx0, ly] = input.takeLook();
  let lx = lx0;
  if (simIn) { input.moveX = simIn.mx; input.moveY = simIn.my; input.up = simIn.up; input.down = simIn.down; input.boost = simIn.boost; lx = simIn.lx; }
  if (mode === 'dive' && watch) watchStep(dt, lx, ly);
  else if (mode === 'dive') {
    // 操作は本編（Game.ts の updateDiver）と同じ：速さ 2.4 m/s（フィン 1.3 倍）、慣性（1.6/秒でなじむ）、
    // スティックの前後は水平に進み、真上・真下を見ている時だけ見ている向きへ縦にも進む。横は 0.7 倍。
    // 上下ボタンは 0.75 倍。呼吸の上下、横移動で少し傾く、ゆっくりした揺れ。
    yaw -= lx; pitch = Math.max(-1.45, Math.min(1.45, pitch - ly));
    const fwd = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const boosting = input.boost;
    const speed = boosting ? 6 : 2.4 * 1.3;
    const vk = THREE.MathUtils.smoothstep(Math.abs(pitch), (50 * Math.PI) / 180, (70 * Math.PI) / 180);
    const dir = new THREE.Vector3(fwd.x, 0, fwd.z).normalize().multiplyScalar(1 - vk).addScaledVector(fwd, vk);
    const want = new THREE.Vector3().addScaledVector(dir, input.moveY * speed).addScaledVector(right, input.moveX * speed * 0.7);
    if (input.up) want.y += speed * 0.75;
    if (input.down) want.y -= speed * 0.75;
    want.y += Math.sin(t * (Math.PI * 2) / 5.2) * 0.06;
    diverVel.lerp(want, 1 - Math.exp(-dt * (boosting ? 2.4 : 1.6)));
    moveDiver(area, cam.position, diverVel, dt); // 床・天井・岩との当たり（world/diver-move.ts）
    const roll = Math.sin(t * 0.7) * 0.012 + Math.max(-0.06, Math.min(0.06, -input.moveX * 0.06));
    // 本編と同じ向きの付け方（YXZ）。lab の yaw は +Z 向きが 0 なので π を足す
    cam.rotation.set(pitch + Math.sin(t * 0.5) * 0.006, yaw + Math.PI, roll, 'YXZ');
  } else if (viewSp) {
    viewYaw -= lx * 1.2; viewPitch = Math.max(-1.5, Math.min(1.5, viewPitch + ly * 1.2));
    viewSp.c.update(t * [0.15, 0.7, 1.4][viewSwim], viewSwim * 0.5);
    viewSp.obj.rotation.y = viewTurn ? Math.sin(t * 0.5) * 0.9 : 0;
    const dir = new THREE.Vector3(Math.sin(viewYaw) * Math.cos(viewPitch), Math.sin(viewPitch), Math.cos(viewYaw) * Math.cos(viewPitch));
    cam.position.copy(VIEW_AT).addScaledVector(dir, viewDist);
    cam.position.y = Math.min(-0.6, Math.max(area.floor(cam.position.x, cam.position.z) + 0.3, cam.position.y));
    cam.lookAt(VIEW_AT.x, VIEW_AT.y + (viewSp.e.floor ? viewSp.e.size * 0.12 : 0), VIEW_AT.z);
    focusTarget = viewDist; pipe.keep = viewSp.e.size * 0.65;
  } else if (viewGroup) {
    viewYaw -= lx * 1.2; viewPitch = Math.max(-1.5, Math.min(1.5, viewPitch + ly * 1.2));
    const f = viewGroup.fish[0];
    // 泳ぎ：止まる＝ほとんど振らない、速く＝速く大きく。曲がる＝左右へ大きく旋回を繰り返す
    const L = viewGroup.sp.entry.size;
    const target = [0.02, modeOf(viewGroup.sp.entry).view ?? 0.6, 2.2][viewSwim] * L;
    if (viewDen && !!viewGroup.den === (viewSwim === 2)) viewGroup.setDen(viewSwim !== 2);
    f.speed += (target - f.speed) * Math.min(1, dt * 2);
    if (viewTurn) f.yaw = Math.sin(t * 0.9) * 0.9;
    else f.yaw *= 1 - Math.min(1, dt * 2);
    const c = VIEW_AT;
    const dir = new THREE.Vector3(Math.sin(viewYaw) * Math.cos(viewPitch), Math.sin(viewPitch), Math.cos(viewYaw) * Math.cos(viewPitch));
    cam.position.copy(c).addScaledVector(dir, viewDist);
    if (showOld && !oldOnly) cam.position.x += L * 0.8;
    // 水面より上・海底より下に出ない（大きい魚を上から見る時など）
    cam.position.y = Math.min(-0.6, Math.max(area.floor(cam.position.x, cam.position.z) + (viewDen ? 0.06 : 0.3), cam.position.y));
    cam.lookAt(showOld && !oldOnly ? c.clone().add(new THREE.Vector3(L * 0.8, 0, 0)) : c);
    focusTarget = viewDist; pipe.keep = L * 0.65;
  }
  // 群れ
  FishGroup.threat = watch ? scareAt() : mode === 'dive' ? cam.position : null; // 群れを見ている間は、カメラを怖がらない
  roamers.update(dt, cam, mode === 'dive');
  for (const g of groups) g.update(dt);
  if (!OFF.has('groupcull')) cullGroups();
  if (viewGroup) viewGroup.update(dt);
  // 海草を押す物：ダイバーと、近い魚
  const push = area.push;
  if (push) {
    push[0].set(cam.position.x, cam.position.y - 0.3, cam.position.z, 0.7);
    let k = 1;
    for (const g of groups) {
      if (k >= 8) break;
      const f = g.fish[0];
      if (f.pos.distanceToSquared(cam.position) < 400 && f.pos.y - area.floor(f.pos.x, f.pos.z) < 1.2) {
        push[k++].set(f.pos.x, f.pos.y, f.pos.z, g.sp.entry.size * 1.2);
      }
    }
    for (; k < 8; k++) push[k].set(0, -999, 0, 0);
  }
  cam.userData.close = mode === 'view' ? viewDist : undefined;
  area.update?.(t, dt, cam);
}

function frame() {
  if (spotTimer > 0) { spotTimer -= 1 / 60; if (spotTimer <= 0) $('spotname').classList.remove('show'); }
  const now = performance.now(); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  t += dt;
  OPTICS.uTime.value = t;
  caustics.update(t, mobile ? 2 : 1);
  update(dt);
  // 影の範囲はカメラの近くへ
  const sd = sunRefr.clone().multiplyScalar(-1);
  const center = cam.position.clone();
  center.y = Math.min(center.y, -2);
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(sd, 60);
  surface.follow(cam);
  // ピント：観察は魚、泳ぐときは画面の中央の距離（数フレームに 1 回読む）
  if (mode === 'dive' && watch?.g) focusTarget = Math.min(30, watch.dist);
  else if (mode === 'dive' && frames % 6 === 0) {
    const rt = pipe.rtScene;
    renderer.readRenderTargetPixels(rt, Math.floor(rt.width / 2), Math.floor(rt.height / 2), 1, 1, halfBuf);
    const d = THREE.DataUtils.fromHalfFloat(halfBuf[3]) * 1000;
    focusTarget = Math.min(30, Math.max(0.3, d));
  }
  pipe.focus += (focusTarget - pipe.focus) * Math.min(1, dt * 6);
  // 白の調整：深いほど赤が消えるのを、目とカメラが少し補う（完全には戻さない）
  {
    const dep = Math.max(0, -cam.position.y);
    const sg = OPTICS.uSigma.value;
    const w = [sg.x, sg.y, sg.z].map((k) => Math.exp(-k * dep * 0.7) * 0.9 + 0.1);
    const m = Math.max(...w);
    const g = w.map((v) => Math.min(2.5, Math.pow(m / v, 0.45))); // 補いすぎると深さを感じない（青さと暗さは残す）
    const lum = g[0] * 0.25 + g[1] * 0.6 + g[2] * 0.15;
    pipe.finalMat.uniforms.uWB.value.set(g[0] / lum, g[1] / lum, g[2] / lum);
    // 目の慣れ：暗い所では少し明るく見える（深さの暗さを全部は打ち消さない）
    pipe.finalMat.uniforms.uExposure.value = 1.25 * LIGHT.exposure * Math.min(1.6, 1 + dep * 0.03);
  }
  snow.points.visible = SET.snow && (area.env?.particles ?? 1) > 0; // エリアの env.particles が 0 なら浮遊物を描かない（洞窟）
  snow.update(t, cam, pipe.rtScene.height, pipe.rtScene.texture, pipe.rtScene.width, pipe.rtScene.height);
  pipe.dofOn = SET.dof && mode === 'view';
  pipe.farBlur = SET.dof && mode === 'dive';
  renderer.info.reset();
  pipe.render(scene, surfaceScene, cam);
  if (snapReq) snapNow();
  tourStep(dt);
  perfStep(dt);
  frames++;
  fpsT += dt;
  if (fpsT > 1) { $('fps').textContent = `${Math.round(frames / fpsT)} fps`; frames = 0; fpsT = 0; }
  if (mode === 'dive') $('info').textContent = `水深 ${Math.max(0, -cam.position.y).toFixed(1)} m`;
  requestAnimationFrame(frame);
}

void WATER;
setMode('dive');
setArea(q.get('area') && AREAS.some((d) => d.id === q.get('area')) ? q.get('area')! : 'reef', true);
areaFish = fishOf(area.id);
loadAll();
// URL で種と向きが指定されていたら、その画面から始める
if (q.get('fish') && (allById.has(q.get('fish')!) || SPECIALS.some((e) => e.id === q.get('fish')))) {
  openView(q.get('fish')!).then(() => setViewName(q.get('v') ?? 'side'));
}
if (q.get('school')) watchSchool(q.get('school')!); // ?school=sardine でその群れから始める
requestAnimationFrame(frame);

// 検査用（Playwright）
(window as any).__lab = {
  watch: () => watch, watchSchool, schoolIds: () => schoolItems.map((x) => x.id + ':' + x.kind + ':' + x.area + ':' + x.n),
  groups: () => groups, roamers: () => roamers.list,
  openView, setMode, specials: () => SPECIALS.map((s) => s.id), setView: (v: string) => { const a = VIEWS[v]; viewYaw = a[0]; viewPitch = a[1]; },
  setView2: (y: number, p: number, k: number) => { viewYaw = y; viewPitch = p; if (k) viewDist = k * (curEntry()?.size ?? 1); },
  setCam: (x: number, y: number, z: number, yw: number, pt: number) => { cam.position.set(x, y, z); yaw = yw; pitch = pt; },
  setOld: (b: boolean) => { showOld = b; loadOld(); },
  setOldOnly: (b: boolean) => { oldOnly = b; showOld = b; loadOld(); },
  oldReady: () => !showOld || !!viewOld,
  setSwim: (s: number, turn: boolean) => { viewSwim = s; viewTurn = turn; },
  set: (k: string, v: any) => { (SET as any)[k] = v; apply(); },
  ready: () => loadedCount >= areaFish.length,
  loaded: () => loadedCount,
  area: () => area, setArea, gotoSpot, light: LIGHT, applyLight,
  species: (id: string) => loaded.get(id),
  probe: (fx: number, fy: number) => {
    const rt = pipe.rtScene, b = new Uint16Array(4);
    renderer.readRenderTargetPixels(rt, Math.floor(rt.width * fx), Math.floor(rt.height * (1 - fy)), 1, 1, b);
    return Array.from(b).map((v) => THREE.DataUtils.fromHalfFloat(v));
  },
  focus: () => pipe.focus,
  /** 描画なしで n 回 update(dt)。入力は固定（mx 横, my 前後, up/down, lx 旋回）。位置の推移を返す */
  sim: (n: number, dt: number, inp: { mx?: number; my?: number; up?: boolean; down?: boolean; boost?: boolean; lx?: number }, every = 1) => {
    simIn = { mx: inp.mx ?? 0, my: inp.my ?? 0, up: !!inp.up, down: !!inp.down, boost: !!inp.boost, lx: inp.lx ?? 0 };
    if (mode !== 'dive') setMode('dive');
    const out: number[][] = [];
    for (let i = 0; i < n; i++) { update(dt); t += dt; if (i % every === 0) out.push([cam.position.x, cam.position.y, cam.position.z]); }
    simIn = null;
    return out;
  },
  place: (x: number, y: number, z: number, yw: number, pt: number) => { cam.position.set(x, y, z); yaw = yw; pitch = pt; diverVel.set(0, 0, 0); area.update?.(t, 0, cam); },
  /** 1 歩だけ進める（当たり判定の検査用）。[x,y,z,vx,vy,vz] を返す */
  mv: (p: number[], v: number[], dt: number) => {
    const P = new THREE.Vector3(p[0], p[1], p[2]), V = new THREE.Vector3(v[0], v[1], v[2]);
    moveDiver(area, P, V, dt);
    return [P.x, P.y, P.z, V.x, V.y, V.z];
  },
  body: () => BODY,
  pos: () => [cam.position.x, cam.position.y, cam.position.z, yaw, pitch],
};
