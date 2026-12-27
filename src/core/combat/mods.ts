/**
 * 개조(2026-12-25 사용자 요청 '듀랑고와 동일하게'). 다 만든 근접 무기와 옷에 이름 있는 개조를 하나 한다.
 * 듀랑고의 목록(못 박기·돌/뼈/이빨/상아 장식·옷감 덜기·솜 덧대기·주머니 달기)을 우리 능력치로 옮겼다. 값은 초안이다.
 */
import { ItemId, type Forge, type ItemStack } from '../items/itemTypes';
import type { Climate } from '../simulation/climate';
import type { CatId } from '../simulation/skillCats';
import { QUALITY, craftedByItem, type CraftedSpec } from './crafted';

export type ModType = 'nail' | 'light' | 'point' | 'stone' | 'thin' | 'pad' | 'pocket' | 'filter' | 'bone' | 'teeth' | 'ivory';
export interface ModSpec {
  readonly id: ModType;
  readonly name: string;
  readonly on: 'weapon' | 'wear' | 'pack';
  /** 딸려 열리는 해금. */
  readonly need: readonly [CatId, number];
  /** 첫 재료의 레벨이 효과를 정한다. */
  readonly cost: readonly { readonly id: ItemId; readonly count: number }[];
  /** Lv1일 때의 효과. 비율이고, 재료 레벨을 따라 커진다. */
  readonly damage?: number;
  readonly pace?: number;
  readonly crit?: number;
  /** 들고 있을 때 덜 다치는 비율. */
  readonly guard?: number;
  readonly pierce?: true;
  readonly shelter?: readonly [Climate, number];
  readonly carry?: number;
}
export const MODS: readonly ModSpec[] = [
  { id: 'nail', name: '못 박기', on: 'weapon', need: ['process', 5], cost: [{ id: ItemId.IronIngot, count: 2 }], damage: 0.08 },
  { id: 'light', name: '가볍게 깎기', on: 'weapon', need: ['process', 10], cost: [{ id: ItemId.Plank, count: 2 }], pace: 0.07 },
  { id: 'point', name: '뾰족하게 갈기', on: 'weapon', need: ['process', 15], cost: [{ id: ItemId.SharpStone, count: 3 }], damage: 0.04, pierce: true },
  { id: 'stone', name: '돌 장식 달기', on: 'weapon', need: ['smith', 20], cost: [{ id: ItemId.SharpStone, count: 3 }, { id: ItemId.Rope, count: 1 }], guard: 0.08 },
  { id: 'bone', name: '뼈 장식 달기', on: 'weapon', need: ['smith', 30], cost: [{ id: ItemId.BigBone, count: 3 }, { id: ItemId.Rope, count: 1 }], crit: 0.08, guard: 0.04 },
  { id: 'teeth', name: '이빨 장식 달기', on: 'weapon', need: ['smith', 55], cost: [{ id: ItemId.Fang, count: 3 }, { id: ItemId.Leather, count: 1 }], pace: 0.08, crit: 0.05 },
  { id: 'ivory', name: '상아 장식 달기', on: 'weapon', need: ['smith', 60], cost: [{ id: ItemId.Tusk, count: 2 }, { id: ItemId.Leather, count: 2 }], damage: 0.09, crit: 0.05, guard: 0.04 },
  { id: 'thin', name: '옷감 덜기', on: 'wear', need: ['tailor', 25], cost: [{ id: ItemId.Rope, count: 2 }], shelter: ['heat', 0.35] },
  { id: 'pad', name: '솜 덧대기', on: 'wear', need: ['tailor', 35], cost: [{ id: ItemId.Fiber, count: 12 }, { id: ItemId.Rope, count: 1 }], shelter: ['cold', 0.35] },
  { id: 'filter', name: '거름천 덧대기', on: 'wear', need: ['tailor', 40], cost: [{ id: ItemId.GlowWood, count: 4 }, { id: ItemId.Leather, count: 1 }], shelter: ['toxin', 0.35] },
  { id: 'pocket', name: '주머니 달기', on: 'pack', need: ['tailor', 35], cost: [{ id: ItemId.Leather, count: 2 }, { id: ItemId.Rope, count: 1 }], carry: 0.1 },
];
export const findMod = (id: unknown): ModSpec | undefined => MODS.find((m) => m.id === id);
/** 듀랑고처럼 활과 석궁은 개조하지 못한다. */
export const fitsMod = (spec: CraftedSpec | undefined, mod: ModSpec): boolean => !!spec && (
  mod.on === 'pack' ? spec.id === 'backpack'
    : mod.on === 'wear' ? spec.kind === 'wear' && spec.id !== 'backpack'
      : spec.kind === 'weapon' && spec.id !== 'bow' && spec.id !== 'crossbow');
/** 개조할 수 있는 물건인가. 재료를 골라 만든 것만 된다. */
export const canMod = (stack: Pick<ItemStack, 'id' | 'forge'>): boolean => {
  const spec = craftedByItem(stack.id);
  return !!stack.forge && (!!stack.forge.part || spec?.id === 'backpack') && MODS.some((m) => fitsMod(spec, m));
};

type Effect = 'damage' | 'pace' | 'crit' | 'guard' | 'carry';
export const modScale = (lv: number): number => 1 + QUALITY.TRAIT * (lv - 1);
/** 지금 듣는 개조. 다 닳은 물건에서는 잠든다. */
export const modOf = (forge: Forge | undefined): ModSpec | undefined => (forge?.mod && !(forge.part && forge.part.dur <= 0) ? findMod(forge.mod.id) : undefined);
export const modBonus = (forge: Forge | undefined, effect: Effect): number => (modOf(forge)?.[effect] ?? 0) * modScale(forge?.mod?.lv ?? 1);
export const modShelter = (forge: Forge | undefined, climate: Climate): number => {
  const shelter = modOf(forge)?.shelter;
  return shelter?.[0] === climate ? shelter[1] * modScale(forge!.mod!.lv) : 0;
};

const CLIMATE_WORDS: Record<Climate, string> = { heat: '더위', cold: '추위', toxin: '독기' };
/** 무엇이 달라지는지 한 줄. */
export function modText(mod: ModSpec, lv = 1): string {
  const pct = (n: number): string => `${Math.round(n * modScale(lv) * 100)}%`;
  return [
    ...(mod.damage ? [`피해 +${pct(mod.damage)}`] : []), ...(mod.pierce ? ['중장갑을 뚫음'] : []), ...(mod.pace ? [`휘두르는 간격 −${pct(mod.pace)}`] : []),
    ...(mod.crit ? [`두 배로 때릴 확률 +${pct(mod.crit)}`] : []), ...(mod.guard ? [`들면 받는 피해 −${pct(mod.guard)}`] : []),
    ...(mod.shelter ? [`${CLIMATE_WORDS[mod.shelter[0]]} +${pct(mod.shelter[1])} 막음`] : []), ...(mod.carry ? [`멀리서 캔 것 +${pct(mod.carry)}`] : []),
  ].join(' · ');
}
/** 그 제작 칸이 여는 개조의 이름. */
export const modsFor = (cat: CatId, level: number): string => MODS.filter((m) => m.need[0] === cat && m.need[1] === level).map((m) => m.name).join('·');
