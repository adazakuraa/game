import './styles.css';
import './theme.css';
import './ui2.css';
import { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
if (!canvas) throw new Error('Missing #game-canvas element.');

const TIPS = ['夜の海には、昼にはいない生き物がいる。', '水中ライトで暗い海でも撮れる。', '大きな魚は、遠くから撮ると逃げられにくい。', 'エアが減ってきたら、早めに浮上しよう。', '同じ種でも、体の大きさや模様がちがう個体がいる。', '図鑑が埋まると、ショップに新しい道具が入荷する。'];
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
