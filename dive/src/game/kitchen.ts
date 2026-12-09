import { SPECIES, SPECIES_BY_ID, type SpeciesDef } from '../life/species';
import { BAIT, type BaitId } from './bait';
import { weatherMorning, weatherOf, type WeatherId } from './weather';
import { faceSvg, type TalkLine } from '../ui/talk';
import { fuguBreakdown, runFuguBook, runFuguExam } from './kitchenGames';
import { CAT_NAME, orderTitle, DISH, FISHING, FUGU_EXAM, FUGU_GRADE_NAME, betterGrade, fuguMult, fuguOrder, type FuguGrade, PENALTY, STORY, nightOf, dishFor, edibleInfo, fits, isFugu, isGoodCatch, poisonFor, fmtKg, makeOrders, marketPrice, repLevel, timeLabel, type Catch, type DishId, type Order } from './fishing';
import { SHOP, yen } from './photoScore';
import { MISSION } from './missions';

/** 修正バッチ2 (33): the morning of this day (or later) is when the landlady introduces the notice board */
export const BOARD_DAY = 5;

/** The land half of the game lives in the save next to the dex. */
export type LandSave = {
  money?: number;
  owned?: string[];
  /** diner reputation points */
  rep?: number;
  orders?: Order[];
  /** fish brought back and not used yet */
  cooler?: Catch[];
  day?: number;
  /** seconds dived today (dusk and night follow from it) */
  clock?: number;
  /** dish eaten for the next dive */
  buff?: DishId | null;
  /** last story chapter the player has read (reputation level) */
  story?: number;
  /** day on which the urchin sorting was last done */
  uniDay?: number;
  /** the landlady: how far her talk about the island has got, and what just happened (back from a dive / a new morning) */
  okami?: { lore: number; ev?: 'back' | 'morning' };
  /** (146)：女将さんの天気の話をもう聞いた天気。天気の話は天気ごとに初回だけ（無いセーブは全天気未聞き扱い） */
  weatherTold?: WeatherId[];
  /** bait in stock, in uses (Phase 4) */
  bait?: Partial<Record<BaitId, number>>;
  /** the notice board has been mentioned by the landlady */
  boardOn?: boolean;
  /** F3-9 (64)：ふぐ試験の一番良い腕前、教本を開いたか */
  fuguGrade?: FuguGrade;
  fuguBook?: boolean;
};

type Progress = { found: number; chapter: number; spear: boolean };

/**
 * The landlady's talk about the island, told a little at a time, one piece per visit (never all at once).
 * The gear hint only says what works, never that something will be sold later.
 */
const LORE: { ok: (p: Progress) => boolean; text: string }[] = [
  { ok: () => true, text: 'あんたが編集長さんの言ってた写真家さんだね。あたしはハル、ここの女将さ。部屋は二階を使っておくれ。好きなだけ泊まっていきな' },
  { ok: () => true, text: 'この島はね、不思議と世界中の魚が集まってくるんだよ。南の派手な魚も、北の海の魚もね。理由？ 島の年寄りでも誰も知らないのさ' },
  { ok: (p) => p.found >= 10, text: 'ちょっと泳いだら寒い海にもいけるんだよ。流氷が流れ着く入り江まであるんだから、おかしな島だろう？' },
  { ok: (p) => p.found >= 15, text: 'すばしっこい魚はね、気づかれにくい格好で潜ると、近くまで寄らせてくれるって。昔泊まってたダイバーさんが言ってたよ' },
  { ok: (p) => p.chapter >= 3, text: '沖の深い所には、昔の町が沈んでるって言い伝えがあってね。石の柱を見たって漁師もいるんだよ。……まあ、酒の席の話だけどね' },
  { ok: (p) => p.found >= 20, text: '島の東の浜にはね、川が流れこんでるのさ。干潮のときは干潟が広がるんだよ' },
  { ok: (p) => p.found >= 25, text: '川を上ると滝があってね。山の神様のヌシが滝つぼに住んでるって、年寄りは言うね' },
];

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const LINES = {
  back: ['おかえり。今日の海はどうだった？', 'おかえり、冷えたろう。あったかいお茶があるよ', 'おかえり。無事に帰ってくるのが一番さ', 'おかえり。ほら、髪がまだ濡れてるよ'],
  backNew: ['いい顔してるね。いい写真が撮れたんだろう？', 'おかえり。その顔は、何か珍しいのに会ったね？'],
  morning: ['おはよう。今日もいい凪だよ', 'おはよう。朝ごはん、しっかり食べていきな', 'おはよう。今日はどこに潜るんだい？'],
  nightDark: ['夜の海は暗くて危ないよ。今日はもうゆっくり休みな', 'もう日が暮れたね。続きはまた明日さ'],
  day: ['気をつけて行っておいで', 'ここはいつでも開いてるからね', '潜る前は、ちゃんと水を飲んでおくんだよ'],
  toNight: ['夜の海に行くのかい？ ライトを忘れずにね', '夜は昼と別の魚が起きてくるからね。気をつけて'],
  board: ['おはよう。そうそう、島の人から依頼が来ているよ。ボートの「依頼の掲示板」に貼っておいたから、見てごらん'],
};

/** F7：朝にしたときの結果 */
export type Morning = { day: number; line: string; left: number; v: number; boardNew: boolean };

/** F7 (29)：餌が買えるようになる評判レベル */
export const BAIT_LEVEL = 2;

/** (73)：その評判レベルで新しく開く物の名前（餌・ふぐ試験・ショップの入荷） */
export function unlockNames(lv: number): string[] {
  return [...(BAIT_LEVEL === lv ? ['餌'] : []), ...(FUGU_EXAM.level === lv ? ['ふぐ調理師試験'] : []), ...SHOP.filter((g) => g.rep === lv).map((g) => g.name)];
}

type Host = {
  save: LandSave;
  write: () => void;
  toast: (text: string, kind?: '' | 'warn' | 'danger', dur?: number) => void;
  chime: (big: boolean) => void;
  /** F3-9：試験の効果音（包丁・まちがい） */
  sfx?: (k: 'knife' | 'ng') => void;
  /** title screen needs a refresh (money, badges) */
  changed: () => void;
  known: (id: string) => boolean;
  /** a chart handed over in the story */
  grantMap: (id: string) => void;
  /** go diving straight away for the urchin harvest */
  urchinDive: () => void;
  /** F7 (10)：朝になった（寝た）。夜明けの演出のあと、しおさい亭を閉じてボート画面へ戻る */
  dawn: (r: Morning) => void;
  /** (128)：夜にする。朝と同じ暗転を出し、真っ暗になった時点で apply（時計の切り替え）を呼び、明けたら done を呼ぶ */
  dusk: (apply: () => void, done?: () => void) => void;
  hasTorch: () => boolean;
  /** (73)：注文を出した直後（初回は女将さんが評判の仕組みを説明する） */
  served?: () => void;
  progress: () => Progress;
  /** 吹き出し（画面を少し暗くして下に出る会話）を出す。すでに会話中なら何もしない */
  say?: (lines: TalkLine[]) => void;
};

const $ = (id: string) => document.getElementById(id)!;

/** しおさい亭: orders, the cooler, cooking, eating, and the end of the day. */
export class Kitchen {
  constructor(private host: Host) {
    $('k-close').addEventListener('click', () => this.close());
    $('k-sleep').addEventListener('click', () => this.timeButton());
    // 修正バッチ2 (28): タブ「注文」「店の仕事」「買い物」
    $('k-tabs').querySelectorAll<HTMLButtonElement>('[data-ktab]').forEach((b) => b.addEventListener('click', () => { if (b.classList.contains('locked')) return; this.tab = b.dataset.ktab as 'orders' | 'work' | 'shop'; this.render(); }));
  }

  /** 開いているタブ（店を開くたびに「注文」から） */
  private tab: 'orders' | 'work' | 'shop' = 'orders';
  /** 直前に表示した評判 Lv（上がったとき星を光らせる。保存しない） */
  private lvShown = 0;
  /** 今日の店の仕事のタブをもう見たか（タブの NEW バッジ用。保存しない） */
  private seenWorkDay = -1;

  /** what the landlady said on this visit (kept while the diner stays open) */
  private line = '';
  /** (146)：直近の朝の「天気の話（初回でなければ通常の挨拶）」の部分だけ。掲示板の紹介の朝に、夜明けの吹き出しで使う */
  private morningHead = '';
  /** Phase 6: set right after an urchin harvest — using the time button then
      leaves the diner and returns to the menu, as the tracker asks. */
  leaveOnTimeChange = false;

  /** One word from the landlady: a piece of the island's story if one is due, else a greeting for the moment. */
  private say(ev?: 'back' | 'morning' | 'toNight'): void {
    const s = this.host.save;
    const o = (s.okami ??= { lore: 0 });
    const p = this.host.progress();
    if (ev === 'morning') {
      // Phase 4: the morning word is the day's weather (the island talk waits for the next visit);
      // on the morning the notice board is introduced, the two are told together.
      // (146)：天気の話（天気へのコメント＋その天気で出やすい生き物のヒント）は、天気ごとに
      // そのセーブで初めてその天気になった朝だけ。2 回目以降の同じ天気の朝は、通常の朝の挨拶
      // （LINES.morning）に差し替える。天気の決まり方と出現には触れない。
      const day = s.day ?? 1;
      const w = weatherOf(day);
      const told = (s.weatherTold ??= []);
      const first = !told.includes(w);
      if (first) told.push(w);
      const wLine = first ? weatherMorning(day) : pick(LINES.morning);
      this.morningHead = wLine;
      if (!s.boardOn && day >= BOARD_DAY) {
        s.boardOn = true;
        this.line = first ? wLine + LINES.board[0].replace(/^おはよう。/, ' ') : LINES.board[0];
        this.host.write();
        return;
      }
      this.line = wLine;
      if (first) this.host.write();
      return;
    }
    const L = LORE[o.lore];
    if (L && L.ok(p) && (o.lore === 0 || ev === 'back')) {
      this.line = L.text;
      o.lore++;
      this.host.write();
      return;
    }
    const night = nightOf(s.clock ?? 0) >= 0.5;
    this.line = pick(ev === 'toNight' ? LINES.toNight : ev === 'back' ? (this.newToday ? LINES.backNew : LINES.back) : night && !this.host.hasTorch() ? LINES.nightDark : LINES.day);
  }

  /** set by the game after a dive that found something new */
  newToday = false;

  /** The one time button: at night it is "sleep till morning", by day (with a light) it is "go out at night". */
  private timeButton(): void {
    const s = this.host.save;
    if (nightOf(s.clock ?? 0) >= 0.5) { this.sleep(); return; }
    if (!this.host.hasTorch()) return;
    // (128)：夜にするときも、朝にするときと同じ暗転を出す。時計の切り替えと画面の更新は、真っ暗になった時点でまとめて行う
    this.host.dusk(() => {
      s.clock = FISHING.duskAt + FISHING.duskLen;
      this.host.write();
      this.say('toNight');
      if (this.leaveOnTimeChange) { this.leaveOnTimeChange = false; this.close(); this.host.changed(); return; }
      this.render();
    }, () => this.host.toast('日が暮れた。夜の海に潜れる', '', 2.5));
  }

  /** Species that can turn up in an order: edible and found in waters a scuba diver can reach. */
  private pool(level: number): SpeciesDef[] {
    return SPECIES.filter((d) => isGoodCatch(d) && !d.weather && d.zone !== 'deep' && d.zone !== 'river' && d.depth[0] < 40 && (level >= FISHING.nightFreeLevel || d.when !== 'night'));
  }

  /** ふぐ料理の注文の報酬は、腕前の倍率がかかる（F4 追修正 (102)） */
  rewardOf(o: Order): number {
    return o.dish === 'fugu' ? Math.round((o.reward * fuguMult(this.host.save.fuguGrade)) / 10) * 10 : o.reward;
  }

  get licensed(): boolean {
    return !!this.host.save.owned?.includes('fugulicense');
  }

  get level(): number {
    return repLevel(this.host.save.rep ?? 0);
  }

  ensureOrders(): void {
    const s = this.host.save;
    if (!s.orders) s.orders = makeOrders(this.level, this.pool(this.level), Math.random, this.licensed);
    s.cooler ??= [];
    s.day ??= 1;
    s.clock ??= 0;
    s.rep ??= 0;
    s.story ??= 0;
  }

  /** Orders that a fish in the cooler can fill right now. */
  readyCount(): number {
    const s = this.host.save;
    return (s.orders ?? []).filter((o) => (s.cooler ?? []).some((c) => fits(o, SPECIES_BY_ID.get(c.id)!, c.kg))).length;
  }

  open(): void {
    this.ensureOrders();
    const o = (this.host.save.okami ??= { lore: 0 });
    const ev = o.ev;
    o.ev = undefined;
    this.say(ev);
    this.newToday = false;
    this.tab = 'orders';
    $('kitchen').classList.remove('hidden');
    $('kitchen').scrollTop = 0;
    this.render();
    $('kitchen').querySelectorAll<HTMLElement>('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; });
  }

  close(): void {
    $('kitchen').classList.add('hidden');
    this.host.changed();
  }

  get isOpen(): boolean {
    return !$('kitchen').classList.contains('hidden');
  }

  render(): void {
    const s = this.host.save;
    const lv = this.level;
    const rep = s.rep ?? 0;
    const next = FISHING.repLevels[lv];
    const prev = FISHING.repLevels[lv - 1];
    const stars = '★'.repeat(lv) + '☆'.repeat(FISHING.repLevels.length - lv);
    // before the hand spear the diner is only where the diver stays: no orders, no cooler yet
    const inn = !this.host.progress().spear;
    $('kitchen').classList.toggle('inn', inn);
    // 手銛を持つ前は、泊まる・買い物だけ（注文・店の仕事のタブは出さない）
    if (inn) this.tab = 'shop';
    else if (this.tab === 'shop' && this.level < BAIT_LEVEL) this.tab = 'orders';
    // (76)：状態の表示は評判レベルだけ。見出し「しおさい亭」の右（手銛を持つ前は評判がまだないので何も出さない）
    const repEl = $('k-rep');
    if (inn) { repEl.innerHTML = ''; repEl.classList.add('hidden'); this.lvShown = 0; }
    else {
      repEl.classList.remove('hidden');
      const gained = this.lvShown > 0 && lv > this.lvShown;
      const filled = '★'.repeat(Math.max(0, lv - (gained ? 1 : 0))) + (gained ? '<i class="st-new">★</i>' : '');
      repEl.innerHTML = `評判 <span class="stars">${filled}${'☆'.repeat(FISHING.repLevels.length - lv)}</span> Lv<b>${lv}</b>`;
      this.lvShown = lv;
    }

    // story: one chapter per reputation level, shown until read
    const story = $('k-story');
    const unread = !inn && (s.story ?? 0) < lv;
    story.classList.toggle('hidden', !unread);
    if (unread) {
      const ch = STORY[(s.story ?? 0)];
      story.innerHTML = `<h4>第${(s.story ?? 0) + 1}話　${ch.title}</h4>${ch.text}${ch.rules ? `<ul class="k-rules">${ch.rules.map((r) => `<li>${r}</li>`).join('')}</ul>` : ''}${ch.map ? '<div class="k-map">海図を手に入れた！ ボートから直接行けるようになった</div>' : ''}<br><button type="button" class="btn sec" id="k-read">${(s.story ?? 0) + 1 < lv ? '次の話へ' : 'わかった'}</button>`;
      $('k-read').addEventListener('click', () => { if (ch.map) this.host.grantMap(ch.map); s.story = (s.story ?? 0) + 1; this.host.write(); this.render(); });
    }

    const cooler = s.cooler ?? [];
    const orders = s.orders ?? [];
    $('k-orders').innerHTML = orders.length
      ? orders.map((o) => {
          const ok = cooler.some((c) => fits(o, SPECIES_BY_ID.get(c.id)!, c.kg));
          return `<div class="k-item talk ${ok ? 'ready' : ''}" data-talk="${o.id}"><div><div class="who">${o.guest}</div><div class="what">${orderTitle(o)}</div><div class="pay">${yen(this.rewardOf(o))}${o.dish === 'fugu' && this.host.save.fuguGrade && fuguMult(this.host.save.fuguGrade) !== 1 ? `（腕前${FUGU_GRADE_NAME[this.host.save.fuguGrade]} ×${fuguMult(this.host.save.fuguGrade)}）` : ''}</div></div>
            <div class="acts"><button type="button" class="btn ${ok ? 'pri' : 'sec'}" data-serve="${o.id}" ${ok ? '' : 'disabled'}>${ok ? '作って出す' : '魚がない'}</button></div>
</div>`;
        }).join('')
      : '<div class="k-empty">今日の注文はぜんぶ出した！ 休めば明日の注文が届く。</div>';

    const buffNow = s.buff;
    // クーラーが空のときは「ひらく」ボタンごと隠す。開いたまま空になったら自動で閉じる
    const cd = $('k-cool-d') as HTMLDetailsElement;
    cd.classList.toggle('hidden', !cooler.length);
    if (!cooler.length) cd.open = false;
    $('k-cool-sum').textContent = cooler.length ? `${cooler.length} 匹・${new Set(cooler.map((c) => c.id)).size} 種` : '空っぽ';
    $('k-cooler').innerHTML = cooler.length
      ? cooler.map((c, i) => {
          const def = SPECIES_BY_ID.get(c.id)!;
          const e = edibleInfo(def);
          const dish = DISH[dishFor(def, c.kg)];
          const knownPoison = false;
          void poisonFor;
          const fuguOk = this.licensed && isFugu(def);
          return `<div class="k-item ${knownPoison ? 'poison' : ''}"><div><div class="what">${this.nm(def)}　${fmtKg(c.kg)}${knownPoison ? '　<span class="k-warn">毒あり</span>' : ''}${fuguOk ? '　<span class="k-ok">免許でさばける</span>' : ''}</div><div class="who">→ ${dish.name}（食べると：${dish.short}）</div></div>
            <div class="acts"><button type="button" class="btn sec" data-eat="${i}">まかないで食べる</button><button type="button" class="btn sec" data-sell="${i}">市場へ${knownPoison ? '（処分）' : ' ' + yen(marketPrice(def, c.kg, this.licensed, this.host.save.fuguGrade))}</button></div></div>`;
        }).join('')
      : '<div class="k-empty">クーラーは空っぽ。ボートから潜って、銛ボタンで魚を獲ってこよう。</div>';
    $('k-buff').innerHTML = buffNow
      ? `次のダイブ：まかないの<b>${DISH[buffNow].name}</b>で「${DISH[buffNow].buff}」`
      : '';
    const lv2 = this.level;
    const sortDone = s.uniDay === s.day;
    const work: string[] = [];
    const nightNow = nightOf(s.clock ?? 0) >= 0.5;
    work.push(`<div class="k-item talk" data-talk="uni"><div><div class="what">今日の仕込み：ウニ漁${nightNow ? ` <span class="k-ok">夜は報酬 ×${MISSION.urchin.nightMult}</span>` : ''}</div></div><div class="acts"><button type="button" class="btn ${sortDone ? 'sec' : 'pri'}" id="k-sort" ${sortDone ? 'disabled' : ''}>${sortDone ? '今日は済んだ' : '海へ'}</button></div></div>`);
    const grade = s.fuguGrade;
    // (134)：試験・免許の説明文は置かない。要点は「ふぐを扱えるようになる」だけ。再受験料だけは金額の情報として残す
    if (this.licensed) work.push(`<div class="k-item"><div><div class="what">ふぐ調理師免許 <span class="k-ok">取得済み</span>${grade ? ` <span class="k-ok">腕前：${FUGU_GRADE_NAME[grade]}</span>` : ''}</div>${grade === 'top' ? '' : `<div class="who">再受験料 ${yen(FUGU_EXAM.fee)}</div>`}</div><div class="acts">${grade === 'top' ? '' : '<button type="button" class="btn sec" id="k-exam">腕前を上げる</button>'}<button type="button" class="btn sec" id="k-book">教本</button></div></div>`);
    else if (lv2 >= FUGU_EXAM.level) work.push(`<div class="k-item"><div><div class="what">ふぐ調理師試験</div><div class="who">合格すると、ふぐを扱えるようになる。受験料 ${yen(FUGU_EXAM.fee)}</div></div><div class="acts"><button type="button" class="btn sec" id="k-book">教本を読む</button><button type="button" class="btn pri" id="k-exam">受験する</button></div></div>`);

    $('k-work').innerHTML = work.join('');
    document.getElementById('k-sort')?.addEventListener('click', () => this.playSort());
    document.getElementById('k-exam')?.addEventListener('click', () => this.askExam());
    document.getElementById('k-book')?.addEventListener('click', () => this.openBook());
    // one button, by the hour: sleep till morning at night; by day, go out at night once the diver has a light
    const night = nightOf(s.clock ?? 0) >= 0.5;
    $('k-sleep').className = `btn ${night ? 'pri' : 'sec'} k-time`;
    $('k-sleep').classList.toggle('hidden', !night && !this.host.hasTorch());
    $('k-sleep').innerHTML = night ? '今日は休む' : '仮眠を取る<small>夜の海に潜れるようにする</small>';

    // 餌（F7 (29)：「釣具の棚」の見出しは外し、「買い物」タブに入れた。評判 Lv2 で解放。それまではタブごと出さない）。BAIT.pack 回分ずつ
    const baitOpen = lv >= BAIT_LEVEL;
    $('k-bait').classList.toggle('hidden', !baitOpen);
    $('k-bait').innerHTML = !baitOpen ? '' : BAIT.kinds.map((k) => {
      const have = s.bait?.[k.id] ?? 0;
      const afford = (s.money ?? 0) >= k.price;
      return `<div class="k-item"><div><div class="what">${k.name}　<span class="who">手持ち ${have}回分</span></div><div class="who">${k.desc}（${BAIT.pack}回分）</div></div>
        <div class="acts"><button type="button" class="btn sec" data-bait="${k.id}" ${afford ? '' : 'disabled'}>買う ${yen(k.price)}</button></div></div>`;
    }).join('');

    // 注文・ウニ漁の枠をタップすると、頼んだ人のセリフが出る（ボタンを押したときは出さない）
    $('kitchen').querySelectorAll<HTMLElement>('[data-talk]').forEach((el) => el.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) return; this.talkFor(el.dataset.talk!); }));
    $('k-orders').querySelectorAll<HTMLButtonElement>('[data-serve]').forEach((b) => b.addEventListener('click', () => this.serve(b.dataset.serve!)));
    $('k-cooler').querySelectorAll<HTMLButtonElement>('[data-eat]').forEach((b) => b.addEventListener('click', () => this.eat(+b.dataset.eat!)));
    $('k-cooler').querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => b.addEventListener('click', () => this.sell(+b.dataset.sell!)));
    $('k-bait').querySelectorAll<HTMLButtonElement>('[data-bait]').forEach((b) => b.addEventListener('click', () => this.buyBait(b.dataset.bait as BaitId)));

    // タブの表示とバッジ（赤 NEW＝新しいこと・緑＝いま作れる／できる）
    const day = s.day ?? 1;
    if (this.tab === 'work') this.seenWorkDay = day;
    const readyN = this.readyCount();
    const badge = (id: string, text: string, kind: 'new' | 'ok') => { const el = $(id); el.textContent = text; el.className = `bdg ${kind}${text ? '' : ' empty'}`; };
    badge('kt-orders', this.tab !== 'orders' && readyN ? '作れる' : '', 'ok');
    badge('kt-work', !inn && this.tab !== 'work' && this.seenWorkDay !== day && !sortDone ? 'NEW' : '', 'new');
    badge('kt-shop', '', 'new');
    // まだ解放されていないタブも、提灯は同じ見た目で出しておく（押せない・機能なし）
    $('k-shelf').classList.toggle('hidden', !baitOpen);
    $('k-tabs').querySelectorAll<HTMLButtonElement>('[data-ktab]').forEach((b) => {
      const locked = inn || (b.dataset.ktab === 'shop' && !baitOpen);
      const on = !locked && b.dataset.ktab === this.tab;
      b.classList.toggle('locked', locked); b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on)); b.setAttribute('aria-disabled', String(locked)); b.tabIndex = locked ? -1 : 0;
    });
    $('kitchen').querySelectorAll<HTMLElement>('[data-kpane]').forEach((p) => p.classList.toggle('hidden', p.dataset.kpane !== this.tab));
  }

  /** 枠をタップしたときのセリフ：注文は頼んだ人が、ウニ漁は女将さんが話す。魚がなくて作れない注文は、ヒントもここで言う */
  private talkFor(key: string): void {
    const s = this.host.save;
    if (key === 'uni') {
      const night = nightOf(s.clock ?? 0) >= 0.5;
      this.host.say?.([{ who: 'okami', text: `ウニ漁をお願いしたいんだよ。店の前の岩場へすぐ潜っておくれ。1日1回だけだよ。${night ? '夜は報酬が増えるかわり、ウニが見つけにくいからね' : `夜に行くと、報酬が${MISSION.urchin.nightMult}倍になるよ`}` }]);
      return;
    }
    const o = s.orders?.find((x) => x.id === key);
    if (!o) return;
    const ok = (s.cooler ?? []).some((c) => fits(o, SPECIES_BY_ID.get(c.id)!, c.kg));
    // 頼んだ本人が話す：女将さんは女将さんの顔、ほかの客は名前から決まる顔（同じ客はいつも同じ顔）
    const haru = o.guest.includes('ハル');
    let h = 7; for (const ch of o.guest) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const who = (text: string): TalkLine => (haru ? { who: 'okami', name: o.guest, text } : { who: 'gen', name: o.guest, face: h, text });
    const lines: TalkLine[] = [who(o.text)];
    if (!ok && o.hint) lines.push(who(`ヒントはね、${o.hint}`));
    this.host.say?.(lines);
  }

  /** Buy a pack of bait at the tackle shelf. */
  buyBait(id: BaitId): void {
    const s = this.host.save;
    const k = BAIT.kinds.find((x) => x.id === id)!;
    if (this.level < BAIT_LEVEL) return;
    if ((s.money ?? 0) < k.price) { this.host.toast(`所持金が足りない（${yen(k.price)}）`, 'warn'); return; }
    s.money = (s.money ?? 0) - k.price;
    (s.bait ??= {})[id] = (s.bait?.[id] ?? 0) + BAIT.pack;
    this.host.write();
    this.host.toast(`「${k.name}」を買った（${BAIT.pack}回分）。海中で餌ボタンからまける`, '', 3);
    this.render();
  }

  private mgOpen(): HTMLElement {
    $('mg').classList.remove('hidden');
    return $('mg-box');
  }

  private mgResult(html: string, bad = false): void {
    const box = $('mg-box');
    box.innerHTML = `<div class="mg-result ${bad ? 'bad' : ''}">${html}</div><button type="button" class="btn pri" id="mg-ok">店に戻る</button>`;
    $('mg-ok').addEventListener('click', () => { $('mg').classList.add('hidden'); box.innerHTML = ''; this.render(); $('kitchen').scrollTop = 0; });
  }

  private playSort(): void {
    const s = this.host.save;
    if (s.uniDay === s.day) return;
    s.uniDay = s.day;
    this.host.write();
    this.host.urchinDive();
  }

  /** Back from the urchin harvest. */
  harvestResult(ok: boolean, earned: number): void {
    // F7 (37)：ウニ漁から戻ったときは、しおさい亭を一番上で開き、「店の仕事」タブの頭が見える位置にする（結果の箱 #mg は画面に固定）
    $('kitchen').scrollTop = 0;
    this.tab = 'work';
    this.render();
    this.mgOpen();
    this.mgResult(ok ? `仕込み完了！<br><b>ウニ丼が出せる</b><br>売上 +${yen(earned)}` : `時間切れ…<br><b>ウニが足りなかった</b><br>${earned ? `売上 +${yen(earned)}` : 'また明日がんばろう'}`, !ok);
    if (ok) this.host.chime(true);
  }

  /** F3-9 (64)：教本（無料・何度でも）。開いたら fuguBook を立てる */
  private openBook(): void {
    const s = this.host.save;
    if (!s.fuguBook) { s.fuguBook = true; this.host.write(); }
    const box = this.mgOpen();
    runFuguBook(box, () => { $('mg').classList.add('hidden'); box.innerHTML = ''; this.render(); });
  }

  /** 受験のまえ：初めてで教本をまだ開いていなければ、女将さんがひとこと */
  private askExam(): void {
    const s = this.host.save;
    if ((s.money ?? 0) < FUGU_EXAM.fee) { this.host.toast(`受験料 ${yen(FUGU_EXAM.fee)} が足りない`, 'warn'); return; }
    if (s.fuguBook || this.licensed) { this.playExam(); return; }
    const box = this.mgOpen();
    box.innerHTML = `<div class="mg-say">${faceSvg('okami')}<p><b>女将のハルさん</b><br>教本は読んだかい？ 落ちたら受験料は戻らないよ。</p></div><div class="mg-choices two"><button type="button" class="btn pri" id="ex-read">読む</button><button type="button" class="btn sec" id="ex-go">このまま受ける</button></div><button type="button" class="btn sec" id="ex-back">やめる</button>`;
    $('ex-read').addEventListener('click', () => this.openBook());
    $('ex-go').addEventListener('click', () => this.playExam());
    $('ex-back').addEventListener('click', () => { $('mg').classList.add('hidden'); box.innerHTML = ''; });
  }

  private playExam(): void {
    const s = this.host.save;
    if ((s.money ?? 0) < FUGU_EXAM.fee) { this.host.toast(`受験料 ${yen(FUGU_EXAM.fee)} が足りない`, 'warn'); return; }
    s.money = (s.money ?? 0) - FUGU_EXAM.fee;
    this.host.write();
    const first = !this.licensed;
    runFuguExam(this.mgOpen(), { knife: () => this.host.sfx?.('knife'), ng: () => this.host.sfx?.('ng') }, (r) => {
      if (r.passed && r.grade) {
        const best = betterGrade(s.fuguGrade, r.grade);
        s.fuguGrade = best;
        if (first) {
          (s.owned ??= []).push('fugulicense');
          // 合格した日のうちに、ふぐ料理の注文を 1 件（在庫に関係なく・同じ注文が無ければ）
          this.ensureOrders();
          if (!s.orders!.some((o) => o.dish === 'fugu')) s.orders!.unshift(fuguOrder(9));
        }
        this.host.write();
        this.host.chime(true);
        const card = `<div class="fg-card"><div class="fg-card-h">ふぐ調理師免許</div><div class="fg-card-n">ダイバー</div><div class="fg-card-g">腕前　<b>${FUGU_GRADE_NAME[r.grade]}</b></div><div class="fg-card-d">${s.day ?? 1}日目　しおさい亭・漁協</div></div>`;
        // (120) 結果画面は点数と結果だけ：感想・注文の知らせ・残り秒・腕前の説明などの文言は置かない
        this.mgResult(`合格！<br>${fuguBreakdown(r)}${card}`);
      } else {
        this.mgResult(`不合格<br>${fuguBreakdown(r)}`, true);
      }
    });
  }

  /** Big praise for a finished dish (hit-stop-like pop, chime, count). */
  private pop(dish: string, sub: string, big: boolean, bad = false): void {
    const el = $('cook-pop');
    el.classList.toggle('bad', bad);
    $('cp-dish').textContent = dish;
    $('cp-sub').textContent = sub;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    if (!bad) this.host.chime(big);
  }

  /** 魚の名前。図鑑にない（見たことのない）魚は伏せる */
  private nm(def: { id: string; name: string }): string { return this.host.known(def.id) ? def.name : '見たことのない魚'; }

  serve(orderId: string): void {
    const s = this.host.save;
    const o = s.orders?.find((x) => x.id === orderId);
    if (!o) return;
    // use the lightest fish that fills the order, keep bigger ones for later
    const idx = (s.cooler ?? [])
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => fits(o, SPECIES_BY_ID.get(c.id)!, c.kg))
      .sort((a, b) => a.c.kg - b.c.kg)[0]?.i;
    if (idx === undefined) return;
    const c = s.cooler!.splice(idx, 1)[0];
    const def = SPECIES_BY_ID.get(c.id)!;
    const before = this.level;
    if (poisonFor(def, this.licensed)) {
      // the guest gets food poisoning: pay the hospital and compensation, the diner's name suffers
      const pay = o.reward * PENALTY.poisonServeMult;
      s.money = Math.max(0, (s.money ?? 0) - pay);
      s.rep = Math.max(0, (s.rep ?? 0) - PENALTY.poisonServeRep);
      s.orders = s.orders!.filter((x) => x !== o);
      this.pop('食中毒が出てしまった…', `${this.nm(def)}には毒があった。${o.guest}は病院へ。慰謝料 -${yen(pay)}　評判-${PENALTY.poisonServeRep}`, false, true);
      this.host.write();
      this.render();
      return;
    }
    const reward = this.rewardOf(o);
    s.money = (s.money ?? 0) + reward;
    s.rep = (s.rep ?? 0) + o.rep;
    s.orders = s.orders!.filter((x) => x !== o);
    const up = this.level > before;
    this.pop(`${this.nm(def)}の${DISH[o.dish].name}`, `${o.guest}「おいしい！」　+${yen(reward)}${up ? `　評判Lv${this.level}に！` : ''}${up && unlockNames(this.level).length ? `\n${unlockNames(this.level).join('・')}が開いた` : ''}`, up || o.rep >= 3);
    this.host.served?.();
    this.host.write();
    this.render();
  }

  eat(i: number): void {
    const s = this.host.save;
    const c = s.cooler?.[i];
    if (!c) return;
    const def = SPECIES_BY_ID.get(c.id)!;
    const d = dishFor(def, c.kg);
    s.cooler!.splice(i, 1);
    if (poisonFor(def, this.licensed)) {
      s.money = Math.max(0, (s.money ?? 0) - PENALTY.hospital);
      s.buff = null;
      this.pop('食中毒で病院へ…', `${this.nm(def)}には毒があった。治療費 -${yen(PENALTY.hospital)}`, false, true);
      this.host.write();
      this.render();
      return;
    }
    s.buff = d;
    this.pop(`${this.nm(def)}の${DISH[d].name}`, `いただきます！ 次のダイブ：${DISH[d].short}`, false);
    if (d === 'nabe') { s.rep = (s.rep ?? 0) + 1; }
    this.host.write();
    this.render();
  }

  sell(i: number): void {
    const s = this.host.save;
    const c = s.cooler?.[i];
    if (!c) return;
    const def = SPECIES_BY_ID.get(c.id)!;
    const v = marketPrice(def, c.kg, this.licensed, s.fuguGrade);
    s.cooler!.splice(i, 1);
    s.money = (s.money ?? 0) + v;
    const bad = poisonFor(def, this.licensed);
    this.host.toast(bad ? `市場「${this.nm(def)}は毒魚だ。引き取れないよ」— 処分した` : `市場に卸した　+${yen(v)}`, bad ? 'warn' : '');
    this.host.write();
    this.render();
  }

  /** 寝る：朝にして、夜明けの演出へ（ボート画面に戻る） */
  sleep(): void {
    if (nightOf(this.host.save.clock ?? 0) < 0.5) return;
    this.host.dawn(this.nextMorning());
  }

  /**
   * F7 (26)：朝にする共通の処理（寝たときも、夜に潜った後もこれ）。
   * 残りの魚は市場へ・日付 +1・時計 0・注文の作り直し・女将さんの朝のひとこと。画面は変えない（演出は Game 側）。
   */
  nextMorning(): Morning {
    const s = this.host.save;
    const boardNew = !s.boardOn && (s.day ?? 1) + 1 >= BOARD_DAY;
    const left = s.cooler ?? [];
    const v = left.reduce((a, c) => a + marketPrice(SPECIES_BY_ID.get(c.id)!, c.kg, this.licensed, s.fuguGrade), 0);
    s.money = (s.money ?? 0) + v;
    s.cooler = [];
    s.day = (s.day ?? 1) + 1;
    s.clock = 0;
    s.orders = makeOrders(this.level, this.pool(this.level), Math.random, this.licensed);
    this.host.write();
    this.say('morning');
    this.leaveOnTimeChange = false;
    // 掲示板の紹介の朝は、その話を台本 board（F5）が言うので、ひとことは天気だけ
    // (146)：天気の話が初回でない朝は、say('morning') が差し替えた通常の挨拶のほうを使う
    const head = boardNew ? this.morningHead : this.line;
    return { day: s.day, line: head + (left.length ? `　クーラーに残っていた魚は、市場に卸しておいたよ（+${yen(v)}）。` : ''), left: left.length, v, boardNew };
  }
}
