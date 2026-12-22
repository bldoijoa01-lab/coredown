import type { NestEntity } from './entities';

export type RaidTypeId = 'rush' | 'tunnel' | 'blackout' | 'siege';

export const NAMED_RAIDS: Record<RaidTypeId, { name: string; hint: string; minCoreLevel: number }> = {
  rush: { name: '돌진 떼', hint: '약한 적이 떼로 와요. 방전 코일과 산탄총이 좋아요.', minCoreLevel: 1 },
  tunnel: { name: '땅굴 작전', hint: '포탑 보급 상자를 노려요. 진동 센서와 안쪽 방어를 챙겨요.', minCoreLevel: 2 },
  blackout: { name: '정전 사냥꾼', hint: '전선을 노려요. 미끼 설비와 우회 전선이 좋아요.', minCoreLevel: 2 },
  siege: { name: '공성 행렬', hint: '단단한 대장이 벽을 부숴요. 대장부터 잡고 지뢰를 깔아요.', minCoreLevel: 3 },
};

/** 처음 만나는 유형은 규모를 줄인다. */
export const RAID_FIRST_TIME_SCALE = 0.6;
export const SIEGE_LEADER = { HP: 8, DAMAGE: 2.5, SPEED: 0.6, REWARD_PARTS: 2 } as const;

/** 출발 둥지와 코어 등급으로 정해지는 습격 이름. 첫 웨이브는 이름 없는 기본 습격이다. */
export function raidTypeFor(nest: Pick<NestEntity, 'archetypeId' | 'sizeTier'>, coreLevel: number, waveNumber: number): RaidTypeId | null {
  if (waveNumber < 2) return null;
  if (nest.sizeTier === 'large' && coreLevel >= NAMED_RAIDS.siege.minCoreLevel) return 'siege';
  const type: RaidTypeId = nest.archetypeId === 'burrow_nest' ? 'tunnel' : nest.archetypeId === 'thermal_nest' ? 'blackout' : 'rush';
  return coreLevel >= NAMED_RAIDS[type].minCoreLevel ? type : null;
}

export function raidSize(type: RaidTypeId, base: number, firstTime: boolean): number {
  const size = type === 'rush' ? base * 1.6 : type === 'tunnel' ? base * 0.7 : type === 'siege' ? base * 0.8 : base;
  return Math.max(type === 'siege' ? 3 : 2, Math.round(size * (firstTime ? RAID_FIRST_TIME_SCALE : 1)));
}
