import { ItemCategory, ItemId, getItemDefinition } from '../items/itemTypes';
import { TileObjectType, type TileSize } from '../world/types';
import { findRelic } from './relics';
import { isToolGear } from './tools';

/** 개편 2단계: 아래 목록에서 골라 땅을 누르면 바로 짓는다. 재료는 팀 창고에서 먼저 빠진다. */
export interface BuildingSpec {
  /** 만들면 가방에 들어오는 아이템. */
  readonly item: ItemId;
  readonly id: string;
  readonly object: TileObjectType;
  readonly name: string;
  readonly icon: ItemId;
  readonly cost: readonly { readonly id: ItemId; readonly count: number }[];
  readonly desc: string;
  /** 같은 타일을 쓰는 다른 건물(포탑 종류, 탄약 공장). */
  readonly kind?: BuildingKind;
  /** 차지하는 칸. 없으면 1칸(1×1로 적으면 땅은 한 칸이고 그림만 큰 건물이다). 누른 칸이 맨 아랫줄 가운데다. */
  readonly size?: TileSize;
  /** 만드는 데 필요한 제작대 단계. 없으면 1(제작소). */
  readonly bench?: 2 | 3;
  /** 만드는 사람에게 필요한 건설 스탯 칸. 만든 것은 누구나 놓는다. */
  readonly need?: number;
  /** 만드는 사람에게 필요한 농사 해금. */
  readonly farm?: number;
  /** 만드는 데 드는 고대 칩. */
  readonly chips?: number;
  /** 목록 아이콘과 포신의 색. */
  readonly tint?: number;
}

/** 제작소 없이 가방 화면에서 바로 만드는 것. 로켓은 놓은 뒤 부품을 따로 조립한다. */
export const DIRECT_BUILDINGS: ReadonlySet<string> = new Set(['workshop']);
/** 제작소에서 하나를 만드는 데 걸리는 초. */
export const BUILD_SECONDS: Record<string, number> = { mortar: 60, discharge_coil: 40, laser: 120, shield: 120, gate: 3, spikes: 5, bog: 5, repair_tower: 40, watchtower: 40, electric_fence: 10, workshop_adv: 40, workshop_elite: 120, rocket: 120,
  connector: 3, armored_connector: 3, wood_wall: 3, stone_wall: 3, reinforced_wall: 3, torch: 3,
  chest: 10, miner: 15, gatherer: 15, turret: 15, planter: 15, mushroom_bed: 20, big_garden: 40,
  furnace: 40, ammo: 40, cannon: 40, lab: 40, assembler: 40,
  great_wall: 120, steam_turret: 120, frost: 120, flame: 120, sniper: 120, outpost: 120,
};
/** 팀이 한 번에 예약해 둘 수 있는 수. */
export const ORDER_CAP = 100;

/** 코어 등급이 올라야 열리는 것(기획서 전체 구조도). */
export const CORE_LEVEL_LOCKS: Record<string, number> = { cannon: 2, stone_wall: 2, ammo: 2, ammo_factory: 2, lab: 2, turret: 3, bog: 3 };
/** 연구 없이 시대만 되면 열리는 건물. */
export const ERA_LOCKS: Record<string, number> = { reinforced_wall: 2, watchtower: 2, electric_fence: 2, mortar: 3, discharge_coil: 3, laser: 4, shield: 4, workshop_adv: 2, workshop_elite: 4 };

/** 그 등급·시대에 새로 만들 수 있게 되는 것의 이름. 알림과 안내가 함께 읽는다. */
export const openedByCore = (level: number): string[] =>
  [...BUILDINGS.filter((b) => CORE_LEVEL_LOCKS[b.id] === level).map((b) => b.name), ];
export const openedByEra = (era: number): string[] =>
  BUILDINGS.filter((b) => ERA_LOCKS[b.id] === era || (b.id === 'rocket' && era === 5)).map((b) => b.name);

/** 방어 건물 값(초안). */
export const DEFENSE = {
  THROW_RANGE: 5, THROW_SECONDS: 2.8, THROW_DAMAGE: 26, THROW_SPLASH: 1.5,
  /** 증기 포탑: 뿜는 부채꼴의 폭과 밀치는 힘. */
  STEAM_ARC: 1.5, STEAM_PUSH: 9,
  SPIKE_DAMAGE: 6, SPIKE_SECONDS: 0.6, BOG_SPEED: 0.5,
  REPAIR_RADIUS: 5, REPAIR_HP: 4, REPAIR_SECONDS: 2,
  WATCH_RADIUS: 6, WATCH_RANGE: 2, WATCH_WARN: 30,
  MORTAR_MIN: 4, LASER_RAMP: 0.15, LASER_MAX: 4,
  SHIELD_RADIUS: 6, SHIELD_SECONDS: 8, SHIELD_COOLDOWN: 60,
} as const;
/** 연결기와 코어가 설비를 잇는 거리(칸). */
export const CONNECT_RADIUS = 8;
/** 연결기 한 줄이 받는 포탑 수. */
export const LINE_CAPACITY = 6;
/** 벽 속 연결기는 체력이 이만큼 배다. */
export const ARMORED_HP = 4;
/** 팀 창고의 자원 한 종류당 상한. */
export const STOCK_CAP = 500;
/** 코어를 켜면 창고에 들어 있는 재료. 제작소를 놓고 벽·채굴기·연결기를 만들 만큼이다. */
export const STARTING_STOCK: readonly (readonly [ItemId, number])[] = [[ItemId.Wood, 80], [ItemId.Stone, 100], [ItemId.CopperOre, 10]];

/** 두 번째부터 코어를 잃으면. */
export const CORE_LOSS = { STOCK: 0.8, WEAK_NIGHTS: 2, WEAK_SCALE: 0.6 } as const;
/** 손으로 고치는 속도: SECONDS마다 HP만큼. */
export const HAND_REPAIR = { SECONDS: 0.4, HP: 16 } as const;
/** 모두 쓰러졌을 때 시간이 흐르는 배수. */
export const FAST_FORWARD_STEPS = 12;
export const GREAT_BOSS_MULT = 1.6;

/** 자동 용광로: 창고의 원료 하나를 SECONDS마다 산물 하나로. */
export const SMELTING = { SECONDS: 4, RECIPES: [
  [ItemId.IronOre, ItemId.IronIngot],
  [ItemId.RareOre, ItemId.RareIngot], [ItemId.Quartz, ItemId.Glass],
] as readonly (readonly [ItemId, ItemId])[] } as const;
/** 자동 조립기: SECONDS마다 PARTS를 써서 기계 부품 하나. */
export const ASSEMBLY = { SECONDS: 10, PARTS: [{ id: ItemId.IronIngot, count: 2 }, { id: ItemId.CopperOre, count: 1 }] } as const;
/** 첨단 시대(4)부터 조립기는 기계 부품과 합금판 가운데 적은 쪽을 만든다. */
export const PLATE_ASSEMBLY = { ERA: 4, PARTS: [{ id: ItemId.IronIngot, count: 2 }, { id: ItemId.RareIngot, count: 1 }] } as const;

/** 끌어서 지을 수 있는 것. */
export const DRAG_BUILDINGS: ReadonlySet<string> = new Set(['connector', 'armored_connector', 'wood_wall', 'stone_wall', 'reinforced_wall', 'steel_wall', 'torch', 'spikes', 'bog', 'electric_fence']);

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
const size = (w: number, h: number): TileSize => ({ w, h });

export const BUILDINGS: readonly BuildingSpec[] = [
  { id: 'workshop', item: ItemId.WorkbenchItem, size: size(3, 2), object: TileObjectType.Workbench, name: '제작소', icon: ItemId.WorkbenchItem, cost: [c(ItemId.Wood, 20), c(ItemId.Stone, 20)], desc: '곁에서 C를 눌러 건물과 장비를 만들어요' },
  { id: 'workshop_adv', item: ItemId.AdvancedBenchItem, size: size(3, 3), kind: 'advanced', object: TileObjectType.Workbench, name: '고급 제작대', icon: ItemId.AdvancedBenchItem, cost: [c(ItemId.Stone, 40), c(ItemId.IronIngot, 10), c(ItemId.CopperOre, 10)], desc: '주괴로 더 좋은 건물과 장비를 만들어요. 제작소 일도 해요' },
  { id: 'workshop_elite', item: ItemId.EliteBenchItem, size: size(4, 3), kind: 'elite', bench: 2, chips: 1, object: TileObjectType.Workbench, name: '첨단 제작대', icon: ItemId.EliteBenchItem, cost: [c(ItemId.MechanicalPart, 20)], desc: '합금판으로 마지막 단계를 만들어요. 아래 제작대 일도 해요' },
  { id: 'connector', item: ItemId.RelayItem, object: TileObjectType.Relay, name: '연결기', icon: ItemId.RelayItem, cost: [c(ItemId.Wood, 5)], desc: `${CONNECT_RADIUS}칸 안의 설비를 코어와 이어요` },
  { id: 'armored_connector', item: ItemId.ArmoredConnectorItem, kind: 'armored', object: TileObjectType.Relay, name: '벽 속 연결기', icon: ItemId.ArmoredConnectorItem, tint: 0xb8b8c8, cost: [c(ItemId.Stone, 20), c(ItemId.IronIngot, 2)], desc: '벽처럼 단단한 연결기예요. 적이 지나는 길목에 좋아요' },
  { id: 'miner', item: ItemId.MinerItem, object: TileObjectType.AutoMiner, name: '채굴기', icon: ItemId.MinerItem, cost: [c(ItemId.Wood, 30), c(ItemId.Stone, 20)], desc: '이어진 일반 광맥 옆에서 Lv1 광석을 천천히 캐요' },
  { id: 'gatherer', item: ItemId.GathererItem, object: TileObjectType.Gatherer, name: '채집기', icon: ItemId.GathererItem, cost: [c(ItemId.Wood, 20)], desc: '연결기가 닿으면 2칸 안의 나무·바위에서 Lv1 목재·돌을 모아요' },
  { id: 'turret', item: ItemId.TurretItem, object: TileObjectType.Turret, name: '화살 포탑', icon: ItemId.TurretItem, cost: [c(ItemId.Wood, 20), c(ItemId.Stone, 10)], desc: '연결되면 알아서 쏴요. 좀비 새에 강해요' },
  { id: 'cannon', item: ItemId.CannonItem, size: size(2, 2), kind: 'cannon', object: TileObjectType.Turret, name: '대포', icon: ItemId.CannonItem, cost: [c(ItemId.Stone, 40), c(ItemId.CopperOre, 5)], desc: '범위 공격. 돌진 떼에 강하고 좀비 새엔 약해요' },
  { id: 'frost', bench: 2, item: ItemId.FrostTurretItem, kind: 'frost', object: TileObjectType.Turret, name: '냉각 포탑', icon: ItemId.FrostTurretItem, cost: [c(ItemId.Stone, 30), c(ItemId.Glass, 5)], desc: '적을 느리게 해요. 땅굴을 붙잡기 좋아요' },
  { id: 'flame', bench: 2, item: ItemId.FlameTurretItem, kind: 'flame', object: TileObjectType.Turret, name: '화염 포탑', icon: ItemId.FlameTurretItem, cost: [c(ItemId.Stone, 30), c(ItemId.Glass, 5)], desc: '짧은 거리에서 떼를 태워요' },
  { id: 'sniper', bench: 3, item: ItemId.SniperTurretItem, size: size(1, 1), kind: 'sniper', object: TileObjectType.Turret, name: '저격 포탑', icon: ItemId.SniperTurretItem, cost: [c(ItemId.Stone, 40), c(ItemId.MechanicalPart, 5), c(ItemId.AlloyPlate, 5)], desc: '멀리서 대장과 중장갑을 뚫어요' },
  { id: 'wood_wall', item: ItemId.WoodWallItem, object: TileObjectType.WoodWall, name: '나무 벽', icon: ItemId.WoodWallItem, cost: [c(ItemId.Wood, 5)], desc: '가장 싼 벽이에요. 놓은 뒤 우클릭하면 돌 벽으로 바꿀 수 있어요' },
  { id: 'stone_wall', item: ItemId.StoneWallItem, object: TileObjectType.StoneWallBuilt, name: '돌 벽', icon: ItemId.StoneWallItem, cost: [c(ItemId.Stone, 5)], desc: '나무 벽보다 튼튼해요. 놓은 뒤 강화 벽으로 바꿀 수 있어요' },
  { id: 'reinforced_wall', bench: 2, item: ItemId.ReinforcedWallItem, object: TileObjectType.ReinforcedWall, name: '강화 벽', icon: ItemId.ReinforcedWallItem, cost: [c(ItemId.Stone, 10), c(ItemId.IronIngot, 1)], desc: '철로 두른 벽이에요. 놓은 뒤 강철 벽으로 바꿀 수 있어요' },
  { id: 'steel_wall', bench: 2, need: 40, item: ItemId.SteelWallItem, object: TileObjectType.SteelWall, name: '강철 벽', icon: ItemId.SteelWallItem, cost: [c(ItemId.Stone, 10), c(ItemId.SteelPlate, 2)], desc: '강화 벽보다 훨씬 튼튼해요' },
  { id: 'great_wall', bench: 3, need: 60, item: ItemId.GreatWallItem, size: size(2, 2), object: TileObjectType.GreatWall, name: '거대 방벽', icon: ItemId.GreatWallItem, cost: [c(ItemId.Stone, 80), c(ItemId.SteelPlate, 6), c(ItemId.BlackIron, 4)], desc: '네 칸을 한 덩어리로 막는 가장 튼튼한 벽' },
  { id: 'gate', item: ItemId.GateItem, object: TileObjectType.Gate, name: '문', icon: ItemId.GateItem, cost: [c(ItemId.Wood, 15), c(ItemId.Stone, 5)], desc: '우리는 지나가고 적은 부수기 전엔 못 지나가요' },
  { id: 'spikes', item: ItemId.SpikeTrapItem, object: TileObjectType.SpikeTrap, name: '가시 함정', icon: ItemId.SpikeTrapItem, cost: [c(ItemId.Wood, 10), c(ItemId.Stone, 5)], desc: '밟은 적이 다쳐요. 좀비 새는 안 밟아요' },
  { id: 'bog', item: ItemId.StickyBogItem, object: TileObjectType.StickyBog, name: '끈끈이 늪', icon: ItemId.StickyBogItem, cost: [c(ItemId.Wood, 15), c(ItemId.CopperOre, 3)], desc: '밟은 적이 느려져요. 포탑 앞에 깔면 좋고, 좀비 새는 안 밟아요' },
  { id: 'stone_thrower', need: 35, item: ItemId.StoneThrowerItem, object: TileObjectType.StoneThrower, name: '투석 함정', icon: ItemId.StoneThrowerItem, cost: [c(ItemId.Wood, 30), c(ItemId.Stone, 40), c(ItemId.IronIngot, 5)], desc: `연결기 없이 ${DEFENSE.THROW_RANGE}칸 안의 떼에 돌을 던져요. 좀비 새에는 약해요` },
  { id: 'repair_tower', item: ItemId.RepairTowerItem, size: size(2, 2), object: TileObjectType.RepairTower, name: '수리 탑', icon: ItemId.RepairTowerItem, cost: [c(ItemId.Wood, 30), c(ItemId.Stone, 40), c(ItemId.CopperOre, 10)], desc: `이어 두면 ${DEFENSE.REPAIR_RADIUS}칸 안의 건물을 아주 천천히 고쳐요` },
  { id: 'watchtower', bench: 2, item: ItemId.WatchTowerItem, size: size(2, 2), object: TileObjectType.WatchTower, name: '감시탑', icon: ItemId.WatchTowerItem, cost: [c(ItemId.Wood, 40), c(ItemId.Stone, 40), c(ItemId.IronIngot, 5)], desc: `이어 두면 습격을 일찍 알리고 ${DEFENSE.WATCH_RADIUS}칸 안 포탑이 더 멀리 쏴요` },
  { id: 'electric_fence', bench: 2, item: ItemId.ElectricFenceItem, object: TileObjectType.ElectricFence, name: '전기 울타리', icon: ItemId.ElectricFenceItem, cost: [c(ItemId.Stone, 10), c(ItemId.IronIngot, 2)], desc: '이어 두면 닿은 적을 감전시키고 늦춰요' },
  { id: 'mortar', bench: 2, item: ItemId.MortarItem, size: size(3, 3), kind: 'mortar', tint: 0xd8a35c, object: TileObjectType.Turret, name: '박격포', icon: ItemId.MortarItem, cost: [c(ItemId.Stone, 60), c(ItemId.IronIngot, 15)], desc: `멀리 뭉친 적을 폭격해요. ${DEFENSE.MORTAR_MIN}칸 안은 못 쏴요` },
  { id: 'discharge_coil', bench: 2, item: ItemId.DischargeCoilItem, object: TileObjectType.DischargeCoil, name: '방전 코일', icon: ItemId.DischargeCoilItem, cost: [c(ItemId.Stone, 20), c(ItemId.IronIngot, 8)], desc: '이어 두면 둘레를 한꺼번에 감전시켜요. 곁의 팀원도 맞아요' },
  { id: 'steam_turret', bench: 2, need: 45, item: ItemId.SteamTurretItem, size: size(1, 2), kind: 'steam', object: TileObjectType.Turret, name: '증기 포탑', icon: ItemId.SteamTurretItem, cost: [c(ItemId.Stone, 50), c(ItemId.BlackIron, 6), c(ItemId.MechanicalPart, 5)], desc: '가까운 앞쪽을 한꺼번에 뿜어 밀쳐요. 중장갑도 뚫고 탄약을 안 먹어요' },
  { id: 'laser', bench: 3, item: ItemId.LaserItem, size: size(2, 3), kind: 'laser', tint: 0xff4ad0, object: TileObjectType.Turret, name: '레이저 포탑', icon: ItemId.LaserItem, cost: [c(ItemId.MechanicalPart, 15), c(ItemId.AlloyPlate, 5), c(ItemId.Glass, 10)], desc: '한 놈을 오래 지질수록 세져요. 보스에 강해요' },
  { id: 'shield', bench: 3, item: ItemId.ShieldTowerItem, size: size(3, 2), object: TileObjectType.ShieldTower, name: '보호막 발생기', icon: ItemId.ShieldTowerItem, cost: [c(ItemId.MechanicalPart, 20), c(ItemId.AlloyPlate, 10)], desc: `이어 두면 코어 둘레가 맞을 때 ${DEFENSE.SHIELD_SECONDS}초 동안 막아요` },
  { id: 'torch', item: ItemId.TorchItem, object: TileObjectType.Torch, name: '횃불', icon: ItemId.TorchItem, cost: [c(ItemId.Wood, 2)], desc: '밤과 지하를 밝혀요. 끌어서 여러 개 놓아요' },
  { id: 'chest', item: ItemId.ChestItem, object: TileObjectType.Chest, name: '상자', icon: ItemId.ChestItem, cost: [c(ItemId.Wood, 10)], desc: '팀 누구나 넣고 꺼내요. 팀 창고와는 따로라 손으로 옮겨요' },
  { id: 'furnace', item: ItemId.FurnaceItem, size: size(2, 2), object: TileObjectType.Furnace, name: '용광로', icon: ItemId.FurnaceItem, cost: [c(ItemId.Stone, 30)], desc: '이어 두면 창고의 광석을 알아서 구워요' },
  { id: 'assembler', bench: 2, item: ItemId.AssemblerItem, size: size(3, 2), object: TileObjectType.Assembler, name: '조립기', icon: ItemId.AssemblerItem, cost: [c(ItemId.Stone, 30), c(ItemId.IronIngot, 10)], desc: `이어 두면 ${ASSEMBLY.PARTS.map((p) => `${getItemDefinition(p.id).displayName} ${p.count}`).join('·')}로 기계 부품을 만들어요. 첨단 시대부터는 합금판도 만들어요` },
  { id: 'ammo', item: ItemId.AmmoDepot, size: size(2, 1), kind: 'magazine', object: TileObjectType.Assembler, name: '탄약고', icon: ItemId.AmmoDepot, cost: [c(ItemId.Wood, 10), c(ItemId.Stone, 20)], desc: '가방의 포탑 탄약을 넣어요. 연결된 포탑이 함께 써요' },
  { id: 'ammo_factory', item: ItemId.AmmoFactoryItem, size: size(2, 1), kind: 'ammo', object: TileObjectType.Assembler, name: '탄약 공장', icon: ItemId.AmmoFactoryItem, cost: [c(ItemId.Wood, 10), c(ItemId.Stone, 20)], desc: '팀 창고의 크리스탈로 같은 기지의 연결된 탄약고에 기본탄을 천천히 채워요' },
  { id: 'lab', item: ItemId.ResearchStationItem, size: size(2, 2), object: TileObjectType.ResearchStation, name: '연구소', icon: ItemId.ResearchStationItem, cost: [c(ItemId.Wood, 30), c(ItemId.Stone, 30)], desc: '이어 두면 자원을 넣어 새 건물을 연구해요' },
  { id: 'outpost', bench: 2, item: ItemId.OutpostItem, size: size(3, 3), object: TileObjectType.OutpostCore, name: '전초기지', icon: ItemId.OutpostItem, cost: [c(ItemId.Wood, 60), c(ItemId.Stone, 60), c(ItemId.IronIngot, 5)], desc: '먼 지역에 세우면 그곳의 광맥이 드러나고, 코어와 순간이동해요' },
  { id: 'rocket', bench: 3, item: ItemId.RocketPadItem, size: size(3, 3), object: TileObjectType.RocketPad, name: '탈출 로켓', icon: ItemId.RocketPadItem, cost: [c(ItemId.Stone, 100), c(ItemId.IronIngot, 40)], desc: '우주 시대에 지어요. 부품 다섯을 조립해 행성을 떠나요' },
  { id: 'planter', item: ItemId.PlanterItem, object: TileObjectType.Planter, name: '텃밭', icon: ItemId.PlanterItem, cost: [c(ItemId.Wood, 10), c(ItemId.Stone, 5)], desc: '이어 두면 작물이 저절로 창고에 쌓여요. 해가 지면 팀이 밤참을 먹어요' },
  { id: 'mushroom_bed', farm: 10, item: ItemId.MushroomBedItem, object: TileObjectType.MushroomBed, name: '버섯밭', icon: ItemId.MushroomBedItem, cost: [c(ItemId.Wood, 25), c(ItemId.Stone, 10)], desc: '버섯만 키워요. 텃밭보다 빨리, 두 배로 거둬요. 연결기가 닿아야 해요' },
  { id: 'big_garden', farm: 45, item: ItemId.BigGardenItem, size: size(2, 2), object: TileObjectType.BigGarden, name: '큰 텃밭', icon: ItemId.BigGardenItem, cost: [c(ItemId.Wood, 60), c(ItemId.Stone, 40), c(ItemId.IronIngot, 5)], desc: '한 번에 텃밭 네 칸만큼 거둬요. 연결기가 닿아야 해요' },
];

/** 손에 든 것이 건물이면 그 건물. */
export const buildingForItem = (item: ItemId): BuildingSpec | undefined => BUILDINGS.find((b) => b.item === item);
export const findBuilding = (id: string): BuildingSpec | undefined => BUILDINGS.find((b) => b.id === id);
export const buildingFor = (object: TileObjectType, kind?: BuildingKind): BuildingSpec | undefined => BUILDINGS.find((b) => b.object === object && b.kind === kind);

export type BuildingKind = 'cannon' | 'frost' | 'flame' | 'sniper' | 'mortar' | 'laser' | 'steam' | 'ammo' | 'magazine' | 'armored' | 'advanced' | 'elite';
/** 제작대 단계별 이름. 위 단계는 아래 단계 것도 만든다. */
export const BENCH_NAMES = ['', '제작소', '고급 제작대', '첨단 제작대'] as const;
export type TurretKind = 'cannon' | 'frost' | 'flame' | 'sniper' | 'mortar' | 'laser' | 'steam';
export type AmmoKind = 'pierce' | 'flame' | 'frost';
/** 건물 하나의 종류와 등급(없으면 1). */
export interface BuildingMod { kind?: BuildingKind; level?: number; rounds?: Partial<Record<RoundKind, number>>; /** 포탑 특화(건설 55). */ special?: TurretSpecial }
export type TurretSpecial = 'rapid' | 'power' | 'reach';
/** 포탑 특화: 하나만 고르고, 값을 다시 내면 바꾼다. 값은 초안이다. */
export const TURRET_SPECIALS: Record<TurretSpecial, { readonly name: string; readonly desc: string; readonly pace?: number; readonly damage?: number; readonly range?: number }> = {
  rapid: { name: '연사', desc: '쏘는 간격 −25%', pace: 0.75 },
  power: { name: '강타', desc: '피해 +35%', damage: 1.35 },
  reach: { name: '장거리', desc: '사거리 +30%', range: 1.3 },
};
export const isSpecial = (id: unknown): id is TurretSpecial => typeof id === 'string' && Object.keys(TURRET_SPECIALS).includes(id);
export const SPECIAL_COST: BuildingSpec['cost'] = [c(ItemId.MechanicalPart, 6), c(ItemId.FrostIron, 2)];

export interface TurretStats {
  readonly damage: number; readonly interval: number; readonly range: number;
  readonly splash?: number; readonly burn?: number; readonly chill?: number;
  readonly armorPierce?: boolean; readonly flyerMult?: number; readonly color: string;
}
/** 화살 포탑(kind 없음)이 기준이다. 덜 듣는 적에게도 피해는 들어간다. */
export const TURRET_STATS: Record<'arrow' | TurretKind, TurretStats> = {
  arrow: { damage: 18, interval: 0.65, range: 7.5, color: '#ffe37a' },
  cannon: { damage: 30, interval: 1.8, range: 6.5, splash: 1.6, flyerMult: 0.35, color: '#ffb066' },
  frost: { damage: 6, interval: 0.8, range: 6, chill: 2, color: '#8fe0ff' },
  flame: { damage: 5, interval: 0.35, range: 4.5, burn: 3, splash: 0.9, color: '#ff6a4a' },
  sniper: { damage: 130, interval: 3, range: 13, armorPierce: true, color: '#d3b0ff' },
  mortar: { damage: 60, interval: 3.5, range: 12, splash: 2.2, flyerMult: 0.35, color: '#e8b878' },
  steam: { damage: 16, interval: 0.9, range: 4.2, armorPierce: true, chill: 0.8, color: '#e8f4f6' },
  laser: { damage: 7, interval: 0.2, range: 7, armorPierce: true, color: '#ff5ad8' },
};

/** 코어 등급마다 올릴 수 있는 최고 단계. */
export const MAX_LEVEL: Record<1 | 2 | 3, number> = { 1: 2, 2: 3, 3: 5 };
/** 한 단계마다 포탑 피해·설비 속도가 이만큼 는다. */
export const LEVEL_BONUS = 0.25;
export const levelScale = (level = 1): number => 1 + LEVEL_BONUS * (level - 1);
/**
 * 제작대의 레벨(2026-12-30 사용자 결정, 듀랑고처럼). 레벨 하나가 재료 레벨 둘을 맡는다. 값은 초안이다.
 * 고급·첨단 제작대는 처음부터 높고, 다음 레벨의 값은 어느 제작대나 같다.
 */
export const BENCH = { PER_LEVEL: 2, FROM: { advanced: 3, elite: 4 } as Partial<Record<string, number>> } as const;
const BENCH_COSTS: Record<number, BuildingSpec['cost']> = {
  1: [c(ItemId.Wood, 40), c(ItemId.Stone, 40)],
  2: [c(ItemId.Stone, 60), c(ItemId.IronOre, 20)],
  3: [c(ItemId.IronIngot, 30), c(ItemId.MechanicalPart, 5)],
  4: [c(ItemId.SteelPlate, 8), c(ItemId.MechanicalPart, 15)],
};
/** 건물의 지금 단계. 제작대는 종류마다 시작이 다르다. */
export const buildingLevel = (object: TileObjectType, mod: BuildingMod = {}): number =>
  Math.max(mod.level ?? 1, (object === TileObjectType.Workbench && BENCH.FROM[mod.kind ?? '']) || 1);
/** 그 레벨의 제작대가 다룰 수 있는 가장 높은 재료 레벨. */
export const benchCap = (level: number): number => level * BENCH.PER_LEVEL;
/** 벽은 다음 벽으로 바뀐다. */
export const WALL_UPGRADES: Partial<Record<TileObjectType, TileObjectType>> = {
  [TileObjectType.WoodWall]: TileObjectType.StoneWallBuilt,
  [TileObjectType.StoneWallBuilt]: TileObjectType.ReinforcedWall,
  [TileObjectType.ReinforcedWall]: TileObjectType.SteelWall,
};
const LEVELED: ReadonlySet<TileObjectType> = new Set([TileObjectType.Turret, TileObjectType.AutoMiner, TileObjectType.Gatherer, TileObjectType.Furnace, TileObjectType.Assembler]);
/** 다음 단계의 값. 올릴 수 없으면 null. */
export function upgradeCost(object: TileObjectType, mod: BuildingMod = {}): BuildingSpec['cost'] | null {
  const wall = WALL_UPGRADES[object];
  if (wall !== undefined) return buildingFor(wall)!.cost;
  const spec = buildingFor(object, mod.kind);
  const level = buildingLevel(object, mod);
  if (object === TileObjectType.Workbench) return BENCH_COSTS[level] ?? null;
  return spec && mod.kind !== 'magazine' && LEVELED.has(object) && level < MAX_LEVEL[3] ? spec.cost.map((x) => ({ id: x.id, count: x.count * level })) : null;
}

export const AMMO = { SHOTS: 20, CAP: 500, DRY_DAMAGE: .4, PIERCE_DAMAGE: 1.25, BURN: 2, CHILL: 1.5 } as const;
export const AMMO_FACTORY = { SECONDS: 20, SHOTS: 5, MATERIAL: ItemId.CopperOre } as const;
export const ROUND_ITEMS = { pierce: ItemId.PierceRounds, flame: ItemId.FlameRounds, frost: ItemId.FrostRounds, basic: ItemId.TurretRounds } as const;
export type RoundKind = keyof typeof ROUND_ITEMS;
export const ROUND_KINDS = Object.keys(ROUND_ITEMS) as RoundKind[];
export const roundCount = (mod: BuildingMod | undefined): number => ROUND_KINDS.reduce((sum, kind) => sum + (mod?.rounds?.[kind] ?? 0), 0);
/** 갑옷: 받는 피해 비율과 핵 갑옷이 버틸 때 남는 체력 비율. */
export const ARMOR = { HIDE: 0.88, IRON: 0.75, CORE: 0.65, COAT: 0.7, SAVE_HP: 0.3 } as const;
export const AMMO_NAMES: Record<AmmoKind, string> = { pierce: '관통탄', flame: '화염탄', frost: '냉기탄' };

/** 가방에서 팀 창고로 넣는 물건. 재료만 넣고 장비는 남긴다. */
export function isStockItem(id: ItemId): boolean {
  return id !== ItemId.None && id !== ItemId.SporeMask && !findRelic(id) && !isToolGear(id) && getItemDefinition(id).category === ItemCategory.Resource;
}
