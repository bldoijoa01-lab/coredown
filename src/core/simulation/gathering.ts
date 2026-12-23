/** 채집과 사냥: 우클릭하면 얻는 재료와 특성이 보이는 창이 뜨고, 게이지가 차면 챙긴다. 값은 초안이다. */
import { ItemId } from '../items/itemTypes';
import { BOSS_NAMES, type BossKind } from './bosses';
import type { TileCoord } from '../world/coords';
import { TileObjectType, isWildPlant } from '../world/types';
import type { EnemyKind } from './entities';
import { DIGGABLE } from './mountain';

export const GATHER = {
  CARCASS_SECONDS: 2.5,
  MIN_SECONDS: 1.5,
  MAX_SECONDS: 6,
  /** 때려 캐는 것보다 조금 느리다. 대신 가끔 좋은 재료가 나온다. */
  SLOW: 1.2,
  FINE_CHANCE: 0.2,
  CARCASS_LIFE: 180,
  CARCASS_MAX: 40,
  /** 이만큼 움직이면 그만둔다. */
  MOVE_CANCEL: 0.6,
  REACH: 2.6,
} as const;

/** 사람이 잡은 적이 남긴 것. 저장하지 않는다. */
export interface Carcass {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly leader?: boolean;
  readonly boss?: BossKind;
  x: number;
  y: number;
  layer: number;
  left: number;
}

export interface GatherState {
  /** 사체 번호. 땅의 것을 캘 때는 null이고 tile이 있다. */
  carcass: number | null;
  tile: TileCoord | null;
  object: TileObjectType;
  left: number;
  total: number;
  x: number;
  y: number;
  hp: number;
}

/** 재료가 타고난 특성. 무기를 만들 때 그대로 물려받는다. */
export const TRAITS: Partial<Record<ItemId, string>> = {
  [ItemId.Wood]: '가벼움', [ItemId.Stone]: '묵직함', [ItemId.CopperOre]: '뜨거움', [ItemId.IronOre]: '단단함',
  [ItemId.RareOre]: '예리함', [ItemId.Crystal]: '전기', [ItemId.NestCrystal]: '흡혈',
  [ItemId.Carapace]: '방어', [ItemId.VenomSac]: '독',
  [ItemId.Hide]: '질김', [ItemId.Meat]: '회복', [ItemId.Claw]: '날카로움', [ItemId.Fang]: '날카로움',
  [ItemId.ChargeHorn]: '밀치기',
  [ItemId.QueenSac]: '아주 독', [ItemId.StormFeather]: '아주 가벼움', [ItemId.ColossusPlate]: '아주 방어', [ItemId.MotherCore]: '아주 흡혈', [ItemId.BigBone]: '묵직함',
  [ItemId.FineWood]: '아주 가벼움', [ItemId.FineStone]: '아주 묵직함', [ItemId.FineCrystal]: '아주 뜨거움',
  [ItemId.FineIron]: '아주 단단함', [ItemId.FineTitanium]: '아주 예리함',
};

/** 손으로 채집할 때만 가끔 나오는 좋은 재료. */
export const FINE_OF: Partial<Record<ItemId, ItemId>> = {
  [ItemId.Wood]: ItemId.FineWood, [ItemId.GlowWood]: ItemId.FineWood, [ItemId.CrystalWood]: ItemId.FineWood,
  [ItemId.Stone]: ItemId.FineStone, [ItemId.CopperOre]: ItemId.FineCrystal, [ItemId.IronOre]: ItemId.FineIron,
  [ItemId.RareOre]: ItemId.FineTitanium,
};

const NODES: ReadonlySet<TileObjectType> = new Set([
  TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree, TileObjectType.AlienGrass,
  TileObjectType.StoneWall, TileObjectType.CoalWall, TileObjectType.TinWall, TileObjectType.QuartzWall,
  TileObjectType.CopperOreWall, TileObjectType.IronOreWall, TileObjectType.RareOreWall, ...DIGGABLE,
]);
export const isGatherable = (object: TileObjectType): boolean => NODES.has(object) || isWildPlant(object);

export interface Yield { readonly id: ItemId; readonly count: number; /** 늘 나오지는 않는다. */ readonly chance?: number }

const BOSS_DROP: Record<BossKind, ItemId> = {
  charge: ItemId.ChargeHorn, queen: ItemId.QueenSac, storm: ItemId.StormFeather, colossus: ItemId.ColossusPlate, mother: ItemId.MotherCore,
};

/** 사체에서 나오는 것. */
export function carcassYields(kind: EnemyKind, leader = false, boss?: BossKind): Yield[] {
  if (boss) return [{ id: BOSS_DROP[boss], count: 1 }, { id: ItemId.Carapace, count: 3 }, { id: ItemId.BigBone, count: 2 }];
  if (leader) return [{ id: ItemId.BigBone, count: 2 }, { id: ItemId.Carapace, count: 2 }];
  if (kind === 'grazer') return [{ id: ItemId.Hide, count: 2 }, { id: ItemId.Meat, count: 2 }];
  if (kind === 'beast') return [{ id: ItemId.Claw, count: 2 }, { id: ItemId.Fang, count: 1, chance: 0.6 }, { id: ItemId.Hide, count: 1 }];
  if (kind === 'tank') return [{ id: ItemId.Carapace, count: 2 }, { id: ItemId.BigBone, count: 1 }, { id: ItemId.NestCrystal, count: 1, chance: 0.1 }];
  if (kind === 'spore') return [{ id: ItemId.Carapace, count: 1 }, { id: ItemId.VenomSac, count: 1 }];
  return [{ id: ItemId.Carapace, count: kind === 'burrower' ? 2 : 1 }, { id: ItemId.VenomSac, count: 1, chance: 0.25 }];
}

export const CARCASS_NAMES: Record<EnemyKind, string> = {
  charger: '돌격 벌레', burrower: '땅굴 벌레', attracted: '배회 벌레', flyer: '비행 벌레', tank: '중장갑 괴수', spore: '포자 괴수', grazer: '풀뜯이', beast: '갈퀴늑대',
};

export const carcassName = (c: Pick<Carcass, 'kind' | 'leader' | 'boss'>): string =>
  `${c.boss ? BOSS_NAMES[c.boss] : c.leader ? '공성 대장' : CARCASS_NAMES[c.kind]} 사체`;
