import { Container, Graphics } from 'pixi.js';
import { TileObjectType, isCrashLayout, getObjectDefinition, type WorldMap } from '../../core';
import { DOT } from './easel';
import { ART, TILE_PX, clamp, hash, mix, rgb, smoothNoise, type Rgb } from './pixelRefine';

/**
 * 낮은 턱·강·색 있는 숲. 모두 화면 꾸밈이라 이동과 건설을 막지 않는다. 시드와 처음 지형으로만 자리를 정하므로
 * 저장하지 않고, 협동에서도 모두 같은 풍경을 본다. 지금은 착륙지 둘레(REACH)에만 있다.
 */
const REACH = 27;
/** 도트로 센 타일 한 칸. */
const D = TILE_PX * ART / DOT;
/** 턱의 키와, 땅에서 물까지의 깊이(도트). 높은 절벽은 두지 않는다(2026-12-23 사용자: 입체감만 있으면 된다). */
const CLIFF = 8, BANK = 10, TALLEST = CLIFF + BANK;
const SPAN = REACH * 2 + 1;
/** 거리 격자: 타일 한 칸에 FINE개. */
const FINE = 5, GRID = (SPAN + 2) * FINE;
/** 가장자리 바위와 그늘을 찾아보는 거리(도트). */
const EDGE = 8;

export type Grove = 'green' | 'lemon' | 'amber' | 'plum' | 'teal';

const pack = ([r, g, b]: Rgb): number => ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
const SUNNY = ['#3a2f33', '#6a5650', '#93795f', '#bd9f75', '#dcc294', '#efdcb4'].map(rgb), SHADED = ['#25222f', '#433d4e', '#5f5768', '#7d7382', '#9b919c', '#b9b0b6'].map(rgb);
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
  /** 폭포가 떨어지는 자리(타일)와 높이. */
  public readonly falls: ReadonlyArray<{ readonly x: number; readonly y: number; readonly drop: number }>;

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
    const falls: { x: number; y: number; drop: number }[] = [];
    for (let i = -REACH * 4; i < REACH * 4; i++) {
      const x = i / 4;
      for (const edge of [this.upper, this.lower]) {
        const y = along(edge, x);
        if (this.flow(x, y) > 0.1 && this.height(x, y - 0.6) - this.height(x, y + 0.6) >= CLIFF) falls.push({ x, y, drop: CLIFF / D });
      }
    }
    this.falls = falls;
  }

  private id(x: number, y: number): number { return (y + REACH) * SPAN + x + REACH; }

  /** 강과 두 턱까지의 거리를 성긴 격자에 한 번만 재 두고 사이를 잇는다. 도트마다 잡음을 구하면 폰에서 느리다. */
  private readonly fields = [0, 1, 2].map(() => new Float32Array(GRID * GRID).fill(NaN));
  private field(k: number, x: number, y: number): number {
    const gx = clamp((x + REACH + 1) * FINE, 0, GRID - 1.001), gy = clamp((y + REACH + 1) * FINE, 0, GRID - 1.001), ix = Math.floor(gx), iy = Math.floor(gy), u = gx - ix, v = gy - iy, i = iy * GRID + ix, f = this.fields[k]!;
    if (Number.isNaN(f[i]! + f[i + 1]! + f[i + GRID]! + f[i + GRID + 1]!)) for (const j of [i, i + 1, i + GRID, i + GRID + 1]) {
      if (!Number.isNaN(f[j]!)) continue;
      const px = (j % GRID) / FINE - REACH - 1, py = Math.floor(j / GRID) / FINE - REACH - 1;
      if (k) { const [up, down] = this.measureSteps(px, py); this.fields[1]![j] = up; this.fields[2]![j] = down; } else f[j] = this.measureFlow(px, py);
    }
    return (f[i]! * (1 - u) + f[i + 1]! * u) * (1 - v) + (f[i + GRID]! * (1 - u) + f[i + GRID + 1]! * u) * v;
  }

  /** 강 안쪽이면 양수(기슭에서의 거리, 타일). 두 끝은 못으로 끝난다. */
  public flow(x: number, y: number): number { return Math.abs(x) > REACH || Math.abs(y) > REACH ? -9 : this.field(0, x, y); }

  private measureFlow(x: number, y: number): number {
    const top = -REACH + 5, bottom = REACH - 5, at = clamp(y, top, bottom), slope = along(this.river, at + 0.5) - along(this.river, at - 0.5);
    const half = 1.75 + (smoothNoise(at / 4 + 60, 3.5, 2110) - 0.5) * 1.1, ragged = (smoothNoise(x * 1.4 + 90, y * 1.4 + 90, 2111) - 0.5) * 0.55;
    const body = half - Math.abs(x - along(this.river, at)) / Math.hypot(1, slope) - (y === at ? 0 : 9);
    const pool = Math.max(2.9 - Math.hypot(x - along(this.river, top), (y - top) * 1.3), 2.9 - Math.hypot(x - along(this.river, bottom), (y - bottom) * 1.3));
    return Math.max(body, pool) + ragged;
  }

  /** 두 턱 가장자리에서 떨어진 거리. 위 언덕은 [0], 아래 분지는 [1]이고 안쪽이 양수다. */
  private measureSteps(x: number, y: number): readonly [number, number] {
    const ragged = (smoothNoise(x * 0.9 + 70, y * 0.9 + 70, 2112) - 0.5) * 0.9, side = REACH - 4.5 - Math.abs(x) + ragged * 2 + (smoothNoise(y / 5 + 30, x > 0 ? 1.5 : 8.5, 2113) - 0.5) * 7;
    return [Math.min(along(this.upper, x) - y + ragged * 0.5, y + REACH - 2 + ragged * 2, side), Math.min(y - along(this.lower, x) + ragged * 0.5, REACH - 2 - y + ragged * 2, side)];
  }

  /** 땅의 높이(도트). 물은 땅보다 낮다. */
  private height(x: number, y: number): number {
    return (this.field(1, x, y) > 0 ? CLIFF : this.field(2, x, y) > 0 ? -CLIFF : 0) - (this.isWater(x, y) ? BANK : 0);
  }

  /** 물 위인지. 나무 밑과 사람이 지은 것 밑은 땅으로 남는다. */
  public isWater(x: number, y: number, stands = this.stands): boolean {
    if (this.flow(x, y) <= 0) return false;
    const tx = Math.floor(x), ty = Math.floor(y);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const nx = tx + i, ny = ty + j, dx = Math.max(nx - x, 0, x - nx - 1), dy = Math.max(ny - y, 0, y - ny - 1);
      if (dx > 0.3 || dy > 0.3) continue;
      const kind = stands(nx, ny);
      if (kind === 1 && dx * dx + dy * dy < 0.05) return false;
      if (kind === 2 && ((x - nx - 0.5) / 0.62) ** 2 + ((y - ny - 0.85) / 0.42) ** 2 < 1) return false;
    }
    return true;
  }

  /** 그 칸이 물을 막는 까닭: 0 없음, 1 지은 건물, 2 나무 밑동. */
  private readonly stands = (x: number, y: number): number => {
    const object = this.world.getTile({ x, y, layer: 0 }).object;
    if (object === TileObjectType.BuildingPart || (object !== TileObjectType.None && getObjectDefinition(object).isPlayerBuilt)) return 1;
    return Math.abs(x) <= REACH && Math.abs(y) <= REACH && this.trees.has(this.id(x, y)) ? 2 : 0;
  };

  /** 강이나 턱이 가까운지. 연못과 풀포기가 겹치지 않게 한다. */
  public near(x: number, y: number, room = 2.4): boolean {
    if (Math.abs(x) > REACH || Math.abs(y) > REACH) return false;
    return this.flow(x, y) > -room || Math.abs(this.field(1, x, y)) < room || Math.abs(this.field(2, x, y)) < room;
  }

  /** 턱이나 기슭의 앞면인지. 풀이 돌벽에서 자라지 않게 한다. */
  public isFace(x: number, y: number): boolean {
    const here = this.height(x, y);
    for (let k = 2; k <= TALLEST; k += 3) if (this.height(x, y - k / D) - here >= k) return true;
    return false;
  }

  private readonly groves = new Map<number, Grove | null>();
  /** 이 둘레의 나무 빛깔. 풍경이 없는 곳이면 null. */
  public grove(x: number, y: number): Grove | null {
    if (Math.abs(x) > REACH || Math.abs(y) > REACH) return null;
    const id = this.id(x, y);
    let grove = this.groves.get(id);
    if (grove === undefined) this.groves.set(id, grove = this.pickGrove(x, y));
    return grove;
  }

  private pickGrove(x: number, y: number): Grove | null {
    if (Math.hypot(x, y) > REACH - 5 + hash(Math.floor(x), Math.floor(y), 2120) * 5) return null;
    const v = smoothNoise(x / 6 + 40, y / 5 + 40, 2121 + (this.world.seed & 255)), stray = hash(Math.floor(x), Math.floor(y), 2122);
    if (stray > 0.86) return stray > 0.965 ? 'plum' : stray > 0.9 ? 'lemon' : 'teal';
    return v < 0.4 ? 'teal' : v < 0.5 ? 'green' : v < 0.58 ? 'lemon' : v < 0.74 ? 'amber' : 'plum';
  }

  /** 풍경이 있는 둘레인지(1)와 바깥(0). 가장자리에서 흐려진다. */
  public here(x: number, y: number): number { return clamp((REACH - 2 - Math.hypot(x, y)) / 5, 0, 1); }

  /** 땅의 풀이 노랗게 물든 정도(0~1). */
  public gold(x: number, y: number): number {
    const v = smoothNoise(x / 6 + 40, y / 5 + 40, 2121 + (this.world.seed & 255)) * 0.75 + smoothNoise(x / 2.4 + 40, y / 1.8 + 40, 2123) * 0.25;
    return clamp((v - 0.47) * 7, 0, 1) * clamp((REACH - 3 - Math.hypot(x, y)) / 5, 0, 1);
  }

  /** 타일 한 칸에 걸치는 턱·물·기슭 바위를 땅 위에 덧그린다. */
  public paint(ctx: CanvasRenderingContext2D, wx: number, wy: number, dx: number, dy: number, sun: (x: number, y: number) => number): void {
    if (Math.abs(wx) > REACH + 1 || Math.abs(wy) > REACH + 1 || !this.near(wx + 0.5, wy + 0.5, 3)) return;
    const edge = EDGE, W = D + edge * 2, H = D + TALLEST + edge * 2, up = TALLEST + edge, level = LEVEL, wet = WET;
    const ox = wx * D - edge, oy = wy * D - up;
    const kinds = new Map<number, number>(), stands = (x: number, y: number): number => {
      const key = (y - wy + 8) * 32 + x - wx + 8;
      let kind = kinds.get(key);
      if (kind === undefined) kinds.set(key, kind = this.stands(x, y));
      return kind;
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = (ox + x + 0.5) / D, py = (oy + y + 0.5) / D, i = y * W + x, w = this.isWater(px, py, stands);
      wet[i] = w ? 1 : 0;
      level[i] = (this.field(1, px, py) > 0 ? CLIFF : this.field(2, px, py) > 0 ? -CLIFF : 0) - (w ? BANK : 0);
    }
    const sheet = usePatch(), out = sheet.dots, light = sun(wx + 0.5, wy + 0.5);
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
        if (face) color = fall ? this.fallDot(gx, depth, tall) : this.stoneDot(gx, gy, depth, tall, light);
        else {
          // 가장자리에 둘린 바위. 낮은 쪽까지의 거리로 두께를 정한다.
          let drop = 0, away = 9, shade = false, river = false;
          for (let r = 1; r <= edge - 1 && !drop; r++) for (const [sx, sy] of AROUND) {
            const j = i + sy * r * W + sx * r, d = here - level[j]!;
            if (d >= CLIFF && !wet[i]) { drop = d; away = r; river = wet[j] === 1; break; }
            if (d <= -CLIFF && sx < 0 && r < 5) shade = true;
          }
          if (drop && this.rim(gx, gy, away, river)) color = this.capDot(gx, gy, away, light);
          else if (wet[i]) color = this.waterDot(gx, gy, splash, shade);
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

  private tones(gx: number, gy: number, light: number): readonly Rgb[] {
    return light + (smoothNoise(gx / 40 + 80, gy / 30 + 80, 2132) - 0.5) * 0.5 > 0.42 ? SUNNY : SHADED;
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
    if (k > 0.8 && smoothNoise(gx / 7 + 20, 4.5, 2134) > 0.6) return pack(mix(t[1]!, [84, 112, 52], 0.65));
    return pack(t[clamp(tone, 0, 5)]!);
  }

  private fallDot(gx: number, depth: number, tall: number): number {
    const v = hash(gx >> 1, 1, 2135) * 0.6 + hash(gx >> 1, depth >> 2, 2135) * 0.4;
    return pack(WATER[depth < 2 || depth > tall - 3 ? 6 : v > 0.66 ? 6 : v > 0.42 ? 5 : v > 0.22 ? 4 : 3]!);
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

  public riverAt(y: number): number { return along(this.river, clamp(y, -REACH + 5, REACH - 5)); }
}

const AROUND = [[-1, 0], [1, 0], [0, 1], [0, -1], [-0.7, 0.7], [0.7, 0.7]].map(([x, y]) => [Math.round(x!), Math.round(y!)] as const);
const LEVEL = new Int8Array((D + EDGE * 2) * (D + TALLEST + EDGE * 2)), WET = new Uint8Array(LEVEL.length);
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
const DRIFTERS = 230;

/** 강물의 물살·반짝임·떠가는 잎과 폭포. 자리는 시간만으로 정해진다. */
export class RiverLayer {
  public readonly container = new Container();
  private readonly g = new Graphics();
  private time = 0;
  private since = 1;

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
    const length = REACH * 2 - 6;
    for (let i = 0; i < DRIFTERS; i++) {
      const run = (hash(i, 1, 2150) + t * (0.02 + hash(i, 2, 2150) * 0.012)) % 1, y = -REACH + 3 + run * length;
      if (y < top - 1 || y > bottom + 1) continue;
      const x = land.riverAt(y) + (hash(i, 3, 2150) - 0.5) * 3.1 + Math.sin(t * 0.5 + i) * 0.08;
      if (!seen(x, y) || !land.isWater(x, y) || !land.isWater(x, y + 0.35) || land.isFace(x, y)) continue;
      const kind = i % 23, glow = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i * 1.7));
      if (kind === 0) g.rect(snap(x), snap(y), 2, 1).fill({ color: [0xf2c94c, 0xe08a3c, 0xc98ad0][i % 3]! });
      else if (kind < 7) {
        // 십자로 반짝이는 볕
        if (glow > 0.8) g.rect(snap(x) - 1, snap(y), 3, 1).fill({ color: 0xffffff, alpha: 0.9 }).rect(snap(x), snap(y) - 1, 1, 3).fill({ color: 0xffffff, alpha: 0.9 });
      } else if (kind < 14) g.rect(snap(x), snap(y), 1, 3 + kind % 4).fill({ color: 0xd9eef0, alpha: glow * 0.5 });
      else g.rect(snap(x), snap(y), 3 + kind % 5, 1).fill({ color: 0x9cc8d6, alpha: glow * 0.6 });
    }
    land.falls.forEach(({ x, y, drop }, i) => {
      if (!seen(x, y) || !land.isWater(x, y - 0.3)) return;
      for (let k = 0; k < 2; k++) {
        const run = (hash(i, k, 2151) + t * 1.5) % 1;
        g.rect(snap(x), snap(y + run * (drop - 0.2)), hash(i, k, 2152) > 0.5 ? 2 : 1, 4).fill({ color: 0xffffff, alpha: 0.75 });
      }
      const puff = (hash(i, 5, 2151) + t * 0.8) % 1;
      g.rect(snap(x + (hash(i, 6, 2151) - 0.5) * 0.5), snap(y + drop + puff * 0.7), 3, 2).fill({ color: 0xf2fbf8, alpha: (1 - puff) * 0.8 });
    });
    for (const w of walkers) {
      if (!seen(w.x, w.y) || !land.isWater(w.x, w.y + 0.35)) continue;
      const turn = (t * 0.9) % 1;
      g.ellipse(w.x * TILE_PX, (w.y + 0.4) * TILE_PX, 4 + turn * 8, 1.8 + turn * 3.6).stroke({ width: 1, color: 0xe6f6f2, alpha: (1 - turn) * 0.7 });
    }
  }

  public dispose(): void { this.container.destroy({ children: true }); }
}
