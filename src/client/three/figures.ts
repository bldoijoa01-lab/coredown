import { Sprite, type Container, type Texture } from 'pixi.js';
import * as THREE from 'three';
import { RISEN, lamplit } from './shade';
import type { Ground } from './terrain';

/** 화면 쪽의 한 칸(px). 2D에서 쓰던 그림의 좌표가 이 단위다. */
const TILE = 16;
const maps = new WeakMap<object, THREE.Texture>();

/** 화면이 이미 그려 둔 도트 그림을 3D에서도 그대로 쓴다. */
function mapOf(texture: Texture): THREE.Texture | null {
  const image = texture.source.resource as unknown;
  if (!(image instanceof HTMLCanvasElement || image instanceof HTMLImageElement) || !image.width) return null;
  let map = maps.get(image);
  if (!map) {
    map = new THREE.Texture(image);
    map.magFilter = THREE.NearestFilter; map.minFilter = THREE.LinearFilter; map.generateMipmaps = false; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
    maps.set(image, map);
  }
  return map;
}

const sheet = new THREE.PlaneGeometry(1, 1);

/** 세워 둔 그림의 재질: 볕과 불빛을 받고, 흐려질 때는 도트를 성기게 비운다. */
function paper(): { material: THREE.MeshLambertMaterial; pull: { value: number } } {
  const material = new THREE.MeshLambertMaterial({ alphaTest: 0.45, side: THREE.DoubleSide }), pull = { value: 0 };
  material.onBeforeCompile = (shader) => {
    lamplit(shader); shader.uniforms.uPull = pull;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPull;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalMatrix * vec3(0., .86, .5);')
      .replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z -= uPull;');
    // 밤에도 사람과 적은 알아볼 만큼 스스로 밝다.
    shader.fragmentShader = shader.fragmentShader.replace('.rgb * uLampPower;', '.rgb * uLampPower + diffuseColor.rgb * uLampPower * .1;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        vec2 dot4 = mod(floor(gl_FragCoord.xy), 4.); vec2 dot2 = mod(dot4, 2.), half2 = floor(dot4 / 2.);
        float weave = (dot2.x * 2. + dot2.y * 3. - dot2.x * dot2.y * 4.) * .25 + (half2.x * 2. + half2.y * 3. - half2.x * half2.y * 4.) * .0625 + .03;
        if (opacity < weave) discard;`);
  };
  material.customProgramCacheKey = () => 'paper';
  return { material, pull };
}

interface Figure { readonly front: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>; readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; readonly pull: { value: number } }

/**
 * 사람·적·손에 든 것처럼 움직이는 그림. 자세와 동작은 화면 코드(`render/scene`)가 정하고,
 * 여기서는 그 그림들을 땅에 세워 볕과 그림자를 받게 한다. `zIndex / 100`이 발을 디딘 자리(y)다.
 */
export class Figures {
  public readonly group = new THREE.Group();
  private readonly pool: Figure[] = [];
  private readonly place = new THREE.Matrix4();

  private one(k: number): Figure {
    let figure = this.pool[k];
    if (!figure) {
      const { material, pull } = paper(), shade = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ alphaTest: 0.45, side: THREE.DoubleSide, colorWrite: false, depthWrite: false })), front = new THREE.Mesh(sheet, material);
      front.matrixAutoUpdate = shade.matrixAutoUpdate = false; front.frustumCulled = shade.frustumCulled = false; shade.castShadow = true;
      this.pool.push(figure = { front, shade, pull }); this.group.add(front, shade);
    }
    return figure;
  }

  /** `sun`은 해가 있는 방위. 그림자는 해를 보고 선 판이 만든다. */
  public update(from: Container, ground: Ground, sun: number, shadows: boolean, depth: number): void {
    let used = 0;
    for (const child of from.children) {
      if (!(child instanceof Sprite) || !child.visible || child.alpha < 0.02) continue;
      const map = mapOf(child.texture);
      if (!map) continue;
      const { front, shade, pull } = this.one(used++), { x, y, rotation, scale, skew, anchor, texture } = child, w = texture.width / TILE, h = texture.height / TILE;
      if (front.material.map !== map) { const first = !front.material.map; front.material.map = shade.material.map = map; if (first) front.material.needsUpdate = shade.material.needsUpdate = true; }
      front.material.color.set(child.tint); front.material.opacity = child.alpha;
      const wx = x / TILE, wz = child.zIndex / 100, lift = Math.max(0, wz - y / TILE), foot = ground.stand(wx, wz) + 0.03, wet = foot < ground.step(wx, wz) - 0.15;
      pull.value = (wet ? 0.02 : 0.22) * 2 / depth;
      // 화면에서 본 기울기와 크기를 그대로 세운 판에 옮긴다. 세로는 내려다보는 만큼 늘린다.
      const ax = Math.cos(rotation + skew.y) * scale.x * w, ay = Math.sin(rotation + skew.y) * scale.x * w, bx = -Math.sin(rotation - skew.x) * scale.y * h, by = Math.cos(rotation - skew.x) * scale.y * h;
      const mx = (0.5 - anchor.x) * ax + (0.5 - anchor.y) * bx, my = (0.5 - anchor.x) * ay + (0.5 - anchor.y) * by, tall = 1 / RISEN;
      front.matrix.set(ax, -bx, 0, wx + mx, -ay * tall, by * tall, 0, foot + (lift - my) * tall, 0, 0, 1, wz, 0, 0, 0, 1);
      front.visible = true; front.matrixWorldNeedsUpdate = true;
      shade.visible = shadows && anchor.y > 0.7 && child.alpha > 0.5;
      if (shade.visible) {
        const wide = Math.abs(ax) + Math.abs(bx), high = Math.abs(by) + Math.abs(ay);
        shade.matrix.makeRotationY(sun).multiply(this.place.makeScale(wide, high, 1)).setPosition(wx, foot + lift + high * (anchor.y - 0.5), wz);
        shade.matrixWorldNeedsUpdate = true;
      }
    }
    for (let k = used; k < this.pool.length; k++) this.pool[k]!.front.visible = this.pool[k]!.shade.visible = false;
  }
}
