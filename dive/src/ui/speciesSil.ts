import * as THREE from 'three';
import { speciesBodyGeometry } from '../life/creatures';
import { SPECIES, SPECIES_BY_ID } from '../life/species';
import { silhouetteHtml } from './silhouettes';

/**
 * ゲームに入っている実際の生き物の体（手続きモデル）を、真っ黒の 1 色で描いたシルエット画像。
 * いちばん薄い方向から見る（魚は真横、エイ・ウミガメは真上）。1 度作った種は覚えておく。
 */
type Sil = { url: string; ar: number };
const cache = new Map<string, Sil | null>();
let rend: THREE.WebGLRenderer | null = null;

export function speciesSilhouette(id: string): Sil | null {
  if (cache.has(id)) return cache.get(id)!;
  let out: Sil | null = null;
  const def = SPECIES_BY_ID.get(id);
  if (def) {
    try { out = render(def); } catch { out = null; }
  }
  cache.set(id, out);
  return out;
}

function render(def: NonNullable<ReturnType<typeof SPECIES_BY_ID.get>>): Sil | null {
  const geo = speciesBodyGeometry(def);
  try {
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const ext = [size.x, size.y, size.z];
    const view = ext.indexOf(Math.min(...ext)); // 見る向き（いちばん薄い軸）
    const rest = [0, 1, 2].filter((k) => k !== view);
    // 画面の横＝残りの軸のうち長いほう、縦＝短いほう（魚なら横＝体長・縦＝体高）
    const [hz, vt] = ext[rest[0]] >= ext[rest[1]] ? [rest[0], rest[1]] : [rest[1], rest[0]];
    const W = ext[hz], H = ext[vt];
    if (!(W > 0) || !(H > 0)) return null;
    const ar = Math.min(6, Math.max(0.25, W / H));
    const PX = 256, w = PX, h = Math.max(24, Math.round(PX / ar));
    if (!rend) {
      rend = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      rend.setClearColor(0x000000, 0);
    }
    rend.setSize(w, h, false);
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    const cam = new THREE.OrthographicCamera(-W / 2 * 1.04, W / 2 * 1.04, H / 2 * 1.04, -H / 2 * 1.04, 0.01, 100);
    cam.position.copy(c).addScaledVector(axes[view], 10);
    cam.up.copy(axes[vt]);
    cam.lookAt(c);
    // 画面の右が +hz 向きになるよう、向きによって左右が反転する場合はそのまま（シルエットなので向きは問わない）
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    scene.add(mesh);
    rend.render(scene, cam);
    const url = rend.domElement.toDataURL('image/png');
    (mesh.material as THREE.Material).dispose();
    return { url, ar: w / h };
  } finally { geo.dispose(); }
}

const maskStyle = (s: Sil): string => `--m:url(${s.url});aspect-ratio:${s.ar.toFixed(3)}`;

/** そのエリアにいる実際の生き物から、大きさのばらけた 3〜4 種を選ぶ（毎回同じ顔ぶれ） */
function pickSpecies(zone: string): string[] {
  const list = SPECIES.filter((d) => d.zone === zone && !d.weather).sort((a, b) => b.size - a.size);
  if (!list.length) return [];
  const n = Math.min(4, list.length);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push(list[Math.round((i * (list.length - 1)) / Math.max(1, n - 1))].id);
  return [...new Set(ids)];
}

const SPOTS = [
  { x: 16, y: 24, w: 30 }, { x: 56, y: 38, w: 22 }, { x: 30, y: 58, w: 17 }, { x: 70, y: 16, w: 14 },
];

/** ホームの「大きな一枚」に浮かべるシルエット。作れなければ従来の絵にする */
export function areaSilhouetteHtml(areaId: string, zone: string): string {
  const sils = pickSpecies(zone).map((id) => speciesSilhouette(id)).filter((x): x is Sil => !!x);
  if (!sils.length) return silhouetteHtml(areaId);
  return sils.map((s, i) => {
    const p = SPOTS[i];
    return `<div class="hh-sil" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;animation-delay:${-i * 1.7}s;${maskStyle(s)}"></div>`;
  }).join('');
}

/** 設定の見本の魚（マダイ） */
export function applySampleFish(el: HTMLElement): void {
  const s = speciesSilhouette('madai');
  if (!s) return;
  el.style.cssText += `;${maskStyle(s)}`;
  el.classList.add('sil');
}
