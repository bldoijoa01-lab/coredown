import { FEATURES } from '../config/features';
import { ItemId } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';

export const OUTPOST_RADIUS = 5;
export const SUPPLY_ORDER_LIMIT = 5;
export const SUPPLY_ORDER_MAX = 99;
export const MINING_CONTRACT = { item: ItemId.IronOre, target: 6, reward: ItemId.MechanicalPart, rewardCount: 1 } as const;
export const RUIN_EXPEDITION = { partySize: 2, reward: ItemId.MechanicalPart, rewardCount: 2 } as const;
export const SUPPLY_ITEMS = [ItemId.Wood, ItemId.Stone, ItemId.CopperIngot, ItemId.IronIngot, ItemId.MechanicalPart, ItemId.BasicAmmo] as const;

const ALL_OUTPOST_STEPS = [
  { id: 'built', label: '지정 위치에 중계기, 주변에 포탑 설치' },
  { id: 'wired', label: '중계기와 포탑에 코어 전력 공급' },
  { id: 'lit', label: '주변에 횃불 또는 켜진 전등 설치' },
  { id: 'stocked', label: '전력이 들어오는 포탑에 탄약 보급' },
] as const;
export type OutpostStep = typeof ALL_OUTPOST_STEPS[number]['id'];
/** 끈 규칙(전력·탄약)의 단계는 보여 주지 않는다. */
export const OUTPOST_STEPS = ALL_OUTPOST_STEPS.filter((step) =>
  (FEATURES.power || step.id !== 'wired') && (FEATURES.turretAmmo || step.id !== 'stocked'));

export interface OutpostView {
  readonly site: TileCoord;
  readonly earned: readonly OutpostStep[];
  readonly current: readonly OutpostStep[];
}

export interface SupplyOrder {
  readonly id: number;
  readonly chest: TileCoord;
  readonly item: ItemId;
  readonly target: number;
}

export interface SupplyOrderView extends SupplyOrder {
  readonly quantity: number;
  readonly chestPresent: boolean;
}

export interface RoomBoardView {
  readonly outpost: OutpostView | null;
  readonly orders: readonly SupplyOrderView[];
  readonly mining?: { readonly stage: 'available' | 'active' | 'ready' | 'claimed'; readonly quantity: number };
  readonly expedition?: ExpeditionView;
}

export interface ExpeditionView {
  readonly stage: 'locked' | 'available' | 'active' | 'ready' | 'claimed';
  readonly site: TileCoord | null;
  readonly outpostReady: boolean;
}

export type RoomBoardCommand =
  | { kind: 'start_outpost' }
  | { kind: 'start_mining' | 'claim_mining' }
  | { kind: 'start_expedition' | 'claim_expedition' }
  | { kind: 'request_supply'; item: ItemId; target: number }
  | { kind: 'close_order' | 'cancel_order'; id: number };
