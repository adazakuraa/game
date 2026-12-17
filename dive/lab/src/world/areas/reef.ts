// サンゴ礁。白い砂地に岩（サンゴの塊）とサンゴが点在する。
import * as THREE from 'three';
import { Reef, SIZE } from '../reef';
import { buildCorals, buildSeagrass } from '../plants';
import type { Area, AreaCtx } from '../area';

export function buildReefArea(ctx: AreaCtx): Area {
  const reef = new Reef();
  const group = new THREE.Group();
  group.add(reef.group);
  const grass = buildSeagrass(reef, 11, ctx.mobile);
  group.add(grass);
  const ready = buildCorals(reef, ctx.floraBase, ctx.mobile).then((g) => { group.add(g); });
  const flow = reef.uniforms.uFlow;
  return {
    id: 'reef', name: 'サンゴ礁', sub: '色とりどりの魚', group, half: SIZE / 2 - 5,
    floor: (x, z) => reef.floor(x, z),
    rocks: reef.rocks,
    start: { x: -6, z: -30, yaw: 0.3 },
    views: [
      { name: '礁池（浅い砂地）', x: -6, y: -3, z: -50, yaw: 0.3, pitch: -0.1 },
      { name: '根の群れ', x: -20, y: -5, z: 0, yaw: 0.6, pitch: -0.15 },
      { name: '沖の斜面', x: 10, y: -12, z: 40, yaw: 0, pitch: -0.25 },
    ],
    grass,
    push: reef.push,
    update: (t) => { flow.value = t; },
    ready,
  };
}
