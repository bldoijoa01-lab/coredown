/**
 * 채집과 사냥: 우클릭하면 얻는 재료가 육각형 칸으로 펼쳐지고, 누른 만큼 예약되어 하나씩 캔다.
 * 좋은 재료는 따로 누르지 않고, 하나 캘 때마다 확률로 나온다. 값은 초안이다.
 */
import { ItemId, ToolKind, ToolTier } from '../items/itemTypes';
import { BOSS_NAMES, type BossKind } from './bosses';
import type { TileCoord } from '../world/coords';
import { TileObjectType, isWildPlant } from '../world/types';
import type { EnemyKind, HuntHow } from './entities';
import { ANIMALS, BIG_BEASTS } from './wildlife';
import { DIGGABLE } from './mountain';
import { GATHER_FX } from './skills';

export const GATHER = {
  /** 하나를 캐는 기본 시간. 처음 도구나 맨손일 때이고, 좋은 도구와 스킬이 줄인다. */
  UNIT_SECONDS: 2,
  /** 하나를 캐는 가장 짧은 시간. */
  UNIT_MIN: 1,
  /** 나무·바위 하나에서 맨손으로 줍는 나뭇가지·잔돌. */
  SCRAP: 3,
  /** 부스러기를 다 주웠을 때의 채집 경험 배율. */
  SCRAP_XP: 0.3,
  /** 하나를 다 캤을 때 좋은 재료가 나올 확률. */
  FINE_CHANCE: 0.2,
  CARCASS_LIFE: 180,
  CARCASS_MAX: 40,
  /** 한 번에 예약해 둘 수 있는 수. */
  QUEUE_MAX: 30,
  /** 이만큼 움직이면 그만둔다. */
  MOVE_CANCEL: 0.6,
  REACH: 2.6,
} as const;

/** 재료마다 이미 챙긴 수. 좋은 재료는 나왔으면 1이다. */
export type GotCount = Partial<Record<ItemId, number>>;

/** 사람이 잡은 적이 남긴 것. 저장하지 않는다. */
export interface Carcass {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly leader?: boolean;
  readonly boss?: BossKind;
  readonly how?: HuntHow;
  readonly rare?: boolean;
  /** 나오는 재료의 레벨. */
  readonly lv?: number;
  /** 재료마다 이미 챙긴 수. */
  got?: GotCount;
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
  /** 누른 칸의 재료. null이면 고르기를 기다린다. */
  pick: ItemId | null;
  /** 이어서 캘 것. 하나에 한 칸이고 앞에서부터 캔다(지금 캐는 `pick`은 빠져 있다). */
  queue: readonly ItemId[];
  got: GotCount;
  /** 전부 캐는 데 걸리는 시간. */
  base: number;
  left: number;
  total: number;
  x: number;
  y: number;
  hp: number;
}

/** 재료가 타고난 특성. 무기를 만들 때 그대로 물려받는다. */
export const TRAITS: Partial<Record<ItemId, string>> = {
  [ItemId.Twig]: '가벼움', [ItemId.Pebble]: '묵직함', [ItemId.Wood]: '가벼움', [ItemId.GlowWood]: '회복', [ItemId.CrystalWood]: '전기', [ItemId.Stone]: '묵직함', [ItemId.CopperOre]: '뜨거움', [ItemId.IronOre]: '단단함',
  [ItemId.RareOre]: '예리함', [ItemId.Crystal]: '전기', [ItemId.NestCrystal]: '흡혈',
  [ItemId.Carapace]: '방어', [ItemId.VenomSac]: '독',
  [ItemId.Hide]: '질김', [ItemId.Meat]: '회복', [ItemId.BlackIron]: '아주 예리함', [ItemId.DarkHide]: '흡혈', [ItemId.BlackPlate]: '아주 예리함', [ItemId.HeartStone]: '전설의 단단함', [ItemId.MagmaHide]: '아주 질김', [ItemId.FrostIron]: '아주 날카로움', [ItemId.FrostHide]: '방어', [ItemId.Tusk]: '날카로움', [ItemId.Claw]: '날카로움', [ItemId.Fang]: '날카로움',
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
  TileObjectType.CopperOreWall, TileObjectType.IronOreWall, TileObjectType.RareOreWall, TileObjectType.BlackIronWall, TileObjectType.FrostIronWall, TileObjectType.HeartStoneWall,
  TileObjectType.RichCrystalWall, TileObjectType.RichIronWall, TileObjectType.RichTitaniumWall, ...DIGGABLE,
]);
export const isGatherable = (object: TileObjectType): boolean => NODES.has(object) || isWildPlant(object);

export interface Yield {
  readonly id: ItemId;
  readonly count: number;
  /** 늘 나오지는 않는다. */
  readonly chance?: number;
  /** 캐는 데 맞는 도구. 없으면 누구나 줍는다. */
  readonly tool?: ToolKind;
  /** 도구가 이 등급은 되어야 한다. */
  readonly tier?: ToolTier;
  /** 맨손으로도 된다. 도구가 있으면 더 높은 레벨로 나온다. */
  readonly bare?: boolean;
  /** 맨손으로 줍는 부스러기. 나머지를 다 캐면 함께 사라진다. */
  readonly scrap?: boolean;
}

/** 도구마다 캐는 것이 다르다(2026-12-24 사용자 결정). */
export const TOOL_NAMES: Partial<Record<ToolKind, string>> = { [ToolKind.Axe]: '벌목 도끼', [ToolKind.Pickaxe]: '곡괭이', [ToolKind.Shovel]: '삽', [ToolKind.Knife]: '칼' };
export const toolLabel = (y: Pick<Yield, 'tool' | 'tier'>): string => `${(y.tier ?? 0) >= ToolTier.Iron ? '쇠날 ' : ''}${TOOL_NAMES[y.tool!] ?? '도구'}`;
const TREES: ReadonlySet<TileObjectType> = new Set([TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree]);
/** 그 자연물에 맞는 도구. */
export const toolOf = (object: TileObjectType): ToolKind =>
  isWildPlant(object) ? ToolKind.None : TREES.has(object) ? ToolKind.Axe : object === TileObjectType.AlienGrass ? ToolKind.Shovel : ToolKind.Pickaxe;

/** 땅의 것에 필요한 도구를 적고, 맨손으로 줍는 부스러기를 더한다. */
export function tileTools(object: TileObjectType, tier: ToolTier, items: readonly Yield[]): Yield[] {
  const tool = toolOf(object);
  if (tool === ToolKind.None) return [...items];
  const out = items.map((y): Yield => ({ ...y, tool, ...(tool === ToolKind.Shovel ? { bare: true } : { tier }) }));
  const scrap = TREES.has(object) ? ItemId.Twig : object === TileObjectType.StoneWall ? ItemId.Pebble : null;
  if (scrap !== null) out.push({ id: scrap, count: GATHER.SCRAP, tool, bare: true, scrap: true });
  return out;
}
/** 사체는 칼로 발라낸다. 고기만 맨손으로 뜯는다. */
export const bodyTools = (items: readonly Yield[]): Yield[] => items.map((y) => ({ ...y, tool: ToolKind.Knife, ...(y.id === ItemId.Meat ? { bare: true } : {}) }));

/** 캐서 나오는 것과, 캐다가 가끔 나오는 것. */
export const sureOf = (items: readonly Yield[]): Yield[] => items.filter((y) => y.chance === undefined);
export const findsOf = (items: readonly Yield[]): Yield[] => items.filter((y) => y.chance !== undefined);
/** 채집 창에서 고르기: 하나 더, 그 재료를 있는 만큼, 하나 빼기. */
export type GatherPick = 'one' | 'all' | 'drop';
/** 그 재료를 몇 개 캐기로 했는가. 지금 캐는 것도 센다. */
export const plannedOf = (g: Pick<GatherState, 'pick' | 'queue'>, id: ItemId): number => Number(g.pick === id) + g.queue.filter((o) => o === id).length;
export const unitCount = (items: readonly Yield[]): number => sureOf(items).reduce((sum, y) => sum + (y.scrap ? 0 : y.count), 0);
export const leftOf = (y: Yield, got: GotCount): number => Math.max(0, y.count - (got[y.id] ?? 0));
/** 나뭇가지·잔돌을 빼고 다 캤는가. */
export const emptied = (items: readonly Yield[], got: GotCount): boolean => !sureOf(items).some((y) => !y.scrap && leftOf(y, got) > 0);
/** 도구가 하나를 캐는 시간에 곱하는 값. 처음 도구의 힘이 1이다. */
export const toolHaste = (starter: number, power: number, pace: number): number => Math.max(0.5, Math.min(1.5, (starter / Math.max(1, power)) * pace));
/** 하나를 캐는 시간. */
export const unitSeconds = (base: number): number => Math.max(GATHER.UNIT_MIN, Math.round(base * 100) / 100);
/** 하나를 캘 때마다의 확률. 끝까지 캐면 한 번이라도 나올 확률이 `chance`가 된다. */
export const unitChance = (chance: number, units: number): number => 1 - (1 - Math.min(1, chance)) ** (1 / Math.max(1, units));

const BOSS_DROP: Record<BossKind, ItemId> = {
  charge: ItemId.ChargeHorn, queen: ItemId.QueenSac, storm: ItemId.StormFeather, colossus: ItemId.ColossusPlate, mother: ItemId.MotherCore,
};

export const HOW_NAMES: Record<HuntHow, string> = { melee: '베어 잡음', shot: '쏘아 잡음', blast: '터뜨려 잡음' };

/**
 * 사체에서 나오는 것. 베어 잡으면 첫 재료(가죽·껍질)가 온전해 하나 더,
 * 쏘아 잡으면 가끔 나오는 것이 꼭 나오고, 터뜨리면 첫 재료가 상해 하나 덜 나온다.
 * 희귀 개체는 두 배에 좋은 재료를 더 준다. 보스는 늘 같다.
 */
export function carcassYields(kind: EnemyKind, leader = false, boss?: BossKind, how?: HuntHow, rare = false): Yield[] {
  const base = baseYields(kind, leader, boss);
  if (boss) return base;
  const out = base.map((y, i): Yield => {
    const count = i === 0 && how === 'melee' ? y.count + 1 : i === 0 && how === 'blast' ? Math.max(1, y.count - 1) : y.count;
    return { id: y.id, count: rare ? count * 2 : count, ...(y.chance !== undefined && how !== 'shot' && !rare ? { chance: y.chance } : {}) };
  });
  if (rare) out.push({ id: kind === 'grazer' ? ItemId.FineWood : kind === 'rockback' ? ItemId.FineIron : ItemId.FineCrystal, count: 2 }, { id: ItemId.BigBone, count: 1 });
  return out;
}

const BOSS_PARTS: ReadonlySet<ItemId> = new Set(Object.values(BOSS_DROP));
const FINE_ORES: ReadonlySet<ItemId> = new Set([ItemId.FineStone, ItemId.FineCrystal, ItemId.FineIron, ItemId.FineTitanium]);

/** 채집 스탯에서 열린 것을 얹는다. 가끔 나오는 것과 보스 부위는 두 배가 되지 않는다. */
export function perkYields(items: readonly Yield[], open: number | ((at: number) => boolean), body?: Pick<Carcass, 'kind' | 'leader' | 'boss'>): Yield[] {
  const fx = GATHER_FX, has = typeof open === 'number' ? (at: number): boolean => open >= at : open;
  const out = items.map((y): Yield => {
    if (y.chance !== undefined) {
      if (y.id === ItemId.Fang && has(fx.CLAW_AT)) return { id: y.id, count: y.count };
      const more = (FINE_ORES.has(y.id) && has(fx.ORE_AT) ? fx.ORE : 0) + (body && y.id === ItemId.NestCrystal && has(fx.RARE_AT) ? fx.RARE : 0);
      return more ? { ...y, chance: Math.min(1, y.chance + more) } : y;
    }
    if (BOSS_PARTS.has(y.id)) return has(fx.BOSS_AT) ? { ...y, count: y.count + 1 } : y;
    const extra = body && (((y.id === ItemId.Hide || y.id === ItemId.FireHide || y.id === ItemId.DarkHide || y.id === ItemId.FrostHide || y.id === ItemId.MagmaHide) && has(fx.HIDE_AT)) || (y.id === ItemId.Claw && has(fx.CLAW_AT))) ? 1 : 0;
    const big = body && !body.boss && BIG_BEASTS.has(body.kind) && has(fx.BIG_AT) ? 1 : 0;
    // 쏘아 잡아 꼭 나오게 된 괴수 핵도 두 배로 늘리지 않는다.
    return { ...y, count: (y.count + extra + big) * (has(fx.DOUBLE_AT) && y.id !== ItemId.NestCrystal ? 2 : 1) };
  });
  if (body?.leader && !body.boss && has(fx.RARE_AT)) out.push({ id: ItemId.NestCrystal, count: 1, chance: fx.RARE });
  return out;
}

function baseYields(kind: EnemyKind, leader: boolean, boss?: BossKind): Yield[] {
  if (boss) return [{ id: BOSS_DROP[boss], count: 1 }, { id: ItemId.Carapace, count: 3 }, { id: ItemId.BigBone, count: 2 }];
  if (leader) return [{ id: ItemId.BigBone, count: 2 }, { id: ItemId.Carapace, count: 2 }];
  if (kind === 'grazer') return [{ id: ItemId.Hide, count: 2 }, { id: ItemId.Meat, count: 2 }];
  if (kind === 'beast') return [{ id: ItemId.Claw, count: 2 }, { id: ItemId.Fang, count: 1, chance: 0.6 }, { id: ItemId.Hide, count: 1 }];
  if (kind === 'rockback') return [{ id: ItemId.Carapace, count: 2 }, { id: ItemId.BigBone, count: 1 }];
  if (kind === 'spitter') return [{ id: ItemId.VenomSac, count: 1 }, { id: ItemId.Hide, count: 1 }];
  if (kind === 'firemane') return [{ id: ItemId.FireHide, count: 2 }, { id: ItemId.Fang, count: 1, chance: 0.3 }];
  if (kind === 'cavebear') return [{ id: ItemId.DarkHide, count: 2 }, { id: ItemId.BigBone, count: 1 }, { id: ItemId.Meat, count: 3 }];
  if (kind === 'frosthorn') return [{ id: ItemId.FrostHide, count: 2 }, { id: ItemId.Tusk, count: 1 }, { id: ItemId.BigBone, count: 2 }, { id: ItemId.Meat, count: 2 }];
  if (kind === 'magmaw') return [{ id: ItemId.MagmaHide, count: 2 }, { id: ItemId.Fang, count: 2 }, { id: ItemId.BigBone, count: 1 }];
  if (kind === 'tank') return [{ id: ItemId.Carapace, count: 2 }, { id: ItemId.BigBone, count: 1 }, { id: ItemId.NestCrystal, count: 1, chance: 0.1 }];
  if (kind === 'spore') return [{ id: ItemId.Carapace, count: 1 }, { id: ItemId.VenomSac, count: 1 }];
  return [{ id: ItemId.Carapace, count: kind === 'burrower' ? 2 : 1 }, { id: ItemId.VenomSac, count: 1, chance: 0.25 }];
}

export const CARCASS_NAMES: Record<EnemyKind, string> = {
  charger: '돌격 벌레', burrower: '땅굴 벌레', attracted: '배회 벌레', flyer: '비행 벌레', tank: '중장갑 괴수', spore: '포자 괴수', grazer: ANIMALS.grazer.name, beast: ANIMALS.beast.name, rockback: ANIMALS.rockback.name, spitter: ANIMALS.spitter.name, firemane: ANIMALS.firemane.name, cavebear: ANIMALS.cavebear.name, frosthorn: ANIMALS.frosthorn.name, magmaw: ANIMALS.magmaw.name,
};

export const carcassName = (c: Pick<Carcass, 'kind' | 'leader' | 'boss' | 'how' | 'rare'>): string =>
  `${c.rare ? '빛나는 ' : ''}${c.boss ? BOSS_NAMES[c.boss] : c.leader ? '공성 대장' : CARCASS_NAMES[c.kind]} 사체${c.how && !c.boss ? ` (${HOW_NAMES[c.how]})` : ''}`;
