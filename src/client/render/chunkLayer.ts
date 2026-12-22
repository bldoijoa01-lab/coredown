import { Container, Sprite, Texture } from 'pixi.js';
import {
  CHUNK_SIZE,
  GroundType,
  TileObjectType,
  chunkKey,
  floorMod,
  isObjectSolid,
  tileToChunk,
  type TileCoord,
  type TileDelta,
  type WorldMap,
} from '../../core';
import { PixelSpriteAtlas, TILE_PX, smoothNoise } from './pixelSprites';

const RENDER_CHUNK_RADIUS = 3;
/** 화면에 바로 보이는 둘레. 그 바깥은 한 프레임에 하나씩 미리 구워 이동이 끊기지 않는다. */
const NEAR_CHUNK_RADIUS = 2;
const UNLOAD_CHUNK_RADIUS = 5;
const CHUNK_PX = CHUNK_SIZE * TILE_PX;

/** 높은 쪽이 낮은 쪽 위로 번진다. 지열 분출구는 제 그림이 있어 뺀다. */
const GROUND_RANK: Partial<Record<GroundType, number>> = {
  [GroundType.Grass]: 4, [GroundType.Dirt]: 3, [GroundType.RockFloor]: 2, [GroundType.VolcanicFloor]: 1, [GroundType.Lava]: 0,
};

const GROUND_BY_RANK = [GroundType.Lava, GroundType.VolcanicFloor, GroundType.RockFloor, GroundType.Dirt, GroundType.Grass] as const;
/** 경계가 번지는 깊이(px). 크기만큼 반복해도 이어지게 미리 구해 둔다. */
const NOISE_SIZE = 160;
const EDGE_REACH = new Float32Array(NOISE_SIZE * NOISE_SIZE);
for (let y = 0; y < NOISE_SIZE; y++) for (let x = 0; x < NOISE_SIZE; x++) EDGE_REACH[y * NOISE_SIZE + x] = 1.5 + smoothNoise(x / 5, y / 5, 887, NOISE_SIZE / 5) * 5.5;
const COVER = new Int8Array(TILE_PX * TILE_PX);

interface BakedChunk {
  readonly key: string;
  readonly chunkX: number;
  readonly chunkY: number;
  readonly layer: number;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: Texture;
  readonly sprite: Sprite;
}

export class ChunkLayer {
  public readonly container = new Container();
  private world: WorldMap;
  private readonly atlas: PixelSpriteAtlas;
  private readonly baked = new Map<string, BakedChunk>();
  private unsubscribeTile: () => void;
  private lastCenterKey = '';
  private readonly pending: Array<{ chunkX: number; chunkY: number; layer: number }> = [];

  constructor(world: WorldMap, atlas: PixelSpriteAtlas) {
    this.world = world;
    this.atlas = atlas;
    this.unsubscribeTile = world.onTileChanged((delta) => this.onTileChanged(delta));
  }

  public setWorld(world: WorldMap): void {
    this.unsubscribeTile();
    this.clearAll();
    this.world = world;
    this.lastCenterKey = '';
    this.unsubscribeTile = world.onTileChanged((delta) => this.onTileChanged(delta));
  }

  public updateAround(centerTile: TileCoord): void {
    const center = tileToChunk(centerTile, CHUNK_SIZE);
    const ck = chunkKey(center);
    if (ck === this.lastCenterKey) {
      const next = this.pending.shift();
      if (next && !this.baked.has(chunkKey(next))) this.bakeChunk(next.chunkX, next.chunkY, next.layer);
      return;
    }
    this.lastCenterKey = ck;
    this.pending.length = 0;

    for (let cy = center.chunkY - RENDER_CHUNK_RADIUS; cy <= center.chunkY + RENDER_CHUNK_RADIUS; cy++) {
      for (let cx = center.chunkX - RENDER_CHUNK_RADIUS; cx <= center.chunkX + RENDER_CHUNK_RADIUS; cx++) {
        const key = chunkKey({ chunkX: cx, chunkY: cy, layer: center.layer });
        if (this.baked.has(key)) continue;
        if (Math.max(Math.abs(cx - center.chunkX), Math.abs(cy - center.chunkY)) <= NEAR_CHUNK_RADIUS) this.bakeChunk(cx, cy, center.layer);
        else this.pending.push({ chunkX: cx, chunkY: cy, layer: center.layer });
      }
    }

    for (const [key, entry] of this.baked) {
      if (
        entry.layer !== center.layer ||
        Math.abs(entry.chunkX - center.chunkX) > UNLOAD_CHUNK_RADIUS ||
        Math.abs(entry.chunkY - center.chunkY) > UNLOAD_CHUNK_RADIUS
      ) {
        this.container.removeChild(entry.sprite);
        entry.sprite.destroy();
        entry.texture.destroy(true);
        this.baked.delete(key);
      }
    }
  }

  private bakeChunk(chunkX: number, chunkY: number, layer: number): void {
    const chunk = this.world.getOrCreateChunk({ chunkX, chunkY, layer });
    const canvas = document.createElement('canvas');
    canvas.width = CHUNK_PX;
    canvas.height = CHUNK_PX;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const baseX = chunkX * CHUNK_SIZE;
    const baseY = chunkY * CHUNK_SIZE;

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const wy = baseY + ly;
        if (!this.world.isInBounds({ x: wx, y: wy, layer })) {
          ctx.fillStyle = '#080c14';
          ctx.fillRect(lx * TILE_PX, ly * TILE_PX, TILE_PX, TILE_PX);
          continue;
        }
        const tile = chunk.getLocal(lx, ly);
        this.drawGroundTile(ctx, lx, ly, wx, wy, layer, tile.ground, tile.object);
      }
    }

    const texture = Texture.from(canvas);
    texture.source.scaleMode = 'nearest';
    const sprite = new Sprite(texture);
    sprite.x = baseX * TILE_PX;
    sprite.y = baseY * TILE_PX;
    this.container.addChild(sprite);

    const key = chunkKey({ chunkX, chunkY, layer });
    this.baked.set(key, { key, chunkX, chunkY, layer, canvas, ctx, texture, sprite });
  }

  /** 풀 → 흙 → 바위 → 화산 순서로 위의 땅이 아래 땅으로 불규칙하게 번져, 타일 계단이 보이지 않는다. */
  private drawGroundEdges(ctx: CanvasRenderingContext2D, dx: number, dy: number, wx: number, wy: number, layer: number, ground: GroundType): void {
    const mine = GROUND_RANK[ground];
    if (mine === undefined) return;
    const around: Array<GroundType | null> = [];
    let any = false;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const c = { x: wx + ox, y: wy + oy, layer };
      const g = this.world.isInBounds(c) ? this.world.getTile(c).ground : ground;
      const higher = (GROUND_RANK[g] ?? -1) > mine;
      around.push(higher ? g : null);
      any ||= higher;
    }
    if (!any) return;
    const rank = (i: number): number => { const g = around[i]; return g == null ? -1 : GROUND_RANK[g]!; };
    const nw = rank(0), n = rank(1), ne = rank(2), w = rank(3), e = rank(5), sw = rank(6), so = rank(7), se = rank(8);
    const T = TILE_PX;
    // 칸마다 가장 높은 땅의 순위(-1은 원래 땅). 매번 새로 만들지 않고 돌려쓴다.
    const cover = COVER.fill(-1);
    const ox = (((wx * T) % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE, oy = (((wy * T) % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const reach = EDGE_REACH[(oy + y) * NOISE_SIZE + ox + x]!;
      const l = x + 0.5, r = T - l, t = y + 0.5, b = T - t;
      let best = -1;
      if (w > best && l < reach) best = w;
      if (e > best && r < reach) best = e;
      if (n > best && t < reach) best = n;
      if (so > best && b < reach) best = so;
      // 두 변이 만나는 구석은 둥글게 메우고, 대각선만 닿은 구석은 둥글게 파고든다.
      const wide = reach + 6.5, sq = reach * reach;
      if (w >= 0 && n >= 0) { if (w > best && l + t < wide) best = w; } else if (nw > best && l * l + t * t < sq) best = nw;
      if (e >= 0 && n >= 0) { if (e > best && r + t < wide) best = e; } else if (ne > best && r * r + t * t < sq) best = ne;
      if (w >= 0 && so >= 0) { if (w > best && l + b < wide) best = w; } else if (sw > best && l * l + b * b < sq) best = sw;
      if (e >= 0 && so >= 0) { if (e > best && r + b < wide) best = e; } else if (se > best && r * r + b * b < sq) best = se;
      cover[y * T + x] = best;
    }
    // 같은 땅이 이어지는 가로 줄을 한 번에 옮긴다.
    for (let y = 0; y < T; y++) for (let x = 0; x < T;) {
      const v = cover[y * T + x]!;
      let end = x + 1;
      while (end < T && cover[y * T + end] === v) end++;
      if (v >= 0) ctx.drawImage(this.atlas.getGroundCanvas(GROUND_BY_RANK[v]!, wx, wy), x, y, end - x, 1, dx + x, dy + y, end - x, 1);
      x = end;
    }
    const lava = ground === GroundType.Lava;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = y * T + x;
      if (cover[i]! >= 0) {
        // 위 땅의 가장자리는 살짝 밝아 도톰해 보인다.
        if (y + 1 < T && cover[i + T]! < 0) { ctx.fillStyle = 'rgba(190, 235, 140, 0.16)'; ctx.fillRect(dx + x, dy + y, 1, 1); }
        continue;
      }
      const above = y > 0 && cover[i - T]! >= 0;
      if (!above && !(y > 1 && cover[i - 2 * T]! >= 0) && !(x > 0 && cover[i - 1]! >= 0) && !(x + 1 < T && cover[i + 1]! >= 0) && !(y + 1 < T && cover[i + T]! >= 0)) continue;
      ctx.fillStyle = lava ? (above ? 'rgba(70, 12, 6, 0.75)' : 'rgba(255, 214, 110, 0.6)') : above ? 'rgba(12, 16, 22, 0.42)' : 'rgba(12, 16, 22, 0.24)';
      ctx.fillRect(dx + x, dy + y, 1, 1);
    }
  }

  private drawGroundTile(
    ctx: CanvasRenderingContext2D,
    lx: number,
    ly: number,
    wx: number,
    wy: number,
    layer: number,
    ground: GroundType,
    obj: TileObjectType,
  ): void {
    const dx = lx * TILE_PX;
    const dy = ly * TILE_PX;
    const gCanvas = this.atlas.getGroundCanvas(ground, wx, wy);
    ctx.drawImage(gCanvas, dx, dy);

    this.drawGroundEdges(ctx, dx, dy, wx, wy, layer, ground);

    // Cozy micro wildflower patches on open grass tiles (reference style)
    if (ground === GroundType.Grass && obj === TileObjectType.None) {
      const flower = PixelSpriteAtlas.isWildflowerTile(wx, wy);
      if (flower > 0) {
        const petal = flower === 1 ? '#ffe26a' : flower === 2 ? '#ff8b78' : '#f2f7ff';
        const centerCol = flower === 1 ? '#fffad1' : '#ffe066';
        const stem = '#22592e';
        const ox = dx + 4 + (Math.abs(wx * 5 + wy * 3) % 5);
        const oy = dy + 5 + (Math.abs(wx * 3 + wy * 7) % 5);
        // Flower 1 (cute 3x3 cross blossom)
        ctx.fillStyle = stem;
        ctx.fillRect(ox, oy + 2, 1, 2);
        ctx.fillStyle = petal;
        ctx.fillRect(ox, oy - 1, 1, 3);
        ctx.fillRect(ox - 1, oy, 3, 1);
        ctx.fillStyle = centerCol;
        ctx.fillRect(ox, oy, 1, 1);
        // Flower 2 (companion tiny bud)
        const ox2 = ox + 4;
        const oy2 = oy + 2;
        if (ox2 < dx + 14 && oy2 < dy + 14) {
          ctx.fillStyle = stem;
          ctx.fillRect(ox2, oy2 + 1, 1, 2);
          ctx.fillStyle = petal;
          ctx.fillRect(ox2, oy2, 1, 1);
          ctx.fillRect(ox2 + 1, oy2 - 1, 1, 1);
        }
      }
    }

    // Grounded ambient occlusion shadow immediately south of solid walls/trees
    if (!isObjectSolid(obj)) {
      const north = this.world.getTile({ x: wx, y: wy - 1, layer }).object;
      if (
        north === TileObjectType.StoneWall ||
        north === TileObjectType.CopperOreWall ||
        north === TileObjectType.IronOreWall ||
        north === TileObjectType.CoalWall ||
        north === TileObjectType.TinWall ||
        north === TileObjectType.QuartzWall ||
        north === TileObjectType.GlassWall ||
        north === TileObjectType.WoodWall ||
        north === TileObjectType.StoneWallBuilt ||
        north === TileObjectType.Core
      ) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(dx, dy, TILE_PX, 4);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.fillRect(dx, dy + 4, TILE_PX, 2);
      }
    }
  }

  private onTileChanged(delta: TileDelta): void {
    // 땅의 가장자리는 둘레 여덟 칸에 걸쳐 있고, 벽 그림자는 바로 아래 칸에 있다.
    const touched = new Set<BakedChunk>();
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const entry = this.redrawTile(delta.coord.x + ox, delta.coord.y + oy, delta.coord.layer);
      if (entry) touched.add(entry);
    }
    for (const entry of touched) entry.texture.source.update();
  }

  private redrawTile(wx: number, wy: number, layer: number): BakedChunk | undefined {
    const cc = tileToChunk({ x: wx, y: wy, layer }, CHUNK_SIZE);
    const entry = this.baked.get(chunkKey(cc));
    if (!entry) {
      return undefined;
    }
    const lx = floorMod(wx, CHUNK_SIZE);
    const ly = floorMod(wy, CHUNK_SIZE);
    const tile = this.world.getTile({ x: wx, y: wy, layer });
    this.drawGroundTile(entry.ctx, lx, ly, wx, wy, layer, tile.ground, tile.object);
    return entry;
  }

  private clearAll(): void {
    for (const entry of this.baked.values()) {
      this.container.removeChild(entry.sprite);
      entry.sprite.destroy();
      entry.texture.destroy(true);
    }
    this.baked.clear();
    this.pending.length = 0;
  }

  public dispose(): void {
    this.unsubscribeTile();
    this.clearAll();
    this.container.destroy({ children: true });
  }
}
