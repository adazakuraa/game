import './styles.css';
import './theme.css';
import { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
if (!canvas) throw new Error('Missing #game-canvas element.');

// 起動のローディングに出す「海の豆知識」（毎回ちがう 1 つ）
const TIPS = [
  'ウミガメは肺で息をする。眠るときは、海の中で何時間も息を止めていられる。',
  'ハリセンボンのとげは、およそ 350 本。ふだんは寝かせていて、ふくらむと立つ。',
  '深い海では赤い色から先に見えなくなる。水深 10m では、赤い魚が黒っぽく見える。',
  'タコには心臓が 3 つある。血は青い。',
  'ジンベエザメは世界でいちばん大きな魚。食べるのは小さなプランクトン。',
  '満ち潮と引き潮は、1 日におよそ 2 回ずつ。月と太陽が海の水を引っぱって起きる。',
  'シーグラスは、海に流れたびんのかけら。波と砂にもまれて、何十年もかけて角が取れる。',
  'イルカは眠るとき、脳の半分ずつを休ませる。',
];
const tipEl = document.getElementById('bt-tip');
if (tipEl) tipEl.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];

// let the loading screen paint before the heavy procedural build
requestAnimationFrame(() =>
  setTimeout(() => {
    const t0 = performance.now();
    (window as unknown as Record<string, unknown>).__T_SCRIPT__ = Math.round(t0);
    const game = new Game(canvas);
    game.start();
  }, 30),
);
