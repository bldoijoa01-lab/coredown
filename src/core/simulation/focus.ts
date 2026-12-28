import { ItemId } from '../items/itemTypes';

/** 기지 특화: 코어가 Lv.2, Lv.3이 될 때마다 팀이 하나씩 고른다. 같은 갈래를 두 번 고르면 둘째 효과까지 열린다. 값은 초안이다. */
export type FocusKind = 'defense' | 'industry' | 'explore';
export const FOCUS_FX = {
  /** 방어 1단계: 코어가 스스로 쏘는 거리·간격·피해(화살 포탑의 몇 배). */
  GUN_RANGE: 8, GUN_SECONDS: 1.1, GUN_DAMAGE: 1.2,
  /** 방어 2단계: 새벽에 다시 세우는 거리와, 그때의 체력. */
  REBUILD_RADIUS: 24, REBUILD_HP: 0.5,
  /** 생산 1단계: 창고 상한과 채굴기·채집기 속도. */
  STOCK: 1000, MINER: 1.25,
  /** 생산 2단계: 제작소 하나가 동시에 만드는 수. */
  BENCH_JOBS: 2,
  /** 탐험 1단계: 기지 밖 이동 속도. 낮 사건도 하나 늘어난다. */
  AWAY_SPEED: 0.1,
  /** 탐험 2단계: 신호기 없이 기지로 돌아온 뒤 다시 쓸 때까지(초). */
  RECALL_SECONDS: 300,
} as const;
export const FOCUSES: Record<FocusKind, { readonly name: string; readonly icon: string; readonly ranks: readonly [string, string] }> = {
  defense: { name: '방어', icon: '🛡️', ranks: [`코어가 ${FOCUS_FX.GUN_RANGE}칸 안의 적을 스스로 쏴요. 탄약이 들지 않아요`, '밤에 부서진 기지 건물이 새벽에 다시 서요'] },
  industry: { name: '생산', icon: '⚙️', ranks: [`창고가 종류마다 ${FOCUS_FX.STOCK}개로 늘고, 채굴기·채집기가 ${Math.round((FOCUS_FX.MINER - 1) * 100)}% 빨라요`, `제작소마다 건물을 ${FOCUS_FX.BENCH_JOBS}개씩 동시에 만들어요`] },
  explore: { name: '탐험', icon: '🧭', ranks: [`낮 사건이 날마다 하나 더 생기고, 기지 밖에서 ${Math.round(FOCUS_FX.AWAY_SPEED * 100)}% 빨리 걸어요`, `H 키로 어디서든 기지로 돌아와요 (${FOCUS_FX.RECALL_SECONDS / 60}분마다)`] },
};
export const FOCUS_KINDS = Object.keys(FOCUSES) as FocusKind[];
export const RANK_NAMES = ['1단계', '2단계'] as const;
/** 고른 것을 다른 갈래로 바꾸는 값. */
export const FOCUS_CHANGE_COST = [{ id: ItemId.CopperOre, count: 40 }, { id: ItemId.IronIngot, count: 10 }] as const;
/** 코어 등급에서 고를 수 있는 수. */
export const focusSlots = (coreLevel: number): number => Math.max(0, coreLevel - 1);
/** `slot`에서 그 갈래를 고르면 몇 번째인지(0부터). 앞뒤 어느 칸에 있든 같은 갈래를 센다. */
export const rankAt = (picks: readonly FocusKind[], slot: number, kind: FocusKind): 0 | 1 => (picks.some((k, i) => i !== slot && k === kind) ? 1 : 0);
