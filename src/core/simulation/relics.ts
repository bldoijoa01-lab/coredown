import { FEATURES } from '../config/features';
import { ItemId } from '../items/itemTypes';

/** 전설 장비가 나오는 곳. 원정지 종류, 지하의 옛 상자, 대형 둥지. */
export type RelicSource = 'greenhouse' | 'mine' | 'hold' | 'old_chest' | 'nest';

export interface Relic {
  readonly id: ItemId;
  /** 발견 화면과 안내서에 쓰는 한 줄 효과. */
  readonly effect: string;
  /** 먼저 나오는 곳. */
  readonly from: RelicSource;
}

/** 만들 수 없고 월드마다 하나씩만 나오는 장비. */
export const RELICS: readonly Relic[] = [
  { id: ItemId.StormSpear, effect: '찌르면 번개가 곁의 적 셋에게 튀어요.', from: 'hold' },
  { id: ItemId.JetBoots, effect: '가방에 있으면 구르기가 1.6배 멀리 가요.', from: 'hold' },
  { id: ItemId.FrostBlade, effect: '벤 적이 2초 동안 느려져요.', from: 'greenhouse' },
  { id: ItemId.SporeMask, effect: FEATURES.oxygen ? '가방에 있으면 독 포자가 안 통하고, 산소가 훨씬 천천히 줄어요.' : '가방에 있으면 독 포자가 안 통해요.', from: 'greenhouse' },
  { id: ItemId.ResonantPickaxe, effect: '맞닿은 같은 광맥과 바위까지 한꺼번에 캐요.', from: 'mine' },
  { id: ItemId.SwiftGloves, effect: '가방에 있으면 채굴과 공격이 25% 빨라져요.', from: 'mine' },
  { id: ItemId.GuardianHeart, effect: '가방에 있으면 쓰러질 피해를 2분에 한 번 버텨요.', from: 'old_chest' },
  { id: ItemId.BurstRifle, effect: '탄이 맞은 자리에서 터져 둘레의 적도 다쳐요. 기본 탄약을 써요.', from: 'nest' },
];

export const DASH_BOOTS_MULT = 1.6;
export const GLOVES_COOLDOWN_MULT = 0.8;
export const HEART_COOLDOWN_SECONDS = 120;
export const HEART_HP_RATIO = 0.4;
export const MASK_OXYGEN_MULT = 0.3;

/** 모두 찾은 월드에서 대신 주는 것. */
export const RELIC_FALLBACK = { id: ItemId.RareIngot, count: 4 } as const;

export const relicFlag = (id: ItemId): string => `relic:${id}`;
export const relicFoundFlag = (id: ItemId): string => `relic-got:${id}`;
export const findRelic = (id: ItemId): Relic | undefined => RELICS.find((r) => r.id === id);

/** 아직 나오지 않은 것 가운데 이 장소의 것을 먼저 고른다. */
export function pickRelic(source: RelicSource, given: ReadonlySet<string>, roll: number): Relic | null {
  const left = RELICS.filter((r) => !given.has(relicFlag(r.id)));
  const own = left.filter((r) => r.from === source);
  const pool = own.length ? own : left;
  return pool[Math.floor(roll * pool.length) % Math.max(1, pool.length)] ?? null;
}
