/**
 * 개인 스탯 넷과 직업, 그리고 따로 두는 요리 숙련(docs/GAME_DESIGN.md '직업과 개인 스탯').
 * 모두 사람 이름마다 저장한다. 경험의 양과 덤은 초안이다.
 */
import { MASTERWORK, type ProcessSpec } from '../combat/crafted';
import { modsAt } from '../combat/mods';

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

/** 단계마다의 덤(1레벨·1단계는 0). */
export const SKILL_FX = {
  GATHER_PACE: 0.06, GATHER_FINE: 0.04, GATHER_BONUS: 0.05,
  HUNT_DAMAGE: 0.04, HUNT_PACE: 0.1, HUNT_CHANCE: 0.1,
  COOK_HEAL: 0.08, COOK_KEEP: 0.1,
  /** 아무리 올라도 채집 시간이 이만큼보다 더 줄지는 않는다. */
  PACE_MOST: 0.7,
} as const;

const pct = (n: number): number => Math.round(n * 100);
const least = (cut: number): number => Math.min(SKILL_FX.PACE_MOST, cut);
/** 채집 시간이 줄어드는 비율. */
export const gatherCut = (up: number): number => least(SKILL_FX.GATHER_PACE * up);
export const carcassCut = (up: number): number => least(SKILL_FX.HUNT_PACE * up);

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
  slam: { name: '내려찍기', key: 'X', at: COMBAT_FX.SLAM_AT, cooldown: 12, damage: 1.2, radius: 2.8, push: 20, slow: 1.5 },
  /** 막는 시간 안에 맞으면 다치지 않고 되받아친다. 막으면 대기가 REFUND만큼만 남는다. */
  parry: { name: '막아내기', key: 'T', at: COMBAT_FX.PARRY_AT, cooldown: 9, damage: 2.4, radius: 2.8, seconds: 0.55, push: 14, slow: 1.5, refund: 0.4 },
  rush: { name: '돌진 베기', key: 'Z', at: COMBAT_FX.RUSH_AT, cooldown: 15, damage: 2.2, radius: 1.1, seconds: 0.3, speed: 17 },
  /** 도는 동안 걸을 수 있고 EVERY초마다 둘레를 벤다. */
  whirl: { name: '회오리', key: 'Y', at: COMBAT_FX.WHIRL_AT, cooldown: 20, damage: 0.65, radius: 2.7, seconds: 1.5, every: 0.25 },
  /** 필살기: 뛰어올랐다가 그 자리에 떨어진다. 떠 있는 동안 다치지 않는다. */
  star: { name: '별 떨구기', key: 'U', at: COMBAT_FX.STAR_AT, cooldown: 60, damage: 6, radius: 5, seconds: 0.7, push: 24, slow: 3 },
} as const;
export const SKILL_IDS: readonly SkillId[] = ['slam', 'rush', 'parry', 'whirl', 'star'];
export const CRAFT_FX = { KEEN_AT: 20, SLOT_AT: 30, MASTER_AT: 60, KEEN: 1.25 } as const;
/** 재료 덜 듦: 값을 줄인다. 적어도 1개는 든다. */
export const thriftCost = <T extends { readonly count: number }>(cost: readonly T[]): T[] => cost.map((c) => ({ ...c, count: Math.max(1, Math.ceil(c.count * BUILD_FX.THRIFT)) }));

export interface Unlock { readonly level: number; readonly name: string; /** 무엇이 달라지는지. */ readonly desc?: string; /** 쓰는 키. */ readonly key?: string }
/** 제작 칸의 설명에 함께 열리는 개조를 덧붙인다. */
const withMods = (unlock: Unlock): Unlock => {
  const mods = modsAt(unlock.level);
  return mods ? { ...unlock, desc: `${unlock.desc ? `${unlock.desc}. ` : ''}개조 ‘${mods}’도 열려요` } : unlock;
};
export interface StatSpec {
  readonly name: string;
  readonly icon: string;
  /** 직업으로 골랐을 때의 한 줄 소개. */
  readonly job: string;
  readonly how: string;
  readonly unlocks: readonly Unlock[];
}
const u = (level: number, name: string, desc?: string): Unlock => ({ level, name, ...(desc ? { desc } : {}) });
const skill = (id: SkillId, desc: string): Unlock => ({ level: SKILLS[id].at, name: SKILLS[id].name, key: SKILLS[id].key, desc: `${SKILLS[id].key} 키. ${desc}. 근접 무기를 들고 ${SKILLS[id].cooldown}초마다` });
export const STATS: Record<StatId, StatSpec> = {
  combat: { name: '전투', icon: '⚔️', job: '앞에서 직접 싸워요', how: '적과 동물을 때리고 잡으면 올라요',
    unlocks: [u(1, '창·둔기·활'), u(5, '전투 도끼'), u(10, '구르기 자주', `구르기 대기 −${pct(1 - COMBAT_FX.DASH)}%`), u(15, '검'), skill('slam', '둘레의 적을 때려 멀리 밀쳐요'), u(25, '대검'), skill('rush', '앞으로 뛰며 지나는 적을 세게 베요'), u(35, '쌍검'), skill('parry', `맞기 직전에 누르면 ${SKILLS.parry.seconds}초 동안 막고, 막으면 둘레의 적을 세게 되받아쳐요`), u(45, '미늘창'), skill('whirl', `걸으면서 ${SKILLS.whirl.seconds}초 동안 돌며 둘레를 계속 베요`), u(55, '석궁', '화살 하나로 줄지은 적을 꿰뚫는 무기를 만들고 써요'), skill('star', '뛰어올라 떨어지며 넓은 곳의 적을 한꺼번에 내리쳐요. 떠 있는 동안 안 다쳐요')] },
  craft: { name: '제작', icon: '🔨', job: '좋은 장비를 만들어요', how: '무기·도구·옷을 만들고 손질하면 올라요',
    unlocks: [u(1, '도구·가죽옷'), u(5, '나무·끈 손질'), u(10, '배낭·돌 갈기·청동'), u(15, '갑옷·무두질·강철'), u(20, '특성 살리기', `만든 무기·도구·옷·화살의 특성이 ${pct(CRAFT_FX.KEEN - 1)}% 더 세요`), u(25, '핵 갑옷'), u(30, '특성 칸 추가', '골라 만들 때 특성만 얹는 재료를 하나 더 넣어요 (무기·도구·옷)'), u(35, '모자·장갑', '모자는 덜 다치고, 장갑은 빨리 캐요'), u(40, '신발', '더 빨리 걸어요'), u(45, '흑철 벼리기', '흑철을 석탄과 벼려 더 강한 흑철판을 만들어요'), u(50, '탐험복', '두 날씨를 함께 막는 옷이에요'), u(55, '보스 무기', '보스의 부위로 괴수검을 만들어요. 부위마다 다른 힘이 깃들어요'), u(60, '걸작', `무기·도구·옷을 다 만들면 ${pct(MASTERWORK.CHANCE)}% 확률로 더 세고 오래가는 걸작이 돼요`)].map(withMods) },
  build: { name: '건설', icon: '🧱', job: '기지를 짓고 고쳐요', how: '건물을 짓고, 적에게 다친 건물을 고치면 올라요',
    unlocks: [u(1, '수리'), u(5, '빠른 수리', `고치는 양 +${pct(BUILD_FX.REPAIR - 1)}%`),
      u(10, '함정 손보기', '가시 피해 2배, 늪은 더 느리게. 놓을 때 저절로, 있던 것은 우클릭'),
      u(15, '튼튼한 건물', `내가 지은 건물 체력 +${pct(BUILD_FX.STURDY - 1)}%`),
      u(20, '재료 덜 듦', `건물을 만들 때 재료 −${pct(1 - BUILD_FX.THRIFT)}%`),
      u(25, '포탑 손보기', `포탑 피해 +${pct(BUILD_FX.TURRET - 1)}%. 놓을 때 저절로, 있던 것은 우클릭`),
      u(30, '코어 강화', `코어 창에서 코어 체력 +${pct(BUILD_FX.CORE - 1)}% (한 번)`), u(35, '투석 함정', '연결기 없이 가까운 떼에 돌을 던지는 함정을 만들어요'), u(40, '강철 벽', '강화 벽보다 두 배 가까이 튼튼한 벽을 만들고, 있던 벽도 바꿔요'), u(45, '증기 포탑', '가까운 적을 한꺼번에 밀쳐 내는 포탑을 만들어요'), u(50, '전초기지 강화', '전초기지 창에서 채굴형과 요새형을 함께 갖춰요'), u(55, '포탑 특화', '포탑마다 연사·강타·장거리 가운데 하나를 골라요. 포탑을 우클릭'), u(60, '거대 방벽', '네 칸을 한 덩어리로 막는 가장 튼튼한 벽을 만들어요')] },
  gather: { name: '채집', icon: '🌿', job: '좋은 재료를 구해 와요', how: '직접 캐고 사체를 채집하면 올라요',
    unlocks: [u(1, '나무·돌·가죽'), u(5, '가죽 더 많이', '사체에서 가죽 +1'),
      u(10, '좋은 광석', `돌·광석에서 좋은 재료가 나올 확률 +${pct(GATHER_FX.ORE)}%p`),
      u(15, '발톱·송곳니', '발톱 +1, 송곳니는 꼭 나옴'),
      u(20, '희귀 재료', `중장갑·공성 대장 사체에서 괴수 핵 확률 +${pct(GATHER_FX.RARE)}%p`),
      u(25, '보스 부위 더', '보스 전용 재료 +1'),
      u(30, '한 번에 두 배', '직접 캔 것과 사체의 재료가 2배 (보스 부위·가끔 나오는 것 빼고)'), u(35, '큰 짐승 손질', '바위등·불갈기·굴곰·서리뿔 사체의 재료가 하나씩 더 나와요'), u(40, '흑철 캐기', '지하 2층 검은 굴의 흑철을 캐요'), u(45, '동물 길들이기', '힘 빠진 동물에게 먹이를 주면 한 마리가 따라다니며 도와요'), u(50, '심층 광맥', '지하 3층 얼음 호수의 서리철을 캐요'), u(55, '타고 다니기', '길들인 동물을 타고 빨리 다녀요. J 키(터치는 버튼)'), u(60, '전설 재료', '행성의 심장의 심장석을 캐요')] },
};

/** 요리만 5단계 숙련으로 남는다. 누구나 올리고 직업과 상관없다. */
export const COOK = {
  name: '요리', icon: '🍲', how: '음식을 만들고 고기를 손질하면 올라요', xp: [0, 3, 8, 16, 28],
  gains: (up: number): string => `만든 요리의 회복 +${pct(SKILL_FX.COOK_HEAL * up)}%, 효과 시간 +${pct(SKILL_FX.COOK_KEEP * up)}%`,
} as const;
export const COOK_TOP = COOK.xp.length;
export const cookLevelOf = (xp: number): number => COOK.xp.filter((need) => xp >= need).length;

/** 그 레벨에 있는 큰 칸의 이름. */
export const unlockName = (id: StatId, level: number): string => STATS[id].unlocks.find((x) => x.level === level)?.name ?? '';
/** 손질에 필요한 것을 글로. */
export const processNeed = (p: ProcessSpec): string => (p.skill === 'cook' ? `${COOK.name} 숙련 ${p.level}단계부터` : `스탯에서 ‘${unlockName('craft', p.level)}’ 칸을 열면`);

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
  jobs?: Record<string, StatId>;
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
