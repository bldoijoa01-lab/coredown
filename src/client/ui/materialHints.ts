import { AMMO_COST, ASSEMBLY, BUILDINGS, CORE_UPGRADE_COSTS, CraftingSystem, ItemId, OUTPOST, RESEARCH, SMELTING, getItemDefinition } from '../../core';

const crafted = new CraftingSystem().recipes;
const nameOf = (id: ItemId): string => getItemDefinition(id).displayName.replace(/\s*\(.*\)$/, '');

/** 건물 목록으로 짓는 규칙의 쓰임. 건물·연구·제작 데이터에서 그대로 읽는다. */
export function currentUses(id: ItemId): { build: string[]; auto: string[]; craft: ItemId[]; research: string[] } {
  const has = (list: readonly { readonly id: ItemId }[]): boolean => list.some((c) => c.id === id);
  const smelted = SMELTING.RECIPES.find(([ore]) => ore === id);
  return {
    build: [...BUILDINGS.filter((b) => has(b.cost)).map((b) => b.name), ...(has(OUTPOST.LINK_COST) ? ['장거리 전송'] : [])],
    auto: [...(has([...CORE_UPGRADE_COSTS[2], ...CORE_UPGRADE_COSTS[3]]) ? ['기지 올리기'] : []),
      ...(AMMO_COST.pierce === id ? ['총알·관통탄'] : []), ...(smelted ? [`용광로에서 ${nameOf(smelted[1])}`] : []), ...(has(ASSEMBLY.PARTS) ? ['조립기에서 기계 부품'] : []),
      ...(AMMO_COST.flame === id ? ['화염탄·냉기탄'] : [])],
    craft: [...new Set(crafted.filter((r) => has(r.ingredients)).map((r) => r.outputId))],
    research: RESEARCH.filter((r) => has(r.cost)).map((r) => r.name),
  };
}

function briefUse(id: ItemId): string {
  const { build, auto, craft, research } = currentUses(id);
  // 목재·돌처럼 어디에나 쓰는 것은 앞의 셋만 보여 준다.
  return [...auto, ...build, ...craft.map(nameOf)].slice(0, research.length ? 2 : 3).concat(research.length ? ['연구'] : []).join(' · ');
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
