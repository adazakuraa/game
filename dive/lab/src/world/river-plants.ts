// 川の水草（川エリア専用）。実物の写真（ref-river/NOTES.md「水草」）の形を、幅のある葉のジオメトリで作る。
// 「髭」状の細い線は使わない。どの種も葉は幅があり、半透明で、根元は束で泥・砂利に刺さる。
//  0 セキショウモ（Vallisneria）：根元から出る幅 1〜1.8 cm の帯状の葉。1 株 5〜10 枚、ねじれて下流へ傾く。砂・砂利の縁に点々と群落。
//  1 エビモ（Potamogeton crispus）：茎に長さ 7〜9 cm・幅 1.5 cm の縁の波打つ披針形の葉が互生。褐緑。流れの緩い縁。
//  2 バイカモ（Ranunculus）：瀬で下流へ水平に寝る長い（0.5〜1.5 m）羽状に裂けた葉の束。幅 2〜4 cm の羽毛状。瀬のまだら。水面に白い小花。
//  3 クロモ（Hydrilla）：太めの茎に短い葉（3〜4 cm）が輪生。淡い黄緑。淵の縁にごく少し。
import * as THREE from 'three';
import { underwater } from '../water/optics';
import { fbm } from './noise';

export type PlantEnv = {
  /** 川の筋（d：中心線からの距離、w：半幅、D：水深の目安、tx,tz：下流向き） */
  river: (x: number, z: number) => { d: number; w: number; D: number; tx: number; tz: number };
  /** 石を含む床の高さ */
  floor: (x: number, z: number) => number;
  /** 石を含まない川底の高さ */
  bed: (x: number, z: number) => number;
  /** 瀬の度合い（0〜1）と下流（砂泥・広い群落）の度合い（0〜1） */
  riff: (x: number, z: number) => number;
  low: (x: number, z: number) => number;
  R: () => number;
  mobile: boolean;
};

const U = { uT: { value: 0 } };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- 頂点の蓄積
class Acc {
  pos: number[] = []; aA: number[] = []; aB: number[] = []; aC: number[] = []; dir: number[] = []; idx: number[] = []; tris = 0;
  vtx(rx: number, ry: number, rz: number, fx: number, fz: number, a: number[], b: number[], c: number[]) {
    this.pos.push(rx, ry, rz); this.dir.push(fx, fz);
    this.aA.push(a[0], a[1], a[2], a[3]); this.aB.push(b[0], b[1], b[2], b[3]); this.aC.push(c[0], c[1], c[2]);
  }
  /** 2 列（u=-1, +1）× rows 行の帯 */
  strip(rows: number) {
    const base = this.pos.length / 3 - rows * 2;
    for (let k = 0; k < rows - 1; k++) { const a0 = base + k * 2; this.idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); this.tris += 2; }
  }
  geometry(cx: number, cz: number, rad: number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(this.aA, 4));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(this.aB, 4));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(this.aC, 3));
    g.setAttribute('aDir', new THREE.Float32BufferAttribute(this.dir, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, -2, cz), rad);
    return g;
  }
}

type Clump = { v: number; k: 0 | 1 | 2 | 3; x: number; y: number; z: number; fx: number; fz: number; depth: number };

/** 帯状の葉：L 長さ、W 半幅、profile(t) 幅の形。kind は 0（セキショウモ）・2（バイカモ）・1/3（茎） */
function blade(ac: Acc, c: Clump, rx: number, ry: number, rz: number, kind: number, L: number, W: number, ph: number, seg: number, prof: (t: number) => number) {
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, w = W * prof(t);
    for (const u of [-1, 1]) ac.vtx(rx, ry, rz, c.fx, c.fz, [t, u, L, ph], [kind, -1, w, 0], [0, 0, c.v]);
  }
  ac.strip(seg + 1);
}
/** 茎に付く葉 */
function leaf(ac: Acc, c: Clump, rx: number, ry: number, rz: number, kind: number, t0: number, stemL: number, ph: number, len: number, W: number, ang: number, tilt: number, ls: number) {
  for (let j = 0; j <= ls; j++) {
    const s = j / ls, w = W * Math.pow(Math.sin(Math.PI * Math.pow(Math.max(s, 0.04), 0.8)), 0.7);
    for (const u of [-1, 1]) ac.vtx(rx, ry, rz, c.fx, c.fz, [t0, u, stemL, ph], [kind, s, w, ang], [len, tilt, c.v]);
  }
  ac.strip(ls + 1);
}

function emit(ac: Acc, c: Clump, R: () => number, far: boolean) {
  const wk = far ? 1.7 : 1; // 遠い版は本数を減らす代わりに幅を広げる
  const sg = (n: number, f: number) => far ? f : n;
  const spread = (r: number): [number, number, number] => {
    const a = R() * 6.283, d = Math.sqrt(R()) * r;
    return [c.x + Math.cos(a) * d, 0, c.z + Math.sin(a) * d];
  };
  if (c.k === 0) {
    // セキショウモ：1 株 5〜10 枚の帯
    const n = Math.round((5 + R() * 6) * (far ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const [rx, , rz] = spread(0.05);
      const L = (0.2 + R() * 0.34 + Math.min(c.depth, 2.5) * 0.1) * (1 - 0.35 * c.v) * (0.6 + 0.4 * (i % 3 === 0 ? 1 : R()));
      const W = (0.008 + R() * 0.005) * wk;
      const ph = R() * 6.28;
      blade(ac, c, rx, c.y - 0.01, rz, 0, L, W, ph, sg(6, 3), (t) => (0.55 + 0.45 * Math.min(1, t / 0.12)) * Math.pow(Math.min(1, (1 - t) / 0.28), 0.55));
    }
  } else if (c.k === 2) {
    // バイカモ：羽状に裂けた長い葉。幅広の羽毛状の帯が下流へ寝る
    const n = Math.round((8 + R() * 8) * (far ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const [rx, , rz] = spread(0.12);
      const L = 0.5 + R() * 1.0;
      const W = (0.011 + R() * 0.008) * wk;
      blade(ac, c, rx, c.y - 0.01, rz, 2, L, W, R() * 6.28, sg(8, 5), (t) => 0.35 + 0.65 * Math.sin(Math.PI * Math.pow(t, 0.7)) ** 0.8);
    }
  } else if (c.k === 1) {
    // エビモ：茎に波打つ披針形の葉が互生
    const n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const [rx, , rz] = spread(0.1);
      const L = 0.35 + R() * 0.5, ph = R() * 6.28;
      blade(ac, c, rx, c.y - 0.01, rz, 1, L, 0.0035, ph, 5, () => 1);
      const step = (far ? 0.09 : 0.045) / L;
      let a = R() * 6.28;
      for (let t0 = 0.12; t0 < 0.98; t0 += step) {
        a += 2.4;
        leaf(ac, c, rx, c.y - 0.01, rz, 1, t0, L, ph, (0.08 + R() * 0.035) * (far ? 1.4 : 1), 0.0095 * (far ? 1.5 : 1), a, 0.85 + R() * 0.3, 2);
      }
    }
  } else {
    // クロモ：茎に短い葉が 4 枚ずつ輪生
    const n = 5;
    for (let i = 0; i < n; i++) {
      const [rx, , rz] = spread(0.1);
      const L = 0.2 + R() * 0.3, ph = R() * 6.28;
      blade(ac, c, rx, c.y - 0.01, rz, 3, L, 0.0022, ph, 4, () => 1);
      const step = (far ? 0.06 : 0.03) / L;
      let a0 = R() * 6.28;
      for (let t0 = 0.1; t0 < 0.98; t0 += step) {
        a0 += 0.6;
        const m = far ? 3 : 5;
        for (let q = 0; q < m; q++) leaf(ac, c, rx, c.y - 0.01, rz, 3, t0, L, ph, 0.06 * (far ? 1.4 : 1), 0.0055 * (far ? 1.5 : 1), a0 + q * (6.283 / m), 1.05, 1);
      }
    }
  }
}

// ---------------------------------------------------------------- 配置（写真：ref-river/NOTES.md）
function place(env: PlantEnv): { clumps: Clump[]; flowers: [number, number][] } {
  const { R } = env;
  const clumps: Clump[] = [], flowers: [number, number][] = [];
  const cell = (env.mobile ? 1.4 : 1);
  const ok = (x: number, z: number) => {
    const r = env.river(x, z);
    if (r.d > r.w * 0.97) return null;
    const y = env.floor(x, z);
    if (y - env.bed(x, z) > 0.16) return null; // 石の上には生えない
    return { r, y, depth: -y, edge: sm(0.4, 0.85, r.d / r.w), riff: env.riff(x, z), low: env.low(x, z) };
  };
  const dir = (r: { tx: number; tz: number }) => { const a = Math.atan2(r.tz, r.tx) + (R() - 0.5) * 0.25; return [Math.cos(a), Math.sin(a)]; };
  const scan = (step: number, fn: (x: number, z: number) => void) => {
    for (let x = -70; x < 70; x += step) for (let z = -70; z < 70; z += step) fn(x + (R() - 0.5) * step, z + (R() - 0.5) * step);
  };
  // バイカモ：瀬（流れのある浅い所）に、流れに沿って細長いまだら（写真 i1-0182/0184/0186）
  scan(0.5 * cell, (x, z) => {
    const o = ok(x, z); if (!o || o.depth < 0.5 || o.depth > 1.9 || o.riff < 0.3) return;
    const r = o.r, al = x * r.tx + z * r.tz, pe = -x * r.tz + z * r.tx;
    const patch = sm(0.5, 0.68, fbm(al * 0.06, pe * 0.42, 2, 61) * 0.5 + 0.5);
    if (R() > patch * 0.7 * sm(0.3, 0.6, o.riff)) return;
    const [fx, fz] = dir(r);
    clumps.push({ v: o.riff, k: 2, x, y: o.y, z, fx, fz, depth: o.depth });
    if (o.depth < 1.7 && R() < 0.5) for (let q = 0, m = 1 + Math.floor(R() * 3); q < m; q++) flowers.push([x + fx * (0.2 + R() * 0.7) + (R() - 0.5) * 0.3, z + fz * (0.2 + R() * 0.7) + (R() - 0.5) * 0.3]);
  });
  // セキショウモ：砂・砂利の縁と緩い流れに点々（i1-0090/0091/0095/0098）
  scan(0.26 * cell, (x, z) => {
    const o = ok(x, z); if (!o || o.depth < 0.35 || o.depth > 2.8 + 5.0 * o.low) return;
    const nv = fbm(x * 0.07, z * 0.07, 2, 41) * 0.5 + 0.5;
    const patch = Math.max(sm(0.5, 0.68, nv), o.low * sm(0.3, 0.45, nv));
    if (R() > patch * Math.min(1, Math.max((0.3 + 0.5 * o.edge + 0.3 * o.riff) * (0.6 + 0.9 * o.low), 0.8 * o.low))) return;
    const [fx, fz] = dir(o.r);
    clumps.push({ v: o.riff, k: 0, x, y: o.y, z, fx, fz, depth: o.depth });
  });
  // エビモ：流れの緩い縁（i1-0105/0120/0125）
  scan(0.7 * cell, (x, z) => {
    const o = ok(x, z); if (!o || o.depth < 0.5 || o.depth > 2.5 || o.edge < 0.2 || o.riff > 0.95) return;
    const patch = sm(0.5, 0.68, fbm(x * 0.08, z * 0.08, 2, 47) * 0.5 + 0.5);
    if (R() > patch * 0.6) return;
    const [fx, fz] = dir(o.r);
    clumps.push({ v: o.riff, k: 1, x, y: o.y, z, fx, fz, depth: o.depth });
  });
  // クロモ：淵の縁にごく少し（i1-0137）
  scan(0.6 * cell, (x, z) => {
    const o = ok(x, z); if (!o || o.depth < 0.8 || o.depth > 3.2 || o.edge < 0.3) return;
    const patch = sm(0.6, 0.76, fbm(x * 0.09, z * 0.09, 2, 53) * 0.5 + 0.5);
    if (R() > patch * 0.5) return;
    const [fx, fz] = dir(o.r);
    clumps.push({ v: o.riff, k: 3, x, y: o.y, z, fx, fz, depth: o.depth });
  });
  return { clumps, flowers };
}

// ---------------------------------------------------------------- 材質
function makeMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, side: THREE.DoubleSide });
  underwater(mat, {
    uniforms: U,
    vertexHead: /* glsl */ `
      attribute vec4 aA; attribute vec4 aB; attribute vec3 aC; attribute vec2 aDir; uniform float uT;
      varying vec4 vI; varying float vLeaf;
      // 茎・葉の中心線：根元は立ち、先は下流へ傾く（傾き thm、進行波 amp）。戻り値 (流れ方向, 高さ, 接線の角度)
      vec3 curve(float t, float L, float thm, float pw, float amp, float ph, float spd) {
        float a = 0.0, h = 0.0, phi = 0.0;
        float ds = t / 8.0;
        for (int i = 0; i < 8; i++) {
          float s = (float(i) + 0.5) * ds;
          phi = thm * pow(s, pw) + amp * s * sin(uT * spd - s * 4.5 + ph) + 0.06 * sin(uT * 0.7 + ph * 3.0) * s;
          a += sin(phi) * ds * L; h += cos(phi) * ds * L;
        }
        phi = thm * pow(t, pw) + amp * t * sin(uT * spd - t * 4.5 + ph) + 0.06 * sin(uT * 0.7 + ph * 3.0) * t;
        return vec3(a, h, phi);
      }
      vec3 toW(vec3 l, vec2 fl) { return vec3(fl.x * l.x - fl.y * l.y, l.z, fl.y * l.x + fl.x * l.y); }
    `,
    vertexNormal: /* glsl */ `
      vec3 objectNormal; vec3 uwPos;
      {
        float k = aB.x, t = aA.x, L = aA.z, ph = aA.w;
        float seed = fract(ph * 7.13);
        float thm, pw, amp, spd;
        float fv = aC.z;
        if (k < 0.5) { thm = 0.45 + 0.9 * seed + 0.75 * fv; pw = 1.5; amp = 0.16; spd = 2.2; }
        else if (k < 1.5) { thm = 0.25 + 0.3 * seed + 0.3 * fv; pw = 1.4; amp = 0.05; spd = 1.6; }
        else if (k < 2.5) { thm = 1.2 + 0.2 * seed; pw = 0.9; amp = 0.2; spd = 2.6; }
        else { thm = 0.35 + 0.3 * seed; pw = 1.4; amp = 0.07; spd = 1.8; }
        vec3 c = curve(t, L, thm, pw, amp, ph, spd);
        float sd = L * 0.05 * sin(uT * 0.9 + ph * 2.0 + t * 3.0) * t * t;
        vec3 wl = vec3(c.x, sd, c.y);
        vec3 T = vec3(sin(c.z), 0.0, cos(c.z));
        vec3 Nn = vec3(-cos(c.z), 0.0, sin(c.z));
        vec3 nrm;
        vLeaf = 0.0;
        if (aB.y < 0.0) {
          // 帯：向きは株ごとにばらばら、先へ行くほどねじれる
          float tw = ph * 6.283 + (seed - 0.5) * 3.2 * t * (k < 0.5 ? 1.0 : 0.4);
          vec3 axis = cos(tw) * vec3(0.0, 1.0, 0.0) + sin(tw) * Nn;
          nrm = cross(T, axis);
          wl += axis * aA.y * aB.z;
        } else {
          vLeaf = 1.0;
          float s = aB.y, al = aB.w, tilt = aC.y;
          vec3 ld = normalize(T * cos(tilt) + (cos(al) * vec3(0.0, 1.0, 0.0) + sin(al) * Nn) * sin(tilt));
          vec3 ax = normalize(cross(ld, T));
          nrm = cross(ld, ax);
          wl += ld * s * aC.x + vec3(0.18, 0.0, -0.08) * s * s * aC.x;
          float edge = abs(aA.y);
          wl += nrm * sin(s * 22.0 + ph * 6.0) * 0.005 * edge * (k < 1.5 ? 1.0 : 0.0);
          wl += ax * aA.y * aB.z;
        }
        objectNormal = normalize(toW(nrm, aDir));
        uwPos = position + toW(wl, aDir);
        vI = vec4(k, aB.y < 0.0 ? t : aB.y, aA.y, ph);
      }
    `,
    vertexBegin: `vec3 transformed = uwPos;`,
    fragmentHead: `varying vec4 vI; varying float vLeaf;`,
  }, 'river-plant');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      float k_ = vI.x, t_ = vI.y, u_ = vI.z, ph_ = vI.w;
      float au_ = abs(u_);
      vec3 c;
      if (k_ < 0.5) {
        // セキショウモ：根元は暗い緑、先は黄緑。平行脈
        c = mix(vec3(0.16, 0.27, 0.07), vec3(0.52, 0.62, 0.17), smoothstep(0.0, 0.8, t_));
        c = mix(c, vec3(0.30, 0.34, 0.10), step(0.6, fract(ph_ * 3.1)) * 0.6);
        c *= 0.85 + 0.15 * cos(u_ * 9.4);
      } else if (k_ < 1.5) {
        // エビモ：褐緑。茎は赤褐色、葉は縁が淡い
        c = vLeaf > 0.5 ? mix(vec3(0.26, 0.27, 0.08), vec3(0.36, 0.32, 0.12), au_) : vec3(0.30, 0.18, 0.08);
        c = mix(c, vec3(0.34, 0.15, 0.07), step(0.7, fract(ph_ * 5.3)) * 0.5);
      } else if (k_ < 2.5) {
        // バイカモ：羽状に裂けた葉。中肋から左右に細い裂片
        // 羽片：中肋から斜めに出る櫛状の裂片（先ほど短く細い）
        float pin = fract(t_ * 50.0 - au_ * 2.0 + ph_);
        float lim = 0.95 * (1.0 - 0.55 * t_);
        float rib = step(au_, 0.13);
        float lobeW = 0.55 - 0.25 * au_;
        if (!(rib > 0.5 || (pin < lobeW && au_ < lim))) discard;
        c = mix(vec3(0.10, 0.27, 0.06), vec3(0.34, 0.55, 0.12), smoothstep(0.0, 0.7, t_));
        c *= 0.8 + 0.4 * fract(ph_ * 3.7);
      } else {
        c = vLeaf > 0.5 ? vec3(0.38, 0.52, 0.16) : vec3(0.30, 0.38, 0.12);
      }
      diffuseColor.rgb *= c;
      totalEmissiveRadiance += c * 0.16;
    `);
  };
  return mat;
}

// ---------------------------------------------------------------- 公開
export function buildRiverPlants(env: PlantEnv): { group: THREE.Group; update: (t: number, cam: THREE.PerspectiveCamera) => void; stats: { clumps: number; tris: number } } {
  const group = new THREE.Group();
  const mat = makeMaterial();
  const { clumps, flowers } = place(env);
  const CH = 20;
  const buckets = new Map<string, Clump[]>();
  for (const c of clumps) {
    const key = Math.floor(c.x / CH) + ',' + Math.floor(c.z / CH);
    let b = buckets.get(key); if (!b) buckets.set(key, b = []);
    b.push(c);
  }
  const lods: { near: THREE.Mesh; far: THREE.Mesh; cx: number; cz: number }[] = [];
  let tris = 0;
  const rad = CH * 0.72 + 3;
  buckets.forEach((list, key) => {
    const [ix, iz] = key.split(',').map(Number);
    const cx = (ix + 0.5) * CH, cz = (iz + 0.5) * CH;
    const near = new Acc(), far = new Acc();
    list.forEach((c, i) => {
      emit(near, c, env.R, false);
      if (i % 3 === 0) emit(far, c, env.R, true);
    });
    const mk = (a: Acc) => { const m = new THREE.Mesh(a.geometry(cx, cz, rad), mat); m.matrixAutoUpdate = false; group.add(m); return m; };
    const n = mk(near), f = mk(far);
    tris += near.tris;
    lods.push({ near: n, far: f, cx, cz });
  });
  // バイカモの白い小花（径 約 2 cm・黄色い中心）。水面の直下に浮かぶ
  if (flowers.length) {
    const fg = new THREE.CircleGeometry(0.011, 8); fg.rotateX(Math.PI / 2);
    const cg = new THREE.CircleGeometry(0.0045, 6); cg.rotateX(Math.PI / 2);
    const fi = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ color: 0xf4f2e6, side: THREE.DoubleSide }), flowers.length);
    const ci = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: 0xe8c020, side: THREE.DoubleSide }), flowers.length);
    const m4 = new THREE.Matrix4();
    flowers.forEach(([x, z], i) => { m4.makeTranslation(x, -0.04, z); fi.setMatrixAt(i, m4); m4.makeTranslation(x, -0.038, z); ci.setMatrixAt(i, m4); });
    fi.frustumCulled = false; ci.frustumCulled = false;
    group.add(fi, ci);
  }
  const update = (t: number, cam: THREE.PerspectiveCamera) => {
    U.uT.value = t;
    const p = cam.position;
    for (const l of lods) {
      const d = Math.hypot(l.cx - p.x, l.cz - p.z) - CH * 0.5;
      l.near.visible = d < 26;
      l.far.visible = d >= 22 && d < 70;
    }
  };
  return { group, update, stats: { clumps: clumps.length, tris } };
}
