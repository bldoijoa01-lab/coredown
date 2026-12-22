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
import { PixelSpriteAtlas, TILE_PX } from './pixelSprites';

const RENDER_CHUNK_RADIUS = 3;
const UNLOAD_CHUNK_RADIUS = 5;
const CHUNK_PX = CHUNK_SIZE * TILE_PX;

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
      return;
    }
    this.lastCenterKey = ck;

    for (let cy = center.chunkY - RENDER_CHUNK_RADIUS; cy <= center.chunkY + RENDER_CHUNK_RADIUS; cy++) {
      for (let cx = center.chunkX - RENDER_CHUNK_RADIUS; cx <= center.chunkX + RENDER_CHUNK_RADIUS; cx++) {
        const key = chunkKey({ chunkX: cx, chunkY: cy, layer: center.layer });
        if (!this.baked.has(key)) {
          this.bakeChunk(cx, cy, center.layer);
        }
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

    // Subtle pixel edge transitions where non-grass borders grass or lava borders rock
    if (ground === GroundType.Dirt || ground === GroundType.RockFloor || ground === GroundType.VolcanicFloor) {
      const grassEdge = 'rgba(42, 92, 48, 0.55)';
      if (this.world.getTile({ x: wx, y: wy - 1, layer }).ground === GroundType.Grass) {
        ctx.fillStyle = grassEdge;
        ctx.fillRect(dx, dy, TILE_PX, 2);
      }
      if (this.world.getTile({ x: wx, y: wy + 1, layer }).ground === GroundType.Grass) {
        ctx.fillStyle = grassEdge;
        ctx.fillRect(dx, dy + TILE_PX - 2, TILE_PX, 2);
      }
      if (this.world.getTile({ x: wx - 1, y: wy, layer }).ground === GroundType.Grass) {
        ctx.fillStyle = grassEdge;
        ctx.fillRect(dx, dy, 2, TILE_PX);
      }
      if (this.world.getTile({ x: wx + 1, y: wy, layer }).ground === GroundType.Grass) {
        ctx.fillStyle = grassEdge;
        ctx.fillRect(dx + TILE_PX - 2, dy, 2, TILE_PX);
      }
    }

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
    this.redrawTileAndShadow(delta.coord.x, delta.coord.y, delta.coord.layer);
    // Also refresh southern neighbor so AO wall shadow appears/disappears cleanly
    this.redrawTileAndShadow(delta.coord.x, delta.coord.y + 1, delta.coord.layer);
  }

  private redrawTileAndShadow(wx: number, wy: number, layer: number): void {
    const cc = tileToChunk({ x: wx, y: wy, layer }, CHUNK_SIZE);
    const entry = this.baked.get(chunkKey(cc));
    if (!entry) {
      return;
    }
    const lx = floorMod(wx, CHUNK_SIZE);
    const ly = floorMod(wy, CHUNK_SIZE);
    const tile = this.world.getTile({ x: wx, y: wy, layer });
    this.drawGroundTile(entry.ctx, lx, ly, wx, wy, layer, tile.ground, tile.object);
    entry.texture.source.update();
  }

  private clearAll(): void {
    for (const entry of this.baked.values()) {
      this.container.removeChild(entry.sprite);
      entry.sprite.destroy();
      entry.texture.destroy(true);
    }
    this.baked.clear();
  }

  public dispose(): void {
    this.unsubscribeTile();
    this.clearAll();
    this.container.destroy({ children: true });
  }
}
