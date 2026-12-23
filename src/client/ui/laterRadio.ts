import { CraftingSystem, FEATURES, ItemId, getItemDefinition } from '../../core';
import type { StarterTask } from './starterTask';

// 전력을 끈 규칙에서는 발전기 제작법이 없다.
const GENERATOR_COST = new CraftingSystem().recipes.find((r) => r.outputId === ItemId.GeneratorItem)?.ingredients ?? [];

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
  if (s.rocketBuilt) return say('탈출 로켓 완성하기', '발사대가 섰어! 우클릭해서 조립 재료를 넣어. 거의 집에 다 왔어.');
  if (s.coreLevel <= 1) {
    if (FEATURES.turretAmmo && !s.flags.has('turret-supply')) return say('포탑에 탄약 상자 붙이기', '포탑 잘 섰어. 옆에 상자를 놓고 탄약을 넣어 두면 알아서 장전해.');
    if (!s.flags.has('light-built') && s.lamps === 0) return say('밤 대비하기', s.nightly ? '놈들은 밤마다 와. 위쪽 알림이랑 지도에서 어느 쪽인지 보고, 그쪽에 포탑이랑 조명을 세워 둬.' : '밤엔 신호가 1.4배 넓어져. 어두워지기 전에 횃불이나 조명을 세워 둬.');
  }
  if (FEATURES.power && s.power && !s.power.making && s.coreLevel <= 2) {
    const { count, generatorBuilt } = s.power;
    if (generatorBuilt) return say('발전기에 연료 넣기', '발전기에 목재나 석탄을 넣어 줘. 연료가 타는 동안 전기가 나와.');
    return {
      ...say('전기 직접 만들기', count(ItemId.GeneratorItem) > 0
        ? '발전기를 기지 곁에 놓아 줘. 선은 저절로 이어져.'
        : '기지가 주는 전기로는 포탑 두 대가 끝이야. 작업대에서 연료 발전기를 만들어 기지 곁에 놓자.'),
      materials: count(ItemId.GeneratorItem) > 0 ? [] : GENERATOR_COST.map((c) => ({ name: getItemDefinition(c.id).displayName, have: count(c.id), need: c.count })),
    };
  }
  return s.growth ? say(s.growth.title, s.growth.how) : null;
}
