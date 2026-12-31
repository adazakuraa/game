// lab の水の描画を通常版へつなぐ層（PR-1）。?labwater=1 のときだけ Game が作る。
//  ・エリアごとの水の値（AREA_ENV）を、今いるゾーンへ時間でなめらかに寄せて OPTICS / 霧の uniform へ書く
//  ・光（太陽・空）の強さと色を lab の env 倍率で決める（夜・洞窟の暗さ・天気は通常版の値を掛ける）
//  ・描画は Pipeline（不透明物→霧→半透明物→ボケ・仕上げ）
import * as THREE from 'three';
import { AREA_ENV, AREA_ENV_DEFAULT, type AreaEnv } from '../../world/areaEnv';
import type { ZoneId } from '../../world/layout';
import { Caustics } from './caustics';
import { bindCaustics, OPTICS } from './optics';
import { Pipeline } from './pipeline';

type Num = { sigma: number[]; scatter: number[]; turb: number; sun: number; hemi: number; hemiTop: THREE.Color; hemiBot: THREE.Color; particles: number };

function resolve(e: AreaEnv): Num {
  const D = AREA_ENV_DEFAULT;
  return {
    sigma: [...(e.sigma ?? D.sigma)], scatter: [...(e.scatter ?? D.scatter)], turb: e.turb ?? D.turb,
    sun: e.sun ?? D.sun, hemi: e.hemi ?? D.hemi,
    hemiTop: new THREE.Color(e.hemiColors?.[0] ?? D.hemiColors[0]), hemiBot: new THREE.Color(e.hemiColors?.[1] ?? D.hemiColors[1]),
    particles: e.particles ?? D.particles,
  };
}

/** まわりの水を見る輪：[半径 m, 点の数, 1 点の重み] */
const BLEND_RINGS: [number, number, number][] = [[13, 6, 0.55], [27, 8, 0.4], [42, 10, 0.22]];

const MOON = new THREE.Color(0.5, 0.66, 1.0);
const SUN_WARM = new THREE.Color(0xfff3dc);

export class LabWater {
  readonly pipeline: Pipeline;
  private caustics = new Caustics();
  private cur: Num = resolve(AREA_ENV.reef);
  private tgt: Num = resolve(AREA_ENV.reef);
  private at = new THREE.Vector2(1e9, 0);
  private rev = -1;
  private w = 0;
  private h = 0;
  /** 今の水の浮遊物の倍率（0 なら描かない所） */
  get particles(): number { return this.cur.particles; }

  constructor(private renderer: THREE.WebGLRenderer, private mobile: boolean) {
    this.pipeline = new Pipeline(renderer);
    this.pipeline.dofOn = false;
    this.pipeline.farBlur = true; // 泳ぐ時の遠くだけのにじみ（lab の既定）
    // 2026-12-31 本人指示「太陽の光が強すぎる・遠くがぼやけすぎ」：lab より霧を薄く、光の輪を弱くする
    OPTICS.uFog.value.set(0.7, 2.5);
    OPTICS.uGlow.value = 0.3;
    bindCaustics(this.caustics);
    this.caustics.update(0);
  }

  /**
   * 今いる場所の水：まわり（半径 BLEND m まで）のゾーンの値を、近いほど重く平均する。境目を越えた瞬間に目標が切り替わらず、
   * 泳ぐにつれて水の色・明るさが少しずつ変わる。洞窟は岩で閉じているので、外の水とは混ぜない。
   */
  private blend(x: number, z: number, envAt: (x: number, z: number) => { zone: ZoneId; env: AreaEnv }): void {
    const T = this.tgt, here = envAt(x, z), sum = resolve(here.env);
    let W = 1;
    if (here.zone !== 'cave') for (const [r, n, w0] of BLEND_RINGS) for (let i = 0; i < n; i++) {
      const a = ((i + (r % 2) * 0.5) / n) * Math.PI * 2, q = envAt(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (q.zone === 'cave') continue;
      const e = resolve(q.env), f = w0 / (W + w0);
      for (let c = 0; c < 3; c++) { sum.sigma[c] += (e.sigma[c] - sum.sigma[c]) * f; sum.scatter[c] += (e.scatter[c] - sum.scatter[c]) * f; }
      sum.turb += (e.turb - sum.turb) * f; sum.sun += (e.sun - sum.sun) * f; sum.hemi += (e.hemi - sum.hemi) * f; sum.particles += (e.particles - sum.particles) * f;
      sum.hemiTop.lerp(e.hemiTop, f); sum.hemiBot.lerp(e.hemiBot, f);
      W += w0;
    }
    Object.assign(T, sum);
  }

  /** 今いる場所に合わせて水の値を寄せ、OPTICS へ書く。env.update の後に呼ぶ（光はここで上書きする）。rev は世界の作り替えの番号（変わったら計算し直す） */
  update(dt: number, time: number, pos: THREE.Vector3, envAt: (x: number, z: number) => { zone: ZoneId; env: AreaEnv }, rev: number, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, light: { darkness: number; night: number; weatherLight: number; moonSun: number; moonAmb: number }): void {
    const jump = Math.hypot(pos.x - this.at.x, pos.z - this.at.y);
    if (jump > 1 || rev !== this.rev) { this.blend(pos.x, pos.z, envAt); this.at.set(pos.x, pos.z); this.rev = rev; }
    const tgt = this.tgt;
    if (jump > 60) dt = 99; // 移動（ダイブの開始・ホーム）では、前の場所の色を引きずらない
    const k = 1 - Math.exp(-dt * 0.6); // 通常版の ZONE_WATER の寄せ方と同じ時定数
    const c = this.cur;
    for (let i = 0; i < 3; i++) { c.sigma[i] += (tgt.sigma[i] - c.sigma[i]) * k; c.scatter[i] += (tgt.scatter[i] - c.scatter[i]) * k; }
    c.turb += (tgt.turb - c.turb) * k; c.sun += (tgt.sun - c.sun) * k; c.hemi += (tgt.hemi - c.hemi) * k; c.particles += (tgt.particles - c.particles) * k;
    c.hemiTop.lerp(tgt.hemiTop, k); c.hemiBot.lerp(tgt.hemiBot, k);

    OPTICS.uSigma.value.set(c.sigma[0], c.sigma[1], c.sigma[2]);
    OPTICS.uTurb.value = c.turb;
    OPTICS.uTime.value = time;
    const D = light.darkness;
    const sc = (1 - D * 0.88);
    (this.pipeline.fogMat.uniforms.uScatter.value as THREE.Vector3).set(c.scatter[0] * sc, c.scatter[1] * sc, c.scatter[2] * sc);
    // 光の強さ：lab の倍率（2.8・1.1 が基準）に、夜・洞窟の暗さと天気を掛ける。深さの減りは材質側（OPTICS）が行う
    sun.intensity = 2.8 * c.sun * (1 - D) * light.weatherLight + light.moonSun;
    sun.color.copy(SUN_WARM).lerp(MOON, light.night * 0.6);
    hemi.intensity = 1.1 * c.hemi * (1 - D * 0.96) * (0.6 + 0.4 * light.weatherLight) + light.moonAmb;
    hemi.color.copy(c.hemiTop).lerp(MOON, light.night * 0.45);
    hemi.groundColor.copy(c.hemiBot);
    // 光の筋：浅いほど強く、夜・屋根の下・曇りでは出ない
    const depth = Math.max(0, -pos.y);
    const fu = this.pipeline.fogMat.uniforms, day = (1 - D) * light.weatherLight * Math.min(1, c.sun) / (1 + c.turb * 14);
    fu.uRays.value = 0.045 * day;
    // 目の慣れ：深いほど少し明るく見せる（深い所でも地形と魚が読める。上限つきなので、深さの暗さは残る）
    const ex = 1.14 * (1 + 0.6 * (1 - Math.exp(-depth / 18)));
    this.pipeline.finalMat.uniforms.uExposure.value += (ex - this.pipeline.finalMat.uniforms.uExposure.value) * (1 - Math.exp(-dt * 0.8));
    this.caustics.update(time, this.mobile ? 2 : 1);
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera): void {
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (v.x !== this.w || v.y !== this.h) { this.w = v.x; this.h = v.y; this.pipeline.setSize(v.x, v.y); }
    this.renderer.toneMapping = THREE.NoToneMapping; // 色の仕上げ（ACES）は Pipeline が行う
    this.pipeline.render(scene, cam);
  }
}
