import type { CatId } from './skillCats';
/**
 * 경험의 양, 플레이어 레벨, 기술과 해금의 크기(초안). 배우는 것은 `skillBook.ts`, 12분류는 `skillCats.ts`다.
 * `StatId`(네 스탯)는 옛 저장을 옮길 때만 쓴다.
 */

export type StatId = 'combat' | 'craft' | 'build' | 'gather';
export const STAT_IDS: readonly StatId[] = ['combat', 'craft', 'build', 'gather'];
export const STAT_TOP = 60;
/** 직업을 고르면 그 스탯이 시작하는 레벨. */
export const JOB_LEVEL = 15;
export const isStatId = (id: unknown): id is StatId => STAT_IDS.includes(id as StatId);

/** 그 레벨이 되는 데 드는 경험의 합. 다음 레벨까지 20 × 지금 레벨이 든다. */
export const statXpFor = (level: number): number => 10 * level * (level - 1);
export const STAT_XP_TOP = statXpFor(STAT_TOP);
export function statLevelOf(xp: number): number {
  let level = 1;
  while (level < STAT_TOP && xp >= statXpFor(level + 1)) level++;
  return level;
}
/** 덤의 단계. 레벨 15가 예전 숙련 5단계(4)와 같고 30까지 고르게 오른다. */
export const statBoost = (level: number): number => ((level - 1) * 4) / (JOB_LEVEL - 1);

/** 일마다 얻는 경험. 건설은 재료 수에 따라 MIN~MAX. */
export const STAT_XP = {
  DAMAGE: 0.1, KILL: 5, KILL_WILD: 8, KILL_BIG: 30,
  GEAR: 40, BASIC: 10, SMALL: 4, PROCESS: 2,
  BUILD_PER: 0.2, BUILD_MIN: 2, BUILD_MAX: 30, REPAIR: 0.05,
  GATHER: 5,
} as const;

/** 플레이어 레벨: 무엇을 해도 오르는 전체 성장. 스탯 경험이 그대로 쌓이고, 밤을 넘기면 덤이 붙는다. 값은 초안이다. */
export const PLAYER_LEVEL = { TOP: 60, HP: 1, NIGHT: 30 } as const;
/** 그 레벨이 되는 데 드는 경험의 합. */
export const levelXpFor = (level: number): number => 15 * level * (level - 1);
export function playerLevelOf(xp: number): number {
  let level = 1;
  while (level < PLAYER_LEVEL.TOP && xp >= levelXpFor(level + 1)) level++;
  return level;
}
export const levelKey = (name: string): string => `level:${name}`;

/** 예전 요리 숙련으로 만든 음식(`forge.cook`)의 덤. */
export const SKILL_FX = { COOK_HEAL: 0.08, COOK_KEEP: 0.1 } as const;

/** 레벨에 닿으면 열리는 것의 크기(초안). */
export const BUILD_FX = {
  QUICK: 5, TRAP: 10, STRONG: 15, SAVE: 20, TUNE: 25, FORTIFY: 30, THROWER: 35, STEEL: 40, STEAM: 45, OUTPOST: 50, SPECIAL: 55, GREAT_WALL: 60,
  REPAIR: 1.6, SPIKE: 2, BOG: 0.35, STURDY: 1.3, THRIFT: 0.8, TURRET: 1.2, CORE: 1.5,
} as const;
export const GATHER_FX = { HIDE_AT: 5, ORE_AT: 10, CLAW_AT: 15, RARE_AT: 20, BOSS_AT: 25, DOUBLE_AT: 30, BIG_AT: 35, BLACK_AT: 40, TAME_AT: 45, FROST_AT: 50, RIDE_AT: 55, HEART_AT: 60, ORE: 0.15, RARE: 0.2 } as const;
/** 전투 해금. 기술은 손에 든 근접 무기의 피해에 곱한다. */
export const COMBAT_FX = { DASH_AT: 10, SLAM_AT: 20, RUSH_AT: 30, PARRY_AT: 40, WHIRL_AT: 50, STAR_AT: 60, DASH: 0.75 } as const;
export type SkillId = 'slam' | 'rush' | 'parry' | 'whirl' | 'star';
export const SKILLS = {
  slam: { name: '내려찍기', key: 'X', cat: 'melee', at: COMBAT_FX.SLAM_AT, cooldown: 12, damage: 1.2, radius: 2.8, push: 20, slow: 1.5 },
  /** 막는 시간 안에 맞으면 다치지 않고 되받아친다. 막으면 대기가 REFUND만큼만 남는다. */
  parry: { name: '막아내기', key: 'T', cat: 'defense', at: COMBAT_FX.PARRY_AT, cooldown: 9, damage: 2.4, radius: 2.8, seconds: 0.55, push: 14, slow: 1.5, refund: 0.4 },
  rush: { name: '돌진 베기', key: 'Z', cat: 'melee', at: COMBAT_FX.RUSH_AT, cooldown: 15, damage: 2.2, radius: 1.1, seconds: 0.3, speed: 17 },
  /** 도는 동안 걸을 수 있고 EVERY초마다 둘레를 벤다. */
  whirl: { name: '회오리', key: 'Y', cat: 'melee', at: COMBAT_FX.WHIRL_AT, cooldown: 20, damage: 0.65, radius: 2.7, seconds: 1.5, every: 0.25 },
  /** 필살기: 뛰어올랐다가 그 자리에 떨어진다. 떠 있는 동안 다치지 않는다. */
  star: { name: '별 떨구기', key: 'U', cat: 'melee', at: COMBAT_FX.STAR_AT, cooldown: 60, damage: 6, radius: 5, seconds: 0.7, push: 24, slow: 3 },
} as const;
export const SKILL_IDS: readonly SkillId[] = ['slam', 'rush', 'parry', 'whirl', 'star'];
/** 원거리·방어·생존의 새 해금. 값은 초안이다. */
export const ARROW_FX = { SLOW_AT: 10, PIERCE_AT: 25, VOLLEY_AT: 40, SLOW_SECONDS: 2, VOLLEY: 0.4, SPREAD: 0.14 } as const;
export const GUARD_FX = { BRACE_AT: 20, TAUNT_AT: 30, COVER_AT: 55, TAUNT_WEIGHT: 0.25, RADIUS: 3, MIN_HP: 0.3 } as const;
export const SURVIVAL_FX = { WEATHER_AT: 5, TRAP_AT: 15, SIGHT_AT: 25, WEATHER: 1.5, SIGHT: 1.6 } as const;
export const CRAFT_FX = { KEEN_AT: 20, SLOT_AT: 30, MASTER_AT: 60, KEEN: 1.25 } as const;
/** 재료 덜 듦: 값을 줄인다. 적어도 1개는 든다. */
export const thriftCost = <T extends { readonly count: number }>(cost: readonly T[]): T[] => cost.map((c) => ({ ...c, count: Math.max(1, Math.ceil(c.count * BUILD_FX.THRIFT)) }));

/** 요리 숙련은 12분류의 ‘요리’가 됐다. 옛 저장을 옮길 때만 읽는다. */
const COOK_XP = [0, 3, 8, 16, 28] as const;
export const cookLevelOf = (xp: number): number => COOK_XP.filter((need) => xp >= need).length;

// ── 예전 5단계 숙련(채집·사냥·제작)을 스탯으로 옮긴다 ──
const OLD_XP = { gather: [0, 30, 90, 200, 400], hunt: [0, 20, 60, 140, 280], craft: [0, 3, 8, 16, 28] } as const;
/** 예전 단계마다 옮겨 갈 레벨. 제작은 돌 갈기(2단계)·무두질(3단계)을 계속할 수 있게 맞췄다. */
const TO_LEVEL = { gather: [1, 5, 8, 11, 15], hunt: [1, 5, 8, 11, 15], craft: [1, 10, 15, 16, 18] } as const;

/** 단계 사이에 쌓인 양도 비율대로 옮긴다. */
export function movedXp(from: keyof typeof OLD_XP, xp: number): number {
  const steps = OLD_XP[from], levels = TO_LEVEL[from];
  const at = steps.filter((need) => xp >= need).length - 1;
  if (at < 0) return 0;
  const base = statXpFor(levels[at]!);
  if (at === steps.length - 1) return base;
  return Math.floor(base + ((xp - steps[at]!) / (steps[at + 1]! - steps[at]!)) * (statXpFor(levels[at + 1]!) - base));
}

export interface StatBook {
  /** 키는 `스탯:이름`. */
  stats?: Record<string, number>;
  /** 고른 직업. 키는 `job:이름`. 이 칸이 없으면 스탯 전의 저장이다. */
  jobs?: Record<string, CatId | StatId>;
  mastery?: Record<string, number>;
  skills?: Record<string, number>;
}
/** 옛 저장의 숙련을 스탯으로 한 번 옮긴다. 옮겼으면 true. */
export function adoptStats(n: StatBook): boolean {
  if (n.jobs) return false;
  const stats: Record<string, number> = {}, cook: Record<string, number> = {};
  const raise = (id: StatId, name: string, xp: number): void => { if (xp > 0) stats[`${id}:${name}`] = Math.max(stats[`${id}:${name}`] ?? 0, xp); };
  for (const [name, xp] of Object.entries(n.mastery ?? {})) raise('craft', name, movedXp('craft', xp));
  for (const [key, xp] of Object.entries(n.skills ?? {})) {
    const cut = key.indexOf(':'), kind = key.slice(0, cut), name = key.slice(cut + 1);
    if (kind === 'cook') cook[key] = xp;
    if (kind === 'gather') raise('gather', name, movedXp('gather', xp));
    // 사냥의 공격력 덤은 전투로, 사체 손질 덤은 채집으로 간다.
    if (kind === 'hunt') for (const id of ['combat', 'gather'] as const) raise(id, name, movedXp('hunt', xp));
  }
  n.stats = stats;
  n.jobs = {};
  n.skills = cook;
  delete n.mastery;
  return true;
}
