/** 개편 5단계 ①: 전초기지. 멀리 나가 자원을 캐고, 노려지면 지킨다. 수치는 초안이다. */
import { ItemId } from '../items/itemTypes';
import { BiomeType, TileObjectType } from '../world/types';

export interface Outpost {
  readonly x: number;
  readonly y: number;
  /** 세운 날. 오래 지킬수록 더 캔다. */
  readonly born: number;
  kind?: 'mine' | 'fort';
  /** 장거리 전송을 달면 캔 것이 바로 본진 창고로 간다. */
  link?: boolean;
  /** 강화하면 채굴형과 요새형을 함께 갖춘다(건설 50). */
  strong?: boolean;
  store: Partial<Record<ItemId, number>>;
}

export const OUTPOST = {
  MAX: 8, FROM_CORE: 40, APART: 24, RADIUS: 16, STORE_MAX: 300, VEINS: 3,
  MINE_BONUS: 1.5, FORT_DAMAGE: 1.25, FORT_HP: 2, SECOND_IN_REGION: 0.5,
  LINK_COST: [{ id: ItemId.IronIngot, count: 20 }, { id: ItemId.MechanicalPart, count: 10 }],
  STRONG_COST: [{ id: ItemId.Stone, count: 100 }, { id: ItemId.BlackPlate, count: 5 }, { id: ItemId.MechanicalPart, count: 10 }],
  /** 둥지가 본진으로 습격대를 보내기 시작하는 날수. */
  NEST_ELITE_DAYS: 3, NEST_RAID_DAYS: 5,
} as const;

export type RegionId = 'volcano' | 'canyon' | 'swamp';
export interface Region { readonly id: RegionId; readonly name: string; readonly ore: ItemId; readonly vein: TileObjectType; readonly trouble: string }
export const REGIONS: Record<RegionId, Region> = {
  volcano: { id: 'volcano', name: '화산', ore: ItemId.IronOre, vein: TileObjectType.IronOreWall, trouble: '땅이 뜨거워 건물이 조금씩 닳아요' },
  canyon: { id: 'canyon', name: '결정 협곡(암석 지대)', ore: ItemId.Quartz, vein: TileObjectType.QuartzWall, trouble: '좀비 새가 자주 와요' },
  swamp: { id: 'swamp', name: '독 습지(발광 숲)', ore: ItemId.RareOre, vein: TileObjectType.RareOreWall, trouble: '버섯 좀비가 자주 와요' },
};
export function regionOf(biome: BiomeType): Region | null {
  if (biome === BiomeType.VolcanicZone) return REGIONS.volcano;
  if (biome === BiomeType.ShallowRocks || biome === BiomeType.DeepRocks) return REGIONS.canyon;
  if (biome === BiomeType.GlowingForest) return REGIONS.swamp;
  return null;
}
export const isMine = (o: Outpost): boolean => o.kind === 'mine' || !!o.strong;
export const isFort = (o: Outpost): boolean => o.kind === 'fort' || !!o.strong;
export const cloneOutposts = (list: readonly Outpost[]): Outpost[] => list.map((o) => ({ ...o, store: { ...o.store } }));
/** 그날 밤 노려지는 곳의 수. */
export const outpostTargets = (count: number, roll: number): number => (count === 0 || roll > 0.6 ? 0 : count >= 4 ? 2 : 1);
