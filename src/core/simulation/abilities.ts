/**
 * 캐릭터 능력치(docs/GAME_DESIGN.md '능력치'). 스탯 트리와 따로, 플레이어 레벨이 오를 때 받는 점수를
 * 여섯 칸에 나눠 찍는다. 사람 이름마다 `nights.abilities`에 저장한다. 값은 초안이다.
 */
export type AbilityId = 'str' | 'agi' | 'vit' | 'sta' | 'dex' | 'luck';
export const ABILITY_IDS: readonly AbilityId[] = ['str', 'agi', 'vit', 'sta', 'dex', 'luck'];
/** 한 칸의 상한, 레벨마다 받는 점수, 다시 찍기 간격. */
export const ABILITY = { TOP: 20, PER_LEVEL: 1, RESET_MS: 24 * 3600_000 } as const;
/** 점수 하나의 덤. */
export const ABILITY_FX = {
  STR_DAMAGE: 0.015, AGI_SPEED: 0.005, AGI_DASH: 0.01, VIT_HP: 3, STA_CLIMATE: 0.025, STA_REST: 0.03,
  DEX_WORK: 0.01, DEX_GATHER: 0.01, LUCK_BONUS: 0.005, LUCK_FIND: 0.02,
} as const;

const pct = (n: number): string => `${Math.round(n * 1000) / 10}%`;
const f = ABILITY_FX;
export const ABILITIES: Record<AbilityId, { readonly name: string; readonly icon: string; readonly gains: (n: number) => string }> = {
  str: { name: '힘', icon: '💪', gains: (n) => `무기 피해 +${pct(f.STR_DAMAGE * n)}` },
  agi: { name: '민첩', icon: '👟', gains: (n) => `이동 속도 +${pct(f.AGI_SPEED * n)}, 구르기 대기 −${pct(f.AGI_DASH * n)}` },
  vit: { name: '체력', icon: '❤️', gains: (n) => `최대 체력 +${f.VIT_HP * n}` },
  sta: { name: '지구력', icon: '🫁', gains: (n) => `더위·추위·독기를 ${pct(f.STA_CLIMATE * n)} 느리게 타고, 쉴 때 ${pct(f.STA_REST * n)} 빨리 나아요` },
  dex: { name: '손재주', icon: '🖐️', gains: (n) => `만들고 캐는 시간 −${pct(f.DEX_WORK * n)}` },
  luck: { name: '행운', icon: '🍀', gains: (n) => `하나 더 나올 확률 +${pct(f.LUCK_BONUS * n)}p, 좋은 재료가 나올 확률 ${pct(f.LUCK_FIND * n)} 더` },
};
export const isAbilityId = (id: unknown): id is AbilityId => ABILITY_IDS.includes(id as AbilityId);

export interface AbilityState { points: Partial<Record<AbilityId, number>>; /** 마지막으로 다시 찍은 시각. */ reset?: number }
export const abilityKey = (name: string): string => `able:${name}`;
export const cloneAbility = (a: AbilityState): AbilityState => ({ ...a, points: { ...a.points } });

export const abilityAt = (a: AbilityState | undefined, id: AbilityId): number => Math.min(ABILITY.TOP, Math.max(0, Math.floor(a?.points?.[id] ?? 0)));
export const abilitySpent = (a: AbilityState | undefined): number => ABILITY_IDS.reduce((sum, id) => sum + abilityAt(a, id), 0);
export const abilityLeft = (a: AbilityState | undefined, level: number): number => Math.max(0, (level - 1) * ABILITY.PER_LEVEL - abilitySpent(a));
/** 다시 찍기까지 남은 시간(ms). */
export function abilityWait(a: AbilityState | undefined, now: number): number {
  const since = a?.reset === undefined ? Infinity : now - a.reset;
  return since < 0 ? 0 : Math.max(0, ABILITY.RESET_MS - since);
}
