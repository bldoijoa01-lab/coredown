import { ItemId, getItemDefinition } from '../../core';
import type { Outfit } from '../../core/combat/outfit';

/** 입은 옷과 배낭의 색. 셔츠와 머리는 늘 고른 색이라 누구인지 알아볼 수 있다. */
export interface OutfitLook { readonly wear?: { readonly kind: 'hide' | 'plate' | 'core'; readonly main: string; readonly lining: string }; readonly pack?: string; readonly hat?: string; readonly gloves?: string; readonly shoes?: string }

/** 옷에 칠할 때 가방 그림보다 가라앉히거나 살리는 색. 없으면 재료의 색을 그대로 쓴다. */
const DYE: Partial<Record<ItemId, string>> = { [ItemId.Fiber]: '#7ea35c', [ItemId.Wood]: '#a9743f', [ItemId.Stone]: '#8f97a4', [ItemId.IronIngot]: '#b9c8d8' };
const dye = (id: ItemId): string => DYE[id] ?? getItemDefinition(id).color;

/** 입은 것의 재료에서 옷 색을 읽는다. */
export function lookOf([wear, main, lining, pack, packMain, hat, gloves, shoes]: Outfit): OutfitLook {
  const kind = wear === ItemId.HideArmor || wear === ItemId.Coat ? 'hide' : wear === ItemId.IronArmor ? 'plate' : wear === ItemId.CoreArmor ? 'core' : null;
  return { ...(kind ? { wear: { kind, main: dye(main), lining: dye(lining) } } : {}), ...(pack ? { pack: dye(packMain) } : {}), ...(hat ? { hat: dye(hat) } : {}), ...(gloves ? { gloves: dye(gloves) } : {}), ...(shoes ? { shoes: dye(shoes) } : {}) };
}
