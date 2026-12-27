/**
 * 스킬 12분류(docs/GAME_DESIGN.md '스킬 12분류와 듀랑고식 스킬 창'). 분류마다 레벨 1~60이고 그 행동을 하면 오른다.
 * 사람 이름마다 `nights.disciplines`(키 `분류:이름`)에 쌓인다. 경험의 양은 초안이다.
 */
import { statLevelOf, statXpFor } from './skills';

export type CatId = 'melee' | 'ranged' | 'defense' | 'survival' | 'gather' | 'butcher' | 'farm' | 'smith' | 'process' | 'tailor' | 'build' | 'cook';
export const CAT_IDS: readonly CatId[] = ['melee', 'ranged', 'defense', 'survival', 'gather', 'butcher', 'farm', 'smith', 'process', 'tailor', 'build', 'cook'];
export const CAT_TOP = 60;
/** 구조선 장비함 넷에 든 직업(왼쪽 장비함부터). */
export const LOCKER_CATS: readonly (readonly CatId[])[] = [['melee', 'ranged', 'defense'], ['smith', 'process', 'tailor'], ['build', 'survival', 'cook'], ['gather', 'butcher', 'farm']];
export const isCatId = (id: unknown): id is CatId => CAT_IDS.includes(id as CatId);
export const catXpFor = statXpFor;
export const catLevelOf = statLevelOf;

export const CATS: Record<CatId, { readonly name: string; readonly icon: string; readonly how: string }> = {
  melee: { name: '근접전', icon: '⚔️', how: '근접 무기로 때리면 올라요' },
  ranged: { name: '원거리', icon: '🏹', how: '활·석궁으로 맞히면 올라요' },
  defense: { name: '방어', icon: '🛡️', how: '맞거나 막아내면 올라요' },
  survival: { name: '생존', icon: '🧭', how: '원정지·지하를 다니고 날씨를 버티면 올라요' },
  gather: { name: '채집', icon: '🌿', how: '나무·돌·풀을 캐면 올라요' },
  butcher: { name: '도축', icon: '🔪', how: '사체를 채집하면 올라요' },
  farm: { name: '농사', icon: '🌾', how: '심고 거두면 올라요' },
  smith: { name: '무기·도구', icon: '⚒️', how: '무기·도구를 만들면 올라요' },
  process: { name: '가공', icon: '🪚', how: '재료를 손질하면 올라요' },
  tailor: { name: '옷', icon: '🧵', how: '옷·배낭을 만들면 올라요' },
  build: { name: '건설', icon: '🧱', how: '짓고 고치면 올라요' },
  cook: { name: '요리', icon: '🍲', how: '요리하면 올라요' },
};

/** 옛 일에 없던 경험. */
export const CAT_XP = {
  /** 다친 체력 1마다, 그리고 막아냈을 때. */
  HURT: 0.3, PARRY: 8,
  /** 원정지·지하·날씨 속에서 1초마다. 원정지는 이 거리 안. */
  SURVIVE: 0.3, SITE_RADIUS: 16,
  PLANT: 6, HARVEST: 12,
  COOK: 40,
} as const;
