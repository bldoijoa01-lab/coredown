import * as THREE from 'three';
import { blockSheet } from './blocks';
import type { Spot } from './contact';
import { TRAINING, cabinPart, carAt, cabinThingAt, TileObjectType as O, footprintCenter, tileKey, type GameSimulation, type TileCoord, type TileSize } from '../../core';
import type { Lamp } from './lamps';
import { isStacked, markModel, modelOf, type Model } from './models';
import type { Fire, Halo } from './fires';
import { buildingLevel } from '../../core/simulation/build';
import { isPlanted } from './scatter';
import { solid } from './shade';
import type { Ground } from './terrain';

const PLAIN = solid({ blocks: blockSheet }), DIM = solid({ blocks: blockSheet, dim: true }), LIT = solid({ blocks: blockSheet, glow: 0.7, see: false }), OFF = solid({ blocks: blockSheet, dim: true, see: false });
const GHOST = { yes: new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.5, depthWrite: false }), no: new THREE.MeshBasicMaterial({ color: '#ff6a5c', transparent: true, opacity: 0.5, depthWrite: false }) };

/** 구조선의 한 칸이 어떤 모양인지. 지붕은 판마다 조금씩 다르다. */
function cabinLook(x: number, dy: number): string | undefined {
  const part = cabinPart(x, dy), who = part?.what === 'thing' ? cabinThingAt(x, dy + TRAINING.CABIN.y)?.person : undefined;
  if (who) return who.sits ? 'seat' : 'mat';
  const kind = part?.kind, vary = ['plain', 'crates', 'roof', 'keel'].includes(kind ?? '') ? (((x * 7 + dy * 13) % 6) + 6) % 6 : 0;
  // 벽은 칸마다 색이 다르고, 맨벽과 짐은 자리마다 모양이 다르다.
  return part?.what === 'wall' || kind === 'view' ? `${kind}:${(carAt(x + 0.5) ?? carAt(x + 1.5) ?? carAt(x - 0.5))?.id ?? 'seats'}:${vary}` : kind === 'crates' ? `crates::${vary}` : kind;
}

/** 구조선에 쓰이는 모양들. 한 번씩만 담는다. */
/** 장비함의 모양(`models.ts`), 왼쪽부터. */
const LOCKER_LOOKS = ['combat', 'craft', 'build', 'gather'];
export function cabinShapes(): { readonly object: O; readonly kind: string | undefined }[] {
  const all = new Map<string, { object: O; kind: string | undefined }>(), { LEFT, RIGHT, HALF_H, ROOF, KEEL } = TRAINING.CABIN;
  for (let x = LEFT; x <= RIGHT; x++) for (let dy = -HALF_H - ROOF; dy <= HALF_H + KEEL; dy++) {
    const what = cabinPart(x, dy)?.what, object = what === 'wall' ? O.CabinWall : what === 'door' ? O.CabinDoor : what === 'thing' ? O.CabinThing : what === 'prop' ? O.CabinProp : null;
    if (object !== null) { const kind = cabinLook(x, dy); all.set(`${object}:${kind}`, { object, kind }); }
  }
  return [...all.values()];
}

/** 땅 조각에 심지 않고 하나씩 세우는 것: 사람이 지은 것, 상자와 잔해. */
export const isStructure = (object: O): boolean => object !== O.None && object !== O.BuildingPart && !isPlanted(object);

/** 지금 어떻게 돌아가는지. 규칙을 아는 쪽이 넘겨준다. */
export interface Workings {
  /** 켜져 빛나는지. */ lit(coord: TileCoord, object: O): boolean;
  /** 자라거나 지어지는 단계. */ frame(coord: TileCoord, object: O): number;
  /** 끊겨서 멈췄는지. */ cut(key: string): boolean;
  /** 포탑이 방금 쏜 정도(0~1). */ recoil(key: string): number;
}

interface Built { readonly set: THREE.Group; readonly model: Model; readonly frame: number; readonly coord: TileCoord; readonly mid: { x: number; y: number }; readonly plain: THREE.Mesh[]; readonly bright: THREE.Mesh[]; readonly turn?: THREE.Group; age: number; jolt: number; lit: boolean; dim: boolean; lamp?: Lamp }
/** 빛나는 부분의 한가운데와 크기. 모양마다 한 번만 잰다. */
const cores = new WeakMap<Model, { readonly x: number; readonly y: number; readonly z: number; readonly wide: number }>();
function coreOf(model: Model): { readonly x: number; readonly y: number; readonly z: number; readonly wide: number } {
  let core = cores.get(model);
  if (!core) {
    const shape = model.lit ?? model.headLit ?? model.body; shape.computeBoundingBox();
    const mid = shape.boundingBox!.getCenter(new THREE.Vector3()), size = shape.boundingBox!.getSize(new THREE.Vector3());
    cores.set(model, core = { x: mid.x, y: mid.y + (model.lit ? 0 : model.headAt ?? 0), z: mid.z, wide: Math.min(2, Math.max(size.x, size.y)) });
  }
  return core;
}
const torn = new THREE.Matrix4();
interface Falling { readonly node: THREE.Object3D; age: number; readonly life: number; readonly fell?: number; readonly folds?: boolean; readonly base: number }

const parts = (model: Model, plain: THREE.Material, bright: THREE.Material): { set: THREE.Group; plain: THREE.Mesh[]; bright: THREE.Mesh[]; turn?: THREE.Group } => {
  const set = new THREE.Group(), out = { set, plain: [] as THREE.Mesh[], bright: [] as THREE.Mesh[] } as ReturnType<typeof parts>;
  const add = (to: THREE.Group, shape: THREE.BufferGeometry | undefined, material: THREE.Material, list: THREE.Mesh[]): void => { if (!shape) return; const mesh = new THREE.Mesh(shape, material); mesh.castShadow = list === out.plain; mesh.receiveShadow = true; to.add(mesh); list.push(mesh); };
  add(set, model.body, plain, out.plain); add(set, model.lit, bright, out.bright);
  if (model.head) { const turn = out.turn = new THREE.Group(); turn.position.y = model.headAt!; set.add(turn); add(turn, model.head, plain, out.plain); add(turn, model.headLit, bright, out.bright); }
  return out;
};

export class Structures {
  public readonly group = new THREE.Group();
  /** 굴뚝의 자리. */
  public readonly chimneys: THREE.Vector3[] = [];
  private readonly built = new Map<string, Built>();
  private readonly falling: Falling[] = [];
  private readonly marks = new Map<string, { readonly node: THREE.Group; readonly model: Model; readonly lamp?: Lamp }>();
  private ghost: { readonly key: string; readonly set: THREE.Group; readonly parts: THREE.Mesh[] } | null = null;
  private check = 0;
  /** 모양을 아직 쌓지 못해 기다리는 건물. 한 장면에 하나씩만 쌓는다. */
  private readonly waiting = new Map<string, { readonly coord: TileCoord; readonly fresh: boolean }>();
  private room = 1;
  /** 로딩 중에는 한 장면에 여러 개를 쌓는다. */
  public hurry = false;
  public get left(): number { return this.waiting.size; }
  /** 객실이 뜯겨 나갈 때, 그 자리의 물건이 어디로 가는지. */
  public tear: ((x: number, z: number, out: THREE.Matrix4) => THREE.Matrix4) | null = null;
  constructor(private readonly sim: GameSimulation, private readonly ground: Ground, private readonly workings: Workings) {}

  private look(coord: TileCoord, object: O): { kind: string | undefined; frame: number } {
    // 추락한 함선은 일곱 칸 가운데 하나가 전체를 그린다.
    if (object === O.ShipWreck || object === O.SurveyedWreck || object === O.RestoredWreck) return { kind: undefined, frame: this.object(coord.x - 1, coord.y) === O.WreckHull ? 1 : 0 };
    if (object === O.CabinWall || object === O.CabinDoor || object === O.CabinThing || object === O.CabinProp) return { kind: cabinLook(coord.x, coord.y - TRAINING.CABIN.y), frame: 0 };
    if (object === O.CabinLocker) return { kind: LOCKER_LOOKS[this.sim.lockerAt(coord.x, coord.y, coord.layer) ?? -1], frame: 0 };
    if (object === O.Core) return { kind: [...new Set(this.sim.focusPicks)].join() || undefined, frame: this.workings.frame(coord, object) };
    // 제작대는 레벨이 오를 때마다 살림이 붙는다.
    if (object === O.Workbench) { const mod = this.sim.buildingMod(coord); return { kind: mod?.kind, frame: buildingLevel(object, mod) }; }
    return { kind: this.sim.buildingMod(coord)?.kind, frame: this.workings.frame(coord, object) };
  }
  private object(x: number, y: number): O { const at = { x, y, layer: this.ground.layer }; return this.sim.world.isInBounds(at) ? this.sim.world.getTile(at).object : O.None; }
  /** 큰 함선이 이미 그린 칸인지. */
  private covered({ x, y }: TileCoord): boolean {
    for (let j = -2; j <= 2; j++) for (let i = -4; i <= 4; i++) { const o = this.object(x + i, y + j); if (o === O.ShipWreck || o === O.SurveyedWreck || o === O.RestoredWreck) return true; }
    return false;
  }

  /** 한 칸의 건물을 지금 모습으로 맞춘다. `fresh`면 톡 튀어나온다. */
  public sync(coord: TileCoord, fresh = false, wait = 0): void {
    const key = tileKey(coord), tile = this.sim.world.getTile(coord), old = this.built.get(key);
    if (old) { this.group.remove(old.set); this.built.delete(key); }
    this.waiting.delete(key);
    if (!isStructure(tile.object) || (tile.object === O.WreckHull && this.covered(coord))) return;
    const { kind, frame } = this.look(coord, tile.object), w = tile.size?.w ?? 1, d = tile.size?.h ?? 1;
    if (!isStacked(tile.object, kind, w, d, frame) && --this.room < 0) { this.waiting.set(key, { coord, fresh }); return; }
    const model = modelOf(tile.object, kind, w, d, frame), mid = this.sim.buildingCenter(coord), made = parts(model, PLAIN, LIT), y = this.ground.height(mid.x, mid.y);
    made.set.position.set(mid.x, y, mid.y);
    const lamp: Lamp | undefined = model.lamp && { x: mid.x, z: mid.y + (d > 1 ? d / 2 : 0.1), ...model.lamp, seed: coord.x * 31 + coord.y * 19 + 1, fire: !!model.fires?.some((f) => f.kind !== 'mote') };
    this.group.add(made.set);
    this.built.set(key, { ...made, model, frame, coord, mid, age: fresh ? -wait : 9, jolt: 0, lit: true, dim: false, lamp });
  }

  public jolt(x: number, y: number): void { const b = this.built.get(`${x},${y},${this.ground.layer}`); if (b) b.jolt = 0.18; }
  /** 체력바를 띄울 높이(타일). 건물이 없으면 0. */
  public top(coord: TileCoord): number { return this.built.get(tileKey(coord))?.model.high ?? 0; }

  /** 부서진 건물이 제자리에서 주저앉는다. */
  public collapse(x: number, y: number): void {
    const b = this.built.get(`${x},${y},${this.ground.layer}`);
    if (b) { this.built.delete(tileKey(b.coord)); this.falling.push({ node: b.set, age: 0, life: 0.28, base: b.mid.x }); }
  }
  /** 나무는 한쪽으로 쓰러지고(`away`), 바위는 주저앉는다(0). */
  public topple(node: THREE.Object3D, away: number): void { this.group.add(node); this.falling.push({ node, age: 0, life: away ? 0.95 : 0.24, ...(away ? { fell: away } : {}), base: node.position.x }); }
  /** 함선이 세 번 덜컥거리며 접힌다. 다 접히면 그 자리에 기지가 솟는다. */
  public fold(x: number, y: number): void {
    const b = this.built.get(`${x},${y},${this.ground.layer}`);
    if (b) { this.built.delete(tileKey(b.coord)); this.falling.push({ node: b.set, age: 0, life: 1.65, base: b.mid.x, folds: true }); }
  }
  /** 땅 조각이 멀어지면 그 위의 건물도 치운다. */
  public forget(x: number, y: number, size: number): void {
    for (const [key, { coord }] of this.waiting) if (coord.x >= x && coord.x < x + size && coord.y >= y && coord.y < y + size) this.waiting.delete(key);
    for (const [key, b] of this.built) if (b.coord.x >= x && b.coord.x < x + size && b.coord.y >= y && b.coord.y < y + size) { this.group.remove(b.set); this.built.delete(key); }
  }
  public nodeAt(x: number, y: number): THREE.Group | null { return this.built.get(`${x},${y},${this.ground.layer}`)?.set ?? null; }

  /** 화면 아래쪽에서 이 자리를 가리는 건물. 지붕이나 벽을 눌러도 그 건물을 고른다. */
  public covering(x: number, y: number, slope: number): TileCoord | null {
    let best: Built | null = null;
    for (const b of this.built.values()) {
      const size = this.sim.world.getTile(b.coord).size, w = (size?.w ?? 1) / 2, d = (size?.h ?? 1) / 2;
      if (Math.abs(x - b.mid.x) > w * 0.94 || y > b.mid.y + d || y < b.mid.y + d - b.model.high * slope - 0.1) continue;
      if (!best || b.mid.y > best.mid.y) best = b;
    }
    return best && best.coord;
  }

  /** 원정지의 짐과 낮 사건. 목록에 없는 것은 치운다. */
  public place(marks: readonly { readonly id: string; readonly kind: string; readonly x: number; readonly y: number }[]): void {
    const seen = new Set<string>();
    for (const m of marks) {
      const key = `${m.id}:${m.kind}`; seen.add(key);
      let mark = this.marks.get(key);
      if (!mark) {
        const model = markModel(m.kind), node = parts(model, PLAIN, LIT).set;
        this.marks.set(key, mark = { node, model, ...(model.lamp ? { lamp: { x: m.x, z: m.y, ...model.lamp, seed: this.marks.size * 7 + 1, fire: !!model.fires?.some((f) => f.kind !== 'mote') } } : {}) }); this.group.add(node);
      }
      mark.node.position.set(m.x, this.ground.height(m.x, m.y), m.y);
    }
    for (const [key, mark] of this.marks) if (!seen.has(key)) { this.group.remove(mark.node); this.marks.delete(key); }
  }

  /** 놓을 건물을 비쳐 보인다. */
  public preview(plan: { readonly object: O; readonly kind?: string; readonly size?: TileSize; readonly x: number; readonly y: number; readonly ok: boolean } | null): void {
    const key = plan ? `${plan.object}:${plan.kind}` : '';
    if (this.ghost && this.ghost.key !== key) { this.group.remove(this.ghost.set); this.ghost = null; }
    if (!plan) return;
    if (!this.ghost) { const { set, plain, bright } = parts(modelOf(plan.object, plan.kind, plan.size?.w ?? 1, plan.size?.h ?? 1, plan.object === O.RocketPad ? 4 : 0), GHOST.yes, GHOST.yes), all = [...plain, ...bright]; for (const mesh of all) mesh.castShadow = mesh.receiveShadow = false; this.group.add(set); this.ghost = { key, set, parts: all }; }
    const mid = footprintCenter(plan.size), x = plan.x + mid.x, z = plan.y + mid.y;
    this.ghost.set.position.set(x, this.ground.height(x, z), z);
    for (const mesh of this.ghost.parts) mesh.material = plan.ok ? GHOST.yes : GHOST.no;
  }

  /** 서 있는 건물이 바뀔 때마다 달라지는 값. */
  public get version(): string { let sum = 0; for (const b of this.built.values()) sum = (sum * 31 + b.coord.x * 7 + b.coord.y * 131 + 1) % 1e9; return `${this.built.size}:${sum}:${this.marks.size}`; }
  /** 건물이 땅에 닿은 자리. */
  public *spots(): Generator<Spot> {
    for (const b of this.built.values()) { const { size } = this.sim.world.getTile(b.coord); yield { x: b.mid.x, z: b.mid.y, w: (size?.w ?? 1) + 0.6, d: (size?.h ?? 1) + 0.6, dark: 0.95, tall: b.model.high, square: true }; }
    for (const { node } of this.marks.values()) yield { x: node.position.x, z: node.position.z, w: 1.2, d: 1, dark: 0.8, tall: 0 };
  }

  public update(dt: number, lamps: Lamp[], fires: Fire[], halos: Halo[]): void {
    const burn = (model: Model, lamp: Lamp | undefined, x: number, y: number, z: number): void => {
      if (lamp) { const core = coreOf(model); lamps.push(lamp); halos.push({ x: x + core.x, y: y + core.y, z: z + core.z, size: core.wide + 0.9 + lamp.radius * 0.28, lamp }); }
      for (const f of model.fires ?? []) fires.push({ x: x + f.at[0], y: y + f.at[1], z: z + f.at[2], size: f.size, kind: f.kind ?? 'fire', color: f.color ?? '#ff8a2c' });
    };
    this.room = this.hurry ? 3 : 1;
    for (const { coord, fresh } of [...this.waiting.values()]) { if (this.room < 1) break; this.sync(coord, fresh); }
    this.check -= dt;
    const look = this.check < 0; if (look) this.check = 0.25;
    this.chimneys.length = 0;
    for (const [key, b] of this.built) {
      const { set, model } = b, object = this.sim.world.getTile(b.coord).object;
      if (look) {
        const now = this.look(b.coord, object);
        if (now.frame !== b.frame || modelOf(object, now.kind, this.sim.world.getTile(b.coord).size?.w ?? 1, this.sim.world.getTile(b.coord).size?.h ?? 1, now.frame) !== model) { this.sync(b.coord); continue; }
        const dim = this.workings.cut(key), lit = !dim && this.workings.lit(b.coord, object);
        if (dim !== b.dim) { b.dim = dim; for (const mesh of b.plain) mesh.material = dim ? DIM : PLAIN; }
        if (lit !== b.lit) { b.lit = lit; for (const mesh of b.bright) mesh.material = lit ? LIT : OFF; }
      }
      const level = object === O.Turret ? 1 + 0.08 * ((this.sim.buildingMod(b.coord)?.level ?? 1) - 1) : 1;
      set.visible = b.age >= 0;
      if (b.age < 0.3) { b.age += dt; const t = Math.max(0, Math.min(1, b.age / 0.3)), pop = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; set.scale.set(1.15 - 0.15 * t, Math.max(0.05, pop), 1.15 - 0.15 * t); } else set.scale.setScalar(level);
      if (this.tear) { set.updateMatrix(); set.matrixAutoUpdate = false; set.matrix.premultiply(this.tear(b.mid.x, b.mid.y, torn)); set.matrixWorldNeedsUpdate = true; continue; }
      if (b.jolt > 0) { b.jolt -= dt; set.position.x = b.mid.x + (b.jolt > 0 ? Math.sin(b.jolt * 90) * 0.12 * (b.jolt / 0.18) : 0); }
      if (b.turn) {
        const turret = this.sim.turrets.get(key);
        if (turret) {
          const to = -turret.aimAngleRad, kick = this.workings.recoil(key), gap = Math.atan2(Math.sin(to - b.turn.rotation.y), Math.cos(to - b.turn.rotation.y));
          b.turn.rotation.y += gap * (kick > 0 ? 1 : 1 - Math.exp(-14 * dt));
          b.turn.position.x = -Math.cos(turret.aimAngleRad) * kick * 0.16; b.turn.position.z = -Math.sin(turret.aimAngleRad) * kick * 0.16;
        }
      }
      if (!b.lit) continue;
      burn(model, b.lamp, b.mid.x, set.position.y, b.mid.y);
      if (model.smoke) this.chimneys.push(new THREE.Vector3(b.mid.x + model.smoke[0], set.position.y + model.smoke[1], b.mid.y + model.smoke[2]));
    }
    for (const { model, lamp, node: { position: at } } of this.marks.values()) {
      burn(model, lamp, at.x, at.y, at.z);
      if (model.smoke) this.chimneys.push(new THREE.Vector3(at.x + model.smoke[0], at.y + model.smoke[1], at.z + model.smoke[2]));
    }
    for (let k = this.falling.length - 1; k >= 0; k--) {
      const f = this.falling[k]!, t = (f.age += dt) / f.life;
      if (t >= 1) { this.group.remove(f.node); this.falling.splice(k, 1); continue; }
      if (f.folds) { const stage = Math.floor(t * 3), since = t * 3 % 1, k = 1 - (stage + Math.min(1, since * 3)) / 3 * 0.85; f.node.scale.set(k, 1 + (1 - k) * 0.25, 0.4 + k * 0.6); f.node.position.x = f.base + (since < 0.3 ? Math.sin(since * 60) * 0.1 : 0); }
      else if (f.fell) { const fall = Math.min(1, t / 0.6); 
        // 층은 눕지 않고 옆으로 밀리며 내려앉는다. 통째로 눕히면 층이 옆에서 보여 사라진다.
        const lean = 1.32 * fall ** 2.6, { x, y, z } = f.node.position;
        if (t > 0.75) f.node.position.y -= dt * 1.6;
        f.node.matrixAutoUpdate = false; f.node.matrix.set(1, f.fell * Math.sin(lean), 0, x, 0, Math.cos(lean), 0, y, 0, 0, 1, z, 0, 0, 0, 1); f.node.matrixWorldNeedsUpdate = true;
      }
      else { f.node.position.x = f.base + Math.sin(t * 40) * (1 - t) * 0.09; f.node.scale.set(1 + t * 0.22, 1 - t * t * 0.95, 1 + t * 0.22); }
    }
  }
}
