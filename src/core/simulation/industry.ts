import { ItemId } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';
import { TileObjectType } from '../world/types';

/** 광맥과 거기서 나오는 광석. 티타늄은 손으로만 캔다. */
export const VEIN_ORES: Partial<Record<TileObjectType, ItemId>> = {
  [TileObjectType.CopperOreWall]: ItemId.CopperOre,
  [TileObjectType.IronOreWall]: ItemId.IronOre,
  [TileObjectType.RareOreWall]: ItemId.RareOre,
  [TileObjectType.CoalWall]: ItemId.Coal,
  [TileObjectType.TinWall]: ItemId.TinOre,
  [TileObjectType.QuartzWall]: ItemId.Quartz,
  [TileObjectType.RichCrystalWall]: ItemId.CopperOre,
  [TileObjectType.RichIronWall]: ItemId.IronOre,
  [TileObjectType.RichTitaniumWall]: ItemId.RareOre,
};
export const automaticOre = (object: TileObjectType): ItemId | undefined => VEIN_ORES[object] === ItemId.RareOre ? undefined : VEIN_ORES[object];
export const MINER_SECONDS = 5;
/** 채집기가 손이 닿는 칸 수와 거기서 모으는 것. 나무와 바위는 닳지 않는다. */
export const GATHER_REACH = 2;
export const GATHER_SOURCES: readonly { id: ItemId; objects: readonly TileObjectType[] }[] = [
  { id: ItemId.Wood, objects: [TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree] },
  { id: ItemId.Stone, objects: [TileObjectType.StoneWall, TileObjectType.CrystalLump, TileObjectType.IronLump, TileObjectType.TitaniumLump, TileObjectType.GlitterRock] },
];
export const MINER_STORE_MAX = 50;
export const MINER_WATTS = 20;
/** 석탄 한 개는 발전기를 목재의 세 배 오래 돌린다. */
export const COAL_FUEL_MULT = 3;

export interface MinerState {
  /** 광맥 옆에 붙은 채굴기. 없으면 예전의 광맥 위 채굴기라 불러올 때 돌려준다. */
  face?: boolean;
  readonly coord: TileCoord;
  /** 채굴기가 올라앉은 광맥. 철거하면 되돌린다. */
  readonly vein: TileObjectType;
  progress: number;
  stored: number;
}
