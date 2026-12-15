/**
 * テスト用デバッグ機能（実機検証用。完成版では丸ごと削除する。除去手順は dive/RESUME.md の「デバッグ機能の除去手順」）。
 *
 * 方針：セーブ形式は変えない。ここは既存のセーブ項目（money / found / storyMain / rep / day / clock …）へ書き込んで
 * ページを読み直すだけ。ゲーム本体との接点は Game.ts の installDebugPanel() 1 行（マーカー DEBUG-PANEL で囲んである）。
 * 誤操作防止は既存の流儀：ボタン内 2 タップ確認（1 回目で文言が変わり、3.5 秒以内にもう一度押すと実行）。
 * UI は index.html の DEBUG-PANEL ブロック、見た目は styles.css の DEBUG-PANEL ブロック。
 */
import { freshSave, type Save } from './Game';
import { CHAPTERS } from './story';
import { FISHING, STORY, repLevel } from './fishing';
import { AIR_TANK, SHOP } from './photoScore';
import { CHEST_GEAR } from './chests';
import { DIVE_POINTS } from '../world/layout';
import { SPECIES, ZONE_ORDER } from '../life/species';
import { PHOTO_MANIFEST } from '../life/photoManifest.gen';
import { PHOTO_SIZE_IDS } from '../life/photoModels';

export const DEBUG_SAVE_KEY = 'blue-depths-save-v1';

type Host = { save: Save; write: () => void };

/** 図鑑の並び（図鑑画面と同じ：エリア順 → 定義順） */
const DEX_ORDER = [...ZONE_ORDER.flatMap((z) => SPECIES.filter((s) => !s.noPhoto && s.zone === z)), ...SPECIES.filter((s) => !s.noPhoto && !ZONE_ORDER.includes(s.zone))];

/** 時間帯 → その日の経過秒（nightOf / timeLabel と同じ境目） */
const CLOCK = { morning: 0, noon: 240, dusk: FISHING.duskAt, night: FISHING.duskAt + FISHING.duskLen };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const num = (id: string, fallback: number) => {
  const v = Number($<HTMLInputElement>(id)?.value);
  return Number.isFinite(v) ? v : fallback;
};

/** 発見済みの種を、図鑑の並びの先頭から pct% 分にそろえる（足りなければ先頭の未発見から足し、多ければ末尾の発見から消す） */
export function setDexPercent(sv: Save, pct: number): void {
  const want = Math.round((Math.min(100, Math.max(0, pct)) / 100) * DEX_ORDER.length);
  let have = DEX_ORDER.filter((s) => sv.found[s.id]).length;
  if (have < want) {
    for (const s of DEX_ORDER) {
      if (have >= want) break;
      if (!sv.found[s.id]) { sv.found[s.id] = { photo: '', depth: 0, t: Date.now() }; have++; }
    }
  } else if (have > want) {
    for (let i = DEX_ORDER.length - 1; i >= 0 && have > want; i--) {
      if (sv.found[DEX_ORDER[i].id]) { delete sv.found[DEX_ORDER[i].id]; have--; }
    }
  }
}

type Action = { armed: string; run: (sv: Save) => void };

const ACTIONS: Record<string, Action> = {
  // 既存：全部解禁（「最大」）
  'unlock-all': {
    armed: '本当に全解禁する？',
    run: (sv) => {
      sv.owned = [...new Set([...(sv.owned ?? []), ...SHOP.map((g) => g.id), 'fugulicense'])];
      sv.discovered = DIVE_POINTS.map((d) => d.id);
      sv.money = Math.max(sv.money ?? 0, 999999);
      sv.rep = Math.max(sv.rep ?? 0, FISHING.repLevels[FISHING.repLevels.length - 1]);
      sv.story = STORY.length;
      sv.storyMain = CHAPTERS.length;
      sv.storyRead = CHAPTERS.length;
      sv.airLv = AIR_TANK.length - 1;
      sv.tutorial = true;
      sv.shopOn = true;
      sv.boardOn = true; // BOARD_DAY を待たずに掲示板を出す
      sv.dives = Math.max(sv.dives, 1);
    },
  },
  'money-set': { armed: '本当に設定する？', run: (sv) => { sv.money = Math.max(0, Math.round(num('dbg-money', sv.money ?? 0))); } },
  'money-add10k': { armed: '本当に +10,000？', run: (sv) => { sv.money = (sv.money ?? 0) + 10000; } },
  'money-add100k': { armed: '本当に +100,000？', run: (sv) => { sv.money = (sv.money ?? 0) + 100000; } },
  'dex-set': { armed: '本当にこの割合にする？', run: (sv) => setDexPercent(sv, num('dbg-dex', 0)) },
  'chapter-set': {
    armed: '本当にこの章にする？',
    run: (sv) => {
      const n = Math.min(CHAPTERS.length, Math.max(0, Math.round(num('dbg-chapter', 0))));
      sv.storyMain = n;
      sv.storyRead = n >= CHAPTERS.length ? n : n - 1; // 今の章のブリーフィングは未読（通常の進行と同じ）
      sv.storyClaim = [];
      if (n >= 1) { sv.tutorial = true; sv.dives = Math.max(sv.dives, 1); }
      else sv.dives = 0; // 第 1 章の条件は「ダイブ 1 回」。残すとすぐ第 1 章がクリアされ直す
      for (let k = 0; k < n; k++) { const m = CHAPTERS[k].map; if (m && !(sv.discovered ??= ['lagoon']).includes(m)) sv.discovered.push(m); }
    },
  },
  'rep-set': {
    armed: '本当にこの評判にする？',
    run: (sv) => {
      const lv = Math.min(FISHING.repLevels.length, Math.max(1, Math.round(num('dbg-rep', 1))));
      sv.rep = FISHING.repLevels[lv - 1];
      sv.story = Math.min(sv.story ?? 0, lv); // 上げたときは女将さんの話が未読で出る／下げたときは既読を超えない
    },
  },
  'gear-all': {
    armed: '本当に全装備を持つ？',
    run: (sv) => {
      sv.owned = [...new Set([...(sv.owned ?? []), ...SHOP.map((g) => g.id), 'fugulicense', ...Object.keys(CHEST_GEAR)])];
      sv.airLv = AIR_TANK.length - 1;
      sv.shopOn = true;
    },
  },
  'gear-none': { armed: '本当に装備を手放す？', run: (sv) => { sv.owned = []; sv.airLv = 0; } },
  'maps-all': { armed: '本当に全マップを発見済みにする？', run: (sv) => { const ids = DIVE_POINTS.map((d) => d.id); sv.discovered = ids; sv.visited = [...ids]; } },
  'maps-none': { armed: '本当に発見を戻す？', run: (sv) => { sv.discovered = ['lagoon']; sv.visited = ['lagoon']; } },
  'chests-reset': { armed: '本当に宝箱を戻す？', run: (sv) => { sv.chests = []; sv.sceneHints = []; sv.journals = []; } },
  'scenes-reset': { armed: '本当に光景を戻す？', run: (sv) => { sv.scenes = {}; } },
  'spots-reset': { armed: '本当にスポットを戻す？', run: (sv) => { sv.spots = []; } },
  'day-set': { armed: '本当に日数を変える？', run: (sv) => { sv.day = Math.max(1, Math.round(num('dbg-day', sv.day ?? 1))); } },
  'time-morning': { armed: '本当に朝にする？', run: (sv) => { sv.clock = CLOCK.morning; } },
  'time-noon': { armed: '本当に昼にする？', run: (sv) => { sv.clock = CLOCK.noon; } },
  'time-dusk': { armed: '本当に夕方にする？', run: (sv) => { sv.clock = CLOCK.dusk; } },
  'time-night': { armed: '本当に夜にする？', run: (sv) => { sv.clock = CLOCK.night; } },
};

/** ボタン内 2 タップ確認（Phase 7 と同じ流儀。window.confirm はアーティファクトの iframe で塞がれる） */
function armTap(b: HTMLButtonElement, armedLabel: string, run: () => void): void {
  const label = b.textContent;
  let armed = false;
  let timer = 0;
  b.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      b.textContent = armedLabel;
      timer = window.setTimeout(() => { armed = false; b.textContent = label; }, 3500);
      return;
    }
    window.clearTimeout(timer);
    run();
  });
}

function fill(sv: Save): void {
  const st = $('dbg-state');
  const have = DEX_ORDER.filter((s) => sv.found[s.id]).length;
  if (st) {
    st.textContent = `いま：所持金 ${(sv.money ?? 0).toLocaleString('ja-JP')}　図鑑 ${have}/${DEX_ORDER.length}（${Math.round((have / DEX_ORDER.length) * 100)}%）　章 ${sv.storyMain ?? 0}/${CHAPTERS.length}　評判 Lv${repLevel(sv.rep ?? 0)}（${sv.rep ?? 0}pt）　${sv.day ?? 1}日目・clock ${Math.round(sv.clock ?? 0)}　装備 ${(sv.owned ?? []).length}　マップ ${(sv.discovered ?? []).length}/${DIVE_POINTS.length}　宝箱 ${(sv.chests ?? []).length}　光景 ${Object.keys(sv.scenes ?? {}).length}　スポット ${(sv.spots ?? []).length}`;
  }
  const set = (id: string, v: string | number) => { const e = $<HTMLInputElement>(id); if (e) e.value = String(v); };
  set('dbg-money', sv.money ?? 0);
  set('dbg-dex', Math.round((have / DEX_ORDER.length) * 100));
  set('dbg-day', sv.day ?? 1);
  const ch = $<HTMLSelectElement>('dbg-chapter');
  if (ch) {
    ch.innerHTML = ['0 章（はじめから）', ...CHAPTERS.map((c, i) => `${i + 1} 章までクリア（${c.title}）`)].map((t, i) => `<option value="${i}">${t}</option>`).join('');
    ch.value = String(Math.min(sv.storyMain ?? 0, CHAPTERS.length));
  }
  const rp = $<HTMLSelectElement>('dbg-rep');
  if (rp) {
    rp.innerHTML = FISHING.repLevels.map((t, i) => `<option value="${i + 1}">Lv${i + 1}（${t}pt〜）</option>`).join('');
    rp.value = String(repLevel(sv.rep ?? 0));
  }
}

/** デバッグ用ボタンをつなぐ（Game のコンストラクタから 1 回だけ呼ぶ）。実行後はセーブを書いてページを読み直す。 */
export function installDebugPanel(host: Host): void {
  const reset = $<HTMLButtonElement>('reset-save');
  if (reset) {
    armTap(reset, '本当にリセットする？', () => {
      // 修正バッチ2 (1): the HUD size settings (save.ui) are a device preference — a progress reset keeps them
      const ui = host.save.ui;
      try {
        localStorage.removeItem(DEBUG_SAVE_KEY);
        // F4-1 (77)：初期値は新しいゲーム（freshSave）とそろえる（discovered/visited は lagoon・reef）
        if (ui) localStorage.setItem(DEBUG_SAVE_KEY, JSON.stringify({ ...freshSave(), ui }));
      } catch { /* storage unavailable */ }
      window.location.reload();
    });
  }
  const unlock = $<HTMLButtonElement>('unlock-all');
  if (unlock) {
    armTap(unlock, ACTIONS['unlock-all'].armed, () => { ACTIONS['unlock-all'].run(host.save); applyAndReload(host); });
  }
  document.querySelectorAll<HTMLButtonElement>('[data-dbg]').forEach((b) => {
    const a = ACTIONS[b.dataset.dbg ?? ''];
    if (a) armTap(b, a.armed, () => { a.run(host.save); applyAndReload(host); });
  });
  fill(host.save);
  onlyInstall();
}

function applyAndReload(host: Host): void {
  host.write();
  window.location.reload();
}

// ---- 選んだ魚だけを配置するモード（写真風モデルの確認用。セーブとは別に端末ごとの localStorage へ保存）
const ONLY_KEY = 'blue-depths-debug-only';
type OnlySetting = { on: boolean; ids: string[]; per: number };
const ONLY_PER = { def: 4, min: 1, max: 12 };

function readOnly(): OnlySetting {
  try {
    const v = JSON.parse(localStorage.getItem(ONLY_KEY) ?? 'null');
    if (v && typeof v === 'object') {
      const ids = Array.isArray(v.ids) ? v.ids.filter((x: unknown) => typeof x === 'string') : [];
      return { on: !!v.on, ids, per: Math.min(ONLY_PER.max, Math.max(ONLY_PER.min, Math.round(Number(v.per) || ONLY_PER.def))) };
    }
  } catch { /* 保存が使えない・壊れている */ }
  return { on: false, ids: [], per: ONLY_PER.def };
}
function writeOnly(v: OnlySetting): void {
  try { localStorage.setItem(ONLY_KEY, JSON.stringify(v)); } catch { /* 保存が使えない */ }
}

/** 潜り始めに Game が読む。無効・未選択なら null（通常の出現） */
export function debugOnlySetting(): { ids: Set<string>; per: number } | null {
  const v = readOnly();
  const ids = new Set(v.ids.filter((id) => SPECIES.some((s) => s.id === id)));
  return v.on && ids.size ? { ids, per: v.per } : null;
}

function onlyInstall(): void {
  const box = $('dbg-only-list');
  const on = $<HTMLInputElement>('dbg-only-on');
  const per = $<HTMLInputElement>('dbg-only-per');
  const q = $<HTMLInputElement>('dbg-only-q');
  const state = $('dbg-only-state');
  const fold = $('dbg-only');
  if (!box || !on || !per || !fold) return;
  const cur = readOnly();
  on.checked = cur.on;
  per.value = String(cur.per);
  const sel = new Set(cur.ids);
  // 写真風モデルのある種を先頭に、あとは図鑑の並び
  const rows = [...DEX_ORDER].sort((a, b) => Number(b.id in PHOTO_MANIFEST) - Number(a.id in PHOTO_MANIFEST));
  const save = () => {
    const n = Math.min(ONLY_PER.max, Math.max(ONLY_PER.min, Math.round(Number(per.value) || ONLY_PER.def)));
    writeOnly({ on: on.checked, ids: [...sel], per: n });
    if (state) state.textContent = `いま：${on.checked ? '有効' : '無効（通常の出現）'}　選択 ${sel.size} 種　各種 ${n} 匹　※次のダイブから反映`;
  };
  let built = false;
  const build = () => {
    if (built) return;
    built = true;
    box.innerHTML = rows.map((s) => `<label class="dbg-only-row" data-name="${s.name} ${s.id}"><input type="checkbox" data-only-id="${s.id}"${sel.has(s.id) ? ' checked' : ''}> ${s.id in PHOTO_MANIFEST ? '★' : ''}${s.name}<small>${s.id}</small></label>`).join('');
  };
  fold.addEventListener('toggle', () => { if ((fold as HTMLDetailsElement).open) build(); });
  box.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const id = t.dataset.onlyId;
    if (!id) return;
    if (t.checked) sel.add(id); else sel.delete(id);
    save();
  });
  on.addEventListener('change', save);
  per.addEventListener('change', save);
  q?.addEventListener('input', () => {
    build();
    const w = q.value.trim().toLowerCase();
    box.querySelectorAll<HTMLElement>('.dbg-only-row').forEach((r) => { r.hidden = !!w && !(r.dataset.name ?? '').toLowerCase().includes(w); });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-only]').forEach((b) => {
    b.addEventListener('click', () => {
      build();
      sel.clear();
      if (b.dataset.only === 'photo') for (const id of Object.keys(PHOTO_MANIFEST)) sel.add(id);
      // 改良サンプル 50 種（photoModels.ts の PHOTO_SIZE_IDS と同じ）：ワンタップで選び、「有効にする」も入れる（次のダイブから 50 種だけが出る）
      if (b.dataset.only === 'sample50') { for (const id of PHOTO_SIZE_IDS) sel.add(id); on.checked = true; }
      box.querySelectorAll<HTMLInputElement>('input[data-only-id]').forEach((c) => { c.checked = sel.has(c.dataset.onlyId ?? ''); });
      save();
    });
  });
  save();
}
