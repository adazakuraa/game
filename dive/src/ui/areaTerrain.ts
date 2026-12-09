/**
 * エリア選択（フィルムのコマ）の地形のシルエット（2026-12-09）。各エリアの地形の特徴を、コマの下半分に暗い色で入れる。
 * 名前の文字は白でコマの下端に出るので、暗いシルエットの上に重なって読みやすいまま。viewBox は 84×62（コマの大きさ）。
 */
const INK = 'rgba(2,14,26,0.55)';

const PATHS: Record<string, string> = {
  // 浅瀬：ゆるい砂の起伏と海草
  lagoon: `<path d="M0 50 Q20 44 42 48 T84 46 V62 H0Z"/><path d="M14 49 L12 38 L16 49Z M20 48 L21 36 L24 48Z M62 47 L60 37 L65 47Z M69 47 L72 38 L73 47Z"/>`,
  // サンゴ礁：丸みのあるサンゴの群れ
  reef: `<path d="M0 52 Q6 40 12 46 Q16 34 24 44 Q30 38 36 48 Q44 32 52 44 Q60 36 66 46 Q74 38 84 48 V62 H0Z"/>`,
  // 岩礁：ごつごつした岩
  rocky: `<path d="M0 54 L8 40 L14 46 L22 30 L30 44 L38 36 L46 50 L56 32 L64 46 L72 38 L84 52 V62 H0Z"/>`,
  // ドロップオフ：浅い棚と、切り立った壁、その先の深み
  dropoff: `<path d="M0 36 H33 Q40 38 42 48 L44 62 H0Z"/><path d="M46 62 L84 56 V62Z"/>`,
  // 流氷：上から垂れる氷と、低い海底
  cold: `<path d="M0 0 H84 V10 L74 22 L66 8 L56 26 L46 6 L34 18 L22 4 L10 16 L0 8Z"/><path d="M0 58 Q40 54 84 58 V62 H0Z"/>`,
  // 遺跡：階段状のピラミッド
  ruins: `<path d="M0 56 H18 V50 H26 V44 H32 V38 H38 V32 H46 V38 H52 V44 H58 V50 H66 V56 H84 V62 H0Z"/>`,
  // ブルーホール：浅い棚に開いた丸い穴
  bluehole: `<path d="M0 36 H20 C22 54 30 62 42 62 H0Z"/><path d="M84 36 H64 C62 54 54 62 42 62 H84Z"/>`,
  // 洞窟：岩のかたまりに開いたアーチ
  cave: `<path d="M0 62 V26 Q10 20 20 24 Q30 16 42 18 Q54 16 64 24 Q76 20 84 26 V62 H62 V46 Q62 34 42 34 Q22 34 22 46 V62Z"/>`,
  // 海藻の森：水面へのびるケルプ
  kelp: `<path d="M0 58 H84 V62 H0Z M10 60 C6 46 14 34 8 12 L11 12 C17 34 9 46 14 60Z M30 60 C26 44 34 30 28 8 L31 8 C37 30 29 44 34 60Z M52 60 C48 46 56 32 50 14 L53 14 C59 32 51 46 56 60Z M72 60 C68 46 76 36 70 18 L73 18 C79 36 71 46 76 60Z"/>`,
  // 河口：マングローブの根と干潟
  estuary: `<path d="M0 54 Q42 50 84 54 V62 H0Z"/><path d="M8 54 Q12 36 18 54 M24 54 Q28 30 34 54 M44 54 Q48 34 54 54 M62 54 Q67 28 73 54" style="fill:none;stroke:${INK};stroke-width:2.4"/>`,
  // 川：段になった瀬と岩
  river: `<path d="M0 34 H30 V42 H48 V50 H66 V58 H84 V62 H0Z"/><circle cx="20" cy="52" r="5"/><circle cx="40" cy="57" r="4"/>`,
  // 深海：なだらかな海底と、そびえる噴出孔
  deep: `<path d="M0 56 Q30 52 40 44 L43 28 L46 28 L48 44 Q58 52 84 58 V62 H0Z"/>`,
};

export function areaTerrainSvg(id: string): string {
  const p = PATHS[id];
  if (!p) return '';
  return `<svg class="ter" viewBox="0 0 84 62" preserveAspectRatio="none" aria-hidden="true" style="fill:${INK}">${p}</svg>`;
}
