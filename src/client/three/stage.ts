import type { Container } from 'pixi.js';
import * as THREE from 'three';
import { DODAM, TileObjectType as O, dodamRoom, isCrashLayout, type GameSimulation, type TileCoord } from '../../core';
import { landscape, useLandscape } from '../render/landscape';
import { ContactMap, type Spot } from './contact';
import { blockSheet } from './blocks';
import { warmBeasts } from './beasts';
import { Figures } from './figures';
import { CabinView } from './cabinView';
import { CabinTear } from './cabinTear';
import { Fires, type Fire, type Halo } from './fires';
import { Finish } from './finish';
import { LampMap, type Lamp } from './lamps';
import { shuttleModel } from './models';
import { Scatter, cragHeight, isCrag, isTree, plant, shades, type Planted } from './scatter';
import { RISEN, TILT, shared, solid } from './shade';
import { Structures, isStructure, type Workings } from './structures';
import { CHUNK, Ground, buildGround, water, type GroundPiece } from './terrain';

/** 화면 한 장을 그리는 데 필요한 것. 자리는 타일. */
export interface View {
  readonly x: number; readonly y: number;
  /** 타일 한 칸이 화면에서 차지하는 픽셀(CSS). */
  readonly unit: number;
  readonly width: number; readonly height: number;
  readonly shakeX: number; readonly shakeY: number;
}
export interface Sky { readonly time: number; readonly night: number; readonly golden: number; readonly gray: number; readonly dark: boolean; /** 0~1. 불빛 밖을 얼마나 더 어둡게 할지. */ readonly gloom?: number; /** 구조선 객실 안의 밝기. 해와 구름이 없다. */ readonly cabin?: number; /** 창밖이 흐르는 빠르기와 떨어지는 정도(0~1). */ readonly speed?: number; readonly fall?: number; /** 객실이 뜯겨 나가기 시작한 뒤 흐른 시간(초)과 화면이 기운 정도. */ readonly tear?: number; readonly roll?: number }
export type Detail = 'low' | 'medium' | 'high';

interface Piece { readonly x: number; readonly y: number; ground: GroundPiece; planted: Planted; /** 칸마다 마지막으로 본 물건과 땅. */ readonly was: Uint8Array }
interface Job { readonly key: string; readonly work: Generator<void, void> }
/** 화면 위아래로 기울어 보이는 비율. 높이 1칸은 땅의 몇 칸을 가리는지. */
export const SLOPE = RISEN / TILT;
const FAR = 130, MAX_RADIUS = 46;
const C = (tone: string): THREE.Color => new THREE.Color(tone);
const DAY = { sun: C('#ffd693'), sky: C('#a9cfe0'), low: C('#a8935c'), back: C('#173a3a') }, DUSK = C('#ff9d55'), NIGHT = { sun: C('#6f9cff'), sky: C('#3d5fa8'), low: C('#2a2a55'), back: C('#0a1430') };

/** 게임의 3D 화면. 시점은 고정이고, 규칙과 자세는 모르며 받은 대로 그린다. */
export class Stage {
  public readonly canvas: HTMLCanvasElement;
  public ground!: Ground;
  public structures!: Structures;
  public lampScale = 1;
  /** 함선이 접히기 시작할 때, 그리고 건물이 새로 섰을 때. */
  public onFold: (() => void) | null = null;
  public onRaise: ((x: number, y: number, object: O) => void) | null = null;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly finish: Finish;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, FAR);
  private readonly scene = new THREE.Scene();
  private readonly scatter = new Scatter();
  private readonly figures = new Figures();
  private readonly lamps = new LampMap();
  private readonly contact = new ContactMap();
  /** 심은 것이 바뀐 횟수. 그늘 그림을 다시 그릴 때를 안다. */
  private grown = 0;
  /** 그림자 그림이 덮는 반지름. 보이는 만큼만 덮어야 또렷하다. */
  private reach = 0;
  private readonly sun = new THREE.DirectionalLight('#fff', 3);
  private readonly sky = new THREE.HemisphereLight('#fff', '#fff', 1);
  private readonly pieces = new Map<string, Piece>();
  /** 다시 만들 조각. 참이면 땅까지, 거짓이면 심은 것만. */
  private readonly stale = new Map<string, boolean>();
  private readonly fires = new Fires();
  /** 구조선에서만 있는 창밖과 문. */
  private cabin: CabinView | null = null;
  /** 뜯겨 나가는 객실. */
  private torn: CabinTear | null = null;
  public onDoor: ((x: number, open: boolean) => void) | null = null;
  private readonly glow: Lamp[] = [];
  private readonly flames: Fire[] = [];
  private readonly halos: Halo[] = [];
  /** 터지거나 번쩍인 빛. 잠깐 둘레를 밝히고 사그라든다. */
  private readonly flashes: { readonly lamp: Lamp; readonly life: number; age: number }[] = [];
  private readonly puffs: { readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>; readonly drift: number; age: number }[] = [];
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private sim!: GameSimulation;
  private layer = 0;
  private workings!: Workings;
  private stopWatching: (() => void) | null = null;
  private job: Job | null = null;
  private refill = false;
  /** 로딩 화면이 덮고 있는 동안에는 한 장면에 더 많이 만든다. */
  public hurry = false;
  private radius = 26;
  private eyeHeight = 0;
  private smoke = 0;
  private detail: Detail | null = null;
  private size = '';
  private focus = { x: 0, y: 0 };

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    Object.assign(this.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
    container.appendChild(this.canvas);
    this.finish = new Finish(this.renderer);
    warmBeasts();
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { near: 1, far: FAR });
    this.scene.background = new THREE.Color();
    this.scene.add(this.sun, this.sun.target, this.sky, this.scatter.group, this.figures.group, this.fires.group);
  }

  /** 다른 월드나 다른 층으로 바꾼다. */
  public bind(sim: GameSimulation, workings: Workings): void {
    this.stopWatching?.();
    this.sim = sim; this.workings = workings;
    useLandscape(sim.world);
    this.enter(sim.player.layer);
    this.stopWatching = sim.world.onTileChanged(({ coord: at, newTile }) => {
      this.layPad(); this.layYard();
      const piece = at.layer === this.layer && this.pieces.get(this.keyOf(at.x, at.y));
      if (!piece) return;
      const slot = ((at.y - piece.y * CHUNK) * CHUNK + at.x - piece.x * CHUNK) * 2, old = piece.was[slot] as O, soil = piece.was[slot + 1], now = newTile.object;
      piece.was[slot] = now; piece.was[slot + 1] = newTile.ground;
      const crash = now === O.Core && (old === O.ShipWreck || old === O.SurveyedWreck) && isCrashLayout(sim.world.generator.layout);
      if (crash) { this.structures.fold(at.x, at.y); this.onFold?.(); }
      else if (isStructure(old) && !isStructure(now)) this.structures.collapse(at.x, at.y);
      if (isStructure(now)) { this.structures.sync(at, old !== now, crash ? 1.5 : 0); if (old !== now && !crash) this.onRaise?.(at.x, at.y, now); }
      const land = soil !== newTile.ground || this.ground.flow(at.x + 0.5, at.y + 0.5) > -1.6;
      if (!land && old === now) return;
      // 바위의 높이는 두 칸 옆까지 살펴 정한다.
      const near = isCrag(old) || isCrag(now) ? 2 : land ? 1 : 0;
      for (const j of [-near, near]) for (const i of [-near, near]) { const key = this.keyOf(at.x + i, at.y + j); if (this.pieces.has(key)) this.stale.set(key, land || (this.stale.get(key) ?? false)); }
    });
  }
  /** 관제실이 나타나면 그 둘레의 땅을 평평하게 다시 만든다. */
  /** 코어가 켜지거나 사라지면 마당이 덮는 조각을 다시 만든다. */
  private layYard(): void {
    const core = this.layer === 0 ? this.sim.coreCoord : null, was = this.ground.yard;
    if (core?.x === was?.x && core?.y === was?.y) return;
    this.ground.yard = core && { x: core.x, y: core.y };
    this.quit();
    for (const at of [was, core]) if (at) for (const j of [-7, 0, 7]) for (const i of [-7, 0, 7]) { const key = this.keyOf(at.x + i, at.y + j); if (this.pieces.has(key)) this.stale.set(key, true); }
  }

  private layPad(): void {
    const d = this.layer === 0 ? this.sim.nights?.dodam : undefined, was = this.ground.pad, now = d && d.step >= DODAM.TRACES ? d : null;
    if (now?.x === was?.x && now?.y === was?.y) return;
    this.ground.pad = now && { x: now.x, y: now.y };
    // 만들던 조각은 절반이 옛 땅이므로 처음부터 다시 만든다.
    this.quit();
    for (const at of [was, now]) if (at) {
      for (const j of [-9, 0, 9]) for (const i of [-9, 0, 9]) { const key = this.keyOf(at.x + i, at.y + j); if (this.pieces.has(key)) this.stale.set(key, true); }
      for (const { dx, dy, wall } of dodamRoom()) if (wall) this.structures.sync({ x: at.x + dx, y: at.y + dy, layer: 0 }, false, 0);
    }
  }
  private keyOf(x: number, y: number): string { return `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`; }

  private enter(layer: number): void {
    for (const p of this.pieces.values()) this.drop(p);
    this.pieces.clear(); this.stale.clear(); this.job = null; this.refill = true; this.layer = layer;
    if (this.structures) this.scene.remove(this.structures.group);
    this.ground = new Ground(this.sim.world, landscape(), layer);
    const d = layer === 0 ? this.sim.nights?.dodam : undefined;
    if (d && d.step >= DODAM.TRACES) this.ground.pad = { x: d.x, y: d.y };
    const core = layer === 0 ? this.sim.coreCoord : null;
    if (core) this.ground.yard = { x: core.x, y: core.y };
    if (this.cabin) this.scene.remove(this.cabin.group);
    this.cabin = null;
    if (this.torn) { this.scene.remove(this.torn.group); this.torn.dispose(); this.torn = null; }
    this.scatter.group.visible = true;
    this.structures = new Structures(this.sim, this.ground, this.workings);
    this.scene.add(this.structures.group);
    this.focus = { x: this.sim.player.x, y: this.sim.player.y };
    this.eyeHeight = this.ground.step(this.focus.x, this.focus.y);
    // 처음 보이는 땅은 한 번에 만들어 빈 화면이 스치지 않게 한다. 로딩 화면이 가리고 있으면 나눠 만든다.
    this.structures.hurry = this.hurry;
    this.tend(this.hurry ? 40 : 900);
  }
  private drop(p: Piece): void { this.scene.remove(p.ground.land); if (p.ground.river) this.scene.remove(p.ground.river); p.ground.dispose(); }

  /** 만들던 조각을 그만둔다. 바뀐 땅을 다시 만들던 것이면 잊지 않고 나중에 다시 만든다. */
  private quit(): void {
    if (this.job && this.pieces.has(this.job.key)) this.stale.set(this.job.key, true);
    this.job = null;
  }

  private *make(x: number, y: number): Generator<void, void> {
    const key = `${x},${y}`, old = this.pieces.get(key), land = this.stale.get(key) ?? true, { world } = this.sim, { ground } = this;
    this.stale.delete(key);
    const built = !old || land ? yield* buildGround(world, ground, x, y) : old.ground, planted = yield* plant(world, ground, x, y);
    if (old && built !== old.ground) this.drop(old);
    if (!old || built !== old.ground) { this.scene.add(built.land); if (built.river) this.scene.add(built.river); }
    const was = new Uint8Array(CHUNK * CHUNK * 2);
    for (let k = 0; k < CHUNK * CHUNK; k++) { const at = { x: x * CHUNK + k % CHUNK, y: y * CHUNK + Math.floor(k / CHUNK), layer: this.layer }; if (world.isInBounds(at)) { const tile = world.getTile(at); was[k * 2] = tile.object; was[k * 2 + 1] = tile.ground; } }
    this.pieces.set(key, { x, y, ground: built, planted, was }); this.refill = true;
    if (!old) for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) { const at = { x: x * CHUNK + i, y: y * CHUNK + j, layer: this.layer }; if (world.isInBounds(at) && isStructure(world.getTile(at).object)) this.structures.sync(at); }
  }

  /** 아직 없거나 바뀐 조각을 가까운 것부터 `budget`밀리초만큼 만든다. */
  private tend(budget: number): void {
    const end = performance.now() + budget, { x: fx, y: fy } = this.focus, room = this.radius + 5, cx = Math.floor(fx / CHUNK), cy = Math.floor(fy / CHUNK), far = Math.ceil(room / CHUNK);
    for (const [key, p] of this.pieces) if (Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)) > far + 1) { this.drop(p); this.pieces.delete(key); this.stale.delete(key); this.structures.forget(p.x * CHUNK, p.y * CHUNK, CHUNK); this.refill = true; }
    let done = false;
    while (performance.now() < end) {
      if (!this.job) {
        let best = room;
        for (let y = cy - far; y <= cy + far; y++) for (let x = cx - far; x <= cx + far; x++) {
          const key = `${x},${y}`, known = this.pieces.has(key);
          if (known && !this.stale.has(key)) continue;
          const gap = Math.hypot(Math.max(0, x * CHUNK - fx, fx - (x + 1) * CHUNK), Math.max(0, y * CHUNK - fy, fy - (y + 1) * CHUNK));
          if (gap < best) { best = gap; this.job = { key, work: this.make(x, y) }; }
        }
        if (!this.job) { done = true; break; }
      }
      if (this.job.work.next().done) this.job = null;
    }
    if (this.refill && (done || budget < 100 || !this.job)) { this.scatter.fill([...this.pieces.values()].map((p) => p.planted.props)); this.refill = false; this.grown++; }
  }

  /** 화면에 보일 땅과 건물이 얼마나 만들어졌는지(0~1). */
  public get readiness(): number {
    const { x: fx, y: fy } = this.focus, room = this.radius + 5, cx = Math.floor(fx / CHUNK), cy = Math.floor(fy / CHUNK), far = Math.ceil(room / CHUNK);
    let all = 0, made = 0;
    for (let y = cy - far; y <= cy + far; y++) for (let x = cx - far; x <= cx + far; x++) {
      if (Math.hypot(Math.max(0, x * CHUNK - fx, fx - (x + 1) * CHUNK), Math.max(0, y * CHUNK - fy, fy - (y + 1) * CHUNK)) >= room) continue;
      all++; if (this.pieces.has(`${x},${y}`)) made++;
    }
    const left = this.structures.left;
    return made < all ? made / all * 0.8 : left ? 0.8 + 0.2 / (1 + left) : 1;
  }

  private setDetail(detail: Detail): void {
    if (detail === this.detail) return;
    this.detail = detail; this.size = '';
    const map = detail === 'high' ? 2048 : 1024;
    this.sun.castShadow = detail !== 'low';
    if (this.sun.shadow.mapSize.x !== map) { this.sun.shadow.mapSize.set(map, map); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.finish.blur = detail === 'high'; this.finish.dots = detail === 'low' ? 3e5 : 5e5;
  }

  /** 카메라를 도트에 맞춰 세운다. 남은 소수는 마지막에 그림을 밀어 메운다. */
  private aim(view: View): THREE.Vector2 {
    const { camera, finish } = this, ratio = Math.min((window.devicePixelRatio || 1) * Math.min(1, window.visualViewport?.scale ?? 1), 2.5), size = `${view.width}x${view.height}@${ratio}`;
    if (size !== this.size) { this.size = size; this.renderer.setPixelRatio(ratio); this.renderer.setSize(view.width, view.height, false); finish.resize(view.width, view.height); }
    // 그림 한 장의 도트는 화면보다 조금 넓을 수 있어, 도트의 크기를 기준으로 잡는다.
    const unit = finish.texel / this.renderer.getPixelRatio() / view.unit, w = finish.width * unit / 2, h = finish.height * unit / 2;
    Object.assign(camera, { left: -w, right: w, top: h, bottom: -h }); camera.updateProjectionMatrix();
    this.radius = Math.min(MAX_RADIUS, Math.hypot(view.width / view.unit / 2, view.height / view.unit / 2 / TILT) + 3);
    const x = view.x - view.shakeX / view.unit, z = view.y - view.shakeY / view.unit / TILT, back = new THREE.Vector3(0, TILT, RISEN), up = new THREE.Vector3(0, RISEN, -TILT);
    const eye = new THREE.Vector3(x, this.eyeHeight, z), a = x / unit, b = eye.dot(up) / unit, base = up.clone().multiplyScalar(Math.round(b) * unit).addScaledVector(back, eye.dot(back)); base.x = Math.round(a) * unit;
    camera.position.copy(base).addScaledVector(back, 55); camera.up.copy(up); camera.lookAt(base); camera.updateMatrixWorld();
    return new THREE.Vector2(a - Math.round(a), b - Math.round(b));
  }

  private light(sky: Sky, view: View): number {
    const { sun, scene } = this, turn = -0.95 + (sky.time - 0.5) * 0.7, night = sky.night, mix = (to: THREE.Color, a: THREE.Color, b: THREE.Color): THREE.Color => to.copy(a).lerp(b, night);
    const dim = 1 - sky.gray * 0.45, reach = Math.ceil((this.radius + 4) / 4) * 4, eye = sun.shadow.camera;
    if (reach !== this.reach) { this.reach = reach; Object.assign(eye, { left: -reach, right: reach, top: reach, bottom: -reach }); eye.updateProjectionMatrix(); }
    // 해가 보는 쪽의 도트에 맞춰서만 옮겨, 걸을 때 그림자 가장자리가 일렁이지 않게 한다.
    const from = new THREE.Vector3(Math.sin(turn) * 60, 36.5, Math.cos(turn) * 24).normalize(), side = new THREE.Vector3(from.z, 0, -from.x).normalize(), over = new THREE.Vector3().crossVectors(from, side), dot = reach * 2 / sun.shadow.mapSize.x;
    const here = new THREE.Vector3(view.x, this.eyeHeight, view.y), snap = (v: number): number => Math.round(v / dot) * dot;
    sun.target.position.copy(side.clone().multiplyScalar(snap(here.dot(side)))).addScaledVector(over, snap(here.dot(over))).addScaledVector(from, here.dot(from));
    sun.position.copy(from).multiplyScalar(62).add(sun.target.position);
    mix(sun.color, DAY.sun, NIGHT.sun).lerp(DUSK, sky.golden * 0.45); mix(this.sky.color, DAY.sky, NIGHT.sky); mix(this.sky.groundColor, DAY.low, NIGHT.low); mix(scene.background as THREE.Color, DAY.back, NIGHT.back);
    sun.intensity = sky.dark ? 0 : (4.7 - night * 3.3) * dim * dim; this.sky.intensity = sky.dark ? 0.5 : (1.5 - night * 0.4) * (1 - sky.gray * 0.2);
    if (sky.gloom && !sky.dark) { const deep = sky.gloom * (0.35 + night * 0.65); sun.intensity *= 1 - deep * 0.82; this.sky.intensity *= 1 - deep * 0.66; }
    if (sky.dark) (scene.background as THREE.Color).set('#04060b');
    shared.uLampPower.value = sky.dark ? 2.3 : 0.25 + night * 1.9;
    if (sky.cabin !== undefined) { sun.intensity = 0; this.sky.color.set('#c8d4e4'); this.sky.groundColor.set('#6a5a4c'); this.sky.intensity = 0.42 + sky.cabin * 0.62; shared.uLampPower.value = 1.75; shared.uCloud.value = 0; }
    // 벽이 뜯기면 노을이 쏟아져 들어온다.
    if (sky.tear !== undefined) { const open = Math.min(1, sky.tear / 0.5); this.sky.color.lerp(DUSK, open * 0.5); this.sky.intensity += open * 0.75; sun.color.set('#ffa860'); sun.intensity = open * 3; }
    water.uniforms.uSun!.value.setRGB(1.05 - night * 0.8, 1.05 - night * 0.7, 1.02 - night * 0.42).multiplyScalar(dim);
    shared.uCloud.value = sky.dark ? 0 : 0.45 * (1 - night) * (1 - sky.gray);
    shared.uShade.value = sun.castShadow && !sky.dark ? 0.5 + night * 0.32 : 0.8;
    return Math.atan2(from.x, from.z);
  }

  /** 객실의 바닥과 벽이 뜯겨 나간다. */
  private rip(t: number, view: View, roll: number): void {
    if (!this.torn) {
      this.torn = new CabinTear({ x: this.sim.player.x, y: this.sim.player.y }, this.ground, this.pieces.values()); this.scene.add(this.torn.group);
      this.structures.tear = (x, z, out) => this.torn!.pose(x, z, out);
      this.flash(this.sim.player.x + 4, view.y, '#fff0c8', 16, 3.4, 0.9);
    }
    this.torn.update(t, view.width / view.height, roll, this.flames);
    this.cabin?.tear(this.structures.tear!);
    this.scatter.group.visible = false;
    for (const p of this.pieces.values()) p.ground.land.visible = false;
    if (roll) { this.camera.rotateZ(roll); this.camera.updateMatrixWorld(); }
  }
  /** 뜯겨 나간 자리에 있던 사람이 화면에서 밀린 만큼(칸). */
  public swept(x: number, z: number): { x: number; y: number } | null {
    if (!this.torn) return null;
    const at = new THREE.Vector3(x, 0, z).applyMatrix4(this.torn.pose(x, z, new THREE.Matrix4()));
    return { x: at.x - x, y: at.z - z - at.y * SLOPE };
  }

  private rise(dt: number, more: boolean): void {
    this.smoke -= dt;
    if (more && this.smoke < 0) {
      this.smoke = 0.3;
      for (const at of this.structures.chimneys) if (this.puffs.length < 70) {
        const mesh = new THREE.Mesh(this.box, new THREE.MeshLambertMaterial({ color: '#d8d2cc', transparent: true, depthWrite: false }));
        mesh.position.copy(at); mesh.rotation.y = Math.random() * 3; this.puffs.push({ mesh, drift: 0.1 + Math.random() * 0.35, age: 0 }); this.scene.add(mesh);
      }
    }
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const p = this.puffs[k]!, t = (p.age += dt) / 2.4;
      p.mesh.position.x += p.drift * dt; p.mesh.position.y += 0.75 * dt; p.mesh.scale.setScalar(0.2 + t * 0.3); p.mesh.material.opacity = Math.max(0, 1 - t) * 0.6;
      if (t >= 1) { this.scene.remove(p.mesh); p.mesh.material.dispose(); this.puffs.splice(k, 1); }
    }
  }

  /** 한 장을 그린다. `actors`는 화면 코드가 자세를 정해 둔 그림들이다. */
  public render(dt: number, view: View, sky: Sky, actors: Container, extra: readonly Lamp[], detail: Detail): void {
    this.layPad(); this.layYard();
    const { player } = this.sim;
    if (player.layer !== this.layer) this.enter(player.layer);
    this.focus = { x: view.x, y: view.y };
    this.structures.hurry = this.hurry;
    this.setDetail(detail);
    shared.uTime.value += dt; shared.uJolt.value.z = Math.max(0, shared.uJolt.value.z - dt * 5.5);
    this.eyeHeight += (this.ground.step(view.x, view.y) - this.eyeHeight) * (1 - Math.exp(-7 * dt));
    // 순간이동처럼 땅이 없는 곳에 갑자기 닿으면 그 자리를 먼저 만들어 빈 화면을 보이지 않는다.
    if (this.pieces.has(this.keyOf(view.x, view.y))) this.tend(this.hurry ? 40 : 4);
    else if (this.hurry) { this.eyeHeight = this.ground.step(view.x, view.y); this.tend(40); }
    else { this.quit(); this.eyeHeight = this.ground.step(view.x, view.y); this.tend(700); }
    const shift = this.aim(view), turn = this.light(sky, view);
    const { glow, flames, halos } = this, near = (o: { x: number; z: number }, room: number): boolean => Math.abs(o.x - view.x) < room && Math.abs(o.z - view.y) < room;
    glow.length = flames.length = halos.length = 0;
    if (sky.cabin !== undefined) {
      if (!this.cabin) { this.cabin = new CabinView(); this.cabin.onDoor = (x, open) => this.onDoor?.(x, open); this.scene.add(this.cabin.group); }
      this.cabin.update(dt, player, view.x, sky.speed ?? 0, sky.fall ?? 0, this.ground.height(view.x, view.y));
    }
    if (sky.tear !== undefined) this.rip(sky.tear, view, sky.roll ?? 0);
    this.structures.update(dt, glow, flames, halos);
    for (const p of this.pieces.values()) for (const lamp of p.planted.lamps) {
      glow.push(lamp);
      if (!near(lamp, this.radius)) continue;
      // 용암과 분화구에서는 불티가, 빛나는 나무와 광맥에서는 빛 알갱이가 떠오른다.
      const y = this.ground.stand(lamp.x, lamp.z);
      flames.push({ x: lamp.x, y: y + (lamp.fire ? 0.05 : 0.5), z: lamp.z, size: 0.9, kind: lamp.fire ? 'ember' : 'mote', color: lamp.color });
      if (!lamp.fire) halos.push({ x: lamp.x, y: y + 0.9, z: lamp.z, size: lamp.radius * 0.8, lamp: { ...lamp, power: lamp.power * 0.6 } });
    }
    const fixed = glow.slice();
    glow.push(...extra);
    for (let k = this.flashes.length - 1; k >= 0; k--) {
      const f = this.flashes[k]!, left = 1 - (f.age += dt) / f.life;
      if (left <= 0) this.flashes.splice(k, 1); else glow.push({ ...f.lamp, power: f.lamp.power * left });
    }
    this.fires.draw(flames.filter((f) => near(f, this.radius + 2)), halos.filter((h) => near(h, this.radius + 4)), sky.dark ? 0.8 : 0.12 + sky.night * 0.6, detail === 'low');
    this.lamps.draw(view.x, view.y, shared.uTime.value, this.lampScale === 1 ? this.glow : this.glow.map((l) => ({ ...l, radius: l.radius * this.lampScale })));
    this.figures.update(actors, this.ground, turn, this.sun.castShadow && !sky.dark, FAR - 1);
    const { pieces, structures } = this;
    this.contact.draw(view.x, view.y, turn, sky.dark || this.sun.castShadow ? 0 : 0.9 * (1 - sky.gray * 0.6), `${this.layer}:${this.grown}:${structures.version}`, function* (): Generator<Spot> { for (const p of pieces.values()) yield* shades(p.planted.props); yield* structures.spots(); }, this.figures.spots, glow, fixed, sky.dark ? 1 : Math.max(0, sky.night * 1.4 - 0.4));
    this.rise(dt, detail !== 'low');
    const spot = (to: THREE.Vector3, x: number, y: number): void => { to.set(x, this.ground.stand(x, y) + 0.7, y).project(this.camera); to.set((to.x * 0.5 + 0.5) * this.finish.width, (to.y * 0.5 + 0.5) * this.finish.height, to.z * 0.5 + 0.5); };
    spot(shared.uHero.value, player.x, player.y); if (!player.isAlive) shared.uHero.value.z = -9;
    const side = new THREE.Vector3(); spot(side, player.x + 1, player.y); shared.uStand.value.set(player.x, player.y, Math.abs(side.x - shared.uHero.value.x));
    const far = (o: { x: number; y: number }): number => Math.hypot(o.x - view.x, o.y - view.y);
    const others = [...this.sim.getConnectedPlayers().filter((o) => o.id !== player.id), ...this.sim.enemies].filter((o) => o.layer === this.layer && far(o) < 16).sort((a, b) => far(a) - far(b)).slice(0, 8);
    others.forEach((o, k) => spot(shared.uOthers.value[k]!, o.x, o.y)); shared.uMany.value = others.length;
    this.finish.render(this.scene, this.camera, shift, sky.dark ? 0.6 : sky.night, shared.uHero.value);
  }

  /** 땅의 이 자리가 화면 한가운데의 땅보다 얼마나 위에 보이는지(땅의 칸 수). */
  public lift(x: number, y: number): number { return (this.ground.stand(x, y) - this.eyeHeight) * SLOPE; }
  /** 화면에서 평평한 땅으로 읽은 자리를, 높낮이를 살펴 고쳐 읽는다. */
  public settle(x: number, y: number): { x: number; y: number } {
    let at = y;
    for (let k = 0; k < 4; k++) at = y + this.lift(x, at);
    return { x, y: at };
  }
  /** 앞을 막아선 바위나 건물이 그 자리에 보이면 그 칸. */
  public solidAt(x: number, y: number): TileCoord | null {
    const tx = Math.floor(x), { world } = this.sim;
    for (let ty = Math.floor(y) + 2; ty >= Math.floor(y); ty--) {
      const at = { x: tx, y: ty, layer: this.layer };
      if (world.isInBounds(at) && isCrag(world.getTile(at).object) && y >= ty + 0.1 - cragHeight(world, this.ground, tx, ty) * 0.85 * SLOPE) return at;
    }
    return this.structures.covering(x, y, SLOPE);
  }
  /** 잎이나 가지를 눌러도 그 나무를 고른다. 겹치면 앞의 것이다. */
  public plantAt(x: number, y: number, wanted: (object: O) => boolean): { x: number; y: number } | null {
    const { world } = this.sim;
    for (let ty = Math.floor(y) + 3; ty >= Math.floor(y); ty--) for (const tx of [Math.floor(x), Math.floor(x) - 1, Math.floor(x) + 1]) {
      const at = { x: tx, y: ty, layer: this.layer };
      if (!world.isInBounds(at)) continue;
      const { object } = world.getTile(at), tree = isTree(object);
      if (isCrag(object) || !wanted(object) || Math.abs(x - tx - 0.5) > (tree ? 0.85 : 0.5) || y < ty + 0.5 - (tree ? 3.1 : 0.7) * SLOPE) continue;
      // 줄기 곁은 비어 있으므로 잎이 있는 높이만 넓게 본다.
      if (tree && y > ty - 0.6 && Math.abs(x - tx - 0.5) > 0.5) continue;
      return { x: tx, y: ty };
    }
    return null;
  }

  /** 이 자리에서 빛이 번쩍인다. */
  public flash(x: number, y: number, color: string, radius: number, power: number, life: number): void { if (this.flashes.length < 40) this.flashes.push({ lamp: { x, z: y, radius, color, power, seed: 0 }, life, age: 0 }); }
  public jolt(x: number, y: number): void { this.structures.jolt(x, y); shared.uJolt.value.set(x + 0.5, y + 0.5, 1); }
  /** 부서진 물건이 쓰러지거나 주저앉는다. */
  public broken(x: number, y: number, object: O, away: number): void {
    const piece = this.pieces.get(this.keyOf(x, y));
    if (!piece || isStructure(object)) return;
    const node = this.scatter.pull(piece.planted.props, x, y, true);
    this.refill = true;
    if (!node) return;
    node.position.set(x + 0.5, this.ground.height(x + 0.5, y + 0.5), y + 0.5);
    this.structures.topple(node, isTree(object) ? away : 0);
  }

  /** 착륙 연출이 빌려 쓸 추락한 함선. 자리는 선체 한가운데다. */
  public wreck(): { x: number; y: number; pose(dx: number, lift: number, roll: number): void } | null {
    const { x: px, y: py } = this.sim.player, { world } = this.sim;
    for (let y = Math.floor(py) - 8; y <= py + 8; y++) for (let x = Math.floor(px) - 10; x <= px + 10; x++) {
      const at = { x, y, layer: this.layer }, side = { x: x - 1, y, layer: this.layer };
      if (!world.isInBounds(at) || !world.isInBounds(side) || world.getTile(at).object !== O.ShipWreck || world.getTile(side).object !== O.WreckHull) continue;
      const ground = this.ground.height(x + 0.5, y + 0.5);
      return { x: x + 0.5, y: y + 0.5, pose: (dx, lift, roll) => { const node = this.structures.nodeAt(x, y); if (node) { node.position.set(x + 0.5 + dx, ground + lift, y + 0.5); node.rotation.z = roll; } } };
    }
    return null;
  }

  /** 합류한 사람을 내려 주는 배. 자리는 타일, 높이는 화면 px가 아니라 칸이다. */
  public shuttle(): { place(x: number, y: number, lift: number): void; drop(): void } {
    const model = shuttleModel(), node = new THREE.Group(), body = new THREE.Mesh(model.body, solid({ blocks: blockSheet, see: false })), lit = new THREE.Mesh(model.lit!, solid({ blocks: blockSheet, glow: 1.5, see: false }));
    body.castShadow = true; node.add(body, lit); this.scene.add(node);
    return { place: (x, y, lift) => { node.position.set(x, this.ground.stand(x, y) + lift, y); }, drop: () => { this.scene.remove(node); } };
  }

  public dispose(): void { this.stopWatching?.(); for (const p of this.pieces.values()) this.drop(p); this.renderer.dispose(); this.canvas.remove(); }
}
