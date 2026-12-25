import { Container, Graphics } from 'pixi.js';
import { BiomeType, TileObjectType, isCrashLayout, getObjectDefinition, type WorldMap } from '../../core';
import { DOT } from './easel';
import { ART, TILE_PX, clamp, hash, mix, rgb, smoothNoise, type Rgb } from './pixelRefine';

/**
 * 낮은 턱·강·색 있는 숲. 모두 화면 꾸밈이라 이동과 건설을 막지 않는다. 시드와 처음 지형으로만 자리를 정하므로
 * 저장하지 않고, 협동에서도 모두 같은 풍경을 본다. 착륙지 둘레(REACH)는 물건을 피해 정성껏 자리를 잡고,
 * 그 밖은 걸어가 보는 곳만 그때그때 구한다. 화산에서는 강 대신 굳은 용암 줄기가 이어지고 돌이 검다.
 */
const REACH = 27;
/** 도트로 센 타일 한 칸. */
const D = TILE_PX * ART / DOT;
/** 턱의 키와, 땅에서 물까지의 깊이(도트). 높은 절벽은 두지 않는다(2026-12-23 사용자: 입체감만 있으면 된다). */
const CLIFF = 8, BANK = 10, TALLEST = CLIFF + BANK;
const SPAN = REACH * 2 + 1;
/** 거리 격자: 타일 한 칸에 FINE개를 BLOCK칸씩 묶어 두고, 오래 걸으면 BLOCKS개에서 비운다. */
const FINE = 4, BLOCK = 16, GRID = BLOCK * FINE + 1, BLOCKS = 120;
/** 거리 격자 한 칸에 드는 도트. */
const CELL = D / FINE;
/** 지대의 성질을 재는 간격(타일). */
const ZONE = 4;
/** 가장자리 바위와 그늘을 찾아보는 거리(도트). */
const EDGE = 8;

export type Grove = 'green' | 'lemon' | 'amber' | 'plum' | 'teal';

const pack = ([r, g, b]: Rgb): number => ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
const SUNNY = ['#3a2f33', '#6a5650', '#93795f', '#bd9f75', '#dcc294', '#efdcb4'].map(rgb), SHADED = ['#25222f', '#433d4e', '#5f5768', '#7d7382', '#9b919c', '#b9b0b6'].map(rgb);
const BURNT = ['#120d13', '#241a1f', '#3b2a2d', '#573e3b', '#79594c', '#a17a60'].map(rgb), CRUST = ['#2a1d20', '#3a292a', '#4d3734', '#7d2716', '#d24a1b', '#ff8a30', '#ffc65e'].map(rgb);
const HOME = [1, 0, 0, 0] as const;
const WATER = ['#1f3f5c', '#28506f', '#336384', '#437897', '#6b9db3', '#a9cdd3', '#e6f4ee'].map(rgb);

/** 물건을 덜 지나면서 바라는 자리 가까이로 굽이치는 길. `at`번째 줄마다 옆자리 하나를 고른다. */
function wander(want: (at: number) => number, cost: (at: number, lane: number) => number): Float32Array {
  const sum = new Float32Array(SPAN * SPAN), from = new Int8Array(SPAN * SPAN);
  for (let i = 0; i < SPAN; i++) for (let l = 0; l < SPAN; l++) {
    const off = l - REACH - want(i - REACH), here = cost(i - REACH, l - REACH) + off * off * 0.09;
    let best = i ? Infinity : 0, step = 0;
    if (i) for (let s = -1; s <= 1; s++) {
      if (l + s < 0 || l + s >= SPAN) continue;
      const v = sum[(i - 1) * SPAN + l + s]! + (s ? 0.35 : 0);
      if (v < best) { best = v; step = s; }
    }
    sum[i * SPAN + l] = best + here; from[i * SPAN + l] = step;
  }
  let lane = 0;
  for (let l = 1; l < SPAN; l++) if (sum[(SPAN - 1) * SPAN + l]! < sum[(SPAN - 1) * SPAN + lane]!) lane = l;
  let path = new Float32Array(SPAN);
  for (let i = SPAN - 1; i >= 0; i--) { path[i] = lane - REACH + 0.5; lane += from[i * SPAN + lane]!; }
  for (let k = 0; k < 3; k++) path = path.map((v, i) => (path[Math.max(0, i - 1)]! + v * 2 + path[Math.min(SPAN - 1, i + 1)]!) / 4);
  return path;
}

const along = (path: Float32Array, at: number): number => {
  const t = clamp(at + REACH - 0.5, 0, SPAN - 1.001), i = Math.floor(t);
  return path[i]! + (path[i + 1]! - path[i]!) * (t - i);
};

export class Landscape {
  private readonly river: Float32Array;
  private readonly upper: Float32Array;
  private readonly lower: Float32Array;
  /** 처음부터 물건이 있던 칸. 길을 낼 때 피한다. */
  private readonly rooted = new Set<number>();
  /** 그 가운데 나무와 열매 덤불. 물에 서면 밑동 둘레만 작은 섬이 된다. */
  private readonly trees = new Set<number>();
  constructor(private readonly world: WorldMap) {
    const salt = world.seed & 0xffff, wave = (v: number, k: number) => (smoothNoise(v / 7 + 50, k * 9.5, 2100 + salt) - 0.5) * 2;
    for (let y = -REACH; y <= REACH; y++) for (let x = -REACH; x <= REACH; x++) {
      const object = world.isInBounds({ x, y, layer: 0 }) ? world.generator.generateTile(x, y, 0).object : TileObjectType.None;
      if (object !== TileObjectType.None) this.rooted.add(this.id(x, y));
      if (object === TileObjectType.AlienTree || object === TileObjectType.GlowTree || object === TileObjectType.WildBerry) this.trees.add(this.id(x, y));
    }
    const busy = (x: number, y: number): number => (this.trees.has(this.id(x, y)) ? 2 : this.rooted.has(this.id(x, y)) ? 0.8 : 0);
    // 강은 함선 오른쪽을 지나고, 턱은 함선 뒤와 착륙지 아래를 두른다.
    this.river = wander((y) => 8.6 + wave(y, 1) * 4, (y, x) => (busy(x, y) * 2 + busy(x - 1, y) * 1.4 + busy(x + 1, y) * 1.4 + busy(x - 2, y) * 0.5 + busy(x + 2, y) * 0.5 + (x < 7 && Math.abs(y) < 9 ? 5 : 0)) * 0.7);
    this.upper = wander((x) => -4 - 4.5 * Math.exp(-((x / 6.5) ** 2)) + wave(x, 2) * 2, (x, y) => busy(x, y) * 1.1 + busy(x, y + 1) * 0.7 + (Math.abs(x) < 7 && y > -8 ? 6 : 0));
    this.lower = wander((x) => 7.5 + wave(x, 3) * 2.6, (x, y) => busy(x, y) * 1.1 + busy(x, y + 1) * 0.7 + (y < 5 ? 3 : 0));
  }

  private id(x: number, y: number): number { return (y + REACH) * SPAN + x + REACH; }

  /** 강과 두 턱까지의 거리를 성긴 격자에 한 번만 재 두고 사이를 잇는다. 도트마다 잡음을 구하면 폰에서 느리다. */
  private readonly blocks = new Map<number, readonly Float32Array[]>();
  private openBlock: readonly Float32Array[] | null = null;
  private blockKey = NaN;
  private open(bx: number, by: number): readonly Float32Array[] {
    const key = (by + 512) * 1024 + bx + 512;
    if (key !== this.blockKey) {
      let block = this.blocks.get(key);
      if (!block) {
        if (this.blocks.size >= BLOCKS) this.blocks.clear();
        this.blocks.set(key, block = [0, 1, 2].map(() => new Float32Array(GRID * GRID).fill(NaN)));
      }
      this.openBlock = block; this.blockKey = key;
    }
    return this.openBlock!;
  }
  /** 격자점 하나의 거리. 처음 물을 때만 잰다. */
  private node(block: readonly Float32Array[], k: number, bx: number, by: number, j: number): number {
    const known = block[k]![j]!;
    if (!Number.isNaN(known)) return known;
    const px = (j % GRID) / FINE + bx * BLOCK, py = Math.floor(j / GRID) / FINE + by * BLOCK;
    if (k) { const [up, down] = this.measureSteps(px, py); block[1]![j] = up; block[2]![j] = down; } else block[0]![j] = this.measureFlow(px, py);
    return block[k]![j]!;
  }
  private field(k: number, x: number, y: number): number {
    const bx = Math.floor(x / BLOCK), by = Math.floor(y / BLOCK), block = this.open(bx, by), gx = (x - bx * BLOCK) * FINE, gy = (y - by * BLOCK) * FINE, ix = Math.min(GRID - 2, Math.floor(gx)), iy = Math.min(GRID - 2, Math.floor(gy)), u = gx - ix, v = gy - iy, i = iy * GRID + ix;
    return (this.node(block, k, bx, by, i) * (1 - u) + this.node(block, k, bx, by, i + 1) * u) * (1 - v) + (this.node(block, k, bx, by, i + GRID) * (1 - u) + this.node(block, k, bx, by, i + GRID + 1) * u) * v;
  }

  /** 도트로 센 네모(ox, oy부터 W×H)의 물과 높이를 LEVEL·WET에 채운다. 격자 한 칸씩 처리해 바뀌지 않는 곳은 통째로 넘긴다. 모두 같으면 거짓. */
  private survey(ox: number, oy: number, W: number, H: number, stands: (x: number, y: number) => number): boolean {
    const side = BLOCK * FINE, c = CORNERS;
    let first = NaN, varied = false;
    for (let cy = Math.floor(oy / CELL); cy * CELL < oy + H; cy++) for (let cx = Math.floor(ox / CELL); cx * CELL < ox + W; cx++) {
      const bx = Math.floor(cx / side), by = Math.floor(cy / side), block = this.open(bx, by), i = (cy - by * side) * GRID + cx - bx * side;
      for (let k = 0; k < 3; k++) { c[k * 4] = this.node(block, k, bx, by, i); c[k * 4 + 1] = this.node(block, k, bx, by, i + 1); c[k * 4 + 2] = this.node(block, k, bx, by, i + GRID); c[k * 4 + 3] = this.node(block, k, bx, by, i + GRID + 1); }
      const wetAny = c[0]! > 0 || c[1]! > 0 || c[2]! > 0 || c[3]! > 0, upAny = c[4]! > 0 || c[5]! > 0 || c[6]! > 0 || c[7]! > 0, downAny = c[8]! > 0 || c[9]! > 0 || c[10]! > 0 || c[11]! > 0;
      for (let q = 0; q < CELL; q++) {
        const y = cy * CELL + q - oy;
        if (y < 0 || y >= H) continue;
        const v = (q + 0.5) / CELL;
        for (let p = 0; p < CELL; p++) {
          const x = cx * CELL + p - ox;
          if (x < 0 || x >= W) continue;
          const u = (p + 0.5) / CELL, at = (k: number): number => (c[k]! * (1 - u) + c[k + 1]! * u) * (1 - v) + (c[k + 2]! * (1 - u) + c[k + 3]! * u) * v;
          const wet = wetAny && at(0) > 0 && !this.dry((ox + x + 0.5) / D, (oy + y + 0.5) / D, stands), level = (upAny && at(4) > 0 ? CLIFF : downAny && at(8) > 0 ? -CLIFF : 0) - (wet ? BANK : 0);
          WET[y * W + x] = wet ? 1 : 0; LEVEL[y * W + x] = level;
          if (Number.isNaN(first)) first = level; else if (level !== first) varied = true;
        }
      }
    }
    return varied || first === -BANK || first === CLIFF - BANK || first === -CLIFF - BANK;
  }

  private readonly zones = new Map<number, number>();
  /** 그 둘레가 착륙 평원 [0]·화산 [1]·발광 숲 [2]·깊은 암석 [3]인 정도. 지대의 경계에서 부드럽게 바뀐다. */
  private zone(x: number, y: number): readonly [number, number, number, number] {
    if (Math.hypot(x, y) < REACH) return HOME;
    const gx = Math.floor(x / ZONE), gy = Math.floor(y / ZONE), u = x / ZONE - gx, v = y / ZONE - gy, share: [number, number, number, number] = [0, 0, 0, 0];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const key = (gy + j + 512) * 1024 + gx + i + 512, part = (i ? u : 1 - u) * (j ? v : 1 - v);
      let biome = this.zones.get(key);
      if (biome === undefined) this.zones.set(key, biome = this.world.generator.generateTile((gx + i) * ZONE, (gy + j) * ZONE, 0).biome);
      const at: number = biome === BiomeType.LandingPlains ? 0 : biome === BiomeType.VolcanicZone ? 1 : biome === BiomeType.GlowingForest ? 2 : biome === BiomeType.DeepRocks ? 3 : -1;
      if (at >= 0) share[at as 0] += part;
    }
    return share;
  }

  /** 화산 안인지. 여기서는 강이 굳은 용암 줄기가 되고 턱도 검은 돌이다. */
  public burnt(x: number, y: number): boolean { return this.zone(x, y)[1] > 0.5; }
  public glowing(x: number, y: number): number { return this.zone(x, y)[2]; }
  public deep(x: number, y: number): number { return this.zone(x, y)[3]; }
  /** 그 칸의 바위산을 이루는 돌. */
  public rock(x: number, y: number): 'stone' | 'deep' | 'basalt' { const z = this.zone(x + 0.5, y + 0.5); return z[1] > 0.5 ? 'basalt' : z[3] > 0.5 ? 'deep' : 'stone'; }

  /** 강 안쪽이면 양수(기슭에서의 거리, 타일). */
  public flow(x: number, y: number): number { return this.field(0, x, y); }

  /** 큰 강의 가운데 줄. 착륙지에서 다듬은 길이 남북으로 끝까지 이어진다. */
  public riverAt(y: number): number {
    const end = REACH - 5, at = clamp(y, -end, end), base = along(this.river, at);
    if (at === y) return base;
    const salt = 2140 + (this.world.seed & 255), bend = (v: number): number => (smoothNoise(v / 40 + 300, 1.5, salt) - 0.5) * 70 + (smoothNoise(v / 11 + 300, 4.5, salt) - 0.5) * 9;
    return base + (bend(y) - bend(at)) * clamp(Math.abs(y - at) / 12, 0, 1);
  }

  /** 넓은 잡음의 한 높이를 따라가는 줄까지의 거리(타일). 착륙지 둘레에서는 줄이 비켜 간다. */
  private contour(x: number, y: number, size: number, salt: number, level: number, away: number): number {
    const s = salt + (this.world.seed & 255), at = (px: number, py: number): number => {
      const far = clamp((Math.hypot(px, py) - 24) / 30, 0, 1);
      return (smoothNoise(px / size + 300, py / size + 300, s) * 0.8 + smoothNoise(px / size * 2.7 + 300, py / size * 2.7 + 300, s + 1) * 0.2 - level) * (away ? 1 : far) + away * (1 - far);
    };
    const v = at(x, y);
    // 멀리 떨어진 자리는 기울기까지 재지 않는다.
    if (Math.abs(v) > 0.3) return v * size;
    return v / Math.max(0.006, Math.hypot(at(x + 0.5, y) - at(x - 0.5, y), at(x, y + 0.5) - at(x, y - 0.5)));
  }

  private measureFlow(x: number, y: number): number {
    const slope = this.riverAt(y + 0.5) - this.riverAt(y - 0.5), end = REACH - 5;
    const half = 1.75 + (smoothNoise(y / 4 + 60, 3.5, 2110) - 0.5) * 1.1, ragged = (smoothNoise(x * 1.4 + 90, y * 1.4 + 90, 2111) - 0.5) * 0.55;
    let wet = half - Math.abs(x - this.riverAt(y)) / Math.hypot(1, slope);
    // 착륙지의 위아래에서 강이 잠깐 못으로 넓어진다.
    for (const at of [-end, end]) if (Math.abs(y - at) < 4) wet = Math.max(wet, 2.9 - Math.hypot(x - this.riverAt(at), (y - at) * 1.3));
    if (Math.hypot(x, y) < REACH) return wet + ragged;
    // 곳곳의 실개천은 넓은 잡음의 등고선을 따라 굽이치다 큰 강과 만난다.
    const brook = 1.15 + (smoothNoise(x / 6 + 60, y / 6 + 60, 2114) - 0.5) - Math.abs(this.contour(x, y, 46, 2141, 0.5, 0.35));
    // 화산의 문턱에서 물이 말라 끊기고, 안쪽에서는 굳은 용암 줄기로 다시 이어진다.
    const hot = this.zone(x, y)[1];
    return Math.max(wet, brook) + ragged - Math.min(hot, 1 - hot) * 12;
  }

  /** 두 턱 가장자리에서 떨어진 거리. 위 언덕은 [0], 아래 분지는 [1]이고 안쪽이 양수다. */
  private measureSteps(x: number, y: number): readonly [number, number] {
    const ragged = (smoothNoise(x * 0.9 + 70, y * 0.9 + 70, 2112) - 0.5) * 0.9, side = REACH - 4.5 - Math.abs(x) + ragged * 2 + (smoothNoise(y / 5 + 30, x > 0 ? 1.5 : 8.5, 2113) - 0.5) * 7;
    const near = [Math.min(along(this.upper, x) - y + ragged * 0.5, y + REACH - 2 + ragged * 2, side), Math.min(y - along(this.lower, x) + ragged * 0.5, REACH - 2 - y + ragged * 2, side)] as const;
    if (Math.hypot(x, y) < REACH - 4) return near;
    // 바깥의 언덕과 분지도 넓은 잡음의 높은 곳과 낮은 곳이다.
    const hill = clamp(this.contour(x, y, 24, 2143, 0.5, 0), -8, 8);
    return [Math.max(near[0], hill - 4.6 + ragged), Math.max(near[1], -hill - 4.6 + ragged)];
  }

  private step(x: number, y: number): number { return this.field(1, x, y) > 0 ? CLIFF : this.field(2, x, y) > 0 ? -CLIFF : 0; }

  /** 위 언덕과 아래 분지의 가장자리에서 떨어진 거리(안쪽이 양수, 타일). 3D 화면이 땅의 높낮이로 쓴다. */
  public rises(x: number, y: number): readonly [number, number] { return [this.field(1, x, y), this.field(2, x, y)]; }

  /** 땅의 높이(도트). 물은 땅보다 낮다. */
  private height(x: number, y: number): number {
    return this.step(x, y) - (this.isWater(x, y) ? BANK : 0);
  }

  /** 물 위인지. 나무 밑과 사람이 지은 것 밑은 땅으로 남는다. */
  public isWater(x: number, y: number, stands = this.stands): boolean {
    return this.flow(x, y) > 0 && !this.dry(x, y, stands);
  }

  /** 강 안이지만 나무나 건물이 서 있어 땅으로 남는 자리인지. */
  private dry(x: number, y: number, stands: (x: number, y: number) => number): boolean {
    const tx = Math.floor(x), ty = Math.floor(y);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const nx = tx + i, ny = ty + j, dx = Math.max(nx - x, 0, x - nx - 1), dy = Math.max(ny - y, 0, y - ny - 1);
      if (dx > 0.3 || dy > 0.3) continue;
      const kind = stands(nx, ny);
      if (kind === 1 && dx * dx + dy * dy < 0.05) return true;
      if (kind === 2 && ((x - nx - 0.5) / 0.62) ** 2 + ((y - ny - 0.85) / 0.42) ** 2 < 1) return true;
    }
    return false;
  }

  /** 그 칸이 물을 막는 까닭: 0 없음, 1 지은 건물, 2 나무 밑동. */
  private readonly stands = (x: number, y: number): number => {
    const object = this.world.getTile({ x, y, layer: 0 }).object;
    if (object === TileObjectType.BuildingPart || (object !== TileObjectType.None && getObjectDefinition(object).isPlayerBuilt)) return 1;
    return this.rootedTree(x, y) ? 2 : 0;
  };

  private readonly wild = new Map<number, boolean>();
  /** 처음부터 나무나 열매 덤불이 있던 칸인지. 베어 내도 물길이 바뀌지 않는다. */
  private rootedTree(x: number, y: number): boolean {
    if (Math.abs(x) <= REACH && Math.abs(y) <= REACH) return this.trees.has(this.id(x, y));
    const key = (y + 512) * 1024 + x + 512;
    let tree = this.wild.get(key);
    if (tree === undefined) {
      if (this.wild.size > 20000) this.wild.clear();
      const object = this.world.isInBounds({ x, y, layer: 0 }) ? this.world.generator.generateTile(x, y, 0).object : TileObjectType.None;
      this.wild.set(key, tree = object === TileObjectType.AlienTree || object === TileObjectType.GlowTree || object === TileObjectType.WildBerry);
    }
    return tree;
  }

  /** 그 타일의 폭포. 강이 턱을 넘는 자리마다 하나씩이다. */
  public fallsAt(tx: number, ty: number): readonly { readonly x: number; readonly y: number; readonly drop: number }[] {
    const falls: { x: number; y: number; drop: number }[] = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = tx + (i + 0.5) / 4, y = ty + (j + 0.5) / 4;
      if (this.flow(x, y) > 0.1 && this.step(x, y - 0.125) - this.step(x, y + 0.125) >= CLIFF) falls.push({ x, y, drop: CLIFF / D });
    }
    return falls;
  }

  /** 물이 흐르는 쪽. 큰 강은 아래로, 실개천은 기슭을 따라 흐른다. */
  public drift(x: number, y: number): readonly [number, number] {
    const dx = this.flow(x + 0.4, y) - this.flow(x - 0.4, y), dy = this.flow(x, y + 0.4) - this.flow(x, y - 0.4), slope = this.riverAt(y + 0.5) - this.riverAt(y - 0.5);
    let ax = -dy, ay = dx;
    if (Math.abs(x - this.riverAt(y)) < 3 || Math.hypot(ax, ay) < 0.08) { ax = slope; ay = 1; }
    const size = Math.hypot(ax, ay), turn = ay < 0 ? -1 : 1;
    return [ax / size * turn, ay / size * turn];
  }

  /** 강이나 턱이 가까운지. 연못과 풀포기가 겹치지 않게 한다. */
  public near(x: number, y: number, room = 2.4): boolean {
    return this.flow(x, y) > -room || Math.abs(this.field(1, x, y)) < room || Math.abs(this.field(2, x, y)) < room;
  }

  public nearStep(x: number, y: number): boolean { return Math.abs(this.field(1, x, y)) < 3 || Math.abs(this.field(2, x, y)) < 3; }

  /** 턱이나 기슭의 앞면인지. 풀이 돌벽에서 자라지 않게 한다. */
  public isFace(x: number, y: number): boolean {
    const here = this.height(x, y);
    for (let k = 2; k <= TALLEST; k += 3) if (this.height(x, y - k / D) - here >= k) return true;
    return false;
  }

  private readonly groves = new Map<number, Grove>();
  /** 그 자리 나무의 빛깔. */
  public grove(x: number, y: number): Grove {
    const key = (y + 512) * 1024 + x + 512;
    let grove = this.groves.get(key);
    if (grove === undefined) this.groves.set(key, grove = this.pickGrove(x, y));
    return grove;
  }

  private pickGrove(x: number, y: number): Grove {
    const v = smoothNoise(x / 6 + 40, y / 5 + 40, 2121 + (this.world.seed & 255)), stray = hash(Math.floor(x), Math.floor(y), 2122);
    if (stray > 0.86) return stray > 0.965 ? 'plum' : stray > 0.9 ? 'lemon' : 'teal';
    return v < 0.4 ? 'teal' : v < 0.5 ? 'green' : v < 0.58 ? 'lemon' : v < 0.74 ? 'amber' : 'plum';
  }

  /** 풀빛이 밝은 평원인지(1). 발광 숲은 본래의 푸른 풀빛을 지킨다(0). */
  public here(x: number, y: number): number { return this.zone(x, y)[0]; }

  /** 땅의 풀이 노랗게 물든 정도(0~1). */
  public gold(x: number, y: number): number {
    const v = smoothNoise(x / 6 + 40, y / 5 + 40, 2121 + (this.world.seed & 255)) * 0.75 + smoothNoise(x / 2.4 + 40, y / 1.8 + 40, 2123) * 0.25;
    return clamp((v - 0.47) * 7, 0, 1) * this.here(x, y);
  }

  /** 타일 한 칸에 걸치는 턱·물·기슭 바위를 땅 위에 덧그린다. */
  public paint(ctx: CanvasRenderingContext2D, wx: number, wy: number, dx: number, dy: number, sun: (x: number, y: number) => number): void {
    if (!this.near(wx + 0.5, wy + 0.5, 3)) return;
    const edge = EDGE, W = D + edge * 2, H = D + TALLEST + edge * 2, up = TALLEST + edge, level = LEVEL, wet = WET;
    const ox = wx * D - edge, oy = wy * D - up;
    const kinds = new Map<number, number>(), stands = (x: number, y: number): number => {
      const key = (y - wy + 8) * 32 + x - wx + 8;
      let kind = kinds.get(key);
      if (kind === undefined) kinds.set(key, kind = this.stands(x, y));
      return kind;
    };
    if (!this.survey(ox, oy, W, H, stands)) return;
    // 여덟 도트씩 묶어 높이가 바뀌는 묶음을 표시해 둔다. 둘레가 고른 자리는 가장자리를 찾지 않는다.
    const span = W / 8, rows = Math.ceil(H / 8);
    for (let j = 0; j < rows; j++) for (let i = 0; i < span; i++) {
      const base = level[j * 8 * W + i * 8]!;
      let mixed = 0;
      for (let y = j * 8; y < Math.min(H, j * 8 + 8) && !mixed; y++) for (let x = i * 8; x < i * 8 + 8; x++) if (level[y * W + x] !== base) { mixed = 1; break; }
      TONES[j * span + i] = base; MIXED[j * span + i] = mixed;
    }
    const flat = (x: number, y: number): boolean => {
      const a = x >> 3, b = y >> 3, base = TONES[b * span + a]!;
      for (let j = Math.max(0, b - 1); j <= Math.min(rows - 1, b + 1); j++) for (let i = Math.max(0, a - 1); i <= Math.min(span - 1, a + 1); i++) if (MIXED[j * span + i] || TONES[j * span + i] !== base) return false;
      return true;
    };
    const sheet = usePatch(), out = sheet.dots, light = sun(wx + 0.5, wy + 0.5), burnt = this.burnt(wx + 0.5, wy + 0.5);
    this.stones = burnt ? BURNT : null;
    out.fill(0);
    let any = false;
    for (let x = edge; x < edge + D; x++) {
      // 위에서 아래로 훑으며, 위쪽 높은 땅의 앞면이 어디까지 내려오는지 잰다.
      let front = -99, tall = 0, depth = 0, fall = false, splash = 99, foot = 99;
      for (let y = 1; y < up + D; y++) {
        const i = y * W + x, here = level[i]!, before = level[i - W]!;
        front--;
        if (before - 1 > front) { front = before - 1; depth = 0; tall = before - here; fall = wet[i - W] === 1; } else depth++;
        const face = front >= here;
        if (face && fall) splash = 0; else splash++;
        if (face) foot = 0; else foot++;
        if (y < up) continue;
        const gx = ox + x, gy = oy + y, at = (y - up) * D + x - edge;
        let color: number | null = null;
        if (face) color = fall ? this.fallDot(gx, depth, tall, burnt ? CRUST : WATER) : this.stoneDot(gx, gy, depth, tall, light);
        else {
          // 가장자리에 둘린 바위. 낮은 쪽까지의 거리로 두께를 정한다.
          let drop = 0, away = 9, shade = false, river = false;
          if (!flat(x, y)) for (let r = 1; r <= edge - 1 && !drop; r++) for (const [sx, sy] of AROUND) {
            const j = i + sy * r * W + sx * r, d = here - level[j]!;
            if (d >= CLIFF && !wet[i]) { drop = d; away = r; river = wet[j] === 1; break; }
            if (d <= -CLIFF && sx < 0 && r < 5) shade = true;
          }
          if (drop && this.rim(gx, gy, away, river)) color = this.capDot(gx, gy, away, light);
          else if (wet[i]) color = burnt ? this.crustDot(gx, gy, splash) : this.waterDot(gx, gy, splash, shade);
          else if (shade || foot < 4) color = 0x5a30200c;
        }
        if (color !== null) { out[at] = color; any = true; }
      }
    }
    if (!any) return;
    sheet.ctx.putImageData(sheet.image, 0, 0);
    ctx.drawImage(sheet.canvas, dx, dy, D * DOT, D * DOT);
  }

  /** 그 자리의 바위 덩어리 번호와, 덩어리 안에서의 자리(0~1). */
  private block(gx: number, gy: number, size: number): readonly [number, number] {
    const v = (gx + smoothNoise(gx / 9 + 300, gy / 14 + 300, 2130) * 9 + gy * 0.12) / size, n = Math.floor(v);
    return [n, v - n];
  }

  private rim(gx: number, gy: number, away: number, river: boolean): boolean {
    const [n] = this.block(gx + gy, gy, 10), thick = (river ? 3.6 : 1.6) + hash(n, 1, 2131) * (river ? 3.4 : 2);
    // 물가는 굵은 바위가 이어지고, 턱 위는 군데군데 풀이 끝까지 자란다.
    return away <= thick && (river || hash(n, 2, 2131) > 0.45);
  }

  /** 화산에서 칠하는 동안의 돌빛. */
  private stones: readonly Rgb[] | null = null;
  private tones(gx: number, gy: number, light: number): readonly Rgb[] {
    return this.stones ?? (light + (smoothNoise(gx / 40 + 80, gy / 30 + 80, 2132) - 0.5) * 0.5 > 0.42 ? SUNNY : SHADED);
  }

  private capDot(gx: number, gy: number, away: number, light: number): number {
    const [n, u] = this.block(gx + gy, gy, 10), t = this.tones(gx, gy, light);
    return pack(u < 0.12 ? t[1]! : t[clamp(3 + (u < 0.45 ? 1 : 0) + (away > 3 ? 1 : 0) + (hash(n, 3, 2131) > 0.6 ? 0 : -1), 2, 5)]!);
  }

  private stoneDot(gx: number, gy: number, depth: number, tall: number, light: number): number {
    const [n, u] = this.block(gx, gy, 11), t = this.tones(gx, gy - depth, light), k = depth / tall;
    // 덩어리마다 비스듬히 갈라진 면이 볕과 그늘로 나뉜다.
    const facet = u - 0.35 - hash(n, 4, 2131) * 0.3 + k * (hash(n, 5, 2131) - 0.4) * 0.7;
    let tone = u < 0.09 || (hash(n, 6, 2131) > 0.55 && Math.abs(k - 0.3 - hash(n, 7, 2131) * 0.4 - u * 0.12) < 0.035) ? 0 : facet < 0 ? 3 : 2;
    if (depth < 2) tone += 1;
    if (k > 0.7 && tone) tone -= 1;
    if (tone && hash(gx >> 1, gy >> 1, 2133) > 0.9) tone += tone > 2 ? -1 : 1;
    // 발치의 이끼
    if (!this.stones && k > 0.8 && smoothNoise(gx / 7 + 20, 4.5, 2134) > 0.6) return pack(mix(t[1]!, [84, 112, 52], 0.65));
    return pack(t[clamp(tone, 0, 5)]!);
  }

  private fallDot(gx: number, depth: number, tall: number, tones: readonly Rgb[]): number {
    const v = hash(gx >> 1, 1, 2135) * 0.6 + hash(gx >> 1, depth >> 2, 2135) * 0.4;
    return pack(tones[depth < 2 || depth > tall - 3 ? 6 : v > 0.66 ? 6 : v > 0.42 ? 5 : v > 0.22 ? 4 : 3]!);
  }

  /** 굳은 용암 줄기. 검은 껍질 조각 사이로만 붉은 속이 비쳐, 건널 수 없는 진짜 용암과 구별된다. */
  private crustDot(gx: number, gy: number, splash: number): number {
    const size = 14, x = gx + (smoothNoise(gx / 6 + 200, gy / 6 + 200, 2160) - 0.5) * 6, y = gy + (smoothNoise(gx / 6 + 200, gy / 6 + 200, 2161) - 0.5) * 6, cx = Math.floor(x / size), cy = Math.floor(y / size);
    let d1 = 1e9, d2 = 1e9, id = 0;
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      const d = Math.hypot(x - (i + 0.15 + hash(i, j, 2162) * 0.7) * size, y - (j + 0.15 + hash(i, j, 2163) * 0.7) * size);
      if (d < d1) { d2 = d1; d1 = d; id = hash(i, j, 2164); } else if (d < d2) d2 = d;
    }
    const gap = d2 - d1, glow = smoothNoise(gx / 22 + 200, gy / 16 + 200, 2165);
    if (splash < 5) return pack(CRUST[splash < 2 ? 6 : 5]!);
    if (gap < 1.3) return pack(CRUST[glow > 0.66 ? 5 : glow > 0.4 ? 4 : 3]!);
    if (gap < 2.4 && glow > 0.55) return pack(CRUST[3]!);
    return pack(CRUST[id > 0.6 ? 2 : id > 0.25 ? 1 : 0]!);
  }

  private waterDot(gx: number, gy: number, splash: number, shade: boolean): number {
    const deep = this.flow((gx + 0.5) / D, (gy + 0.5) / D), v = smoothNoise(gx / 7 + 200, gy / 3.4 + 200, 2136) * 0.6 + smoothNoise(gx / 2.8 + 200, gy / 1.6 + 200, 2137) * 0.4;
    if (splash < 12 && v + (12 - splash) * 0.035 > 0.66) return pack(WATER[splash < 5 ? 6 : 5]!);
    if (deep < 0.13 && v > 0.5) return pack(WATER[6]!);
    const stones = smoothNoise(gx / 5 + 400, gy / 4 + 400, 2138);
    let tone = v > 0.72 ? 4 : v > 0.56 ? 3 : v > 0.38 ? 2 : 1;
    if (shade) tone = Math.max(0, tone - 1);
    // 얕은 곳에는 바닥의 자갈이 비친다.
    return pack(deep < 0.8 && stones > 0.62 ? mix(WATER[tone]!, [142, 124, 118], 0.42) : WATER[tone]!);
  }
}

const AROUND = [[-1, 0], [1, 0], [0, 1], [0, -1], [-0.7, 0.7], [0.7, 0.7]].map(([x, y]) => [Math.round(x!), Math.round(y!)] as const);
const LEVEL = new Int8Array((D + EDGE * 2) * (D + TALLEST + EDGE * 2)), WET = new Uint8Array(LEVEL.length), TONES = new Int8Array(64), MIXED = new Uint8Array(64), CORNERS = new Float64Array(12);
interface Patch { readonly canvas: HTMLCanvasElement; readonly ctx: CanvasRenderingContext2D; readonly image: ImageData; readonly dots: Uint32Array }
let patch: Patch | null = null;
function usePatch(): Patch {
  if (patch) return patch;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = D;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(D, D);
  return patch = { canvas, ctx, image, dots: new Uint32Array(image.data.buffer) };
}

let current: Landscape | null = null, made: WorldMap | null = null;
/** 지금 월드의 풍경. 예전 배치의 월드에는 없다. */
export const landscape = (): Landscape | null => current;
export function useLandscape(world: WorldMap): void {
  if (made === world) return;
  made = world;
  current = isCrashLayout(world.generator.layout) ? new Landscape(world) : null;
}

/** 물살은 1초에 이만큼만 새로 그린다. 도트가 또박또박 움직이고 폰도 가볍다. */
const BEAT = 1 / 14;
/** 물 한 칸에 떠 있는 것의 수. */
const DRIFTERS = 2;

/** 강물의 물살·반짝임·떠가는 잎과 폭포. 자리는 시간만으로 정해진다. */
export class RiverLayer {
  public readonly container = new Container();
  private readonly g = new Graphics();
  private time = 0;
  private since = 1;
  /** 물이 닿는 칸의 흐르는 쪽과 폭포. 물이 없는 칸은 null. */
  private readonly cells = new Map<number, { readonly dir: readonly [number, number]; readonly falls: ReturnType<Landscape['fallsAt']>; readonly steps: boolean; readonly burnt: boolean } | null>();
  private cellsOf: Landscape | null = null;

  constructor() { this.container.addChild(this.g); }

  /** 화면 범위는 타일이다. `lively`가 거짓이면(낮은 품질) 그려 둔 강만 남긴다. */
  public update(dt: number, left: number, top: number, right: number, bottom: number, layer: number, lively: boolean, walkers: ReadonlyArray<{ readonly x: number; readonly y: number }>): void {
    const land = landscape();
    this.container.visible = layer === 0 && lively && land !== null;
    if (!this.container.visible || !land) return;
    this.time += dt; this.since += dt;
    if (this.since < BEAT) return;
    this.since = 0;
    const g = this.g.clear(), t = this.time, snap = (v: number) => Math.round(v * TILE_PX), seen = (x: number, y: number) => x > left - 1 && x < right + 1 && y > top - 1 && y < bottom + 1;
    if (this.cellsOf !== land || this.cells.size > 12000) { this.cells.clear(); this.cellsOf = land; }
    for (let ty = Math.floor(top) - 1; ty <= bottom; ty++) for (let tx = Math.floor(left) - 1; tx <= right; tx++) {
      const key = (ty + 512) * 1024 + tx + 512;
      let cell = this.cells.get(key);
      if (cell === undefined) this.cells.set(key, cell = land.flow(tx + 0.5, ty + 0.5) > -0.6 ? { dir: land.drift(tx + 0.5, ty + 0.5), falls: land.fallsAt(tx, ty), steps: land.nearStep(tx + 0.5, ty + 0.5), burnt: land.burnt(tx + 0.5, ty + 0.5) } : null);
      if (!cell) continue;
      for (let i = 0; i < DRIFTERS; i++) {
        // 하나가 짧게 떠내려가며 나타났다 사라지고, 다음 번에는 다른 자리에서 다시 나타난다.
        const id = key * DRIFTERS + i, turn = hash(id, 1, 2150) + t * (0.28 + hash(id, 2, 2150) * 0.16), round = Math.floor(turn), run = turn - round, fade = Math.sin(run * Math.PI);
        const go = (run - 0.5) * 2.4, x = tx + hash(id, round, 2153) + cell.dir[0] * go, y = ty + hash(id, round, 2154) + cell.dir[1] * go;
        if (!seen(x, y) || land.flow(x, y - BANK / D) <= 0 || land.flow(x, y + 0.35) <= 0 || !land.isWater(x, y) || (cell.steps && land.isFace(x, y))) continue;
        const kind = Math.floor(hash(id, round, 2155) * 23), long = kind % 5;
        if (cell.burnt) {
          // 껍질 틈에서 불씨가 떠오르고, 붉은 속이 천천히 밝아졌다 어두워진다.
          if (kind < 9) g.rect(snap(tx + hash(id, round, 2153)), snap(ty + hash(id, round, 2154) - run * 1.6), 1, 1).fill({ color: kind < 4 ? 0xffd27a : 0xff7a2a, alpha: fade });
          else g.rect(snap(x), snap(y), 2 + long, 1).fill({ color: 0xff6a22, alpha: fade * 0.5 });
          continue;
        }
        if (kind === 0) g.rect(snap(x), snap(y), 2, 1).fill({ color: [0xf2c94c, 0xe08a3c, 0xc98ad0][id % 3]!, alpha: Math.min(1, fade * 3) });
        else if (kind < 7) {
          // 십자로 반짝이는 볕
          if (fade > 0.75) g.rect(snap(x) - 1, snap(y), 3, 1).fill({ color: 0xffffff, alpha: 0.9 }).rect(snap(x), snap(y) - 1, 1, 3).fill({ color: 0xffffff, alpha: 0.9 });
        } else if (kind < 14 && Math.abs(cell.dir[1]) > 0.6) g.rect(snap(x), snap(y), 1, 3 + long).fill({ color: 0xd9eef0, alpha: fade * 0.5 });
        else g.rect(snap(x), snap(y), 3 + long, 1).fill({ color: 0x9cc8d6, alpha: fade * 0.6 });
      }
      cell.falls.forEach(({ x, y, drop }, i) => {
        if (!land.isWater(x, y - 0.3)) return;
        const id = key * 16 + i;
        for (let k = 0; k < 2; k++) {
          const run = (hash(id, k, 2151) + t * 1.5) % 1;
          g.rect(snap(x), snap(y + run * (drop - 0.2)), hash(id, k, 2152) > 0.5 ? 2 : 1, 4).fill({ color: cell.burnt ? 0xffd27a : 0xffffff, alpha: 0.75 });
        }
        const puff = (hash(id, 5, 2151) + t * 0.8) % 1;
        g.rect(snap(x + (hash(id, 6, 2151) - 0.5) * 0.5), snap(y + drop + puff * 0.7), 3, 2).fill({ color: cell.burnt ? 0xff8a30 : 0xf2fbf8, alpha: (1 - puff) * 0.8 });
      });
    }
    for (const w of walkers) {
      if (!seen(w.x, w.y) || !land.isWater(w.x, w.y + 0.35) || land.burnt(w.x, w.y)) continue;
      const turn = (t * 0.9) % 1;
      g.ellipse(w.x * TILE_PX, (w.y + 0.4) * TILE_PX, 4 + turn * 8, 1.8 + turn * 3.6).stroke({ width: 1, color: 0xe6f6f2, alpha: (1 - turn) * 0.7 });
    }
  }

  public dispose(): void { this.container.destroy({ children: true }); }
}
