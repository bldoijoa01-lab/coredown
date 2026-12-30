/**
 * 미니맵과 큰 지도의 그림. 땅은 타일 하나를 도트 하나로 구워 두고(32×32칸씩) 확대해 붙인다.
 * 화면이 넓어도 다시 읽는 칸이 적어 폰에서도 가볍다. 규칙은 없고 보여 주기만 한다.
 */
import { BALANCE, BiomeType, GroundType, ItemId, RICH_NAMES, TileObjectType, getObjectDefinition, type GameSimulation, type TileCoord, type TileData } from '../../core';
import { LEVEL_RINGS } from '../../core/items/materialLevel';
import { DAY_EVENTS } from '../../core/simulation/dayEvents';
import { dodamPhase } from '../../core/simulation/dodam';
import { SITE_COLORS, SITE_NAMES } from '../../core/simulation/expeditions';
import { landscape, type Landscape } from '../render/landscape';
import { mapSign, signImage, type MapSign } from './mapArt';
import type { MapPin } from './mapPins';

const T = TileObjectType;
/** 한 번에 구워 두는 칸. 안개 한 칸(4)의 배수여야 한다. */
const BLOCK = 32;
const FOG = BALANCE.FOG_CELL_SIZE;
/** 구운 땅을 다시 읽기까지의 시간(ms). 벤 나무와 새 건물이 이만큼 뒤에 보인다. */
const STALE = 900;

const GROUND: Record<GroundType, number> = {
  [GroundType.Grass]: 0x6b8a3a, [GroundType.Dirt]: 0x8a6d45, [GroundType.RockFloor]: 0x77736a,
  [GroundType.VolcanicFloor]: 0x5b3b35, [GroundType.Lava]: 0xf0702c, [GroundType.GeothermalVent]: 0xe0a04a, [GroundType.Ice]: 0x8fc6dc,
};
/** 지역마다 풀밭과 돌바닥의 빛을 조금 옮긴다. */
const BIOME_TINT: Record<BiomeType, readonly [number, number]> = {
  [BiomeType.LandingPlains]: [0x6b8a3a, 0], [BiomeType.ShallowRocks]: [0x8b7f68, 0.45], [BiomeType.GlowingForest]: [0x23706c, 0.7],
  [BiomeType.VolcanicZone]: [0x5b3329, 0.55], [BiomeType.DeepRocks]: [0x454a5c, 0.6],
};
const GROVE = { green: 0x3f6b2c, lemon: 0x9a9a34, amber: 0xb8712a, plum: 0x8d5590, teal: 0x23605a } as const;
const OBJECT: Partial<Record<TileObjectType, number>> = {
  [T.GlowTree]: 0x3cc2b4, [T.CrystalTree]: 0x9fd4ff, [T.WildBerry]: 0xa04a8c, [T.WildGrain]: 0xd9b44a, [T.WildMushroom]: 0x5fe0c8,
  [T.CopperOreWall]: 0xe04a64, [T.CrystalLump]: 0xe04a64, [T.IronOreWall]: 0xd8a27a, [T.IronLump]: 0xd8a27a, [T.RareOreWall]: 0xa9c8ff, [T.TitaniumLump]: 0xa9c8ff,
  [T.RichCrystalWall]: 0xff2f5c, [T.RichIronWall]: 0xffbe72, [T.RichTitaniumWall]: 0x7fa8ff,
  [T.CoalWall]: 0x232126, [T.BlackIronWall]: 0x5d7fe0, [T.FrostIronWall]: 0xc8f6ff, [T.HeartStoneWall]: 0xff6a3d, [T.DeepShaft]: 0x7cf2ff, [T.TinWall]: 0x6f7076, [T.QuartzWall]: 0x85798a, [T.GlitterRock]: 0xffe28a,
  [T.Core]: 0x7ff3ff, [T.WreckHull]: 0xb4c0bd, [T.ShipWreck]: 0xb4c0bd, [T.CargoCrate]: 0xe0793a, [T.CargoBulkhead]: 0x8f9a9c,
  [T.WoodWall]: 0xc79a5c, [T.StoneWallBuilt]: 0xcfc9ba, [T.ReinforcedWall]: 0xe6ecee, [T.SteelWall]: 0xa9c4ea, [T.GreatWall]: 0x8fa3c4, [T.Gate]: 0xf0c878, [T.Torch]: 0xffc45a,
};
const STONE = 0x3d3a3a, STONE_LIT = 0x8d8675, BUILT = 0xffd78c;
const WATER = 0x2c6d92, SHORE = 0x6fb0bd;

const mix = (a: number, b: number, t: number): number => {
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return part(16) | part(8) | part(0);
};
const shade = (c: number, by: number): number => (by < 0 ? mix(c, 0, -by) : mix(c, 0xffffff, by));
const isRock = (o: TileObjectType): boolean => o === T.StoneWall || o === T.Bedrock;

/** 지도에서 타일 하나의 색. 북쪽이 트인 바위는 밝게 해 바위산이 솟아 보이게 한다. */
export function mapColor(tile: Pick<TileData, 'ground' | 'biome' | 'object'>, x: number, y: number, north: TileObjectType, land: Pick<Landscape, 'flow' | 'grove'> | null): number {
  const { object } = tile;
  if (object !== T.None && object !== T.AlienGrass && object !== T.Vine) {
    if (isRock(object)) return isRock(north) ? shade(STONE, ((x * 7 + y * 13) & 3) * 0.02) : STONE_LIT;
    if (object === T.AlienTree) return shade(GROVE[land?.grove(x, y) ?? 'green'], (x + y) & 1 ? 0 : -0.12);
    const known = OBJECT[object];
    if (known !== undefined) return known;
    if (object === T.BuildingPart || getObjectDefinition(object).isPlayerBuilt) return BUILT;
  }
  const flow = land?.flow(x + 0.5, y + 0.5) ?? 0;
  if (flow > 0) return flow < 0.7 ? SHORE : WATER;
  const [tint, much] = BIOME_TINT[tile.biome];
  const base = tile.ground === GroundType.Lava || tile.ground === GroundType.GeothermalVent || tile.ground === GroundType.Ice ? GROUND[tile.ground] : mix(GROUND[tile.ground], tint, much);
  // 두 칸씩 묶은 옅은 얼룩. 민무늬 색면이 되지 않게 한다.
  const speck = (Math.imul((x >> 1) * 73 + (y >> 1) * 179, 2654435761) >>> 28) / 15;
  return shade(base, speck * 0.12 - 0.08 + (object === T.AlienGrass ? -0.06 : 0));
}

/** 큰 지도의 땅. 나무·광석 같은 것은 표식으로 따로 그리므로 땅·물·바위·벽만 칠한다. */
function groundColor(tile: Pick<TileData, 'ground' | 'biome' | 'object'>, x: number, y: number, north: TileObjectType, land: Pick<Landscape, 'flow' | 'grove'> | null): number {
  const { object } = tile;
  if (isRock(object)) return isRock(north) ? 0x57524d : 0xaaa18e;
  if (object === T.Core || object === T.WreckHull || object === T.ShipWreck) return OBJECT[object]!;
  const flow = land?.flow(x + 0.5, y + 0.5) ?? 0;
  if (flow > 0) return flow < 0.7 ? SHORE : WATER;
  const [tint, much] = BIOME_TINT[tile.biome];
  return tile.ground === GroundType.Lava || tile.ground === GroundType.GeothermalVent || tile.ground === GroundType.Ice ? GROUND[tile.ground] : mix(GROUND[tile.ground], tint, much);
}

/** 큰 지도는 타일 하나를 이만큼의 점으로 굽고 경계의 모서리를 둥글린다. */
const FINE = 4;
/** 구워 두는 조각의 한도. */
const KEPT = 1500;
interface Block { canvas: HTMLCanvasElement | null; at: number }

class Terrain {
  private readonly blocks = new Map<string, Block>();
  private world: unknown = null;

  public constructor(private readonly fine = false) {}

  /** 보이는 땅을 붙인다. budget(ms) 안에서만 새로 굽고 나머지는 다음 차례로 미룬다. 못 구운 곳이 남으면 거짓. */
  public draw(ctx: CanvasRenderingContext2D, w: number, h: number, px: number, center: { x: number; y: number }, layer: number, sim: GameSimulation, budget: number): boolean {
    if (this.world !== sim.world) { this.world = sim.world; this.blocks.clear(); }
    const now = performance.now(), left = center.x - w / 2 / px, top = center.y - h / 2 / px;
    const seen: { bx: number; by: number; block: Block | undefined; order: number }[] = [];
    for (let by = Math.floor(top / BLOCK); by * BLOCK < top + h / px; by++) for (let bx = Math.floor(left / BLOCK); bx * BLOCK < left + w / px; bx++) {
      const block = this.blocks.get(`${bx},${by},${layer}`);
      // 아직 없는 곳, 그다음 나와 가까운 곳, 그다음 오래된 곳부터 굽는다.
      const near = Math.hypot((bx + 0.5) * BLOCK - sim.player.x, (by + 0.5) * BLOCK - sim.player.y) < BLOCK * 1.2;
      seen.push({ bx, by, block, order: !block ? -Infinity : block.at - (near ? 1e7 : 0) });
    }
    let missing = false;
    for (const it of [...seen].sort((a, b) => a.order - b.order)) {
      if (it.block && now - it.block.at < STALE) continue;
      if (performance.now() - now > budget) { missing ||= !it.block; continue; }
      this.blocks.set(`${it.bx},${it.by},${layer}`, it.block = this.bake(sim, it.bx, it.by, layer, it.block?.canvas ?? null));
    }
    // 멀리 다녀온 땅의 그림은 잊었다가 다시 볼 때 굽는다.
    const kept = this.fine ? KEPT / 3 : KEPT;
    if (this.blocks.size > kept) { const now = new Set(seen.map((it) => it.block)); for (const [key, block] of this.blocks) if (!now.has(block)) { this.blocks.delete(key); if (this.blocks.size <= kept / 2) break; } }
    ctx.imageSmoothingEnabled = this.fine;
    const at = (v: number, from: number): number => Math.round((v * BLOCK - from) * px * 2) / 2;
    for (const { bx, by, block } of seen) {
      if (!block?.canvas) continue;
      const x = at(bx, left), y = at(by, top);
      ctx.drawImage(block.canvas, x, y, at(bx + 1, left) - x, at(by + 1, top) - y);
    }
    return !missing;
  }

  private bake(sim: GameSimulation, bx: number, by: number, layer: number, reuse: HTMLCanvasElement | null): Block {
    const n = BLOCK / FOG, side = n + 2, open: boolean[] = [];
    for (let cy = -1; cy <= n; cy++) for (let cx = -1; cx <= n; cx++) open.push(sim.isWorldExplored(bx * BLOCK + cx * FOG, by * BLOCK + cy * FOG, layer));
    const block: Block = { canvas: null, at: performance.now() };
    if (!open.some(Boolean)) return block;
    const canvas = reuse ?? document.createElement('canvas');
    const k = this.fine ? FINE : 1, wide = BLOCK * k;
    canvas.width = canvas.height = wide;
    const ctx = canvas.getContext('2d')!, image = ctx.createImageData(wide, wide), dots = new Uint32Array(image.data.buffer);
    const land = layer === 0 ? landscape() : null;
    // 모서리를 깎으려면 옆 조각의 첫 줄까지 읽어야 한다.
    const colors = new Map<number, number>();
    const colorAt = (wx: number, wy: number): number => {
      const key = (wy - by * BLOCK + 1) * (BLOCK + 2) + (wx - bx * BLOCK + 1);
      let color = colors.get(key);
      if (color === undefined) {
        if (!sim.world.isInBounds({ x: wx, y: wy, layer })) color = -1;
        else {
          const north = sim.world.isInBounds({ x: wx, y: wy - 1, layer }) ? sim.world.getTile({ x: wx, y: wy - 1, layer }).object : T.None;
          color = groundColor(sim.world.getTile({ x: wx, y: wy, layer }), wx, wy, north, land);
        }
        colors.set(key, color);
      }
      return color;
    };
    const put = (i: number, color: number, alpha: number): void => { dots[i] = ((alpha << 24) | ((color & 255) << 16) | (color & 0xff00) | (color >> 16)) >>> 0; };
    for (let x = 0; x < BLOCK; x++) {
      let north = T.None, before = NaN;
      for (let y = 0; y < BLOCK; y++) {
        const cell = (Math.floor(y / FOG) + 1) * side + Math.floor(x / FOG) + 1;
        if (!open[cell]) continue;
        const wx = bx * BLOCK + x, wy = by * BLOCK + y;
        if (!sim.world.isInBounds({ x: wx, y: wy, layer })) continue;
        if (this.fine) {
          const own = colorAt(wx, wy);
          for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) {
            let color = own;
            const corner = (i === 0 || i === FINE - 1) && (j === 0 || j === FINE - 1);
            if (corner) {
              const a = colorAt(wx + (i ? 1 : -1), wy), b = colorAt(wx, wy + (j ? 1 : -1));
              if (a === b && a >= 0) color = a;
            }
            put((y * FINE + j) * wide + x * FINE + i, color, 255);
          }
          continue;
        }
        if (before !== y - 1) north = sim.world.isInBounds({ x: wx, y: wy - 1, layer }) ? sim.world.getTile({ x: wx, y: wy - 1, layer }).object : T.None;
        const tile = sim.world.getTile({ x: wx, y: wy, layer }), color = mapColor(tile, wx, wy, north, land);
        north = tile.object; before = y;
        // 안개와 닿은 가장자리는 도트를 성기게 해 번지듯 끝낸다.
        const fx = x % FOG, fy = y % FOG, last = FOG - 1;
        const edge = (fx === 0 && !open[cell - 1]) || (fx === last && !open[cell + 1]) || (fy === 0 && !open[cell - side]) || (fy === last && !open[cell + side]);
        const alpha = edge ? ((wx + wy) & 1 ? 90 : 200) : 255;
        put(y * BLOCK + x, color, alpha);
      }
    }
    ctx.putImageData(image, 0, 0);
    block.canvas = canvas;
    return block;
  }
}

/** 표시 그림. #는 제 색, o는 밝은 색, x는 어두운 속. 둘레는 저절로 어둡게 두른다. */
const ICONS = {
  core: ['...#...', '..#o#..', '.#ooo#.', '#######', '.#xox#.', '.#ooo#.', '.#####.'],
  ship: ['...#...', '..#o#..', '..#o#..', '.##x##.', '.##o##.', '#.###.#', '#..#..#'],
  nest: ['.#####.', '#o#####', '#xx#xx#', '#xx#xx#', '###x###', '.#####.', '.#.#.#.'],
  site: ['...#...', '..#o#..', '.#o###.', '#o#####', '.#####.', '..###..', '...#...'],
  outpost: ['.x#....', '.x###..', '.x#o###', '.x###..', '.x#....', '.x.....', '.x.....'],
  event: ['...#...', '...#...', '#######', '.#ooo#.', '.#####.', '.##.##.', '#.....#'],
  pin: ['..###..', '.#o###.', '.#o###.', '.#####.', '..###..', '...#...', '...#...'],
  bag: ['..xxx..', '.x...x.', '.#####.', '#oo####', '#######', '#######', '.#####.'],
  place: ['.......', '..###..', '.#ooo#.', '.#oxo#.', '.#ooo#.', '..###..', '.......'],
} as const;
type Icon = keyof typeof ICONS;

const INK = '#10181c';
const iconCache = new Map<string, HTMLCanvasElement>();
function iconOf(icon: Icon, color: string): HTMLCanvasElement {
  const key = `${icon}${color}`;
  let canvas = iconCache.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = 9;
  const ctx = canvas.getContext('2d')!;
  for (const outline of [true, false]) ICONS[icon].forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    if (outline) { ctx.fillStyle = INK; ctx.fillRect(x, y + 1, 3, 1); ctx.fillRect(x + 1, y, 1, 3); return; }
    ctx.fillStyle = c === 'x' ? INK : color; ctx.fillRect(x + 1, y + 1, 1, 1);
    if (c === 'o') { ctx.fillStyle = '#ffffffa0'; ctx.fillRect(x + 1, y + 1, 1, 1); }
  }));
  iconCache.set(key, canvas);
  return canvas;
}

export interface MapView {
  /** CSS 픽셀 크기와 타일 하나의 크기. */
  readonly width: number;
  readonly height: number;
  readonly px: number;
  readonly center: { readonly x: number; readonly y: number };
  readonly layer: number;
  /** 큰 지도: 이름과 거리를 적고 작은 표시까지 그린다. */
  readonly full: boolean;
  readonly pins: readonly MapPin[];
  readonly raids: readonly { readonly angle: number; readonly name: string }[];
  /** 보고나 일지에서 열어 준 자리. */
  readonly target?: TileCoord;
}

export class WorldMapView {
  private readonly terrain = new Terrain();
  private readonly fineTerrain = new Terrain(true);
  private signs: { key: string; at: number; list: { x: number; y: number; sign: MapSign }[] } | null = null;

  /** 캔버스를 화면 도트 수에 맞추고 그린다. 아직 못 그린 땅이 있으면 거짓. */
  public render(canvas: HTMLCanvasElement, view: MapView, sim: GameSimulation, budget: number): boolean {
    const ratio = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1)), ctx = canvas.getContext('2d')!;
    const w = Math.round(view.width * ratio), h = Math.round(view.height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.paintFog(ctx, view);
    const done = (view.full ? this.fineTerrain : this.terrain).draw(ctx, view.width, view.height, view.px, view.center, view.layer, sim, budget);
    if (view.full) this.paintSigns(ctx, view, sim);
    this.paintMarks(ctx, view, sim);
    return done;
  }

  /** 보이는 칸의 표식을 모은다. 화면을 옮기지 않으면 잠시 그대로 쓴다. */
  private signsIn(view: MapView, sim: GameSimulation): { x: number; y: number; sign: MapSign }[] {
    const { width, height, px, center, layer } = view, now = performance.now();
    const left = Math.floor(center.x - width / 2 / px) - 1, top = Math.floor(center.y - height / 2 / px) - 1;
    const right = Math.ceil(center.x + width / 2 / px) + 1, bottom = Math.ceil(center.y + height / 2 / px) + 1;
    const key = `${left},${top},${right},${bottom},${layer},${sim.world.seed}`;
    if (this.signs?.key === key && now - this.signs.at < STALE) return this.signs.list;
    const list: { x: number; y: number; sign: MapSign }[] = [], land = layer === 0 ? landscape() : null;
    // 위에서 아래로 모아야 아래 것이 위를 덮는다.
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      if (!sim.isWorldExplored(x, y, layer) || !sim.world.isInBounds({ x, y, layer })) continue;
      const { object } = sim.world.getTile({ x, y, layer });
      const sign = mapSign(object, object === T.AlienTree ? land?.grove(x, y) : undefined);
      if (sign) list.push({ x, y, sign });
    }
    this.signs = { key, at: now, list };
    return list;
  }

  private paintSigns(ctx: CanvasRenderingContext2D, view: MapView, sim: GameSimulation): void {
    const { width, height, px, center } = view, cx = width / 2, cy = height / 2;
    // 멀리서 보면 나무처럼 흔한 것은 빼고 챙길 것만 남긴다.
    const near = px >= 5;
    ctx.imageSmoothingEnabled = true;
    const named: { label: string; color: string; x: number; y: number }[] = [];
    for (const { x, y, sign } of this.signsIn(view, sim)) {
      if (!near && !sign.keep) continue;
      const size = sign.shape === 'wall' ? Math.max(3, px * sign.size) : Math.max(sign.keep ? 13 : 7, px * sign.size);
      const sx = cx + (x + 0.5 - center.x) * px, sy = cy + (y + 0.5 - center.y) * px;
      ctx.drawImage(signImage(sign.shape, sign.color), sx - size / 2, sy - size / 2, size, size);
      // 같은 이름은 뭉친 곳마다 한 번만 적는다.
      if (sign.label && !named.some((n) => n.label === sign.label && Math.hypot(n.x - sx, n.y - sy) < 150)) named.push({ label: sign.label, color: sign.color, x: sx, y: sy + size / 2 });
    }
    ctx.font = '600 12px Pretendard, "Malgun Gothic", system-ui, sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.fillStyle = '#fff6dc';
    const taken: { x: number; y: number; w: number }[] = [];
    for (const n of named) {
      const w = ctx.measureText(n.label).width, x = n.x - w / 2, y = n.y + 12;
      if (taken.some((t) => x < t.x + t.w + 4 && x + w + 4 > t.x && Math.abs(y - t.y) < 14)) continue;
      taken.push({ x, y, w });
      ctx.strokeText(n.label, x, y); ctx.fillText(n.label, x, y);
    }
  }

  /** 큰 지도에서 가리킨 칸이 무엇인지. 가 보지 않았으면 빈 글. */
  public nameAt(sim: GameSimulation, x: number, y: number, layer: number): string {
    if (!sim.isWorldExplored(x, y, layer) || !sim.world.isInBounds({ x, y, layer })) return '';
    const tile = sim.world.getTile(sim.world.anchorOf({ x, y, layer }) ?? { x, y, layer });
    if (!tile) return '';
    if (tile.object !== T.None) return getObjectDefinition(tile.object).displayName;
    if (layer === 0 && (landscape()?.flow(x + 0.5, y + 0.5) ?? 0) > 0) return '강';
    return tile.ground === GroundType.Lava ? '용암' : tile.ground === GroundType.Ice ? '얼음' : '';
  }

  /** 가 보지 않은 땅: 검은 구멍이 아니라 옅은 점무늬 종이. */
  private paintFog(ctx: CanvasRenderingContext2D, { width, height, px, center }: MapView): void {
    ctx.fillStyle = '#14242a';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#1f353b';
    const gap = 16, ox = -((center.x * px) % gap + gap) % gap, oy = -((center.y * px) % gap + gap) % gap;
    let row = Math.floor((center.y * px) / gap);
    for (let y = oy; y < height; y += gap, row++) for (let x = ox + (row & 1 ? gap / 2 : 0); x < width; x += gap) ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }

  private paintMarks(ctx: CanvasRenderingContext2D, view: MapView, sim: GameSimulation): void {
    const { width, height, px, center, layer, full } = view, cx = width / 2, cy = height / 2;
    const sx = (x: number): number => cx + (x - center.x) * px, sy = (y: number): number => cy + (y - center.y) * px;
    const inside = (x: number, y: number, room = 0): boolean => x >= -room && y >= -room && x <= width + room && y <= height + room;
    const dot = full ? 2 : 1, half = 4.5 * dot;
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    const stamp = (icon: Icon, color: string, x: number, y: number): void => {
      ctx.drawImage(iconOf(icon, color), Math.round(x - half), Math.round(y - half), 9 * dot, 9 * dot);
    };
    /** 이름은 아래, 위 순서로 겹치지 않는 곳에 적고, 자리가 없으면 적지 않는다. */
    const write = (text: string, color: string, x: number, y: number): void => {
      if (!full) return;
      ctx.font = '600 13px Pretendard, "Malgun Gothic", system-ui, sans-serif';
      const w = ctx.measureText(text).width, h = 16, tx = Math.min(width - w - 8, Math.max(8, x - w / 2));
      for (const ty of [y + half + 14, y - half - 5, y + half + 30, y - half - 21]) {
        if (ty < 14 || ty > height - 6 || taken.some((t) => tx < t.x + t.w + 4 && tx + w + 4 > t.x && ty - h < t.y && ty > t.y - t.h)) continue;
        taken.push({ x: tx, y: ty, w, h });
        ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText(text, tx, ty);
        ctx.fillStyle = color; ctx.fillText(text, tx, ty);
        return;
      }
    };
    const ring = (x: number, y: number, r: number, color: string): void => {
      ctx.strokeStyle = color; ctx.lineWidth = full ? 1.5 : 1; ctx.beginPath(); ctx.arc(sx(x), sy(y), r * px, 0, Math.PI * 2); ctx.stroke();
    };
    const block = (x: number, y: number, size: number, color: string): void => {
      if (!inside(sx(x), sy(y), size)) return;
      ctx.fillStyle = INK; ctx.fillRect(Math.round(sx(x) - size / 2) - 1, Math.round(sy(y) - size / 2) - 1, size + 2, size + 2);
      ctx.fillStyle = color; ctx.fillRect(Math.round(sx(x) - size / 2), Math.round(sy(y) - size / 2), size, size);
    };
    const arrow = (x: number, y: number, angle: number, size: number, color: string, shape: 'wedge' | 'arrow'): void => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(size, size); ctx.beginPath();
      const points = shape === 'wedge' ? [[5, 0], [-3.5, -4], [-1.5, 0], [-3.5, 4]] : [[6, 0], [-1, -5], [-1, -2], [-6, -2], [-6, 2], [-1, 2], [-1, 5]];
      points.forEach(([a, b], i) => (i ? ctx.lineTo(a!, b!) : ctx.moveTo(a!, b!)));
      ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = color; ctx.fill(); ctx.restore();
    };
    /** 화면 밖의 것은 가장자리에 방향 화살표로 붙인다. */
    const rim = full ? 20 : 8;
    // 위아래에는 날짜·지역 이름(미니맵)이나 알림·버튼(큰 지도)이 있어 더 안쪽에 붙인다.
    const top = full ? 84 : 20, bottom = full ? 72 : 20;
    const edge = (dx: number, dy: number, inset = 0): [number, number] => {
      const k = Math.min((cx - rim - inset) / Math.max(Math.abs(dx), 0.001), (cy - (dy < 0 ? top : bottom) - inset) / Math.max(Math.abs(dy), 0.001));
      return [cx + dx * k, cy + dy * k];
    };
    const place = (icon: Icon, name: string, color: string, wx: number, wy: number, away = true): void => {
      const x = sx(wx), y = sy(wy);
      if (inside(x, y, -rim)) { stamp(icon, color, x, y); write(name, color, x, y); return; }
      if (!away) return;
      const dx = x - cx, dy = y - cy, [ex, ey] = edge(dx, dy);
      arrow(ex, ey, Math.atan2(dy, dx), full ? 1.7 : 0.8, color, 'wedge');
      write(`${name} ${Math.round(Math.hypot(wx - center.x, wy - center.y))}칸`, color, ex, ey);
    };

    // 멀수록 좋은 재료가 나온다. 기지에서의 거리마다 고리로 레벨을 보인다.
    if (full && layer === 0) for (const [i, r] of LEVEL_RINGS.entries()) {
      const { x, y } = sim.coreCoord ?? { x: 0, y: 0 }, text = `재료 Lv${i + 2}`;
      ctx.setLineDash([5, 7]); ring(x, y, r, '#f4e3b566'); ctx.setLineDash([]);
      ctx.font = '600 12px Pretendard, "Malgun Gothic", system-ui, sans-serif';
      const w = ctx.measureText(text).width;
      if (!inside(sx(x), sy(y - r)) || (r - (LEVEL_RINGS[i - 1] ?? 0)) * px < 16) continue;
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText(text, sx(x) - w / 2, sy(y - r) + 4);
      ctx.fillStyle = '#f4e3b5'; ctx.fillText(text, sx(x) - w / 2, sy(y - r) + 4);
    }
    for (const c of sim.threat.signalCircles) if (c.layer === layer) ring(c.x, c.y, c.radius, '#ffcd8199');
    if (sim.coreProposal && sim.coreProposal.coord.layer === layer) ring(sim.coreProposal.coord.x, sim.coreProposal.coord.y, sim.coreProposal.okRadius, '#ffe066');

    for (const bag of sim.dropBags) if (bag.layer === layer && inside(sx(bag.x), sy(bag.y))) stamp('bag', '#ffe066', sx(bag.x), sy(bag.y));
    for (const e of sim.enemies) {
      if (e.wild || e.layer !== layer || !sim.isWorldExplored(Math.floor(e.x), Math.floor(e.y), e.layer)) continue;
      block(e.x, e.y, full ? 5 : 3, '#ff5252');
    }
    for (const n of sim.nests) {
      if (n.coord.layer !== layer || !sim.isNestVisibleOnMap(n)) continue;
      const angry = n.signalWarning !== undefined || (n.agitation ?? 0) > 0;
      place('nest', '둥지', angry ? '#ff936b' : n.modifiers.includes('cloaked') ? '#d470ff' : '#ff7ad9', n.coord.x + 0.5, n.coord.y + 0.5, false);
    }

    if (layer === 0) {
      const detector = sim.player.tools.includes(ItemId.Detector);
      for (const site of sim.landmarkSites) {
        // 함선 자리에 코어가 섰으면 코어만 보인다.
        if (site.kind === 'wreck' && sim.coreCoord && Math.hypot(sim.coreCoord.x - site.x, sim.coreCoord.y - site.y) < 5) continue;
        const found = sim.guideFlags.has(`found:${site.kind}`), wreck = site.kind === 'wreck';
        if (found) place(wreck ? 'ship' : 'place', wreck ? '함선' : site.label, wreck ? '#ffd98a' : '#a5f8dc', site.x + 0.5, site.y + 0.5, wreck || detector);
        // 아직 가 보지 않은 화물칸은 어디쯤인지만 알려 준다.
        else if (detector && !wreck) place('place', site.label, '#6fe0a0', site.x + 0.5, site.y + 0.5);
        else if (full && site.kind === 'cargo') place('place', '?', '#ffd166', site.x + 0.5, site.y + 0.5);
      }
      for (const e of sim.dayEvents) place('event', DAY_EVENTS[e.kind].name, e.kind === 'merchant' ? '#6fe08f' : '#ffe14a', e.x, e.y);
      for (const site of sim.expeditions) if (site.cleared === undefined) place('site', SITE_NAMES[site.kind], SITE_COLORS[site.kind], site.x + 0.5, site.y + 0.5);
      for (const rich of sim.nights?.riches ?? []) place('place', RICH_NAMES[rich.object]!, '#ffd76a', rich.x + 0.5, rich.y + 0.5, false);
      const dodam = sim.nights?.dodam, signal = dodam && dodamPhase(dodam);
      if (dodam?.body) place('site', '도담', '#ffb27a', dodam.body.x, dodam.body.y);
      else if (dodam) place('site', signal === 'trace' ? '약한 신호' : '관제실', '#7fe8ff', dodam.x + 0.5, dodam.y + 0.5);
      for (const o of sim.outposts) place('outpost', '전초기지', sim.nights?.raidOn?.includes(`${o.x},${o.y},0`) ? '#ff5a5a' : '#ffc46b', o.x + 0.5, o.y + 0.5);
    }
    if (sim.rocketState && sim.rocketState.coord.layer === layer) place('ship', '로켓', '#ffd84d', sim.rocketState.coord.x + 0.5, sim.rocketState.coord.y + 0.5, false);
    if (sim.coreCoord && sim.coreCoord.layer === layer) place('core', '코어', '#5fe9ff', sim.coreCoord.x + 0.5, sim.coreCoord.y + 0.5);
    view.pins.forEach((pin, i) => place('pin', `핀 ${i + 1}`, '#ff6b6b', pin.x + 0.5, pin.y + 0.5));

    for (const p of sim.getConnectedPlayers()) {
      if (p.id === sim.localPlayerId || p.layer !== layer) continue;
      const x = sx(p.x), y = sy(p.y);
      if (inside(x, y, -rim)) { block(p.x, p.y, full ? 8 : 5, p.color); write(p.name, p.color, x, y); continue; }
      const [ex, ey] = edge(x - cx, y - cy);
      arrow(ex, ey, Math.atan2(y - cy, x - cx), full ? 1.7 : 0.8, p.color, 'wedge');
      write(p.name, p.color, ex, ey);
    }

    // 습격이 오는 쪽. 둥지의 자리가 아니라 방향만 알려 준다.
    for (const { angle, name } of view.raids) {
      const [x, y] = edge(Math.cos(angle), Math.sin(angle), full ? 34 : 4);
      arrow(x, y, angle, full ? 2.4 : 1.25, '#ff9c54', 'arrow');
      if (name) write(name, '#ffb27a', x, y);
    }

    if (sim.player.layer === layer) {
      const x = sx(sim.player.x), y = sy(sim.player.y);
      if (inside(x, y, 6)) arrow(x, y, sim.player.aimAngleRad, full ? 2 : 1.15, '#ffffff', 'wedge');
    }
    if (view.target && view.target.layer === layer) {
      ctx.strokeStyle = '#ffcf7b'; ctx.lineWidth = 2; ctx.strokeRect(sx(view.target.x) - 10, sy(view.target.y) - 10, 20 + px, 20 + px);
    }
  }
}
