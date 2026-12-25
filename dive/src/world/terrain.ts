import * as THREE from 'three';
import { bottomMaterial, caveMouthGLSL, caveMouthShade, surfaceTopAt, WORLD } from './layout';
import { PBR_FUNCS, underwaterMaterial } from '../render/underwater';
import { LABWATER } from '../render/labwater/flag';
import { baked, pbr } from '../render/baked';
import { patchOverlaps } from './volumes';
import { areaBoxUniform, areaEdgeUniform, MAX_BOXES } from './areaHeight';

const CHUNK = 40;
/** lab のエリアの地面と混ぜる縁の幅（m）：箱の内側・外側（lab の地面は箱の外へ 5 m はみ出しているので、それより狭く） */
const EDGE_IN = 16, EDGE_OUT = 4.5;

/** Streams heightfield chunks around the camera. Normals come from the analytic height so seams match. */
export class Terrain {
  readonly group = new THREE.Group();
  private chunks = new Map<string, THREE.Mesh>();
  private materials: THREE.MeshStandardMaterial[] = [];
  private queue: string[] = [];
  readonly radius = 95;

  /** HARD: 0 = reef framework only, 1 = rock only, 2 = both (transition chunks). */
  private makeMaterial(hard: number): THREE.MeshStandardMaterial {
    const P = pbr();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.25 });
    mat.defines = { HARD: String(hard) };
    underwaterMaterial(mat, {
      key: 'terrain-pbr',
      uniforms: {
        tSandA: { value: P.sand.a }, tSandN: { value: P.sand.n },
        tRubA: { value: P.rubble.a }, tRubN: { value: P.rubble.n },
        tReefA: { value: P.reef.a }, tReefN: { value: P.reef.n },
        tRockA: { value: P.rock.a }, tRockN: { value: P.rock.n },
        tGrain: { value: baked().sand },
        uAreaBox: areaBoxUniform, uAreaEdge: areaEdgeUniform,
      },
      vertexHead: 'attribute float aSand;\nattribute vec3 aMat;\nvarying float vSand;\nvarying vec3 vMat;',
      vertexBody: 'vSand = aSand; vMat = aMat;',
      fragHead: `varying float vSand; varying vec3 vMat;
        ${caveMouthGLSL()}
        uniform sampler2D tSandA, tSandN, tRubA, tRubN, tReefA, tReefN, tRockA, tRockN, tGrain;
        uniform vec4 uAreaBox[ ${MAX_BOXES} ]; uniform vec4 uAreaEdge[ ${MAX_BOXES} ];`,
      fragFuncs: PBR_FUNCS,
      fragDiffuse: `
  // lab のエリアが自前の地面を持つ箱の中は描かない。箱の縁の幅 EDGE_IN〜EDGE_OUT は、まだらに混ぜて少しずつ入れ替える（まっすぐな境目を出さない）
  vec4 edgeC = vec4( 0.0 );
  for ( int bi = 0; bi < ${MAX_BOXES}; bi ++ ) {
    vec4 bx = uAreaBox[ bi ];
    float ins = min( min( vUwPos.x - bx.x, bx.z - vUwPos.x ), min( vUwPos.z - bx.y, bx.w - vUwPos.z ) );
    if ( bx.z > bx.x && ins > -30.0 ) edgeC = vec4( uAreaEdge[ bi ].rgb, abs( uAreaEdge[ bi ].a ) * smoothstep( -45.0, -22.0, vUwPos.y ) * ( 1.0 - smoothstep( 4.0, 24.0, -ins + 8.0 * ( uwNoise( vUwPos * vec3( 0.13, 0.0, 0.13 ) ) - 0.5 ) ) ) );
    if ( uAreaEdge[ bi ].a < 0.0 ) { if ( ins > 0.0 ) discard; }
    else if ( bx.z > bx.x && ins > -${EDGE_OUT.toFixed(1)} ) {
      float keep = 1.0 - smoothstep( -${EDGE_OUT.toFixed(1)}, ${EDGE_IN.toFixed(1)}, ins );
      float nz = uwNoise( vUwPos * vec3( 0.16, 0.0, 0.16 ) + 3.0 ) * 0.5 + uwNoise( vUwPos * vec3( 0.55, 0.0, 0.55 ) ) * 0.25 + uwNoise( vUwPos * vec3( 2.3, 0.0, 2.3 ) ) * 0.15 + fract( sin( dot( floor( vUwPos.xz * 45.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 0.1 * ( 1.0 - smoothstep( 3.0, 9.0, distance( vUwPos, cameraPosition ) ) );
      if ( ( nz - 0.5 ) * 1.5 + 0.5 > keep * 1.3 - 0.15 ) discard;
    }
  }
  if ( uwMouthCut( vUwPos ) ) discard; // F3-8: the cave mouth is an arch cut out of the cenote wall
  vec3 tN0 = normalize( vUwNrm );
  vec3 tW = pbrW( tN0 );
  vec3 P = vUwPos;
  // --- sand: two rotated scales blended by noise kill visible tiling, plus fine baked grain
  vec2 uvS = P.xz * 0.21;
  vec2 uvS2 = vec2( P.x * 0.6 - P.z * 0.8, P.x * 0.8 + P.z * 0.6 ) * 0.083 + 0.37;
  float mS = smoothstep( 0.3, 0.7, uwNoise( P * 0.05 ) );
  vec3 aS = mix( texture2D( tSandA, uvS ).rgb, texture2D( tSandA, uvS2 ).rgb, mS );
  vec3 nS = normalize( mix( pbrTopN( tSandN, uvS, tN0, 1.2 ), pbrTopN( tSandN, uvS2, tN0, 1.2 ), mS ) );
  vec4 gr = texture2D( tGrain, P.xz * 1.6 );
  aS *= 0.82 + gr.a * 0.3;
  nS = normalize( nS + vec3( gr.x - 0.5, 0.0, gr.y - 0.5 ) * 0.35 );
  // --- coral rubble
  vec2 uvR = P.xz * 0.32;
  vec3 aR = texture2D( tRubA, uvR ).rgb;
  vec3 nR = pbrTopN( tRubN, uvR, tN0, 1.4 );
  // --- hard substrate (triplanar)
  vec3 aH = vec3( 0.5 ); vec3 nH = tN0;
  float rockMix = clamp( vMat.y / max( 0.001, vMat.x + vMat.y ), 0.0, 1.0 );
  #if HARD == 0 || HARD == 2
    vec3 aF = pbrTriA( tReefA, P, tW, 0.26 );
    vec3 nF = pbrTriN( tReefN, P, tN0, tW, 0.26, 1.5 );
  #endif
  #if HARD == 1 || HARD == 2
    vec3 aK = mix( pbrTriA( tRockA, P, tW, 0.2 ), pbrTriA( tRockA, P.zxy + 3.1, tW.zxy, 0.071 ), smoothstep( 0.3, 0.7, uwNoise( P * 0.11 ) ) );
    vec3 nK = pbrTriN( tRockN, P, tN0, tW, 0.2, 1.6 );
  #endif
  #if HARD == 0
    aH = aF; nH = nF;
  #elif HARD == 1
    aH = aK; nH = nK;
  #else
    aH = mix( aF, aK, rockMix ); nH = normalize( mix( nF, nK, rockMix ) );
  #endif
  // --- height-aware blending: the coarser material shows through in its high spots
  float hJit = ( uwNoise( P * 0.9 ) - 0.5 ) * 0.5;
  float wHard = clamp( ( vMat.x + vMat.y ) + hJit * 0.6 + ( dot( aH, vec3( 0.33 ) ) - 0.5 ) * 0.6, 0.0, 1.0 );
  wHard = smoothstep( 0.35, 0.65, wHard );
  float wRub = clamp( vMat.z + hJit * 0.5 + ( dot( aR, vec3( 0.33 ) ) - 0.5 ) * 0.5, 0.0, 1.0 );
  wRub = smoothstep( 0.35, 0.65, wRub ) * ( 1.0 - wHard );
  float wSa = max( 0.0, 1.0 - wHard - wRub );
  vec3 tAlb = aS * wSa + aR * wRub + aH * wHard;
  vec3 terrN = normalize( nS * wSa + nR * wRub + nH * wHard );
  diffuseColor.rgb *= tAlb * 2.0;
  ${LABWATER ? 'diffuseColor.rgb *= 1.35 + 0.75 * wSa;' : ''} // lab の水と光の下では、砂は白く、岩も読める明るさに（lab のエリアの地面と明るさをそろえる）
  // エリアの縁：砂の粒の濃淡を残して、エリアの地面の色へ寄せる
  diffuseColor.rgb = mix( diffuseColor.rgb, edgeC.rgb * ( 0.55 + 1.0 * dot( aS, vec3( 0.33 ) ) ), edgeC.a );
  // large-scale tonal variation
  float big = uwNoise( P * 0.045 ) * 0.6 + uwNoise( P * 0.17 ) * 0.4;
  diffuseColor.rgb *= 0.84 + big * 0.3;
  // 洞窟の口を切り抜いた所は、地形の裏側（岩の中身の面）が見える。日光で白っぽく光らず、暗い岩の断面にする（2026-12-09）
  if ( !gl_FrontFacing ) diffuseColor.rgb *= 0.2;
  diffuseColor.rgb *= 1.0 - 0.8 * uwMouthDark( vUwPos );`,
      fragBeforeLights: `
  normal = normalize( mat3( viewMatrix ) * terrN );
  {
    // broad current ripples on open sand (geometry-scale, derivative bump)
    vec2 p = vUwPos.xz;
    float warp = sin( p.y * 0.21 + sin( p.x * 0.13 ) * 1.7 ) * 1.6;
    float rip = sin( p.x * 2.4 + warp + sin( p.y * 0.9 ) * 0.6 );
    rip = rip * 0.5 + 0.5; rip = pow( rip, 1.6 );
    rip *= smoothstep( 0.3, 0.7, uwNoise( vUwPos * vec3( 0.09, 0.0, 0.09 ) + 11.0 ) ); // 砂紋は強い所と消える所がある
    normal = uwBump( normal, rip * wSa * vSand * 0.035 );
  }`,
    });
    // 縁の帯では lab の地面とほぼ同じ高さに重なる。奥行きだけ少し手前にして（画面の位置は変えない）、ちらつきと縞を防ぐ
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform vec4 uAreaBox[ ${MAX_BOXES} ]; uniform vec4 uAreaEdge[ ${MAX_BOXES} ];`)
        .replace('#include <project_vertex>', `#include <project_vertex>
  for ( int bi = 0; bi < ${MAX_BOXES}; bi ++ ) {
    vec4 bx = uAreaBox[ bi ];
    float ins = min( min( transformed.x - bx.x, bx.z - transformed.x ), min( transformed.z - bx.y, bx.w - transformed.z ) );
    if ( bx.z > bx.x && ins > -7.0 && ( uAreaEdge[ bi ].a > 0.0 || ins < 0.5 ) ) { gl_Position.z += projectionMatrix[ 3 ][ 2 ] * 0.05; break; }
  }`);
    };
    return mat;
  }

  constructor() {
    for (let i = 0; i < 3; i++) this.materials.push(this.makeMaterial(i));
  }

  /** 範囲（x0,z0〜x1,z1）にかかる地形の区画を捨てる（lab のエリアを置く・外すとき：高さが変わるので作り直す） */
  invalidate(x0: number, z0: number, x1: number, z1: number): void {
    for (const [k, m] of [...this.chunks]) {
      const [cx, cz] = k.split(',').map(Number);
      if ((cx + 1) * CHUNK < x0 || cx * CHUNK > x1 || (cz + 1) * CHUNK < z0 || cz * CHUNK > z1) continue;
      this.group.remove(m); m.geometry.dispose(); this.chunks.delete(k);
    }
  }

  private key(cx: number, cz: number) {
    return cx + ',' + cz;
  }

  private build(cx: number, cz: number): THREE.Mesh {
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    const deep = z0 > 470;
    const wall = z0 > 290 && z0 < 400;
    // ミステリーサークルのある区画（-40..0, 80..120）は 0.5m 刻みにして、畝を細かく出す
    const seg = deep ? 20 : wall ? 56 : cx === -1 && cz === 2 ? 80 : 40;
    const n = seg + 1;
    const step = CHUNK / seg;
    const pos = new Float32Array(n * n * 3);
    const nor = new Float32Array(n * n * 3);
    const col = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const sand = new Float32Array(n * n);
    const matw = new Float32Array(n * n * 3);
    const m = [0, 0, 0, 0, 0, 0];
    let maxReef = 0, maxRock = 0;
    const e = 0.6;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = x0 + i * step;
        const z = z0 + j * step;
        const h = surfaceTopAt(x, z);
        const k = j * n + i;
        pos[k * 3] = x;
        pos[k * 3 + 1] = h;
        pos[k * 3 + 2] = z;
        const hx = surfaceTopAt(x + e, z) - surfaceTopAt(x - e, z);
        const hz = surfaceTopAt(x, z + e) - surfaceTopAt(x, z - e);
        const nx = -hx, ny = 2 * e, nz = -hz;
        const l = Math.hypot(nx, ny, nz);
        nor[k * 3] = nx / l;
        nor[k * 3 + 1] = ny / l;
        nor[k * 3 + 2] = nz / l;
        const slope = 1 - ny / l;
        bottomMaterial(x, z, slope * 2.2, m);
        // baked cavity darkening: concave spots darker
        const lap = surfaceTopAt(x + 2, z) + surfaceTopAt(x - 2, z) + surfaceTopAt(x, z + 2) + surfaceTopAt(x, z - 2) - 4 * h;
        // F3-8: the wall around the cave mouth is darker, so the opening reads as a hole
        const ao = Math.max(0.55, Math.min(1.08, 1 - lap * 0.08)) * (1 - 0.8 * caveMouthShade(x, z));
        col[k * 3] = m[0] * ao;
        col[k * 3 + 1] = m[1] * ao;
        col[k * 3 + 2] = m[2] * ao;
        sand[k] = m[3] * (1 - Math.min(1, slope * 3));
        const steep = Math.min(1, slope * 3);
        let wReef = m[4], wRock = Math.max(m[5], steep * (1 - m[4]));
        const hard = Math.min(1, wReef + wRock);
        if (wReef + wRock > 1) { wReef /= wReef + wRock; wRock = 1 - wReef; }
        matw[k * 3] = wReef;
        matw[k * 3 + 1] = wRock;
        matw[k * 3 + 2] = Math.max(0, 1 - m[3] - hard) * (z > 100 && z < 470 ? 1 : 0.3);
        maxReef = Math.max(maxReef, wReef);
        maxRock = Math.max(maxRock, wRock);
        uv[k * 2] = x / 3.5;
        uv[k * 2 + 1] = z / 3.5;
      }
    }
    const idx = new Uint32Array(seg * seg * 6);
    let p = 0;
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * n + i;
        const b = a + 1;
        const c = a + n;
        const d = c + 1;
        idx[p++] = a; idx[p++] = c; idx[p++] = b;
        idx[p++] = b; idx[p++] = c; idx[p++] = d;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aSand', new THREE.BufferAttribute(sand, 1));
    g.setAttribute('aMat', new THREE.BufferAttribute(matw, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const hard = maxRock < 0.02 ? 0 : maxReef < 0.02 ? 1 : 2;
    const mesh = new THREE.Mesh(g, this.materials[hard]);
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    mesh.updateMatrix();
    return mesh;
  }

  /** One tiny mesh per terrain material, so that all of them can be compiled before a dive (§6.3-⑧). */
  warmupObjects(): THREE.Object3D[] {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['aSand', 1], ['aMat', 3]] as const) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    }
    return this.materials.map((m) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    });
  }

  /** Synchronously ensure chunks near a point exist (used at dive start). */
  prime(x: number, z: number, r = 70): void {
    this.update(x, z, r, 999);
  }

  /** budget：1 回で作る区画の上限。ms を渡すと、その時間を超えたら（最低 1 区画作ったあと）そこでやめる */
  /** 戻り値：まだ作っていない（範囲内の）区画の数 */
  update(x: number, z: number, r = this.radius, budget = 2, ms = Infinity): number {
    const t0 = performance.now();
    const c0x = Math.floor((x - r) / CHUNK);
    const c1x = Math.floor((x + r) / CHUNK);
    const c0z = Math.floor((z - r) / CHUNK);
    const c1z = Math.floor((z + r) / CHUNK);
    const want: [number, string, number, number][] = [];
    for (let cz = c0z; cz <= c1z; cz++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        if ((cx + 1) * CHUNK < WORLD.minX - (this.radius + CHUNK) || cx * CHUNK > WORLD.maxX + (this.radius + CHUNK)) continue;
        if ((cz + 1) * CHUNK < WORLD.minZ - (this.radius + CHUNK) || cz * CHUNK > WORLD.maxZ + (this.radius + CHUNK)) continue;
        if (patchOverlaps(cx * CHUNK, cz * CHUNK, CHUNK)) continue; // 立体区画の範囲は VolumeTerrain がメッシュを置く（PR-2）
        const k = this.key(cx, cz);
        const dx = (cx + 0.5) * CHUNK - x;
        const dz = (cz + 0.5) * CHUNK - z;
        const d = Math.hypot(dx, dz);
        if (d > r + CHUNK * 0.7) continue;
        if (!this.chunks.has(k)) want.push([d, k, cx, cz]);
      }
    }
    want.sort((a, b) => a[0] - b[0]);
    let built = 0;
    for (let i = 0; i < Math.min(budget, want.length); i++) {
      if (i > 0 && performance.now() - t0 > ms) break;
      const [, k, cx, cz] = want[i];
      const mesh = this.build(cx, cz);
      this.chunks.set(k, mesh);
      this.group.add(mesh);
      built++;
    }
    // visibility + eviction
    for (const [k, mesh] of this.chunks) {
      const s = mesh.geometry.boundingSphere!;
      const d = Math.hypot(s.center.x - x, s.center.z - z);
      mesh.visible = d < r + CHUNK;
      // only the chunk under the camera and its neighbours cast sun shadows (PHASE8-DESIGN §6.3-①)
      mesh.castShadow = Math.abs(Math.floor(s.center.x / CHUNK) - Math.floor(x / CHUNK)) <= 1
        && Math.abs(Math.floor(s.center.z / CHUNK) - Math.floor(z / CHUNK)) <= 1;
      if (d > r * 2.2) {
        mesh.geometry.dispose();
        this.group.remove(mesh);
        this.chunks.delete(k);
      }
    }
    return want.length - built;
  }
}
