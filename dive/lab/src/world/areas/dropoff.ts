// ドロップオフ／沖（作成中。仮の平らな砂地）。この 1 ファイルがこのエリアの全部：地形・岩・植物・水の色・見どころ。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../area';

export function buildDropoffArea(_ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const g = new THREE.PlaneGeometry(160, 160, 1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x9a9070, roughness: 1 }));
  m.position.y = -8;
  group.add(m);
  return {
    id: 'dropoff', name: 'ドロップオフ／沖', sub: '大物と出会う', group, half: 75,
    floor: () => -8,
    rocks: [],
    start: { x: 0, z: 0, yaw: 0 },
    views: [{ name: '中央', x: 0, y: -6, z: 0, yaw: 0, pitch: -0.1 }],
  };
}
