import { Container, Sprite, Texture } from 'pixi.js';
import {
  CHUNK_SIZE,
  chunkKey,
  floorMod,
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
        const tile = chunk.getLocal(lx, ly);
        if (!this.world.isInBounds({ x: baseX + lx, y: baseY + ly, layer })) {
          ctx.fillStyle = '#080c14';
          ctx.fillRect(lx * TILE_PX, ly * TILE_PX, TILE_PX, TILE_PX);
          continue;
        }
        this.drawTile(ctx, lx, ly, tile.ground, tile.object);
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

  private drawTile(
    ctx: CanvasRenderingContext2D,
    lx: number,
    ly: number,
    ground: number,
    obj: number,
  ): void {
    const dx = lx * TILE_PX;
    const dy = ly * TILE_PX;
    const gCanvas = this.atlas.groundCanvases.get(ground);
    if (gCanvas) {
      ctx.drawImage(gCanvas, dx, dy);
    }
    const oCanvas = this.atlas.objectCanvases.get(obj);
    if (oCanvas) {
      ctx.drawImage(oCanvas, dx, dy);
    }
  }

  private onTileChanged(delta: TileDelta): void {
    const cc = tileToChunk(delta.coord, CHUNK_SIZE);
    const entry = this.baked.get(chunkKey(cc));
    if (!entry) {
      return;
    }
    const lx = floorMod(delta.coord.x, CHUNK_SIZE);
    const ly = floorMod(delta.coord.y, CHUNK_SIZE);
    this.drawTile(entry.ctx, lx, ly, delta.newTile.ground, delta.newTile.object);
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
