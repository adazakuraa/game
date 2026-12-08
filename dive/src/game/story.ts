/**
 * The main thread: a beginner underwater photographer working for the marine magazine 『月刊うみなか』,
 * aiming for the cover. Each chapter is one clear goal the player can read on the boat; finishing it pays,
 * praises, and hands over the next goal (and sometimes a chart to a place that is hard to find alone).
 * Some chapters ask for a special sight (a 特別な光景): staged the first time so the player is sure to
 * meet it, then left to chance.
 */

export type SceneId = 'whalesleep' | 'spawning' | 'baitball' | 'mantatrain' | 'whaleshark' | 'humpback' | 'dolphins' | 'hammers' | 'noctiluca' | 'orcas' | 'tornado' | 'mantanight' | 'lanternrise' | 'flashlight' | 'akameeyes' | 'ayurun';

/**
 * Rare, photogenic sights (achievements). Each has the dive points where it can happen, day or night,
 * the chance per dive and the species that stars in it. Two are staged once by the story; the rest are
 * met by luck. Seeing one is announced ("something is out there…") before it comes into view.
 */
export const SCENES: Record<SceneId, { name: string; desc: string; pay: number; chance: number; points: string[]; night?: boolean; star?: string; n?: number; hint: string; sense: string; zoom: string; note: string }> = {
  whalesleep: { name: '縦になって眠るマッコウクジラ', desc: '沖の水深15m付近で、数頭のマッコウクジラが頭を上にして立ったまま眠っている。息継ぎの合間の、ほんの十数分の眠り。', pay: 20000, chance: 0.12, points: ['dropoff'], star: 'makkou', n: 3, night: true, hint: '沖の大海原・夜', sense: '青い海の向こうに、黒い柱のような影が立っている…', zoom: 'マッコウクジラが縦になって眠っているぞ', note: '「ドロップオフの先、青一色の沖。水深 15m あたりで、大きな影が何本も縦に並んで動かなかった。夜のことだ」' },
  spawning: { name: 'サンゴの一斉産卵', desc: '初夏の満月の夜、サンゴ礁のサンゴが一斉に卵の粒を放ち、海がピンクの雪のように舞い上がる。', pay: 16000, chance: 0.2, points: ['reef'], night: true, hint: 'サンゴ礁・夜', sense: '水の中に、ピンク色の粒が舞いはじめた…', zoom: 'サンゴが一斉に産卵しているぞ', note: '「満月のころの夜、サンゴ礁の真ん中。サンゴがいっせいにピンクの粒を放って、雪が逆さに降るようだった」' },
  baitball: { name: 'イワシのベイトボール', desc: '大型魚に追われたマイワシの大群が、身を守るためにぎゅっと固まって球になり、銀色に渦巻く。', pay: 12000, chance: 0.14, points: ['dropoff'], star: 'sardine', n: 200, hint: 'ドロップオフ／沖・昼', sense: '遠くで何かが銀色にきらめいている…', zoom: 'イワシのベイトボールだぞ', note: '「昼の沖。銀色の球がぐるぐる回っていて、そのまわりを大きな魚が何度も突っ込んでいた」' },
  mantatrain: { name: 'マンタトレイン', desc: '繁殖期の雄のマンタたちが、雌の後ろに一列になってついて泳ぐ「トレイン」。', pay: 14000, chance: 0.1, points: ['dropoff', 'reef'], star: 'manta', n: 4, hint: 'ドロップオフ・サンゴ礁', sense: '大きな影がいくつも連なって近づいてくる…', zoom: 'マンタが一列になって泳いでいるぞ', note: '「ドロップオフかサンゴ礁の上を、大きなマンタが何枚も一列になって通っていった」' },
  whaleshark: { name: '立ち泳ぎで食事するジンベエザメ', desc: '水面近くで体を縦にして、口を大きく開けて海水ごとプランクトンを吸い込む。', pay: 14000, chance: 0.1, points: ['dropoff'], star: 'whaleshark', n: 1, hint: '沖の大海原・昼', sense: '水面の近くに、巨大な影が縦に浮かんでいる…', zoom: 'ジンベエザメが立ち泳ぎで食事しているぞ', note: '「昼の沖の水面ちかく。斑点のある巨大な魚が、体を立てて口を大きく開けていた」' },
  humpback: { name: 'ザトウクジラの親子', desc: '冬の暖かい海で生まれた子クジラが、母クジラに寄り添ってゆっくり泳ぐ。', pay: 15000, chance: 0.08, points: ['dropoff'], star: 'humpback', n: 2, hint: '沖の大海原', sense: '遠くからクジラの歌が聞こえる…', zoom: 'ザトウクジラの親子だぞ', note: '「沖で歌が聞こえた。親子のクジラが寄り添って、ゆっくり泳いでいた」' },
  dolphins: { name: 'イルカと泳ぐ', desc: '好奇心の強いミナミハンドウイルカの群れが、ダイバーのまわりをくるくる泳ぎまわる。', pay: 9000, chance: 0.12, points: ['dropoff', 'reef', 'lagoon'], star: 'dolphin', n: 5, hint: '浅瀬からドロップオフ・昼', sense: 'キュイキュイという鳴き声が聞こえる…', zoom: 'イルカの群れが近づいてきたぞ', note: '「昼、浅瀬からドロップオフのあたりで、イルカの群れが近寄ってきた。じっとしていると、まわりを回ってくれた」' },
  hammers: { name: 'ハンマーヘッドの群れ', desc: '深場で何十匹ものアカシュモクザメが群れをつくってゆっくり回る。昼の間だけ集まる不思議な群れ。', pay: 16000, chance: 0.08, points: ['dropoff', 'bluehole'], star: 'hammerhead', n: 9, hint: 'ドロップオフの深場・ブルーホール', sense: '深いところに、たくさんのサメの影が回っている…', zoom: 'ハンマーヘッドの群れだぞ', note: '「昼のドロップオフの深場か、ブルーホール。頭の平たいサメが何十匹も、ゆっくり輪になっていた」' },
  noctiluca: { name: '夜光虫の青い光', desc: '夜の海で手を動かすと、夜光虫が青白く光って星空のように瞬く。', pay: 8000, chance: 0.25, points: ['lagoon', 'reef', 'rocky', 'kelp'], night: true, hint: '浅い海・夜', sense: '体のまわりで、何かが青く光った…', zoom: '夜光虫が青く光っているぞ', note: '「夜の浅い海で手を振ったら、水が青く光った。ラグーンでも礁でも、岩場でも森でも見えた」' },
  orcas: { name: 'シャチの家族', desc: '群れごとに独自の言葉をもつシャチの家族が、一列になって通り過ぎていく。', pay: 16000, chance: 0.08, points: ['cold', 'dropoff'], star: 'shachi', n: 3, hint: '流氷の入り江・沖', sense: '白と黒の背びれが水面を切っていく…', zoom: 'シャチの家族が通り過ぎていくぞ', note: '「流氷の入り江か沖で、背びれの高い黒白の群れが一列で通り過ぎた」' },
  tornado: { name: 'ギンガメアジのトルネード', desc: '何百匹ものギンガメアジが、竜巻のように渦を巻いて泳ぐ。', pay: 11000, chance: 0.14, points: ['dropoff', 'reef', 'rocky'], star: 'giganmeaji', n: 50, hint: 'サンゴ礁・岩礁・ドロップオフ・昼', sense: '中層に、銀色の柱が渦巻いている…', zoom: 'ギンガメアジのトルネードだぞ', note: '「昼、サンゴ礁や岩礁、ドロップオフで、何百匹ものアジが竜巻のように渦を巻いていた」' },
  // ---- night-only sights (light-dependent, so they are never met by day)
  mantanight: { name: 'ライトに集まるマンタ', desc: '夜、ダイバーのライトにプランクトンが集まると、それを食べに大きなマンタが現れて、光の中で宙返りを繰り返す。', pay: 15000, chance: 0.18, points: ['reef', 'dropoff'], night: true, star: 'manta', n: 2, hint: 'サンゴ礁・ドロップオフ・夜（ライトが必要）', sense: 'ライトの光の中を、大きな影がよぎった…', zoom: 'マンタがライトに集まってきたぞ', note: '「夜の礁かドロップオフでライトを灯していたら、光に集まった虫を食べにマンタが来た」' },
  lanternrise: { name: 'ハダカイワシの日周鉛直移動', desc: '夜になると、深みにいる無数の小さな発光魚がエサを求めて浮上してくる。光の粒が柱のように立ちのぼる。', pay: 12000, chance: 0.2, points: ['dropoff'], night: true, star: 'hadakaiwashi', n: 60, hint: 'ドロップオフ・夜', sense: '足元の暗い深みから、小さな光の粒が昇ってくる…', zoom: 'ハダカイワシが浮上してきたぞ', note: '「夜のドロップオフ。深みから小さな光る魚が、数えきれないほど上がってきた」' },
  flashlight: { name: 'ヒカリキンメダイの群れの明滅', desc: '目の下の発光器をまばたきさせる魚たちが、夜の岩のそばで青白い光を点けたり消したりしている。', pay: 13000, chance: 0.18, points: ['reef', 'rocky'], night: true, star: 'hikarikinme', n: 30, hint: 'サンゴ礁・岩礁・夜', sense: '暗闇の中で、青白い光がいくつも点いたり消えたりしている…', zoom: 'ヒカリキンメダイが明滅しているぞ', note: '「夜、サンゴ礁や岩礁の岩陰で、青白い光がいくつも点いたり消えたりしていた」' },
  // ---- Phase 9: the estuary's and the river's sights
  akameeyes: { name: '闇に光る赤い目', desc: '夜、河口の流木の陰で、ライトを受けたアカメの目が赤く光る。', pay: 12000, chance: 0.2, points: ['estuary'], night: true, star: 'akame', n: 1, hint: '河口・夜（ライトが必要）', sense: 'ライトの先で、赤い光がふたつ、こちらを見ている…', zoom: 'アカメの目が赤く光っているぞ', note: '「夜の河口でライトを向けたら、流木の陰に赤く光る目があった」' },
  ayurun: { name: '瀬を上るアユの群れ', desc: '川の瀬を、アユの大群が流れに逆らって上っていく。石についた藻を食べた跡が点々と残る。', pay: 9000, chance: 0.2, points: ['river'], star: 'ayu', n: 40, hint: '川・昼', sense: '瀬の石の上を、無数の銀色の影が流れに逆らって上っていく…', zoom: 'アユの群れが瀬を上っているぞ', note: '「川の瀬で、アユの大群がいっせいに上流へ向かっていた」' },
};

export type StoryState = {
  dives: number;
  found: number;
  sCount: number;
  nightFound: number;
  scenes: Partial<Record<SceneId, unknown>>;
  rare3S: number;
};

export type Chapter = {
  title: string;
  /** what the editor says when the chapter starts */
  intro: string;
  goal: string;
  done: (s: StoryState) => boolean;
  progress?: (s: StoryState) => string;
  reward: number;
  /** what the editor says when the chapter is cleared */
  praise?: string;
  /** 褒め言葉の後、報酬の前に足す編集長の一言（F4-4） */
  afterPraise?: string;
  /** a chart handed over when the chapter is finished */
  map?: string;
  /** the chapter needs a light (night sea): until one is in stock, the boat says so (Phase 2) */
  needsLight?: boolean;
  /** how to get an S, shown on the chapter card while the goal needs one (Phase 3) */
  tips?: string[];
  /** a special sight that is staged while this chapter is the current one */
  scene?: SceneId;
  title2: string;
};

/** The editor's tips for an S, matching evaluateShot (size 0.36, side 0.26, centre 0.16, clarity 0.22, whole body in frame). */
export const S_TIPS = [
  '<b>近づいて大きく</b>：体が枠の高さの3分の1くらいに。近すぎてはみ出すと逆に下がる',
  '<b>真横から</b>：頭やしっぽを向けているときは、横に回り込んでから撮る',
  '<b>真ん中に</b>：照準の中心に体を入れる',
  '<b>全身を枠に</b>：ひれやしっぽが少しでも切れるとSにならない',
  '<b>近いほどくっきり</b>：濁りや暗い所では特に近くで（暗い所はライトで照らす）',
];

/** プロローグ：1 枚 40〜55 字以内の 4 枚（修正バッチ3 (52)。第 1 章の intro と同じ内容）。 */
export const PROLOGUE: string[] = [
  'あなたは長年、趣味で海に潜っては写真を撮ってきたダイバー。',
  'ネットに載せていたその写真が、海洋雑誌『月刊うみなか』の編集長の目に留まった。',
  '「あなたの腕を見せてほしい。島の宿は、港の食堂「しおさい亭」に頼んである」',
  'そうして呼ばれた島の、最初の海。まずはサンゴ礁で試し撮りだ。',
];

export const CHAPTERS: Chapter[] = [
  {
    title: 'はじめての海', title2: '腕利きの趣味ダイバー',
    intro: 'あなたは長年、趣味で海に潜っては海の中の写真を撮ってきたダイバー。ネットに載せていたその写真が、海洋雑誌『月刊うみなか』の編集長の目に留まった。「あなたの腕を見せてほしい。島の宿は、港の食堂『しおさい亭』に頼んである」——そうして呼ばれた島の、最初の海。まずはサンゴ礁で試し撮りだ。',
    goal: 'サンゴ礁で試し撮りをして、生き物を撮って帰る', done: (s) => s.dives >= 1, reward: 1000,
    praise: '編集長「流石だな。噂どおりの腕だ。今日の写真は全部買わせてもらうよ。試し撮りのお礼も入れておいた」',
  },
  {
    title: '編集長の課題', title2: '新人写真家',
    intro: '編集長「あの腕なら任せられる。正式に仕事を頼みたい。まずは数だ。いろんな生き物を撮ってきてほしい。写真の代金とは別に、課題をこなすたびに報酬を払うよ」',
    goal: '図鑑を15種にする', done: (s) => s.found >= 15, progress: (s) => `${Math.min(15, s.found)}/15種`, reward: 3000,
    praise: '編集長「15種、もう揃えたのか。仕事が早いね」',
  },
  {
    title: 'S評価の一枚', title2: '期待の新人',
    intro: '編集長「誌面に載せるなら一枚の質だ。近くで、真横から、全身が入るように。評価Sの写真を見せてほしい」',
    goal: 'S評価の写真を1枚撮る', done: (s) => s.sCount >= 1, reward: 5000, tips: S_TIPS,
    praise: '編集長「これだよ、これ。誌面で映える一枚だ」',
  },
  {
    title: '夜の海', title2: '夜を知る写真家',
    intro: '編集長「夜の海は別の世界だよ。ライトを頼りに、夜にしか会えない魚を撮ってきて」',
    goal: '夜の魚を撮る（夜の海で）', done: (s) => s.nightFound >= 1, reward: 9000, needsLight: true,
    praise: '編集長「夜の海でも落ち着いて撮れている。さすがだ。これは取材の報酬だよ」',
  },
  {
    title: '眠る巨人', title2: '巨人を撮った写真家', scene: 'whalesleep',
    intro: '編集長「漁師さんから珍しい話を聞いた。沖の大海原で、マッコウクジラが縦になって眠っているらしい。地図に印をつけておく。驚かさないように、そっと近づいて」',
    goal: '沖で縦になって眠るマッコウクジラを撮る', done: (s) => !!s.scenes.whalesleep, reward: 8000,
    praise: '編集長「眠る巨人…！ 編集部がざわついているよ」',
    afterPraise: '編集長「これからも、珍しい光景を見つけたら写真を送ってくれ。海にはまだ、いろんな光景があるはずだ」',
  },
  {
    title: '海の満月', title2: '海の神秘を撮る写真家', scene: 'spawning',
    intro: '編集長「今夜は満月。サンゴ礁でサンゴの一斉産卵が始まるかもしれない。夜のサンゴ礁へ行って、その瞬間を撮って」',
    goal: '夜のサンゴ礁でサンゴの一斉産卵を撮る', done: (s) => !!s.scenes.spawning, reward: 8000,
    praise: '編集長「あの一瞬をよく撮った。特集が組めるよ」',
  },
  {
    title: '表紙を飾れ', title2: '表紙の写真家',
    intro: '編集長「いよいよ表紙だ。めったに会えない★3の生き物を、S評価で。あなたにしか撮れない一枚を」',
    goal: '★3の生き物をS評価で撮る', done: (s) => s.rare3S >= 1, reward: 30000, tips: S_TIPS,
  },
];

export const ENDING = '『月刊うみなか』の表紙に、あなたの写真が載った。編集長「おめでとう。もう立派な海中写真家だ。」';

/**
 * First dive tutorial (the test dive the editor asked for): one thing at a time, learned by doing, each step
 * praised the moment it is done. Order: move, look, descend, shoot, photos are money, the second-photo rule,
 * air, surface. The coach panel shows only the current step.
 */
export type TutStep = { text: string; done: (t: TutCtx) => boolean; praise: string; hl?: 'air' | 'surface'; /** true：説明だけの段。パネルをタップすると次へ進む（ほめ言葉は出さない） */ tap?: boolean };
export type TutCtx = { moved: number; looked: number; depth: number; depth0: number; down: number; airShown: number; shots: number; species: number; repeat: number; surfaceNear: boolean; t: number; alt: number; tapped: boolean };

/** F3-2 (49)：新しいゲームが最初に潜る場所（チュートリアルのダイブ）。DIVE_POINTS の id */
export const TUTORIAL_POINT = 'reef';

/** F3-2 (49)：チュートリアル中のエアの減り（深さの項は depthCap m まで、全体に mult 倍）。約 4 分で 40% 以上残る目安 */
export const TUTORIAL_AIR = { depthCap: 3, mult: 0.4 };

export const TUTORIAL: TutStep[] = [
  { text: '画面の左側をドラッグして、前へ泳いでみよう', done: (t) => t.moved > 4, praise: 'いいね！' },
  { text: '右側をドラッグして、まわりを見回そう', done: (t) => t.looked > 1.6, praise: 'その調子！' },
  // 実際に海底の近くまで行ったらクリア（▼を押しただけでは進まない）
  { text: '▼ボタンを押して、海底の近くまで潜ってみよう', done: (t) => t.alt < 1.5, praise: '上手！' },
  { text: '生き物を照準の枠に入れて、カメラボタンで撮ろう。近く・真横から・全身が入ると高評価', done: (t) => t.shots >= 1, praise: 'ナイスショット！' },
  { text: '撮った写真は、浮上したときに雑誌社が買い取ってくれる。評価が高いほど高く売れる。\n（タップで次へ）', done: (t) => t.tapped, praise: '', tap: true },
  { text: 'あと2種類、ちがう生き物を撮ってみよう', done: (t) => t.species >= 3, praise: 'すばらしい！' },
  { text: '同じ生き物の2枚目からは、より良い評価なら図鑑の写真が差し替わる。\n（タップで次へ）', done: (t) => t.tapped, praise: '', tap: true },
  { text: 'ただし売れるのは1回のダイブで1種1枚だけ。また売るには潜り直す必要がある。\n（タップで次へ）', done: (t) => t.tapped, praise: '次はエアの見方だ', tap: true },
  { text: '右上の丸いメーターがエア（空気）の残り。深く潜るほど、速く泳ぐほど早く減る。\n（タップで次へ）', done: (t) => t.tapped, praise: '', hl: 'air', tap: true },
  { text: '0になると気絶して救助され、稼ぎが減ってしまう。半分を切ったら戻り始めよう。\n（タップで次へ）', done: (t) => t.tapped, praise: 'エアはいつも気にしておこう', hl: 'air', tap: true },
  { text: 'ボートへ戻ろう。▲で水面近くまで上がると「浮上」ボタンが出る', done: (t) => t.surfaceNear, praise: '浮上ボタンを押してダイブ終了！', hl: 'surface' },
];
