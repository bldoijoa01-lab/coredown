import * as THREE from 'three';
import type { Spot } from './contact';
import { GroundType, TileObjectType as O, type WorldMap } from '../../core';
import { hash, smoothNoise } from '../render/pixelRefine';
import type { Lamp } from './lamps';
import { solid } from './shade';
import { crown, firCrown, leafSheet, trunk, tuft } from './shapes';
import { STACKS, stackShadow, stackShape, stacked, type StackKind } from './stacks';
import { CHUNK, type Ground } from './terrain';

/** 심을 수 있는 것과 한 번에 그릴 수 있는 수. */
const LIMITS = { trunk: 1400, oakA: 900, oakB: 900, fir: 700, glowTree: 700, bush: 1800, grass: 14000, fern: 2600, reed: 1600, red: 1600, yellow: 1600, violet: 1600, cap: 900, grain: 300, rockA: 4000, rockB: 4000, rockC: 3000, cragA: 3000, cragB: 3000, cragC: 3000, slabA: 4000, slabB: 4000, slabC: 5000, mass: 7000, crystal: 900 } as const;
type Kind = keyof typeof LIMITS;
interface Batch { readonly matrix: number[]; readonly color: number[] }
export type Props = Partial<Record<Kind, Batch>>;
export interface Planted { readonly props: Props; readonly lamps: Lamp[] }
/** 땅 조각에 심어 한꺼번에 그리는 것. 나머지 물건은 `Structures`가 하나씩 세운다. */
export const isPlanted = (o: O): boolean => (o >= O.AlienGrass && o <= O.CrystalTree) || isCrag(o) || (o >= O.WildBerry && o <= O.WildMushroom);
export const isTree = (o: O): boolean => o === O.AlienTree || o === O.GlowTree || o === O.CrystalTree;

const LEAVES = { green: ['#7da53a', '#5f9440', '#93b23c'], lemon: ['#e6bd32', '#d3a42a', '#f0cf55'], amber: ['#e08a2c', '#cf6a26', '#eba544'], plum: ['#a85aa8', '#8b469c', '#c474b4'], teal: ['#3c9a82', '#2f8478', '#56ab86'] } as const;
const GLOWS = ['#35d8b8', '#8f7bff', '#3fa8ff'], STONES = { stone: ['#c08a62', '#ad7755', '#cf9d72'], deep: ['#8d84a0', '#786f8c', '#a097b0'], basalt: ['#6a5250', '#584442', '#7d625c'] } as const;
const ORES: Partial<Record<O, string>> = { [O.CopperOreWall]: '#ff4a5e', [O.IronOreWall]: '#ffb27a', [O.RareOreWall]: '#9fd8ff', [O.CoalWall]: '#3a3440', [O.TinWall]: '#dfe9f0', [O.QuartzWall]: '#ffe9ff', [O.CrystalLump]: '#ff4a5e', [O.IronLump]: '#ffb27a', [O.TitaniumLump]: '#9fd8ff', [O.GlitterRock]: '#ffe36a', [O.BlackIronWall]: '#6f8cff', [O.FrostIronWall]: '#b8f2ff', [O.HeartStoneWall]: '#ff7a3a' };
/** 스스로 빛나는 광맥. */
const GLOWING: Partial<Record<O, readonly [string, number, number]>> = { [O.GlitterRock]: ['#ffd76a', 3.4, 0.7], [O.BlackIronWall]: ['#7fa2ff', 2.6, 0.55], [O.FrostIronWall]: ['#b8f2ff', 3, 0.6], [O.HeartStoneWall]: ['#ff8a4a', 3.4, 0.7], [O.RareOreWall]: ['#9fb8ff', 2.6, 0.4] };
/** 바위산으로 이어 그리는 칸. */
export const isCrag = (object: O): boolean => object === O.StoneWall || object in ORES || object === O.Bedrock;

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;
const spot = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();

/** 바위의 높이. 안쪽으로 들어갈수록 높고, 길이 좁은 지하에서는 낮게 둔다. */
export function cragHeight(world: WorldMap, ground: Ground, x: number, y: number): number {
  let deep = 0;
  const rock = (i: number, j: number): boolean => { const to = { x: x + i, y: y + j, layer: ground.layer }; return !world.isInBounds(to) || isCrag(world.getTile(to).object); };
  for (const [i, j] of AROUND.slice(0, 4)) if (rock(i, j)) deep += rock(i * 2, j * 2) ? 1 : 0.5;
  return ground.level ? 0.7 + smoothNoise(x / 2.3, y / 2.3, 72) * 0.35 : 0.62 + deep * 0.17 + smoothNoise(x / 2.3, y / 2.3, 72) * 0.6;
}

/** 땅 한 조각에 나무·바위·풀을 심는다. 자리는 시드로만 정해져 다시 만들어도 같다. */
export function* plant(world: WorldMap, ground: Ground, cx: number, cy: number): Generator<void, Planted> {
  const props: Props = {}, lamps: Lamp[] = [], land = ground.land, layer = ground.layer, object = (x: number, y: number): O => { const to = { x, y, layer }; return world.isInBounds(to) ? world.getTile(to).object : O.Bedrock; };
  const put = (kind: Kind, x: number, z: number, wide: number, tall: number, spin: number, color: string, light = 1, lift = 0): void => {
    const batch = props[kind] ??= { matrix: [], color: [] };
    spot.compose(at.set(x, ground.height(x, z) + lift, z), turn.setFromAxisAngle(up, spin), size.set(wide, tall, wide)).toArray(batch.matrix, batch.matrix.length);
    tint.set(color).multiplyScalar(light).toArray(batch.color, batch.color.length);
  };
  for (let ty = 0; ty < CHUNK; ty++, yield) for (let tx = 0; tx < CHUNK; tx++) {
    const x = cx * CHUNK + tx, y = cy * CHUNK + ty, here = { x, y, layer };
    if (!world.isInBounds(here)) continue;
    const tile = world.getTile(here), what = tile.object, r = (n: number): number => hash(x, y, n), mx = x + 0.5, my = y + 0.5;
    const stone = STONES[layer < -2 && layer > -4 ? 'deep' : layer < -3 ? 'basalt' : layer < 0 ? 'deep' : land.rock(x, y)], stoneOf = (n: number): string => stone[Math.floor(r(n) * 3)]!, bed = stone[Math.floor(smoothNoise(x / 4, y / 4, 76) * 2.99)]!;
    const lamp = (color: string, radius: number, power: number, fire = false): void => { lamps.push({ x: mx, z: my, radius, color, power, seed: x * 13 + y * 7 + 1, fire }); };
    if (tile.ground === GroundType.Lava) { if ((x + y) % 2 === 0) lamp('#ff5e1f', 3, 0.7, true); } else if (tile.ground === GroundType.GeothermalVent) lamp('#ff8a2b', 3.6, 0.8, true);
    if (what === O.AlienTree || what === O.GlowTree || what === O.CrystalTree) {
      const jx = mx + (r(1) - 0.5) * 0.3, jy = my + (r(2) - 0.5) * 0.3, big = 0.86 + r(3) * 0.34, spin = r(4) * 6.28, leaf = LEAVES[land.grove(x, y)], color = leaf[Math.floor(r(5) * 3)]!;
      put('trunk', jx, jy, big, big, spin, '#ffffff', 0.85 + r(6) * 0.3);
      if (what !== O.AlienTree) lamp(what === O.CrystalTree ? '#6fa8ff' : '#40e8d4', 3.8, 0.45);
      if (what !== O.AlienTree) put('glowTree', jx, jy, big, big, spin, GLOWS[what === O.CrystalTree ? 2 : Math.floor(smoothNoise(x / 6, y / 6, 71) * 2.99)]!);
      else if (land.grove(x, y) === 'teal' || r(7) < 0.14) put('fir', jx, jy, big, big * (0.95 + r(8) * 0.3), spin, LEAVES[r(7) < 0.5 ? 'teal' : 'green'][Math.floor(r(5) * 3)]!, 0.95);
      else put(r(9) < 0.5 ? 'oakA' : 'oakB', jx, jy, big, big, spin, color, 0.92 + r(10) * 0.18);
    } else if (isCrag(what) && layer < 0 && !ORES[what] && AROUND.every(([i, j]) => isCrag(object(x + i, y + j)))) put('mass', mx, my, 1, 0.8, Math.floor(r(12) * 4) * Math.PI / 2, bed, 0.92);
    else if (isCrag(what)) {
      // 안쪽은 높이를 몇 단으로 맞춰 너럭바위가 이어지게 한다.
      const inner = AROUND.slice(0, 4).every(([i, j]) => isCrag(object(x + i, y + j))), tall = cragHeight(world, ground, x, y), high = !inner ? tall : layer < 0 ? 1 : Math.round(tall * 3) / 3;
      put(inner ? (r(11) < 0.16 ? 'slabA' : r(11) < 0.34 ? 'slabB' : 'slabC') : (['cragA', 'cragB', 'cragC'] as const)[Math.floor(r(11) * 3)]!, mx, my, 1, high, Math.floor(r(12) * 4) * Math.PI / 2, inner ? bed : stoneOf(13), inner ? 1 : 0.92 + r(14) * 0.16);
      const ore = ORES[what];
      const shine = GLOWING[what];
      if (shine) lamp(...shine);
      if (ore) for (const [i, j, k] of [[0, 0.36, 1], [-0.42, 0.1, 0.8], [0.4, 0.05, 0.75]] as const) put('crystal', mx + i, my + j, 0.62 * k, 0.66 * k, r(15) * 6 + i * 9, ore, 0.9, high * 0.74);
      for (let k = 0; k < 2; k++) {
        const [i, j] = [[0, 1], [1, 0], [-1, 0], [0, -1]][Math.floor(r(16 + k) * 4)]!;
        if (object(x + i!, y + j!) === O.None && r(18 + k) < 0.7) put(k ? 'rockA' : 'rockB', mx + i! * 0.72 + (r(20 + k) - 0.5) * 0.5, my + j! * 0.72 + (r(22 + k) - 0.5) * 0.5, 0.35 + r(24 + k) * 0.4, 0.35 + r(26 + k) * 0.4, r(28 + k) * 6, stoneOf(30 + k));
      }
    } else if (what === O.WildBerry) {
      put('bush', mx, my, 1.05, 1, r(1) * 6, '#5f9a3a');
      put('red', mx, my + 0.08, 1.3, 1.1, r(2) * 6, '#ffffff', 1.1, 0.18);
    } else if (what === O.WildGrain) { for (let k = 0; k < 3; k++) put('grain', x + 0.2 + r(k + 1) * 0.6, y + 0.2 + r(k + 5) * 0.6, 1, 1, r(k + 9) * 6, '#ffffff'); }
    else if (what === O.WildMushroom) { for (let k = 0; k < 3; k++) put('cap', x + 0.2 + r(k + 1) * 0.6, y + 0.2 + r(k + 5) * 0.6, 1, 1, r(k + 9) * 6, '#7ff0d8'); if (layer < 0) lamp('#8ff0e0', 3.2, 0.6); }
    else if (what === O.AlienGrass) { for (let k = 0; k < 7; k++) put('grass', x + r(k + 1), y + r(k + 11), 0.95, 1 + r(k + 21) * 0.7, r(k + 31) * 6, land.gold(mx, my) > 0.5 ? '#d8bf4a' : '#86b24a', 0.85 + r(k + 41) * 0.3); }

    if (layer !== 0 && what === O.None && r(300) < 0.12 && tile.ground === GroundType.RockFloor) put('rockB', mx + r(301) - 0.5, my + r(302) - 0.5, 0.2 + r(303) * 0.25, 0.25, r(304) * 6, stoneOf(305));
    if (layer !== 0 || (what !== O.None && what !== O.AlienGrass && what !== O.AlienTree) || tile.ground === GroundType.Lava) continue;
    // 꾸밈: 강기슭의 돌과 풀, 턱을 두른 돌, 들판의 풀과 꽃.
    const lawn = tile.ground === GroundType.Grass, gold = land.gold(mx, my) > 0.5, green = gold ? ['#cdb543', '#dcc65a', '#b9a83c'] : ['#6f9f3e', '#87b047', '#4f8a48'];
    for (let k = 0; k < 9; k++) {
      const px = x + r(100 + k), py = y + r(120 + k), flow = ground.flow(px, py), spin = r(140 + k) * 6.28, pick = r(160 + k), color = green[Math.floor(r(180 + k) * 3)]!;
      if (flow > -0.42 && flow < 0.12) { if (pick < 0.62) put(pick < 0.24 ? 'rockA' : pick < 0.44 ? 'rockB' : 'rockC', px, py, 0.42 + r(200 + k) * 0.55, 0.42 + r(220 + k) * 0.5, spin, stoneOf(240 + k)); }
      else if (flow >= 0.12) { if (pick < 0.045) put('rockA', px, py, 0.4 + r(200 + k) * 0.4, 0.9, spin, stoneOf(240 + k), 0.9, 0.3); }
      else if (flow > -1.15 && !land.burnt(px, py)) {
        if (pick < 0.5) put('grass', px, py, 1, 1 + r(200 + k) * 0.6, spin, color); else if (pick < 0.66) put('fern', px, py, 1, 1, spin, '#5c9c46');
        else if (pick < 0.76) put('reed', px, py, 1, 1, spin, '#a8b04e'); else if (pick < 0.86) put(k % 3 ? 'red' : 'violet', px, py, 1, 1, spin, '#ffffff');
        else if (pick < 0.92) put('bush', px, py, 0.55, 0.5, spin, color);
      } else {
        const [rise, sink] = land.rises(px, py), edge = Math.min(Math.abs(rise), Math.abs(sink));
        if (edge < 0.24) { if (pick < 0.75) put(pick < 0.3 ? 'rockA' : pick < 0.55 ? 'rockB' : 'rockC', px, py, 0.55 + r(200 + k) * 0.5, 0.6 + r(220 + k) * 0.5, spin, stoneOf(240 + k)); }
        else if (lawn) {
          // 풀은 무리 지어 자라고 사이는 비워 둔다.
          const patch = smoothNoise(px / 2.6, py / 2.6, 73), bloom = smoothNoise(px / 3.4, py / 3.4, 74);
          if (patch > 0.52 && pick < 0.62) put('grass', px, py, 0.85, 0.65 + r(200 + k) * 0.55, spin, color, 0.92 + r(260 + k) * 0.2);
          else if (patch > 0.62 && pick < 0.7) put('fern', px, py, 0.9, 0.85, spin, gold ? '#b0a03c' : '#4f9048');
          else if (bloom > 0.68 && pick > 0.74) put(bloom > 0.8 ? 'violet' : smoothNoise(px / 9, py / 9, 75) > 0.5 ? 'red' : 'yellow', px, py, 0.85, 0.8, spin, '#ffffff');
          else if (pick > 0.985) put('rockA', px, py, 0.4 + r(200 + k) * 0.5, 0.45, spin, stoneOf(240 + k));
        } else if (pick < 0.05) put('rockB', px, py, 0.3 + r(200 + k) * 0.5, 0.4, spin, stoneOf(240 + k));
        else if (pick > 0.97) put('grass', px, py, 0.7, 0.6, spin, '#a89a52');
      }
    }
  }
  return { props, lamps };
}

/** 꾸밈이 아니라 칸을 차지하는 것. */
const STOUT = new Set<Kind>(['trunk', 'oakA', 'oakB', 'fir', 'glowTree', 'cragA', 'cragB', 'cragC', 'slabA', 'slabB', 'slabC', 'mass', 'crystal', 'bush', 'red', 'cap', 'grain']);

/** 땅에 드리우는 그늘의 너비, 짙기, 높이. 풀과 꽃은 뺀다. */
const UNDER: Partial<Record<Kind, readonly [number, number, number]>> = { trunk: [0.9, 0.9, 0], oakA: [2.7, 0.62, 2.6], oakB: [2.5, 0.62, 2.8], fir: [2.1, 0.66, 3], glowTree: [2.4, 0.6, 2.6], bush: [1.3, 0.7, 0.3], rockA: [1.5, 0.75, 0.4], rockB: [1.5, 0.75, 0.4], cragA: [1.9, 0.9, 0.6], cragB: [1.9, 0.9, 0.6], cragC: [1.9, 0.9, 0.6], slabA: [1.9, 0.9, 0.6], slabB: [1.9, 0.9, 0.6], slabC: [1.9, 0.9, 0.6], rockC: [1.4, 0.75, 0.5], cap: [0.5, 0.5, 0] };
export function* shades(props: Props): Generator<Spot> {
  for (const [kind, { matrix: m }] of Object.entries(props) as [Kind, Batch][]) {
    const under = UNDER[kind];
    if (under) for (let k = 0; k < m.length; k += 16) { const size = Math.hypot(m[k]!, m[k + 2]!) * under[0]; if (size > 0.25) yield { x: m[k + 12]!, z: m[k + 14]!, w: size, d: size * 0.9, dark: under[1], tall: under[2] * m[k + 5]! }; }
  }
}

/** 화면에 있는 땅의 물건을 종류마다 한 번에 그린다. */
export class Scatter {
  public readonly group = new THREE.Group();
  private readonly meshes = new Map<Kind, THREE.InstancedMesh>();
  constructor() {
    const sheet = leafSheet(), leaves = solid({ map: sheet, sway: true }), grass = solid({ map: sheet, sway: true, see: false }), lit = solid({ map: sheet, sway: true, glow: 0.55 }), wood = solid(), stone = stacked({ rocky: true }), gem = stacked({ glow: 0.28 }), under = stackShadow();
    const oakA = [[0, 2.5, 0, 0.92], [0.62, 2.05, 0.2, 0.66], [-0.6, 2.1, -0.1, 0.68], [0.05, 2.0, 0.62, 0.62], [-0.05, 2.15, -0.6, 0.6]] as const, oakB = [[0, 2.8, 0, 0.72], [0.35, 2.2, 0.3, 0.78], [-0.42, 2.25, 0.1, 0.74], [0.1, 1.95, -0.45, 0.68]] as const;
    const make: Record<Kind, readonly [THREE.BufferGeometry, THREE.Material, boolean]> = {
      trunk: [trunk(2.1, 0.15), wood, true], oakA: [crown(3, oakA, 17, 0.42), leaves, true], oakB: [crown(8, oakB, 18, 0.42), leaves, true], fir: [firCrown(4), leaves, true],
      glowTree: [crown(5, [[0, 2.5, 0, 1.05], [0.5, 1.95, 0.4, 0.5], [-0.5, 1.9, -0.2, 0.55]], 18, 0.4), lit, true], bush: [crown(6, [[0, 0.32, 0, 0.42], [0.3, 0.22, 0.12, 0.3], [-0.28, 0.24, -0.06, 0.32]], 12, 0.27), leaves, true],
      grass: [tuft('grass', 0.55, 0.5), grass, false], fern: [tuft('fern', 0.75, 0.6), grass, false], reed: [tuft('reed', 0.5, 0.95, 2), grass, true], red: [tuft('red', 0.55, 0.58), grass, false], yellow: [tuft('yellow', 0.55, 0.55), grass, false], violet: [tuft('violet', 0.55, 0.62), grass, false],
      cap: [tuft('cap', 0.5, 0.5, 2), lit, false], grain: [tuft('grain', 0.6, 0.95), grass, true],
      ...Object.fromEntries(STACKS.map((kind) => [kind, [stackShape(kind), kind === 'crystal' ? gem : stone, kind !== 'crystal' && kind !== 'mass']])) as unknown as Record<StackKind, readonly [THREE.BufferGeometry, THREE.Material, boolean]>,
    };
    for (const kind of Object.keys(LIMITS) as Kind[]) {
      const [shape, material, casts] = make[kind], mesh = new THREE.InstancedMesh(shape, material, LIMITS[kind]);
      mesh.setColorAt(0, tint.set('#fff'));
      if ((STACKS as readonly string[]).includes(kind)) { mesh.customDepthMaterial = under; mesh.renderOrder = -1; }
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = casts; mesh.receiveShadow = true;
      this.meshes.set(kind, mesh); this.group.add(mesh);
    }
  }
  /** 한 칸에 심은 것을 바로 감춘다. 쓰러지는 나무는 넘겨받아 따로 움직인다. */
  public pull(props: Props, x: number, y: number, keep: boolean): THREE.Group | null {
    const group = keep ? new THREE.Group() : null;
    for (const [kind, batch] of Object.entries(props) as [Kind, Batch][]) {
      if (!STOUT.has(kind)) continue;
      for (let k = 0; k < batch.matrix.length; k += 16) {
        if (Math.floor(batch.matrix[k + 12]!) !== x || Math.floor(batch.matrix[k + 14]!) !== y || batch.matrix[k + 5] === 0) continue;
        if (group) {
          const from = this.meshes.get(kind)!, one = new THREE.InstancedMesh(from.geometry, from.material, 1);
          spot.fromArray(batch.matrix, k); spot.elements[12] = spot.elements[13] = spot.elements[14] = 0;
          one.setMatrixAt(0, spot); one.setColorAt(0, tint.fromArray(batch.color, k / 16 * 3)); one.castShadow = true; one.frustumCulled = false; group.add(one);
        }
        for (const n of [0, 1, 2, 4, 5, 6, 8, 9, 10]) batch.matrix[k + n] = 0;
      }
    }
    return group;
  }
  public set shadows(on: boolean) { for (const mesh of this.meshes.values()) mesh.receiveShadow = on; }
  public fill(all: readonly Props[]): void {
    for (const [kind, mesh] of this.meshes) {
      let n = 0;
      const matrix = mesh.instanceMatrix, color = mesh.instanceColor!;
      for (const props of all) {
        const batch = props[kind];
        if (!batch) continue;
        const room = Math.min(batch.color.length / 3, LIMITS[kind] - n);
        (matrix.array as Float32Array).set(room * 16 === batch.matrix.length ? batch.matrix : batch.matrix.slice(0, room * 16), n * 16);
        (color.array as Float32Array).set(room * 3 === batch.color.length ? batch.color : batch.color.slice(0, room * 3), n * 3);
        n += room;
      }
      mesh.count = n;
      matrix.clearUpdateRanges(); matrix.addUpdateRange(0, n * 16); matrix.needsUpdate = true;
      color.clearUpdateRanges(); color.addUpdateRange(0, n * 3); color.needsUpdate = true;
    }
  }
}
