/**
 * Small games at the diner: short, readable at a glance, with an immediate, physical answer to every tap
 * (a pop for a good urchin, a shake and lost seconds for a spiny one).
 */

import { FUGU_EXAM, fuguGradeOf, fuguScore, type FuguGrade } from './fishing';
import { faceSvg } from '../ui/talk';

export const SORT = {
  /** 【ウニの選別】seconds, cells on the tray, time lost when grabbing a stinging one */
  time: 25, cells: 12, sting: 3,
  /** points: ムラサキウニ 1, アカウニ 2 */
  yenPerPoint: 80, repAt: 14,
};

type UType = 'murasaki' | 'aka' | 'gangaze' | 'rappa';
const PTS: Record<UType, number> = { murasaki: 1, aka: 2, gangaze: 0, rappa: 0 };

/** A top-down urchin. The two edible ones differ only a little (colour and spine length). */
export function urchinSvg(t: UType, seed: number): string {
  const rnd = (k: number) => { const x = Math.sin(seed * 91.7 + k * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const S = {
    murasaki: { body: '#2a1832', spine: '#3c2648', len: 19, n: 44, w: 1.6 },
    aka: { body: '#4e2422', spine: '#6e3428', len: 15, n: 48, w: 1.7 },
    gangaze: { body: '#141018', spine: '#1e1a24', len: 34, n: 30, w: 0.9 },
    rappa: { body: '#c8a0ac', spine: '#a87884', len: 6, n: 60, w: 2.4 },
  }[t];
  let lines = '';
  for (let i = 0; i < S.n; i++) {
    const a = (i / S.n) * Math.PI * 2 + rnd(i) * 0.2;
    const l = S.len * (0.75 + rnd(i + 50) * 0.45);
    const r0 = 13;
    lines += `<line x1="${(50 + Math.cos(a) * r0).toFixed(1)}" y1="${(50 + Math.sin(a) * r0).toFixed(1)}" x2="${(50 + Math.cos(a) * (r0 + l)).toFixed(1)}" y2="${(50 + Math.sin(a) * (r0 + l)).toFixed(1)}"/>`;
  }
  let extra = '';
  if (t === 'rappa') {
    for (let i = 0; i < 16; i++) {
      const a = rnd(i + 100) * Math.PI * 2, r = rnd(i + 200) * 14;
      extra += `<circle cx="${(50 + Math.cos(a) * r).toFixed(1)}" cy="${(50 + Math.sin(a) * r).toFixed(1)}" r="2.6" fill="${i % 3 ? '#f4dce4' : '#f0f0f0'}"/>`;
    }
  }
  if (t === 'gangaze') extra = '<circle cx="50" cy="50" r="3.5" fill="#d87a2a"/>';
  return `<svg viewBox="0 0 100 100" style="transform:rotate(${Math.round(rnd(7) * 360)}deg)"><g stroke="${S.spine}" stroke-width="${S.w}" stroke-linecap="round">${lines}</g><circle cx="50" cy="50" r="15" fill="${S.body}"/>${extra}</svg>`;
}

function pick(): UType {
  const r = Math.random();
  return r < 0.4 ? 'murasaki' : r < 0.56 ? 'aka' : r < 0.8 ? 'gangaze' : 'rappa';
}

/** Tap only the edible urchins on the tray before time runs out. */
export function runUrchinSort(root: HTMLElement, done: (points: number, aka: number, stings: number) => void): void {
  let t = SORT.time, points = 0, aka = 0, stings = 0, seed = 1;
  root.innerHTML = `<div class="mg-head"><b>ウニの選別</b><span id="mg-score">0点</span><span id="mg-time"></span></div>
    <div class="mg-bar"><i id="mg-bar"></i></div>
    <p class="mg-note">食べられるのは<b>ムラサキウニ</b>（黒紫・トゲ長め・1点）と<b>アカウニ</b>（赤茶色・トゲ少し短め・2点）だけ。<br>トゲがとても長いガンガゼと、花のような桃色のラッパウニに触ると痛い（-${SORT.sting}秒）</p>
    <div class="mg-tray" id="mg-tray"></div>`;
  const tray = root.querySelector<HTMLElement>('#mg-tray')!;
  const fill = (cell: HTMLButtonElement) => {
    const ty = pick();
    cell.dataset.t = ty;
    cell.innerHTML = urchinSvg(ty, seed++);
    cell.classList.remove('got', 'ouch');
  };
  for (let i = 0; i < SORT.cells; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mg-cell';
    fill(b);
    b.addEventListener('click', () => {
      if (t <= 0 || b.classList.contains('got')) return;
      const ty = b.dataset.t as UType;
      if (PTS[ty] > 0) {
        points += PTS[ty];
        if (ty === 'aka') aka++;
        b.classList.add('got');
        window.setTimeout(() => fill(b), 260);
      } else {
        stings++;
        t = Math.max(0, t - SORT.sting);
        b.classList.remove('ouch');
        void b.offsetWidth;
        b.classList.add('ouch');
      }
      root.querySelector('#mg-score')!.textContent = `${points}点`;
    });
    tray.appendChild(b);
  }
  let last = performance.now();
  const step = () => {
    const now = performance.now();
    t -= (now - last) / 1000;
    last = now;
    const bar = root.querySelector<HTMLElement>('#mg-bar');
    if (!bar) return; // closed
    bar.style.width = `${Math.max(0, (t / SORT.time) * 100)}%`;
    root.querySelector('#mg-time')!.textContent = `残り${Math.max(0, Math.ceil(t))}秒`;
    if (t > 0) requestAnimationFrame(step);
    else done(points, aka, stings);
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------------ fugu licence

const QUIZ: { q: string; a: string[]; ok: number; why: string }[] = [
  { q: 'フグの毒の名前は？', a: ['テトロドトキシン', 'シガトキシン', 'ヒスタミン'], ok: 0, why: 'フグの毒はテトロドトキシン。肝臓・卵巣・腸・目などにたまる' },
  { q: 'フグ毒は加熱するとどうなる？', a: ['よく煮れば消える', '加熱しても消えない', '冷凍すれば消える'], ok: 1, why: '煮ても焼いても凍らせても、毒は消えない' },
  { q: '免許があっても料理してはいけないフグは？', a: ['トラフグ', 'ヒガンフグ', 'コクテンフグ'], ok: 2, why: 'コクテンフグは毒の強い部位が広く、さばけるフグに入っていない' },
  { q: '取り除いた毒のある部位はどうする？', a: ['鍵のかかる容器に入れて処分する', '海に捨てる', '市場に売る'], ok: 0, why: '毒の部位は、人が食べないように鍵つきの容器で処分する' },
];

type Part = { name: string; edible: boolean; note: string; x: number; y: number; r: number };
/** フグの絵（左向き・viewBox 320×190）の上の位置。実技と教本で同じものを使う */
const PARTS: Part[] = [
  { name: '身（筋肉）', edible: true, note: 'てっさ・てっちりになる', x: 190, y: 80, r: 19 },
  { name: '皮', edible: true, note: 'トラフグの皮は湯引きにする', x: 150, y: 40, r: 11 },
  { name: '白子（精巣）', edible: true, note: '冬のごちそう', x: 226, y: 104, r: 11 },
  { name: 'ひれ', edible: true, note: '乾かしてひれ酒に', x: 118, y: 106, r: 11 },
  { name: '肝臓（キモ）', edible: false, note: '猛毒。どんなにおいしそうでも食べない', x: 120, y: 132, r: 12 },
  { name: '卵巣（真子）', edible: false, note: '猛毒', x: 164, y: 122, r: 12 },
  { name: '腸', edible: false, note: '毒がある', x: 200, y: 142, r: 11 },
  { name: '目（眼球）', edible: false, note: '毒がある', x: 86, y: 78, r: 9 },
];

/** トラフグの絵（手続き生成）。markers で部位の印を足す */
function fuguSvg(markers: string): string {
  return `<svg viewBox="0 0 320 190" class="fg-fish" aria-hidden="true">
    <path d="M238 95 L305 52 Q296 95 305 138 Z" fill="#6f735f"/>
    <path d="M165 36 Q200 8 232 40 Z" fill="#6f735f"/>
    <ellipse cx="150" cy="96" rx="98" ry="62" fill="#8d9380"/>
    <path d="M60 110 Q150 190 246 112 Q150 150 60 110Z" fill="#e9e5d2"/>
    <g fill="#3d4033" opacity=".55"><circle cx="150" cy="58" r="5"/><circle cx="182" cy="62" r="4.5"/><circle cx="212" cy="74" r="4"/><circle cx="120" cy="66" r="4"/><circle cx="170" cy="88" r="3.5"/></g>
    <ellipse cx="118" cy="106" rx="16" ry="9" fill="#6f735f" transform="rotate(-20 118 106)"/>
    <circle cx="86" cy="78" r="11" fill="#f5f3e6"/><circle cx="86" cy="78" r="6" fill="#1b1d18"/>
    <path d="M62 112 q10 5 20 0" fill="none" stroke="#3d4033" stroke-width="2.2" stroke-linecap="round"/>
    ${markers}</svg>`;
}

const bookMarks = () => PARTS.map((p, i) => `<g><circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.edible ? 'rgba(80,200,120,.5)' : 'rgba(230,70,70,.55)'}" stroke="${p.edible ? '#3fb46a' : '#e04a4a'}" stroke-width="2"/><text x="${p.x}" y="${p.y + 4.5}" text-anchor="middle" font-size="13" font-weight="900" fill="#fff" stroke="#1b1d18" stroke-width="2.4" paint-order="stroke">${i + 1}</text></g>`).join('');

/** 教本：2 ページ。無料で何度でも読める。試験に出るのと同じ内容 */
export function runFuguBook(root: HTMLElement, close: () => void): void {
  let page = 0;
  const show = () => {
    const body = page === 0
      ? `<p class="mg-note">学科で出る問題と答え。<b>腕前（特上・上・並）が高いほど、ふぐの売値とふぐ料理の注文報酬が上がる</b>（並 ×${FUGU_EXAM.gradeMult.ok}・上 ×${FUGU_EXAM.gradeMult.good}・特上 ×${FUGU_EXAM.gradeMult.top}）</p>
         <ul class="fg-list">${QUIZ.map((q) => `<li><b>${q.q}</b><br>答え：${q.a[q.ok]}<br><span>${q.why}</span></li>`).join('')}</ul>`
      : `<p class="mg-note">フグの8部位。<b style="color:#6fe09a">緑＝毒なし</b>　<b style="color:#ff8a8a">赤＝毒あり</b></p>
         <div class="fg-stage">${fuguSvg(bookMarks())}</div>
         <ul class="fg-list parts">${PARTS.map((p, i) => `<li class="${p.edible ? 'ok' : 'ng'}"><b>${i + 1}. ${p.name}</b>　${p.edible ? '毒なし' : '毒あり'}<br><span>${p.note}</span></li>`).join('')}</ul>`;
    root.innerHTML = `<div class="mg-head"><b>ふぐの教本</b><span>${page + 1}/2　${page === 0 ? '学科' : '実技'}</span></div>${body}
      <div class="mg-choices two">${page === 0 ? '<button type="button" class="btn sec" id="bk-x">とじる</button><button type="button" class="btn pri" id="bk-n">次へ ▶</button>' : '<button type="button" class="btn sec" id="bk-p">◀ 前へ</button><button type="button" class="btn pri" id="bk-x">とじる</button>'}</div>`;
    root.querySelector('#bk-x')!.addEventListener('click', close);
    root.querySelector('#bk-n')?.addEventListener('click', () => { page = 1; show(); root.scrollTop = 0; });
    root.querySelector('#bk-p')?.addEventListener('click', () => { page = 0; show(); root.scrollTop = 0; });
  };
  show();
}

export type FuguResult = {
  passed: boolean; why: string; grade?: FuguGrade; left: number;
  quizOk: number; quizN: number; partsOk: number; partsN: number;
  quizPts: number; practicalPts: number; bonusPts: number; total: number;
};

/** 結果画面の内訳（学科◯点・実技◯点・合計◯点／合格ライン） */
export function fuguBreakdown(r: FuguResult): string {
  return `<div class="fg-score">学科 <b>${r.quizPts}</b>点（${r.quizOk}/${r.quizN}問）<br>実技 <b>${r.practicalPts + r.bonusPts}</b>点（正しい仕分け ${r.partsOk}/${r.partsN}か所 ${r.practicalPts}点＋時間 ${r.bonusPts}点）<br>合計 <b>${r.total}</b>点／合格ライン ${FUGU_EXAM.passScore}点（100点満点）</div>`;
}
type Fx = { knife: () => void; ng: () => void };

const gen = (html: string) => `<div class="mg-say">${faceSvg('gen')}<p><b>漁協の源さん（検査員）</b><br>${html}</p></div>`;

/** 学科 → 実技「さばき」（左＝皿・右＝毒の缶、制限時間つき）。終わったら合計点で合否（暫定：学科10点×3＋実技6点×8＋時間最大22点＝100点、70点以上で合格）。 */
export function runFuguExam(root: HTMLElement, fx: Fx, done: (r: FuguResult) => void): void {
  const quiz = [...QUIZ].sort(() => Math.random() - 0.5).slice(0, 3);
  const parts = [...PARTS].sort(() => Math.random() - 0.5);
  let qi = 0, quizOk = 0;
  const head = (right: string) => `<div class="mg-head"><b>ふぐ調理師試験</b><span>${right}</span></div>`;
  const finish = (partsOk: number, left: number, finished: boolean, note: string) => {
    const sc = fuguScore(quizOk, partsOk, left, finished);
    done({
      passed: sc.passed, why: sc.passed ? '' : `${sc.total}点で、合格ライン${FUGU_EXAM.passScore}点に届かなかった。${note}`,
      grade: sc.passed ? fuguGradeOf(left) : undefined, left,
      quizOk, quizN: quiz.length, partsOk, partsN: parts.length,
      quizPts: sc.quiz, practicalPts: sc.practical, bonusPts: sc.bonus, total: sc.total,
    });
  };

  const intro = () => {
    root.innerHTML = `${head('受験開始')}${gen(`ふぐ調理師試験を始めるぞ。まず学科が${quiz.length}問（1問${FUGU_EXAM.quizPt}点）。そのあと実技で、点数の合計が<b>${FUGU_EXAM.passScore}点以上</b>なら合格だ。`)}<button type="button" class="btn pri" id="ex-start">はじめる</button>`;
    root.querySelector('#ex-start')!.addEventListener('click', showQuiz);
  };

  const showQuiz = () => {
    const q = quiz[qi];
    root.innerHTML = `${head(`学科 ${qi + 1}/${quiz.length}`)}<p class="mg-q">${q.q}</p><div class="mg-choices">${q.a.map((a, i) => `<button type="button" class="btn sec" data-i="${i}">${a}</button>`).join('')}</div>`;
    root.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) => b.addEventListener('click', () => {
      if (Number(b.dataset.i) === q.ok) { quizOk++; next(); return; }
      fx.ng();
      root.innerHTML = `${head(`学科 ${qi + 1}/${quiz.length}`)}${gen(`惜しい。「${q.q}」の答えは<b>${q.a[q.ok]}</b>。${q.why}。`)}<button type="button" class="btn pri" id="ex-next">次へ</button>`;
      root.querySelector('#ex-next')!.addEventListener('click', next);
    }));
  };
  const next = () => { qi++; if (qi < quiz.length) showQuiz(); else practicalIntro(); };

  const practicalIntro = () => {
    root.innerHTML = `${head('実技')}${gen(`実技だ。フグの部位が1つずつ光る。<b>食べられるなら左の皿、毒なら右の缶</b>へはじけ（スワイプか、下のボタン）。${parts.length}か所を${FUGU_EXAM.practicalSec}秒で。正しく仕分けるたびに${FUGU_EXAM.partPt}点、早く終えるほど加点だ。間違えた部位は0点（先には進める）。`)}<button type="button" class="btn pri" id="ex-go">はじめ！</button>`;
    root.querySelector('#ex-go')!.addEventListener('click', practical);
  };

  const practical = () => {
    let pi = 0, t = FUGU_EXAM.practicalSec, over = false, partsOk = 0;
    const wrong: string[] = [];
    root.innerHTML = `${head(`実技 <span id="fg-n">1/${parts.length}</span>`)}<div class="mg-bar"><i id="fg-bar"></i></div>
      <div class="fg-stage" id="fg-stage"><div id="fg-svg"></div><div class="fg-label" id="fg-label"></div><div class="fg-chip" id="fg-chip"></div><div class="fg-yosi" id="fg-yosi">よし</div></div>
      <div class="fg-targets"><button type="button" class="fg-plate" id="fg-l">◀<b>皿</b><small>食べられる</small></button><button type="button" class="fg-can" id="fg-r"><b>毒の缶</b><small>捨てる</small>▶</button></div>
      <div class="mg-time" id="fg-time"></div>`;
    const $q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
    const stage = $q('#fg-stage')!;
    const show = () => {
      const p = parts[pi];
      $q('#fg-svg')!.innerHTML = fuguSvg(`<g class="fg-hot"><circle cx="${p.x}" cy="${p.y}" r="${p.r + 6}" fill="rgba(255,235,120,.35)" stroke="#ffe36a" stroke-width="3"/><circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="rgba(255,235,120,.7)"/></g>`);
      $q('#fg-label')!.textContent = p.name;
      $q('#fg-n')!.textContent = `${pi + 1}/${parts.length}`;
    };
    const decide = (toPlate: boolean) => {
      if (over) return;
      const p = parts[pi];
      if (toPlate !== p.edible) { fx.ng(); wrong.push(p.name); }
      else { fx.knife(); partsOk++; }
      const chip = $q('#fg-chip')!;
      chip.textContent = p.name;
      chip.className = 'fg-chip';
      void chip.offsetWidth;
      chip.className = `fg-chip go ${toPlate ? 'l' : 'r'}`;
      const y = $q('#fg-yosi')!;
      y.classList.remove('pop'); void y.offsetWidth; y.classList.add('pop');
      pi++;
      if (pi >= parts.length) { over = true; finish(partsOk, Math.max(0, t), true, wrong.length ? `間違えた部位：${wrong.join('・')}` : ''); return; }
      show();
    };
    $q('#fg-l')!.addEventListener('click', () => decide(true));
    $q('#fg-r')!.addEventListener('click', () => decide(false));
    let sx: number | null = null;
    stage.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    stage.addEventListener('pointerup', (e) => { if (sx === null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 36) decide(dx < 0); });
    show();
    let last = performance.now();
    const step = () => {
      const bar = $q('#fg-bar');
      if (!bar || over) return; // closed or finished
      const now = performance.now();
      t -= (now - last) / 1000; last = now;
      bar.style.width = `${Math.max(0, (t / FUGU_EXAM.practicalSec) * 100)}%`;
      bar.classList.toggle('low', t < 6);
      $q('#fg-time')!.textContent = `⏳ 残り ${Math.max(0, Math.ceil(t))} 秒`;
      if (t > 0) requestAnimationFrame(step);
      else { over = true; fx.ng(); finish(partsOk, 0, false, `実技は時間切れ（${parts.length}か所のうち ${pi} か所）。${wrong.length ? `間違えた部位：${wrong.join('・')}` : ''}`); }
    };
    requestAnimationFrame(step);
  };
  intro();
}
