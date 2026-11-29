import * as THREE from 'three';

/**
 * F4-104：写真スポットの被写体と光景の主役を、ふつうの生き物・景色と見分けられるようにする目印。
 * ウニ漁の対象（近づくと縁が光り、狙うと名前が出る）の流儀に寄せ、(1) 対象のまわりに色つきの光の輪
 * （スポットは水色・光景は金色。ミニマップの円と同じ色）、粒子だけの光景には光の柱、(2) レチクルに名前、の 2 つ。
 * 輪は遠くからでも同じ大きさに見え、脈打つ。近づくと薄くなって、撮影のじゃまをしない。
 */
export const MARK = {
  /** 【見える距離】m：これより遠い対象には出さない（円のヒントは 45m。見どころの焦点まで届くように少し長く） */
  maxDist: 70,
  /** 【薄くなる距離】m：これより近いと最小の濃さまで薄くなる */
  nearDist: 4,
  /** 【濃さ】最大・最小 */
  alphaMax: 0.62, alphaMin: 0.16,
  /** 【輪の大きさ】距離あたりの比（画面での大きさをそろえる）と最小の半径 m */
  ringPerM: 0.085, ringMin: 1.6,
  /** 【光の柱】高さ m・幅 m */
  pillarH: 16, pillarW: 2.4,
  /** 色：写真スポット（水色）・光景（金色） */
  spotColor: 0x78ebff, sceneColor: 0xffc83c,
};

export type MarkKind = 'spot' | 'scene';
export type MarkItem = { key: string; kind: MarkKind; pos: THREE.Vector3; pillar?: boolean };

function ringTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 28, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function pillarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 128;
  const x = c.getContext('2d')!;
  const h = x.createLinearGradient(0, 0, 32, 0);
  h.addColorStop(0, 'rgba(255,255,255,0)');
  h.addColorStop(0.5, 'rgba(255,255,255,1)');
  h.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = h;
  x.fillRect(0, 0, 32, 128);
  // fade out toward the top
  x.globalCompositeOperation = 'destination-in';
  const v = x.createLinearGradient(0, 0, 0, 128);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.35, 'rgba(0,0,0,0.7)');
  v.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = v;
  x.fillRect(0, 0, 32, 128);
  return new THREE.CanvasTexture(c);
}

type Mark = { ring: THREE.Sprite; pillar: THREE.Mesh | null; alpha: number };

export class TargetMarks {
  readonly group = new THREE.Group();
  private marks = new Map<string, Mark>();
  private ringTex = ringTexture();
  private pillarTex = pillarTexture();

  private make(item: MarkItem): Mark {
    const color = item.kind === 'spot' ? MARK.spotColor : MARK.sceneColor;
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ringTex, color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
    ring.renderOrder = 20;
    this.group.add(ring);
    let pillar: THREE.Mesh | null = null;
    if (item.pillar) {
      pillar = new THREE.Mesh(new THREE.PlaneGeometry(MARK.pillarW, MARK.pillarH), new THREE.MeshBasicMaterial({ map: this.pillarTex, color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
      pillar.renderOrder = 19;
      this.group.add(pillar);
    }
    return { ring, pillar, alpha: 0 };
  }

  /** Show exactly these marks (others are removed). `time` pulses them. */
  update(time: number, cam: THREE.Camera, items: MarkItem[]): void {
    const keep = new Set<string>();
    for (const it of items) {
      let m = this.marks.get(it.key);
      if (!m) { m = this.make(it); this.marks.set(it.key, m); }
      keep.add(it.key);
      const d = cam.position.distanceTo(it.pos);
      const far = Math.max(0, Math.min(1, (MARK.maxDist - d) / 20)); // fades in over the last 20 m
      const near = Math.max(0, Math.min(1, (d - MARK.nearDist) / 8));
      const pulse = 0.82 + 0.18 * Math.sin(time * 3.2 + it.key.length);
      m.alpha = (MARK.alphaMin + (MARK.alphaMax - MARK.alphaMin) * near) * far * pulse;
      const r = Math.max(MARK.ringMin, d * MARK.ringPerM);
      m.ring.visible = m.alpha > 0.005;
      m.ring.position.copy(it.pos);
      m.ring.scale.set(r * 2, r * 2, 1);
      (m.ring.material as THREE.SpriteMaterial).opacity = m.alpha;
      if (m.pillar) {
        m.pillar.visible = m.ring.visible;
        m.pillar.position.set(it.pos.x, it.pos.y + MARK.pillarH / 2, it.pos.z);
        m.pillar.rotation.y = Math.atan2(cam.position.x - it.pos.x, cam.position.z - it.pos.z);
        (m.pillar.material as THREE.MeshBasicMaterial).opacity = m.alpha * 0.8;
      }
    }
    for (const [k, m] of this.marks) {
      if (keep.has(k)) continue;
      this.group.remove(m.ring);
      (m.ring.material as THREE.Material).dispose();
      if (m.pillar) { this.group.remove(m.pillar); m.pillar.geometry.dispose(); (m.pillar.material as THREE.Material).dispose(); }
      this.marks.delete(k);
    }
  }

  clear(): void { this.update(0, new THREE.PerspectiveCamera(), []); }

  /** テスト用：出ている目印（key・濃さ） */
  info(): { key: string; alpha: number; pillar: boolean }[] {
    return [...this.marks].filter(([, m]) => m.ring.visible).map(([key, m]) => ({ key, alpha: +m.alpha.toFixed(3), pillar: !!m.pillar }));
  }
}
