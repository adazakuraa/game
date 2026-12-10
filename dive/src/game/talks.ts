/**
 * 修正バッチ2 F4：吹き出しの台本集。ID 付きで、一度きり（セーブ `talked`）。
 * ストーリーの文面（story.ts の CHAPTERS）は変えず、`編集長「…」` の中身を取り出して吹き出し 1 つに収まる長さへ句点で分ける。
 *
 * 台本 ID と呼び出し条件：
 *   intro:<章>   章の始まり（storyRead < 章 のとき）。終わったら章を既読に
 *   praise:<章>  章をクリアしたボート画面。褒め言葉 →（海図があれば受け渡し）→ 「受け取る」の選ぶ段
 *   claim:<章>   報酬が未受け取りのとき、「今やること」カードのタップで出す（一度きりの記録はしない）
 *   nightRest    初回のダイブの後、ボート画面に戻った最初の 1 回（夜の休み方）
 *   repHow      初めて注文を出した直後（F3-3 (73)。しおさい亭の中）
 *   noLight      ライトが未入荷の間、第 4 章の開始時／夜のボート画面（チュートリアルの夜を除く）の最初の 1 回
 *
 * F5 で足す台本（接続点。F4 では動かさない）：
 *   shopOpen / tankUp / board / album / kitchen / bait   → 条件は docs/FIX-BATCH-2-DESIGN.md の F5
 *   album（編集長の実績の説明）は (129) で廃止した
 *   item:<id>（潜水中の道具の説明）は (114) で廃止した。潜水中には操作説明を出さない
 */
import { CHAPTERS, ENDING } from './story';
import { STORY } from './fishing';
import { splitText, type TalkLine, type Who } from '../ui/talk';

export const TALK_F5_IDS = ['shopOpen', 'tankUp', 'board', 'album', 'kitchen', 'bait'] as const;

// (129)：編集長が実績（アルバム）を説明する台本（旧 albumLines）は廃止した。アルバムの画面そのものと、
// 光景を撮ったときの「実績解除」の知らせは従来どおり。'album' の既読の印は旧セーブの移行のためだけに残る

/** 長い本文を句点で 2〜3 段（話）に分ける */
export function say(who: Who, text: string, extra?: Partial<TalkLine>): TalkLine[] {
  const parts = splitText(text);
  return parts.map((t, i) => (i === parts.length - 1 && extra ? { who, text: t, ...extra } : { who, text: t }));
}

/** `編集長「…」` → 中身だけ。かぎ括弧がなければそのまま */
export function unquote(s: string): string {
  const m = s.match(/「([\s\S]*)」[^」]*$/);
  return m ? m[1] : s;
}

export function introLines(i: number): TalkLine[] {
  const ch = CHAPTERS[i];
  if (!ch) return say('editor', unquote(ENDING));
  return say('editor', unquote(ch.intro));
}

/** 「今やること」カードのタップ：今の依頼の吹き出しをもう一度（目標つき） */
export function replayLines(i: number, progress: string): TalkLine[] {
  const ch = CHAPTERS[i];
  if (!ch) return say('editor', unquote(ENDING));
  return [...introLines(i), { who: 'editor', text: `今回の目標：${ch.goal}${progress ? `（${progress}）` : ''}` }];
}

export function claimLines(k: number, yen: string): TalkLine[] {
  const ch = CHAPTERS[k];
  return [{ who: 'editor', text: `第${k + 1}章「${ch.title}」の報酬は ${yen} だよ。`, choices: [{ id: 'claim', label: '受け取る' }] }];
}

/** 褒め言葉 →（海図の受け渡し）→ 報酬の「受け取る」 */
export function praiseLines(k: number, yen: string, mapName?: string): TalkLine[] {
  const ch = CHAPTERS[k];
  const praise = ch.praise ?? ENDING;
  return [
    ...say('editor', unquote(praise)),
    ...(ch.afterPraise ? say('editor', unquote(ch.afterPraise)) : []),
    // F6 への接続点：海図の受け渡し（文面は F6 で整える）
    ...(mapName ? say('editor', `海図「${mapName}」を渡しておくよ。ボートの潜る場所に出ているはずだ。`) : []),
    ...claimLines(k, yen),
  ];
}

/** チュートリアル直後の夜（初回のダイブの後） */
export const NIGHT_REST: TalkLine[] = [
  { who: 'editor', text: 'もう日が暮れた。夜の海はライトがないと潜れない。今日は宿で休もう。' },
  { who: 'editor', text: '右の「しおさい亭」を押して、宿へ帰ろう。', target: '#open-kitchen', wait: 'click' },
  { who: 'okami', text: 'おかえり。今日はもう休んでおいき。', target: '#k-sleep', wait: 'click' },
  { who: 'editor', text: 'おはよう。今日も頼むよ。', target: '#home-go', wait: 'tap', pre: 'afterDawn' },
];

/** F4-3 (88)：ライトなしで夜の潜る場所を押したときの女将さんの小型吹き出し（押すたびに出す。バッチ3 (54) の nightOkami の代わり） */
export const NIGHT_NO_LIGHT = 'ライトがないと潜れないよ。今日はしおさい亭で休みな。';

/** (73) 初めて注文を出した直後（しおさい亭の中）。next は次の評判 Lv、names はその Lv で開く物の名前（空ならその段は出さない） */
export function repHowLines(next: number, names: string[]): TalkLine[] {
  return [
    { who: 'okami', text: 'ありがとね！ お客さんが喜ぶと、店の評判が上がるんだ。', target: '#k-rep' },
    { who: 'okami', text: '評判が上がると、新しい注文が来たり、島の店に新しい道具が入ったりするよ。', target: '#k-rep' },
    ...(names.length ? [{ who: 'okami' as const, text: `次は評判 Lv${next}。${names.join('、')}も、そのころにね。`, target: '#k-rep' }] : []),
  ];
}

/** (16) ライトがまだないとき */
export const NO_LIGHT: TalkLine[] = [
  { who: 'editor', text: 'ライトは図鑑を埋めると、ダイブショップに入荷されるぞ。' },
];

// ---------------------------------------------------------------- 修正バッチ2 F5：機能解放・新アイテムの操作チュートリアル
// 操作させる段（wait: 'click'）は、指した所を押すと次へ。pre の名前は Game.playTalk の hooks。

/** shopOpen：ロングフィンが入荷してダイブショップが開いたとき（F3-3 (63)）。F4-1 (84)：afford=false でも 3 段で終わる（「お金が貯まったら来よう」は足さない） */
export function shopOpenLines(afford: boolean, price: string): TalkLine[] {
  const head: TalkLine[] = [
    { who: 'editor', text: 'ダイブショップが開いたぞ。ここで潜るための道具が買える。', target: '#open-shop', wait: 'click' },
    { who: 'editor', text: '図鑑を埋めると新しい道具が入荷して、写真の稼ぎで買えるんだ。', target: '[data-buy="fins"]' },
    { who: 'editor', text: 'それと、ここでエアタンクを強化できる。強化すると長く潜っていられるよ。', target: '#tk-money' },
  ];
  if (!afford) return head;
  return [...head, { who: 'editor', text: `ロングフィン（${price}）を買ってみよう。`, target: '[data-buy="fins"]', wait: 'click' }];
}

/** tankUp：初めてタンクの強化ができる金額になったとき */
export function tankUpLines(): TalkLine[] {
  return [
    { who: 'editor', text: 'お金が貯まったね。ダイブショップで、エアタンクを強化できるぞ。', target: '#open-shop', wait: 'click' },
    { who: 'editor', text: 'ここを押して、タンクを強化しよう。', target: '#tk-money', wait: 'click' },
    { who: 'editor', text: 'エアが長くもつようになる。長く潜れば、それだけ撮れるよ。' },
  ];
}

/** board：5 日目の朝（掲示板が出る）。(124)：説明は最小限に（掲示板の知らせと「黄色い円が出る」だけ。話者と解放条件は従来どおり） */
export function boardLines(): TalkLine[] {
  return [
    { who: 'okami', text: '港の掲示板に、島の人の頼みごとが貼り出されるようになったよ。メニューを開いてごらん。', target: '#open-menu', wait: 'click' },
    { who: 'okami', text: 'メニューの中の「掲示板」を押してみて。', target: '#open-quests', wait: 'click' },
    { who: 'okami', text: 'やってみたい依頼を受けてごらん。受けた依頼の場所には、黄色い円が出るよ。', target: '#q-board [data-take]:not([disabled])', wait: 'click', pre: 'boardSeen' },
    { who: 'okami', text: '頼みごとは、受けた日の翌日の終わりまでに片づけておくれ。間に合わないと失敗になって、掲示板から外れちまうからね。' },
    { who: 'okami', text: 'ウニ漁だけは時間が決まっていて、円の中で時間が切れると失敗だよ。そのときは、また挑戦すればいい。' },
  ];
}

/** album：はじめて特別な光景（実績）か写真スポットを見つけたあと、浮上して戻ったボート画面で。メニューの「実績」が開く */
export function albumLines(): TalkLine[] {
  return [
    { who: 'editor', text: '珍しい光景を見つけたね。ああいう光景は「実績」に記録されていくんだ。メニューを開いてごらん。', target: '#open-menu', wait: 'click' },
    { who: 'editor', text: '「実績」を押してみて。', target: '#open-album', wait: 'click' },
    { who: 'editor', text: '撮った光景の写真と、まだ見つけていない光景が並ぶ。全部見つけられるかな。' },
  ];
}

/** kitchen：手銛を買った後。女将さんの話は STORY[0] の文面 */
export function kitchenLines(): TalkLine[] {
  const ch = STORY[0];
  return [
    { who: 'editor', text: '手銛が手に入ったね。しおさい亭の女将さんが、あんたに話があるそうだ。', target: '#open-kitchen', wait: 'click' },
    ...say('okami', unquote(ch.text)),
    ...(ch.rules ?? []).map((r, i): TalkLine => ({ who: 'okami', text: `海の決まり${'①②③'[i] ?? ''}：${r}。` })),
    { who: 'okami', text: 'まずは「注文」を見てごらん。', target: '[data-ktab="orders"]', wait: 'click', pre: 'readStory' },
    { who: 'okami', text: 'これが伝票。お客さんの注文だよ。', target: '#k-orders .k-item .what', wait: 'click' },
    { who: 'okami', text: '獲った魚で料理を作る。それがこの店の仕事さ。' },
  ];
}

/** deepChart（F6）：大気圧潜水服を買った直後のボート画面。深海の場所を編集長が教える（海図は売らない） */
export function deepChartLines(): TalkLine[] {
  return [
    { who: 'editor', text: '大気圧潜水服を買ったのか！ なら教えよう。沖のさらに先に、深海へ降りられる場所がある。', pre: 'grantDeep' },
    { who: 'editor', text: '「ダイブ」を押すと、潜る場所に「深海」が出たはずだ。ここから降りられる。', target: '#home-go' },
    { who: 'editor', text: '深海は真っ暗で、海面にも戻りにくい。無理はしないように。' },
  ];
}

/** bait：餌が買えるようになったとき。F4-1 (85)：説明は買う画面で「餌の種類に応じた魚が寄ってくるよ。」の 1 段だけ（買えないときも同じ）。潜水中の説明（item:bait）は出さない */
export function baitLines(afford: boolean): TalkLine[] {
  void afford; // 買えるかどうかで台本は変えない（F4-1 (85)）
  return [
    { who: 'okami', text: 'しおさい亭の棚に、魚を呼ぶ餌を置いたよ。見ていくかい？', target: '#open-kitchen', wait: 'click' },
    { who: 'okami', text: '「買い物」を開いてごらん。', target: '[data-ktab="shop"]', wait: 'click' },
    { who: 'okami', text: '餌の種類に応じた魚が寄ってくるよ。', target: '#k-bait' },
  ];
}

/**
 * (114)：潜水中の道具の使い方の説明（旧 ITEM_TIPS／item:<id>）は廃止した。潜水中には操作説明を出さない
 * （チュートリアルの潜水のコーチだけが例外）。この ID 一覧は、旧セーブの移行（loadSave）が
 * `item:<id>` の既読の印を付けるためだけに残す。印そのものはもう表示には使われない。
 */
export const ITEM_TIP_IDS = ['spear', 'torch', 'light', 'float', 'scooter', 'sonar', 'macro', 'wide', 'speargun', 'shield', 'compass', 'oldreg', 'goldfins', 'urchin'] as const;
