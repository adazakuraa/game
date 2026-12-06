/**
 * S-4：水上の描画。水中の世界とは別のシーンに、空・上から見た海面・島・港・水上の目印・ボートの航跡を置く。
 * 同じ renderer と camera を使う。水中のシーンは水上モードの間は更新も描画もしない。
 */
import * as THREE from 'three';
import { chartHeightAt, DIVE_POINTS, WORLD } from './layout';
import { PORT } from '../ui/transit';

export const SURF = {
  /** 深さの格子の 1 マス m */
  cell: 6,
  /** 海面の板の一辺 m と分割数 */
  seaSize: 1600,
  seaSeg: 128,
  /** 島の格子はこの z まで（これより北は海のみ） */
  landZ1: -36,
  fogNear: 150,
  fogFar: 900,
  fov: 62,
  /** 船の高さの扱い */
  deckY: 0.75,
};

export type WeatherKind = 'sunny' | 'cloudy' | 'rain' | 'storm';
const WAVE_AMP: Record<WeatherKind, number> = { sunny: 0.8, cloudy: 1, rain: 1.5, storm: 2.4 };

/** 波の高さ（船の揺れも同じ関数） */
export function waveAt(x: number, z: number, t: number, amp = 1): number {
  return 0.18 * amp * (Math.sin(x * 0.11 + t * 0.9) + Math.sin(z * 0.09 - t * 0.7) * 0.8 + Math.sin((x + z) * 0.21 + t * 1.3) * 0.4);
}

const SEA_VS = /* glsl */ `
uniform float uTime; uniform float uAmp;
varying vec3 vW; varying vec3 vN;
void main(){
  vec4 w = modelMatrix * vec4(position,1.0);
  float a = uAmp * 0.18;
  float h = a*(sin(w.x*0.11+uTime*0.9)+sin(w.z*0.09-uTime*0.7)*0.8+sin((w.x+w.z)*0.21+uTime*1.3)*0.4);
  float dx = a*(cos(w.x*0.11+uTime*0.9)*0.11+cos((w.x+w.z)*0.21+uTime*1.3)*0.4*0.21);
  float dz = a*(cos(w.z*0.09-uTime*0.7)*0.8*0.09+cos((w.x+w.z)*0.21+uTime*1.3)*0.4*0.21);
  w.y += h;
  vW = w.xyz; vN = normalize(vec3(-dx*3.0,1.0,-dz*3.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SEA_FS = /* glsl */ `
precision highp float;
uniform sampler2D uChart; uniform vec4 uBox; // minX, minZ, 1/W, 1/H
uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uLight; uniform float uTime;
uniform vec3 uFogCol; uniform vec2 uFog; uniform vec3 uBoat; uniform float uGlow;
varying vec3 vW; varying vec3 vN;
void main(){
  vec2 uv = (vW.xz - uBox.xy) * uBox.zw;
  float inside = step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0);
  float code = texture2D(uChart, clamp(uv,0.0,1.0)).r;
  float d = mix(80.0, code*code*80.0, inside);
  vec3 shallow = vec3(0.38,0.86,0.78), mid = vec3(0.04,0.52,0.72), deep = vec3(0.015,0.1,0.3);
  vec3 col = mix(shallow, mid, smoothstep(0.5,9.0,d));
  col = mix(col, deep, smoothstep(9.0,60.0,d));
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float fres = pow(1.0 - clamp(dot(N,V),0.0,1.0), 3.0);
  vec3 R = reflect(-V,N);
  vec3 sky = mix(uHorizon, uZenith, clamp(R.y*1.6,0.0,1.0));
  col = col * uLight;
  col = mix(col, sky, clamp(0.06 + fres*0.85,0.0,1.0));
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N,H),0.0), 160.0) + 0.15*pow(max(dot(N,H),0.0), 16.0);
  col += uSunCol * spec * step(0.0,uSunDir.y);
  // 岸の白波（水深 0〜0.9m）
  float foamBand = (1.0 - smoothstep(0.1, 0.95, d)) * inside;
  float n = sin(vW.x*0.9+uTime*1.4)*sin(vW.z*0.8-uTime*1.1)*0.5+0.5;
  col = mix(col, vec3(1.0)*uLight*0.95+uSunCol*0.05, foamBand * (0.45 + 0.5*n));
  // 夜のボートの明かりが海面を照らす
  vec2 gb = vW.xz - uBoat.xz;
  col += vec3(1.0,0.78,0.45) * uGlow * 0.55 * exp(-dot(gb,gb)/(2.0*16.0*16.0));
  float dist = length(cameraPosition - vW);
  float f = smoothstep(uFog.x, uFog.y, dist);
  col = mix(col, uFogCol, f);
  gl_FragColor = vec4(col,1.0);
}`;
const SKY_VS = /* glsl */ `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FS = /* glsl */ `
precision highp float;
uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uStars; uniform float uSunSize;
varying vec3 vD;
float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vD);
  float y = clamp(d.y, -0.2, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(max(y,0.0), 0.55));
  col = mix(col, uHorizon*0.9, step(y,0.0));
  float s = max(dot(d,uSunDir),0.0);
  col += uSunCol * (pow(s, 600.0)*uSunSize + pow(s, 12.0)*0.18);
  // 星（夜）
  vec3 g = floor(d*220.0);
  float st = step(0.9965, hash(g)) * uStars * smoothstep(0.0,0.25,d.y);
  col += vec3(st);
  gl_FragColor = vec4(col,1.0);
}`;

export type Atmos = { night: number; weather: WeatherKind };

export class SeaSurface {
  readonly scene = new THREE.Scene();
  private sea!: THREE.Mesh;
  private seaMat!: THREE.ShaderMaterial;
  private skyMat!: THREE.ShaderMaterial;
  private sky!: THREE.Mesh;
  private land: THREE.Mesh | null = null;
  private chart: THREE.DataTexture | null = null;
  private hemi = new THREE.HemisphereLight(0xcfe8ff, 0x445544, 1.0);
  private sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
  private props = new THREE.Group();
  private pillar: THREE.Mesh;
  private pillarOn = false;
  amp = 1;
  active = false;
  /** 格子の高さ（chartHeightAt。陸は正）。ensureChart で作る */
  private hts: Float32Array | null = null;
  private gw = 0;
  private gh = 0;

  // 航跡（泡の粒）
  private wakeN = 260;
  private wakePos = new Float32Array(this.wakeN * 3);
  private wakeAge = new Float32Array(this.wakeN).fill(99);
  private wakeAttr!: THREE.BufferAttribute;
  private wakeAgeAttr!: THREE.BufferAttribute;
  private wakeHead = 0;
  private wakeAcc = 0;

  constructor() {
    const sc = this.scene;
    sc.fog = new THREE.Fog(0xaad0e8, SURF.fogNear, SURF.fogFar);
    sc.add(this.hemi, this.sun, this.props);
    // 空
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uStars: { value: 0 }, uSunSize: { value: 1 } },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 20, 12), this.skyMat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    sc.add(this.sky);
    // 海面（1 枚の板がカメラについてくる）
    this.seaMat = new THREE.ShaderMaterial({
      vertexShader: SEA_VS, fragmentShader: SEA_FS,
      uniforms: {
        uTime: { value: 0 }, uAmp: { value: 1 }, uChart: { value: null }, uBox: { value: new THREE.Vector4() },
        uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
        uLight: { value: 1 }, uBoat: { value: new THREE.Vector3() }, uGlow: { value: 0 }, uFogCol: { value: new THREE.Color() }, uFog: { value: new THREE.Vector2(SURF.fogNear, SURF.fogFar) },
      },
    });
    const g = new THREE.PlaneGeometry(SURF.seaSize, SURF.seaSize, SURF.seaSeg, SURF.seaSeg);
    g.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(g, this.seaMat);
    this.sea.frustumCulled = false;
    sc.add(this.sea);
    // 到着地点の光の柱
    this.pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 60, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    this.pillar.visible = false;
    sc.add(this.pillar);
    // 航跡
    const wg = new THREE.BufferGeometry();
    this.wakeAttr = new THREE.BufferAttribute(this.wakePos, 3);
    this.wakeAgeAttr = new THREE.BufferAttribute(this.wakeAge, 1);
    wg.setAttribute('position', this.wakeAttr); wg.setAttribute('age', this.wakeAgeAttr);
    const wm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute float age; varying float vA; uniform float uScale; void main(){ vA = clamp(1.0-age/3.2,0.0,1.0); vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = (1.6+age*1.6)*uScale/ -mv.z; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord-0.5; float r = length(c); if(r>0.5) discard; gl_FragColor = vec4(1.0,1.0,1.0, vA*0.55*(1.0-r*2.0)); }`,
    });
    const wake = new THREE.Points(wg, wm);
    wake.frustumCulled = false;
    sc.add(wake);
    this.buildProps();
  }

  /** 深さの格子と島を作る（初回だけ。数百 ms）。もう作ってあれば何もしない */
  ensureChart(): void {
    if (this.hts) return;
    const C = SURF.cell;
    const w = Math.ceil((WORLD.maxX - WORLD.minX) / C) + 1, h = Math.ceil((WORLD.maxZ - WORLD.minZ) / C) + 1;
    this.gw = w; this.gh = h;
    const hts = new Float32Array(w * h);
    const data = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const y = chartHeightAt(WORLD.minX + i * C, WORLD.minZ + j * C);
        hts[j * w + i] = y;
        const k = (j * w + i) * 4;
        data[k] = y < 0 ? Math.round(Math.sqrt(Math.min(1, -y / 80)) * 255) : 0;
        data[k + 1] = y > 0 ? Math.round(Math.min(1, y / 40) * 255) : 0;
        data[k + 3] = 255;
      }
    }
    this.hts = hts;
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.chart = tex;
    this.seaMat.uniforms.uChart.value = tex;
    (this.seaMat.uniforms.uBox.value as THREE.Vector4).set(WORLD.minX, WORLD.minZ, 1 / ((w - 1) * C), 1 / ((h - 1) * C));
    this.buildLand();
    this.placeHouse();
  }

  /** しおさい亭は島の上（港の北の陸）に、島の高さに合わせて置く。ボートの出発のカメラの後ろより奥 */
  private placeHouse(): void {
    const x = PORT.x - 14, z = PORT.z - 55;
    let hy = -1;
    for (let dx = -4; dx <= 4; dx += 4) for (let dz = -4; dz <= 4; dz += 4) hy = Math.max(hy, this.heightAtGrid(x + dx, z + dz));
    const g = new THREE.Group();
    const house = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 7), new THREE.MeshLambertMaterial({ color: 0xe9e0cc }));
    house.position.y = 2.25;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3, 4), new THREE.MeshLambertMaterial({ color: 0xb4452f }));
    roof.rotation.y = Math.PI / 4; roof.position.y = 6;
    g.add(house, roof);
    g.position.set(x, Math.max(hy, 0.5) - 0.3, z);
    this.props.add(g);
  }

  private buildLand(): void {
    const C = SURF.cell, w = this.gw;
    const j1 = Math.min(this.gh - 1, Math.ceil((SURF.landZ1 - WORLD.minZ) / C));
    const rows = j1 + 1;
    const pos = new Float32Array(w * rows * 3), col = new Float32Array(w * rows * 3);
    const c = new THREE.Color();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < w; i++) {
        const y = this.hts![j * w + i];
        const k = (j * w + i) * 3;
        pos[k] = WORLD.minX + i * C; pos[k + 1] = Math.max(y, -0.6); pos[k + 2] = WORLD.minZ + j * C;
        if (y < 1.2) c.setRGB(0.86, 0.78, 0.58);
        else if (y < 9) c.setRGB(0.34, 0.52, 0.24).lerp(new THREE.Color(0.86, 0.78, 0.58), Math.max(0, 1 - (y - 1.2) / 3));
        else if (y < 28) c.setRGB(0.16, 0.34, 0.17);
        else c.setRGB(0.45, 0.43, 0.4);
        col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < w - 1; i++) {
      const a = j * w + i, b = a + 1, d = a + w, e = d + 1;
      // 全部水没の升は出さない
      if (this.hts![a] < 0 && this.hts![b] < 0 && this.hts![d] < 0 && this.hts![e] < 0) continue;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.land = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.land.frustumCulled = false;
    this.scene.add(this.land);
  }

  heightAtGrid(x: number, z: number): number {
    if (!this.hts) return -50;
    const C = SURF.cell;
    const i = Math.round((x - WORLD.minX) / C), j = Math.round((z - WORLD.minZ) / C);
    if (i < 0 || j < 0 || i >= this.gw || j >= this.gh) return -80;
    return this.hts[j * this.gw + i];
  }

  /** 港の桟橋としおさい亭、氷の板、海藻の森の水面の葉 */
  private buildProps(): void {
    const wood = new THREE.MeshLambertMaterial({ color: 0x8a6a46 });
    // 桟橋はボートの出発位置（PORT）の脇（西側）に置く。船と重ならない
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 26), wood);
    pier.position.set(PORT.x - 7.5, 0.6, PORT.z - 8);
    this.props.add(pier);
    // 流氷の入り江の氷の板
    const ice = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.5, 6), new THREE.MeshLambertMaterial({ color: 0xeef8ff }), 70);
    const kelp = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.12, 7), new THREE.MeshLambertMaterial({ color: 0x4d5a22 }), 110);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const cold = DIVE_POINTS.find((d) => d.id === 'cold')!, kd = DIVE_POINTS.find((d) => d.id === 'kelp')!;
    for (let i = 0; i < 70; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 70, s = 2 + rnd() * 6;
      p.set(cold.x + Math.cos(a) * r, 0.05, cold.z + Math.sin(a) * r); sc.set(s, 1, s * (0.6 + rnd() * 0.6));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); m.compose(p, q, sc); ice.setMatrixAt(i, m);
    }
    for (let i = 0; i < 110; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 55, s = 1 + rnd() * 3;
      p.set(kd.x + Math.cos(a) * r, 0.04, kd.z + Math.sin(a) * r); sc.set(s, 1, s * (0.5 + rnd() * 0.8));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); m.compose(p, q, sc); kelp.setMatrixAt(i, m);
    }
    this.props.add(ice, kelp);
  }

  /** 空・光・霧を、夜の度合い（0〜1）と天気で決める */
  setAtmosphere(a: Atmos): void {
    this.amp = WAVE_AMP[a.weather];
    const grey = a.weather === 'sunny' ? 0 : a.weather === 'cloudy' ? 0.45 : a.weather === 'rain' ? 0.7 : 0.85;
    const night = a.night;
    const dusk = Math.sin(Math.PI * Math.min(1, night * 1.4)) * (night < 0.75 ? 1 : 0);
    const dayZ = new THREE.Color(0.2, 0.46, 0.88), dayH = new THREE.Color(0.72, 0.86, 0.96);
    const greyC = new THREE.Color(0.52, 0.57, 0.62);
    const nightZ = new THREE.Color(0.012, 0.02, 0.07), nightH = new THREE.Color(0.05, 0.08, 0.17);
    const warm = new THREE.Color(0.98, 0.55, 0.32);
    const z = dayZ.clone().lerp(greyC, grey).lerp(nightZ, night);
    const h = dayH.clone().lerp(greyC.clone().multiplyScalar(1.15), grey).lerp(warm, dusk * 0.7 * (1 - grey * 0.6)).lerp(nightH, night);
    const light = (1 - grey * 0.35) * (1 - night * 0.88) * (1 - dusk * 0.1);
    const sunY = 0.5 * (1 - night * 1.15) + 0.04;
    const dir = new THREE.Vector3(-0.35, Math.max(sunY, 0.05), 0.75).normalize();
    // 夜は月（弱い青白い光）
    const moon = night > 0.55;
    if (moon) dir.set(0.4, 0.55, 0.7).normalize();
    const sunCol = moon ? new THREE.Color(0.7, 0.78, 1) : new THREE.Color(1, 0.93, 0.8).lerp(warm, dusk * 0.8).multiplyScalar(1 - grey * 0.7);
    const U = this.skyMat.uniforms;
    (U.uHorizon.value as THREE.Color).copy(h); (U.uZenith.value as THREE.Color).copy(z); (U.uSunDir.value as THREE.Vector3).copy(dir); (U.uSunCol.value as THREE.Color).copy(sunCol);
    U.uStars.value = Math.max(0, night - 0.45) * (1 - grey * 0.8) * 1.8;
    U.uSunSize.value = moon ? 0.5 : 1 - grey;
    const S = this.seaMat.uniforms;
    (S.uHorizon.value as THREE.Color).copy(h); (S.uZenith.value as THREE.Color).copy(z); (S.uSunDir.value as THREE.Vector3).copy(dir); (S.uSunCol.value as THREE.Color).copy(sunCol.clone().multiplyScalar(moon ? 0.35 : 1));
    S.uLight.value = Math.max(0.12, light); S.uAmp.value = this.amp;
    (S.uFogCol.value as THREE.Color).copy(h);
    (this.scene.fog as THREE.Fog).color.copy(h);
    const fogK = a.weather === 'sunny' ? 1 : a.weather === 'cloudy' ? 0.85 : a.weather === 'rain' ? 0.5 : 0.35;
    (this.scene.fog as THREE.Fog).far = SURF.fogFar * fogK; (this.scene.fog as THREE.Fog).near = SURF.fogNear * fogK;
    (S.uFog.value as THREE.Vector2).set(SURF.fogNear * fogK, SURF.fogFar * fogK);
    this.sun.color.copy(sunCol); this.sun.intensity = 2.4 * Math.max(0.1, light) * (moon ? 0.3 : 1);
    this.sun.position.copy(dir).multiplyScalar(100);
    this.hemi.color.copy(z.clone().lerp(new THREE.Color(1, 1, 1), 0.5)); this.hemi.intensity = 0.25 + 0.85 * Math.max(0.12, light);
  }

  /** 夜のボートの明かり：海面の照らしの位置と強さ */
  setBoatGlow(x: number, z: number, k: number): void {
    (this.seaMat.uniforms.uBoat.value as THREE.Vector3).set(x, 0, z);
    this.seaMat.uniforms.uGlow.value = k;
  }

  /** 到着地点の光の柱（null なら消す） */
  setTarget(p: { x: number; z: number } | null): void {
    this.pillarOn = !!p;
    this.pillar.visible = !!p;
    if (p) this.pillar.position.set(p.x, 28, p.z);
  }

  /** ボートの航跡・しぶき。speed は前後の速さ */
  wake(dt: number, bx: number, bz: number, yaw: number, speed: number): void {
    const sp = Math.abs(speed);
    for (let i = 0; i < this.wakeN; i++) this.wakeAge[i] += dt;
    this.wakeAcc += dt * Math.min(70, sp * 4.5);
    while (this.wakeAcc >= 1) {
      this.wakeAcc -= 1;
      const i = this.wakeHead; this.wakeHead = (this.wakeHead + 1) % this.wakeN;
      const side = (Math.random() - 0.5) * 2.4;
      const bx2 = bx - Math.sin(yaw) * 5.5 + -Math.cos(yaw) * side, bz2 = bz - Math.cos(yaw) * 5.5 + Math.sin(yaw) * side;
      this.wakePos[i * 3] = bx2; this.wakePos[i * 3 + 1] = 0.12; this.wakePos[i * 3 + 2] = bz2;
      this.wakeAge[i] = Math.random() * 0.3;
    }
    this.wakeAttr.needsUpdate = true; this.wakeAgeAttr.needsUpdate = true;
  }

  update(cam: THREE.Camera, t: number, innerH: number): void {
    const cp = cam.position;
    const snap = SURF.seaSize / SURF.seaSeg;
    this.sea.position.set(Math.round(cp.x / snap) * snap, 0, Math.round(cp.z / snap) * snap);
    this.sky.position.copy(cp);
    this.seaMat.uniforms.uTime.value = t;
    ((this.scene.children.find((o) => (o as THREE.Points).isPoints) as THREE.Points).material as THREE.ShaderMaterial).uniforms.uScale.value = innerH * 0.6;
    if (this.pillarOn) this.pillar.rotation.y = t * 0.4;
  }

  dispose(): void { /* 1 回作ったら使い回す */ }
}
