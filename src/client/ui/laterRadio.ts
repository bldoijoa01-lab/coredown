import { ItemId } from '../../core';
import type { StarterTask } from './starterTask';

// 전력을 끈 규칙에서는 발전기 제작법이 없다.

export interface LaterState {
  readonly flags: ReadonlySet<string>;
  readonly coreLevel: number;
  readonly lamps: number;
  /** 밤마다 습격이 오는 월드인지. */
  readonly nightly?: boolean;
  /** 전기를 직접 만드는 중인지. making이면 이 단계를 건너뛴다. */
  readonly power?: { readonly making: boolean; readonly generatorBuilt: boolean; readonly count: (id: ItemId) => number };
  readonly rocketBuilt: boolean;
  /** 코어 단계에 맞는 성장 안내. 가방과 설비를 보고 HUD가 고른다. */
  readonly growth: { readonly title: string; readonly how: string } | null;
}

/** 첫 포탑 다음부터의 교신. 팀이 해낸 일은 건너뛰고 다음 하나만 알려 준다. */
export function laterRadio(s: LaterState): StarterTask | null {
  const say = (title: string, how: string): StarterTask => ({ step: 0, total: 0, title, how, materials: [], craft: false });
  if (s.rocketBuilt) return say('탈출 로켓 완성하기', '로켓 자리를 잡았어! 우클릭해서 부품 조립을 시작해. 거의 집에 다 왔어.');
  if (s.coreLevel <= 1) {
    if (!s.flags.has('light-built') && s.lamps === 0) return say('밤 대비하기', s.nightly ? '놈들은 밤마다 와. 위쪽 알림이랑 지도에서 어느 쪽인지 보고, 그쪽에 포탑이랑 조명을 세워 둬.' : '밤엔 신호가 1.4배 넓어져. 어두워지기 전에 횃불이나 조명을 세워 둬.');
  }
  return s.growth ? say(s.growth.title, s.growth.how) : null;
}
