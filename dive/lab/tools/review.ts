// 全種の点検用：lab と同じ組み立て（loadSpecies・FishGroup・魚の材質）を、水・景色なしで 5 方向から描く。
// 1 種 1 秒以下で済むので、全種を漏れなく見られる（tools/audit.mjs は水ごと描くので 1 種 30〜50 秒）。
// 使い方は tools/review.mjs。
import * as THREE from 'three';
import { FishGroup, loadSpecies, type SpeciesEntry } from '../src/fish/fishes';
import { FINPASS, FIN_LAYER } from '../src/fish/finpass';
import { OPTICS } from '../src/water/optics';

// ?front：正面だけを大きく（顔の点検用。review.mjs では FRONT=1）
const FRONT = new URLSearchParams(location.search).has('front');
const H = FRONT ? 360 : 230;
// [名前, 幅, 横の角, 縦の角]。角は lab の観察モードと同じく、カメラの向き（魚の頭は +z）
const VIEWS: [string, number, number, number][] = FRONT ? [['front', 360, 0, 0], ['face', 420, -0.5, 0.08]] : [
  ['side', 400, -Math.PI / 2, 0], ['front', 230, 0, 0], ['top', 400, -Math.PI / 2, 1.55], ['quarter', 330, -0.75, 0.25], ['rear', 330, -2.4, 0.35],
];
const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
const W = VIEWS.reduce((a, v) => a + v[1], 0);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setScissorTest(true);
OPTICS.uCausticOn.value = 0;
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
OPTICS.uCaustic.value = white;

async function reviewFish(e: SpeciesEntry, amp = 0, breath = false) {
  const sp = await loadSpecies('/lab/plates/', e);
  const g = new FishGroup(sp, 1, { center: new THREE.Vector3(0, -0.5, 0), radius: 0.01, floor: () => -100, top: 0 }, () => 0.5, false);
  g.hover = true;
  // lab の材質はアルファに距離を書く（後処理の霧用）。ここでは後処理が無いので 1 に戻す
  const prev = sp.material.onBeforeCompile;
  sp.material.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor.a = clamp(distance(vWPos, cameraPosition) / 1000.0, 0.0, 1.0);', 'gl_FragColor.a = 1.0;');
  };
  if (sp.fin) { FINPASS.uBgOn.value = 2; sp.fin.material.transparent = true; } // ここは後処理が無いので、ひれはふつうの半透明で
  g.update(0.001);
  const f = g.fish[0];
  f.yaw = 0; f.pitch = 0; f.pos.set(0, -0.5, 0); f.hist.fill(0);
  g.update(0.0001);
  const sw = g.mesh.geometry.getAttribute('iSwim') as THREE.InstancedBufferAttribute;
  sw.setXYZW(0, 1.2, amp, 0, 0); sw.needsUpdate = true;
  if (!breath) (g.mesh.geometry.getAttribute('iVar') as THREE.InstancedBufferAttribute).setXYZW(0, 0, 0, 0, 0); // 口とえらを閉じた姿
  const bd = g.mesh.geometry.getAttribute('iBend') as THREE.InstancedBufferAttribute;
  bd.setXYZW(0, 0, 0, 0, 0); bd.needsUpdate = true;
  if (breath) { const vr = g.mesh.geometry.getAttribute('iVar') as THREE.InstancedBufferAttribute; vr.setXYZW(0, 1.2, 0, 0, 1); vr.needsUpdate = true; }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2f5f78);
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.4); sun.position.set(-0.8, 1.6, 0.7); scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xc8e6ff, 0x59626b, 1.6));
  scene.add(g.mesh);
  const bb = sp.geometry.boundingBox ?? (sp.geometry.computeBoundingBox(), sp.geometry.boundingBox!);
  const c = bb.getCenter(new THREE.Vector3()).multiplyScalar(sp.scale), s = bb.getSize(new THREE.Vector3()).multiplyScalar(sp.scale);
  c.y -= 0.5;
  let x = 0;
  for (const [, w, yaw, pitch] of VIEWS) {
    const cam = new THREE.PerspectiveCamera(16, w / H, 0.001, 1000);
    const spanW = Math.abs(Math.sin(yaw)) * s.z + Math.abs(Math.cos(yaw)) * s.x;
    const spanH = Math.cos(pitch) * s.y + Math.sin(pitch) * (Math.abs(Math.sin(yaw)) * s.x + Math.abs(Math.cos(yaw)) * s.z);
    const t = Math.tan((16 * Math.PI) / 360);
    const depth = (Math.abs(Math.cos(yaw)) * s.z + Math.abs(Math.sin(yaw)) * s.x) / 2;
    const dist = Math.max(spanH / 2 / t, spanW / 2 / t / (w / H)) * 1.1 + depth;
    cam.layers.enable(FIN_LAYER);
    cam.near = dist * 0.05; cam.far = dist * 10; cam.updateProjectionMatrix(); // 近すぎる near だと奥行きの精度が足りず、薄い翼に裏の色がにじむ
    cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * dist, c.y + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    if (pitch > 1.5) cam.up.set(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0);
    cam.lookAt(c);
    renderer.setViewport(x, 0, w, H); renderer.setScissor(x, 0, w, H);
    renderer.render(scene, cam);
    x += w;
  }
  const out = canvas.toDataURL('image/jpeg', 0.9);
  // 形の数値：体の最大の幅・高さ（体長比）
  const hw = [0.05, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((q) => +(2 * sp.build.halfWidth(q) / sp.build.length).toFixed(3));
  sp.geometry.dispose(); sp.material.dispose(); g.mesh.geometry.dispose();
  return { img: out, hw };
}
(window as any).reviewFish = reviewFish;
(window as any).reviewReady = true;
