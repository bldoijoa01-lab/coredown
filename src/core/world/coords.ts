export const CHUNK_SIZE = 16;

export interface TileCoord {
  readonly x: number;
  readonly y: number;
  readonly layer: number;
}

export interface ChunkCoord {
  readonly chunkX: number;
  readonly chunkY: number;
  readonly layer: number;
}

export function floorDiv(value: number, divisor: number): number {
  return Math.floor(value / divisor);
}

export function floorMod(value: number, divisor: number): number {
  const r = value % divisor;
  return r < 0 ? r + divisor : r;
}

export function makeTileCoord(x: number, y: number, layer = 0): TileCoord {
  return { x, y, layer };
}

export function offsetTile(coord: TileCoord, dx: number, dy: number, dLayer = 0): TileCoord {
  return { x: coord.x + dx, y: coord.y + dy, layer: coord.layer + dLayer };
}

export function tileToChunk(coord: TileCoord, chunkSize = CHUNK_SIZE): ChunkCoord {
  return {
    chunkX: floorDiv(coord.x, chunkSize),
    chunkY: floorDiv(coord.y, chunkSize),
    layer: coord.layer,
  };
}

export function tileKey(coord: TileCoord): string {
  return `${coord.x},${coord.y},${coord.layer}`;
}

export function chunkKey(coord: ChunkCoord): string {
  return `${coord.chunkX},${coord.chunkY},${coord.layer}`;
}

export function tileEquals(a: TileCoord, b: TileCoord): boolean {
  return a.x === b.x && a.y === b.y && a.layer === b.layer;
}

export function chunkEquals(a: ChunkCoord, b: ChunkCoord): boolean {
  return a.chunkX === b.chunkX && a.chunkY === b.chunkY && a.layer === b.layer;
}

export function tileDistanceSq(a: TileCoord, b: TileCoord): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.layer - b.layer;
  return dx * dx + dy * dy + dz * dz;
}

export function tileDistance(a: TileCoord, b: TileCoord): number {
  return Math.sqrt(tileDistanceSq(a, b));
}
