import { LINE_CAPACITY } from './build';
import { ItemId } from '../items/itemTypes';

/** 코어 특화: 코어를 올릴 때(두 번)와 대습격을 이겨 단계가 오를 때(다섯 번)마다 팀이 하나씩 고른다. 같은 갈래를 고를수록 다음 단계가 열린다. 값은 초안이다. */
export type FocusKind = 'defense' | 'industry' | 'explore';
export const FOCUS_FX = {
  /** 방어 1단계: 코어가 스스로 쏘는 거리·간격·피해(화살 포탑의 몇 배). */
  GUN_RANGE: 8, GUN_SECONDS: 1.1, GUN_DAMAGE: 1.2,
  /** 방어 2단계: 새벽에 다시 세우는 거리와, 그때의 체력. */
  REBUILD_RADIUS: 24, REBUILD_HP: 0.5,
  /** 방어 3단계: 연결기 한 줄이 더 받는 포탑 수. */
  LINE_MORE: 3,
  /** 방어 4단계: 밤마다 한 번 터지는 충격파. 코어 곁에 이만큼 몰리거나 코어 체력이 이 아래면 터진다. */
  WAVE: { NEAR: 5, ENEMIES: 5, HP: 0.5, RADIUS: 8, DAMAGE: 120, PUSH: 14 },
  /** 생산 1단계: 창고 상한과 채굴기·채집기 속도. */
  STOCK: 1000, MINER: 1.25,
  /** 생산 2단계: 제작소 하나가 동시에 만드는 수. */
  BENCH_JOBS: 2,
  /** 생산 3·4단계: 용광로·조립기의 속도와 연구 속도(배). */
  FACTORY: 2, RESEARCH: 2,
  /** 탐험 1단계: 기지 밖 이동 속도. 낮 사건도 하나 늘어난다. */
  AWAY_SPEED: 0.1,
  /** 탐험 2단계: 신호기 없이 기지로 돌아온 뒤 다시 쓸 때까지(초). */
  RECALL_SECONDS: 300,
  /** 탐험 3·4단계: 원정지가 다시 생기는 날이 줄고, 희귀 재료를 더 얻는다. */
  SITE_DAYS: 1, SITE_MORE: 1,
} as const;
export const FOCUSES: Record<FocusKind, { readonly name: string; readonly icon: string; readonly ranks: readonly string[] }> = {
  defense: { name: '방어', icon: '🛡️', ranks: [`코어가 ${FOCUS_FX.GUN_RANGE}칸 안의 적을 스스로 쏴요. 탄약이 들지 않아요`, '밤에 부서진 기지 건물이 새벽에 다시 서요', `연결기 한 줄에 포탑을 ${LINE_CAPACITY + FOCUS_FX.LINE_MORE}개까지 이어요`, '밤마다 한 번, 적이 코어에 몰리면 충격파가 밀쳐 내요'] },
  industry: { name: '생산', icon: '⚙️', ranks: [`창고가 종류마다 ${FOCUS_FX.STOCK}개로 늘고, 채굴기·채집기가 ${Math.round((FOCUS_FX.MINER - 1) * 100)}% 빨라요`, `제작소마다 건물을 ${FOCUS_FX.BENCH_JOBS}개씩 동시에 만들어요`, `용광로와 조립기가 ${FOCUS_FX.FACTORY}배 빨라요`, `연구가 ${FOCUS_FX.RESEARCH}배 빨라요`] },
  explore: { name: '탐험', icon: '🧭', ranks: [`낮 사건이 날마다 하나 더 생기고, 기지 밖에서 ${Math.round(FOCUS_FX.AWAY_SPEED * 100)}% 빨리 걸어요`, `H 키로 어디서든 기지로 돌아와요 (${FOCUS_FX.RECALL_SECONDS / 60}분마다)`, '원정지가 하루 일찍 다시 생겨요', `원정지에서 얻는 희귀 재료가 ${FOCUS_FX.SITE_MORE}개 늘어요`] },
};
export const FOCUS_KINDS = Object.keys(FOCUSES) as FocusKind[];
/** 한 갈래의 가장 깊은 단계. */
export const FOCUS_MAX = 4;
/** 고른 것을 다른 갈래로 바꾸는 값. */
export const FOCUS_CHANGE_COST = [{ id: ItemId.CopperOre, count: 40 }, { id: ItemId.IronIngot, count: 10 }] as const;
/** 고를 수 있는 수: 코어를 올린 횟수 + 대습격 단계. */
export const focusSlots = (coreLevel: number, tier = 0): number => Math.max(0, coreLevel - 1) + tier;
/** `slot`에서 그 갈래를 고르면 몇 번째 단계인지(0부터). FOCUS_MAX면 더 고를 수 없다. */
export const rankAt = (picks: readonly FocusKind[], slot: number, kind: FocusKind): number => picks.filter((k, i) => i !== slot && k === kind).length;
