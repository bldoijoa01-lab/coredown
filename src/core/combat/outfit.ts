/** 입은 옷과 멘 배낭이 무엇으로 만들어졌는지. 캐릭터 그림이 읽고, 협동에서는 이것만 팀원에게 보낸다. */
import { ItemId, type Forge, type ItemStack } from '../items/itemTypes';
import { wornSlot } from './forge';

/** [옷, 겉감(판·옷감), 안감, 배낭, 배낭 몸통]. 없으면 0이다. */
export type Outfit = readonly [wear: ItemId, main: ItemId, lining: ItemId, pack: ItemId, packMain: ItemId];
export const NO_OUTFIT: Outfit = [ItemId.None, ItemId.None, ItemId.None, ItemId.None, ItemId.None];

/** 재료를 고르지 않고 만든 옛 옷은 정해진 재료로 본다. */
const PLAIN: Partial<Record<ItemId, readonly [ItemId, ItemId]>> = {
  [ItemId.HideArmor]: [ItemId.Hide, ItemId.Fiber], [ItemId.IronArmor]: [ItemId.IronIngot, ItemId.Hide], [ItemId.CoreArmor]: [ItemId.AlloyPlate, ItemId.Leather],
};

export function outfitOf(slots: readonly ItemStack[], pack: boolean, packForge?: Forge): Outfit {
  const worn = slots[wornSlot(slots)], plain = worn && PLAIN[worn.id];
  const wear = plain ? [worn.id, worn.forge?.mats[0] ?? plain[0], worn.forge?.mats[1] ?? plain[1]] as const : [ItemId.None, ItemId.None, ItemId.None] as const;
  return [...wear, pack ? ItemId.Backpack : ItemId.None, pack ? packForge?.mats[0] ?? ItemId.Hide : ItemId.None];
}
