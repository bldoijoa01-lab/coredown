import {
  CHUNK_SIZE,
  chunkKey,
  floorMod,
  tileKey,
  tileToChunk,
  type ChunkCoord,
  type TileCoord,
} from './coords';
import {
  BiomeType,
  GroundType,
  TileObjectType,
  cloneTile,
  footprint,
  isTileSolid,
  type TileData,
  type TileDelta,
} from './types';
import { WorldChunk } from './worldChunk';
import {
  ConcentricWorldGenerator,
  createTileWithObject,
  getObjectDefinition,
  type WorldLayout,
} from './worldGenerator';

export type TileChangeListener = (delta: TileDelta) => void;

export class WorldMap {
  public readonly generator: ConcentricWorldGenerator;
  private readonly chunks = new Map<string, WorldChunk>();
  private readonly regrowingTiles = new Map<string, TileCoord>();
  private readonly modifiedTiles = new Map<string, TileDelta>();
  private readonly listeners = new Set<TileChangeListener>();

  constructor(seed: number, worldRadius = 256, layout?: WorldLayout) {
    this.generator = new ConcentricWorldGenerator(seed, worldRadius, layout);
  }

  public get seed(): number {
    return this.generator.seed;
  }

  public get worldRadius(): number {
    return this.generator.worldRadius;
  }

  public get regrowingCount(): number {
    return this.regrowingTiles.size;
  }

  public onTileChanged(listener: TileChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isInBounds(coord: TileCoord): boolean {
    const r = this.worldRadius;
    return coord.x >= -r && coord.x <= r && coord.y >= -r && coord.y <= r;
  }

  public getOrCreateChunk(cc: ChunkCoord): WorldChunk {
    const key = chunkKey(cc);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = this.generator.generateChunk(cc);
      this.chunks.set(key, chunk);
    }
    return chunk;
  }

  public getTile(coord: TileCoord): TileData {
    if (!this.isInBounds(coord)) {
      return createTileWithObject(
        GroundType.RockFloor,
        BiomeType.DeepRocks,
        TileObjectType.StoneWall,
      );
    }
    const cc = tileToChunk(coord, CHUNK_SIZE);
    const chunk = this.getOrCreateChunk(cc);
    const lx = floorMod(coord.x, CHUNK_SIZE);
    const ly = floorMod(coord.y, CHUNK_SIZE);
    return cloneTile(chunk.getLocal(lx, ly));
  }

  /** 큰 건물의 어느 칸이든 그 건물의 기준 칸으로 바꾼다. */
  public anchorOf(coord: TileCoord): TileCoord {
    const part = this.isInBounds(coord) ? this.getTile(coord).part : undefined;
    return part ? { x: coord.x + part.dx, y: coord.y + part.dy, layer: coord.layer } : coord;
  }

  /** 기준 칸을 바꾸면 큰 건물의 나머지 칸도 함께 생기고 없어진다. */
  public setTile(coord: TileCoord, data: TileData): void {
    if (!this.isInBounds(coord)) {
      return;
    }
    const old = this.getTile(coord);
    const next = cloneTile(data);
    if (next.object === TileObjectType.None) delete next.size;
    if (next.object !== TileObjectType.BuildingPart) delete next.part;
    this.storeTile(coord, next);
    if (old.size?.w === next.size?.w && old.size?.h === next.size?.h) return;
    for (const { dx, dy } of footprint(old.size)) {
      const at = { x: coord.x + dx, y: coord.y + dy, layer: coord.layer };
      const tile = this.getTile(at);
      if (tile.part?.dx === -dx && tile.part.dy === -dy) this.storeTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    }
    for (const { dx, dy } of footprint(next.size)) {
      if (!dx && !dy) continue;
      const at = { x: coord.x + dx, y: coord.y + dy, layer: coord.layer };
      const tile = this.getTile(at);
      this.storeTile(at, { ...createTileWithObject(tile.ground, tile.biome, TileObjectType.BuildingPart), part: { dx: -dx, dy: -dy } });
    }
  }

  private storeTile(coord: TileCoord, data: TileData): void {
    if (!this.isInBounds(coord)) return;
    const cc = tileToChunk(coord, CHUNK_SIZE);
    const chunk = this.getOrCreateChunk(cc);
    const lx = floorMod(coord.x, CHUNK_SIZE);
    const ly = floorMod(coord.y, CHUNK_SIZE);
    const stored = cloneTile(data);
    chunk.setLocal(lx, ly, stored);

    const tk = tileKey(coord);
    if (stored.regrowTimer > 0 && stored.regrowObject !== TileObjectType.None) {
      this.regrowingTiles.set(tk, coord);
    } else {
      this.regrowingTiles.delete(tk);
    }

    const delta: TileDelta = { coord: { ...coord }, newTile: cloneTile(stored) };
    this.modifiedTiles.set(tk, { coord: { ...coord }, newTile: cloneTile(stored) });
    for (const listener of this.listeners) {
      listener(delta);
    }
  }

  public getModifiedTiles(): TileDelta[] {
    const out: TileDelta[] = [];
    for (const delta of this.modifiedTiles.values()) {
      out.push({ coord: { ...delta.coord }, newTile: cloneTile(delta.newTile) });
    }
    return out;
  }

  public applyModifiedTiles(deltas: readonly TileDelta[], notify = false): void {
    for (const delta of deltas) {
      const coord = delta.coord;
      if (!this.isInBounds(coord)) continue;
      const cc = tileToChunk(coord, CHUNK_SIZE);
      const chunk = this.getOrCreateChunk(cc);
      const lx = floorMod(coord.x, CHUNK_SIZE);
      const ly = floorMod(coord.y, CHUNK_SIZE);
      const stored = cloneTile(delta.newTile);
      chunk.setLocal(lx, ly, stored);

      const tk = tileKey(coord);
      if (stored.regrowTimer > 0 && stored.regrowObject !== TileObjectType.None) {
        this.regrowingTiles.set(tk, { ...coord });
      } else {
        this.regrowingTiles.delete(tk);
      }

      const clonedDelta: TileDelta = { coord: { ...coord }, newTile: cloneTile(stored) };
      this.modifiedTiles.set(tk, clonedDelta);
      if (notify) {
        for (const listener of this.listeners) {
          listener({ coord: { ...coord }, newTile: cloneTile(stored) });
        }
      }
    }
  }

  public isSolid(coord: TileCoord): boolean {
    if (!this.isInBounds(coord)) {
      return true;
    }
    const cc = tileToChunk(coord, CHUNK_SIZE);
    const chunk = this.getOrCreateChunk(cc);
    const lx = floorMod(coord.x, CHUNK_SIZE);
    const ly = floorMod(coord.y, CHUNK_SIZE);
    return isTileSolid(chunk.getLocal(lx, ly));
  }

  public ensureChunksAround(center: TileCoord, chunkRadius: number): void {
    const centerChunk = tileToChunk(center, CHUNK_SIZE);
    for (let cy = centerChunk.chunkY - chunkRadius; cy <= centerChunk.chunkY + chunkRadius; cy++) {
      for (let cx = centerChunk.chunkX - chunkRadius; cx <= centerChunk.chunkX + chunkRadius; cx++) {
        this.getOrCreateChunk({ chunkX: cx, chunkY: cy, layer: center.layer });
      }
    }
  }

  public getLoadedChunks(): IterableIterator<WorldChunk> {
    return this.chunks.values();
  }

  public tickRegrowth(dt: number): void {
    if (this.regrowingTiles.size === 0 || dt <= 0) {
      return;
    }

    const snapshot = Array.from(this.regrowingTiles.values());
    for (const coord of snapshot) {
      const cc = tileToChunk(coord, CHUNK_SIZE);
      const chunk = this.getOrCreateChunk(cc);
      const lx = floorMod(coord.x, CHUNK_SIZE);
      const ly = floorMod(coord.y, CHUNK_SIZE);
      const tile = cloneTile(chunk.getLocal(lx, ly));

      if (tile.object !== TileObjectType.None || tile.regrowObject === TileObjectType.None) {
        tile.regrowTimer = 0;
        tile.regrowObject = TileObjectType.None;
        chunk.setLocal(lx, ly, tile);
        this.regrowingTiles.delete(tileKey(coord));
        continue;
      }

      tile.regrowTimer -= dt;
      if (tile.regrowTimer <= 0) {
        const regrowType = tile.regrowObject;
        const def = getObjectDefinition(regrowType);
        tile.object = regrowType;
        tile.objectHp = def.maxHp;
        tile.objectMaxHp = def.maxHp;
        tile.regrowTimer = 0;
        tile.regrowObject = TileObjectType.None;
        this.setTile(coord, tile);
      } else {
        // Silent countdown update without spamming TileDelta listeners.
        chunk.setLocal(lx, ly, tile);
      }
    }
  }
}
