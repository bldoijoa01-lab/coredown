import { ItemId } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';

/** 텃밭 한 칸. crop이 None이면 비어 있다. progress는 0~1. */
export interface PlanterState {
  readonly coord: TileCoord;
  crop: ItemId;
  progress: number;
}

export const CROPS: Partial<Record<ItemId, { name: string; yield: ItemId; seconds: number; dayOnly: boolean }>> = {
  [ItemId.GrainSeed]: { name: '외계 곡물', yield: ItemId.Grain, seconds: 360, dayOnly: true },
  [ItemId.Spore]: { name: '발광 버섯', yield: ItemId.Mushroom, seconds: 480, dayOnly: false },
};
export const HARVEST_YIELD = 2;

export type FoodBuff = 'stew';
export const FOODS: Partial<Record<ItemId, { fullness: number; buff?: FoodBuff }>> = {
  [ItemId.Berry]: { fullness: 15 },
  [ItemId.Bread]: { fullness: 35 },
  [ItemId.Stew]: { fullness: 60, buff: 'stew' },
};

export const SATIETY = {
  MAX: 100,
  START: 60,
  DRAIN_PER_SECOND: 2 / 60,
  FULL_AT: 70,
  HUNGRY_AT: 20,
  FULL_MOVE_MULT: 1.1,
  FULL_MINING_MULT: 1.15,
  HUNGRY_MULT: 0.9,
  FULL_REGEN_PER_SECOND: 0.5,
  EAT_SECONDS: 1.5,
  BUFF_SECONDS: 300,
} as const;

export function satietyMultiplier(satiety: number, fullMult: number): number {
  return satiety >= SATIETY.FULL_AT ? fullMult : satiety <= SATIETY.HUNGRY_AT ? SATIETY.HUNGRY_MULT : 1;
}
