import { FEATURES } from '../config/features';
import type { EnemyKind, NestEntity } from './entities';

export type RaidTypeId = 'rush' | 'tunnel' | 'blackout' | 'siege' | 'swoop' | 'breach' | 'miasma';

export const NAMED_RAIDS: Record<RaidTypeId, { name: string; hint: string; minCoreLevel: number }> = {
  rush: { name: '돌진 떼', hint: `약한 적이 떼로 와요. ${FEATURES.teamBuild ? '대포' : '방전 코일'}${FEATURES.teamBuild ? '와' : '과'} 산탄총이 좋아요.`, minCoreLevel: 1 },
  tunnel: { name: '땅굴 작전', hint: FEATURES.teamBuild ? '땅속으로 벽 밑을 지나 안쪽을 노려요. 코어 곁에도 포탑을 둬요.' : '포탑 보급 상자를 노려요. 진동 센서와 안쪽 방어를 챙겨요.', minCoreLevel: 2 },
  blackout: { name: FEATURES.twoNights ? '연결기 사냥꾼' : '정전 사냥꾼', hint: FEATURES.power ? '전선을 노려요. 미끼 설비와 우회 전선이 좋아요.' : FEATURES.twoNights ? '연결기를 끊으러 와요. 연결 길을 두 개 내면 좋아요.' : '설비를 노려요. 미끼 설비가 좋아요.', minCoreLevel: 2 },
  siege: { name: '공성 행렬', hint: '단단한 대장이 벽을 부숴요. 대장부터 잡고 지뢰를 깔아요.', minCoreLevel: 3 },
  swoop: { name: '하늘 급습', hint: '벽을 넘어 포탑을 쪼아요. 포탑을 모아 두고 총으로 쏴요.', minCoreLevel: 2 },
  breach: { name: '철갑 돌파', hint: FEATURES.teamBuild ? '앞은 단단하고 뒤가 약해요. 돌아가서 치거나 폭발물과 저격 포탑을 써요.' : '앞은 단단하고 뒤가 약해요. 돌아가서 치거나 폭발물과 방전 코일을 써요.', minCoreLevel: 2 },
  miasma: { name: '포자 안개', hint: '독 포자를 던져요. 떨어질 자리에서 비켜서 싸워요.', minCoreLevel: 2 },
};

const RAID_BY_NEST: Record<NestEntity['archetypeId'], RaidTypeId> = {
  plains_nest: 'rush', burrow_nest: 'tunnel', thermal_nest: 'blackout',
  canyon_nest: 'swoop', armored_nest: 'breach', spore_nest: 'miasma',
};

/** 이 둥지에서 주로 오는 습격. */
export const nestRaid = (nest: Pick<NestEntity, 'archetypeId'>): RaidTypeId => RAID_BY_NEST[nest.archetypeId];

/** 습격대의 i번째 개체. */
export function raidEnemy(type: RaidTypeId, i: number, count: number): EnemyKind {
  switch (type) {
    case 'tunnel': return 'burrower';
    case 'blackout': return 'attracted';
    case 'swoop': return 'flyer';
    case 'breach': return i < Math.ceil(count * 0.3) ? 'tank' : 'charger';
    case 'miasma': return i % 2 === 0 ? 'spore' : 'charger';
    default: return 'charger';
  }
}

/** 처음 만나는 유형은 규모를 줄인다. */
export const RAID_FIRST_TIME_SCALE = 0.6;
export const SIEGE_LEADER = { HP: 8, DAMAGE: 2.5, SPEED: 0.6, REWARD_PARTS: 2 } as const;

/** 출발 둥지와 코어 등급으로 정해지는 습격 이름. 첫 웨이브는 이름 없는 기본 습격이다. */
export function raidTypeFor(nest: Pick<NestEntity, 'archetypeId' | 'sizeTier'>, coreLevel: number, waveNumber: number): RaidTypeId | null {
  if (waveNumber < 2) return null;
  if (nest.sizeTier === 'large' && coreLevel >= NAMED_RAIDS.siege.minCoreLevel) return 'siege';
  const type = RAID_BY_NEST[nest.archetypeId];
  return coreLevel >= NAMED_RAIDS[type].minCoreLevel ? type : null;
}

export function raidSize(type: RaidTypeId, base: number, firstTime: boolean): number {
  const size = type === 'rush' ? base * 1.6 : type === 'tunnel' ? base * 0.7 : type === 'swoop' ? base * 1.2 : type === 'siege' || type === 'miasma' ? base * 0.8 : type === 'breach' ? base * 0.7 : base;
  return Math.max(type === 'siege' ? 3 : 2, Math.round(size * (firstTime ? RAID_FIRST_TIME_SCALE : 1)));
}
