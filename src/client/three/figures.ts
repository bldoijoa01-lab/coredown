import { Sprite, type Container, type Texture } from 'pixi.js';
import type { Spot } from './contact';
import * as THREE from 'three';
import { castOf, type Cast } from './cast';
import { Puppet, type Rig } from './rig';
import { RISEN, lamplit } from './shade';
import { SKIN_FRAGMENT, SKIN_VERTEX, SKIN_VERTEX_BODY, skinPaint, skinSheet } from './skins';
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

/** 흐려질 때 도트를 성기게 비운다. */
const WEAVE = `#include <alphatest_fragment>
        vec2 dot4 = mod(floor(gl_FragCoord.xy), 4.); vec2 dot2 = mod(dot4, 2.), half2 = floor(dot4 / 2.);
        float weave = (dot2.x * 2. + dot2.y * 3. - dot2.x * dot2.y * 4.) * .25 + (half2.x * 2. + half2.y * 3. - half2.x * half2.y * 4.) * .0625 + .03;
        if (opacity < weave) discard;`;

/** 3D 몸의 재질: 털과 비늘의 결, 스스로 빛나는 눈, 몸 가장자리의 짙은 테. */
export function flesh(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    lamplit(shader); shader.uniforms.uSkins = { value: skinSheet() };
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '').replace('#include <common>', SKIN_VERTEX).replace('#include <begin_vertex>', SKIN_VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader.replace('.rgb * uLampPower;', '.rgb * uLampPower + diffuseColor.rgb * (uLampPower * .13 + (vSkin > 14.5 ? .95 : .06));')
      .replace('#include <common>', SKIN_FRAGMENT).replace('#include <color_fragment>', skinPaint(false)).replace('#include <alphatest_fragment>', WEAVE)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vSkin < 14.5) diffuseColor.rgb *= mix(.42, 1., smoothstep(.1, .42, normal.z));');
  };
  material.customProgramCacheKey = () => 'flesh';
  return material;
}

interface Body { readonly puppet: Puppet; readonly key: string; held: THREE.Mesh | null; heldKey: number; heading: number; seen: number }
const rigs = new Map<string, Rig>(), items = new Map<number, THREE.BufferGeometry>();
function rigOf(cast: Cast): Rig {
  let rig = rigs.get(cast.key);
  if (rig) rigs.delete(cast.key); else rig = cast.build();
  rigs.set(cast.key, rig);
  // 옷이 섞이면 가짓수가 많다. 오래 안 쓴 모양부터 잊는다.
  if (rigs.size > 90) rigs.delete(rigs.keys().next().value!);
  return rig;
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
  private readonly bodies = new Map<Sprite, Body>();
  private readonly spare = new Map<string, Body[]>();
  private frame = 0;
  /** 이번 장면에서 땅에 드리운 그늘. */
  public readonly spots: Spot[] = [];

  /** 그림 대신 세울 몸. 사라진 적의 몸은 같은 종류가 다시 쓴다. */
  private body(sprite: Sprite, cast: Cast): Body {
    let body = this.bodies.get(sprite);
    if (body && body.key !== cast.key) { this.release(sprite, body); body = undefined; }
    if (!body) {
      body = this.spare.get(cast.key)?.pop();
      if (body) { body.held = null; body.heldKey = 0; } else body = { puppet: new Puppet(rigOf(cast), flesh()), key: cast.key, held: null, heldKey: 0, heading: 0, seen: 0 };
      body.heading = cast.stance.heading;
      this.bodies.set(sprite, body); this.group.add(body.puppet.mesh);
    }
    const key = cast.held?.key ?? 0;
    if (body.heldKey !== key) {
      if (body.held) body.held.removeFromParent();
      body.held = null; body.heldKey = key;
      if (cast.held) { let shape = items.get(key); if (!shape) items.set(key, shape = cast.held.shape()); body.held = new THREE.Mesh(shape, body.puppet.mesh.material); body.held.castShadow = true; body.held.frustumCulled = false; body.puppet.bones.handR?.add(body.held); }
    }
    return body;
  }
  private release(sprite: Sprite, body: Body): void {
    this.bodies.delete(sprite); this.group.remove(body.puppet.mesh); body.held?.removeFromParent();
    const list = this.spare.get(body.key) ?? []; this.spare.set(body.key, list);
    if (list.length < 6) list.push(body); else body.puppet.dispose();
    if (this.spare.size > 40) { const old = this.spare.keys().next().value!; for (const b of this.spare.get(old)!) b.puppet.dispose(); this.spare.delete(old); }
  }

  private stand(sprite: Sprite, cast: Cast, ground: Ground, shadows: boolean): void {
    const body = this.body(sprite, cast), { puppet } = body, { mesh, rig } = puppet, { stance: s } = cast, { material } = mesh, wx = sprite.x / TILE, wz = sprite.zIndex / 100, w = Math.abs(sprite.scale.x), h = Math.abs(sprite.scale.y), lift = (wz - sprite.y / TILE) / RISEN;
    body.seen = this.frame;
    // 몸은 바라보는 쪽으로 빠르게 돌아선다.
    const gap = Math.atan2(Math.sin(s.heading - body.heading), Math.cos(s.heading - body.heading)); body.heading += gap * 0.3;
    puppet.rest(); cast.pose(puppet.bones, s);
    const foot = ground.stand(wx, wz), lying = cast.lying === true, turn = new THREE.Matrix4().makeRotationY(Math.PI / 2 - body.heading);
    // 그림이 기운 만큼 몸도 화면 쪽으로 기운다. 사체는 다리를 위로 하고 뒤집혀 눕는다.
    (lying ? mesh.matrix.makeRotationX(2.05) : mesh.matrix.makeRotationZ(-sprite.rotation)).multiply(turn).scale(new THREE.Vector3(w, h, w));
    mesh.matrix.setPosition(wx, foot + (lying ? rig.tall * h * 0.36 + rig.girth * w * 0.45 : Math.max(0, lift)), wz - (lying ? rig.tall * h * 0.45 : 0));
    // 높이 뜬 몸의 그늘은 작고 옅다.
    const up = lying ? 0 : Math.max(0, lift), near = 1 / (1 + up * 0.7), wide = Math.max(0.7, rig.girth * w * 3.2) * (0.6 + 0.4 * near);
    if (!cast.ghost) this.spots.push({ x: wx, z: wz, w: wide, d: wide * 0.8, dark: sprite.alpha * near, tall: up > 0.2 || lying ? 0 : rig.tall * h });
    mesh.matrixWorldNeedsUpdate = true; mesh.castShadow = shadows && sprite.alpha > 0.5; if (body.held) body.held.castShadow = mesh.castShadow;
    material.color.set(sprite.tint); material.opacity = sprite.alpha; material.emissive.set(cast.ghost ? '#2f9fc0' : '#000000');
  }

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
    let used = 0; this.frame++; this.spots.length = 0;
    for (const child of from.children) {
      if (!(child instanceof Sprite) || !child.visible || child.alpha < 0.02) continue;
      const cast = castOf(child);
      if (cast !== undefined) { if (cast) this.stand(child, cast, ground, shadows); continue; }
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
      if (anchor.y > 0.7 && child.alpha > 0.3) { const wide = Math.max(0.3, Math.abs(ax) * 0.8); this.spots.push({ x: wx, z: wz, w: wide, d: wide * 0.6, dark: child.alpha * 0.8 / (1 + lift), tall: 0 }); }
      shade.visible = shadows && anchor.y > 0.7 && child.alpha > 0.5;
      if (shade.visible) {
        const wide = Math.abs(ax) + Math.abs(bx), high = Math.abs(by) + Math.abs(ay);
        shade.matrix.makeRotationY(sun).multiply(this.place.makeScale(wide, high, 1)).setPosition(wx, foot + lift + high * (anchor.y - 0.5), wz);
        shade.matrixWorldNeedsUpdate = true;
      }
    }
    for (const [sprite, body] of this.bodies) if (body.seen !== this.frame) this.release(sprite, body);
    for (let k = used; k < this.pool.length; k++) this.pool[k]!.front.visible = this.pool[k]!.shade.visible = false;
  }
}
