import { CHUNK_SIZE, type ChunkCoord } from './coords';
import { BiomeType, GroundType, TileObjectType, type TileData } from './types';

function emptyTile(): TileData {
  return {
    ground: GroundType.Grass,
    biome: BiomeType.LandingPlains,
    object: TileObjectType.None,
    objectHp: 0,
    objectMaxHp: 0,
    regrowTimer: 0,
    regrowObject: TileObjectType.None,
  };
}

export class WorldChunk {
  public readonly coord: ChunkCoord;
  private readonly tiles: TileData[];
  public isDirty = true;

  constructor(coord: ChunkCoord) {
    this.coord = coord;
    this.tiles = new Array<TileData>(CHUNK_SIZE * CHUNK_SIZE);
    for (let i = 0; i < this.tiles.length; i++) {
      this.tiles[i] = emptyTile();
    }
  }

  public getLocal(lx: number, ly: number): TileData {
    return this.tiles[ly * CHUNK_SIZE + lx];
  }

  public setLocal(lx: number, ly: number, data: TileData): void {
    this.tiles[ly * CHUNK_SIZE + lx] = data;
    this.isDirty = true;
  }
}
