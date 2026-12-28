import * as THREE from 'three';
import { SKIN_FRAGMENT, SKIN_VERTEX, SKIN_VERTEX_BODY, skinPaint, skinSheet } from './skins';

/** 고정된 카메라가 내려다보는 각. 땅의 세로는 `TILT`배, 높이는 `RISEN`배로 보인다. */
export const PITCH = 0.82, TILT = Math.sin(PITCH), RISEN = Math.cos(PITCH);
/** 불빛 그림이 덮는 넓이(타일)와 한 변의 도트 수. */
export const LAMP_SPAN = 96, LAMP_DOTS = 192;
/** 땅에 닿은 자리의 그늘 그림이 덮는 넓이와 도트 수. */
export const SHADE_SPAN = 72, SHADE_DOTS = 432;
/** 땅을 지나가는 구름 그림자. 1이면 볕, 작을수록 그늘. */
export const CLOUD = `uniform float uCloud;
    float cloudAt(vec2 p) { p += vec2(uTime * .55, uTime * .2);\n      float n = sin(p.x * .115 + sin(p.y * .083) * 1.7) + sin(p.y * .147 + sin(p.x * .071 + 2.) * 1.9) + .45 * sin(p.x * .33 + p.y * .21) + .3 * sin(p.y * .47 - p.x * .29); return 1. - uCloud * smoothstep(.95, 1.6, n); }`;

/** 모든 재질이 함께 읽는 값. 해마다 하나씩 두지 않고 한 번만 바꾼다. */
export const shared = {
  uTime: { value: 0 },
  /** 내 캐릭터의 화면 자리(도트)와 깊이. 앞을 가리는 나무와 바위를 체처럼 비워 보여 준다. */
  uHero: { value: new THREE.Vector3(-999, -999, 0) },
  /** 가까운 적과 동료도 앞이 가리면 성기게 비친다. 뒤쪽 빈 자리는 쓰지 않는다. */
  uOthers: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
  uMany: { value: 0 },
  /** 내 캐릭터가 선 땅의 자리와, 땅 한 칸이 화면에서 몇 도트인지. 곁의 나무는 잎을 걷어 밑동을 보여 준다. */
  uStand: { value: new THREE.Vector3(-999, -999, 30) },
  /** 위에서 내려다본 불빛 그림. 불이 몇 개든 값이 같다. */
  uLamps: { value: null as THREE.Texture | null },
  uLampAt: { value: new THREE.Vector2() },
  uLampPower: { value: 1 },
  uShades: { value: null as THREE.Texture | null },
  uShadeAt: { value: new THREE.Vector2() },
  /** 닿은 자리의 그늘과 구름 그림자의 짙기. */
  uShade: { value: 0.5 },
  uCloud: { value: 0 },
  /** 방금 맞아 흔들리는 칸(x, z)과 세기. */
  uJolt: { value: new THREE.Vector3(-999, -999, 0) },
};

interface Options { readonly see?: boolean; readonly glow?: number; readonly flat?: boolean; readonly dim?: boolean; /** 겉면의 결을 입힌다. */ readonly skin?: 'body'; /** 도트로 쌓은 건물의 그림판. 투명도 0인 도트는 빛난다. */ readonly blocks?: THREE.Texture }
type Program = Parameters<THREE.Material['onBeforeCompile']>[0];

/**
 * 횃불·코어·용암의 빛을 자리로 읽어 더한다. `sides`면 빛이 짙어지는 쪽을 살펴, 불을 보는 면은 밝고 등진 면은 어둡다.
 * 빛의 색은 물건의 색에 반쯤만 물든다. 다 물들이면 푸른 코어 곁의 풀이 형광 연두가 된다.
 */
export function lamplit(shader: Program, sides = true): void {
  Object.assign(shader.uniforms, shared);
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= cloudAt(vLampAt);');
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLampAt;').replace('#include <project_vertex>', `#include <project_vertex>
    #ifdef USE_INSTANCING
      vLampAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xz;
    #else
      vLampAt = (modelMatrix * vec4(transformed, 1.)).xz;
    #endif`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vLampAt; uniform sampler2D uLamps; uniform vec2 uLampAt; uniform float uLampPower, uTime;\n vec3 lampAt(vec2 p) { return texture2D(uLamps, (p - uLampAt) / ${LAMP_SPAN.toFixed(1)} + .5).rgb; }\n${CLOUD}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 lampHere = lampAt(vLampAt), lampSkin = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.35, .5, .15))), .32);
      ${sides ? `float lampSum = dot(lampHere, vec3(1.));
      vec2 lampWay = vec2(dot(lampAt(vLampAt + vec2(.8, 0.)), vec3(1.)), dot(lampAt(vLampAt + vec2(0., .8)), vec3(1.))) - lampSum;
      vec3 lampFace = inverseTransformDirection(normal, viewMatrix);
      lampHere *= max(.3, 1. + dot(lampFace.xz, lampWay / (length(lampWay) + .02)) * .7);` : ''}
      // 불빛이 여럿 겹쳐도 하얗게 날아가지 않게, 세기까지 곱한 밝기를 1.5 아래로 부드럽게 누른다.
      vec3 lampLit = lampHere.rgb * uLampPower;
      float lampTop = max(max(lampLit.r, lampLit.g), max(lampLit.b, .001)), lampOver = max(0., lampTop - 1.); lampLit *= (lampTop - lampOver + lampOver / (1. + lampOver * 2.)) / lampTop;
      totalEmissiveRadiance += lampSkin * lampLit;`);
}

/** 물건과 몸이 닿은 자리의 땅과 풀을 어둡게 한다. */
export function shaded(shader: Program, at: '#include <map_fragment>' | '#include <color_fragment>'): void {
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uShades; uniform vec2 uShadeAt; uniform float uShade;')
    .replace(at, `${at}\n diffuseColor.rgb *= 1. - vec3(1., .94, .8) * uShade * texture2D(uShades, (vLampAt - uShadeAt) / ${SHADE_SPAN.toFixed(1)} + .5).r;`);
}
export function earthy(shader: Program): void { lamplit(shader, false); shaded(shader, '#include <map_fragment>'); }

/** 나와 가까운 사람·적을 가리면 도트를 성기게 비운다. 나무의 잎(`crown`)은 더 넓게 걷는다. */
export function peek(shader: Program, crown = false): void {
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uHero, uOthers[8], uStand; uniform int uMany;
    float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
    float bayer(vec2 a) { return bayer2(a * .5) * .25 + bayer2(a); }`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
${crown ? `if (uHero.z > 0. && vLampAt.y > uStand.y - .9) {
          float bare = length((gl_FragCoord.xy - uHero.xy - vec2(0., uStand.z * .2)) * vec2(1., 1.2)) / uStand.z;
          if (bayer(gl_FragCoord.xy) >= smoothstep(1.8, 3.1, bare)) discard;
        }` : ''}
        float peek = length((gl_FragCoord.xy - uHero.xy) * vec2(1., .8));
        if (gl_FragCoord.z < uHero.z - .004 && bayer(gl_FragCoord.xy) >= smoothstep(22., 38., peek)) discard;
        for (int i = 0; i < 8; i++) { if (i >= uMany) break; if (gl_FragCoord.z < uOthers[i].z - .004 && bayer(gl_FragCoord.xy) >= .45 + .55 * smoothstep(14., 26., length((gl_FragCoord.xy - uOthers[i].xy) * vec2(1., .8)))) discard; }`);
}

/** 해와 그림자를 받는 기본 재질에 불빛·비침을 더한다. */
export function solid({ see = true, glow = 0, flat, dim, skin, blocks }: Options = {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: !blocks, ...(blocks ? { map: blocks } : {}), ...(flat ? { flatShading: true } : {}), ...(dim ? { color: '#7d828d' } : {}) });
  material.onBeforeCompile = (shader) => {
    lamplit(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uJolt;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 root = instanceMatrix[3].xz;
        if (uJolt.z > 0. && all(lessThan(abs(root - uJolt.xy), vec2(.52)))) transformed.x += sin(uTime * 90.) * uJolt.z * (.04 + max(position.y, 0.) * .05);
      #endif`);
    if (skin) shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '').replace('#include <common>', SKIN_VERTEX).replace('#include <begin_vertex>', SKIN_VERTEX_BODY);
    let fragment = shader.fragmentShader;
    if (skin) { shader.uniforms.uSkins = { value: skinSheet() }; fragment = fragment.replace('#include <common>', SKIN_FRAGMENT).replace('#include <color_fragment>', skinPaint).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (vSkin > 14.5) totalEmissiveRadiance += diffuseColor.rgb;'); }
    if (blocks) fragment = fragment.replace('#include <map_fragment>', '#include <map_fragment>\n float ember = 1. - step(.5, texture2D(map, vMapUv).a);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ember;');
    if (glow) fragment = fragment.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`).replace('lampSkin * lampLit;', 'lampSkin * lampLit * .2;');
    shader.fragmentShader = fragment;
    if (see) peek(shader);
  };
  material.customProgramCacheKey = () => `${see}${glow}${!!flat}${skin}${!!blocks}`;
  return material;
}

/** 도트가 뭉개지지 않는 그림. */
export function pixelMap(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
