/** 개편 5단계 ②: 낮 사건과 추락한 상인. 안 해도 손해는 없다. 확률과 값은 초안이다. */
import { ItemId } from '../items/itemTypes';
import type { AmmoKind } from './build';

export type DayEventKind = 'cargo' | 'seed' | 'robot' | 'meteor' | 'bug' | 'merchant';
export type OfferGain =
  | { kind: 'item'; id: ItemId; count: number }
  | { kind: 'ammo'; ammo: AmmoKind; shots: number }
  | { kind: 'blueprint' }
  | { kind: 'chip' }
  | { kind: 'relic' };
export interface Offer {
  readonly name: string;
  readonly cost: readonly { readonly id: ItemId; readonly count: number }[];
  readonly gain: OfferGain;
  /** 남는 자원 바꾸기는 여러 번 된다. */
  readonly repeat?: boolean;
  sold?: boolean;
}
export interface DayEvent {
  readonly id: number;
  readonly kind: DayEventKind;
  x: number;
  y: number;
  /** 씨앗과 운석을 몇 번 더 쳐야 하는지. */
  hp: number;
  /** 지키거나 덮치는 놈들이 이미 나왔다. */
  woke?: boolean;
  /** 로봇이 따라가는 팀원. */
  follow?: string;
  offers?: Offer[];
}

export const DAY_EVENTS: Record<DayEventKind, { name: string; verb: string; chance: number; near: number; far: number; hp: number }> = {
  cargo: { name: '추락 화물', verb: '상자 열기', chance: 0.2, near: 20, far: 34, hp: 1 },
  seed: { name: '둥지 씨앗', verb: '부수기', chance: 0.18, near: 18, far: 30, hp: 5 },
  robot: { name: '조난 로봇', verb: '데려가기', chance: 0.12, near: 24, far: 40, hp: 1 },
  meteor: { name: '운석', verb: '캐기', chance: 0.15, near: 20, far: 38, hp: 3 },
  bug: { name: '황금 벌레', verb: '잡기', chance: 0.15, near: 12, far: 22, hp: 1 },
  merchant: { name: '추락한 상인', verb: '거래하기', chance: 0.2, near: 7, far: 12, hp: 1 },
};
export const EVENT_MAX = 3;
/** 도망가는 황금 벌레의 빠르기(타일/초). 사람보다 느리다. */
export const BUG_SPEED = 3;
export const ROBOT_SPEED = 3.5;

const c = (id: ItemId, count: number) => ({ id, count });
const AMMO_OFFERS: readonly Offer[] = (['pierce', 'flame', 'frost'] as const).map((ammo) => ({
  name: `${ammo === 'pierce' ? '관통' : ammo === 'flame' ? '화염' : '냉각'}탄 60발`, cost: [c(ItemId.Wood, 60), c(ItemId.Stone, 60)], gain: { kind: 'ammo', ammo, shots: 60 },
}));
const TRADES: readonly Offer[] = [
  { name: '돌 40', cost: [c(ItemId.Wood, 60)], gain: { kind: 'item', id: ItemId.Stone, count: 40 }, repeat: true },
  { name: '목재 40', cost: [c(ItemId.Stone, 60)], gain: { kind: 'item', id: ItemId.Wood, count: 40 }, repeat: true },
  { name: '철 주괴 10', cost: [c(ItemId.Wood, 100), c(ItemId.Stone, 100)], gain: { kind: 'item', id: ItemId.IronIngot, count: 10 }, repeat: true },
  { name: '유리 8', cost: [c(ItemId.IronIngot, 10)], gain: { kind: 'item', id: ItemId.Glass, count: 8 }, repeat: true },
  { name: '기계 부품 6', cost: [c(ItemId.IronIngot, 15), c(ItemId.CopperOre, 10)], gain: { kind: 'item', id: ItemId.MechanicalPart, count: 6 }, repeat: true },
];
const BLUEPRINT: Offer = { name: '설계도 (지금 연구의 남은 자원 절반)', cost: [c(ItemId.Wood, 80), c(ItemId.Stone, 80), c(ItemId.IronIngot, 10)], gain: { kind: 'blueprint' } };
const RELIC: Offer = { name: '전설 장비', cost: [c(ItemId.IronIngot, 60), c(ItemId.MechanicalPart, 30)], gain: { kind: 'relic' } };

const CHIP: Offer = { name: '고대 칩 1개', cost: [c(ItemId.IronIngot, 30), c(ItemId.MechanicalPart, 8)], gain: { kind: 'chip' } };

/** 올 때마다 다른 물건: 바꾸기 둘, 특수탄 하나, 설계도. 가끔 전설 장비. */
export function merchantOffers(rand: (i: number) => number): Offer[] {
  const pick = <T>(list: readonly T[], i: number): T => list[Math.min(list.length - 1, Math.floor(rand(i) * list.length))]!;
  const first = pick(TRADES, 1);
  const second = pick(TRADES.filter((t) => t !== first), 2);
  const list = [first, second, pick(AMMO_OFFERS, 3), BLUEPRINT, CHIP, ...(rand(4) < 0.15 ? [RELIC] : [])];
  return list.map((o) => ({ ...o }));
}
export const cloneEvents = (list: readonly DayEvent[]): DayEvent[] => list.map((e) => ({ ...e, offers: e.offers?.map((o) => ({ ...o })) }));
