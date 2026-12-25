/** 지역의 날씨: 먼 땅에 맞는 옷 없이 오래 있으면 체력이 천천히 준다. 막는 힘은 옷의 재료에서 나온다. 값은 초안이다. */
import { ItemId } from '../items/itemTypes';
import { BiomeType } from '../world/types';

export type Climate = 'heat' | 'cold' | 'toxin';
export const CLIMATE = {
  /** 옷 없이 버티는 초와, 벗어나면 되찾는 빠르기. */
  HOLD_SECONDS: 30,
  RECOVER: 3,
  /** 그 뒤 1초에 주는 체력과, 이것만으로는 내려가지 않는 비율. */
  DRAIN: 0.6,
  FLOOR: 0.15,
  /** 코어에서 이 안은 어디든 괜찮다. 전초기지는 제 둘레가 그렇다. */
  CORE_SAFE: 24,
} as const;

export const CLIMATE_OF: Partial<Record<BiomeType, Climate>> = {
  [BiomeType.VolcanicZone]: 'heat', [BiomeType.DeepRocks]: 'cold', [BiomeType.GlowingForest]: 'toxin',
};
export const CLIMATES: Record<Climate, { readonly name: string; readonly icon: string; readonly place: string; readonly wear: string }> = {
  heat: { name: '더위', icon: '🔥', place: '뜨거운 땅', wear: '불가죽이나 용암 가죽' },
  cold: { name: '추위', icon: '❄', place: '차가운 땅', wear: '무두질 가죽이나 가죽' },
  toxin: { name: '독기', icon: '☣', place: '발광 숲', wear: '껍질이나 독샘' },
};
/** 옷에 넣었을 때 막아 주는 날씨와 그 힘(1이면 겉감 하나로 다 막는다). */
export const SHELTER: Partial<Record<ItemId, readonly [Climate, number]>> = {
  [ItemId.FireHide]: ['heat', 1], [ItemId.MagmaHide]: ['heat', 1],
  [ItemId.Leather]: ['cold', 1], [ItemId.DarkHide]: ['cold', 1], [ItemId.FrostHide]: ['cold', 1], [ItemId.Hide]: ['cold', 0.7], [ItemId.StormFeather]: ['cold', 1],
  [ItemId.Carapace]: ['toxin', 1], [ItemId.VenomSac]: ['toxin', 1], [ItemId.QueenSac]: ['toxin', 1],
};
/** 겉감은 온전히, 안감·끈·특성 칸은 절반만 친다. 탐험복은 안감까지 온전히(full 2) 친다. */
export function shelterOf(mats: readonly ItemId[], climate: Climate, full = 1): number {
  let sum = 0;
  mats.forEach((id, i) => { const s = SHELTER[id]; if (s?.[0] === climate) sum += s[1] * (i < full ? 1 : 0.5); });
  return Math.min(1, sum);
}
export const shelterText = (guard: number, climate: Climate): string => `${CLIMATES[climate].name} ${guard >= 1 ? '막음' : `${Math.round(guard * 100)}% 막음`}`;
