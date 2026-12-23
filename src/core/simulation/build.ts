import { ItemCategory, ItemId, getItemDefinition } from '../items/itemTypes';
import { TileObjectType } from '../world/types';
import { findRelic } from './relics';

/** 개편 2단계: 아래 목록에서 골라 땅을 누르면 바로 짓는다. 재료는 팀 창고에서 먼저 빠진다. */
export interface BuildingSpec {
  readonly id: string;
  readonly object: TileObjectType;
  readonly name: string;
  readonly icon: ItemId;
  readonly cost: readonly { readonly id: ItemId; readonly count: number }[];
  readonly desc: string;
}

/** 연결기와 코어가 설비를 잇는 거리(칸). */
export const CONNECT_RADIUS = 8;
/** 팀 창고의 자원 한 종류당 상한. */
export const STOCK_CAP = 500;
/** 코어를 켜면 창고에 들어 있는 재료. 채굴기·연결기·포탑을 바로 지을 만큼이다. */
export const STARTING_STOCK: readonly (readonly [ItemId, number])[] = [[ItemId.Wood, 60], [ItemId.Stone, 40]];

/** 두 번째부터 코어를 잃으면. */
export const CORE_LOSS = { STOCK: 0.8, WEAK_NIGHTS: 2, WEAK_SCALE: 0.6 } as const;
/** 손으로 고치는 속도: SECONDS마다 HP만큼. */
export const HAND_REPAIR = { SECONDS: 0.4, HP: 16 } as const;
/** 모두 쓰러졌을 때 시간이 흐르는 배수. */
export const FAST_FORWARD_STEPS = 12;
export const GREAT_BOSS_MULT = 1.6;

/** 자동 용광로: 창고의 원료 하나를 SECONDS마다 산물 하나로. */
export const SMELTING = { SECONDS: 4, RECIPES: [
  [ItemId.CopperOre, ItemId.CopperIngot], [ItemId.IronOre, ItemId.IronIngot],
  [ItemId.RareOre, ItemId.RareIngot], [ItemId.Quartz, ItemId.Glass],
] as readonly (readonly [ItemId, ItemId])[] } as const;
/** 자동 조립기: SECONDS마다 PARTS를 써서 기계 부품 하나. */
export const ASSEMBLY = { SECONDS: 10, PARTS: [{ id: ItemId.IronIngot, count: 2 }, { id: ItemId.CopperIngot, count: 1 }] } as const;

/** 끌어서 지을 수 있는 것. */
export const DRAG_BUILDINGS: ReadonlySet<string> = new Set(['connector', 'wood_wall', 'stone_wall', 'reinforced_wall', 'torch']);

/** from 다음 칸부터 to까지, 대각선 틈 없이 상하좌우로 잇는 칸들. */
export function tileLine(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let { x, y } = from;
  while (x !== to.x || y !== to.y) {
    if (Math.abs(to.x - x) >= Math.abs(to.y - y)) x += Math.sign(to.x - x);
    else y += Math.sign(to.y - y);
    out.push({ x, y });
  }
  return out;
}

const c = (id: ItemId, count: number) => ({ id, count });

export const BUILDINGS: readonly BuildingSpec[] = [
  { id: 'connector', object: TileObjectType.Relay, name: '연결기', icon: ItemId.RelayItem, cost: [c(ItemId.Wood, 5)], desc: `${CONNECT_RADIUS}칸 안의 설비를 코어와 이어요` },
  { id: 'miner', object: TileObjectType.AutoMiner, name: '채굴기', icon: ItemId.MinerItem, cost: [c(ItemId.Wood, 30), c(ItemId.Stone, 20)], desc: '광맥 위에 지으면 광석이 창고로 들어와요' },
  { id: 'turret', object: TileObjectType.Turret, name: '화살 포탑', icon: ItemId.TurretItem, cost: [c(ItemId.Wood, 20), c(ItemId.Stone, 10)], desc: '연결되면 알아서 쏴요' },
  { id: 'wood_wall', object: TileObjectType.WoodWall, name: '나무 벽', icon: ItemId.WoodWallItem, cost: [c(ItemId.Wood, 5)], desc: '적을 막아요' },
  { id: 'stone_wall', object: TileObjectType.StoneWallBuilt, name: '돌 벽', icon: ItemId.StoneWallItem, cost: [c(ItemId.Stone, 5)], desc: '더 튼튼한 벽' },
  { id: 'reinforced_wall', object: TileObjectType.ReinforcedWall, name: '강화 벽', icon: ItemId.ReinforcedWallItem, cost: [c(ItemId.Stone, 10), c(ItemId.IronIngot, 1)], desc: '가장 튼튼한 벽' },
  { id: 'torch', object: TileObjectType.Torch, name: '횃불', icon: ItemId.TorchItem, cost: [c(ItemId.Wood, 2)], desc: '밤을 밝혀요' },
  { id: 'chest', object: TileObjectType.Chest, name: '상자', icon: ItemId.ChestItem, cost: [c(ItemId.Wood, 10)], desc: '장비를 보관해요' },
  { id: 'furnace', object: TileObjectType.Furnace, name: '용광로', icon: ItemId.FurnaceItem, cost: [c(ItemId.Stone, 30)], desc: '이어 두면 창고의 광석을 알아서 구워요' },
  { id: 'assembler', object: TileObjectType.Assembler, name: '조립기', icon: ItemId.AssemblerItem, cost: [c(ItemId.Stone, 30), c(ItemId.IronIngot, 10)], desc: `이어 두면 ${ASSEMBLY.PARTS.map((p) => `${getItemDefinition(p.id).displayName} ${p.count}`).join('·')}로 기계 부품을 만들어요` },
  { id: 'planter', object: TileObjectType.Planter, name: '텃밭', icon: ItemId.PlanterItem, cost: [c(ItemId.Wood, 10), c(ItemId.Stone, 5)], desc: '씨앗을 심어요' },
];

export const findBuilding = (id: string): BuildingSpec | undefined => BUILDINGS.find((b) => b.id === id);
export const buildingFor = (object: TileObjectType): BuildingSpec | undefined => BUILDINGS.find((b) => b.object === object);

/** 가방에서 팀 창고로 넣는 물건. 재료만 넣고 장비는 남긴다. */
export function isStockItem(id: ItemId): boolean {
  return id !== ItemId.None && id !== ItemId.SporeMask && !findRelic(id) && getItemDefinition(id).category === ItemCategory.Resource;
}
