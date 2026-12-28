import { BiomeType, GroundType, TileObjectType } from '../../core';

/** 때리거나 부술 때 나는 소리의 결. */
export type Material = 'wood' | 'leaf' | 'stone' | 'ore' | 'metal' | 'glass';
export type Footing = 'grass' | 'dirt' | 'stone' | 'water';

export function materialOf(object: TileObjectType): Material {
  switch (object) {
    case TileObjectType.AlienTree: case TileObjectType.GlowTree: case TileObjectType.WoodWall: case TileObjectType.Chest:
    case TileObjectType.Workbench: case TileObjectType.Gate: case TileObjectType.Torch: case TileObjectType.Planter: case TileObjectType.MushroomBed: case TileObjectType.BigGarden:
      return 'wood';
    case TileObjectType.AlienGrass: case TileObjectType.WildBerry: case TileObjectType.WildGrain: case TileObjectType.WildMushroom:
    case TileObjectType.Vine: case TileObjectType.StickyBog:
      return 'leaf';
    case TileObjectType.CopperOreWall: case TileObjectType.IronOreWall: case TileObjectType.RareOreWall: case TileObjectType.RichCrystalWall: case TileObjectType.RichIronWall: case TileObjectType.RichTitaniumWall: case TileObjectType.BlackIronWall: case TileObjectType.FrostIronWall: case TileObjectType.HeartStoneWall: case TileObjectType.CoalWall:
    case TileObjectType.TinWall: case TileObjectType.IronLump: case TileObjectType.TitaniumLump:
      return 'ore';
    case TileObjectType.CrystalTree: case TileObjectType.QuartzWall: case TileObjectType.CrystalLump: case TileObjectType.GlitterRock:
    case TileObjectType.GlassWall: case TileObjectType.GreenhouseWall:
      return 'glass';
    case TileObjectType.None: case TileObjectType.StoneWall: case TileObjectType.StoneWallBuilt: case TileObjectType.Furnace: case TileObjectType.Bedrock:
      return 'stone';
    default:
      // 나머지는 기계와 설비다.
      return 'metal';
  }
}

export function footingOf(ground: GroundType, wet: boolean): Footing {
  if (wet) return 'water';
  return ground === GroundType.Grass ? 'grass' : ground === GroundType.Dirt ? 'dirt' : 'stone';
}

/** 환경음이 갈리는 곳. */
export type Habitat = 'meadow' | 'rocks' | 'glow' | 'volcano' | 'cave';

export function habitatOf(biome: BiomeType, layer: number): Habitat {
  if (layer < 0) return 'cave';
  if (biome === BiomeType.VolcanicZone) return 'volcano';
  if (biome === BiomeType.GlowingForest) return 'glow';
  return biome === BiomeType.LandingPlains ? 'meadow' : 'rocks';
}
