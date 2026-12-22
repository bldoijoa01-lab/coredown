import { ItemId } from './itemTypes';

export type TechId = 'heavy_ballistics' | 'fortified_defense' | 'industrial_tools' | 'greenhouse_farming';

export interface TechCostItem {
  readonly id: ItemId;
  readonly count: number;
}

export interface TechDefinition {
  readonly id: TechId;
  readonly displayName: string;
  readonly summary: string;
  readonly cost: readonly TechCostItem[];
  readonly unlocks: readonly string[];
}

export const RESEARCH_CATALOG: readonly TechDefinition[] = [
  {
    id: 'heavy_ballistics',
    displayName: '중화기·함정 공학',
    summary: '근거리 산탄총, 폭발 충격 지뢰, 철 전투검 제작 및 조립기 자동 생산을 해금합니다.',
    cost: [
      { id: ItemId.IronIngot, count: 6 },
      { id: ItemId.MechanicalPart, count: 3 },
      { id: ItemId.CopperIngot, count: 6 },
    ],
    unlocks: ['산탄총', '산탄 탄약', '충격 지뢰', '철 전투검'],
  },
  {
    id: 'fortified_defense',
    displayName: '강화 방벽·대응 센서',
    summary: '고내구 강화 벽, 굴착형 감지 진동 센서, 끌림형 유인 미끼 설비를 해금합니다.',
    cost: [
      { id: ItemId.IronIngot, count: 8 },
      { id: ItemId.MechanicalPart, count: 4 },
      { id: ItemId.GlowWood, count: 4 },
    ],
    unlocks: ['강화 벽', '진동 센서', '미끼 설비'],
  },
  {
    id: 'industrial_tools',
    displayName: '산업 공구·전력 조명',
    summary: '전기 조명(반경 10타일)과 철 티어 도끼·삽·렌치를 해금합니다.',
    cost: [
      { id: ItemId.IronIngot, count: 6 },
      { id: ItemId.CopperIngot, count: 6 },
      { id: ItemId.MechanicalPart, count: 2 },
    ],
    unlocks: ['전기 조명', '철 도끼', '철 삽', '철 렌치'],
  },
  {
    // 함선 모듈이 없는 예전 저장만 연구로 연다. 새 월드는 온실 모듈이 연다.
    id: 'greenhouse_farming',
    displayName: '온실 농사',
    summary: '온실 재배판과 조리대를 해금합니다.',
    cost: [
      { id: ItemId.IronIngot, count: 4 },
      { id: ItemId.CopperIngot, count: 4 },
    ],
    unlocks: ['온실 재배판', '조리대'],
  },
];

const TECH_BY_ID = new Map<TechId, TechDefinition>();
for (const tech of RESEARCH_CATALOG) {
  TECH_BY_ID.set(tech.id, tech);
}

export function getTechDefinition(id: TechId): TechDefinition | undefined {
  return TECH_BY_ID.get(id);
}
