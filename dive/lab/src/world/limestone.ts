// 石灰岩の材質（ブルーホールと水中洞窟の専用。rockkit.ts の rockMaterial は岩礁・ドロップオフ用なので触らない）。
// 頂点属性 aCover = (上面の藻, 急な面の付着, くぼみ(AO), 色調 0 灰〜1 クリーム)、aSand = 砂・泥の割合。
// mode 'hole'：浅い所は褐色の藻の膜・ピンクのサンゴモ・白い砂、深い所は付着が消えて灰白色の岩と灰色のシルト
// mode 'cave'：生き物の付着なし。クリーム〜黄褐色（鉄の染み）の石灰岩、黒い筋（マンガン）、白い方解石の皮膜、床は黄褐色の粘土と細かい砂
import * as THREE from 'three';
import { underwater } from '../water/optics';
import { tex } from './reef';

export type LimeMode = 'hole' | 'cave';

export function limeMaterial(mode: LimeMode): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: tex('rock_boulder_cracked', true), normalMap: tex('rock_boulder_cracked_r', false), roughness: 0.93 });
  const sand = tex('coast_sand_01', true), sandN = tex('coast_sand_01_r', false), grav = tex('coral_gravel', true);
  underwater(mat, {
    uniforms: { tSand: { value: sand }, tSandN: { value: sandN }, tGrav: { value: grav }, uCave: { value: mode === 'cave' ? 1 : 0 } },
    vertexHead: `attribute vec4 aCover; attribute float aSand; varying vec4 vCover; varying float vSand; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vCover = aCover; vSand = aSand; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: /* glsl */ `
      uniform sampler2D tSand, tSandN, tGrav; uniform float uCave; varying vec4 vCover; varying float vSand; varying vec3 vNW;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.03)*0.25 + vn(p*4.1)*0.125; }
      float vn3(vec3 p){ return mix(vn(p.xy + p.z*7.3), vn(p.yz*1.3 + p.x*5.1 + 9.0), 0.5); }
      vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
      }
    `,
  }, 'limestone-' + mode);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nw = normalize(vNW);
        vec3 rk = mix(tri(map, vWPos, nw, 0.42), tri(map, vWPos, nw, 0.11), 0.5);
        float lum = dot(rk, vec3(0.333));
        float depthM = max(0.0, -vWPos.y);
        float tone = vCover.w;
        float cav = vCover.z;
        // 穴：浅い所は明るい灰白の石灰岩、深い壁は暗い灰青（写真 1）。洞窟：暗い灰褐色の壁と赤褐色の層（写真 3・4）
        vec3 cream = uCave > 0.5 ? vec3(0.56, 0.38, 0.25) : vec3(0.52, 0.51, 0.46);
        vec3 grey = uCave > 0.5 ? vec3(0.31, 0.28, 0.25) : vec3(0.30, 0.33, 0.38);
        vec3 c = mix(grey, cream, smoothstep(0.15, 0.85, tone)) * (0.5 + lum * 1.1);
        // 地層の縞（水平）と大きなまだら
        float bandAmp = uCave > 0.5 ? 0.14 : 0.32;
        c *= (1.0 - bandAmp + bandAmp * sin(vWPos.y * 2.3 + vn(vWPos.xz * 0.2) * 5.0)) * (0.8 + 0.4 * vn(vWPos.xz * 0.13 + vWPos.y * 0.17));
        if (uCave < 0.5) {
          // 穴の壁：大きな岩塊ごとの明暗（3 次元のまだら）と、上向きの面の明るい堆積（青一色で凹凸が読めない問題への対策）
          float blk = vn3(vWPos * 0.35) * 0.9 + vn3(vWPos * 1.1) * 0.4;
          c *= 0.55 + 0.9 * blk;
          c *= 1.0 + 0.5 * smoothstep(0.3, 0.9, nw.y) * (1.0 - smoothstep(0.0, 1.0, vSand));
        }
        // 縦に流れる染み（鉄・有機物）：垂れた筋
        float streak = smoothstep(0.55, 0.9, vn(vec2(vWPos.x * 1.7 + vWPos.z * 1.3, vWPos.y * 0.12 + 4.0)));
        c = mix(c, c * vec3(0.55, 0.45, 0.34), streak * 0.5 * (1.0 - abs(nw.y)));
        if (uCave > 0.5) {
          // 洞窟：黒いマンガンの筋、白っぽい方解石の皮膜（下を向く面・庇の下）、鉄の黄褐色
          float mn = smoothstep(0.62, 0.85, vn(vec2(vWPos.x * 0.9 - vWPos.z * 0.8, vWPos.y * 0.25 + 9.0)));
          c = mix(c, vec3(0.1, 0.09, 0.08), mn * 0.55 * (1.0 - abs(nw.y) * 0.5));
          float rust = smoothstep(0.5, 0.8, fb(vWPos.xz * 0.35 + vWPos.y * 0.3 + 3.0));
          c = mix(c, vec3(0.7, 0.42, 0.2) * (0.6 + 0.6 * lum), rust * 0.35);
          float calc = smoothstep(0.1, 0.7, -nw.y) * smoothstep(0.35, 0.65, fb(vWPos.xz * 0.8 + vWPos.y * 0.7));
          c = mix(c, vec3(0.9, 0.86, 0.74), calc * 0.22);
        } else {
          // 穴：浅い壁・棚（水深 15 m くらいまで）は暗い緑灰のサンゴと灰白の塊でほぼ全面が覆われ（写真 3）、深い壁は付着が無い（写真 1）
          float life = 1.0 - smoothstep(12.0, 28.0, depthM);
          float steep = smoothstep(0.1, 0.55, vCover.y);
          float cm = fb(vWPos.xy * 1.3 + vWPos.zy * 1.1 + 7.0) + (vn3(vWPos * 3.5) - 0.5) * 0.4;
          vec3 coralA = vec3(0.20, 0.27, 0.2) * (0.7 + 0.7 * lum);
          vec3 coralB = vec3(0.50, 0.48, 0.40) * (0.6 + 0.6 * lum);
          vec3 coral = mix(coralA, coralB, smoothstep(0.5, 0.65, vn3(vWPos * 1.7)));
          float ccov = smoothstep(0.25, 0.45, cm) * life * (0.55 + 0.45 * steep);
          c = mix(c, coral, ccov * 0.85);
          // 上面の藻の膜（褐色）：棚の上
          float turf = smoothstep(0.25, 0.7, vCover.x) * life * 0.4;
          c = mix(c, vec3(0.34, 0.29, 0.14) * (0.8 + 0.6 * lum), turf);
          c = mix(c, c * vec3(0.78, 0.82, 0.9), (1.0 - life) * 0.5);
        }
        if (uCave > 0.5 && vCover.x < 0.0) {
          vec3 hc = mix(vec3(0.30, 0.33, 0.38), vec3(0.52, 0.51, 0.46), smoothstep(0.15, 0.85, tone)) * (0.5 + lum * 1.1);
          hc *= (0.68 + 0.32 * sin(vWPos.y * 2.3 + vn(vWPos.xz * 0.2) * 5.0)) * (0.55 + 0.9 * (vn3(vWPos * 0.35) * 0.9 + vn3(vWPos * 1.1) * 0.4));
          c = mix(c, hc * vec3(0.89, 0.91, 0.95), clamp(-vCover.x, 0.0, 1.0));
        }
        // 石筍・鍾乳石・石柱（vCover.x を印にした頂点）：白〜クリーム（写真 2）
        if (uCave > 0.5) {
          // 写真 2（Cuzan nah）：クリーム〜オリーブ黄で、縦のひだと濃い褐色の水平の帯。真っ白にはしない
          float fl = vn(vec2((vWPos.x + vWPos.z) * 5.0 + vWPos.y * 0.3, vWPos.y * 0.25));
          float bnd = smoothstep(0.55, 0.8, vn(vec2(vWPos.y * 1.3, vWPos.x * 0.1 + vWPos.z * 0.1)));
          vec3 sp = mix(vec3(0.60, 0.52, 0.34), vec3(0.50, 0.50, 0.30), fl);
          sp = mix(sp, vec3(0.30, 0.19, 0.11), bnd * 0.6);
          sp *= (0.55 + 0.6 * lum) * (0.8 + 0.4 * fl);
          c = mix(c, sp, smoothstep(0.5, 0.9, vCover.x));
        }
        c *= 1.0 - cav * (uCave > 0.5 ? 0.6 : 0.8);
        // 砂・泥：浅い所は白い石灰砂、穴の底と洞窟の床は灰〜黄褐色のシルト・粘土
        vec2 wp = vWPos.xz;
        vec3 s1 = texture2D(tSand, wp / 2.7).rgb, s2 = texture2D(tSand, wp / 7.9 + 0.37).rgb;
        vec3 sd = mix(s1, s2, 0.45) * (0.8 + 0.4 * fb(wp * 0.05));
        vec3 gv = texture2D(tGrav, wp / 2.1).rgb;
        sd = mix(sd, gv * 0.9, smoothstep(0.55, 0.85, fb(wp * 0.22 + 7.0)) * 0.4);
        float silt = smoothstep(14.0, 34.0, depthM);
        vec3 siltC = uCave > 0.5 ? vec3(0.50, 0.47, 0.41) : vec3(0.42, 0.44, 0.46);
        sd = mix(sd * vec3(1.0, 0.98, 0.92), siltC * (0.6 + 0.5 * dot(sd, vec3(0.333))), uCave > 0.5 ? 0.85 : silt * 0.85);
        float sm = smoothstep(0.35, 0.65, vSand + (fb(wp * 0.9) - 0.5) * 0.25);
        diffuseColor.rgb *= mix(c, sd, sm) * (uCave > 0.5 ? 1.75 : 1.8);
        if (uCave < 0.5) {
          // ブルーホールの深部：実際の穴は、縁から見下ろしても底の細部は見えず、暗く青に溶ける（Dean's・ダハブ・パラオ・ベリーズの写真）。
          // 深さ 14 m から岩・シルトの反射を落とし、赤を先に消して、水深 45 m では底の模様がほぼ読めない暗さにする（浅い棚・壁には掛けない）
          float dk = smoothstep(14.0, 46.0, depthM);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.16, 0.2, 0.28), dk);
        }
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 nw2 = normalize(vNW);
          vec3 w = pow(abs(nw2), vec3(4.0)); w /= dot(w, vec3(1.0));
          vec2 tx = texture2D(normalMap, vWPos.zy * 0.45).xy * 2.0 - 1.0;
          vec2 ty = texture2D(normalMap, vWPos.xz * 0.45).xy * 2.0 - 1.0;
          vec2 tz = texture2D(normalMap, vWPos.xy * 0.45).xy * 2.0 - 1.0;
          vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          vec2 sn = texture2D(tSandN, vWPos.xz / 2.7).xy * 2.0 - 1.0;
          float smm = smoothstep(0.35, 0.65, vSand);
          pert = mix(pert, vec3(sn.x, 0.0, -sn.y) * 0.6, smm);
          nw2 = normalize(nw2 + pert * 0.8);
          normal = normalize((viewMatrix * vec4(nw2, 0.0)).xyz);
        }
      `);
  };
  mat.customProgramCacheKey = () => 'limestone-' + mode;
  return mat;
}
