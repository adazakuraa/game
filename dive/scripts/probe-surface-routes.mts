/**
 * S-5 ⑤：港から全エリアの行き先まで、航路の上が（船首・中心・船尾の 3 点とも）draft より深いかを 1m 刻みで調べる。
 * Usage（dive/ で）: npx tsx scripts/probe-surface-routes.mts
 */
import { chartHeightAt, DIVE_POINTS } from '../src/world/layout';
import { routeFor } from '../src/ui/transit';
import { siteOfPoint } from '../src/game/diveSite';
import { BOAT } from '../src/game/boatSim';

let bad = 0;
for (const dp of DIVE_POINTS) {
  const goal = siteOfPoint(dp).boat;
  const r = routeFor(dp.id, goal);
  let worst = -99, wz = 0, wx = 0;
  for (let d = 0; d <= r.len; d += 1) {
    const u = d / r.len, a = r.pos(u), b = r.pos(Math.min(1, u + 1 / r.len));
    const h = Math.atan2(b.x - a.x, b.z - a.z);
    for (const off of [BOAT.bow, 0, -BOAT.stern]) {
      const x = a.x + Math.sin(h) * off, z = a.z + Math.cos(h) * off;
      const y = chartHeightAt(x, z);
      if (y > worst) { worst = y; wx = x; wz = z; }
    }
  }
  const ok = worst <= -BOAT.draft;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${dp.id.padEnd(9)} len=${r.len.toFixed(0)}m 最も浅い点 ${worst.toFixed(2)}m @(${wx.toFixed(0)},${wz.toFixed(0)})`);
}
console.log(bad ? `${bad} 件の航路が浅い` : '全航路が通れる');
process.exit(bad ? 1 : 0);
