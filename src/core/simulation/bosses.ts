/**
 * 5의 배수 밤에 오는 보스(docs/GAME_DESIGN.md '보스 다섯'). 지금은 돌진 왕과 땅굴 여왕만 있고,
 * 15·20·25번째 밤은 공성 대장이 그대로 온다. 값은 초안이다.
 */
export type BossKind = 'charge' | 'queen';

export const BOSS_NAMES: Record<BossKind, string> = { charge: '돌진 왕', queen: '땅굴 여왕' };
export const BOSS_HINTS: Record<BossKind, string> = {
  charge: '바닥에 빨간 선이 보이면 옆으로 구르세요. 벽에 박으면 한동안 기절해요.',
  queen: '땅속으로 숨으면 빨간 원을 보고 비키세요. 솟은 직후와 함정이 기회예요.',
};
const ORDER: readonly (BossKind | null)[] = ['charge', 'queen', null, null, null];

/** 그 밤에 오는 보스. 30번째 밤부터는 처음부터 다시 돈다. */
export const bossForNight = (night: number): BossKind | null =>
  night > 0 && night % 5 === 0 ? ORDER[(night / 5 - 1) % ORDER.length] ?? null : null;

export const BOSS = {
  /** 공성 대장 체력에 곱한다. */
  HP: { charge: 1.2, queen: 1 } as Record<BossKind, number>,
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
  /** 사체는 일반 사체보다 오래 남는다. */
  CARCASS_LIFE: 600,
} as const;
