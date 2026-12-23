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

export type FoodBuff = 'stew' | 'pie' | 'lunch' | 'soup' | 'pot';
export const FOODS: Partial<Record<ItemId, { fullness: number; buff?: FoodBuff }>> = {
  [ItemId.Berry]: { fullness: 15 },
  [ItemId.Bread]: { fullness: 35 },
  [ItemId.Stew]: { fullness: 60, buff: 'stew' },
  [ItemId.MinerPie]: { fullness: 50, buff: 'pie' },
  [ItemId.Lunchbox]: { fullness: 45, buff: 'lunch' },
  [ItemId.HealSoup]: { fullness: 40, buff: 'soup' },
};

export const BUFF_NAMES: Record<FoodBuff, string> = { stew: '밤눈', pie: '채굴', lunch: '구르기', soup: '회복', pot: '든든' };
export const BUFF_TOASTS: Record<FoodBuff, string> = {
  stew: '5분 동안 밤눈이 밝아져요.',
  pie: '5분 동안 채굴이 15% 빨라져요.',
  lunch: '5분 동안 구르기를 더 자주 할 수 있어요.',
  soup: '5분 동안 안 맞으면 체력이 차올라요.',
  pot: '5분 동안 받는 피해가 줄어요.',
};
export const PIE_MINING_MULT = 1.15;
export const LUNCH_DASH_MULT = 0.75;
export const SOUP_REGEN_PER_SECOND = 1;
/** 포만감이 없는 규칙: 이만큼 안 맞으면 체력이 저절로 찬다. 음식은 배부름만큼 바로 회복한다. */
export const REST_CALM_SECONDS = 5;
export const REST_REGEN_PER_SECOND = 2;
export const SOUP_CALM_SECONDS = 5;
export const POT_DAMAGE_MULT = 0.9;
export const POT_FULLNESS = 40;
export const POT_SERVINGS = 4;

/** 온실 재배판은 텃밭보다 30% 빠르다. */
export const TRAY_SPEED = 1.3;
export const TRAY_WATTS = 5;
export const GREENHOUSE_COST = [
  { id: ItemId.Wood, need: 60 },
  { id: ItemId.IronIngot, need: 10 },
] as const;
/** 온실 모듈 자리는 코어에서 아래로 세 칸이다. */
export const GREENHOUSE_OFFSET = { x: 0, y: 3 } as const;
export const GREENHOUSE_SLOTS = 4;

export interface GreenhouseSlot { crop: ItemId; progress: number }
export interface GreenhouseState { readonly coord: TileCoord; slots: GreenhouseSlot[] }
/** 든든 냄비 한 솥. 한 사람이 한 번씩 먹는다. */
export interface PotState { readonly coord: TileCoord; eaters: string[] }

/** 온실 모듈은 불이 켜져 있어 밤낮 없이 자란다. 다 자라면 거둘 때까지 기다린다. */
export function advanceGreenhouse(greenhouse: GreenhouseState, seconds: number): number {
  let ripened = 0;
  for (const slot of greenhouse.slots) {
    const crop = CROPS[slot.crop];
    if (!crop || slot.progress >= 1) continue;
    slot.progress = Math.min(1, slot.progress + seconds / crop.seconds);
    if (slot.progress >= 1) ripened++;
  }
  return ripened;
}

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
