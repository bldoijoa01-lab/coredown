/**
 * 5의 배수 밤에 오는 보스 다섯(docs/GAME_DESIGN.md '보스 다섯'). 30번째 밤부터는 다시 돌되 더 세고
 * 다음 보스의 패턴을 번갈아 쓴다. 값은 초안이다.
 */
export type BossKind = 'charge' | 'queen' | 'storm' | 'colossus' | 'mother';
/** 모체는 앞 넷의 패턴을 빌려 쓴다. */
export type BossPattern = Exclude<BossKind, 'mother'>;

export const BOSS_NAMES: Record<BossKind, string> = { charge: '돌진 왕', queen: '땅굴 여왕', storm: '폭풍 날개', colossus: '철갑 거신', mother: '모체' };
export const BOSS_HINTS: Record<BossKind, string> = {
  charge: '바닥에 빨간 선이 보이면 옆으로 구르세요. 벽에 박으면 한동안 기절해요.',
  queen: '땅속으로 숨으면 빨간 원을 보고 비키세요. 솟은 직후와 함정이 기회예요.',
  storm: '날 때는 칼이 안 닿아요. 총과 포탑으로 쏘고, 바람을 일으킨 뒤 내려앉으면 때리세요.',
  colossus: '앞은 거의 안 다쳐요. 한 명이 끌고 다른 사람이 뒤를 치세요. 빨간 원이 뜨면 물러나요.',
  mother: '체력이 줄 때마다 앞 보스들의 수법을 써요. 다 같이 싸우세요.',
};
const ORDER: readonly BossKind[] = ['charge', 'queen', 'storm', 'colossus', 'mother'];
const PATTERNS: readonly BossPattern[] = ['charge', 'queen', 'storm', 'colossus'];

/** 그 밤에 오는 보스. 30번째 밤부터는 처음부터 다시 돈다. */
export const bossForNight = (night: number): BossKind | null =>
  night > 0 && night % 5 === 0 ? ORDER[(night / 5 - 1) % ORDER.length]! : null;

/** 한 바퀴를 돈 뒤의 보스는 더 세다. */
export const bossReturns = (night: number): boolean => night > ORDER.length * 5;

/** 지금 쓸 패턴. 모체는 남은 체력으로, 되돌아온 보스는 다음 보스의 것과 번갈아 고른다. */
export function bossPatternFor(boss: BossKind, hpRatio: number, returns: boolean, turn: number): BossPattern {
  if (boss === 'mother') return PATTERNS[Math.min(3, Math.floor((1 - hpRatio) * 4))]!;
  return returns && turn % 2 === 1 ? PATTERNS[(PATTERNS.indexOf(boss) + 1) % PATTERNS.length]! : boss;
}

/** 이름 뒤에 붙는 '이/가', '을/를'. */
export const withParticle = (name: string, after: string, without: string): string =>
  `${name}${(name.charCodeAt(name.length - 1) - 0xac00) % 28 ? after : without}`;

export const BOSS = {
  /** 공성 대장 체력에 곱한다. */
  HP: { charge: 1.2, queen: 1, storm: 1.1, colossus: 1.5, mother: 2.2 } as Record<BossKind, number>,
  /** 되돌아온 보스의 체력에 더 곱한다. */
  RETURN_HP: 1.5,
  /** 함께 싸우는 사람이 하나 늘 때마다 더하는 체력. */
  HP_PER_PLAYER: 0.35,
  CHARGE_EVERY: 5,
  CHARGE_AIM: 1.2,
  CHARGE_SPEED: 11,
  CHARGE_DISTANCE: 12,
  CHARGE_DAMAGE: 1.5,
  CHARGE_WALL_DAMAGE: 8,
  CHARGE_HIT: 1.1,
  STUN: 3,
  /** 기절한 동안 받는 피해. */
  STUN_HURT: 1.5,
  QUEEN_WALK: 6,
  QUEEN_DIG: 2.5,
  QUEEN_REST: 1.5,
  QUEEN_HIT: 1.8,
  QUEEN_BROOD: 2,
  QUEEN_BROOD_MAX: 12,
  STORM_EVERY: 5,
  GUST_AIM: 1.3,
  GUST_RADIUS: 3.5,
  GUST_PUSH: 4,
  GUST_DAMAGE: 0.7,
  /** 내려앉아 쉬는 시간과 그동안 받는 피해. */
  STORM_LAND: 4,
  LAND_HURT: 1.3,
  COLOSSUS_EVERY: 5,
  COLOSSUS_SPEED: 0.75,
  /** 초당 도는 각도. 느려서 뒤를 잡을 수 있다. */
  COLOSSUS_TURN: 1.2,
  /** 앞에서 맞을 때 받는 피해. */
  COLOSSUS_FRONT: 0.1,
  SLAM_AIM: 1.6,
  SLAM_RADIUS: 3,
  SLAM_DAMAGE: 1.6,
  SLAM_WALL_DAMAGE: 3,
  SLAM_REST: 2.5,
  /** 사체는 일반 사체보다 오래 남는다. */
  CARCASS_LIFE: 600,
} as const;
