import * as THREE from 'three';
import { TileObjectType as O, tileKey, type GameSimulation, type TileCoord } from '../../core';
import { Sculpt } from './shapes';
import { solid } from './shade';
import type { Ground } from './terrain';

const PLAIN = solid({ flat: true }), LIT = solid({ flat: true, glow: 1.5, see: false });
interface Model { readonly body: THREE.BufferGeometry; readonly lit?: THREE.BufferGeometry; readonly head?: THREE.BufferGeometry; readonly headAt?: number; readonly lamp?: { readonly color: string; readonly y: number; readonly power: number }; readonly smoke?: readonly [number, number, number] }

/** 벽돌이 층층이 어긋난 벽 한 칸. */
function bricks(s: Sculpt, high: number, tones: readonly string[], w = 1, d = 1): Sculpt {
  const rows = Math.round(high / 0.27);
  for (let y = 0; y < rows; y++) for (let k = 0; k < 2 * w; k++) s.box(-w / 2 + (k + 0.5) / 2 + (y % 2 ? 0.05 : -0.05), y * 0.27, 0, 0.47, 0.26, d * (0.92 + ((k + y) % 3) * 0.04), tones[(k * 3 + y * 2) % tones.length]!, 0.02);
  return s;
}
const legs = (s: Sculpt, w: number, d: number, h: number, tone: string): Sculpt => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) s.box(i * w / 2, 0, j * d / 2, 0.14, h, 0.14, tone); return s; };
/** 양쪽으로 기운 지붕. */
function roof(s: Sculpt, y: number, w: number, d: number, h: number, tone: string, under: string): Sculpt {
  const x = w / 2, z = d / 2;
  s.quad([-x, y, z], [x, y, z], [x, y + h, 0], [-x, y + h, 0], tone, 1.1); s.quad([x, y, -z], [-x, y, -z], [-x, y + h, 0], [x, y + h, 0], tone, 0.9);
  s.quad([x, y, z], [x, y, -z], [x, y + h, 0], [x, y + h, 0], under); s.quad([-x, y, -z], [-x, y, z], [-x, y + h, 0], [-x, y + h, 0], under);
  for (let k = 0; k < Math.round(w * 2); k++) s.box(-x + (k + 0.5) / 2, y + h - 0.05, 0, 0.44, 0.13, 0.2, under, 0.02);
  return s;
}

/** 건물 모양. 좌표는 차지한 땅의 한가운데가 (0, 0)이다. 없는 것은 종류에 맞춘 상자로 그린다. */
function design(object: O, kind: string | undefined, w: number, d: number): Model {
  const s = () => new Sculpt();
  switch (object) {
    case O.Core: return {
      body: s().tube(0, 0, 0, 0.72, 0.62, 0.3, '#b9c4d0', 8).tube(0, 0.3, 0, 0.5, 0.46, 0.35, '#e8eef4', 8).box(0.55, 0, 0.4, 0.3, 0.5, 0.3, '#e07028', 0.03).box(-0.55, 0, 0.4, 0.3, 0.4, 0.3, '#5c6b80', 0.03).done(),
      lit: s().tube(0, 0.62, 0, 0.36, 0.3, 0.5, '#4fe6ff', 8).tube(0, 1.12, 0, 0.3, 0.05, 0.24, '#c8fbff', 8).done(), lamp: { color: '#58e2ff', y: 1.2, power: 7 },
    };
    case O.Workbench: return {
      body: roof(legs(s().box(0, 0, 0, w * 0.94, 0.12, d * 0.9, '#8a5a3a').box(0, 0.12, -d * 0.36, w * 0.86, 1.05, 0.16, '#a87048').box(-w * 0.2, 0.12, 0.25, w * 0.42, 0.5, 0.5, '#b98050', 0.03).box(w * 0.28, 0.12, 0.3, 0.42, 0.42, 0.34, '#6d7a8a', 0.06), w * 0.86, d * 0.8, 1.25, '#6b4028'), 1.2, w * 1.02, d * 1.04, 0.72, '#d8683c', '#8a3f2c').done(),
      lit: s().box(w * 0.3, 1.0, d * 0.42, 0.14, 0.2, 0.14, '#ffd27a').done(), lamp: { color: '#ffb35c', y: 1.1, power: 3.4 },
    };
    case O.Furnace: return {
      body: bricks(s(), 1.1, ['#9b7460', '#8a6454', '#ab8268'], 2, 1.7).box(0, 1.05, 0, 1.6, 0.25, 1.3, '#7a584a', 0.16).tube(0.45, 1.2, -0.3, 0.26, 0.2, 0.95, '#6b4c42', 6).done(),
      lit: s().box(0, 0.12, 0.84, 0.72, 0.5, 0.1, '#ff8a2c', 0.02).box(0, 0.16, 0.88, 0.4, 0.26, 0.1, '#ffe08a').done(), lamp: { color: '#ff8a3c', y: 0.6, power: 5 }, smoke: [0.45, 2.2, -0.3],
    };
    case O.ResearchStation: return {
      body: s().box(0, 0, 0, 1.8, 0.95, 1.6, '#dfe6ee', 0.06).box(0, 0.95, 0, 1.5, 0.14, 1.3, '#7e8fa4', 0.04).tube(-0.4, 1.05, -0.1, 0.42, 0.36, 0.3, '#b7c6d6', 8).box(0.55, 1.05, -0.3, 0.08, 0.9, 0.08, '#5c6b80').done(),
      lit: s().tube(-0.4, 1.35, -0.1, 0.34, 0.12, 0.3, '#8df0c8', 8).box(-0.35, 0.36, 0.8, 0.7, 0.3, 0.06, '#7fe8ff').box(0.55, 1.9, -0.3, 0.16, 0.16, 0.16, '#ff6a6a').done(), lamp: { color: '#7fe8d8', y: 1.2, power: 3.4 },
    };
    case O.Turret: {
      const big = w > 1, tone = kind === 'frost' ? '#6fb8e8' : kind === 'flame' ? '#e0673a' : kind === 'sniper' ? '#8d7bd0' : '#d99a3a', r = big ? 0.78 : 0.4, high = kind === 'sniper' ? 1.15 : big ? 0.5 : 0.62;
      return {
        body: s().tube(0, 0, 0, r * 1.12, r, high * 0.6, '#7b8698', 8).tube(0, high * 0.6, 0, r * 0.7, r * 0.62, high * 0.4, '#5d687a', 8).done(), headAt: high,
        head: big ? s().box(0, 0, 0, 0.95, 0.55, 0.85, tone, 0.1).box(0.75, 0.16, 0, 0.9, 0.32, 0.32, '#4a5362', 0.02).box(1.2, 0.12, 0, 0.2, 0.4, 0.4, '#39414e', 0.02).box(-0.5, 0.1, 0, 0.2, 0.36, 0.5, '#8a93a2', 0.04).done()
          : s().box(0, 0, 0, 0.52, 0.34, 0.46, tone, 0.06).box(0.45, 0.1, 0, kind === 'sniper' ? 1.1 : 0.6, 0.14, 0.14, '#4a5362').done(),
      };
    }
    case O.WoodWall: return { body: s().box(-0.33, 0, 0, 0.32, 1.02, 0.6, '#a9703f', 0.05).box(0, 0, 0, 0.32, 1.14, 0.6, '#b97d48', 0.05).box(0.33, 0, 0, 0.32, 0.98, 0.6, '#a36a3a', 0.05).box(0, 0.35, 0, 1, 0.12, 0.7, '#6b4028').done() };
    case O.StoneWallBuilt: return { body: bricks(s(), 1.08, ['#c9a27c', '#b88f6c', '#d6b18c']).done() };
    case O.ReinforcedWall: case O.SteelWall: return { body: s().box(0, 0, 0, 1, 1.15, 0.92, '#8b98aa', 0.03).box(0, 0.2, 0, 1.02, 0.14, 0.98, '#5d687a').box(0, 0.8, 0, 1.02, 0.14, 0.98, '#5d687a').done() };
    case O.Gate: return { body: s().box(-0.42, 0, 0, 0.18, 1.5, 0.6, '#6b4028', 0.02).box(0.42, 0, 0, 0.18, 1.5, 0.6, '#6b4028', 0.02).box(0, 1.35, 0, 1.1, 0.18, 0.66, '#8a5a3a').box(0, 0, 0, 0.66, 1.1, 0.16, '#b98050').done() };
    case O.Torch: return { body: s().tube(0, 0, 0, 0.09, 0.06, 0.8, '#7a4a30', 5).tube(0, 0.74, 0, 0.09, 0.15, 0.14, '#4a3a38', 6).done(), lit: s().tube(0, 0.86, 0, 0.12, 0.02, 0.36, '#ffb648', 5).done(), lamp: { color: '#ff9a40', y: 1.1, power: 6 } };
    case O.Chest: case O.CargoCrate: return { body: s().box(0, 0, 0, 0.8, 0.42, 0.58, object === O.Chest ? '#b0703c' : '#5f7f94', 0.02).box(0, 0.42, 0, 0.84, 0.2, 0.62, object === O.Chest ? '#c88848' : '#7fa3b8', 0.09).box(0, 0.3, 0.3, 0.14, 0.2, 0.06, '#ffd76a').done() };
    case O.Relay: return { body: s().tube(0, 0, 0, 0.3, 0.2, 0.2, '#6d7a8a', 6).tube(0, 0.2, 0, 0.09, 0.07, 1.15, '#a9b6c4', 5).box(0, 1.1, 0, 0.62, 0.08, 0.08, '#6d7a8a').done(), lit: s().tube(0, 1.34, 0, 0.13, 0.13, 0.2, '#ffe36a', 6).done(), lamp: { color: '#ffd860', y: 1.4, power: 1.6 } };
    case O.WatchTower: return { body: roof(legs(s().box(0, 1.5, 0, 1.6, 0.14, 1.6, '#8a5a3a').box(0, 1.6, 0.72, 1.5, 0.35, 0.1, '#b98050').box(0, 1.6, -0.72, 1.5, 0.35, 0.1, '#b98050'), 1.3, 1.3, 2.5, '#6b4028'), 2.45, 1.9, 1.9, 0.7, '#4f8a7a', '#2f5a54').done() };
    case O.AutoMiner: return { body: s().box(0, 0, 0, 0.8, 0.5, 0.7, '#e0a03a', 0.05).tube(0, 0.5, 0, 0.2, 0.14, 0.45, '#5d687a', 6).box(0, 0.12, 0.38, 0.5, 0.2, 0.1, '#39414e').done() };
    case O.SpikeTrap: { const m = s().box(0, 0, 0, 0.9, 0.06, 0.9, '#6b4028'); for (const i of [-0.28, 0, 0.28]) for (const j of [-0.28, 0, 0.28]) m.tube(i, 0.05, j, 0.07, 0, 0.32, '#c8d2dc', 4); return { body: m.done() }; }
    default: return { body: s().box(0, 0, 0, w * 0.86, 0.8, d * 0.86, '#b0884f', 0.06).box(0, 0.8, 0, w * 0.6, 0.16, d * 0.6, '#7e8fa4', 0.04).done() };
  }
}

/** 땅 조각의 물건이 아니라 하나씩 세우는 것(사람이 지은 것과 상자). */
export const isStructure = (object: O): boolean => object === O.CargoCrate || object === O.Core || (object >= O.WoodWall && object <= O.ReinforcedWall && object !== O.RareOreWall) || (object >= O.ElectricLamp && object <= O.DischargeCoil) || object === O.AutoMiner || object === O.Gatherer || (object >= O.Gate && object <= O.ShieldTower) || object === O.SteelWall || object === O.GreatWall || object === O.StoneThrower;

const models = new Map<string, Model>();
export interface Lamp { readonly at: THREE.Vector3; readonly color: string; readonly power: number }

export class Structures {
  public readonly group = new THREE.Group();
  public readonly lamps = new Map<string, Lamp>();
  public readonly chimneys = new Map<string, THREE.Vector3>();
  private readonly built = new Map<string, THREE.Group>();
  private readonly heads = new Map<string, THREE.Mesh>();
  constructor(private readonly sim: GameSimulation, private readonly ground: Ground) {}

  /** 한 칸의 건물을 지금 모습으로 맞춘다. */
  public sync(coord: TileCoord): void {
    const key = tileKey(coord), tile = this.sim.world.getTile(coord), old = this.built.get(key);
    if (old) { this.group.remove(old); this.built.delete(key); this.heads.delete(key); this.lamps.delete(key); this.chimneys.delete(key); }
    if (!isStructure(tile.object)) return;
    const w = tile.size?.w ?? 1, d = tile.size?.h ?? 1, kind = (this.sim.nights?.mods as Record<string, { kind?: string }> | undefined)?.[key]?.kind, name = `${tile.object}:${kind}:${w}:${d}`;
    let model = models.get(name);
    if (!model) models.set(name, model = design(tile.object, kind, w, d));
    const mid = this.sim.buildingCenter(coord), set = new THREE.Group(), y = this.ground.height(mid.x, mid.y);
    set.position.set(mid.x, y, mid.y);
    const add = (shape: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => { const mesh = new THREE.Mesh(shape, material); mesh.castShadow = material === PLAIN; mesh.receiveShadow = true; set.add(mesh); return mesh; };
    add(model.body, PLAIN);
    if (model.lit) add(model.lit, LIT);
    if (model.head) { const head = add(model.head, PLAIN); head.position.y = model.headAt!; this.heads.set(key, head); }
    if (model.lamp) this.lamps.set(key, { at: new THREE.Vector3(mid.x, y + model.lamp.y, mid.y + (d > 1 ? d / 2 + 0.3 : 0)), color: model.lamp.color, power: model.lamp.power });
    if (model.smoke) this.chimneys.set(key, new THREE.Vector3(mid.x + model.smoke[0], y + model.smoke[1], mid.y + model.smoke[2]));
    this.group.add(set); this.built.set(key, set);
  }

  public update(dt: number): void {
    for (const [key, turret] of this.sim.turrets) {
      const head = this.heads.get(key);
      if (!head) continue;
      const gap = Math.atan2(Math.sin(-turret.aimAngleRad - head.rotation.y), Math.cos(-turret.aimAngleRad - head.rotation.y));
      head.rotation.y += gap * (1 - Math.exp(-14 * dt));
    }
  }
}
