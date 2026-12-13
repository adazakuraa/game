// 自動生成：scripts/gen-flora-manifest.mjs（手で編集しない）
export type FloraFile = { bytes: number; tris: number };
export type FloraEntry = { slot: string; variant: number; v: string; std: FloraFile; far: FloraFile | null; sway: boolean; v3?: { v: string; std: FloraFile; far: FloraFile | null } };
export const FLORA_MANIFEST: FloraEntry[] = [
  { slot: 'anemone', variant: 1, v: 'a57baba8', std: { bytes: 77844, tris: 2464 }, far: { bytes: 16064, tris: 428 }, sway: false },
  { slot: 'anemone', variant: 2, v: '73ccfa1e', std: { bytes: 74524, tris: 2352 }, far: { bytes: 16212, tris: 428 }, sway: false },
  { slot: 'brain', variant: 1, v: '417ac7d9', std: { bytes: 81884, tris: 768 }, far: { bytes: 32200, tris: 216 }, sway: false, v3: { v: '9ab4a586', std: { bytes: 273824, tris: 5440 }, far: { bytes: 36436, tris: 360 } } },
  { slot: 'branch-1', variant: 1, v: '3124005c', std: { bytes: 50096, tris: 888 }, far: { bytes: 13288, tris: 220 }, sway: false },
  { slot: 'branch-2', variant: 1, v: '3124005c', std: { bytes: 50096, tris: 888 }, far: { bytes: 13288, tris: 220 }, sway: false },
  { slot: 'branch-3', variant: 1, v: '5225a515', std: { bytes: 44028, tris: 798 }, far: { bytes: 13912, tris: 232 }, sway: false },
  { slot: 'bush', variant: 1, v: 'b6bf377d', std: { bytes: 50852, tris: 848 }, far: { bytes: 15672, tris: 220 }, sway: false, v3: { v: 'd535425b', std: { bytes: 244936, tris: 5031 }, far: { bytes: 18628, tris: 272 } } },
  { slot: 'carpet-brain', variant: 1, v: '417ac7d9', std: { bytes: 81884, tris: 768 }, far: { bytes: 32200, tris: 216 }, sway: false, v3: { v: '9ab4a586', std: { bytes: 273824, tris: 5440 }, far: { bytes: 36436, tris: 360 } } },
  { slot: 'carpet-bush', variant: 1, v: 'b6bf377d', std: { bytes: 50852, tris: 848 }, far: { bytes: 15672, tris: 220 }, sway: false, v3: { v: 'd535425b', std: { bytes: 244936, tris: 5031 }, far: { bytes: 18628, tris: 272 } } },
  { slot: 'carpet-plate', variant: 1, v: '42fb5e72', std: { bytes: 64448, tris: 686 }, far: { bytes: 26924, tris: 250 }, sway: false },
  { slot: 'carpet-stag', variant: 1, v: '5225a515', std: { bytes: 44028, tris: 798 }, far: { bytes: 13912, tris: 232 }, sway: false },
  { slot: 'carpet-stag', variant: 2, v: '3124005c', std: { bytes: 50096, tris: 888 }, far: { bytes: 13288, tris: 220 }, sway: false },
  { slot: 'fan', variant: 1, v: '9298820a', std: { bytes: 79032, tris: 524 }, far: { bytes: 37180, tris: 274 }, sway: false },
  { slot: 'fan', variant: 2, v: 'b4a91454', std: { bytes: 57588, tris: 424 }, far: { bytes: 24584, tris: 164 }, sway: false },
  { slot: 'kelp-giant', variant: 1, v: 'e5a2ffc5', std: { bytes: 15548, tris: 262 }, far: { bytes: 6856, tris: 83 }, sway: false },
  { slot: 'table', variant: 1, v: 'b1c6b71b', std: { bytes: 82972, tris: 810 }, far: { bytes: 23676, tris: 218 }, sway: false, v3: { v: 'bcb1abd2', std: { bytes: 284516, tris: 5902 }, far: { bytes: 32068, tris: 636 } } },
  { slot: 'tubeworm', variant: 1, v: '4d7e8dba', std: { bytes: 169256, tris: 2532 }, far: { bytes: 36432, tris: 296 }, sway: false },
  { slot: 'yagi', variant: 1, v: 'c8c69c15', std: { bytes: 121392, tris: 2352 }, far: { bytes: 40568, tris: 773 }, sway: false },
  { slot: 'yagi', variant: 2, v: '4c38c011', std: { bytes: 116788, tris: 2352 }, far: { bytes: 38788, tris: 773 }, sway: false },
];
