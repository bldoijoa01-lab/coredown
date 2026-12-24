/**
 * 하는 일마다 따로 오르는 숙련(2026-12-24 사용자 결정, 듀랑고처럼). 사람 이름마다 저장한다. 값은 초안이다.
 * 제작 숙련은 먼저 있던 nights.mastery를 그대로 쓴다.
 */
import { MASTERY, MASTERY_XP } from '../combat/crafted';

export type GrownSkill = 'gather' | 'hunt' | 'cook';
export type SkillId = GrownSkill | 'craft';
export const SKILL_IDS: readonly SkillId[] = ['gather', 'hunt', 'cook', 'craft'];

/** 단계마다의 덤(1단계는 0). */
export const SKILL_FX = {
  GATHER_PACE: 0.06, GATHER_FINE: 0.04, GATHER_BONUS: 0.05,
  HUNT_DAMAGE: 0.04, HUNT_PACE: 0.1, HUNT_CHANCE: 0.1,
  COOK_HEAL: 0.08, COOK_KEEP: 0.1,
} as const;
/** 잡았을 때 얻는 사냥 경험. */
export const HUNT_XP = { BUG: 1, WILD: 3, BIG: 10 } as const;

const pct = (n: number): number => Math.round(n * 100);
export interface SkillSpec {
  readonly name: string;
  readonly icon: string;
  readonly how: string;
  /** 단계마다 필요한 경험. */
  readonly xp: readonly number[];
  /** 그 단계에서 받는 것. up은 1단계보다 얼마나 올랐는지(단계 - 1). */
  readonly gains: (up: number) => string;
}
export const SKILLS: Record<SkillId, SkillSpec> = {
  gather: { name: '채집', icon: '🌿', how: '나무·바위·풀·작물을 캐면 올라요', xp: [0, 30, 90, 200, 400],
    gains: (up) => `${pct(SKILL_FX.GATHER_PACE * up)}% 빨리 캐고, ${pct(SKILL_FX.GATHER_BONUS * up)}% 확률로 하나 더` },
  hunt: { name: '사냥', icon: '🏹', how: '동물과 벌레를 직접 잡으면 올라요', xp: [0, 20, 60, 140, 280],
    gains: (up) => `피해 +${pct(SKILL_FX.HUNT_DAMAGE * up)}%, 사체를 ${pct(SKILL_FX.HUNT_PACE * up)}% 빨리 손질` },
  cook: { name: '요리', icon: '🍲', how: '음식을 만들고 고기를 손질하면 올라요', xp: [0, 3, 8, 16, 28],
    gains: (up) => `만든 요리의 회복 +${pct(SKILL_FX.COOK_HEAL * up)}%, 효과 시간 +${pct(SKILL_FX.COOK_KEEP * up)}%` },
  craft: { name: '제작', icon: '🔨', how: '무기·도구·옷을 골라 만들면 올라요', xp: MASTERY_XP,
    gains: (up) => `만든 무기의 피해 +${pct(MASTERY.DAMAGE * up)}%, 내구 +${pct(MASTERY.DUR * up)}%` },
};
export const SKILL_TOP = MASTERY_XP.length;
export const skillLevelOf = (id: SkillId, xp: number): number => SKILLS[id].xp.filter((need) => xp >= need).length;
