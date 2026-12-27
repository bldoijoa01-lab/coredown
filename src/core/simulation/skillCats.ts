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

export const CATS: Record<CatId, { readonly name: string; /** 그 분류를 맡은 직업의 이름. */ readonly job: string; /** 직업을 고를 때 보이는 말. */ readonly does: string; readonly icon: string; readonly how: string }> = {
  melee: { name: '근접전', job: '전사', does: '맨 앞에서 창과 검을 휘둘러요', icon: '⚔️', how: '근접 무기로 때리면 올라요' },
  ranged: { name: '원거리', job: '궁수', does: '멀리서 활로 맞혀요', icon: '🏹', how: '활·석궁으로 맞히면 올라요' },
  defense: { name: '방어', job: '수호자', does: '막아 서서 동료를 지켜요', icon: '🛡️', how: '맞거나 막아내면 올라요' },
  survival: { name: '생존', job: '탐험가', does: '먼 곳과 땅속을 누벼요', icon: '🧭', how: '원정지·지하를 다니고 날씨를 버티면 올라요' },
  gather: { name: '채집', job: '채집가', does: '나무·돌·풀을 캐 와요', icon: '🌿', how: '나무·돌·풀을 캐면 올라요' },
  butcher: { name: '도축', job: '사냥꾼', does: '짐승을 잡아 가죽과 고기를 얻어요', icon: '🔪', how: '사체를 채집하면 올라요' },
  farm: { name: '농사', job: '농부', does: '심고 거둬 먹을 것을 대요', icon: '🌾', how: '심고 거두면 올라요' },
  smith: { name: '무기·도구', job: '대장장이', does: '무기와 도구를 벼려요', icon: '⚒️', how: '무기·도구를 만들면 올라요' },
  process: { name: '가공', job: '세공사', does: '나무·돌·가죽을 다듬어요', icon: '🪚', how: '재료를 손질하면 올라요' },
  tailor: { name: '옷', job: '재단사', does: '옷과 배낭을 지어요', icon: '🧵', how: '옷·배낭을 만들면 올라요' },
  build: { name: '건설', job: '건축가', does: '기지를 짓고 고쳐요', icon: '🧱', how: '짓고 고치면 올라요' },
  cook: { name: '요리', job: '요리사', does: '힘이 나는 밥을 지어요', icon: '🍲', how: '요리하면 올라요' },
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
