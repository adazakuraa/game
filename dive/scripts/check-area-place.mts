/**
 * エリア配置表（src/world/areaPlace.ts）の検査と、ランドマークの所属一覧（エリア移植 PR-3）。
 * Usage（dive/ で）: npx tsx scripts/check-area-place.mts [--list]
 *  1. 箱＋接続帯が世界の中に収まり、箱どうしの接続帯が重ならない
 *  2. 箱の中心が、今の世界のゾーン（zoneAt）と同じ名前の場所にある
 *  3. 高さ場の置き換え（areaHeight.ts）が、箱の外では今の地形と同じで、帯をまたいで連続する
 *  4. --list：ダイブポイント・写真スポット・宝箱・固定の光景が、どのエリアの箱／帯に入るか（エリア別 PR の確認表）
 */
import { AREA_BAND, AREA_LIP, AREA_PLACE, areaAt, areaWeight, distOutside } from '../src/world/areaPlace.ts';
import { clearAreaHeights, registerAreaHeight } from '../src/world/areaHeight.ts';
import { DIVE_POINTS, heightAt, heightAtBase, WORLD, zoneAt } from '../src/world/layout.ts';

let bad = 0;
const ng = (m: string) => { bad++; console.log('NG: ' + m); };

// 1
for (const a of AREA_PLACE) {
  const r = a.half + AREA_BAND;
  if (a.cx - r < WORLD.minX || a.cx + r > WORLD.maxX || a.cz - r < WORLD.minZ || a.cz + r > WORLD.maxZ) ng(`${a.id}: 箱＋帯が世界の外にはみ出す`);
}
for (let i = 0; i < AREA_PLACE.length; i++) for (let j = i + 1; j < AREA_PLACE.length; j++) {
  const A = AREA_PLACE[i], B = AREA_PLACE[j];
  const gx = Math.abs(A.cx - B.cx) - A.half - B.half, gz = Math.abs(A.cz - B.cz) - A.half - B.half;
  const gap = Math.max(gx, gz); // 箱どうしのあいだ（軸ごとの大きい方）
  const linked = (A.id === 'bluehole' && B.id === 'cave') || (A.id === 'cave' && B.id === 'bluehole'); // 横穴でつながる組は重なってよい
  if (!linked && gap < 2 * AREA_BAND) ng(`${A.id} と ${B.id}: あいだ ${gap.toFixed(0)} m（帯 2 本分 ${2 * AREA_BAND} m 未満）`);
}
// 2
for (const a of AREA_PLACE) {
  const z = zoneAt(a.cx, a.cz);
  if (z !== a.id) console.log(`注: ${a.id} の箱の中心は今のゾーン上では「${z}」（${a.note}）`);
}
// 3
{
  for (const a of AREA_PLACE) {
    clearAreaHeights();
    const probe = [[a.cx + a.half + AREA_BAND + 5, a.cz], [a.cx, a.cz + a.half + AREA_BAND + 5], [a.cx - a.half - AREA_BAND - 5, a.cz - a.half]];
    registerAreaHeight(a, () => -12);
    for (const [x, z] of probe) if (Math.abs(heightAt(x, z) - heightAtBase(x, z)) > 1e-9) ng(`${a.id}: 帯の外で今の地形と違う (${x},${z})`);
    if (Math.abs(heightAt(a.cx, a.cz) - -12) > 1e-9) ng(`${a.id}: 箱の中心が lab の床にならない`);
    // 帯をまたぐ連続性：東向きに 0.25 m ずつ、箱の中から帯の外まで。重みの変化は帯幅あたり最大 1.5 倍の傾き以内、
    // 高さ = 今の地形 + (lab の床 − 今の地形) × 重み に一致
    let prevW = areaWeight(a, a.cx + a.half - 4, a.cz);
    for (let x = a.cx + a.half - 4 + 0.25; x <= a.cx + a.half + AREA_BAND + 6; x += 0.25) {
      const w = areaWeight(a, x, a.cz);
      if (Math.abs(w - prevW) > (1.5 / (AREA_BAND - AREA_LIP)) * 0.25 + 1e-9) { ng(`${a.id}: 帯の重みが跳ぶ (x=${x})`); break; }
      const b0 = heightAtBase(x, a.cz), want = b0 + (-12 - b0) * w;
      if (Math.abs(heightAt(x, a.cz) - want) > 1e-9) { ng(`${a.id}: 帯の高さが 今の地形＋(lab−今)×重み に一致しない (x=${x})`); break; }
      prevW = w;
    }
  }
  clearAreaHeights();
}
console.log(bad === 0 ? `OK: エリア配置表 ${AREA_PLACE.length} 件（箱が世界に収まる・帯が重ならない・置き換えが連続）` : `NG ${bad} 件`);

// 4
if (process.argv.includes('--list')) {
  const { SPOTS } = await import('../src/game/spots.ts');
  const { CHESTS: CHEST_DEFS } = await import('../src/game/chests.ts');
  const where = (x: number, z: number) => {
    const hits = AREA_PLACE.map((a) => ({ a, d: distOutside(a, x, z) })).filter((h) => h.d < AREA_BAND).sort((p, q) => p.d - q.d);
    if (!hits.length) return '（箱の外＝今の地形）';
    const h = hits[0];
    return h.d === 0 ? `${h.a.id} の箱の中（ローカル ${(x - h.a.cx).toFixed(0)},${(z - h.a.cz).toFixed(0)}）` : `${h.a.id} の帯（箱の外 ${h.d.toFixed(0)} m）`;
  };
  console.log('\n## ダイブポイント');
  for (const d of DIVE_POINTS) console.log(`- ${d.id} (${d.x},${d.z}): ${where(d.x, d.z)}`);
  console.log('\n## 写真スポット');
  for (const s of SPOTS) console.log(`- ${s.id} (${s.x},${s.z}): ${where(s.x, s.z)}`);
  if (CHEST_DEFS.length) { console.log('\n## 宝箱'); for (const c of CHEST_DEFS) console.log(`- ${c.id} (${c.x},${c.z}): ${where(c.x, c.z)}`); }
  void areaAt; void areaWeight;
}
process.exit(bad === 0 ? 0 : 1);
