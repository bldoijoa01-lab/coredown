import * as THREE from 'three';

/** 모든 재질이 함께 읽는 값. 해마다 하나씩 두지 않고 한 번만 바꾼다. */
export const shared = {
  uTime: { value: 0 },
  /** 내 캐릭터의 화면 자리(도트)와 깊이. 앞을 가리는 나무와 바위를 체처럼 비워 보여 준다. */
  uHero: { value: new THREE.Vector3(-999, -999, 0) },
};

interface Options { readonly map?: THREE.Texture; readonly sway?: boolean; readonly see?: boolean; readonly glow?: number; readonly flat?: boolean }

/** 해와 그림자를 받는 기본 재질에 바람과 비침을 더한다. */
export function solid({ map, sway, see = true, glow = 0, flat }: Options = {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...(map ? { map, alphaTest: 0.5, side: THREE.DoubleSide } : {}), ...(flat ? { flatShading: true } : {}) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    if (sway) {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 root = instanceMatrix[3].xz;
          float gust = sin(uTime * 1.3 - root.x * .35 + root.y * .2) * .5 + sin(uTime * 2.7 + root.x + position.y * 2.) * .25;
          transformed.xz += vec2(gust, gust * .4) * .055 * position.y;
        #endif`);
    }
    let fragment = shader.fragmentShader;
    // 잎과 풀은 앞뒤 어느 쪽에서 봐도 같은 볕을 받는다.
    if (map) fragment = fragment.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    if (glow) fragment = fragment.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`);
    if (see) {
      fragment = fragment.replace('#include <common>', '#include <common>\nuniform vec3 uHero;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float peek = length((gl_FragCoord.xy - uHero.xy) * vec2(1., .8));
        if (gl_FragCoord.z < uHero.z - .004 && peek < 34. && (peek < 24. || mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) < 1.)) discard;`);
    }
    shader.fragmentShader = fragment;
  };
  material.customProgramCacheKey = () => `${!!map}${!!sway}${see}${glow}${!!flat}`;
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
