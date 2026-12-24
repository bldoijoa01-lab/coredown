import type { GameSimulation } from '../../core';

/** 만드는 과정의 이름. 규칙은 남은 시간 하나뿐이고 이 단계는 보여 주기만 한다. */
export const WORK_STAGES = ['다듬기', '조립', '마무리'] as const;

/** 만든 정도(0~1). */
export const orderDone = (sim: GameSimulation, order: Parameters<GameSimulation['orderSpec']>[1] & { readonly id: string; readonly left: number }): number =>
  Math.max(0, Math.min(1, 1 - order.left / (sim.orderSpec(order.id, order)?.seconds || 10)));

export const workStage = (done: number): 0 | 1 | 2 => done < 0.35 ? 0 : done < 0.8 ? 1 : 2;
