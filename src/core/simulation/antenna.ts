import { ItemId } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';
import { BiomeType, GroundType, TileObjectType } from '../world/types';

export const ANTENNA_COST = [
  { id: ItemId.CopperIngot, need: 15 },
  { id: ItemId.MechanicalPart, need: 2 },
] as const;
/** 안테나 자리는 코어에서 왼쪽으로 세 칸이다. */
export const ANTENNA_OFFSET = { x: -3, y: 0 } as const;
export const ANTENNA_RAID_SIZE = 4;

export type SignalDirection = 'east' | 'west' | 'south' | 'north';
export const SIGNAL_DIRECTIONS: Record<SignalDirection, { label: string; x: number; y: number }> = {
  east: { label: '동쪽', x: 1, y: 0 },
  west: { label: '서쪽', x: -1, y: 0 },
  south: { label: '남쪽', x: 0, y: 1 },
  north: { label: '북쪽', x: 0, y: -1 },
};

export type SignalSiteKind = 'greenhouse' | 'mine' | 'hold';
export const SIGNAL_SITES: Record<SignalSiteKind, { name: string; loot: readonly (readonly { id: ItemId; count: number }[])[] }> = {
  greenhouse: { name: '야생 온실', loot: [
    [{ id: ItemId.GrainSeed, count: 6 }, { id: ItemId.Spore, count: 6 }],
    [{ id: ItemId.Stew, count: 3 }, { id: ItemId.Bread, count: 3 }],
    [{ id: ItemId.Grain, count: 8 }, { id: ItemId.Mushroom, count: 6 }],
  ] },
  mine: { name: '폐광', loot: [
    [{ id: ItemId.IronOre, count: 20 }, { id: ItemId.CopperOre, count: 20 }],
    [{ id: ItemId.RareOre, count: 6 }],
    [{ id: ItemId.IronIngot, count: 8 }, { id: ItemId.FuseItem, count: 2 }],
  ] },
  hold: { name: '추락한 화물칸', loot: [
    [{ id: ItemId.MechanicalPart, count: 3 }, { id: ItemId.BasicAmmo, count: 20 }],
    [{ id: ItemId.BatteryItem, count: 2 }, { id: ItemId.FuseItem, count: 3 }],
    [{ id: ItemId.IronIngot, count: 6 }, { id: ItemId.CopperIngot, count: 10 }],
  ] },
};
export const SIGNAL_SITE_ORDER: readonly SignalSiteKind[] = ['greenhouse', 'mine', 'hold'];

export interface SignalSite {
  readonly kind: SignalSiteKind;
  readonly x: number;
  readonly y: number;
}

export interface AntennaState {
  readonly coord: TileCoord;
  active: boolean;
  /** 가동 버튼을 한 번 누른 상태. */
  armed: boolean;
  signal: SignalSite | null;
  /** 보상까지 챙긴 신호 수. */
  cleared: number;
}

export const signalCrates = (site: SignalSite): { x: number; y: number }[] =>
  [-2, 0, 2].map((dx) => ({ x: site.x + dx, y: site.y - 1 }));

/** 원정지 한 곳의 칸들. 앞(아래)이 입구다. */
export function signalSiteTiles(site: SignalSite): { x: number; y: number; ground: GroundType; biome: BiomeType; object: TileObjectType }[] {
  const tiles = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) {
    const back = dy === -2 && Math.abs(dx) <= 3;
    const side = Math.abs(dx) === 3 && dy >= -1 && dy <= 1;
    const inside = Math.abs(dx) <= 2 && dy >= -1 && dy <= 1;
    const crate = dy === -1 && (dx === 0 || Math.abs(dx) === 2);
    let object = TileObjectType.None;
    let ground = inside ? GroundType.RockFloor : GroundType.Dirt;
    let biome = BiomeType.ShallowRocks;
    if (crate) object = TileObjectType.CargoCrate;
    else if (site.kind === 'greenhouse') {
      biome = BiomeType.GlowingForest;
      ground = GroundType.Grass;
      if (back || side) object = TileObjectType.GreenhouseWall;
      else if (inside && dy >= 0) object = TileObjectType.Vine;
      else if (Math.abs(dx) === 4 && dy % 2 === 0) object = dx < 0 ? TileObjectType.WildGrain : TileObjectType.WildMushroom;
    } else if (site.kind === 'mine') {
      ground = GroundType.RockFloor;
      // 입구 통로 하나만 뚫려 있고 안은 광맥으로 막혀 있다.
      if (back || side) object = TileObjectType.StoneWall;
      else if (dx === 0 && dy === 0) object = TileObjectType.ElevatorBroken;
      else if (inside && dx !== 0 && dy >= 0 && !(Math.abs(dx) === 1 && dy === 0)) object = (dx + dy) % 2 === 0 ? TileObjectType.IronOreWall : Math.abs(dx) === 2 ? TileObjectType.RareOreWall : TileObjectType.StoneWall;
    } else if (back || (side && dy <= 0)) object = TileObjectType.CargoBulkhead;
    tiles.push({ x: site.x + dx, y: site.y + dy, ground, biome, object });
  }
  return tiles;
}
