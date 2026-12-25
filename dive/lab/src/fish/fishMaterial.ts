// 魚の材質：背骨で体を曲げる泳ぎ（頂点シェーダ）と、うろこのきらめき・ひれの透け（フラグメント）。
// 泳ぎ（WildTank の spine.js の考え方。式は自前）：
// ・体の中心線を 0.05 体長の節に分け、各節の向き θ(s) を積み上げて位置を出す。曲げても体長が変わらない
//   （横にずらすだけの sin 波は、曲げると体が伸び縮みし、頭まで振れる）。
// ・θ(s) = 推進の波（振幅の包絡 A(s)×進む波）＋ 旋回の曲がり。旋回の曲がりは「その節が今いる場所を頭が通った時の向き」で、
//   CPU が個体ごとに向きの履歴から s=0,1/3,2/3,1 の 4 点を渡す（iBend）。急に曲がると C 字になり、頭から真っ直ぐ戻る。
// ・回転の中心は重心の近く（uPivot）。頭の振れは尾より小さい。
import * as THREE from 'three';
import { underwater } from '../water/optics';
import { OFF } from '../flags';
import { FINPASS, FIN_CLEAR, FIN_END, FIN_HEAD } from './finpass';
import type { Skin } from './skin';
const OFF_ARC = OFF.has('arcuv');
// 陰影の改良（?off=shade で全部、個別は ?off=dorsal / fintrans / finao / eyespec / pectcol で切れる）
const SHADE = !OFF.has('shade');
const SH_DORSAL = SHADE && !OFF.has('dorsal'); // 背（上を向いた面）を暗く：カウンターシェーディング
const SH_FINTRANS = SHADE && !OFF.has('fintrans'); // ひれの薄い所ほど光が透ける（深さで減る光として）
const SH_FINAO = SHADE && !OFF.has('finao'); // ひれの付け根のわずかな陰
const SH_EYE = SHADE && !OFF.has('eyespec'); // 目（角膜）に水面の明るい窓が映る
const SH_PECT = SHADE && !OFF.has('pectcol'); // 胸びれはひれ自身の色を主に（透明に寄せるのは白っぽいひれだけ）
const SH_PCLEAR = SH_PECT && !OFF.has('pectclear'); // 胸びれは色を残した半透明の膜：鰭条の間ほど透け、見る向きで透ける先（体／水）を変える
// 目の照り返しを控えめに（?off=eyeglare で前の版）：暗い体の魚（メバル）や上から見た目（コイ）が白く光る点・線に見えた
const EYE_GLARE = !OFF.has('eyeglare');

export type SwimParams = { amp: number; env: [number, number, number]; lambda: number; pivot: number; flap?: Flap; belly?: number; flat?: boolean; clearFin?: number; photo?: boolean; vert?: boolean; pectAmp?: number;
  /** 胸びれで漕ぐ */ row?: boolean; /** 背びれ・しりびれの動き [振れ, 波の数, 始まる位置, 毎秒の回数] */ med?: [number, number, number, number];
  /** ひれだけを描く材質（finpass.ts） */ fin?: boolean; /** 付け根のなじませ（板の rim） */ join?: boolean; /** 板のアルファにひれの不透明度が入っている */ finop?: boolean; skin?: Skin; /** fishes.ts の TRI */ tri?: [number, number, number, number]; /** 実物の体長（m） */ size?: number; /** 正面の口 [高さ（m）, 半分の幅（体長比）, 太さ（体長比）, 濃さ] */ mouth?: [number, number, number, number]; /** 前の面の斑点を伸ばさない [強さ, 目の前の縁の u] */ face?: [number, number]; /** えら呼吸 [目の後ろの縁, えらぶたの後ろの縁, 口の高さ（m）, 張り出しの割合]（s は体長比） */ breath?: [number, number, number, number] };
/**
 * エイの胸びれ（翼）の羽ばたき。a＝翼の先の振れ（体長あたり）、k＝体の前後に乗る波の数（rad / 体長）、f＝尾の振りに対する速さの比。
 * ガンギエイなどは翼の縁に波を何本も乗せて進む（波打ち型）。トビエイ・マンタは波が 1 本未満で、上下に大きく羽ばたく（羽ばたき型）。
 * （Rosenberger 2001：エイの胸びれの泳ぎは波打ちから羽ばたきまで連続していて、波の数は種で 0.5 未満〜数本）
 */
export type Flap = { a: number; k: number; f: number; span: number };

export function fishMaterial(map: THREE.Texture, L: number, zHead: number, swim: SwimParams, glint: number) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: swim.fin ? 0 : 0.5,
    side: THREE.DoubleSide,
    roughness: 0.42,
    metalness: 0.0,
  });
  const join = !!swim.join && !OFF.has('finjoin');
  const fin = !!swim.fin && FIN_CLEAR, skin = OFF.has('skin') ? undefined : swim.skin;
  const uniforms: Record<string, { value: any }> = {
    ...(fin ? FINPASS : {}),
    uFlatV: { value: swim.flat ? 1 : 0 },
    uFinop: { value: fin && swim.finop ? 1 : 0 },
    uSkin: { value: new THREE.Vector4(skin?.rough ?? 0.45, skin?.spec ?? 1, skin?.bump ?? 0, skin?.grain ?? 0) },
    uCells: { value: skin?.cells ?? 0 },
    uSize: { value: swim.size ?? 1 },
    uL: { value: L },
    uZHead: { value: zHead },
    uLambda: { value: swim.lambda },
    uPivot: { value: swim.pivot },
    uEnv: { value: new THREE.Vector3(...swim.env) },
    uAmp: { value: swim.amp },
    uGlint: { value: skin && glint > 0 ? skin.glint : glint },
    uScaleCells: { value: new THREE.Vector2(110, 240) }, // 板の縦は 3 段（体・ひれ・胸びれ）なので縦を細かく
    uBelly: { value: swim.belly ?? 0 },
    uClearFin: { value: swim.clearFin ?? 1 },
    uPhoto: { value: swim.photo && !OFF.has('pectphoto') ? 1 : 0 }, // 胸びれの絵が素材の写真そのまま（srcfin の板）
    uTopBlur: { value: swim.flat ? 0 : OFF_ARC ? 3.2 : 1.6 }, // 背の割り当てを角度に寄せた（body.ts）ので、ぼかしは弱めでよい // 背と腹の面は板の縁の 1 行が引き伸ばされて縞になるので、ぼかした段（ミップ）を読む // 平たい魚の腹を白く（板は背の 1 枚だけなので）
    uDorsal: { value: swim.flat ? 0 : 0.5 }, // 真上を向いた面の色の倍率（1−この値）。平たい魚の背は板そのものなので 0
    uVert: { value: swim.vert ? 1 : 0 }, // 体を上下に波打たせる種（クジラ・イルカ、カレイの仲間）
    uPectAmp: { value: swim.pectAmp ?? 1 }, // 胸びれの羽ばたきの大きさ（fishes.ts の pectAmpOf）
    uRow: { value: swim.row ? 1 : 0 },
    uMed: { value: new THREE.Vector3(...(swim.med ?? [0, 0, 0]).slice(0, 3) as [number, number, number]) },
    uDenFade: { value: 0 }, // 岩の穴の奥へ行くほど暗く（体長比の長さ。0＝なし）
    uTri: { value: new THREE.Vector4(...(swim.tri ?? [0, 0, 0, 0])) },
    uTriV: { value: (map.image as HTMLCanvasElement)?.width / Math.max(1, (map.image as HTMLCanvasElement)?.height) || 1 },
    uBreath: { value: new THREE.Vector4(...(swim.breath ?? [0, 0, 0, 0])) },
    uMouth: { value: new THREE.Vector4(...(swim.mouth ?? [0, 1, 0, 0])) },
    uFace: { value: new THREE.Vector2(...(swim.face ?? [0, 1])) },
    uClip: { value: 99 }, // 体のこの位置（体長比）より後ろを描かない（穴に入っている種。den.ts）
    uBendV: { value: swim.vert ? 0 : 1 }, // 旋回の曲がりを体の波と同じ面に足す
    uFlap: { value: new THREE.Vector4(swim.flap?.a ?? 0, swim.flap?.k ?? 0, swim.flap?.f ?? 1, Math.max(1e-4, swim.flap?.span ?? 1)) },
  };
  mat.userData.uniforms = uniforms;
  underwater(mat, {
    uniforms,
    vertexHead: /* glsl */ `
      attribute float aS; attribute float aKind; attribute float aFin; attribute vec4 aHinge; attribute vec2 aUvB; attribute vec4 aJoin;
      varying vec4 vJoin; varying vec3 vLat; uniform float uFlatV;
      varying vec2 vUvB; varying float vFin; varying float vRay; uniform float uPectAmp, uVert, uRow, uBendV; uniform vec3 uMed;
      attribute vec4 iSwim; // x 尾の位相, y 振幅の倍率, z 胸びれの位相, w ひれの縁の波の位相
      attribute vec4 iVar; // x えら呼吸の位相, y 明るさの個体差, z 色の濃さの個体差, w 呼吸の強さ
      varying vec3 vVar; uniform vec4 uBreath;
      attribute vec4 iBend; // 旋回の曲がり（s = 0, 1/3, 2/3, 1。rad）
      uniform float uL, uZHead, uLambda, uPivot, uAmp;
      uniform vec3 uEnv;
      uniform vec4 uFlap; // x 振れ, y 波の数, z 速さの比, w 翼の半分の幅（m）
      uniform float uBelly, uTopBlur;
      varying float vBelly; varying float vUp; varying float vNy;
      varying float vKind; varying vec3 vRest; varying float vNz;
      float envA(float s) { return uAmp * max(0.0, uEnv.x + uEnv.y * s + uEnv.z * s * s); }
      float bendAt(float s) {
        float q = clamp(s, 0.0, 1.0) * 3.0;
        if (q < 1.0) return mix(iBend.x, iBend.y, q);
        if (q < 2.0) return mix(iBend.y, iBend.z, q - 1.0);
        return mix(iBend.z, iBend.w, q - 2.0);
      }
      float theta(float s) {
        float sc = clamp(s, 0.0, 1.0);
        float k = 6.2831853 / uLambda;
        float ph = k * sc - iSwim.x;
        float A = envA(sc) * iSwim.y;
        float dA = uAmp * iSwim.y * (uEnv.y + 2.0 * uEnv.z * sc);
        float th = atan(dA * sin(ph) + A * k * cos(ph));
        // 尾びれは尾柄の先で、さらに少し遅れて振れる
        if (s > 1.0) th += min(s - 1.0, 0.45) * 1.6 * A * k * cos(ph - 0.6);
        return th + bendAt(s) * uBendV; // 上下に打つ種は、旋回の曲がりを上下に写さない
      }
      vec2 spineAt(float s) {
        float a = uPivot;
        float total = abs(s - a);
        float dir = s > a ? 1.0 : -1.0;
        float n = ${OFF.has('longspine') ? 'ceil(total / 0.05)' : 'min(40.0, ceil(total / 0.05))'}; // 2 体長より長い糸・尾でも最後まで積む（節を広げる）
        float ds = total / max(n, 1.0);
        vec2 p = vec2(0.0);
        for (int i = 0; i < 40; i++) {
          if (float(i) >= n) break;
          float sm = a + dir * (float(i) + 0.5) * ds;
          float th = theta(sm);
          p -= dir * vec2(sin(th), cos(th)) * ds * uL;
        }
        return p;
      }
      vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
      vec3 rotB(vec3 v, float a) { float c = cos(a), s = sin(a); return uVert > 0.5 ? vec3(v.x, v.y * c + v.z * s, -v.y * s + v.z * c) : rotY(v, a); }
      vec3 spine3(vec2 p, float z) { return uVert > 0.5 ? vec3(0.0, p.x, p.y + z) : vec3(p.x, 0.0, p.y + z); }
      vec3 swimPos; vec3 swimNor;
      void swimDeform(vec3 r, vec3 nrm) {
        vVar = vec3(iVar.yz, 0.0);
        if (uBreath.w > 0.0 && aKind < 0.5) {
          // えら呼吸：口を開けて水を吸い、えらぶたが後ろの縁ほど開いて水を出す（口より少し遅れる）
          float sb = (uZHead - r.z) / uL, op = max(0.0, sin(iVar.x)), mo = max(0.0, sin(iVar.x + 1.3));
          float win = smoothstep(uBreath.x, uBreath.y, sb) * (1.0 - smoothstep(uBreath.y, uBreath.y + 0.03, sb));
          r.x *= 1.0 + uBreath.w * op * op * win * iVar.w;
          float jaw = 1.0 - smoothstep(0.0, max(0.02, uBreath.x * 0.6), sb);
          r.y -= 0.012 * uL * mo * mo * jaw * smoothstep(0.001, 0.012, (uBreath.z - r.y) / uL) * iVar.w;
          vVar.z = 0.012 * mo * mo * iVar.w;
        }
        vLat = vec3(1.0, 0.0, 0.0);
        vRest = r / uL; vKind = aKind; vUvB = aUvB; vRay = 0.0; vFin = aFin; vNz = abs(nrm.z); vNy = -nrm.y; vJoin = aJoin; // 体の法線は内向き（両面描画で光は正しく当たる）なので符号を返す。曲げは縦軸まわりなので、上下の向きは曲げる前の法線で決まる
        vUp = aKind < 0.5 ? uTopBlur * smoothstep(0.55, 0.97, abs(nrm.y)) * (1.0 - aJoin.z * (1.0 - smoothstep(0.0, aJoin.y, -aJoin.x))) : 0.0;
        vBelly = (aKind < 0.5 ? uBelly : 0.0) * (1.0 - smoothstep(-0.008 * uL, 0.0, r.y));
        float zp = uZHead - uPivot * uL;
        if (aKind > 1.5 && aKind < 2.5) {
          // 胸びれ：付け根（ヒンジ）の縦の軸のまわりに羽ばたき、外側ほど遅れてしなる
          vec3 h = aHinge.xyz; float side = aHinge.w;
          float sh = (uZHead - h.z) / uL;
          vec3 o = r - h;
          vRay = atan(o.y, max(1e-5, length(o.xz))); // 付け根から見た向き（鰭条の筋に使う）
          float ang = side * ${OFF.has('pectfollow') ? '(0.32 * sin(iSwim.z) + 0.06)' : '(0.17 * sin(iSwim.z) + 0.19)'} * uPectAmp; // 内側へは回さない（体にめり込んで、くさび形の切れ端に見えた）
          float up = 0.0;
          if (uRow > 0.5) { // 漕ぐ：前へ開きながら上げ、後ろ下へ打つ（先が 8 の字を描く）
            ang = side * (0.5 + 0.42 * sin(iSwim.z)) * uPectAmp; up = side * 0.5 * cos(iSwim.z) * uPectAmp;
          }
          o = rotY(o, ang);
          o.xy = mat2(cos(up), sin(up), -sin(up), cos(up)) * o.xy;
          o.x += side * aFin * uL * ${OFF.has('pectfollow') ? '0.12 * sin(iSwim.z - aFin * 7.0)' : '0.06 * (1.0 + sin(iSwim.z - aFin * 7.0))'} * uPectAmp;
          vec3 n2 = rotY(nrm, ang);
          ${OFF.has('pectfollow') ? '' : `// 体の曲がりに沿わせる：付け根から真っすぐ伸ばすと、曲がった体に半分埋まった（ヤッコ類など）
          o.x = side * max(side * o.x, side * (r.x - h.x) + 0.02 * aFin * uL); // 漕ぐ動きで、体の内側へは入れない
          vec3 q = h + o; float sq = (uZHead - q.z) / uL, tq = theta(sq);
          swimPos = spine3(spineAt(sq), zp) + rotB(vec3(q.x, q.y, 0.0), tq); swimNor = rotB(n2, tq); return;`}
          float th = theta(sh);
          vec2 sp = spineAt(sh);
          vec3 hb = spine3(sp, zp) + rotB(vec3(h.x, h.y, 0.0), th);
          swimPos = hb + rotB(o, th);
          swimNor = rotB(n2, th);
          return;
        }
        float s = aS;
        if (uFlap.x > 0.0) {
          // 翼：外側ほど大きく上下する。前から後ろへ進む波。付け根の近くは動かない
          float ax = clamp(abs(r.x) / uFlap.w, 0.0, 1.0);
          float w = pow(ax, 1.7);
          float ph = iSwim.x * uFlap.z - s * uFlap.y;
          r.y += uFlap.x * uL * w * sin(ph) * (0.35 + 0.65 * iSwim.y);
          // 法線も傾ける（羽ばたきの面の傾き）
          float dydx = uFlap.x * uL * 1.7 * pow(max(ax, 1e-3), 0.7) / uFlap.w * sin(ph) * sign(r.x) * (0.35 + 0.65 * iSwim.y);
          nrm = normalize(nrm + vec3(-dydx * nrm.y, dydx * nrm.x, 0.0));
        }
        if (aKind > 0.5 && aKind < 1.5) {
          // 正中のひれ：縁ほど大きく、後ろへ進む波で揺れる
          float mw = uMed.x * smoothstep(uMed.z - 0.02, uMed.z + 0.12, s) * (1.0 - smoothstep(0.93, 1.0, s));
          r.x += min(aFin, 0.35) * uL * mix(0.07 * sin(iSwim.w - s * 9.0) * (0.6 + 0.4 * iSwim.y), mw * sin(iSwim.w - s * uMed.y), step(0.001, mw));
        }
        float th = theta(s);
        vec2 sp = spineAt(s);
        vec3 o = vec3(r.x, r.y, r.z - (uZHead - s * uL));
        swimPos = spine3(sp, zp) + rotB(o, th);
        swimNor = rotB(nrm, th);
        vLat = rotB(uFlatV > 0.5 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), th);
      }
    `,
    vertexNormal: /* glsl */ `
      swimDeform(position, normal);
      vec3 objectNormal = swimNor;
      #ifdef USE_INSTANCING
        vLat = mat3(instanceMatrix) * vLat;
      #endif
      vLat = normalize(normalMatrix * vLat);
      #ifdef USE_TANGENT
        vec3 objectTangent = vec3(tangent.xyz);
      #endif
    `,
    vertexBegin: /* glsl */ `
      vec3 transformed = swimPos;
    `,
    fragmentHead: /* glsl */ `
      ${fin ? FIN_HEAD : ''}
      varying vec3 vVar; uniform vec4 uMouth; uniform vec2 uFace;
      varying float vKind; varying vec3 vRest; varying float vNz; varying vec4 vJoin; varying vec3 vLat; float jk = 0.0; uniform float uDenFade, uTriV; uniform vec4 uTri;
      uniform float uClip, uL, uZHead; uniform float uFinop, uCells, uSize; uniform vec4 uSkin;
      float finOp = 1.0; float skinH = 0.0;
      varying float vBelly; varying float vNy; uniform float uDorsal;
      varying vec2 vUvB; varying float vFin; varying float vUp; uniform float uClearFin; uniform float uPhoto; varying float vRay;
      uniform float uGlint;
      uniform vec2 uScaleCells;
      vec2 hash22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float hash31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float noise3(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }
      #define skinLum(q) sqrt(max(0.0, dot(texture2D(map, q).rgb, vec3(0.3, 0.59, 0.11))))
    `,
    fragmentNormal: /* glsl */ `
      if (uZHead / uL - vRest.z > uClip) discard;
      if (vKind < 0.5 && uGlint > 0.0) {
        // うろこ：1 枚ずつ少し違う向きの面。体が曲がると、一枚ずつ光を拾ってきらめく
        vec2 g = vMapUv * uScaleCells;
        // 画素よりうろこが細かくなったら消す（升目のチラつき・ブロック状の模様を出さない）
        float fade = 1.0 - smoothstep(0.35, 0.8, max(length(dFdx(g)), length(dFdy(g))));
        g.x += 0.5 * mod(floor(g.y), 2.0);
        vec2 cell = floor(g);
        vec2 h = hash22(cell) - 0.5;
        vec2 f = fract(g) - 0.5;
        // うろこの丸い縁（後ろが重なる）を少し出す
        float rim = smoothstep(0.25, 0.5, length(f * vec2(1.0, 1.3)));
        ${join ? `h *= (1.0 - smoothstep(0.15, 0.5, abs(f.x))) * (1.0 - smoothstep(0.15, 0.5, abs(f.y))) * 1.6; f *= (1.0 - smoothstep(0.3, 0.5, abs(f.x))) * (1.0 - smoothstep(0.3, 0.5, abs(f.y)));` : ''} // 升目の境で向きが飛ぶと、近くで煉瓦のように見えた
        normal = normalize(normal + (vec3(h, 0.0) * 0.28 + vec3(f.x, f.y, 0.0) * 0.2 * rim) * uGlint * fade);
      }
      if (vKind < 0.5 && (uSkin.z > 0.0 || uSkin.w > 0.0)) {
        // 肌の凹凸：絵の明暗（うろこの縁・しわ・いぼ）と、種ごとの細かい粒から、面の向きを少しずつ変える
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        vec2 dH = vec2(0.0);
        vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
        float foot = max(length(ux * vec2(textureSize(map, 0))), length(uy * vec2(textureSize(map, 0))));
        float fd = (1.0 - smoothstep(1.6, 4.0, foot)) * (1.0 - smoothstep(0.5, 0.9, abs(vNy))); // 遠い時と、板の縁が引き伸ばされる背・腹では効かせない
        if (fd > 0.0 && uSkin.z > 0.0) {
          float h0 = skinLum(vMapUv);
          dH += clamp(vec2(skinLum(vMapUv + ux) - h0, skinLum(vMapUv + uy) - h0), -0.12, 0.12) * uSkin.z * fd * uSize * 0.0032;
        }
        float gf = uCells * length(fwidth(vRest));
        float gd = 1.0 - smoothstep(0.5, 1.2, gf);
        if (gd > 0.0 && uSkin.w > 0.0) {
          vec3 q = vRest * uCells, qx = dFdx(q), qy = dFdy(q);
          float n0 = noise3(q);
          skinH = (n0 - 0.5) * gd;
          dH += vec2(noise3(q + qx) - n0, noise3(q + qy) - n0) * uSkin.w * gd * uSize / uCells * 0.55;
        }
        vec3 R1 = cross(py, normal), R2 = cross(normal, px);
        float det = dot(px, R1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2));
      }
      // 付け根のなじませ帯：体の縁の丸み（上を向いた面）を、ひれと同じ横向きの面へ少しずつそろえる
      ${!join ? '' : 'if (vKind > 0.5 && vKind < 2.5 && dot(normal, vViewPosition) < 0.0) normal = -normal; // ひれの膜は、見えている側の面として照らす'}
      if (jk > 0.0 && vKind < 1.5) {
        vec3 vd = normalize(vViewPosition); float fl = dot(vLat, vd);
        normal = normalize(mix(normal, vLat * (fl < 0.0 ? -1.0 : 1.0), jk * smoothstep(0.12, 0.5, abs(fl))));
      }
    `,
  }, (fin ? 'fishfin' : 'fish') + (join ? 'J' : ''));
  // 部位ごとの質感：目はつやつや、ひれは透けて柔らかい
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    const defs = [EYE_GLARE && 'EYE_GLARE', SH_DORSAL && 'SH_DORSAL', SH_FINTRANS && 'SH_FINTRANS', SH_FINAO && 'SH_FINAO', SH_EYE && 'SH_EYE', SH_PECT && 'SH_PECT', SH_PCLEAR && 'SH_PCLEAR'].filter(Boolean).map((d) => `#define ${d}\n`).join('');
    if (fin && join) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      if (aKind > 0.5 && aKind < 1.5 && aJoin.z > 0.0) {
        // ひれの付け根を体長の 3% だけ手前の奥行きで描き、体の縁の画素（水の色が混ざって細い線に見えた）を覆う。画面での位置は変えない
        vec4 q = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.1, 0.03 * uL / max(1e-4, length(mvPosition.xyz)))), 1.0);
        gl_Position.z = q.z / q.w * gl_Position.w;
      }`);
    sh.fragmentShader = defs + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 sampledDiffuseColor = texture2D(map, vMapUv, vUp);
        if (uFace.x > 0.0 && vKind < 0.5) {
          // 斑点・まだらの種：前を向いた面は、横へ離れた分だけ後ろの列を取る（横の絵が引き伸ばされて同心円になるのを防ぐ）。目の列の手前で折り返す
          float room = max(0.012, uFace.y - vMapUv.x), q = abs(vRest.x) * 0.92 * uFace.x * smoothstep(0.3, 0.8, vNz);
          q = abs(mod(q + room, 2.0 * room) - room);
          sampledDiffuseColor = texture2D(map, vec2(vMapUv.x + q, vMapUv.y), vUp);
        }
        // 付け根のなじませ帯の強さ：輪郭で 1、体の側とひれの側へ向かって 0
        if (vKind < 1.5) jk = vJoin.z * (1.0 - smoothstep(0.0, vJoin.y, abs(vJoin.x)));
        if (vKind > 0.5 && vKind < 1.5 && vJoin.x < 0.0 && vJoin.w != 0.0) jk = vJoin.z; // 輪郭の内側に見えるひれの面は、体の絵そのもの
        if (vKind > 0.5 && jk > 0.0) sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, texture2D(map, vUvB - vec2(0.0, 2.0 * max(vJoin.x, 0.0) * vJoin.w), 0.5).rgb, jk);
        if (uTri.y > 0.0 && vKind < 0.5) {
          // 板の幅は体長の約 1.08 倍。前を向いた面は、左右へ離れた分だけ後ろの列を取る（顔の横の模様が正面へ続く）。
          // 上の面は（前後, 左右）で、横の絵の高さ uTri.x のあたりを写す
          float kU = 0.92;
          vec3 cF = texture2D(map, vec2(vMapUv.x + abs(vRest.x) * kU * uTri.w * smoothstep(0.25, 0.75, vNz), vMapUv.y)).rgb;
          vec3 cT = texture2D(map, vec2(vMapUv.x * uTri.z + (1.0 - uTri.z) * 0.4, 1.0 - uTri.x * uTriV + vRest.x * kU * uTri.y * uTriV)).rgb;
          sampledDiffuseColor.rgb = mix(cF, cT, smoothstep(0.45, 0.85, vNy) * (1.0 - smoothstep(0.6, 0.85, vNz)));
        }
        diffuseColor *= sampledDiffuseColor;
        if (uDenFade > 0.0) diffuseColor.rgb *= mix(0.02, 1.0, 1.0 - smoothstep(uClip - uDenFade, uClip - 0.04, uZHead / uL - vRest.z));
        ${fin ? `{
          // 縁は 1 画素ほどの幅でなめらかに消す。不透明度は板のアルファ（140〜255 → 0〜1）
          float al = sampledDiffuseColor.a;
          if (al < 0.3) discard;
          finOp = smoothstep(0.3, 0.52, al) * mix(1.0, clamp((al - 0.55) / 0.45, 0.0, 1.0), uFinop);
          finOp = mix(finOp, smoothstep(0.3, 0.52, al), jk); // 付け根は体の皮膚が続くので透けず、先へ向かって透ける
          if (vKind < 1.5 && vJoin.z > 0.0) finOp *= 1.0 - smoothstep(0.003, 0.016, -vJoin.x); // 輪郭の内側へ重ねた分は、体へ溶かす
          ${join ? 'if (vKind > 1.5) finOp *= smoothstep(0.0, 0.03, vFin);' : ''} // 胸びれの付け根は体へ溶け込ませる
          // 斜めから見た膜は、光が長く通るので濃い
          vec3 fnn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          float fc = max(0.25, abs(dot(fnn, normalize(vViewPosition))));
          finOp = mix(finOp, 1.0 - pow(1.0 - min(finOp, 0.999), 1.0 / fc), uFinop);
          diffuseColor.a = 1.0;
        }` : ''}
        if (uFinop < 0.5 && vKind > 1.5 && vKind < 2.5) {
          // 胸びれは薄い膜：裏の体の色が透けて見える。付け根はひれの色、先ほど透ける。明るすぎる白も抑える
          vec3 behind = texture2D(map, vUvB).rgb;
          vec3 fin = diffuseColor.rgb;
          float lf = dot(fin, vec3(0.3, 0.59, 0.11)), lb = dot(behind, vec3(0.3, 0.59, 0.11));
          float tip = clamp(vFin * 6.0, 0.0, 1.0);
          #ifdef SH_PECT
          // ひれ自身の色と模様（板の胸びれの段）を主にする。橙の斑・青い縁・黒いひれは、その色のまま。
          // 透明な膜として扱う（体の明るさまで抑え、向こうの水の色に寄せる）のは、白っぽく彩度の低いひれだけ
          float mx = max(fin.r, max(fin.g, fin.b)), mn = min(fin.r, min(fin.g, fin.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          float pale = (1.0 - smoothstep(0.12, 0.32, sat)) * smoothstep(0.38, 0.62, lf);
          pale *= 1.0 - 0.75 * uPhoto; // 写真の胸びれは、透けた体の色がもう絵に入っている（水の色へ寄せると貼り紙のように浮く）
          float own = mix(0.85, mix(0.6, 0.25, tip), pale);
          fin *= mix(1.0, min(1.0, (lb + 0.03) / max(lf, 1e-3)), pale);
          diffuseColor.rgb = mix(behind * 0.8, fin, own) * mix(0.92, 0.75, pale);
          float clear = mix(0.35, 0.7, clamp(vFin * 5.0, 0.0, 1.0)) * uClearFin * pale;
          #else
          float own = mix(0.5, 0.2, tip);
          fin *= min(1.0, (lb * 1.0 + 0.03) / max(lf, 1e-3)); // 体より明るいひれは体の明るさまで（白い貼り紙に見えないように）
          diffuseColor.rgb = mix(behind * 0.8, fin, own) * 0.85; // 上を向いた膜は日差しを多く受けるので、その分を抑える
          float clear = mix(0.25, 0.55, clamp(vFin * 5.0, 0.0, 1.0)) * uClearFin; // サメの胸びれは厚く透けない
          #endif
          // 薄い膜は向こうの水が透ける：先ほど水の色（暗い青緑）に寄せる。白い貼り紙のように浮かない
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.3, 0.36) * (0.6 + 0.6 * lb), clear);
          #ifdef SH_PCLEAR
          {
            // 実物の胸びれ（マダイ・メジナ・キンメダイ・チョウチョウウオ・ハタの写真）：膜は薄く、後ろが透ける。
            // 色の付いたひれ（橙・赤・黄）は色が残り、透明なひれは向こうの体の色がほぼそのまま見える。鰭条がうっすら筋になる。
            // 不透明な描画なので「向こう」を作る：横から見る（膜を正面から見る）時は裏の体の色、上・前から（斜めに）見る時は
            // 水の色。体の縞は斜めから見た時には写さない（上から見て胸びれに体の縞が写った：テングダイ）
            vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
            float face = abs(dot(fn, normalize(vViewPosition)));
            vec3 behindB = texture2D(map, vUvB, 3.0).rgb; // ぼかした体の色
            vec3 back = mix(vec3(0.13, 0.25, 0.3) * (0.55 + 0.5 * lb), mix(behindB, behind, 0.6), smoothstep(0.35, 0.8, face));
            // 鰭条：付け根から放射状の細い筋。筋の上は膜より少し濃く、間は透ける
            float ray = 0.5 + 0.5 * cos(vRay * 46.0);
            ray = smoothstep(0.55, 1.0, ray) * smoothstep(0.0, 0.02, vFin);
            vec3 own0 = texture2D(map, vMapUv).rgb;
            float m0 = max(own0.r, max(own0.g, own0.b)), n0 = min(own0.r, min(own0.g, own0.b));
            float sat0 = (m0 - n0) / max(m0, 1e-3);
            // 色の付いたひれは色を多く残す（透けても色を失わない）。白っぽい・灰色のひれはよく透ける
            float keep = mix(${OFF.has('pectkeep') ? '0.25, 0.72' : '0.66, 0.88'}, smoothstep(0.3, 0.6, sat0)) * mix(1.0, ${OFF.has('pectkeep') ? '0.7' : '0.85'}, tip); // 胸びれの絵は素材の写真（透けた体の色を含む）なので、色を主にする
            keep = mix(keep, 0.96, uPhoto);
            keep = mix(keep, min(1.0, keep + 0.3), ray);
            diffuseColor.rgb = mix(back, diffuseColor.rgb, keep);
          }
          #endif
        }
        if (uMouth.w > 0.0 && vKind < 0.5) {
          // 正面の口：吻の先を左右へ回り込む暗い線。端は少し下がる。呼吸で下あごが下がると、その分だけ開いて見える
          float mx = abs(vRest.x) / uMouth.y, my = vRest.y - uMouth.x / uL + 0.22 * uMouth.y * mx * mx;
          float th = uMouth.z * (1.0 - 0.6 * mx * mx), aa = fwidth(vRest.y) + 1e-5;
          float ln = smoothstep(-th - vVar.z - aa, -th * 0.4 - vVar.z + aa, my) * (1.0 - smoothstep(th * 0.4 - aa, th + aa, my));
          float lip = smoothstep(-th * 6.0 - vVar.z, -th - vVar.z, my) * (1.0 - smoothstep(-th * 0.4, th, my)); // 下くちびるの陰
          float on = uMouth.w * (1.0 - smoothstep(0.8, 1.0, mx)) * smoothstep(0.35, 0.65, vNz);
          diffuseColor.rgb *= (1.0 - 0.82 * ln * on) * (1.0 - 0.18 * lip * on);
        }
        // 個体差：明るさと色の濃さが 1 匹ずつ少し違う（群れが判で押したように見えない）
        diffuseColor.rgb = max(vec3(0.0), mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 1.0 + vVar.y)) * (1.0 + vVar.x);
        // エイの腹は白い（縁は背の色が少し回り込む）
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.81, 0.78) * (0.85 + 0.15 * dot(diffuseColor.rgb, vec3(0.33))), vBelly);
        #ifdef SH_DORSAL
        if (vKind < 0.5) {
          // 実物の魚の背は、上からの強い光を打ち消すように濃い（カウンターシェーディング）。
          // 横から見える範囲（板に描かれた濃淡）は触らず、真上を向いた面（板の縁の色が引き伸ばされる所）だけ暗く・少しくすませる
          // 板の背がもともと濃い種（縁の色が暗い）は二重に暗くしない：明るい色ほど強く効かせる
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          // （色は線形空間。明るい水色の lum が 0.3 前後）
          float up = (1.0 - jk) * smoothstep(0.35, 0.92, vNy) * min(1.0, uDorsal * 2.0) * smoothstep(0.04, 0.3, lum);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(lum), diffuseColor.rgb, 0.5), up) * (1.0 - 0.72 * up);
        }
        #endif
        #ifdef SH_FINAO
        // ひれの付け根は体の陰になってわずかに暗い（環境遮蔽）
        if (vKind > 0.5 && vKind < 2.5) diffuseColor.rgb *= mix(mix(0.74, 1.0, smoothstep(0.0, vKind < 1.5 ? 0.03 : 0.05, vFin)), 1.0, vKind < 1.5 ? step(0.001, vJoin.z) : ${join ? '1.0' : '0.0'});
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // てかりは水面の近く（強い日差し）だけ。深いほど光が拡散して柔らかい（ユーザー確認：テカりすぎない）
        float shineDepth = smoothstep(1.5, 10.0, -vWPos.y);
        #ifdef EYE_GLARE
        // 角膜はつやがあるが、鏡のようにすると日差しが白い点・線に飛ぶ。少し粗くして照り返しを小さく・弱く
        if (vKind > 2.5) roughnessFactor = 0.22;
        #else
        if (vKind > 2.5) roughnessFactor = 0.06;
        #endif
        else if (vKind > 0.5) roughnessFactor = mix(0.7, clamp(mix(uSkin.x, max(uSkin.x, 0.68), shineDepth), 0.2, 1.0), jk);
        else roughnessFactor = clamp(mix(uSkin.x, max(uSkin.x, 0.68), shineDepth) + skinH * uSkin.w * 0.3, 0.2, 1.0);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (vKind < 2.5) { float sk = vKind < 0.5 ? uSkin.y : mix(1.0, uSkin.y, jk); reflectedLight.directSpecular *= sk * mix(0.8, 0.35, shineDepth); reflectedLight.indirectSpecular *= sk * mix(0.8, 0.45, shineDepth); }
        #ifdef EYE_GLARE
        else { reflectedLight.directSpecular *= mix(0.6, 0.3, shineDepth); reflectedLight.indirectSpecular *= mix(0.6, 0.35, shineDepth); }
        #endif
        #ifdef SH_PECT
        // 横に張った胸びれは真上の日差しを正面から受け、体側（日差しをななめに受ける）より明るく浮く。その差を少し詰める
        if (vKind > 1.5 && vKind < 2.5) reflectedLight.directDiffuse *= 0.65;
        #endif
        #ifdef SH_DORSAL
        if (vKind < 0.5) {
          // 背の濃い皮膚は銀色の層（グアニン）が薄く、ほとんど光らない。上から見た時に日差しの照り返しで背が白く飛ばないように
          float upS = smoothstep(0.35, 0.9, vNy) * min(1.0, uDorsal * 2.0);
          reflectedLight.directSpecular *= 1.0 - 0.85 * upS;
          reflectedLight.indirectSpecular *= 1.0 - 0.7 * upS;
        }
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #ifdef SH_FINTRANS
        if (vKind > 0.5 && vKind < 2.5) {
          // ひれの膜は薄い所ほど光を通す：向こう側に当たった日差しと、向こうの水の明るさが透けて明るく見える。
          // 直射・環境光に足すので、後の水の吸収（深さ）で一緒に減る（深い所でひれだけ光らない）
          float thin = smoothstep(0.004, vKind < 1.5 ? 0.07 : 0.12, vKind < 1.5 && vJoin.z > 0.0 ? max(vFin, vJoin.x) : vFin);
          float tr = mix(0.12, 0.55, thin) * (1.0 - jk);
          vec3 tcol = material.diffuseColor * mix(vec3(1.0), material.diffuseColor * 1.6 + 0.2, 0.35); // 膜の色で色づく
          #if NUM_DIR_LIGHTS > 0
          float back = max(0.0, -dot(geometryNormal, directionalLights[0].direction));
          reflectedLight.directDiffuse += directionalLights[0].color * tcol * back * tr * 0.5;
          #endif
          #if NUM_HEMI_LIGHTS > 0
          reflectedLight.indirectDiffuse += getHemisphereLightIrradiance(hemisphereLights[0], -geometryNormal) * BRDF_Lambert(tcol) * tr;
          #endif
          reflectedLight.indirectDiffuse += material.diffuseColor * 0.06 * (1.0 - jk); // 前の版の「ほのかな明るさ」も深さで減る形に
        }
        #endif
        #ifdef SH_EYE
        if (vKind > 2.5) {
          // 角膜に水面の明るい窓（スネルの窓：真上の約 97° の円）が映る。目の上の方に弧の映り込み
          vec3 rv = reflect(-geometryViewDir, geometryNormal);
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float win = smoothstep(0.6, 0.74, dot(rv, upV));
          #ifdef EYE_GLARE
          // 窓の映り込みは目の明るさに比べて控えめに（暗い目でも白く光らない）。上から見ると目全体が窓を映すので弱く
          reflectedLight.indirectSpecular += vec3(0.55, 0.8, 0.95) * win * 0.1;
          #else
          reflectedLight.indirectSpecular += vec3(0.55, 0.8, 0.95) * win * 0.32;
          #endif
        }
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifndef SH_FINTRANS
        if (vKind > 0.5 && vKind < 2.5) totalEmissiveRadiance += diffuseColor.rgb * 0.06;
        #endif`)
      .replace(fin ? 'gl_FragColor.a = clamp(distance(vWPos, cameraPosition) / 1000.0, 0.0, 1.0);' : '\u0000', FIN_END);
  };
  return { material: mat, uniforms };
}
