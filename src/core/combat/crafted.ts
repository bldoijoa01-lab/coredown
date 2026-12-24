/**
 * 부품 조합 무기(2026-12-23 사용자 요청, 듀랑고 느낌). 날·자루·끈마다 재료를 고르고,
 * 재료가 피해·속도·사거리·내구도·특성을 정한다. 값은 초안이다.
 */
import { ItemId, type Forge } from '../items/itemTypes';

export type CraftedType = 'spear' | 'sword' | 'greatsword' | 'axe' | 'club' | 'bow';
export type PartSlot = 0 | 1 | 2;

export interface CraftedSpec {
  readonly id: CraftedType;
  readonly item: ItemId;
  readonly name: string;
  /** 부품 이름: 날·자루·끈 자리. */
  readonly parts: readonly [string, string, string];
  /** 부품마다 재료를 몇 몫 쓰는지. */
  readonly size: readonly [number, number, number];
  readonly station: 'workshop' | 'advanced' | 'elite';
  readonly era?: number;
  readonly extra?: readonly { readonly id: ItemId; readonly count: number }[];
  readonly desc: string;
}

export const CRAFTED: readonly CraftedSpec[] = [
  { id: 'spear', item: ItemId.WoodSpear, name: '창', parts: ['날', '자루', '끈'], size: [1, 1, 1], station: 'workshop', desc: '길게 찔러요' },
  { id: 'axe', item: ItemId.BattleAxe, name: '도끼', parts: ['도끼날', '자루', '끈'], size: [2, 1, 1], station: 'workshop', desc: '세게 내려찍어요' },
  { id: 'club', item: ItemId.Club, name: '둔기', parts: ['머리', '자루', '끈'], size: [2, 1, 1], station: 'workshop', desc: '적을 멀리 밀쳐요' },
  { id: 'bow', item: ItemId.Bow, name: '활', parts: ['화살촉', '활대', '시위'], size: [1, 2, 1], station: 'workshop', desc: '멀리서 화살을 쏴요' },
  { id: 'sword', item: ItemId.IronSword, name: '검', parts: ['검날', '손잡이', '끈'], size: [2, 1, 1], station: 'advanced', era: 2, extra: [{ id: ItemId.NestCrystal, count: 1 }], desc: '넓게 베어요' },
  { id: 'greatsword', item: ItemId.GreatSword, name: '대검', parts: ['검날', '손잡이', '끈'], size: [3, 2, 1], station: 'elite', era: 4, extra: [{ id: ItemId.BossHeart, count: 1 }], desc: '가장 무겁고 세요' },
];

/** 날: 피해 배율. 자루: 휘두르는 간격 배율과 더 닿는 거리. 끈: 내구도. cost는 한 몫에 드는 수. */
export interface Blade { readonly cost: number; readonly damage: number }
export interface Haft { readonly cost: number; readonly speed: number; readonly reach: number }
export interface Binding { readonly cost: number; readonly dur: number }

const blade = (damage: number, cost = 1): Blade => ({ damage, cost });
const haft = (speed: number, reach = 0, cost = 1): Haft => ({ speed, reach, cost });
const binding = (dur: number, cost = 1): Binding => ({ dur, cost });

export const BLADES: Partial<Record<ItemId, Blade>> = {
  [ItemId.Wood]: blade(0.85, 8), [ItemId.Stone]: blade(1, 8), [ItemId.CopperOre]: blade(1.05, 8), [ItemId.IronOre]: blade(1.2, 8),
  [ItemId.RareOre]: blade(1.35, 8), [ItemId.Claw]: blade(1.2), [ItemId.Fang]: blade(1.2), [ItemId.BigBone]: blade(1.15),
  [ItemId.Carapace]: blade(1.1), [ItemId.Crystal]: blade(1.15), [ItemId.NestCrystal]: blade(1.35),
  [ItemId.FineStone]: blade(1.15), [ItemId.FineCrystal]: blade(1.2), [ItemId.FineIron]: blade(1.4), [ItemId.FineTitanium]: blade(1.55),
  [ItemId.ChargeHorn]: blade(1.6), [ItemId.QueenSac]: blade(1.4), [ItemId.ColossusPlate]: blade(1.5), [ItemId.MotherCore]: blade(1.6),
};
export const HAFTS: Partial<Record<ItemId, Haft>> = {
  [ItemId.Wood]: haft(1, 0, 8), [ItemId.FineWood]: haft(0.88, 0.1), [ItemId.BigBone]: haft(1.08, 0.3), [ItemId.Stone]: haft(1.12, 0, 8),
  [ItemId.IronOre]: haft(1.08, 0.1, 8), [ItemId.RareOre]: haft(0.95, 0.15, 8), [ItemId.Carapace]: haft(1.04, 0.1), [ItemId.StormFeather]: haft(0.75, 0.1),
};
export const BINDINGS: Partial<Record<ItemId, Binding>> = {
  [ItemId.Fiber]: binding(100, 4), [ItemId.Hide]: binding(170), [ItemId.Carapace]: binding(200), [ItemId.VenomSac]: binding(90),
  [ItemId.Meat]: binding(80), [ItemId.Crystal]: binding(110), [ItemId.NestCrystal]: binding(150), [ItemId.QueenSac]: binding(180),
  [ItemId.StormFeather]: binding(160), [ItemId.MotherCore]: binding(260),
};
export const PART_TABLES = [BLADES, HAFTS, BINDINGS] as const;

/** 가공: 부품마다 한 가지. 숙련 단계가 차야 하고 재료가 1.5배 든다. */
export const PREPS: readonly { readonly name: string; readonly level: number; readonly effect: string }[] = [
  { name: '갈기', level: 2, effect: '피해 +12%, 날의 특성이 세져요' },
  { name: '말리기', level: 3, effect: '7% 빨라지고 자루의 특성이 세져요' },
  { name: '무두질', level: 4, effect: '내구도 +30%, 끈의 특성이 세져요' },
];
export const PREP = { DAMAGE: 1.12, SPEED: 0.93, DUR: 1.3, COST: 1.5, TRAIT: 1.5 } as const;

/** 숙련: 만들 때마다 1씩. 단계마다 피해 +5%, 내구도 +10%. */
export const MASTERY_XP = [0, 3, 8, 16, 28] as const;
export const masteryLevel = (xp: number): number => MASTERY_XP.filter((need) => xp >= need).length;
export const MASTERY = { DAMAGE: 0.05, DUR: 0.1 } as const;

export function findCrafted(type: unknown): CraftedSpec | undefined {
  return CRAFTED.find((c) => c.id === type);
}

export function assembleCost(spec: CraftedSpec, mats: readonly ItemId[], prep: number): { id: ItemId; count: number }[] {
  const need = new Map<ItemId, number>();
  mats.forEach((id, i) => {
    const part = PART_TABLES[i]?.[id];
    if (!part) return;
    need.set(id, (need.get(id) ?? 0) + Math.ceil(part.cost * spec.size[i]! * (prep & (1 << i) ? PREP.COST : 1)));
  });
  for (const e of spec.extra ?? []) need.set(e.id, (need.get(e.id) ?? 0) + e.count);
  return [...need].map(([id, count]) => ({ id, count }));
}

export function durabilityOf(mats: readonly ItemId[], prep: number, level: number): number {
  const base = BINDINGS[mats[2]!]?.dur ?? 100;
  return Math.round(base * (prep & 4 ? PREP.DUR : 1) * (1 + MASTERY.DUR * (level - 1)));
}

/** 다 닳은 무기를 고치는 값: 날과 끈 재료를 만들 때의 절반. */
export function repairCost(spec: CraftedSpec, forge: Forge): { id: ItemId; count: number }[] {
  const need = new Map<ItemId, number>();
  for (const i of [0, 2] as const) {
    const id = forge.mats[i]!, part = PART_TABLES[i][id];
    if (part) need.set(id, (need.get(id) ?? 0) + Math.max(1, Math.ceil((part.cost * spec.size[i]!) / 2)));
  }
  return [...need].map(([id, count]) => ({ id, count }));
}
