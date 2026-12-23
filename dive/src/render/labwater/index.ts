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

const MOON = new THREE.Color(0.5, 0.66, 1.0);
const SUN_WARM = new THREE.Color(0xfff3dc);

export class LabWater {
  readonly pipeline: Pipeline;
  private caustics = new Caustics();
  private cur: Num = resolve(AREA_ENV.reef);
  private w = 0;
  private h = 0;
  /** 今の水の浮遊物の倍率（0 なら描かない所） */
  get particles(): number { return this.cur.particles; }

  constructor(private renderer: THREE.WebGLRenderer, private mobile: boolean) {
    this.pipeline = new Pipeline(renderer);
    this.pipeline.dofOn = false;
    this.pipeline.farBlur = true; // 泳ぐ時の遠くだけのにじみ（lab の既定）
    bindCaustics(this.caustics);
    this.caustics.update(0);
  }

  /** ゾーンに合わせて水の値を寄せ、OPTICS へ書く。env.update の後に呼ぶ（光はここで上書きする） */
  update(dt: number, time: number, zone: ZoneId, envOverride: AreaEnv | undefined, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, light: { darkness: number; night: number; weatherLight: number; moonSun: number; moonAmb: number }): void {
    const tgt = resolve(envOverride ?? AREA_ENV[zone]);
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
    this.caustics.update(time, this.mobile ? 2 : 1);
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera): void {
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (v.x !== this.w || v.y !== this.h) { this.w = v.x; this.h = v.y; this.pipeline.setSize(v.x, v.y); }
    this.renderer.toneMapping = THREE.NoToneMapping; // 色の仕上げ（ACES）は Pipeline が行う
    this.pipeline.render(scene, cam);
  }
}
