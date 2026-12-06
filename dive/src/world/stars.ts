/**
 * 水上の夜空：実在の明るい星（赤経・赤緯・等級・色）と、暗い星・天の川を、観測地の緯度と恒星時で空に置く。
 * 星は赤道座標の単位ベクトルで持ち、1 つの行列（setSky）で地平座標（東＝+x・上＝+y・北＝-z）へ回す。
 */
import * as THREE from 'three';

/** [名前, 赤経（時）, 赤緯（度）, 等級, 色指数 B-V] 北半球・南半球の明るい星（約 80 個） */
const BRIGHT: [string, number, number, number, number][] = [
  ['Sirius', 6.752, -16.72, -1.46, 0.0], ['Canopus', 6.399, -52.7, -0.74, 0.15], ['Arcturus', 14.261, 19.18, -0.05, 1.23],
  ['Rigil Kent', 14.66, -60.83, -0.01, 0.71], ['Vega', 18.616, 38.78, 0.03, 0.0], ['Capella', 5.278, 46.0, 0.08, 0.8],
  ['Rigel', 5.242, -8.2, 0.13, -0.03], ['Procyon', 7.655, 5.22, 0.34, 0.42], ['Achernar', 1.629, -57.24, 0.46, -0.16],
  ['Betelgeuse', 5.919, 7.41, 0.5, 1.85], ['Hadar', 14.064, -60.37, 0.61, -0.23], ['Altair', 19.846, 8.87, 0.76, 0.22],
  ['Acrux', 12.443, -63.1, 0.76, -0.24], ['Aldebaran', 4.599, 16.51, 0.85, 1.54], ['Antares', 16.49, -26.43, 0.96, 1.83],
  ['Spica', 13.42, -11.16, 0.97, -0.23], ['Pollux', 7.755, 28.03, 1.14, 1.0], ['Fomalhaut', 22.961, -29.62, 1.16, 0.09],
  ['Deneb', 20.69, 45.28, 1.25, 0.09], ['Mimosa', 12.795, -59.69, 1.25, -0.23], ['Regulus', 10.14, 11.97, 1.35, -0.11],
  ['Adhara', 6.977, -28.97, 1.5, -0.21], ['Castor', 7.577, 31.89, 1.58, 0.03], ['Gacrux', 12.519, -57.11, 1.6, 1.59],
  ['Shaula', 17.56, -37.1, 1.62, -0.22], ['Bellatrix', 5.419, 6.35, 1.64, -0.22], ['Elnath', 5.438, 28.61, 1.65, -0.13],
  ['Miaplacidus', 9.22, -69.72, 1.68, 0.0], ['Alnilam', 5.604, -1.2, 1.69, -0.18], ['Alnair', 22.137, -46.96, 1.74, -0.13],
  ['Alnitak', 5.679, -1.94, 1.77, -0.21], ['Alioth', 12.9, 55.96, 1.77, -0.02], ['Dubhe', 11.062, 61.75, 1.79, 1.07],
  ['Mirfak', 3.405, 49.86, 1.8, 0.48], ['Wezen', 7.14, -26.39, 1.83, 0.67], ['Sargas', 17.622, -42.998, 1.87, 0.4],
  ['Kaus Australis', 18.403, -34.38, 1.85, -0.03], ['Avior', 8.375, -59.51, 1.86, 1.2], ['Alkaid', 13.792, 49.31, 1.86, -0.19],
  ['Menkalinan', 5.992, 44.95, 1.9, 0.03], ['Atria', 16.811, -69.03, 1.92, 1.44], ['Alhena', 6.629, 16.4, 1.93, 0.0],
  ['Peacock', 20.427, -56.74, 1.94, -0.2], ['Polaris', 2.53, 89.26, 1.98, 0.6], ['Mirzam', 6.378, -17.96, 1.98, -0.24],
  ['Alphard', 9.46, -8.66, 2.0, 1.44], ['Hamal', 2.12, 23.46, 2.0, 1.15], ['Diphda', 0.726, -17.99, 2.04, 1.02],
  ['Nunki', 18.921, -26.3, 2.05, -0.2], ['Menkent', 14.111, -36.37, 2.06, 1.01], ['Mirach', 1.162, 35.62, 2.06, 1.58],
  ['Alpheratz', 0.14, 29.09, 2.06, -0.11], ['Rasalhague', 17.582, 12.56, 2.07, 0.16], ['Kochab', 14.845, 74.16, 2.08, 1.47],
  ['Saiph', 5.796, -9.67, 2.09, -0.18], ['Denebola', 11.818, 14.57, 2.14, 0.09], ['Algol', 3.136, 40.96, 2.1, -0.05],
  ['Gienah', 12.263, -17.54, 2.59, -0.11], ['Mizar', 13.399, 54.93, 2.23, 0.02], ['Sadr', 20.37, 40.26, 2.23, 0.67],
  ['Eltanin', 17.943, 51.49, 2.23, 1.52], ['Schedar', 0.675, 56.54, 2.24, 1.17], ['Naos', 8.06, -40.0, 2.25, -0.27],
  ['Almach', 2.065, 42.33, 2.26, 1.37], ['Caph', 0.153, 59.15, 2.27, 0.34], ['Dschubba', 16.005, -22.62, 2.29, -0.12],
  ['Eps Sco', 16.836, -34.29, 2.29, 1.15], ['Merak', 11.031, 56.38, 2.37, 0.0], ['Phecda', 11.897, 53.69, 2.44, 0.0],
  ['Gamma Cas', 0.945, 60.72, 2.47, -0.15], ['Imai', 12.252, -58.75, 2.8, -0.24], ['Ruchbah', 1.43, 60.24, 2.68, 0.13],
  ['Megrez', 12.257, 57.03, 3.31, 0.08], ['Segin', 1.906, 63.67, 3.37, -0.15], ['Zubenelgenubi', 14.848, -16.04, 2.75, 0.15],
  ['Sabik', 17.173, -15.72, 2.43, 0.06], ['Sheratan', 1.911, 20.81, 2.64, 0.13], ['Alderamin', 21.309, 62.59, 2.45, 0.22],
  ['Enif', 21.736, 9.88, 2.39, 1.52], ['Markab', 23.079, 15.2, 2.49, -0.04], ['Scheat', 23.063, 28.08, 2.42, 1.67],
  ['Algenib', 0.221, 15.18, 2.83, -0.19], ['Albireo', 19.512, 27.96, 3.18, 1.13], ['Kaus Media', 18.35, -29.83, 2.7, 1.38],
  ['Tarazed', 19.771, 10.61, 2.72, 1.52], ['Zeta Oph', 16.619, -10.57, 2.56, 0.02], ['Muphrid', 13.911, 18.4, 2.68, 0.58],
  ['Alphecca', 15.578, 26.71, 2.23, -0.02], ['Unukalhai', 15.738, 6.43, 2.65, 1.17], ['Menkar', 3.038, 4.09, 2.53, 1.63],
];

/** B-V → 色（おおよそ。青白〜白〜黄〜橙〜赤） */
export function bvColor(bv: number): [number, number, number] {
  const T: [number, number, number, number][] = [[-0.3, 0.6, 0.72, 1.0], [0.0, 0.78, 0.86, 1.0], [0.3, 0.97, 0.96, 0.95], [0.6, 1.0, 0.92, 0.76], [1.0, 1.0, 0.8, 0.55], [1.5, 1.0, 0.64, 0.4], [2.0, 1.0, 0.52, 0.34]];
  const x = Math.max(T[0][0], Math.min(T[T.length - 1][0], bv));
  for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i], k = (x - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; }
  return [1, 0.5, 0.34];
}

const eq = (raH: number, decDeg: number): THREE.Vector3 => {
  const a = (raH * 15 * Math.PI) / 180, d = (decDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d));
};

/** 銀河面：天の北極（赤経 12h51m・赤緯 +27.13°）が銀河の北極。銀河系の中心は赤経 17h46m・赤緯 -28.9°（いて座） */
const GAL_POLE = eq(12.857, 27.13);
const GAL_CENTER = eq(17.76, -28.94);

const STAR_VS = /* glsl */ `
attribute float aMag; attribute vec3 aCol; attribute float aSoft;
uniform float uScale; uniform float uTime; uniform float uAlpha;
varying vec3 vCol; varying float vA; varying float vSoft;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  float up = normalize(w.xyz - modelMatrix[3].xyz).y;
  // 地平線に近いほど暗く（大気の吸収）
  float ext = smoothstep(0.0, 0.16, up);
  float tw = 0.88 + 0.12 * sin(uTime * (2.0 + fract(aMag * 13.0) * 3.0) + aMag * 40.0);
  float s = mix(max(1.0, 3.6 - aMag * 0.62), 14.0, aSoft);
  gl_PointSize = s * uScale;
  vA = uAlpha * ext * tw * mix(clamp(1.25 - aMag * 0.17, 0.12, 1.0), 0.05 + aMag * 0.0, aSoft);
  vCol = aCol; vSoft = aSoft;
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_Position.z = gl_Position.w;
}`;
const STAR_FS = /* glsl */ `
precision highp float;
varying vec3 vCol; varying float vA; varying float vSoft;
void main(){
  vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
  float core = smoothstep(1.0, 0.0, r);
  float a = mix(core * core * 1.4, core * core, vSoft) * vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol, a);
}`;

export class StarSky {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  /** 観測地の緯度（度）。沖縄のあたり */
  lat = 26;

  constructor() {
    const pos: number[] = [], mag: number[] = [], col: number[] = [], soft: number[] = [];
    const push = (v: THREE.Vector3, m: number, c: [number, number, number], sf = 0) => { pos.push(v.x * 900, v.y * 900, v.z * 900); mag.push(m); col.push(c[0], c[1], c[2]); soft.push(sf); };
    for (const [, ra, dec, m, bv] of BRIGHT) push(eq(ra, dec), m, bvColor(bv));
    // 暗い星：等級ごとの数は 10^(0.5m) に比例（実際の空と同じ分布）。全天で約 3000 個（3〜6.2 等）
    let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const nByMag = (m: number) => Math.round(7 * Math.pow(10, 0.5 * (m - 3)) * 1.2);
    for (let m = 3; m < 6.2; m += 0.4) {
      const n = nByMag(m + 0.2);
      for (let i = 0; i < n; i++) {
        const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
        const v = new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z);
        // 天の川に近いほど多い（銀緯の分布）
        const gl = Math.abs(v.dot(GAL_POLE));
        if (rnd() > 1 - gl * 0.55) continue;
        push(v, m + rnd() * 0.4, bvColor(rnd() * 1.4 - 0.1));
      }
    }
    // 天の川：銀河面に沿った細かい暗い光の粒（ぼんやりした帯）。中心方向（いて座）ほど濃い
    const e1 = GAL_CENTER.clone(), e2 = new THREE.Vector3().crossVectors(GAL_POLE, e1).normalize();
    for (let i = 0; i < 2600; i++) {
      const l = rnd() * Math.PI * 2;
      const dens = 0.45 + 0.55 * Math.max(0, Math.cos(l)); // 中心（l=0）に濃く
      if (rnd() > dens) continue;
      const b = (rnd() + rnd() + rnd() - 1.5) * 0.2 * (0.7 + 0.5 * Math.max(0, Math.cos(l)));
      const v = e1.clone().multiplyScalar(Math.cos(l) * Math.cos(b)).addScaledVector(e2, Math.sin(l) * Math.cos(b)).addScaledVector(GAL_POLE, Math.sin(b));
      push(v, 3 + rnd(), bvColor(0.4 + rnd() * 0.6), 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMag', new THREE.Float32BufferAttribute(mag, 1));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aSoft', new THREE.Float32BufferAttribute(soft, 1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: STAR_VS, fragmentShader: STAR_FS, transparent: true, depthTest: false, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 1 }, uTime: { value: 0 }, uAlpha: { value: 0 } },
    });
    const pts = new THREE.Points(g, this.mat);
    pts.frustumCulled = false; pts.renderOrder = -9;
    this.group.add(pts);
    this.group.matrixAutoUpdate = false;
    this.group.visible = false;
  }

  /** 恒星時 lstHours（時）の空を作る。赤道座標 → 地平座標（東＝+x・上＝+y・北＝-z） */
  setSky(lstHours: number, camPos: THREE.Vector3, alpha: number, dpr: number, t: number): void {
    this.group.visible = alpha > 0.01;
    this.mat.uniforms.uAlpha.value = alpha; this.mat.uniforms.uScale.value = dpr; this.mat.uniforms.uTime.value = t;
    const th = (lstHours * 15 * Math.PI) / 180, ph = (this.lat * Math.PI) / 180;
    const sT = Math.sin(th), cT = Math.cos(th), sP = Math.sin(ph), cP = Math.cos(ph);
    // 行：sx＝東、sy＝上、sz＝-北
    this.group.matrix.set(
      -sT, cT, 0, camPos.x,
      cP * cT, cP * sT, sP, camPos.y,
      sP * cT, sP * sT, -cP, camPos.z,
      0, 0, 0, 1,
    );
    this.group.matrixWorldNeedsUpdate = true;
  }
}
