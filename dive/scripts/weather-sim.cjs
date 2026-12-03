// weather.ts の weatherOf をそのまま再現し、保証間隔（WEATHER_GAP）ごとの
// 20000 日の実測分布を出す。修正バッチ8 (147) 補足で保証間隔の選定に使用。
// Usage: node scripts/weather-sim.cjs
// 決定的ハッシュのため、結果は probe-batch8-h.cjs の実機測定と完全一致する。
const SHARES = [['sunny', 0.375], ['cloudy', 0.75], ['rain', 0.95], ['storm', 1]];
function hash01(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = (x * 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}
function rawOf(day) {
  const r = hash01(day + 1013);
  for (const [id, cum] of SHARES) if (r < cum) return id;
  return 'storm';
}
function simulate(stormGap, rainGap, N = 20000) {
  const days = [];
  const last = {};
  for (let d = 1; d <= N; d++) {
    let w = d <= 1 ? 'sunny' : rawOf(d);
    if (d > 1) {
      if (w === 'storm' && days[d - 2] === 'storm') w = 'cloudy';
      for (const f of ['storm', 'rain']) {
        const gap = f === 'storm' ? stormGap : rainGap;
        if (w !== f && d - (last[f] ?? 0) >= gap && days[d - 2] !== f && !(f === 'rain' && w === 'storm')) { w = f; break; }
      }
    }
    days.push(w);
    last[w] = d;
  }
  const cnt = { sunny: 0, cloudy: 0, rain: 0, storm: 0 };
  for (const w of days) cnt[w]++;
  const pct = (k) => ((cnt[k] / N) * 100).toFixed(1);
  return { stormGap, rainGap, sunny: pct('sunny'), cloudy: pct('cloudy'), rain: pct('rain'), storm: pct('storm') };
}
for (const [sg, rg] of [[7, 6], [10, 9], [14, 13], [20, 19], [30, 29], [40, 39], [60, 59], [1000000, 999999]]) {
  console.log(JSON.stringify(simulate(sg, rg)));
}
