import { CRAFTED, PROCESSES, PROPS } from '../../core/combat/crafted';
import { AMMO_COST, ASSEMBLY, BUILDINGS, CORE_FORTIFY_COST, CORE_UPGRADE_COSTS, CraftingSystem, ItemId, OUTPOST, RESEARCH, SMELTING, getItemDefinition } from '../../core';

import { MATERIALS, TRAIT_NAMES } from '../../core/combat/forge';

const crafted = new CraftingSystem().recipes;
const nameOf = (id: ItemId): string => getItemDefinition(id).displayName.replace(/\s*\(.*\)$/, '');

/** 건물 목록으로 짓는 규칙의 쓰임. 건물·연구·제작 데이터에서 그대로 읽는다. */
export function currentUses(id: ItemId): { build: string[]; auto: string[]; craft: ItemId[]; research: string[] } {
  const has = (list: readonly { readonly id: ItemId }[]): boolean => list.some((c) => c.id === id);
  const smelted = SMELTING.RECIPES.find(([ore]) => ore === id);
  return {
    build: [...BUILDINGS.filter((b) => has(b.cost)).map((b) => b.name), ...(has(OUTPOST.LINK_COST) ? ['장거리 전송'] : [])],
    auto: [...(has([...CORE_UPGRADE_COSTS[2], ...CORE_UPGRADE_COSTS[3]]) ? ['기지 올리기'] : []), ...(has(CORE_FORTIFY_COST) ? ['코어 강화'] : []),
      ...(AMMO_COST.pierce === id ? ['관통 포탄'] : []), ...(smelted ? [`용광로에서 ${nameOf(smelted[1])}`] : []), ...(has(ASSEMBLY.PARTS) ? ['조립기에서 기계 부품'] : []),
      ...(AMMO_COST.flame === id ? ['화염탄·냉기탄'] : []),
      ...PROCESSES.filter((p) => p.also && (p.from.includes(id) || has(p.also))).map((p) => `손질에서 ${nameOf(p.to)}`)],
    craft: [...new Set([...crafted.filter((r) => has(r.ingredients)).map((r) => r.outputId), ...CRAFTED.filter((c) => has(c.extra ?? [])).map((c) => c.item)])],
    research: RESEARCH.filter((r) => has(r.cost)).map((r) => r.name),
  };
}

function briefUse(id: ItemId): string {
  const { build, auto, craft, research } = currentUses(id);
  // 목재·돌처럼 어디에나 쓰는 것은 앞의 셋만 보여 준다.
  const uses = [...auto, ...build, ...craft.map(nameOf)].slice(0, research.length ? 2 : 3).concat(research.length ? ['연구'] : []);
  return (uses.length ? uses : Object.values(PROPS).some((t) => t[id]) ? ['골라 만들기'] : []).join(' · ');
}

/** 원정·보스에서 얻는 귀한 것. 창고에 늘면 쓰는 곳을 바로 보여 준다. */
export const REWARDS: readonly ItemId[] = [
  ItemId.NestCrystal, ItemId.BossHeart, ItemId.Crystal,
  ItemId.ChargeHorn, ItemId.QueenSac, ItemId.StormFeather, ItemId.ColossusPlate, ItemId.MotherCore,
];

/** 만들 수 있는 것과 짓는 것, 무기 특성까지 한 줄로. */
export function rewardUse(id: ItemId): string {
  const { build, auto, craft, research } = currentUses(id);
  const trait = MATERIALS[id];
  return [...auto, ...build, ...craft.map(nameOf), ...(research.length ? ['연구'] : []), ...(trait ? [`골라 만들기 ‘${TRAIT_NAMES[trait.trait]}’`] : [])].slice(0, 5).join(', ');
}

/** "조립기에서 기계 부품 · 강화 벽 · 연구" 꼴. 알려 줄 게 없는 물건은 빈 문자열. */
export const materialUse = (id: ItemId): string => (HINTED.has(id) ? briefUse(id) : '');

/** 처음 손에 넣으면 쓰임을 팁으로 알려 줄 귀한 재료. 앞에 있을수록 먼저 알린다. */
export const TIP_MATERIALS: readonly ItemId[] = [
  ItemId.RareIngot, ItemId.NestCrystal, ItemId.MechanicalPart, ItemId.AlloyPlate, ItemId.IronIngot, ItemId.CopperOre,
  ItemId.Bronze, ItemId.SteelPlate, ItemId.GlowWood, ItemId.Coal, ItemId.TinOre, ItemId.Quartz,
];

/** 놓으면 전기를 쓰는 설비와 쓰는 양. */
export const POWER_USE: Partial<Record<ItemId, number>> = {};
/** 전기를 만드는 설비. */
export const POWER_MAKE: Partial<Record<ItemId, number>> = {};
/** 손에 들면 쓰는 곳을 보여 줄 재료. */
const HINTED: ReadonlySet<ItemId> = new Set([...TIP_MATERIALS, ItemId.Glass, ItemId.CopperOre, ItemId.IronOre, ItemId.RareOre]);
