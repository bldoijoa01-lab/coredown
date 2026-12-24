/** 사람의 가방(2026-12-24 사용자 결정, 듀랑고처럼 물건 하나에 한 칸). 상자와 창고는 예전처럼 겹친다. 값은 초안이다. */
import { ItemCategory, ItemId, getItemDefinition, type ItemStack } from './itemTypes';
import { levelOf } from './materialLevel';

/** 앞의 20칸은 숫자 키로 꺼내는 작업·전투 칸이다. */
export const HAND_SLOTS = 20;
export const BAG = { SLOTS: 60, PACK: 20, BUNDLE: 10 } as const;

/** 한 번에 수십 개씩 캐는 것은 열 개를 한 묶음으로 친다. */
const BUNDLES: ReadonlySet<ItemId> = new Set([
  ItemId.Twig, ItemId.Pebble, ItemId.Wood, ItemId.GlowWood, ItemId.CrystalWood, ItemId.Fiber, ItemId.Stone, ItemId.CopperOre, ItemId.IronOre, ItemId.RareOre,
  ItemId.Coal, ItemId.TinOre, ItemId.Quartz, ItemId.Grain, ItemId.Mushroom, ItemId.Berry, ItemId.GrainSeed, ItemId.Spore,
]);

/** 분류는 재료지만 손에 들고 쓰는 것. 숫자 키 칸에 먼저 담는다. */
const HELD: ReadonlySet<ItemId> = new Set([ItemId.GrainSeed, ItemId.Spore, ItemId.Backpack, ItemId.Detector, ItemId.SignalBeacon, ItemId.RocketBoots, ItemId.CoreKit]);
export const bagMaterial = (id: ItemId): boolean => getItemDefinition(id).category === ItemCategory.Resource && !HELD.has(id);

/** 가방 한 칸에 몇 개까지 들어가는지. 놓는 건물과 화살은 쓰기 편하게 그대로 겹친다. */
export function bagStack(id: ItemId): number {
  const { category, maxStack } = getItemDefinition(id);
  if (BUNDLES.has(id)) return Math.min(BAG.BUNDLE, maxStack);
  return id !== ItemId.Arrow && (category === ItemCategory.Resource || category === ItemCategory.Food) ? Math.min(1, maxStack) : maxStack;
}

const ORDER: readonly ItemCategory[] = [ItemCategory.Weapon, ItemCategory.Tool, ItemCategory.Food, ItemCategory.Placeable, ItemCategory.Resource];
const rank = (s: ItemStack): number => { if (HELD.has(s.id)) return 1; const i = ORDER.indexOf(getItemDefinition(s.id).category); return i < 0 ? ORDER.length : i; };
/** 정리하는 차례: 종류, 물건, 높은 레벨 먼저. */
export const bagOrder = (a: ItemStack, b: ItemStack): number => rank(a) - rank(b) || a.id - b.id || levelOf(b) - levelOf(a) || b.count - a.count;
