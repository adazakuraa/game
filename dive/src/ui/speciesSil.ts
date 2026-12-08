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

/**
 * 設定の見本の魚（マダイ）。Wikimedia Commons の写真（Pagrus major ioworld.jpg、CC0）の真横の姿をなぞって、尾びれを描き足した 1 色のシルエット。
 */
const MADAI_PHOTO_SIL: Sil = { url: 'data:image/png;base64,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', ar: 420 / 144 };
export function applySampleFish(el: HTMLElement): void {
  el.style.cssText += `;${maskStyle(MADAI_PHOTO_SIL)}`;
  el.classList.add('sil');
}
