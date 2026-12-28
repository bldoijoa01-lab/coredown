import type { ItemId, ToolTier } from '../items/itemTypes';
import type { TileCoord } from './coords';

export enum BiomeType {
  LandingPlains = 0,
  ShallowRocks = 1,
  GlowingForest = 2,
  VolcanicZone = 3,
  DeepRocks = 4,
}

export const BIOME_NAMES: Record<BiomeType, string> = {
  [BiomeType.LandingPlains]: '착륙 평원',
  [BiomeType.ShallowRocks]: '얕은 암석 지대',
  [BiomeType.GlowingForest]: '발광 숲',
  [BiomeType.VolcanicZone]: '화산 지대',
  [BiomeType.DeepRocks]: '깊은 암석 지대',
};

export enum GroundType {
  Grass = 0,
  Dirt = 1,
  RockFloor = 2,
  VolcanicFloor = 3,
  Lava = 4,
  GeothermalVent = 5,
  /** 지하 3층의 얼음. */
  Ice = 6,
}

export enum TileObjectType {
  None = 0,
  AlienGrass = 1,
  AlienTree = 2,
  GlowTree = 3,
  CrystalTree = 4,
  StoneWall = 5,
  CopperOreWall = 6,
  IronOreWall = 7,
  WoodWall = 8,
  StoneWallBuilt = 9,
  Workbench = 10,
  Chest = 11,
  Core = 12,
  Torch = 13,
  Furnace = 14,
  Turret = 15,
  Relay = 16,
  Generator = 17,
  Battery = 18,
  SolarPanel = 19,
  OxygenGenerator = 20,
  GeothermalGenerator = 21,
  RareOreWall = 22,
  RocketPad = 23,
  Assembler = 24,
  ResearchStation = 25,
  ReinforcedWall = 26,
  ElectricLamp = 27,
  VibrationSensor = 28,
  DecoyBeacon = 29,
  PowerSwitch = 30,
  ElectricFence = 31,
  DischargeCoil = 32,
  ShipWreck = 33,
  AncientTerminal = 34,
  SurveyedWreck = 35,
  SurveyedTerminal = 36,
  GeothermalVent = 37,
  /** 38 is reserved for the removed personal locker (see worldSave). */
  RestoredWreck = 39,
  /** 대형 함선 선체. 통과·채굴할 수 없고 그림은 해치 타일이 한 번에 그린다. */
  WreckHull = 40,
  /** 추락 지점의 화물 상자. 열면 첫 장비 재료가 나오고 사라진다. */
  CargoCrate = 41,
  /** 원정지의 부서진 화물칸 벽. 부술 수 없고 지나갈 수 없다. */
  CargoBulkhead = 42,
  Planter = 43,
  WildBerry = 44,
  WildGrain = 45,
  WildMushroom = 46,
  /** 함선 모듈 자리. 재료를 넣으면 격납고가 된다. */
  HangarFrame = 47,
  DroneHangar = 48,
  AntennaFrame = 49,
  Antenna = 50,
  /** 야생 온실의 유리벽. 부술 수 없다. */
  GreenhouseWall = 51,
  Vine = 52,
  GreenhouseFrame = 53,
  Greenhouse = 54,
  GrowTray = 55,
  CookTable = 56,
  HeartyPot = 57,
  CoalWall = 58,
  TinWall = 59,
  QuartzWall = 60,
  AlloyFurnace = 61,
  AutoMiner = 62,
  Pipe = 63,
  GlassWall = 64,
  ElevatorBroken = 65,
  Elevator = 66,
  Bedrock = 67,
  OutpostCore = 68,
  /** 곁의 나무·바위에서 목재·돌을 자동으로 모은다. */
  Gatherer = 69,
  /** 바위산 속에 숨은 광석 덩어리. 광맥과 달리 캐면 없어진다. */
  CrystalLump = 90,
  IronLump = 91,
  TitaniumLump = 92,
  /** 캐면 광석이 한꺼번에 쏟아지는 반짝이는 바위. */
  GlitterRock = 93,
  /** 지하 1층의 깊은 갱도. 지하 2층에서는 같은 자리의 올라가는 갱도다. */
  DeepShaft = 94,
  BlackIronWall = 95,
  /** 연결 없이 가까운 떼에 돌을 던지는 함정. 밟고 지나갈 수 있다. */
  StoneThrower = 96,
  SteelWall = 97,
  /** 지하 3층의 광맥. */
  FrostIronWall = 98,
  /** 행성의 심장의 심장석 광맥. */
  HeartStoneWall = 99,
  /** 2×2 크기의 거대 방벽. */
  GreatWall = 100,
  /** 시작 이야기의 구조선 객실: 벽, 직업을 고르는 장비함, 의자. 추락한 뒤에는 객실의 잔해가 된다. */
  CabinWall = 101,
  CabinLocker = 102,
  CabinSeat = 103,
  CabinWreck = 104,
  /** 구조선의 칸 사이 문(지나갈 수 있다), 말을 걸거나 살펴보는 것, 눈으로만 보는 살림. 무엇인지는 `cabinPart`가 자리로 정한다. */
  CabinDoor = 105,
  CabinThing = 106,
  CabinProp = 107,
  /** 먼 곳의 풍부한 광맥(`riches.ts`). 마르지 않고 두 배로 나온다. */
  RichCrystalWall = 108,
  RichIronWall = 109,
  RichTitaniumWall = 110,
  /** 큰 건물이 차지하는 나머지 칸. 진짜 건물은 `part`가 가리키는 기준 칸에 있다. */
  BuildingPart = 70,
  /** 방어 건물. 문은 우리만 지나가고, 가시·늪은 밟고 지나갈 수 있다. */
  Gate = 71,
  SpikeTrap = 72,
  StickyBog = 73,
  RepairTower = 74,
  WatchTower = 75,
  ShieldTower = 76,
  MushroomBed = 77,
  BigGarden = 78,
}

export interface TileObjectDefinition {
  readonly type: TileObjectType;
  readonly displayName: string;
  readonly maxHp: number;
  readonly requiredToolTier: ToolTier;
  readonly primaryDrop: ItemId;
  readonly primaryDropCount: number;
  readonly secondaryDrop: ItemId;
  readonly secondaryDropCount: number;
  readonly isPlayerBuilt: boolean;
  readonly refundItem: ItemId;
  readonly regrowSeconds: number;
}

export interface TileData {
  ground: GroundType;
  biome: BiomeType;
  object: TileObjectType;
  objectHp: number;
  objectMaxHp: number;
  regrowTimer: number;
  regrowObject: TileObjectType;
  /** 기준 칸: 건물이 차지하는 가로·세로 칸. 없으면 1칸. */
  size?: TileSize;
  /** 나머지 칸: 기준 칸까지의 거리. */
  part?: { dx: number; dy: number };
  /** 건설 스탯이 높은 사람이 손본 함정·포탑. */
  tuned?: true;
}

export interface TileSize { readonly w: number; readonly h: number }

/** 기준 칸에서 본 건물의 칸들. 기준 칸은 맨 아랫줄 가운데(짝수면 왼쪽)다. */
export function footprint(size: TileSize | undefined): { dx: number; dy: number }[] {
  if (!size) return [{ dx: 0, dy: 0 }];
  const left = Math.floor((size.w - 1) / 2);
  return Array.from({ length: size.w * size.h }, (_, i) => ({ dx: (i % size.w) - left, dy: -Math.floor(i / size.w) }));
}

/** 기준 칸의 왼쪽 위에서 건물 한가운데까지(칸). */
export function footprintCenter(size: TileSize | undefined): { x: number; y: number } {
  return size ? { x: size.w / 2 - Math.floor((size.w - 1) / 2), y: 1 - size.h / 2 } : { x: 0.5, y: 0.5 };
}

export interface TileDelta {
  readonly coord: TileCoord;
  readonly newTile: TileData;
}

export function isWildPlant(obj: TileObjectType): boolean {
  return obj === TileObjectType.WildBerry || obj === TileObjectType.WildGrain || obj === TileObjectType.WildMushroom;
}

export function isObjectSolid(obj: TileObjectType): boolean {
  return (
    obj !== TileObjectType.None &&
    obj !== TileObjectType.AlienGrass &&
    obj !== TileObjectType.Torch &&
    obj !== TileObjectType.ElectricLamp &&
    obj !== TileObjectType.ElectricFence &&
    obj !== TileObjectType.CabinDoor &&
    obj !== TileObjectType.SpikeTrap &&
    obj !== TileObjectType.StickyBog &&
    obj !== TileObjectType.StoneThrower &&
    obj !== TileObjectType.GeothermalVent &&
    obj !== TileObjectType.Planter &&
    obj !== TileObjectType.GrowTray &&
    obj !== TileObjectType.MushroomBed &&
    obj !== TileObjectType.BigGarden &&
    obj !== TileObjectType.Pipe &&
    !isWildPlant(obj)
  );
}

/** 나무의 밑동 반지름과, 나무 곁에서 몸을 치는 너비. 둘을 더해 0.5보다 작아야 나란한 나무 사이로 늘 지나간다. */
export const TRUNK = { RADIUS: 0.17, BODY: 0.32 } as const;
/** 칸 전체가 아니라 밑동만 막는 물건. 짓기와 길 찾기에서는 여전히 막힌 칸이다. */
export const isTrunk = (obj: TileObjectType): boolean => obj === TileObjectType.AlienTree || obj === TileObjectType.GlowTree || obj === TileObjectType.CrystalTree;

export function isTileSolid(tile: TileData): boolean {
  return tile.ground === GroundType.Lava || isObjectSolid(tile.object);
}

export function cloneTile(tile: TileData): TileData {
  return {
    ground: tile.ground,
    biome: tile.biome,
    object: tile.object,
    objectHp: tile.objectHp,
    objectMaxHp: tile.objectMaxHp,
    regrowTimer: tile.regrowTimer,
    regrowObject: tile.regrowObject,
    ...(tile.size ? { size: tile.size } : {}),
    ...(tile.part ? { part: tile.part } : {}),
    ...(tile.tuned ? { tuned: true } : {}),
  };
}
