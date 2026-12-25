/**
 * 길들인 동물(채집 45, docs/GAME_DESIGN.md '60레벨까지'). 힘 빠진 동물에게 먹이를 주면 한 마리가 따라다니며 돕는다.
 * 기록은 이름마다 `nights.pets`에 남고, 움직이는 몸은 `sim.pets`에만 있다(적이 아니다). 값은 초안이다.
 */
import { ItemId } from '../items/itemTypes';
import type { WildKind } from './entities';

export const PET = {
  /** 체력이 이 비율 아래로 떨어진 동물만 먹이를 받아먹는다. */
  WEAK: 0.4,
  FOOD: 3,
  REACH: 3,
  /** 주인에게서 이만큼 떨어지면 따라 걷고, 이만큼 멀어지면 곁으로 옮겨 온다. */
  FOLLOW: 2,
  LOST: 14,
  /** 주인 둘레 이 안의 적에게 덤빈다. */
  SEE: 7,
  BITE_RANGE: 1.3,
  SPEED: 5.2,
  DAMAGE: 0.9,
  /** 풀뜯이는 싸우지 않고 캐는 시간을 줄여 준다. */
  GATHER: 0.1,
  /** 타고 다닐 때 빨라지는 배율과, 타려면 다가가야 하는 거리(채집 55). */
  RIDE_SPEED: 1.5,
  RIDE_REACH: 5,
} as const;

export interface PetRecord { readonly kind: WildKind; readonly lv: number }
export interface PetEntity { readonly id: number; /** 주인의 플레이어 id. */ readonly owner: string; readonly kind: WildKind; readonly lv: number; x: number; y: number; layer: number; readonly radius: number; facingX: number; attackTimer: number }

export const petKey = (name: string): string => `pet:${name}`;
/** 지하의 큰 짐승은 길들지 않는다. */
export const TAMABLE: ReadonlySet<string> = new Set<WildKind>(['grazer', 'beast', 'rockback', 'spitter', 'firemane']);
const PLANTS: readonly ItemId[] = [ItemId.Berry, ItemId.Grain, ItemId.Mushroom];
const MEATS: readonly ItemId[] = [ItemId.Meat, ItemId.RoastMeat, ItemId.DriedMeat];
/** 그 동물이 먹는 것. */
export const petFood = (kind: WildKind): readonly ItemId[] => (kind === 'grazer' ? PLANTS : MEATS);
export const petFoodName = (kind: WildKind): string => (kind === 'grazer' ? '열매·곡물·버섯' : '고기');
/** 무엇을 도와주는지. */
export const PET_HELP: Partial<Record<WildKind, string>> = {
  grazer: `캐는 시간 −${Math.round(PET.GATHER * 100)}%`, beast: '빠르게 물어요', rockback: '들이받아 밀쳐요', spitter: '멀리서 독을 뱉어요', firemane: '적을 불태워요',
};
