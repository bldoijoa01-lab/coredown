import { TileObjectType } from '../world/types';
import type { CraftingRecipe } from './craftingSystem';
import { ItemId, getItemDefinition } from './itemTypes';

/** 만나 본 재료는 `seen:<id>`로 월드에 남는다. 예전 저장은 `seen:all`로 전부 열어 둔다. */
export const seenFlag = (id: ItemId): string => `seen:${id}`;
export const SEEN_ALL = 'seen:all';
export const SEEN_TRACKING = 'seen:on';

const STATION_FLAG = {
  cook: `placed:${TileObjectType.CookTable}`,
  alloy: `placed:${TileObjectType.AlloyFurnace}`,
  furnace: 'built:furnace',
  workshop: `placed:${TileObjectType.Workbench}`,
  advanced: `placed:${TileObjectType.Workbench}`,
  elite: `placed:${TileObjectType.Workbench}`,
} as const;
const RESEARCH_FLAG = `placed:${TileObjectType.ResearchStation}`;

/** 재료는 흔해도 쓸 일이 생긴 뒤에 보여 줄 것. */
const EXTRA_NEED: Partial<Record<ItemId, readonly ItemId[]>> = {
  [ItemId.PlanterItem]: [ItemId.GrainSeed, ItemId.Spore],
};

const LATE: ReadonlySet<ItemId> = new Set([ItemId.IronIngot, ItemId.MechanicalPart, ItemId.Grain, ItemId.Mushroom]);

/** 이 제작법이 목록에 보이는지. 만들 수 있는지와는 다르다. */
export function isRecipeRevealed(recipe: CraftingRecipe, flags: ReadonlySet<string>, techs: ReadonlySet<string>): boolean {
  if (flags.has(SEEN_ALL)) return true;
  if (recipe.requiredTech && !techs.has(recipe.requiredTech) && !flags.has(RESEARCH_FLAG)) return false;
  if (recipe.station && !flags.has(STATION_FLAG[recipe.station])) return false;
  // 공방을 지었으면 3단계까지 다 보여 줘 무엇을 모을지 알게 한다.
  if (recipe.station === 'workshop' || recipe.station === 'advanced' || recipe.station === 'elite') return true;
  const extra = EXTRA_NEED[recipe.outputId];
  if (extra && !extra.some((id) => flags.has(seenFlag(id)))) return false;
  // 맨손 제작은 처음에 할 일이라 재료를 못 봤어도 보여 준다.
  // 작업대가 없는 규칙에서도 기계 부품·작물이 드는 것은 만난 뒤에 보여 준다.
  if (!recipe.requiresWorkbench && !recipe.station && !recipe.ingredients.some((i) => LATE.has(i.id))) return true;
  return recipe.ingredients.every((i) => flags.has(seenFlag(i.id)));
}

/** 재료 하나만 더 찾으면 열리는 것이 가장 많은 재료. */
export function nextMaterial(recipes: readonly CraftingRecipe[], flags: ReadonlySet<string>, techs: ReadonlySet<string>): { id: ItemId; name: string; opens: number } | null {
  // 착륙지에 널린 재료는 곧 만나므로 그다음 재료를 알려 준다.
  const known = new Set([...flags, ...[ItemId.Wood, ItemId.Stone, ItemId.Fiber].map(seenFlag)]);
  const opens = new Map<ItemId, number>();
  for (const r of recipes) {
    if (isRecipeRevealed(r, flags, techs) || r.station || (r.requiredTech && !techs.has(r.requiredTech) && !flags.has(RESEARCH_FLAG))) continue;
    const missing = r.ingredients.filter((i) => !known.has(seenFlag(i.id)));
    if (missing.length === 1) opens.set(missing[0]!.id, (opens.get(missing[0]!.id) ?? 0) + 1);
  }
  const best = [...opens].sort((a, b) => b[1] - a[1])[0];
  return best ? { id: best[0], name: getItemDefinition(best[0]).displayName, opens: best[1] } : null;
}
