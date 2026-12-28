import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash } from '../render/pixelRefine';
import { BLOCK, blockSheet, stackBlocks } from './blocks';
import { Sculpt } from './shapes';

/** 옛 뉴스(발사대 → 하늘로 → 교신 두절) → 마지막 교신의 영상 → 오늘의 뉴스(구조선 출발 → 구조대) → 그 배. */
export type Shot = 'pad' | 'climb' | 'space' | 'tape' | 'depart' | 'crew' | 'rescue';
/** 흑백 텔레비전으로 보던 옛 뉴스. */
export const isOld = (shot: Shot | undefined): boolean => shot === 'pad' || shot === 'climb' || shot === 'space';

const ROWS = 270, OLD_ROWS = 132, UP = new THREE.Vector3(0, 1, 0);
const s = (): Sculpt => { const m = new Sculpt(); m.fine = BLOCK; return m; };
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v)), ease = (v: number): number => { const k = clamp01(v); return k * k * (3 - 2 * k); };
const HULL = '#a9b6c0', SIDE = '#7d8c99', TRIM = '#e08347', DARK = '#39414e', GLASS = '#ffd79a';

/** 첫 개척단의 로켓. 바닥이 y = 0이다. */
const rocket = (): [Sculpt, Sculpt] => [
  s().tube(0, 0.5, 0, 0.5, 0.5, 2.6, '#e9edf0', 10).tube(0, 3.1, 0, 0.5, 0.34, 0.6, '#e9edf0', 10).tube(0, 3.7, 0, 0.34, 0.08, 0.6, TRIM, 10).tube(0, 1.1, 0, 0.53, 0.53, 0.18, TRIM, 10).tube(0, 2.7, 0, 0.53, 0.53, 0.1, SIDE, 10).tube(0, 0.24, 0, 0.36, 0.5, 0.28, DARK, 10)
    .box(0.62, 0.1, 0, 0.5, 0.9, 0.1, TRIM, 0.05).box(-0.62, 0.1, 0, 0.5, 0.9, 0.1, TRIM, 0.05).box(0, 0.1, 0.62, 0.1, 0.9, 0.5, TRIM, 0.05).box(0, 0.1, -0.62, 0.1, 0.9, 0.5, TRIM, 0.05),
  s().box(0, 2.95, 0.46, 0.3, 0.26, 0.1, '#9fe8ff').box(0, 2.3, 0.48, 0.18, 0.18, 0.08, '#9fe8ff').box(0, 1.8, 0.48, 0.18, 0.18, 0.08, '#9fe8ff'),
];
/** 로켓을 붙든 탑과 발사대. */
const tower = (): [Sculpt, Sculpt] => {
  const m = s().box(0, 0, 0, 3.4, 0.5, 2.6, '#6e6a66', 0.12).box(0, 0.5, 0, 1.5, 0.14, 1.5, DARK), lit = s();
  for (const [x, z] of [[-1.75, -0.4], [-1.05, -0.4], [-1.75, 0.3], [-1.05, 0.3]] as const) m.box(x, 0.4, z, 0.1, 5, 0.1, '#b0503a');
  for (let k = 0; k < 6; k++) m.box(-1.4, 0.9 + k * 0.85, -0.05, 0.84, 0.08, 0.84, '#8f4433').box(-1.4, 1.3 + k * 0.85, 0.32, 0.8, 0.06, 0.05, '#b0503a', 0, 0);
  m.box(-0.78, 3.3, 0, 0.7, 0.14, 0.24, '#c9a06a').box(-0.78, 1.8, 0, 0.7, 0.14, 0.24, '#c9a06a');
  for (const y of [1.8, 3.5, 5.4]) lit.box(-1.4, y, 0.4, 0.14, 0.12, 0.08, '#ff5a3a');
  return [m, lit];
};
/** 배웅하는 사람의 뒷모습. `wave`면 팔을 들었다. */
const fan = (shirt: string, hair: string, wave: boolean): [Sculpt, null] => [
  s().box(-0.1, 0, 0, 0.14, 0.36, 0.16, '#3a4456').box(0.1, 0, 0, 0.14, 0.36, 0.16, '#3a4456').box(0, 0.34, 0, 0.4, 0.42, 0.24, shirt, 0.03).box(0, 0.74, 0, 0.14, 0.08, 0.14, '#e0b08c').ball(0, 0.95, 0, 0.19, 0.2, 0.19, hair)
    .box(-0.25, wave ? 0.66 : 0.36, 0, 0.09, 0.3, 0.1, shirt).box(0.25, wave ? 0.7 : 0.4, 0, 0.09, 0.3, 0.1, shirt).box(-0.25, wave ? 0.94 : 0.3, 0, 0.08, 0.12, 0.1, '#e0b08c').box(0.25, wave ? 0.98 : 0.34, 0, 0.08, 0.12, 0.1, '#e0b08c'), null,
];
/** 구조선의 한 칸(길이 2.4). 양 끝은 뜯긴 단면이라 속이 보인다. */
const car = (k: number): [Sculpt, Sculpt] => {
  const m = s().box(0, -0.5, 0, 2.3, 0.94, 1, HULL, 0.1).box(0, 0.42, 0, 2.1, 0.16, 0.7, SIDE, 0.08).box(0, -0.6, 0, 2.2, 0.14, 0.7, DARK).box(0, -0.16, 0, 2.34, 0.12, 1.04, TRIM), lit = s();
  for (const x of [-1.1, 1.1]) m.box(x, -0.54, 0, 0.12, 1.04, 1.08, '#5d6a77', 0.06);
  for (const x of [-0.72, -0.24, 0.24, 0.72]) lit.box(x, 0.06, 0.47, 0.3, 0.2, 0.08, GLASS);
  for (const x of [-1.17, 1.17]) { m.box(x, -0.4, 0, 0.06, 0.74, 0.76, '#241c1c'); lit.box(x * 1.012, -0.36, 0.2, 0.05, 0.1, 0.16, '#ff8a3c').box(x * 1.012, 0.1, -0.16, 0.05, 0.08, 0.2, '#ffb45a'); }
  m.box(-0.5 + k * 0.2, 0.56, 0.1, 0.5, 0.14, 0.3, DARK, 0.02).box(0.6 - k * 0.15, 0.56, -0.14, 0.2, 0.26, 0.2, SIDE, 0.03);
  if (k === 0) { for (const z of [-0.26, 0.26]) { m.limbTo([-1.1, -0.1, z], [-1.62, -0.1, z], 0.2, 0.28, DARK, 8); lit.box(-1.66, -0.24, z, 0.06, 0.28, 0.28, '#ff9a4c'); } m.box(-0.8, 0.5, 0, 0.6, 0.6, 0.1, TRIM, 0.08); }
  if (k === 4) { m.limbTo([1.1, -0.06, 0], [1.9, -0.18, 0], 0.5, 0.2, HULL, 8); lit.box(1.42, 0.1, 0.3, 0.5, 0.18, 0.1, '#9fe8ff'); }
  if (k === 2) m.box(0, -0.2, 0.9, 1.1, 0.1, 0.9, SIDE, 0.12).box(0, -0.2, -0.9, 1.1, 0.1, 0.9, SIDE, 0.12);
  return [m, lit];
};
const fir = (tall: number, tone: string, under: string): [Sculpt, null] => {
  const m = s().tube(0, 0, 0, 0.12, 0.1, 0.5, '#5a4030', 6);
  for (let k = 0; k < 4; k++) m.tube(0, 0.35 + k * tall * 0.2, 0, 0.72 - k * 0.15, 0.16 - k * 0.03, tall * 0.34, k % 2 ? tone : under, 8);
  return [m, null];
};

/** 몽글몽글한 연기 한 뭉치와 납작한 구름. 색은 놓을 때 입힌다. */
const puff = (): [Sculpt, null] => [s().ball(0, 0, 0, 0.42, 0.38, 0.42, '#ffffff', '#c9c4cc').ball(0.26, 0.14, 0.1, 0.26, 0.24, 0.26, '#ffffff').ball(-0.28, 0.06, 0.06, 0.24, 0.22, 0.26, '#f6f4f4'), null];
const cloud = (): [Sculpt, null] => [s().ball(0, 0, 0, 0.7, 0.24, 0.36, '#ffffff', '#c4ccd8').ball(0.4, 0.1, 0, 0.42, 0.26, 0.3, '#ffffff', '#ccd4de').ball(-0.42, 0.06, 0, 0.44, 0.22, 0.3, '#ffffff', '#ccd4de').ball(0.05, 0.2, 0, 0.34, 0.24, 0.26, '#ffffff'), null];

const FANS = [['#c25b4a', '#3a2a26'], ['#4a7f9c', '#8a5230'], ['#c9a24a', '#2c2b38'], ['#5c8a5a', '#5a3324'], ['#8a6aa8', '#b9bfc9']] as const;
const MODELS: Readonly<Record<string, () => [Sculpt, Sculpt | null]>> = {
  rocket, tower, puff, cloud, firA: () => fir(2.6, '#3f7a4c', '#2c5c40'), firB: () => fir(2, '#5a8a48', '#3c6a3c'),
  ...Object.fromEntries([0, 1, 2, 3, 4].map((k) => [`car${k}`, () => car(k)])),
  ...Object.fromEntries(FANS.flatMap(([shirt, hair], k) => [[`fan${k}`, () => fan(shirt, hair, false)], [`wave${k}`, () => fan(shirt, hair, true)]])),
};
const NEEDS: Readonly<Record<Shot, readonly string[]>> = {
  pad: ['rocket', 'tower', 'puff', ...FANS.flatMap((_, k) => [`fan${k}`, `wave${k}`])], climb: ['rocket', 'puff', 'cloud'], space: [], tape: ['firA', 'firB'], depart: ['tower', 'puff', 'cloud', 'car0', 'car1', 'car2', 'car3', 'car4', ...FANS.flatMap((_, k) => [`fan${k}`, `wave${k}`])], crew: ['car0', 'car1', 'car2', 'car3', 'car4'], rescue: ['car0', 'car1', 'car2', 'car3', 'car4'],
};
const shapes = new Map<string, THREE.BufferGeometry[]>();
function shapeOf(name: string): THREE.BufferGeometry[] {
  let list = shapes.get(name);
  if (!list) {
    const [body, lit] = MODELS[name]!(), base = body.done(), whole = lit ? mergeGeometries([base, lit.done()]) : base, made = stackBlocks(whole, base.getAttribute('position').count, false);
    shapes.set(name, list = [made.body, made.lit].filter((one) => !!one));
  }
  return list;
}

/** 시작 장면을 쌓는 도트로 찍는 작은 무대. 장면마다의 모습은 시각만으로 정해진다. */
export class Cinema {
  public readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  private readonly sun = new THREE.DirectionalLight('#ffe2b8', 2.6);
  private readonly air = new THREE.HemisphereLight('#cfe0f0', '#6a5648', 1.5);
  private readonly paper = document.createElement('canvas');
  private readonly sky: THREE.CanvasTexture;
  private readonly paint: THREE.MeshLambertMaterial;
  private readonly things = new Map<string, THREE.Group>();
  private readonly dull = this.cubes(420, new THREE.MeshLambertMaterial());
  private readonly glow = this.cubes(260, new THREE.MeshBasicMaterial({ fog: false }));
  private readonly land = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshLambertMaterial());
  /** 연기와 구름. 처음 쓸 때 만든다. */
  private readonly mists = new Map<string, THREE.InstancedMesh>();
  /** 손전등이 닿지 않는 어둠. */
  private readonly dark = new THREE.Fog('#020504', 2.5, 13);
  private used = { dull: 0, glow: 0 };

  /** 3D를 쓸 수 없으면 null. 그때는 자막만 나온다. */
  public static open(): Cinema | null { try { return new Cinema(); } catch { return null; } }

  private constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: false });
    this.canvas = this.renderer.domElement;
    this.paper.width = 192; this.paper.height = 108;
    this.sky = new THREE.CanvasTexture(this.paper); this.sky.magFilter = this.sky.minFilter = THREE.NearestFilter; this.sky.generateMipmaps = false; this.sky.colorSpace = THREE.SRGBColorSpace;
    this.paint = new THREE.MeshLambertMaterial({ map: blockSheet });
    this.paint.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (1. - step(.5, texture2D(map, vMapUv).a));'); };
    this.land.rotation.x = -Math.PI / 2;
    this.scene.background = this.sky;
    this.scene.add(this.sun, this.sun.target, this.air, this.dull, this.glow, this.land);
  }

  private cubes(count: number, material: THREE.Material): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, count);
    mesh.frustumCulled = false; mesh.setColorAt(0, new THREE.Color());
    return mesh;
  }

  /** 앞으로 쓸 모양을 하나씩 미리 만든다. 다 만들었으면 false. */
  public static warm(shots: readonly Shot[]): boolean {
    const next = shots.flatMap((shot) => NEEDS[shot]).find((name) => !shapes.has(name));
    if (next) shapeOf(next);
    return !!next;
  }

  private thing(name: string, slot = 0): THREE.Group {
    const key = `${name}:${slot}`;
    let group = this.things.get(key);
    if (!group) { group = new THREE.Group(); for (const shape of shapeOf(name)) group.add(new THREE.Mesh(shape, this.paint)); this.things.set(key, group); this.scene.add(group); }
    group.visible = true;
    return group;
  }

  private readonly spot = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private cube(kind: 'dull' | 'glow', x: number, y: number, z: number, size: number, color: string, turn = 0, long = 1): void {
    const mesh = this[kind], k = this.used[kind];
    if (k >= mesh.instanceMatrix.count || size <= 0.01) return;
    this.used[kind]++;
    this.spot.position.set(x, y, z); this.spot.rotation.set(turn, turn * 1.3, turn * 0.7); this.spot.scale.set(size * long, size, size); this.spot.updateMatrix();
    mesh.setMatrixAt(k, this.spot.matrix); mesh.setColorAt(k, this.tint.set(color));
  }

  /** 연기(`puff`)나 구름(`cloud`) 한 뭉치. */
  private mist(kind: 'puff' | 'cloud', x: number, y: number, z: number, size: number, color: string, turn = 0): void {
    let mesh = this.mists.get(kind);
    if (!mesh) { mesh = new THREE.InstancedMesh(shapeOf(kind)[0]!, this.paint, 320); mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, this.tint); this.mists.set(kind, mesh); this.scene.add(mesh); }
    if (mesh.count >= 320 || size <= 0.02) return;
    this.spot.position.set(x, y, z); this.spot.rotation.set(0, turn, 0); this.spot.scale.setScalar(size); this.spot.updateMatrix();
    mesh.setMatrixAt(mesh.count, this.spot.matrix); mesh.setColorAt(mesh.count, this.tint.set(color)); mesh.count++;
  }

  /** 도트가 보이는 하늘: 위에서 아래로 색이 단으로 나뉘고 사이가 성기게 섞인다. */
  private heavens(tones: readonly string[], stars: number, drift = 0): CanvasRenderingContext2D {
    const g = this.paper.getContext('2d')!, { width: w, height: h } = this.paper, last = tones.length - 1;
    for (let y = 0; y < h; y++) {
      const at = (y / h) * last, k = Math.min(last, Math.floor(at + 0.5)), near = at + 0.5 - Math.floor(at + 0.5);
      g.fillStyle = tones[k]!; g.fillRect(0, y, w, 1);
      if (k > 0 && near < 0.3) { g.fillStyle = tones[k - 1]!; for (let x = y % 2; x < w; x += near < 0.12 ? 2 : 4) g.fillRect(x, y, 1, 1); }
    }
    for (let k = 0; k < stars; k++) { g.fillStyle = k % 5 ? '#aebfd4' : '#fff4d8'; g.fillRect(Math.floor((((hash(k, 1, 301) + drift * (0.4 + hash(k, 3, 301))) % 1) + 1) % 1 * w), Math.floor(hash(k, 2, 301) * h), 1, 1); }
    return g;
  }
  private planet(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    for (let j = Math.floor(-r); j <= r; j++) for (let i = Math.floor(-r); i <= r; i++) {
      const far = Math.hypot(i, j) / r; if (far > 1) continue;
      const land = Math.sin(i * 0.19 + Math.sin(j * 0.13) * 2) + Math.sin(j * 0.23 + i * 0.07), light = (-i * 0.5 - j * 0.6) / r - far * 0.25 + (hash(i, j, 302) - 0.5) * 0.12;
      g.fillStyle = light > 0.05 ? (land > 0.35 ? '#6fae7a' : '#4a94ae') : light > -0.4 ? (land > 0.35 ? '#3c6f5e' : '#2c5f7c') : '#142c40';
      g.fillRect(Math.round(x + i), Math.round(y + j), 1, 1);
    }
    g.fillStyle = '#ffb45a'; for (let k = 0; k < 3; k++) g.fillRect(Math.round(x + r * (0.35 + k * 0.08)), Math.round(y + r * (0.3 + (k % 2) * 0.1)), 1, 1);
  }

  /** `t`는 장면이 시작된 뒤의 초. `steady`면 화면을 흔들지 않는다. */
  public draw(shot: Shot, t: number, wide: number, high: number, steady: boolean): void {
    const rows = isOld(shot) ? OLD_ROWS : ROWS, w = Math.max(2, Math.round(rows * (wide / Math.max(1, high))));
    if (this.canvas.width !== w || this.canvas.height !== rows) { this.renderer.setSize(w, rows, false); this.camera.aspect = w / rows; this.camera.updateProjectionMatrix(); }
    for (const group of this.things.values()) group.visible = false;
    this.land.visible = false; this.used.dull = this.used.glow = 0; for (const mesh of this.mists.values()) mesh.count = 0; this.camera.up.copy(UP); this.scene.fog = shot === 'tape' ? this.dark : null;
    this[shot](t, steady);
    for (const kind of ['dull', 'glow'] as const) { const mesh = this[kind]; mesh.count = this.used[kind]; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
    for (const mesh of this.mists.values()) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
    this.sky.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
  private look(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 36): void { if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); } this.camera.position.set(x, y, z); this.camera.lookAt(tx, ty, tz); }
  private light(sun: string, power: number, from: readonly [number, number, number], air: number): void { this.sun.color.set(sun); this.sun.intensity = power; this.sun.position.set(...from); this.air.intensity = air; }

  /** 로켓의 불꽃. */
  private fire(x: number, y: number, power: number, t: number): void {
    for (let k = 0; k < 34; k++) { const f = (hash(k, 1, 311) + t * 5) % 1; this.cube('glow', x + (hash(k, 2, 311) - 0.5) * 0.7 * (1 - f * 0.4), y - f * 1.9 * power, (hash(k, 3, 311) - 0.5) * 0.7 * (1 - f * 0.4), (0.34 - f * 0.22) * power, f < 0.25 ? '#fff6d0' : f < 0.6 ? '#ffc04a' : '#ff7a2c', k); }
  }

  private pad(t: number, steady: boolean): void {
    this.heavens(['#4a5f86', '#7a7f9c', '#c99a86', '#f0c08a', '#f6d6a0'], 0);
    this.light('#ffd9a0', 2.8, [6, 5, 7], 1.5);
    const up = Math.max(0, t - 2.2), y = 0.64 + up * up * 0.62, on = clamp01((t - 1) / 0.6);
    this.land.visible = true; this.land.position.set(0, 0, 0); (this.land.material as THREE.MeshLambertMaterial).color.set('#8a8468');
    this.thing('tower').position.set(0, 0, 0); this.thing('rocket').position.set(0.1, y, 0);
    if (on > 0) this.fire(0.1, y + 0.2, on, t);
    // 밑에서 뭉게뭉게 번지는 연기와, 떠오른 길에 남는 연기.
    for (let k = 0; k < 230; k++) {
      const born = 1 + k * 0.022, age = t - born; if (age < 0) break;
      const a = hash(k, 1, 312) * 6.28, r = 0.8 + Math.sqrt(age) * (1.4 + hash(k, 2, 312) * 1.8), size = Math.min(1.25, 0.3 + age * 0.45) * (0.7 + hash(k, 4, 312) * 0.5);
      this.mist('puff', Math.cos(a) * r, 0.2 + hash(k, 3, 312) * (0.4 + age * 0.5), Math.sin(a) * r * 0.7 - 0.4, size * 1.35, k % 3 ? '#fff2e2' : '#e6d2c0', k);
    }
    for (let k = 0; k < 60; k++) { const at = k * 0.22; if (at > y - 1.2) break; this.mist('puff', 0.1 + (hash(k, 5, 312) - 0.5) * 0.6, at + 0.6, 0, 0.8 + hash(k, 6, 312) * 0.6, k % 2 ? '#fff4e4' : '#ecdac6', k); }
    // 울타리 앞에 모인 사람들. 떠오르자 손을 흔든다.
    for (let k = 0; k < 13; k++) {
      const tone = k % 5, wave = up > 0.2 + hash(k, 1, 313) * 0.9, hop = wave ? Math.abs(Math.sin(t * 7 + k * 1.7)) * 0.09 : 0, one = this.thing(`${wave ? 'wave' : 'fan'}${tone}`, k);
      one.position.set(-5.4 + k * 0.9 + (hash(k, 2, 313) - 0.5) * 0.3, hop, 7.6 + (k % 3) * 0.45); one.rotation.y = Math.sin(t * 5 + k) * (wave ? 0.12 : 0.03);
    }
    for (let k = 0; k < 30; k++) this.cube('dull', -7 + k * 0.5, 0.42, 6.9, 0.09, '#5a5148', 0, 5.6);
    const jar = steady ? 0 : on * 0.03;
    this.look(-1.6 + Math.sin(t * 41) * jar, 1.35 + Math.sin(t * 53) * jar, 14.2 - t * 0.12, 0, 2.5 + Math.min(3.4, up * up * 0.34), 0, 34);
  }

  private climb(t: number, steady: boolean): void {
    const high = ease(t / 3.8), mix = (a: string, b: string): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), high).getHexString()}`;
    const g = this.heavens([mix('#3f6f9f', '#050913'), mix('#5f93b8', '#0a1424'), mix('#8fb8cc', '#14304c'), mix('#c4d8d8', '#3f7f9f')], Math.round(high * 90));
    // 멀어지는 땅의 둥근 가장자리.
    g.fillStyle = mix('#c4d8d8', '#9fd8e4'); g.beginPath(); g.ellipse(96, 260 - high * 40, 210, 130 + high * 6, 0, 0, 7); g.fill();
    g.fillStyle = mix('#8fae8a', '#3f7058'); g.beginPath(); g.ellipse(96, 263 - high * 40, 210, 130 + high * 6, 0, 0, 7); g.fill();
    this.light('#fff0d0', 3, [5, 4, 7], 1.4 - high * 0.6);
    const ship = this.thing('rocket'); ship.position.set(0, -1.6 + high * 0.8, 0); ship.rotation.set(0, t * 0.25, -0.16);
    this.fire(-0.25, -1.5 + high * 0.8, 1.1, t);
    for (let k = 0; k < 60; k++) { const f = (k / 60 + t * 0.55) % 1; this.mist('puff', -0.4 - f * 1.4 + (hash(k, 1, 314) - 0.5) * f * 1.8, -2.6 - f * 7, (hash(k, 2, 314) - 0.5) * f * 2, 0.4 + f * 1.4, k % 2 ? '#ffffff' : '#ded8d4', k); }
    // 아래로 스쳐 가는 구름.
    for (let k = 0; k < 26; k++) { const f = (hash(k, 3, 314) + t * 0.42) % 1; this.mist('cloud', (hash(k, 4, 314) - 0.5) * 26, 9 - f * 20, -5 - hash(k, 5, 314) * 4, (2.2 + hash(k, 6, 314) * 2) * (1 - high), '#ffffff', 0); }
    const jar = steady ? 0 : 0.03 * (1 - high);
    this.look(Math.sin(t * 43) * jar, 0.4 + Math.sin(t * 57) * jar, 12 + high * 6, 0, 0.4, 0, 36);
  }

  private space(t: number): void { this.planet(this.heavens(['#04070f', '#070d1a', '#0a1322'], 110, t * 0.004), 96, 62, 34); this.look(0, 0, 10, 0, 0, 0); }

  /** 첫 개척단이 마지막으로 찍은 영상: 손전등 하나로 밤 숲을 비추며 뒷걸음친다. 어둠 속의 눈이 셋, 하나, 셋 켜지면 달아나다가, 뒤돌아본 순간 덮친다. */
  private tape(t: number, steady: boolean): void {
    this.heavens(['#010302', '#030806', '#050c09'], 0);
    this.land.visible = true; this.land.position.set(0, 0, 0); (this.land.material as THREE.MeshLambertMaterial).color.set('#5c6a58');
    for (let k = 0; k < 34; k++) { const side = k % 2 ? 1 : -1, fir = this.thing(k % 3 ? 'firA' : 'firB', k), z = -2 - (k >> 1) * 0.95; fir.position.set(side * (2.7 + hash(k, 1, 321) * 4.8), 0, z); fir.rotation.y = k; fir.scale.setScalar(1.1 + hash(k, 2, 321) * 0.7); }
    const rush = ease((t - 5.1) / 0.95), flee = ease((t - 2.2) / 0.5), jar = steady ? 0 : 0.03 + flee * 0.07 + rush * 0.12, pan = Math.sin(t * (steady ? 0.5 : 0.9) - 0.4) * 1.5 * (1 - rush), x = Math.sin(t * 13) * jar, y = 1.25 + Math.abs(Math.sin(t * 13)) * jar * 1.6;
    // 눈 한 쌍씩. 두드리는 소리(`CrashSounds.tape`)에 맞춰 셋, 하나, 셋.
    for (const [k, [ex, ey, ez, at]] of ([[-1.5, 0.7, -5.4, 3.3], [-0.95, 1.35, -7, 3.48], [-2, 1.5, -6.4, 3.66], [0.1, 1.1, -8, 4.1], [1.5, 0.75, -5.6, 4.54], [2.1, 1.45, -6.6, 4.72], [1, 1.6, -7.4, 4.9]] as const).entries()) {
      if (t < at || (!steady && (t * 1.3 + k * 0.37) % 2.1 < 0.09)) continue;
      const near = k === 3 ? rush : rush * 0.62, px = ex * (1 - near * 0.8), py = ey + (1.2 - ey) * near, pz = ez + (-1.1 - ez) * near, wide = 0.13 + (k === 3 ? rush * 0.08 : 0);
      for (const side of [-1, 1]) this.cube('glow', px + side * wide, py, pz, 0.1 + (k === 3 ? rush * 0.03 : 0), '#f4fff0');
    }
    this.light('#ffffff', 3.4, [x * 4, y + 1.4, 5], 0.05);
    this.look(x, y, 3 + t * 0.12, pan, 1.1, -6, 46);
  }

  /** 오늘의 뉴스: 사람들이 손을 흔드는 가운데 구조선이 떠오른다. */
  private depart(t: number, steady: boolean): void {
    this.heavens(['#3f86b8', '#6fb0cf', '#a9d4dc', '#f2dfb4', '#f8cf94'], 0);
    this.light('#fff0cf', 3.1, [6, 7, 8], 1.7);
    this.land.visible = true; this.land.position.set(0, 0, 0); (this.land.material as THREE.MeshLambertMaterial).color.set('#7fa267');
    const up = Math.max(0, t - 1.9), on = clamp01((t - 0.9) / 0.6), pitch = Math.min(0.3, up * 0.075), cx = up * up * 0.34, cy = 1.35 + up * up * 0.2;
    this.thing('tower').position.set(-7.6, 0, -3.4);
    for (let k = 0; k < 5; k++) { const one = this.thing(`car${k}`), off = (k - 2) * 2.32; one.position.set(cx + off * Math.cos(pitch), cy + off * Math.sin(pitch), 0); one.rotation.set(0, 0, pitch); }
    // 배를 받치던 받침대.
    for (let k = 0; k < 6; k++) this.cube('dull', -5.8 + k * 2.32, 0.3, 0, 0.6, k % 2 ? '#8b7a66' : '#a08a70', 0, 0.6);
    const tail = { x: cx - 6.3 * Math.cos(pitch), y: cy - 6.3 * Math.sin(pitch) - 0.1 };
    for (let k = 0; k < 46 && on > 0; k++) { const f = (hash(k, 1, 322) + t * 2.6) % 1, r = f * 2.8 * on; this.cube('glow', tail.x - r * Math.cos(pitch), tail.y - r * Math.sin(pitch) + (hash(k, 2, 322) - 0.5) * 0.4, (hash(k, 3, 322) - 0.5) * 0.8, (0.32 - f * 0.24) * on, f < 0.25 ? '#fff6d0' : f < 0.6 ? '#ffc04a' : '#ff7a2c', k); }
    for (let k = 0; k < 150; k++) {
      const age = t - 1 - k * 0.026; if (age < 0) break;
      this.mist('puff', -6 + (hash(k, 4, 322) - 0.72) * (2.4 + age * 2.6), 0.2 + hash(k, 5, 322) * (0.4 + age * 0.45), (hash(k, 6, 322) - 0.6) * (1.6 + age), Math.min(1.3, 0.35 + age * 0.42), k % 3 ? '#fffaf2' : '#e2dcd6', k);
    }
    for (let k = 0; k < 7; k++) this.mist('cloud', -11 + k * 3.8 + t * 0.1, 6.4 + hash(k, 7, 322) * 2.6, -9, 1.2 + hash(k, 8, 322), '#ffffff', 0);
    for (let k = 0; k < 17; k++) {
      const wave = t > 0.5 + hash(k, 1, 323) * 1.6, one = this.thing(`${wave ? 'wave' : 'fan'}${k % 5}`, k);
      one.position.set(-7 + k * 0.88 + (hash(k, 2, 323) - 0.5) * 0.3, wave ? Math.abs(Math.sin(t * 7 + k * 1.7)) * 0.1 : 0, 8.4 + (k % 3) * 0.45); one.rotation.y = Math.sin(t * 5 + k) * (wave ? 0.12 : 0.03);
    }
    const jar = steady ? 0 : on * 0.02;
    this.look(-0.6 + Math.sin(t * 41) * jar, 1.7 + Math.sin(t * 53) * jar, 17.6, cx * 0.35, 2.5 + Math.min(1.8, up * up * 0.1), 0, 34);
  }

  /** 별로 향하는 구조선. 앞에는 구조대의 얼굴이 뜬다. */
  private crew(t: number): void { this.rescue(t); this.look(-1.6, -0.6, 13.5, -0.4, -0.1, 0, 36); }

  private rescue(t: number): void {
    this.planet(this.heavens(['#04070f', '#060c18', '#0c1a2c'], 130, -t * 0.012), 140, 46, 27 + t * 1.1);
    this.light('#ffe6c0', 3, [7, 6, 6], 0.55);
    for (let k = 0; k < 5; k++) { const one = this.thing(`car${k}`); one.position.set(-7.6 + k * 2.32 + t * 0.55, -2.1 + k * 0.42 + t * 0.1, -k * 0.7); one.rotation.set(0.12, 0.29, 0.18); }
    for (let k = 0; k < 40; k++) { const f = (hash(k, 1, 315) + t * 1.4) % 1; this.cube('glow', -9.2 + t * 0.55 - f * 2.6, -2.45 + t * 0.1 - f * 0.46 + (hash(k, 2, 315) - 0.5) * 0.3, (hash(k, 3, 315) - 0.5) * 0.7 + f * 0.7, 0.24 * (1 - f), f < 0.3 ? '#fff2c0' : '#ff9a4c', k); }
    this.look(0, 0.2, 15, 0.4, -0.2, 0, 36);
  }

  public dispose(): void {
    for (const mesh of [this.dull, this.glow, ...this.mists.values()]) mesh.dispose();
    this.sky.dispose(); this.paint.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.canvas.remove();
  }
}
