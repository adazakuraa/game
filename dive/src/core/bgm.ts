/**
 * BGM（タイトル・メニュー画面としおさい亭。水中は鳴らさない）。
 * 曲は Web Audio で 1 小節ずつ組み立てる（合成音＋ FluidR3_GM の楽器サンプル。出典は bgm/CREDITS.md）。
 * 楽器のサンプルは `bgm/samples/<楽器>/<音程>.mp3` を、曲を鳴らすときに取りにいく（GitHub Pages 版の play.html の隣）。
 * 取れなかったときは黙るだけで、ゲームには影響しない。
 */
interface SampleSet { notes: number[]; bufs: Record<number, AudioBuffer> }
interface Bus { dry: GainNode; wet: GainNode; nb: AudioBuffer; buf: Record<string, SampleSet> }
interface SpOpt { vol?: number; dur?: number; att?: number; rel?: number; wet?: number }
type Voice = [string, number, boolean?];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cfg = { [k: string]: any };
interface Song { id: string; name: string; gain: number; /** 高い音をなだらかに削る（Hz）。水の中でこもって聞こえる感じ */ lp?: number; insts: string[]; bpm: number; beats: number; bars: number; bar(c: BaseAudioContext, b: Bus, i: number, t: number, spb: number): void }

const MANIFEST: Record<string, number[]> = {"acoustic_bass":[28,32,36,40,44,48,52,56],"acoustic_guitar_nylon":[40,44,48,52,56,60,64,68,72,76,80,84],"acoustic_guitar_steel":[40,44,48,52,56,60,64,68,72,76,80,84],"electric_bass_finger":[28,32,36,40,44,48,52,56],"electric_piano_1":[48,52,56,60,64,68,72,76,80,84,88],"kalimba":[60,64,68,72,76,80,84,88,92,96],"pad_2_warm":[36,40,44,48,52,56,60,64,68,72,76,80],"steel_drums":[52,56,60,64,68,72,76,80,84,88],"taiko_drum":[40,44,48,52,56,60,64],"vibraphone":[52,56,60,64,68,72,76,80,84,88,92],"woodblock":[60,64,68,72]};
const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

const PCN: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QI: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], 6: [0, 4, 7, 9], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], '7sus': [0, 5, 7, 10], m7b5: [0, 3, 6, 10] };
const rt = (n: string, lo: number): number => { const { pc } = cparse(n); return lo + (((pc - lo) % 12) + 12) % 12; };
const vo = (n: string, base: number): number[] => { const r = rt(n, base); return cparse(n).q.map((i) => r + i); };
function makeReverb(ctx: BaseAudioContext, sec: number, decay: number): ConvolverNode {
  const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  const cv = ctx.createConvolver(); cv.buffer = buf; return cv;
}
function noiseBuf(ctx: BaseAudioContext): AudioBuffer {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
}
function env(g: GainNode, t: number, a: number, peak: number, d: number, end = 0.0001): void { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
function pad(c: BaseAudioContext, bus: Bus, t: number, m: number, dur: number, vol = 0.05, bright = 900): void {
  const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = bright;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  for (const det of [-7, 0, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 0.1); }
  lp.connect(g); g.connect(bus.dry); g.connect(bus.wet);
}
function pluck(c: BaseAudioContext, bus: Bus, t: number, m: number, vol = 0.12, type: OscillatorType = 'triangle', dec = 1.1, wet = 0.5): void {
  const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
  o.type = type; o.frequency.value = mtof(m); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + dec);
  env(g, t, 0.004, vol, dec);
  o.connect(lp).connect(g); g.connect(bus.dry); const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(bus.wet);
  o.start(t); o.stop(t + dec + 0.2);
}
function bass(c: BaseAudioContext, bus: Bus, t: number, m: number, dur = 0.5, vol = 0.2): void {
  const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = mtof(m);
  env(g, t, 0.01, vol, dur); o.connect(g).connect(bus.dry); o.start(t); o.stop(t + dur + 0.1);
}
function hat(c: BaseAudioContext, bus: Bus, t: number, vol = 0.03, dur = 0.05, f = 7000): void {
  const s = c.createBufferSource(); s.buffer = bus.nb; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = f; const g = c.createGain(); env(g, t, 0.002, vol, dur);
  s.connect(hp).connect(g).connect(bus.dry); s.start(t, rnd(0, 0.5), dur + 0.05);
}
/** BGM の中の波の音の大きさ（曲ごとの値にかける）。2026-12-07：波の音だけ大きすぎたので半分に */
const WAVE_GAIN = 0.5;
function wave(c: BaseAudioContext, bus: Bus, t: number, dur: number, vol = 0.05): void { // 寄せては返す波（ノイズのうねり）
  vol *= WAVE_GAIN;
  const s = c.createBufferSource(); s.buffer = bus.nb; s.loop = true;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(1500, t + dur * 0.45); lp.frequency.linearRampToValueAtTime(300, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  s.connect(lp).connect(g); g.connect(bus.dry); s.start(t, rnd(0, 0.4)); s.stop(t + dur + 0.1);
  const h = c.createBufferSource(); h.buffer = bus.nb; h.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.7;
  const g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.setValueAtTime(0.0001, t + dur * 0.2); g2.gain.linearRampToValueAtTime(vol * 0.35, t + dur * 0.55); g2.gain.linearRampToValueAtTime(0.0001, t + dur * 0.95);
  h.connect(bp).connect(g2).connect(bus.dry); h.start(t, rnd(0, 0.4)); h.stop(t + dur + 0.1);
}
function steelpan(c: BaseAudioContext, bus: Bus, t: number, m: number, vol = 0.09, dur = 0.9): void {
  for (const [r, v] of [[1, 1], [2, 0.45], [3, 0.2]]) {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(mtof(m) * r * 1.015, t); o.frequency.exponentialRampToValueAtTime(mtof(m) * r, t + 0.06);
    env(g, t, 0.004, vol * v, dur / (r * 0.7)); o.connect(g); g.connect(bus.dry); const w = c.createGain(); w.gain.value = 0.4; g.connect(w).connect(bus.wet); o.start(t); o.stop(t + dur + 0.3);
  }
}
function kalimba(c: BaseAudioContext, bus: Bus, t: number, m: number, vol = 0.1): void {
  for (const [r, v, d] of [[1, 1, 1.5], [5.4, 0.22, 0.12]]) {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = mtof(m) * r; env(g, t, 0.002, vol * v, d);
    o.connect(g); g.connect(bus.dry); const w = c.createGain(); w.gain.value = 0.6; g.connect(w).connect(bus.wet); o.start(t); o.stop(t + d + 0.2);
  }
}
function taiko(c: BaseAudioContext, bus: Bus, t: number, vol = 0.28, pitch = 80): void {
  const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(pitch * 2, t); o.frequency.exponentialRampToValueAtTime(pitch, t + 0.09); env(g, t, 0.002, vol, 0.35);
  o.connect(g); g.connect(bus.dry); const w = c.createGain(); w.gain.value = 0.25; g.connect(w).connect(bus.wet); o.start(t); o.stop(t + 0.5);
  const s = c.createBufferSource(); s.buffer = bus.nb; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const g2 = c.createGain(); env(g2, t, 0.001, vol * 0.5, 0.06); s.connect(lp).connect(g2).connect(bus.dry); s.start(t, rnd(0, 0.5), 0.1);
}
/** 水の音（泡・ソナー・クジラのような低いうねり）。海の中の音を楽器にした曲（G11〜G13）で使う */
function ping(c: BaseAudioContext, bus: Bus, t: number, m: number, vol = 0.05, glide = 1.01): void { // ソナーのような、長く尾を引く丸い音
  for (const [r, v] of [[1, 1], [2, 0.18]]) {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(mtof(m) * r * glide, t); o.frequency.exponentialRampToValueAtTime(mtof(m) * r, t + 0.25);
    env(g, t, 0.01, vol * v, 2.4); o.connect(g); g.connect(bus.dry); const w = c.createGain(); w.gain.value = 0.9; g.connect(w).connect(bus.wet); o.start(t); o.stop(t + 2.8);
  }
}
function swell(c: BaseAudioContext, bus: Bus, t: number, m: number, dur: number, vol = 0.06): void { // クジラのような、ゆっくり上がって消える低いうねり
  const o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(); o.type = 'sine'; o2.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 380;
  for (const x of [o, o2]) { x.frequency.setValueAtTime(mtof(m) * 0.94, t); x.frequency.linearRampToValueAtTime(mtof(m), t + dur * 0.6); x.frequency.linearRampToValueAtTime(mtof(m) * 0.98, t + dur); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const g2 = c.createGain(); g2.gain.value = 0.35; o.connect(lp); o2.connect(g2).connect(lp); lp.connect(g); g.connect(bus.dry); g.connect(bus.wet); o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
}
function sp(c: BaseAudioContext, bus: Bus, inst: string, m: number, t: number, o: SpOpt = {}): void {
  const e = bus.buf && bus.buf[inst]; if (!e) return;
  let best = e.notes[0]; for (const n of e.notes) if (Math.abs(n - m) < Math.abs(best - m)) best = n;
  const s = c.createBufferSource(); s.buffer = e.bufs[best]; s.playbackRate.value = Math.pow(2, (m - best) / 12);
  const g = c.createGain(), v = o.vol ?? 0.5, att = o.att ?? 0.004;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + att);
  if (o.dur) { const rel = o.rel ?? 0.25; g.gain.setValueAtTime(v, t + o.dur); g.gain.linearRampToValueAtTime(0.0001, t + o.dur + rel); s.start(t); s.stop(t + o.dur + rel + 0.05); } else s.start(t);
  s.connect(g); g.connect(bus.dry);
  if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w).connect(bus.wet); }
}
function padS(c: BaseAudioContext, bus: Bus, inst: string, notes: number[], t: number, dur: number, vol = 0.12, wet = 0.5): void {
  for (let k = 0; k * 2.2 < dur; k++) for (const m of notes) sp(c, bus, inst, m, t + k * 2.2, { vol, dur: 2.2, att: 0.9, rel: 1.1, wet });
}
function cparse(n: string): { pc: number; q: number[] } { const m = /^([A-G])([b#]?)(.*)$/.exec(n)!; return { pc: (PCN[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12, q: QI[m[3]] }; }
function nt(c: BaseAudioContext, b: Bus, v: Voice, m: number, t: number, dur: number, wet = 0.4): void {
  const [inst, vol, sus] = v;
  if (inst.startsWith('syn:')) {
    const k = inst.slice(4);
    if (k === 'pluck') pluck(c, b, t, m, vol, 'triangle', 0.9, 0.5); else if (k === 'kalimba') kalimba(c, b, t, m, vol); else if (k === 'steel') steelpan(c, b, t, m, vol, dur || 0.8); else if (k === 'bass') bass(c, b, t, m, dur || 0.5, vol); else if (k === 'conga') taiko(c, b, t, vol, m); else if (k === 'ping') ping(c, b, t, m, vol);
    return;
  }
  sp(c, b, inst, m, t, { vol, wet, ...(sus && dur ? { dur: dur * 0.95, att: 0.05, rel: 0.25 } : {}) });
}
function chordPad(c: BaseAudioContext, b: Bus, v: Voice, notes: number[], t: number, dur: number): void { if (v[0].startsWith('syn:')) for (const m of notes) pad(c, b, t, m, dur + 0.4, v[1], 650); else padS(c, b, v[0], notes, t, dur, v[1], 0.6); }
const MEL_A: number[][][] = [[[0, 79, 2], [2, 83, 1], [3, 81, 1]], [[0, 79, 1], [1, 78, 1], [2, 74, 2]], [[0, 76, 2], [2, 81, 1], [3, 79, 1]], [[0, 78, 2], [2, 76, 2]], [[0, 74, 1], [1, 78, 1], [2, 81, 2]], [[0, 86, 2], [2, 81, 1], [3, 78, 1]],
  [[0, 79, 2], [2, 83, 2]], [[0, 81, 1], [1, 79, 1], [2, 74, 2]], [[0, 78, 1.5], [1.5, 74, 0.5], [2, 78, 2]], [[0, 83, 2], [2, 81, 1], [3, 78, 1]], [[0, 76, 1], [1, 81, 1], [2, 85, 2]], [[0, 81, 4]]];
const MEL_B: number[][][] = [[[0.5, 83, 0.5], [1, 86, 1], [2.5, 83, 0.5], [3, 79, 1]], [[0, 81, 1], [1.5, 79, 0.5], [2, 74, 2]], [[0.5, 85, 0.5], [1, 81, 1], [2.5, 76, 0.5], [3, 81, 1]], [[0, 85, 1.5], [2, 83, 1], [3, 81, 1]], [[0.5, 81, 0.5], [1, 86, 1], [2.5, 85, 0.5], [3, 81, 1]], [[0, 78, 1], [1, 81, 1], [2, 86, 2]],
  [[0.5, 83, 0.5], [1, 79, 1], [2.5, 74, 0.5], [3, 79, 1]], [[0, 83, 2], [2, 81, 1], [3, 79, 1]], [[0.5, 78, 0.5], [1, 83, 1], [2.5, 86, 0.5], [3, 83, 1]], [[0, 78, 1.5], [1.5, 74, 0.5], [2, 78, 2]], [[0.5, 81, 0.5], [1, 85, 1], [2.5, 88, 0.5], [3, 85, 1]], [[0, 81, 3]]];
const MEL_C: number[][][] = [[[0, 83, 3], [3, 81, 1]], [[0, 79, 2], [2, 74, 2]], [[0, 81, 3], [3, 85, 1]], [[0, 88, 4]], [[0, 86, 3], [3, 85, 1]], [[0, 81, 2], [2, 78, 2]],
  [[0, 83, 2], [2, 86, 2]], [[0, 79, 4]], [[0, 78, 2], [2, 83, 2]], [[0, 86, 3], [3, 83, 1]], [[0, 85, 2], [2, 81, 2]], [[0, 81, 4]]];
function mkB(id: string, name: string, cfg: Cfg): Song {
  const NM = ['D', 'Bm', 'G', 'A', 'D', 'G', 'Bm', 'A'];
  return {
    id, name, gain: cfg.gain || 1, insts: cfg.insts || [], bpm: cfg.bpm || 72, beats: 4, bars: 16,
    bar(c: BaseAudioContext, b: Bus, i: number, t: number, spb: number): void {
      const nm = NM[Math.floor(i / 2)], ch = vo(nm, 50), r = rt(nm, 33), hi = ch.map((m) => m + 12);
      if (i % 2 === 0) { wave(c, b, t, spb * 8, cfg.wave ?? 0.055); chordPad(c, b, cfg.pad, vo(nm, 50), t, spb * 8); }
      // はじめの 4 小節：カリンバ（＋ 2 小節目から軽い伴奏）
      // cfg.intro があれば、はじめの 4 小節の楽器・音の高さ・旋律と、5 小節目からの合いの手を差し替える（2026-12-07 ラウンジ風の候補）
      const iv: Voice = cfg.intro?.v ?? cfg.kal, oct: number = cfg.intro?.oct ?? 0;
      const kp: number[][] = (cfg.intro?.kp ?? [[[0, 74], [1.5, 78], [3, 81]], [[0.5, 83], [2, 81], [3.5, 78]], [[0, 76], [1, 78], [2.5, 74]], [[1, 81], [2, 78], [3, 76]]])[i % 4];
      const acc: number[] | null = cfg.intro && 'acc' in cfg.intro ? cfg.intro.acc : [86, 83, 81, 86];
      if (i < 4) kp.forEach(([p, m, d]) => nt(c, b, iv, m + oct, t + p * spb, d ? spb * d : 0.8, 0.5));
      else if (i % 2 === 0 && acc) nt(c, b, iv, acc[(i >> 1) % 4] + oct, t + 3.5 * spb, 0.8, 0.5);
      const g = i < 4 ? 0.7 : 1;
      if (i >= 2) {
        if (cfg.style === 'arp8') [0, 2, 1, 3, 2, 1, 3, 2].forEach((n, j) => nt(c, b, [cfg.arp[0], cfg.arp[1] * (j === 0 ? 1.3 : 1) * g], (n < ch.length ? hi[n] : hi[n - ch.length] + 12) - 12 + (j % 8 === 7 ? 12 : 0), t + j * spb / 2, spb * 0.5, 0.45));
        if (cfg.style === 'offbeat') { nt(c, b, [cfg.arp[0], cfg.arp[1] * 1.2 * g], r + 12, t, spb * 0.9, 0.3); [0.5, 1.5, 2.5, 3.5].forEach((p, j) => ch.forEach((m, q) => nt(c, b, [cfg.arp[0], cfg.arp[1] * 0.8 * g], m + 7, t + p * spb + q * 0.01, spb * 0.4, 0.3))); }
        if (cfg.style === 'bossa') { nt(c, b, [cfg.arp[0], cfg.arp[1] * 1.3 * g], r + 12, t, spb * 0.9, 0.3); nt(c, b, [cfg.arp[0], cfg.arp[1] * 1.1 * g], r + 19, t + 2 * spb, spb * 0.9, 0.3); [1.5, 3, 3.5].forEach((p) => ch.slice(1).forEach((m, q) => nt(c, b, [cfg.arp[0], cfg.arp[1] * 0.9 * g], m + 7, t + p * spb + q * 0.012, spb * 0.4, 0.3))); }
        if (cfg.ep) [1.5, 3.5].forEach((p) => ch.forEach((m, q) => nt(c, b, cfg.ep, m + 12, t + p * spb + q * 0.01, spb * 0.5, 0.35)));
      }
      if (i >= 4) {
        if (cfg.shaker !== false) for (let j = 0; j < 8; j++) hat(c, b, t + j * spb / 2, (j % 2 ? 0.01 : 0.016) * (cfg.shaker || 1), 0.05, 9000);
        if (cfg.perc) cfg.perc.forEach(([p, m, vol]: number[]) => nt(c, b, [cfg.percInst, vol], m, t + p * spb, 0.3, 0.2));
      }
      if (i >= (cfg.bassFrom ?? 8)) { nt(c, b, cfg.bass, r, t, spb * 1.8, 0); nt(c, b, [cfg.bass[0], cfg.bass[1] * 0.8], r + 7, t + 2 * spb, spb * 1.5, 0); }
      if (i >= 4) cfg.melSet[i - 4].forEach(([p, m, d]: number[]) => nt(c, b, cfg.mel, m, t + p * spb, spb * d, 0.45));
    }
  };
}
// ラウンジ風 B16 の旋律：はじめの 4 小節はギターの「呼びかけと応え」（2026-12-07 本人決定。元の候補 7）。5 小節目からは MEL_A
const B16_INTRO = { v: ['acoustic_guitar_nylon', 0.42], oct: 0, acc: null,
  kp: [[[0, 74, 1], [1, 71, 0.5], [1.5, 69, 0.5], [2, 66, 2]], [[0.5, 64, 0.5], [1, 66, 0.5], [1.5, 69, 0.5], [2, 62, 2]],
    [[0, 71, 1], [1, 69, 0.5], [1.5, 66, 0.5], [2, 62, 2]], [[0.5, 64, 0.5], [1, 66, 0.5], [1.5, 69, 0.5], [2, 71, 2]]] };
const B16_CFG: Cfg = { gain: 1.9, insts: ['vibraphone', 'acoustic_guitar_nylon', 'electric_piano_1', 'kalimba', 'pad_2_warm', 'electric_bass_finger', 'woodblock'], style: 'arp8', arp: ['acoustic_guitar_nylon', 0.22], ep: ['electric_piano_1', 0.2], kal: ['kalimba', 0.45], pad: ['pad_2_warm', 0.08], bass: ['electric_bass_finger', 0.4, true], mel: ['vibraphone', 0.5], melSet: MEL_A, perc: [[3, 60, 0.13]], percInst: 'woodblock', bpm: 74, intro: B16_INTRO };
const MENU_SONGS_LIST: Song[] = [
  mkB('B11', 'B11「原曲・旋律ちがい（やさしい）」', { style: 'arp8', arp: ['syn:pluck', 0.05], kal: ['syn:kalimba', 0.085], pad: ['syn:pad', 0.016], bass: ['syn:bass', 0.15], mel: ['syn:steel', 0.07], melSet: MEL_A, perc: [[1.5, 150, 0.06], [3, 130, 0.05]], percInst: 'syn:conga' }),
  mkB('B12', 'B12「原曲・軽く弾むリズム」', { style: 'offbeat', arp: ['syn:pluck', 0.04], kal: ['syn:kalimba', 0.085], pad: ['syn:pad', 0.016], bass: ['syn:bass', 0.15], mel: ['syn:steel', 0.07], melSet: MEL_B, perc: [[1, 150, 0.05], [3, 130, 0.05]], percInst: 'syn:conga' }),
  mkB('B13', 'B13「実楽器・スチールドラム」', { gain: 2.0, insts: ['steel_drums', 'acoustic_guitar_nylon', 'kalimba', 'pad_2_warm', 'acoustic_bass', 'taiko_drum'], style: 'arp8', arp: ['acoustic_guitar_nylon', 0.26], kal: ['kalimba', 0.45], pad: ['pad_2_warm', 0.09], bass: ['acoustic_bass', 0.4, true], mel: ['steel_drums', 0.5], melSet: MEL_A, perc: [[1.5, 52, 0.16], [3, 48, 0.14]], percInst: 'taiko_drum' }),
  mkB('B16', 'B16「実楽器・ヴィブラフォンとエレピ」', B16_CFG),
];

// ---- 採用曲 G12「深い青のうねり」（2026-12-08 本人決定。候補 G12b の旋律）。海の中の音（クジラのうねり・ソナー・波・こだま）を楽器にした 32 小節の曲 ----
// 作り方（dive/IMPROVEMENT_TRACKER.md に「原則 → 直したこと」で記録）：メインテーマを作る・ループは 1 分強で途中で編成を変える・前に出しすぎない・残響は控えめ・音の強さと出だしを少しばらつかせる。
// 和音の進行 `prog`（音階の何度か）と旋律の型 `MOT`（[拍, 和音の根から音階で何段上か, 長さ]。0・2・4・7・9 は和音の音）を `form` の順に並べて組み立てる。拍の頭の旋律は必ず和音の音。
const SCALES: Record<string, number[]> = { maj: [0, 2, 4, 5, 7, 9, 11], mix: [0, 2, 4, 5, 7, 9, 10], lyd: [0, 2, 4, 6, 7, 9, 11], dor: [0, 2, 3, 5, 7, 9, 10], min: [0, 2, 3, 5, 7, 8, 10], phr: [0, 1, 3, 5, 7, 8, 10] };
const sn = (key: number, sc: string, idx: number): number => key + SCALES[sc][((idx % 7) + 7) % 7] + 12 * Math.floor(idx / 7);
const MOT: Record<string, number[][]> = {
  B1: [[0, 2, 1], [1, 4, 1], [2, 7, 1], [3, 9, 1]],                                          // 和音の音で上る
  B2: [[0, 4, 0.5], [0.5, 5, 0.5], [1, 7, 1], [2, 7, 0.5], [2.5, 5, 0.5], [3, 4, 1]],        // はずむ（6 度を通る）
  B3: [[0, 4, 1], [1, 7, 1.5], [2.5, 5, 0.5], [3, 4, 1]],                                   // 呼びかけ
  B4: [[0, 2, 1], [1, 4, 1], [2, 7, 2]],                                                    // ふわっと上がる長い音
  B5: [[0.5, 7, 0.5], [1, 9, 1], [2, 7, 0.5], [2.5, 9, 0.5], [3, 11, 1]],                   // きらきら（高め）
  B6: [[0, 4, 0.5], [0.5, 5, 0.5], [1, 4, 0.5], [1.5, 2, 0.5], [2, 4, 1], [3, 2, 0.5], [3.5, 4, 0.5]], // さざ波（順に動く）
  BE: [[0, 4, 1], [1, 5, 0.5], [1.5, 7, 0.5], [2, 7, 2]],                                   // 終わり（上のオクターブで止まる。明るい）
};
interface Theme { prog: number[]; form: string[]; bprog: number[]; bform: string[] }
const THEMES: Record<string, Theme> = {
  T4: { prog: [0, 4, 5, 2, 3, 0, 1, 4], form: ['B3', 'B4', 'B3', 'BE', 'B3', 'B1', 'B4', 'BE'], bprog: [5, 3, 4, 2, 5, 3, 1, 4], bform: ['B4', 'B3', 'B4', 'B3', 'B4', 'B1', 'B3', 'BE'] },
  T5: { prog: [0, 2, 3, 0, 5, 3, 1, 4], form: ['B4', 'B4', 'B3', 'B4', 'B4', 'B1', 'B3', 'BE'], bprog: [3, 1, 4, 0, 3, 5, 1, 4], bform: ['B4', 'B3', 'B4', 'B4', 'B3', 'B4', 'B1', 'BE'] },
  T6: { prog: [0, 3, 5, 4, 0, 3, 1, 4], form: ['B2', 'B1', 'B6', 'B3', 'B2', 'B5', 'B6', 'BE'], bprog: [5, 4, 3, 1, 5, 4, 1, 4], bform: ['B6', 'B2', 'B6', 'B3', 'B6', 'B2', 'B1', 'BE'] },
  T3: { prog: [0, 5, 1, 4, 0, 5, 3, 4], form: ['B5', 'B1', 'B5', 'B4', 'B5', 'B1', 'B2', 'BE'], bprog: [3, 2, 1, 4, 3, 5, 1, 4], bform: ['B6', 'B3', 'B6', 'B3', 'B4', 'B2', 'B1', 'BE'] },
};
function mkG(id: string, name: string, cfg: Cfg): Song {
  const th = THEMES[cfg.theme];
  // 音の強さと出だしを少しだけばらつかせる（機械的に聞こえないように）。残響は控えめに
  const hn = (c: BaseAudioContext, b: Bus, v: Voice, m: number, t: number, dur: number, wet: number, echo = false, spb = 0.6): void => {
    nt(c, b, [v[0], v[1] * rnd(0.9, 1.08), v[2]], m, t + rnd(0, 0.01), dur, wet * 0.7);
    if (echo) for (let n = 1; n <= 2; n++) nt(c, b, [v[0], v[1] * Math.pow(0.42, n), v[2]], m, t + n * spb * 0.75, dur, 0.8); // 水の中のこだま（やまびこ）
  };
  return {
    id, name, gain: cfg.gain || 1.8, lp: cfg.lp, insts: cfg.insts || [], bpm: cfg.bpm, beats: 4, bars: 32,
    bar(c: BaseAudioContext, b: Bus, i: number, t: number, spb: number): void {
      const sec = i >> 3, bi = i & 7, bridge = sec === 2;           // 0 軽く → 1 そろう → 2 別の和音で薄く → 3 戻る
      const prog = bridge ? th.bprog : th.prog, form = bridge ? th.bform : th.form, r = prog[bi];
      const on = (L: Cfg, def: number[]): boolean => (L.s ?? def).includes(sec);
      const D = cfg.sev ? [0, 2, 4, 6, 7, 9] : [0, 2, 4, 7, 9, 11];
      const tone = (j: number, oct: number): number => sn(cfg.key + oct, cfg.sc, r + D[j]);
      for (const L of cfg.comp || []) {
        if (!on(L, [0, 1, 2, 3]) || i < (L.from ?? 0)) continue;
        const base = -12 + (L.oct ?? 0);
        if (L.t === 'arp') (L.pat as number[]).forEach((j, k) => { if (j >= 0) hn(c, b, L.v, tone(j, base), t + k * spb / 2, spb * 0.5, 0.4, !!L.echo, spb); });
        else if (L.t === 'ping') { if (bi % (L.every ?? 2) === 0) ping(c, b, t + (L.at ?? 0) * spb, tone(L.idx ?? 2, base + 12), L.vol ?? 0.05, L.flat ? 1 : 1.01); }
        else if (L.t === 'swell') { if (bi % (L.every ?? 2) === 0) swell(c, b, t, tone(0, -12 + (L.oct ?? 0)), spb * 4 * (L.every ?? 2), L.vol ?? 0.06); }
        else if (L.t === 'wave') { if (bi % (L.every ?? 2) === 0) wave(c, b, t, spb * 4 * (L.every ?? 2), L.vol ?? 0.04); }
        else if (L.t === 'stab') for (const p of L.at as number[]) (L.tones ?? [0, 1, 2]).forEach((j: number, q: number) => hn(c, b, L.v, tone(j, base), t + p * spb + q * (L.strum ?? 0.01), spb * (L.len ?? 0.5), 0.35));
        else if (L.t === 'pad') chordPad(c, b, L.v, [0, 1, 2].map((j) => tone(j, base)), t, spb * 4);
      }
      const B = cfg.bass;
      if (B && on(B, [0, 1, 2, 3]) && i >= (B.from ?? 4)) (B.pat as number[][]).forEach(([p, off, d]) => hn(c, b, B.v, sn(cfg.key - 24, cfg.sc, r + off), t + p * spb, spb * d, 0));
      const Dm = cfg.drums;
      if (Dm && on(Dm, [1, 3])) {
        (Dm.kick || []).forEach((p: number) => taiko(c, b, t + p * spb, Dm.kv ?? 0.2, 55));
        (Dm.snare || []).forEach((p: number) => hat(c, b, t + p * spb, Dm.sv ?? 0.05, 0.1, 2200));
        (Dm.hat || []).forEach((p: number, j: number) => hat(c, b, t + p * spb, (Dm.hv ?? 0.014) * (j % 2 ? 0.7 : 1), 0.05, 9000));
        (Dm.wood || []).forEach((p: number) => nt(c, b, ['woodblock', Dm.wv ?? 0.14], 64, t + p * spb, 0.3, 0.2));
      }
      if (sec === 0 && bi < 2) return;                              // はじめの 2 小節は伴奏だけ
      const m: number[][] | undefined = cfg.motifs ? cfg.motifs[bridge ? 'b' : 'm'][bi] : MOT[form[bi]], v: Voice = bridge ? (cfg.mel2 ?? cfg.mel) : cfg.mel, oct = 12 * (cfg.melOct ?? 0) + (bridge ? (cfg.bOct ?? 0) : 0);
      if (m) m.forEach(([p, off, d]) => hn(c, b, v, sn(cfg.key + oct, cfg.sc, r + off), t + p * spb, spb * d, 0.45, !!cfg.melEcho, spb));
    }
  };
}
const G12_CFG: Cfg = { theme: 'T3', key: 62, sc: 'maj', bpm: 80, gain: 1.24, sev: true, melEcho: true,
    insts: ['electric_piano_1', 'vibraphone', 'pad_2_warm', 'electric_bass_finger'], mel: ['electric_piano_1', 0.45], mel2: ['vibraphone', 0.45],
    comp: [{ t: 'swell', every: 2, vol: 0.025, oct: 12 }, { t: 'pad', v: ['pad_2_warm', 0.09] }, { t: 'ping', every: 2, at: 0, vol: 0.045, idx: 4 }, { t: 'arp', v: ['syn:pluck', 0.04], pat: [0, -1, -1, 2, -1, 1, -1, -1], oct: 12, echo: true, s: [1, 3] }, { t: 'wave', every: 4, vol: 0.035 }],
    bass: { v: ['electric_bass_finger', 0.38, true], pat: [[0, 0, 2.5]], from: 4 } };
const G12_SONG: Song = mkG('G12', 'G12「深い青のうねり」', G12_CFG);

// ───── 潜水中の BGM（エリアごと 5 案）。波の音は入れない ─────
interface AreaPal { id: string; ry: string; name: string; key: number; sc: string; bpm: number; lp: number; mel: string; mel2: string; padI: string; bub: number; sw: number; pg: number; bs: number; n: string[] }
const AREA_PAL: AreaPal[] = [
  { id: 'lagoon', ry: 'flow', name: '浅瀬ラグーン', key: 62, sc: 'maj', bpm: 86, lp: 0, mel: 'vibraphone', mel2: 'electric_piano_1', padI: 'pad_2_warm', bub: 0.8, sw: 0.5, pg: 0.7, bs: 0.8, n: ['陽だまりの砂', '海草のゆれ', 'こもれびの泡', 'やわらかな潮', 'ひるさがり'] },
  { id: 'reef', ry: 'lively', name: 'サンゴ礁', key: 64, sc: 'lyd', bpm: 94, lp: 0, mel: 'kalimba', mel2: 'vibraphone', padI: 'pad_2_warm', bub: 1, sw: 0.4, pg: 0.8, bs: 0.8, n: ['魚たちの群れ', 'きらめく枝', '色の波', 'はじける泡', 'にぎやかな礁'] },
  { id: 'rocky', ry: 'mid', name: '岩礁', key: 57, sc: 'dor', bpm: 78, lp: 4500, mel: 'electric_piano_1', mel2: 'vibraphone', padI: 'pad_2_warm', bub: 0.4, sw: 0.7, pg: 0.7, bs: 1.1, n: ['岩のすきま', '潜むもの', '影の回廊', 'ゆっくりの潮', '岩陰の灯り'] },
  { id: 'dropoff', ry: 'calm', name: 'ドロップオフ', key: 55, sc: 'lyd', bpm: 66, lp: 4500, mel: 'vibraphone', mel2: 'electric_piano_1', padI: 'pad_2_warm', bub: 0.3, sw: 1.3, pg: 0.8, bs: 1, n: ['青の断崖', '大物の気配', '沖へのひろがり', '落ちていく青', 'はるかな壁'] },
  { id: 'cold', ry: 'calm', name: '流氷の入り江', key: 62, sc: 'min', bpm: 62, lp: 3600, mel: 'vibraphone', mel2: 'kalimba', padI: 'pad_2_warm', bub: 0.2, sw: 0.6, pg: 1.3, bs: 0.5, n: ['氷の天井', '凍える静けさ', 'ひび割れる音', '白い光', 'ゆっくり沈む雪'] },
  { id: 'ruins', ry: 'mid', name: '海底遺跡', key: 57, sc: 'phr', bpm: 70, lp: 4000, mel: 'electric_piano_1', mel2: 'vibraphone', padI: 'pad_2_warm', bub: 0.3, sw: 0.9, pg: 1.1, bs: 1, n: ['石の階段', '沈んだ祈り', '朽ちた帆柱', '眠る街', '忘れられた響き'] },
  { id: 'bluehole', ry: 'calm', name: 'ブルーホール', key: 59, sc: 'lyd', bpm: 60, lp: 4200, mel: 'vibraphone', mel2: 'electric_piano_1', padI: 'pad_2_warm', bub: 0.5, sw: 1.4, pg: 1, bs: 0.8, n: ['底なしの青', '光の柱', '吸い込まれる', '青の祈り', 'まっすぐ下へ'] },
  { id: 'cave', ry: 'calm', name: '水中洞窟', key: 52, sc: 'min', bpm: 56, lp: 2800, mel: 'electric_piano_1', mel2: 'vibraphone', padI: 'pad_2_warm', bub: 0.3, sw: 0.8, pg: 1.4, bs: 0.7, n: ['ライトの輪', '闇のこだま', 'しずくの音', 'せまい通路', '暗がりの奥'] },
  { id: 'kelp', ry: 'flow', name: '海藻の森', key: 60, sc: 'dor', bpm: 72, lp: 0, mel: 'vibraphone', mel2: 'kalimba', padI: 'pad_2_warm', bub: 0.7, sw: 0.8, pg: 0.7, bs: 0.8, n: ['ゆれる緑', '木漏れ日の森', '流れにまかせて', '緑のカーテン', 'そよぐ梢'] },
  { id: 'estuary', ry: 'flow', name: '河口', key: 62, sc: 'mix', bpm: 80, lp: 0, mel: 'acoustic_guitar_nylon', mel2: 'kalimba', padI: 'pad_2_warm', bub: 0.6, sw: 0.6, pg: 0.6, bs: 0.9, n: ['川と海のあいだ', 'にごりの光', 'マングローブの根', '潮のみちひき', '干潟の夕べ'] },
  { id: 'river', ry: 'lively', name: '川', key: 67, sc: 'maj', bpm: 98, lp: 0, mel: 'kalimba', mel2: 'acoustic_guitar_nylon', padI: 'pad_2_warm', bub: 1, sw: 0.2, pg: 0.5, bs: 0.6, n: ['瀬の流れ', '淵のしずけさ', '上流への道', 'きらめく水面', '滝の予感'] },
  { id: 'deep', ry: 'calm', name: '深海', key: 45, sc: 'min', bpm: 52, lp: 2400, mel: 'electric_piano_1', mel2: 'vibraphone', padI: 'pad_2_warm', bub: 0.1, sw: 1.6, pg: 1.3, bs: 0.8, n: ['光のとどかない所', '圧力の音', 'ひとりの深み', 'クジラの歌', '底の底'] },
];
/** 旋律を種（曲の id）から作る。エリアのリズムの傾向 ry × 曲ごとの輪郭 ct で、曲ごとにちがう 8 小節の旋律にする */
const RHY: Record<string, number[][][]> = {
  calm: [[[0, 3], [3, 1]], [[0, 2], [2, 2]], [[0, 1.5], [2, 2]], [[1, 2], [3, 1]], [[0, 4]], [[0, 2], [2.5, 1.5]]],
  flow: [[[0, 1], [1, 1], [2, 2]], [[0, 1.5], [1.5, 0.5], [2, 2]], [[0.5, 1], [1.5, 1], [2.5, 1.5]], [[0, 2], [2, 1], [3, 1]], [[0, 1], [1, 1], [2, 1], [3, 1]]],
  mid: [[[0, 1], [1, 0.5], [1.5, 0.5], [2, 2]], [[0, 1.5], [1.5, 1.5], [3, 1]], [[0.5, 0.5], [1, 1], [2, 1], [3, 1]], [[0, 2], [2, 1], [3, 0.5], [3.5, 0.5]], [[0, 1], [2, 1], [3, 1]]],
  lively: [[[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1]], [[0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 1]], [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 2]], [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]]],
};
function hash(str: string): number { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mkRng(seed: number): () => number { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function genMotifs(id: string, ry: string, ct: number): { m: number[][][]; b: number[][][] } {
  const R = mkRng(hash(id)), pool = RHY[ry];
  const CT = [2, 4, 7, 9, 0]; // 和音の音（根・3 度・5 度…）の度数。強拍はここへ寄せる
  let last = [2, 4, 7, 4, 0][ct % 5];
  const bar = (end: boolean, bias: number): number[][] => {
    const rh = pool[Math.floor(R() * pool.length)], out: number[][] = [];
    rh.forEach(([p, d], k) => {
      let n: number;
      if (end && k === rh.length - 1) n = [0, 4, 7].sort((a, b) => Math.abs(a - last) - Math.abs(b - last))[R() < 0.7 ? 0 : 1];
      else if (k === 0) n = CT.map((x) => x).sort((a, b) => Math.abs(a - last) - Math.abs(b - last))[Math.floor(R() * 2)];
      else { const r = R(); n = last + (r < 0.12 ? 0 : r < 0.5 + bias * 0.25 + (4.5 - last) * 0.07 ? (R() < 0.6 ? 1 : 2) : (R() < 0.6 ? -1 : -2)); }
      n = Math.max(0, Math.min(9, n)); last = n; out.push([p, n, d]);
    });
    return out;
  };
  const bias = [0.6, 0, -0.5, 0.3, -0.3][ct % 5];
  const set = (): number[][][] => { const a = bar(false, bias), b = bar(false, -bias), c = bar(false, bias), d = bar(true, -1); return [a, b, a, c, a, b, c, d]; };
  const m = set(); last = 4;
  const e = bar(false, -bias), f = bar(false, bias), g = bar(false, 0), end = m[7];
  return { m, b: [e, f, e, g, f, e, g, end] };
}
function areaCfg(p: AreaPal, n: number): Cfg {
  const mel: Voice = [p.mel, 0.42], mel2: Voice = [p.mel2, 0.42];
  const base: Cfg = { motifs: genMotifs(`D-${p.id}-${n + 1}`, p.ry, n), key: p.key, sc: p.sc, bpm: p.bpm, lp: p.lp || undefined, sev: true, mel, mel2, insts: [...new Set([p.mel, p.mel2, p.padI, 'electric_bass_finger'])] };
  const sw = { t: 'swell', every: 2, vol: 0.022 * p.sw, oct: 12 }, pad = { t: 'pad', v: [p.padI, 0.09] }, pg = (v: number, e = 2) => ({ t: 'ping', every: e, at: 0, vol: 0.04 * v * p.pg, idx: 4, flat: true });
  const arp = (inst: string, pat: number[], vol = 0.04) => ({ t: 'arp', v: [inst, vol], pat, oct: 12, echo: true });
  const bass = { v: ['electric_bass_finger', 0.34 * p.bs, true], pat: [[0, 0, 2.5]], from: 4 };
  if (n === 0) return { ...base, theme: 'T3', gain: 1.5, melEcho: true, comp: [sw, pad, pg(1)] };
  if (n === 1) return { ...base, theme: 'T6', gain: 1.4, melEcho: true, comp: [pad, sw, arp('syn:kalimba', [0, 2, 1, -1, 2, -1, 1, -1], 0.04)], bass };
  if (n === 2) return { ...base, theme: 'T4', gain: 1.4, melEcho: true, melOct: 0, comp: [pad, pg(1.3, 1), sw, { ...arp('syn:pluck', [0, -1, -1, 2, -1, 1, -1, -1]), s: [1, 3] }], bass };
  if (n === 3) return { ...base, theme: 'T5', bpm: Math.round(p.bpm * 0.85), gain: 1.5, melEcho: true, comp: [{ ...sw, vol: sw.vol * 1.6, every: 1 }, pad, pg(0.8, 4)] };
  return { ...base, theme: 'T3', gain: 1.4, melEcho: true, melOct: 0, comp: [pad, sw, arp('syn:steel', [0, 1, 2, 3, 2, 1, 2, -1], 0.03), pg(0.8)], bass: { ...bass, pat: [[0, 0, 1.5], [2, 4, 1.5]] } };
}
/** 各曲の音量の補正（B16 とそろえる）。曲の id → 倍率 */
const D_GAIN: Record<string, number> = { 'D-bluehole-1': 0.94, 'D-bluehole-2': 0.88, 'D-bluehole-3': 0.97, 'D-bluehole-4': 0.68, 'D-bluehole-5': 0.9, 'D-cave-1': 1.07, 'D-cave-2': 0.91, 'D-cave-3': 1.02, 'D-cave-4': 0.93, 'D-cave-5': 1.02, 'D-cold-1': 1.8, 'D-cold-2': 1.4, 'D-cold-3': 1.48, 'D-cold-4': 1.51, 'D-cold-5': 1.53, 'D-deep-1': 0.79, 'D-deep-2': 0.77, 'D-deep-3': 0.83, 'D-deep-4': 0.62, 'D-deep-5': 0.8, 'D-dropoff-1': 0.95, 'D-dropoff-2': 0.85, 'D-dropoff-3': 0.94, 'D-dropoff-4': 0.72, 'D-dropoff-5': 0.89, 'D-estuary-1': 1.86, 'D-estuary-2': 1.2, 'D-estuary-3': 1.58, 'D-estuary-4': 1.53, 'D-estuary-5': 1.38, 'D-kelp-1': 1.51, 'D-kelp-2': 1.16, 'D-kelp-3': 1.45, 'D-kelp-4': 1.17, 'D-kelp-5': 1.3, 'D-lagoon-1': 1.36, 'D-lagoon-2': 1.04, 'D-lagoon-3': 1.38, 'D-lagoon-4': 1.45, 'D-lagoon-5': 1.23, 'D-reef-1': 2.11, 'D-reef-2': 1.23, 'D-reef-3': 1.58, 'D-reef-4': 2.14, 'D-reef-5': 1.51, 'D-river-1': 2.51, 'D-river-2': 1.27, 'D-river-3': 1.97, 'D-river-4': 2.88, 'D-river-5': 1.74, 'D-rocky-1': 1.05, 'D-rocky-2': 0.83, 'D-rocky-3': 0.99, 'D-rocky-4': 0.98, 'D-rocky-5': 0.94, 'D-ruins-1': 0.99, 'D-ruins-2': 0.84, 'D-ruins-3': 0.93, 'D-ruins-4': 0.86, 'D-ruins-5': 0.92 };
export const DIVE_AREAS: { id: string; name: string; songs: { id: string; name: string }[] }[] = AREA_PAL.map((p) => ({ id: p.id, name: p.name, songs: p.n.map((nm, k) => ({ id: `D-${p.id}-${k + 1}`, name: `${p.name} ${k + 1}「${nm}」` })) }));
const DIVE_SONGS: Song[] = AREA_PAL.flatMap((p) => p.n.map((nm, k) => { const s = mkG(`D-${p.id}-${k + 1}`, `${p.name} ${k + 1}「${nm}」`, areaCfg(p, k)); s.gain *= D_GAIN[s.id] ?? 1; return s; }));

const E1_SONG: Song = {
    id: 'E1', name: 'E1「スラックキーの夕凪」（確定）', gain: 1.7, insts: ['acoustic_guitar_nylon', 'acoustic_guitar_steel', 'acoustic_bass', 'pad_2_warm'],
    bpm: 80, beats: 3, bars: 24,
    bar(c: BaseAudioContext, b: Bus, i: number, t: number, spb: number): void {
      const seq = ['G', 'C', 'G', 'D', 'G', 'C', 'G', 'D', 'G', 'C', 'D', 'G', 'Em', 'C', 'G', 'D', 'G', 'C', 'D', 'G', 'G', 'C', 'D', 'G'];
      const nm = seq[i], r = rt(nm, 43), ch = nm === 'Em' ? [40, 47, 52, 55, 59, 64] : [r, r + 7, r + 12, r + 16 - (nm === 'Em' ? 1 : 0), r + 19, r + 24];
      const sec = i < 4 ? 0 : i < 12 ? 1 : i < 20 ? 2 : 3;
      const pat = sec === 2 ? [0, 3, 2, 4, 3, 2] : sec === 3 ? [0, 2, 4, 3, 5, 3] : [0, 2, 3, 1, 4, 3];
      const chd = nm === 'Em' ? ch : [r, r + 7, r + 12, r + 16, r + 19, r + 24];
      pat.forEach((n, j) => sp(c, b, 'acoustic_guitar_nylon', chd[n], t + j * spb / 2, { vol: j === 0 ? 0.55 : 0.34, wet: 0.35 }));
      if (sec >= 2 || i >= 16) sp(c, b, 'acoustic_bass', r, t, { vol: 0.4, dur: spb * 2.5 });
      if (sec === 2) padS(c, b, 'pad_2_warm', [r + 12, r + 19], t, spb * 3, 0.06, 0.6);
      const M = [[[0, 74, 2], [2, 71, 1]], [[0, 72, 1.5], [1.5, 76, 1.5]], [[0, 74, 1], [1, 71, 1], [2, 67, 1]], [[0, 69, 2], [2, 71, 1]], [[0, 67, 1.5], [1.5, 71, 0.5], [2, 74, 1]], [[0, 76, 2], [2, 74, 1]], [[0, 78, 1], [1, 74, 1], [2, 69, 1]], [[0, 71, 3]],
        [[0, 76, 1.5], [1.5, 74, 0.5], [2, 71, 1]], [[0, 72, 1], [1, 76, 1], [2, 79, 1]], [[0, 74, 2], [2, 71, 0.5], [2.5, 69, 0.5]], [[0, 69, 1], [1, 74, 1], [2, 78, 1]], [[0, 79, 2], [2, 76, 1]], [[0, 74, 1], [1, 72, 1], [2, 76, 1]], [[0, 78, 1.5], [1.5, 76, 0.5], [2, 74, 1]], [[0, 71, 2], [2, 67, 1]]];
      const mi = i < 4 ? -1 : i < 20 ? i - 4 : i - 16;
      if (mi >= 0) M[mi].forEach(([p, m]) => { sp(c, b, 'acoustic_guitar_steel', m - 1, t + p * spb - 0.07, { vol: 0.16 }); sp(c, b, 'acoustic_guitar_steel', m, t + p * spb, { vol: 0.5, wet: 0.35 }); });
      if (i === 3 || i === 11 || i === 19) sp(c, b, 'acoustic_guitar_steel', 91, t + spb * 2, { vol: 0.2, wet: 0.6 });
      if (i % 2 === 0) wave(c, b, t, spb * 6, sec === 0 ? 0.04 : 0.025);
    }
  };

/** 曲の名前（設定の選択肢）。ランダムのときはこの中から選ぶ */
export const MENU_SONGS: { id: string; name: string }[] = [
  { id: 'G12', name: '深い青のうねり（海の中の音）' },
  { id: 'B11', name: '波打ち際の午後（やさしい旋律）' },
  { id: 'B12', name: '波打ち際の午後（軽く弾む）' },
  { id: 'B13', name: '波打ち際の午後（スチールドラム）' },
  { id: 'B16', name: '波打ち際の午後（ラウンジ風）' },
];
export type BgmMode = 'menu' | 'inn' | 'dive' | 'off';
export const SONG_BY_ID: Record<string, Song> = Object.fromEntries([...MENU_SONGS_LIST, G12_SONG, E1_SONG, ...DIVE_SONGS].map((s) => [s.id, s]));

interface Playing { song: Song; gain: GainNode; conv: ConvolverNode; bus: Bus; timer: number; nextBar: number; nextT: number; ready: boolean; dead: boolean }

export class Bgm {
  mode: BgmMode = 'off';
  /** 'random' か MENU_SONGS の id（端末ごとの設定。既定は海の中の音の G12） */
  pref = 'G12';
  /** 潜水中（mode 'dive'）に流す曲の id（Game が今いるエリアの曲を入れる） */
  diveSong = '';
  private volume = 0.7;
  private muted = false;
  private out: GainNode | null = null;
  private nb: AudioBuffer | null = null;
  private ir: AudioBuffer | null = null;
  private samples: Record<string, SampleSet> = {};
  private cur: Playing | null = null;
  private lastMenu = '';

  constructor(private getCtx: () => AudioContext | null) {}

  private ensure(): AudioContext | null {
    const ctx = this.getCtx();
    if (!ctx) return null;
    if (!this.out) {
      this.out = ctx.createGain();
      this.out.gain.value = this.muted ? 0 : this.volume * 0.8;
      this.out.connect(ctx.destination); // 水中のローパスは通さない
      this.nb = noiseBuf(ctx);
      const len = Math.floor(ctx.sampleRate * 3.2), buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2); }
      this.ir = buf;
    }
    return ctx;
  }

  setVolume(v: number): void { this.volume = Math.max(0, Math.min(1, v)); this.applyGain(); }
  setMuted(m: boolean): void { if (m === this.muted) return; this.muted = m; this.applyGain(); }
  private applyGain(): void { const ctx = this.getCtx(); if (this.out && ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.8, ctx.currentTime, 0.1); }

  get playingId(): string | null { return this.cur?.song.id ?? null; }
  get ready(): boolean { return !!this.cur?.ready; }

  private pickMenu(): string {
    if (this.pref !== 'random' && MENU_SONGS.some((s) => s.id === this.pref)) return this.pref;
    const pool = MENU_SONGS.filter((s) => s.id !== this.lastMenu);
    return pool[Math.floor(Math.random() * pool.length)].id;
  }

  /** 流す曲の種類を切り替える。同じ種類なら何もしない（曲の固定を変えたときだけ入れ替える）。outSec／inSec：前の曲が消える秒／次の曲が立ち上がる秒 */
  setMode(mode: BgmMode, outSec = 0.8, inSec = 1.8): void {
    if (!this.ensure()) return;
    if (mode === this.mode) {
      if (mode === 'dive') { if (!this.diveSong || this.cur?.song.id === this.diveSong) return; }
      else if (mode !== 'menu' || this.pref === 'random' || !this.cur || this.cur.song.id === this.pref) return;
    }
    this.stop(outSec);
    this.mode = mode;
    if (mode === 'off') return;
    const id = mode === 'inn' ? 'E1' : mode === 'dive' ? this.diveSong : this.pickMenu();
    if (mode === 'menu') this.lastMenu = id;
    this.start(id, inSec);
  }

  /** 今の曲をだんだん消す（次の setMode までは鳴らさない） */
  fadeOut(sec: number): void { this.stop(sec); this.mode = 'off'; }

  private stop(sec: number): void {
    const p = this.cur, ctx = this.getCtx();
    this.cur = null;
    if (!p || !ctx) return;
    p.dead = true;
    window.clearInterval(p.timer);
    p.gain.gain.cancelScheduledValues(ctx.currentTime);
    p.gain.gain.setValueAtTime(p.gain.gain.value, ctx.currentTime);
    p.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + Math.max(0.05, sec));
    window.setTimeout(() => { try { p.gain.disconnect(); p.conv.disconnect(); } catch { /* すでに外れている */ } }, (Math.max(0.05, sec) + 4) * 1000);
  }

  private start(id: string, inSec: number): void {
    const ctx = this.ctx2(), song = SONG_BY_ID[id];
    if (!ctx || !song || !this.out || !this.nb || !this.ir) return;
    const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(this.out);
    let inp: AudioNode = gain; // 曲が lp を持つときは、高い音を削るフィルターを通してから gain へ
    if (song.lp) { const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = song.lp; lpf.Q.value = 0.5; lpf.connect(gain); inp = lpf; }
    const conv = ctx.createConvolver(); conv.buffer = this.ir;
    const wetG = ctx.createGain(); wetG.gain.value = 0.5; conv.connect(wetG).connect(inp);
    const dry = ctx.createGain(); dry.connect(inp);
    const wet = ctx.createGain(); wet.connect(conv);
    const bus: Bus = { dry, wet, nb: this.nb, buf: this.samples };
    const p: Playing = { song, gain, conv, bus, timer: 0, nextBar: 0, nextT: 0, ready: false, dead: false };
    this.cur = p;
    void this.load(ctx, song.insts).then(() => {
      if (p.dead) return;
      p.ready = true;
      const now = ctx.currentTime;
      p.nextT = now + 0.15;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(song.gain, now + Math.max(0.05, inSec));
      const pump = (): void => {
        if (p.dead) return;
        const spb = 60 / song.bpm, t0 = ctx.currentTime;
        if (p.nextT < t0) p.nextT = t0 + 0.1; // 裏に回っていて遅れた分は飛ばす
        while (p.nextT < t0 + 1.2) { song.bar(ctx, bus, p.nextBar % song.bars, p.nextT, spb); p.nextT += spb * song.beats; p.nextBar++; }
      };
      pump();
      p.timer = window.setInterval(pump, 120);
    }).catch(() => { /* 楽器の音が取れなかった：黙る */ });
  }

  private ctx2(): AudioContext | null { return this.getCtx(); }

  private async load(ctx: AudioContext, names: string[]): Promise<void> {
    const base = new URL('bgm/samples/', document.baseURI).href;
    await Promise.all(names.filter((n) => !this.samples[n]).map(async (n) => {
      const bufs: Record<number, AudioBuffer> = {};
      await Promise.all(MANIFEST[n].map(async (m) => {
        const r = await fetch(`${base}${n}/${m}.mp3`);
        if (!r.ok) throw new Error(`${n}/${m}`);
        bufs[m] = await ctx.decodeAudioData(await r.arrayBuffer());
      }));
      this.samples[n] = { notes: MANIFEST[n], bufs };
    }));
  }
}
