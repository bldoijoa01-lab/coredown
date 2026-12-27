import { ItemId } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';
import { TileObjectType } from '../world/types';

/** 텃밭 한 칸. crop이 None이면 비어 있다. progress는 0~1. */
export interface PlanterState {
  readonly coord: TileCoord;
  crop: ItemId;
  progress: number;
  /** 심은 사람. 거둘 때 농사가 오른다. */
  by?: string;
  /** 거름이 남은 횟수. */
  rich?: number;
}

export const CROPS: Partial<Record<ItemId, { name: string; yield: ItemId; seconds: number; dayOnly: boolean }>> = {
  [ItemId.GrainSeed]: { name: '외계 곡물', yield: ItemId.Grain, seconds: 360, dayOnly: true },
  [ItemId.Spore]: { name: '발광 버섯', yield: ItemId.Mushroom, seconds: 480, dayOnly: false },
  [ItemId.Herb]: { name: '약초', yield: ItemId.Herb, seconds: 600, dayOnly: true },
};
export const HARVEST_YIELD = 2;
/** 농사 해금. 거름은 풀을 넣고 그 뒤 몇 번 거둘 때까지 더 나온다. 버섯밭·큰 텃밭은 텃밭보다 몇 배로 거둔다. 값은 초안이다. */
export const PLOT = { RICH_AT: 20, HERB_AT: 30, RICH_FIBER: 5, RICH_HARVESTS: 3, RICH_YIELD: 1.5, BED_YIELD: 2, BED_SPEED: 1.25, BIG_YIELD: 4, HERB_SHARE: 0.5 } as const;
export const isPlot = (object: TileObjectType): boolean => object === TileObjectType.Planter || object === TileObjectType.MushroomBed || object === TileObjectType.BigGarden;

/** 밤 규칙의 텃밭: 심지 않아도 자라 창고에 쌓이고, 해가 지면 팀이 밤참을 먹는다. 값은 초안이다. */
export const FARM = { YIELD: 4, MEAL: 2, GUARD: 0.9, REST: 2 } as const;

export type FoodBuff = 'stew' | 'pie' | 'lunch' | 'soup' | 'pot' | 'travel' | 'feast';
export const FOODS: Partial<Record<ItemId, { fullness: number; buff?: FoodBuff }>> = {
  [ItemId.Berry]: { fullness: 15 },
  [ItemId.Bread]: { fullness: 35 },
  [ItemId.RoastMeat]: { fullness: 30 },
  [ItemId.DriedMeat]: { fullness: 20 },
  [ItemId.Stew]: { fullness: 60, buff: 'stew' },
  [ItemId.MinerPie]: { fullness: 50, buff: 'pie' },
  [ItemId.Lunchbox]: { fullness: 45, buff: 'lunch' },
  [ItemId.HealSoup]: { fullness: 40, buff: 'soup' },
  [ItemId.Herb]: { fullness: 40 },
  [ItemId.FieldMeal]: { fullness: 60, buff: 'travel' },
  [ItemId.TeamPot]: { fullness: 50, buff: 'pot' },
  [ItemId.Feast]: { fullness: 100, buff: 'feast' },
};

export const BUFF_NAMES: Record<FoodBuff, string> = { stew: '밤눈', pie: '채굴', lunch: '구르기', soup: '회복', pot: '든든', travel: '발걸음', feast: '특식' };
export const BUFF_TOASTS: Record<FoodBuff, string> = {
  stew: '5분 동안 밤눈이 밝아져요.',
  pie: '5분 동안 채굴이 15% 빨라져요.',
  lunch: '5분 동안 구르기를 더 자주 할 수 있어요.',
  soup: '5분 동안 안 맞으면 체력이 차올라요.',
  pot: '5분 동안 받는 피해가 줄어요.',
  travel: '5분 동안 빨리 걸어요.',
  feast: '5분 동안 덜 다치고, 자주 구르고, 쉬면 빨리 나아요.',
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
/** 요리 해금의 음식. 값은 초안이다. */
export const MEAL_FX = { TRAVEL_SPEED: 1.12, FIELD_EAT: 0.5, SHARE_RADIUS: 4, FEAST_GUARD: 0.85 } as const;

/** 온실 재배판은 텃밭보다 30% 빠르다. */
export const TRAY_SPEED = 1.3;
export const TRAY_WATTS = 5;

/** 든든 냄비 한 솥. 한 사람이 한 번씩 먹는다. */
export interface PotState { readonly coord: TileCoord; eaters: string[] }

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
