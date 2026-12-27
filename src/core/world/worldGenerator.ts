import { CABIN, cabinPart } from './cabin';
import { BALANCE } from '../config/balance';
import { ItemId, ToolTier } from '../items/itemTypes';
import { CHUNK_SIZE, type ChunkCoord } from './coords';
import {
  BiomeType,
  GroundType,
  TileObjectType,
  type TileData,
  type TileObjectDefinition,
} from './types';
import { WorldChunk } from './worldChunk';

function facility(type: TileObjectType, displayName: string, maxHp: number, refundItem = ItemId.None): TileObjectDefinition {
  return { type, displayName, maxHp, requiredToolTier: ToolTier.Hand, primaryDrop: ItemId.None, primaryDropCount: 0,
    secondaryDrop: ItemId.None, secondaryDropCount: 0, isPlayerBuilt: refundItem !== ItemId.None, refundItem, regrowSeconds: 0 };
}

/** 캐면 없어지는 광석 덩어리. */
function lump(type: TileObjectType, displayName: string, maxHp: number, requiredToolTier: ToolTier, primaryDrop: ItemId, primaryDropCount: number): TileObjectDefinition {
  return {
    type, displayName, maxHp, requiredToolTier, primaryDrop, primaryDropCount, secondaryDrop: ItemId.Stone, secondaryDropCount: 1,
    isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 0,
  };
}

function wildPlant(type: TileObjectType, displayName: string, primaryDrop: ItemId, count: number, secondaryDrop = ItemId.None): TileObjectDefinition {
  return { type, displayName, maxHp: 12, requiredToolTier: ToolTier.Hand, primaryDrop, primaryDropCount: count,
    secondaryDrop, secondaryDropCount: secondaryDrop === ItemId.None ? 0 : 1, isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 240 };
}

const OBJECT_DEFINITIONS: Record<TileObjectType, TileObjectDefinition> = {
  [TileObjectType.HangarFrame]: facility(TileObjectType.HangarFrame, '드론 격납고 자리', 0),
  [TileObjectType.DroneHangar]: facility(TileObjectType.DroneHangar, '드론 격납고', 0),
  [TileObjectType.AntennaFrame]: facility(TileObjectType.AntennaFrame, '통신 안테나 자리', 0),
  [TileObjectType.Antenna]: facility(TileObjectType.Antenna, '통신 안테나', 0),
  [TileObjectType.GreenhouseWall]: facility(TileObjectType.GreenhouseWall, '온실 유리벽', 0),
  [TileObjectType.Vine]: { ...wildPlant(TileObjectType.Vine, '폭주한 덩굴', ItemId.Fiber, 2), maxHp: 30, regrowSeconds: 0 },
  [TileObjectType.GreenhouseFrame]: facility(TileObjectType.GreenhouseFrame, '온실 자리', 0),
  [TileObjectType.Greenhouse]: facility(TileObjectType.Greenhouse, '온실', 0),
  [TileObjectType.GrowTray]: facility(TileObjectType.GrowTray, '온실 재배판', 60, ItemId.GrowTrayItem),
  [TileObjectType.CookTable]: facility(TileObjectType.CookTable, '조리대', 90, ItemId.CookTableItem),
  [TileObjectType.HeartyPot]: facility(TileObjectType.HeartyPot, '든든 냄비', 40, ItemId.PotItem),
  [TileObjectType.Planter]: facility(TileObjectType.Planter, '텃밭', 60, ItemId.PlanterItem),
  [TileObjectType.MushroomBed]: facility(TileObjectType.MushroomBed, '버섯밭', 60, ItemId.MushroomBedItem),
  [TileObjectType.BigGarden]: facility(TileObjectType.BigGarden, '큰 텃밭', 120, ItemId.BigGardenItem),
  [TileObjectType.WildBerry]: wildPlant(TileObjectType.WildBerry, '야생 열매 덤불', ItemId.Berry, 2),
  [TileObjectType.WildGrain]: wildPlant(TileObjectType.WildGrain, '야생 곡물', ItemId.Grain, 1, ItemId.GrainSeed),
  [TileObjectType.WildMushroom]: wildPlant(TileObjectType.WildMushroom, '야생 발광 버섯', ItemId.Mushroom, 1, ItemId.Spore),
  [TileObjectType.PowerSwitch]: facility(TileObjectType.PowerSwitch, '전력 스위치', 80, ItemId.PowerSwitchItem),
  [TileObjectType.Gate]: facility(TileObjectType.Gate, '문', 120, ItemId.GateItem),
  [TileObjectType.SpikeTrap]: facility(TileObjectType.SpikeTrap, '가시 함정', 40, ItemId.SpikeTrapItem),
  [TileObjectType.StickyBog]: facility(TileObjectType.StickyBog, '끈끈이 늪', 30, ItemId.StickyBogItem),
  [TileObjectType.StoneThrower]: facility(TileObjectType.StoneThrower, '투석 함정', 90, ItemId.StoneThrowerItem),
  [TileObjectType.SteelWall]: facility(TileObjectType.SteelWall, '강철 벽', BALANCE.STEEL_WALL_MAX_HP, ItemId.SteelWallItem),
  [TileObjectType.CabinWall]: facility(TileObjectType.CabinWall, '객실 벽', 0),
  [TileObjectType.CabinLocker]: facility(TileObjectType.CabinLocker, '장비함', 0),
  [TileObjectType.CabinSeat]: facility(TileObjectType.CabinSeat, '객실 의자', 0),
  [TileObjectType.CabinDoor]: facility(TileObjectType.CabinDoor, '객실 문', 0),
  [TileObjectType.CabinThing]: facility(TileObjectType.CabinThing, '구조선', 0),
  [TileObjectType.CabinProp]: facility(TileObjectType.CabinProp, '구조선 살림', 0),
  [TileObjectType.CabinWreck]: facility(TileObjectType.CabinWreck, '부서진 객실', 0),
  [TileObjectType.DeepShaft]: facility(TileObjectType.DeepShaft, '깊은 갱도', 1),
  [TileObjectType.BlackIronWall]: {
    type: TileObjectType.BlackIronWall, displayName: '흑철 광맥', maxHp: 170, requiredToolTier: ToolTier.Iron, primaryDrop: ItemId.BlackIron, primaryDropCount: 3,
    secondaryDrop: ItemId.None, secondaryDropCount: 0, isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 3600,
  },
  [TileObjectType.FrostIronWall]: {
    type: TileObjectType.FrostIronWall, displayName: '심층 광맥', maxHp: 210, requiredToolTier: ToolTier.Iron, primaryDrop: ItemId.FrostIron, primaryDropCount: 3,
    secondaryDrop: ItemId.None, secondaryDropCount: 0, isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 3600,
  },
  [TileObjectType.HeartStoneWall]: {
    type: TileObjectType.HeartStoneWall, displayName: '심장석 광맥', maxHp: 260, requiredToolTier: ToolTier.Iron, primaryDrop: ItemId.HeartStone, primaryDropCount: 3,
    secondaryDrop: ItemId.None, secondaryDropCount: 0, isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 3600,
  },
  [TileObjectType.GreatWall]: facility(TileObjectType.GreatWall, '거대 방벽', BALANCE.GREAT_WALL_MAX_HP, ItemId.GreatWallItem),
  [TileObjectType.RepairTower]: facility(TileObjectType.RepairTower, '수리 탑', 90, ItemId.RepairTowerItem),
  [TileObjectType.WatchTower]: facility(TileObjectType.WatchTower, '감시탑', 100, ItemId.WatchTowerItem),
  [TileObjectType.ShieldTower]: facility(TileObjectType.ShieldTower, '보호막 발생기', 120, ItemId.ShieldTowerItem),
  [TileObjectType.ElectricFence]: facility(TileObjectType.ElectricFence, '전기 울타리', 85, ItemId.ElectricFenceItem),
  [TileObjectType.DischargeCoil]: facility(TileObjectType.DischargeCoil, '방전 코일', 140, ItemId.DischargeCoilItem),
  [TileObjectType.ShipWreck]: facility(TileObjectType.ShipWreck, '불시착 함선 잔해', 0),
  [TileObjectType.AncientTerminal]: facility(TileObjectType.AncientTerminal, '고대 유적 단말기', 0),
  [TileObjectType.SurveyedWreck]: facility(TileObjectType.SurveyedWreck, '조사한 함선 잔해', 0),
  [TileObjectType.RestoredWreck]: facility(TileObjectType.RestoredWreck, '함선 비상 전원', 0),
  [TileObjectType.WreckHull]: facility(TileObjectType.WreckHull, '함선 선체', 0),
  [TileObjectType.CargoCrate]: facility(TileObjectType.CargoCrate, '함선 화물 상자', 0),
  [TileObjectType.CargoBulkhead]: facility(TileObjectType.CargoBulkhead, '부서진 화물칸 벽', 0),
  [TileObjectType.SurveyedTerminal]: facility(TileObjectType.SurveyedTerminal, '해독한 단말기', 0),
  [TileObjectType.GeothermalVent]: facility(TileObjectType.GeothermalVent, '지열 간헐천', 0),
  [TileObjectType.None]: {
    type: TileObjectType.None,
    displayName: '없음',
    maxHp: 0,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 0,
  },
  [TileObjectType.AlienGrass]: {
    type: TileObjectType.AlienGrass,
    displayName: '외계 풀',
    maxHp: 10,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.Fiber,
    primaryDropCount: 2,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 45,
  },
  [TileObjectType.AlienTree]: {
    type: TileObjectType.AlienTree,
    displayName: '외계 나무',
    maxHp: 30,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.Wood,
    primaryDropCount: 3,
    secondaryDrop: ItemId.Fiber,
    secondaryDropCount: 1,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 60,
  },
  [TileObjectType.GlowTree]: {
    type: TileObjectType.GlowTree,
    displayName: '발광수',
    maxHp: 45,
    requiredToolTier: ToolTier.Stone,
    primaryDrop: ItemId.GlowWood,
    primaryDropCount: 3,
    secondaryDrop: ItemId.Wood,
    secondaryDropCount: 1,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 75,
  },
  [TileObjectType.CrystalTree]: {
    type: TileObjectType.CrystalTree,
    displayName: '결정수',
    maxHp: 75,
    requiredToolTier: ToolTier.Stone,
    primaryDrop: ItemId.CrystalWood,
    primaryDropCount: 2,
    secondaryDrop: ItemId.Stone,
    secondaryDropCount: 1,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 90,
  },
  [TileObjectType.StoneWall]: {
    type: TileObjectType.StoneWall,
    displayName: '암석 벽',
    maxHp: 40,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.Stone,
    primaryDropCount: 2,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 0,
  },
  [TileObjectType.CoalWall]: {
    type: TileObjectType.CoalWall, displayName: '석탄 광맥', maxHp: 60, requiredToolTier: ToolTier.Stone,
    primaryDrop: ItemId.Coal, primaryDropCount: 2, secondaryDrop: ItemId.Stone, secondaryDropCount: 1,
    isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 0,
  },
  [TileObjectType.TinWall]: {
    type: TileObjectType.TinWall, displayName: '주석 광맥', maxHp: 70, requiredToolTier: ToolTier.Stone,
    primaryDrop: ItemId.TinOre, primaryDropCount: 2, secondaryDrop: ItemId.Stone, secondaryDropCount: 1,
    isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 0,
  },
  [TileObjectType.QuartzWall]: {
    type: TileObjectType.QuartzWall, displayName: '석영 광맥', maxHp: 70, requiredToolTier: ToolTier.Stone,
    primaryDrop: ItemId.Quartz, primaryDropCount: 2, secondaryDrop: ItemId.Stone, secondaryDropCount: 1,
    isPlayerBuilt: false, refundItem: ItemId.None, regrowSeconds: 0,
  },
  [TileObjectType.AlloyFurnace]: facility(TileObjectType.AlloyFurnace, '합금로', 120, ItemId.AlloyFurnaceItem),
  [TileObjectType.AutoMiner]: facility(TileObjectType.AutoMiner, '채굴기', 100, ItemId.MinerItem),
  [TileObjectType.BuildingPart]: { ...facility(TileObjectType.BuildingPart, '건물', 0), isPlayerBuilt: true },
  [TileObjectType.Gatherer]: facility(TileObjectType.Gatherer, '채집기', 100, ItemId.GathererItem),
  [TileObjectType.Pipe]: facility(TileObjectType.Pipe, '파이프', 30, ItemId.PipeItem),
  [TileObjectType.GlassWall]: facility(TileObjectType.GlassWall, '유리창 벽', 80, ItemId.GlassWallItem),
  [TileObjectType.ElevatorBroken]: facility(TileObjectType.ElevatorBroken, '고장 난 승강기', 0),
  [TileObjectType.Elevator]: facility(TileObjectType.Elevator, '승강기', 0),
  [TileObjectType.Bedrock]: facility(TileObjectType.Bedrock, '암반', 0),
  [TileObjectType.CrystalLump]: lump(TileObjectType.CrystalLump, '크리스탈 덩어리', 60, ToolTier.Stone, ItemId.CopperOre, 5),
  [TileObjectType.IronLump]: lump(TileObjectType.IronLump, '철 덩어리', 90, ToolTier.Stone, ItemId.IronOre, 5),
  [TileObjectType.TitaniumLump]: lump(TileObjectType.TitaniumLump, '티타늄 덩어리', 130, ToolTier.Iron, ItemId.RareOre, 4),
  [TileObjectType.GlitterRock]: lump(TileObjectType.GlitterRock, '반짝이는 바위', 70, ToolTier.Hand, ItemId.CopperOre, 15),
  [TileObjectType.CopperOreWall]: {
    type: TileObjectType.CopperOreWall,
    displayName: '붉은 크리스탈 광맥',
    maxHp: 60,
    requiredToolTier: ToolTier.Stone,
    primaryDrop: ItemId.CopperOre,
    primaryDropCount: 2,
    secondaryDrop: ItemId.Stone,
    secondaryDropCount: 1,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 0,
  },
  [TileObjectType.IronOreWall]: {
    type: TileObjectType.IronOreWall,
    displayName: '철 광맥',
    maxHp: 90,
    requiredToolTier: ToolTier.Stone,
    primaryDrop: ItemId.IronOre,
    primaryDropCount: 2,
    secondaryDrop: ItemId.Stone,
    secondaryDropCount: 1,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 0,
  },
  [TileObjectType.WoodWall]: {
    type: TileObjectType.WoodWall,
    displayName: '나무 벽',
    maxHp: 35,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.WoodWallItem,
    regrowSeconds: 0,
  },
  [TileObjectType.StoneWallBuilt]: {
    type: TileObjectType.StoneWallBuilt,
    displayName: '돌 벽',
    maxHp: 70,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.StoneWallItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Workbench]: {
    type: TileObjectType.Workbench,
    displayName: '제작소',
    maxHp: 40,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.WorkbenchItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Chest]: {
    type: TileObjectType.Chest,
    displayName: '상자',
    maxHp: 40,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.ChestItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Core]: {
    type: TileObjectType.Core,
    displayName: '기지 코어',
    maxHp: 500,
    requiredToolTier: ToolTier.Iron,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.None,
    regrowSeconds: 0,
  },
  [TileObjectType.Torch]: {
    type: TileObjectType.Torch,
    displayName: '횃불',
    maxHp: 15,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.TorchItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Furnace]: {
    type: TileObjectType.Furnace,
    displayName: '용광로',
    maxHp: 80,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.FurnaceItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Turret]: {
    type: TileObjectType.Turret,
    displayName: '포탑',
    maxHp: 120,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.TurretItem,
    regrowSeconds: 0,
  },
  [TileObjectType.OutpostCore]: {
    type: TileObjectType.OutpostCore,
    displayName: '전초기지 코어',
    maxHp: 600,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.RelayItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Relay]: {
    type: TileObjectType.Relay,
    displayName: '연결기',
    maxHp: 60,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.RelayItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Generator]: {
    type: TileObjectType.Generator,
    displayName: '연료 발전기',
    maxHp: 90,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.GeneratorItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Battery]: {
    type: TileObjectType.Battery,
    displayName: '배터리',
    maxHp: 70,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.BatteryItem,
    regrowSeconds: 0,
  },
  [TileObjectType.SolarPanel]: {
    type: TileObjectType.SolarPanel,
    displayName: '태양광 패널',
    maxHp: 80,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.SolarPanelItem,
    regrowSeconds: 0,
  },
  [TileObjectType.OxygenGenerator]: {
    type: TileObjectType.OxygenGenerator,
    displayName: '산소 발생기',
    maxHp: 90,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.OxygenGeneratorItem,
    regrowSeconds: 0,
  },
  [TileObjectType.GeothermalGenerator]: {
    type: TileObjectType.GeothermalGenerator,
    displayName: '지열 발전기',
    maxHp: 120,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.GeothermalGeneratorItem,
    regrowSeconds: 0,
  },
  [TileObjectType.RareOreWall]: {
    type: TileObjectType.RareOreWall,
    displayName: '티타늄 광맥',
    maxHp: 130,
    requiredToolTier: ToolTier.Iron,
    primaryDrop: ItemId.RareOre,
    primaryDropCount: 2,
    secondaryDrop: ItemId.Stone,
    secondaryDropCount: 1,
    isPlayerBuilt: false,
    refundItem: ItemId.None,
    regrowSeconds: 0,
  },
  [TileObjectType.RocketPad]: {
    type: TileObjectType.RocketPad,
    displayName: '탈출 로켓',
    maxHp: BALANCE.ROCKET_MAX_HP,
    requiredToolTier: ToolTier.Iron,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.RocketPadItem,
    regrowSeconds: 0,
  },
  [TileObjectType.Assembler]: {
    type: TileObjectType.Assembler,
    displayName: '조립기',
    maxHp: BALANCE.ASSEMBLER_MAX_HP,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.AssemblerItem,
    regrowSeconds: 0,
  },
  [TileObjectType.ResearchStation]: {
    type: TileObjectType.ResearchStation,
    displayName: '연구소',
    maxHp: BALANCE.RESEARCH_STATION_MAX_HP,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.ResearchStationItem,
    regrowSeconds: 0,
  },
  [TileObjectType.ReinforcedWall]: {
    type: TileObjectType.ReinforcedWall,
    displayName: '강화 벽',
    maxHp: BALANCE.REINFORCED_WALL_MAX_HP,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.ReinforcedWallItem,
    regrowSeconds: 0,
  },
  [TileObjectType.ElectricLamp]: {
    type: TileObjectType.ElectricLamp,
    displayName: '전기 조명',
    maxHp: BALANCE.ELECTRIC_LAMP_MAX_HP,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.ElectricLampItem,
    regrowSeconds: 0,
  },
  [TileObjectType.VibrationSensor]: {
    type: TileObjectType.VibrationSensor,
    displayName: '진동 센서',
    maxHp: BALANCE.VIBRATION_SENSOR_MAX_HP,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.VibrationSensorItem,
    regrowSeconds: 0,
  },
  [TileObjectType.DecoyBeacon]: {
    type: TileObjectType.DecoyBeacon,
    displayName: '미끼 설비',
    maxHp: BALANCE.DECOY_BEACON_MAX_HP,
    requiredToolTier: ToolTier.Hand,
    primaryDrop: ItemId.None,
    primaryDropCount: 0,
    secondaryDrop: ItemId.None,
    secondaryDropCount: 0,
    isPlayerBuilt: true,
    refundItem: ItemId.DecoyBeaconItem,
    regrowSeconds: 0,
  },
};

export function getObjectDefinition(type: TileObjectType): TileObjectDefinition {
  return OBJECT_DEFINITIONS[type] ?? OBJECT_DEFINITIONS[TileObjectType.None];
}

export function createTileWithObject(
  ground: GroundType,
  biome: BiomeType,
  obj: TileObjectType,
): TileData {
  const def = getObjectDefinition(obj);
  return {
    ground,
    biome,
    object: obj,
    objectHp: def.maxHp,
    objectMaxHp: def.maxHp,
    regrowTimer: 0,
    regrowObject: TileObjectType.None,
  };
}

export function hash01(x: number, y: number, layer: number, seed: number): number {
  let h = seed >>> 0;
  h ^= Math.imul(x, 374761393);
  h = ((h << 13) | (h >>> 19)) >>> 0;
  h ^= Math.imul(y, 668265263);
  h = ((h << 17) | (h >>> 15)) >>> 0;
  h ^= Math.imul(layer, 2147483647);
  h = Math.imul(h, 1274126177) >>> 0;
  h ^= h >>> 16;
  return (h & 0x00ffffff) / 16777215;
}

export function valueNoise(x: number, y: number, layer: number, frequency: number, seed: number): number {
  const sx = x * frequency;
  const sy = y * frequency;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const tx = sx - x0;
  const ty = sy - y0;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);

  const v00 = hash01(x0, y0, layer, seed);
  const v10 = hash01(x0 + 1, y0, layer, seed);
  const v01 = hash01(x0, y0 + 1, layer, seed);
  const v11 = hash01(x0 + 1, y0 + 1, layer, seed);

  const nx0 = v00 + (v10 - v00) * ux;
  const nx1 = v01 + (v11 - v01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

// Keep the terrain and reward rules for each saved layout stable.
export type WorldLayout = 'legacy' | 'seeded_scout' | 'crash_site' | 'crash_groves';

/** 추락한 함선에서 시작하는 배치. */
export const isCrashLayout = (layout: WorldLayout | undefined): boolean => layout === 'crash_site' || layout === 'crash_groves';

/** 자원이 드문 배치에서 하나가 주는 양의 배수. 마르지 않는 광맥과 덩어리는 그대로다. */
const GROVE_YIELDS: Partial<Record<TileObjectType, number>> = {
  [TileObjectType.AlienTree]: 2.5, [TileObjectType.GlowTree]: 2.5, [TileObjectType.CrystalTree]: 2.5, [TileObjectType.AlienGrass]: 3,
  [TileObjectType.WildBerry]: 2, [TileObjectType.WildGrain]: 2, [TileObjectType.WildMushroom]: 2,
  [TileObjectType.StoneWall]: 1.5, [TileObjectType.CoalWall]: 2, [TileObjectType.TinWall]: 2, [TileObjectType.QuartzWall]: 2,
};
/** 게임에서 새로 만드는 월드의 배치. 저장 월드는 저장된 배치를 따른다. */
export const NEW_WORLD_LAYOUT: WorldLayout = 'crash_groves';

/** 새 월드의 추락 지점: 착륙하자마자 화면에 보이는 거리. [x, y]는 선체 해치 타일이다. */
const CRASH_SITES = [[0, -3], [-3, -3], [1, -4], [-1, -4]] as const;

/**
 * 처음 온 사람이 혼자 거치는 곳. 지상(0)·지하(-1)와 떨어진 층에 사람마다 하나씩 있고 늘 같은 모양이다.
 * 위쪽(`y < SPACE`)은 우주를 나는 구조선(`cabin.ts`)이라 직업을 고르고, 아래쪽은 객실이 떨어진 자리라 채집과 싸움을 배운다.
 */
export const TRAINING = {
  HALF_W: 11, HALF_H: 7, START: { x: 0, y: -1 },
  /** 배운 뒤 걸어 나가는 동쪽 길. 이 x를 넘으면 본대로 간다. */
  EXIT: 13, LANE: 6,
  SPACE: -40, CABIN,
  /** 함께 떨어진 사람이 눈뜨는 자리. */
  SPOTS: [[0, -1], [-1, 0], [1, 0], [-2, -1], [2, -1], [0, 1], [-2, 1], [2, 1]],
} as const;
const TRAINING_THINGS: ReadonlyMap<string, TileObjectType> = new Map([
  ...['-6,-3', '-4,-5', '-8,0', '-4,3', '-7,4', '5,-5', '3,5', '8,4'].map((k) => [k, TileObjectType.AlienTree] as const),
  ...['5,-2', '8,-3', '6,3', '-9,-4'].map((k) => [k, TileObjectType.StoneWall] as const),
  ...['-1,3', '2,2', '-3,0', '4,0', '-6,2', '0,5'].map((k) => [k, TileObjectType.AlienGrass] as const),
]);
const CABIN_OBJECTS = { floor: TileObjectType.None, door: TileObjectType.CabinDoor, wall: TileObjectType.CabinWall, locker: TileObjectType.CabinLocker, thing: TileObjectType.CabinThing, prop: TileObjectType.CabinProp } as const;
function cabinTile(x: number, dy: number): TileData {
  const part = cabinPart(x, dy);
  // 배 밖은 우주다. 그리지는 않지만 나갈 수 없다.
  if (!part) return { ...createTileWithObject(GroundType.RockFloor, BiomeType.LandingPlains, TileObjectType.BuildingPart), part: { dx: 0, dy: 0 } };
  return createTileWithObject(GroundType.RockFloor, BiomeType.LandingPlains, CABIN_OBJECTS[part.what]);
}
export function trainingTile(x: number, y: number): TileData {
  const { HALF_W, HALF_H, LANE, SPACE, CABIN } = TRAINING;
  if (y < SPACE) return cabinTile(x, y - CABIN.y);
  const make = (object: TileObjectType): TileData => createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, object);
  const open = (i: number, j: number): boolean => (Math.abs(i) < HALF_W && Math.abs(j) < HALF_H) || (i >= HALF_W && i < HALF_W + LANE && Math.abs(j) <= 1);
  if (open(x, y)) {
    if (x === 0 && y === -4) return { ...make(TileObjectType.CabinWreck), size: { w: 3, h: 2 } };
    if (Math.abs(x) <= 1 && (y === -4 || y === -5)) return { ...make(TileObjectType.BuildingPart), part: { dx: -x, dy: -4 - y } };
    return make(TRAINING_THINGS.get(`${x},${y}`) ?? TileObjectType.None);
  }
  // 바위가 빙 둘러 막고, 그 너머로 숲이 이어져 보인다.
  const near = (r: number): boolean => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (open(x + i, y + j)) return true; return false; };
  const roll = hash01(x, y, 0, 90210);
  if (near(1) || (roll < 0.55 && near(2)) || (roll < 0.3 && near(3))) return make(TileObjectType.Bedrock);
  return make(roll < 0.24 ? TileObjectType.AlienTree : roll < 0.3 ? TileObjectType.StoneWall : roll < 0.38 ? TileObjectType.AlienGrass : TileObjectType.None);
}

/** 화물 상자를 여는 순서대로 나오는 재료. 창과 첫 도구 셋을 만들 만큼이다. */
export const CARGO_LOOT: readonly (readonly { id: ItemId; count: number }[])[] = [
  // 첫 상자에는 텃밭을 만들기 전까지 버틸 비상 식량이 든다.
  [{ id: ItemId.Twig, count: 4 }, { id: ItemId.Pebble, count: 4 }, { id: ItemId.Fiber, count: 4 }],
  [{ id: ItemId.Twig, count: 4 }, { id: ItemId.Pebble, count: 4 }, { id: ItemId.Fiber, count: 4 }],
  // 첫 습격에 쓸 비상 포탑.
  [{ id: ItemId.Wood, count: 4 }, { id: ItemId.Stone, count: 2 }, { id: ItemId.TurretItem, count: 1 }],
];

/** 원정지 '추락한 화물칸'. 착륙지에서 멀리 떨어진 네 곳 중 하나이며 새 배치의 월드에만 있다. */
const CARGO_SITES = [[-38, -118], [52, 124], [121, -68], [-128, -52]] as const;
export const FIELD_CARGO_LOOT: typeof CARGO_LOOT = [
  [{ id: ItemId.MechanicalPart, count: 3 }, { id: ItemId.Arrow, count: 20 }],
  [{ id: ItemId.Glass, count: 5 }, { id: ItemId.CopperOre, count: 15 }],
  [{ id: ItemId.IronIngot, count: 6 }, { id: ItemId.CopperOre, count: 10 }],
];

export function getFieldCargoSite(seed: number, layout: WorldLayout): { x: number; y: number } | null {
  if (!isCrashLayout(layout)) return null;
  const [x, y] = pickScoutVariant(CARGO_SITES, hash01(11, 2, 0, Math.imul(seed, 0x27d4eb2f)));
  return { x, y };
}

export function getFieldCargoCrates(seed: number, layout: WorldLayout): { x: number; y: number }[] {
  const site = getFieldCargoSite(seed, layout);
  return site ? [-2, 0, 2].map((dx) => ({ x: site.x + dx, y: site.y - 1 })) : [];
}

/** 첫 붉은 크리스탈 광맥은 함선 바로 옆에 둔다. 채굴기 자리 네 칸은 비워 둔다. */
export function getStarterCrystal(seed: number, layout: WorldLayout): { x: number; y: number } | null {
  if (!isCrashLayout(layout)) return null;
  const [x, y] = getEarlyScoutRoute(seed, layout).wreck;
  return { x: x + 4, y: y + 3 };
}

export function getCargoCrates(seed: number, layout: WorldLayout): { x: number; y: number }[] {
  if (!isCrashLayout(layout)) return [];
  const [x, y] = getEarlyScoutRoute(seed, layout).wreck;
  return [[-2, 1], [2, 1], [-3, 2]].map(([dx, dy]) => ({ x: x + dx!, y: y + dy! }));
}

const SCOUT_ROUTES = [
  { wreck: [-12, -6], copper: [26, -15], iron: [49, -23] },
  { wreck: [-11, 1], copper: [32, 0], iron: [54, 1] },
  { wreck: [-10, 8], copper: [28, 15], iron: [49, 22] },
  { wreck: [-14, 4], copper: [33, -9], iron: [53, 12] },
] as const;
const SCOUT_BONUSES = [ItemId.CopperOre, ItemId.Arrow, ItemId.Glass] as const;

function pickScoutVariant<T>(variants: readonly T[], roll: number): T {
  return variants[Math.min(variants.length - 1, Math.floor(roll * variants.length))]!;
}

export function getEarlyScoutRoute(seed: number, layout: WorldLayout) {
  const sign = (seed & 1) === 0 ? 1 : -1;
  const route = layout === 'legacy'
    ? { wreck: [-10, 5 * sign], copper: [29, -6], iron: [52, -5] } as const
    : pickScoutVariant(SCOUT_ROUTES, hash01(3, 17, 0, Math.imul(seed, 0x9e3779b1)));
  const wreck = isCrashLayout(layout)
    ? pickScoutVariant(CRASH_SITES, hash01(5, 9, 0, Math.imul(seed, 0xc2b2ae35)))
    : route.wreck;
  const id = layout === 'legacy' ? ItemId.CopperOre
    : pickScoutVariant(SCOUT_BONUSES, hash01(21, -4, 0, Math.imul(seed, 0x85ebca6b)));
  return { ...route, wreck, bonus: { id, count: id === ItemId.Arrow ? 10 : 5 } };
}

export function getLandmarkSites(seed: number, layout: WorldLayout = 'seeded_scout') {
  const offset = Math.abs(seed % 9) - 4;
  const [wreckX, wreckY] = getEarlyScoutRoute(seed, layout).wreck;
  const cargo = getFieldCargoSite(seed, layout);
  return [
    ...(cargo ? [{ kind: 'cargo', x: cargo.x, y: cargo.y, label: '추락한 화물칸' } as const] : []),
    { kind: 'wreck', x: wreckX, y: wreckY, label: '불시착 함선 잔해' },
    { kind: 'ore', x: 63, y: 12 + offset, label: '고밀도 철 광맥' },
    { kind: 'grove', x: -57, y: -27 + offset, label: '발광수 군락' },
    { kind: 'vent', x: 108, y: 22 + offset, label: '지열 간헐천' },
    { kind: 'ruins', x: -96, y: 43 + offset, label: '고대 유적 단말기' },
  ] as const;
}

/** 예전 월드가 끝나던 자리. 이 안의 땅은 저장된 월드와 같아야 하므로 바꾸지 않는다. */
const FIRST_REACH = 256;

export class ConcentricWorldGenerator {
  public readonly seed: number;
  public readonly worldRadius: number;
  private readonly landmarks: ReturnType<typeof getLandmarkSites>;
  public readonly scoutRoute: ReturnType<typeof getEarlyScoutRoute>;

  constructor(seed: number, worldRadius = 256, public readonly layout: WorldLayout = 'seeded_scout') {
    this.seed = seed | 0;
    this.worldRadius = worldRadius;
    this.landmarks = getLandmarkSites(this.seed, layout);
    this.scoutRoute = getEarlyScoutRoute(this.seed, layout);
    this.sparse = layout === 'crash_groves';
  }

  /** 자원을 드물게 모아 두고 하나에서 많이 주는 배치인지. */
  private readonly sparse: boolean;

  /** 하나를 다 챙겼을 때 나오는 양. */
  public dropsOf(object: TileObjectType): { primary: number; secondary: number } {
    const def = getObjectDefinition(object), times = this.sparse ? GROVE_YIELDS[object] ?? 1 : 1;
    return { primary: Math.round(def.primaryDropCount * times), secondary: Math.round(def.secondaryDropCount * times) };
  }

  /** 흩어진 나무·풀이 날 확률의 배수. 숲은 우거지고 들판은 거의 빈다. */
  private grove(x: number, y: number, layer: number): number {
    if (!this.sparse) return 1;
    const n = valueNoise(x, y, layer, 0.1, this.seed + 1301);
    return n > 0.68 ? 2 : n > 0.55 ? 0.35 : 0.08;
  }

  /** 드문 배치에서는 바위산의 가장자리와 작은 돌무더기를 덜어 낸다. */
  private rockCut(base: number): number {
    return this.sparse ? base + 0.06 : base;
  }

  public generateChunk(coord: ChunkCoord): WorldChunk {
    const chunk = new WorldChunk(coord);
    const baseX = coord.chunkX * CHUNK_SIZE;
    const baseY = coord.chunkY * CHUNK_SIZE;

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        chunk.setLocal(lx, ly, this.generateTile(baseX + lx, baseY + ly, coord.layer));
      }
    }
    return chunk;
  }

  /** 착륙지 주변의 빈 풀밭에 다시 자라는 야생 작물을 더한다. */
  public generateTile(x: number, y: number, layer: number): TileData {
    if (layer > 0) return trainingTile(x, y);
    const crystal = layer === 0 ? getStarterCrystal(this.seed, this.layout) : null;
    if (crystal && Math.abs(x - crystal.x) + Math.abs(y - crystal.y) <= 1) {
      const vein = x === crystal.x && y === crystal.y;
      return createTileWithObject(vein ? GroundType.RockFloor : GroundType.Dirt, BiomeType.LandingPlains, vein ? TileObjectType.CopperOreWall : TileObjectType.None);
    }
    const tile = this.generateTerrain(x, y, layer);
    // 암석 지대의 돌벽 일부는 석탄·주석·석영 광맥이다. 지형의 막힘은 그대로다.
    if (layer === 0 && tile.object === TileObjectType.StoneWall && (tile.biome === BiomeType.ShallowRocks || tile.biome === BiomeType.DeepRocks)
        && !this.landmarks.some((site) => Math.abs(x - site.x) <= 4 && Math.abs(y - site.y) <= 3)) {
      const vein = hash01(x, y, layer, this.seed + 1201);
      const ore = vein < 0.08 ? TileObjectType.CoalWall : vein < 0.13 ? TileObjectType.TinWall : vein < 0.18 ? TileObjectType.QuartzWall : null;
      if (ore !== null) return createTileWithObject(tile.ground, tile.biome, ore);
    }
    if (layer !== 0 || tile.object !== TileObjectType.None || tile.ground !== GroundType.Grass) return tile;
    const dist = Math.hypot(x, y);
    // 씨앗을 처음 얻는 곳이 반드시 있도록 세 칸은 고정한다.
    const fixed = x === 6 && y === -5 ? TileObjectType.WildGrain : x === -8 && y === 0 ? TileObjectType.WildMushroom
      // 착륙하자마자 눈에 띄는 열매 덤불 한 무더기.
      : y === 4 && x >= 6 && x <= 8 || x === 7 && y === 5 ? TileObjectType.WildBerry : null;
    const roll = hash01(x, y, layer, this.seed + 881) * (this.sparse ? 2 : 1);
    const plant = fixed ?? (dist <= 7 || dist > 45 ? null : roll < 0.008 ? TileObjectType.WildBerry
      : roll < 0.016 ? TileObjectType.WildGrain : roll < 0.022 ? TileObjectType.WildMushroom : null);
    return plant === null ? tile : createTileWithObject(tile.ground, tile.biome, plant);
  }

  private generateTerrain(x: number, y: number, layer: number): TileData {
    // Multi-layer expansion stub: layer < 0 creates underground rock strata.
    if (layer < 0) {
      const caveNoise = valueNoise(x, y, layer, 0.14, this.seed + 911);
      let caveObj = caveNoise > 0.42 ? TileObjectType.StoneWall : TileObjectType.None;
      if (caveObj === TileObjectType.StoneWall && hash01(x, y, layer, this.seed + 977) > 0.88) {
        caveObj = TileObjectType.IronOreWall;
      }
      return createTileWithObject(GroundType.RockFloor, BiomeType.DeepRocks, caveObj);
    }

    const dist = Math.sqrt(x * x + y * y);
    if (layer === 0) for (const site of this.landmarks) {
      const dx = x - site.x, dy = y - site.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 3) continue;
      if (site.kind === 'cargo') {
        // 뒷벽과 양옆 벽이 있고 앞이 트인 화물칸. 벽 둘레는 긁힌 흙바닥이다.
        const back = dy === -2 && Math.abs(dx) <= 3;
        const side = Math.abs(dx) === 3 && (dy === -1 || dy === 0);
        const crate = dy === -1 && (dx === 0 || Math.abs(dx) === 2);
        const inside = Math.abs(dx) <= 2 && (dy === -1 || dy === 0);
        const object = back || side ? TileObjectType.CargoBulkhead : crate ? TileObjectType.CargoCrate : TileObjectType.None;
        return createTileWithObject(inside ? GroundType.RockFloor : GroundType.Dirt, BiomeType.DeepRocks, object);
      }
      if (site.kind === 'wreck' && isCrashLayout(this.layout)) {
        if (getCargoCrates(this.seed, this.layout).some((c) => c.x === x && c.y === y)) {
          return createTileWithObject(GroundType.Dirt, BiomeType.LandingPlains, TileObjectType.CargoCrate);
        }
        if (dy < -2 || dy > 0) continue;
        const hull = dy <= 0 && Math.abs(dx) <= (dy === -2 ? 2 : 3);
        const object = dx === 0 && dy === 0 ? TileObjectType.ShipWreck : hull ? TileObjectType.WreckHull : TileObjectType.None;
        // 선체 둘레는 긁힌 흙바닥. 착륙 지점(0,0)까지는 번지지 않는다.
        return createTileWithObject(GroundType.Dirt, BiomeType.LandingPlains, object);
      }
      if (site.kind === 'wreck' && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
        return createTileWithObject(GroundType.Dirt, BiomeType.LandingPlains, dx === 0 && dy === 0 ? TileObjectType.ShipWreck : TileObjectType.None);
      }
      if (site.kind === 'ore' && Math.abs(dx) <= 3 && Math.abs(dy) <= 2) {
        return createTileWithObject(GroundType.RockFloor, BiomeType.ShallowRocks, dy === 2 ? TileObjectType.None : TileObjectType.IronOreWall);
      }
      if (site.kind === 'grove') {
        return createTileWithObject(GroundType.Grass, BiomeType.GlowingForest, (dx + dy) % 3 === 0 && dy !== 0 ? TileObjectType.GlowTree : TileObjectType.None);
      }
      if (site.kind === 'vent' && Math.abs(dx) <= 2 && Math.abs(dy) <= 2) {
        const vent = dx === 0 && dy === 0;
        return createTileWithObject(vent ? GroundType.GeothermalVent : GroundType.RockFloor, BiomeType.VolcanicZone, vent ? TileObjectType.GeothermalVent : TileObjectType.None);
      }
      if (site.kind === 'ruins' && Math.abs(dx) <= 2 && Math.abs(dy) <= 2) {
        const object = dx === 0 && dy === 0 ? TileObjectType.AncientTerminal : Math.abs(dx) === 2 && dy < 1 ? TileObjectType.StoneWall : TileObjectType.None;
        return createTileWithObject(GroundType.RockFloor, BiomeType.DeepRocks, object);
      }
    }
    const warp = (valueNoise(x, y, layer, 0.045, this.seed + 17) - 0.5) * 14;
    const r = dist + warp;

    // Guaranteed open spawn clearing around (0, 0) with two landing flares/torches.
    if (dist <= 7.0) {
      if ((x === 4 && y === 2) || (x === -4 && y === -2)) {
        return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.Torch);
      }
      return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None);
    }

    // Guaranteed starter ring resources right outside the spawn clearing.
    if (dist <= 18.0) {
      return this.generateStarterRingTile(x, y, layer);
    }

    // The first copper patch stays fixed. Only the two follow-up veins move.
    const [copperX, copperY] = this.scoutRoute.copper;
    if (layer === 0 && x >= copperX && x < copperX + 4 && y >= copperY && y < copperY + 2) {
      return createTileWithObject(GroundType.RockFloor, BiomeType.LandingPlains, TileObjectType.CopperOreWall);
    }
    const [ironX, ironY] = this.scoutRoute.iron;
    if (layer === 0 && x >= ironX && x < ironX + 3 && y >= ironY && y < ironY + 2) {
      return createTileWithObject(GroundType.RockFloor, BiomeType.ShallowRocks, TileObjectType.IronOreWall);
    }

    // 예전에 세계가 끝나던 자리(256칸) 너머. 방향으로만 나누면 끝없이 같은 땅이라, 80칸에 걸쳐 잡음으로 나눈 지대로 바뀐다.
    const beyond = Math.min(1, Math.max(0, Math.max(Math.abs(x), Math.abs(y)) - FIRST_REACH) / 80);
    const mild = beyond > 0 && valueNoise(x, y, layer, 0.011, this.seed + 1523) * beyond > 0.58;

    const grove = this.grove(x, y, layer);
    // Central biome: Landing Plains
    if (r <= 45) {
      const patch = valueNoise(x, y, layer, 0.08, this.seed + 101);
      const ground = patch > 0.66 ? GroundType.Dirt : GroundType.Grass;
      const rockNoise = valueNoise(x, y, layer, 0.14, this.seed + 211);
      const h = hash01(x, y, layer, this.seed + 307);

      let obj = TileObjectType.None;
      if (rockNoise > this.rockCut(0.78)) {
        obj = h > 0.9 ? TileObjectType.CopperOreWall : TileObjectType.StoneWall;
      } else if (h < 0.075 * grove) {
        obj = TileObjectType.AlienTree;
      } else if (h < 0.14 * grove) {
        obj = TileObjectType.AlienGrass;
      }
      return createTileWithObject(ground, BiomeType.LandingPlains, obj);
    }

    // Middle ring: Shallow Rocks + Glowing Forest pockets
    if (r <= 95 || mild) {
      const forestBand = valueNoise(x, y, layer, 0.035, this.seed + 401);
      if (forestBand > 0.66) {
        const gNoise = valueNoise(x, y, layer, 0.12, this.seed + 419);
        const gh = hash01(x, y, layer, this.seed + 433);
        let fObj = TileObjectType.None;
        if (gNoise > this.rockCut(0.8)) {
          fObj = gh > 0.85 ? TileObjectType.CopperOreWall : TileObjectType.StoneWall;
        } else if (gh < 0.09 * grove) {
          fObj = TileObjectType.GlowTree;
        } else if (gh < 0.16 * grove) {
          fObj = TileObjectType.AlienGrass;
        }
        return createTileWithObject(GroundType.Grass, BiomeType.GlowingForest, fObj);
      }

      const wallNoise = valueNoise(x, y, layer, 0.13, this.seed + 503);
      const rh = hash01(x, y, layer, this.seed + 521);
      const ground = wallNoise > 0.35 ? GroundType.RockFloor : GroundType.Dirt;
      let obj = TileObjectType.None;

      if (wallNoise > this.rockCut(0.6)) {
        if (rh > 0.89) {
          obj = TileObjectType.CopperOreWall;
        } else if (r > 70 && rh > 0.84) {
          obj = TileObjectType.IronOreWall;
        } else {
          obj = TileObjectType.StoneWall;
        }
      } else if (rh < 0.03 * grove) {
        obj = TileObjectType.GlowTree;
      } else if (rh < 0.06 * grove) {
        obj = TileObjectType.AlienGrass;
      }
      return createTileWithObject(ground, BiomeType.ShallowRocks, obj);
    }

    // Outer ring: Angular sectors split Volcanic Zone and Deep Rocks
    const angle = Math.atan2(y, x);
    const sectorOffset = (valueNoise(x, y, layer, 0.02, this.seed + 601) - 0.5) * 0.45;
    const sector = Math.sin(angle * 2 + sectorOffset + (this.seed % 7));
    const isVolcanic = (beyond ? sector * (1 - beyond) + (valueNoise(x, y, layer, 0.013, this.seed + 1511) - 0.5) * 4 * beyond : sector) > 0;

    if (isVolcanic) {
      const vNoise = valueNoise(x, y, layer, 0.11, this.seed + 701);
      const lavaNoise = valueNoise(x, y, layer, 0.09, this.seed + 719);
      const vh = hash01(x, y, layer, this.seed + 733);

      if (lavaNoise > 0.78 && dist > 110) {
        return createTileWithObject(GroundType.Lava, BiomeType.VolcanicZone, TileObjectType.None);
      }
      if (lavaNoise > 0.68 && vh > 0.93) {
        return createTileWithObject(GroundType.GeothermalVent, BiomeType.VolcanicZone, TileObjectType.None);
      }

      let obj = TileObjectType.None;
      if (vNoise > this.rockCut(0.64)) {
        if (vh > 0.92) {
          obj = TileObjectType.RareOreWall;
        } else if (vh > 0.78) {
          obj = TileObjectType.IronOreWall;
        } else {
          obj = TileObjectType.StoneWall;
        }
      }
      return createTileWithObject(GroundType.VolcanicFloor, BiomeType.VolcanicZone, obj);
    }

    const dNoise = valueNoise(x, y, layer, 0.12, this.seed + 809);
    const dh = hash01(x, y, layer, this.seed + 823);
    let obj = TileObjectType.None;
    if (dNoise > this.rockCut(0.58)) {
      if (dh > 0.92) {
        obj = TileObjectType.RareOreWall;
      } else if (dh > 0.80) {
        obj = TileObjectType.IronOreWall;
      } else if (dh > 0.74) {
        obj = TileObjectType.CopperOreWall;
      } else {
        obj = TileObjectType.StoneWall;
      }
    } else if (dh < 0.045 * grove) {
      obj = TileObjectType.CrystalTree;
    } else if (dh < 0.07 * grove) {
      obj = TileObjectType.GlowTree;
    }
    return createTileWithObject(GroundType.RockFloor, BiomeType.DeepRocks, obj);
  }

  private generateStarterRingTile(x: number, y: number, layer: number): TileData {
    // Deterministic guaranteed landmarks visible on spawn screen
    if (
      (x === 8 && y === 1) ||
      (x === 9 && y === -2) ||
      (x === -8 && y === 2) ||
      (x === -7 && y === -4) ||
      (x === 3 && y === 8)
    ) {
      return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.AlienTree);
    }

    if (
      (x === 7 && y === -2) ||
      (x === -7 && y === 0) ||
      (x === -4 && y === 8) ||
      (x === 1 && y === -8)
    ) {
      return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.AlienGrass);
    }

    if (
      (x === 10 && y === 4) ||
      (x === 11 && y === 4) ||
      (x === 10 && y === 5) ||
      (x === -10 && y === -3) ||
      (x === -11 && y === -3) ||
      (x === -10 && y === -4)
    ) {
      return createTileWithObject(GroundType.Dirt, BiomeType.LandingPlains, TileObjectType.StoneWall);
    }

    // Six starter deposits yield enough ore for a turret, a rifle, and one ammo batch.
    if ((y === -6 && x >= 12 && x <= 14) || (y === -7 && x >= 12 && x <= 14)) {
      return createTileWithObject(GroundType.Dirt, BiomeType.LandingPlains, TileObjectType.CopperOreWall);
    }

    if ((x === 6 && y === -5) || (x === 6 && y === 4) || (x === -8 && y === 0)) {
      return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None);
    }

    const h = hash01(x, y, layer, this.seed + 53), grove = this.grove(x, y, layer);
    if (h < 0.065 * grove) {
      return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.AlienTree);
    }
    if (h < 0.135 * grove) {
      return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.AlienGrass);
    }
    if (h > (this.sparse ? 0.98 : 0.94)) {
      return createTileWithObject(GroundType.Dirt, BiomeType.LandingPlains, TileObjectType.StoneWall);
    }
    return createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None);
  }
}
