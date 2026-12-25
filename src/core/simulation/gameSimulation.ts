import { ERA_NAMES, LAB_PER_SECOND, MAX_TIER, RESEARCH_EFFECT, createTech, currentEra, findResearch, researchFor, type ResearchId } from './research';
import { BUG_SPEED, DAY_EVENTS, EVENT_MAX, ROBOT_SPEED, merchantOffers, type DayEvent, type DayEventKind } from './dayEvents';
import { OUTPOST, REGIONS, isFort, isMine, outpostTargets, regionOf, type Outpost, type Region } from './outposts';
import { connectorNetwork, overloadedKeys, type Hub } from './connectors';
import { type BuildingSpec, SPECIAL_COST, TURRET_SPECIALS, isSpecial, ARMORED_HP, LINE_CAPACITY, AMMO, AMMO_COST, AMMO_NAMES, MAX_LEVEL, TURRET_STATS, WALL_UPGRADES, levelScale, upgradeCost, type AmmoKind, type BuildingMod, type TurretKind, ASSEMBLY, BENCH_NAMES, DEFENSE, PLATE_ASSEMBLY, SMELTING, CORE_LOSS, FAST_FORWARD_STEPS, GREAT_BOSS_MULT, HAND_REPAIR, buildingFor, findBuilding, isStockItem, CONNECT_RADIUS, STARTING_STOCK, STOCK_CAP, ARMOR, BUILD_SECONDS, DIRECT_BUILDINGS, ORDER_CAP, CORE_LEVEL_LOCKS, ERA_LOCKS, DRAG_BUILDINGS, buildingForItem, openedByCore, openedByEra } from './build';
import { isParkedCard } from './dawnCards';
import { FLOORS, HEART, LAKE, DEEP, floorName, type Floor, CAVE_ROOMS, caveRoomTiles, CAVE_BURROWERS, CAVE_NOISE_LIMIT, ELEVATOR_COST, ELEVATOR_TIER, OLD_CHEST_LOOT, OLD_CHEST_OFFSET, caveTiles, type ElevatorState } from './underground';
import type { CraftStation } from '../items/craftingSystem';
import { COAL_FUEL_MULT, MINER_SECONDS, GATHER_REACH, GATHER_SOURCES, MINER_STORE_MAX, MINER_WATTS, VEIN_ORES, type MinerState } from './industry';
import { NAMED_RAIDS, SIEGE_LEADER, raidEnemy, raidSize, raidTypeFor, type RaidTypeId } from './namedRaids';
import { BUFF_TOASTS, CROPS, FARM, HARVEST_YIELD, LUNCH_DASH_MULT, PIE_MINING_MULT, POT_DAMAGE_MULT, POT_FULLNESS, POT_SERVINGS, REST_CALM_SECONDS, REST_REGEN_PER_SECOND, SATIETY, SOUP_CALM_SECONDS, SOUP_REGEN_PER_SECOND, TRAY_SPEED, TRAY_WATTS, satietyMultiplier, type PlanterState, type PotState } from './farming';
import { CLAIM_BLOCKED_SECONDS, CLAIM_BUDGET } from '../net/movementPrediction';
import type { MoveAmount } from '../items/inventory';
import type { SlotRef } from './playerState';
import { extraCost, fitsExtra, foodFor, forgeText, guardMultiplier, packFor, toolFor, toolLevel, weaponFor, shelterTotal, trimSlots, withArrow, wornSlot, wornTotal, type WearStats } from '../combat/forge';
import { sameKind, SURFACE_TOP, TOP_LEVEL, Stock, clampLevel, ringLevel, withLevel, type LevelCost, type UsedLot } from '../items/materialLevel';
import { MASTERWORK, PROCESS_MAX, assembleCost, craftedByItem, craftedItem, durabilityOf, stationOf, findCrafted, findProcess, fitsPart, repairCost, wearsOut, type CraftedSpec, type ProcessSpec } from '../combat/crafted';
import { FIST, type OnHit, type WeaponDefinition } from '../combat/weaponCatalog';
import { weatherAt, type Weather } from './weather';
import { BALANCE, CORE_LEVELS, getSolarEfficiency, type Difficulty } from '../config/balance';
import {
  CORE_MODULE_ITEMS,
  CORE_FORTIFY_COST,
  CORE_UPGRADE_COSTS,
  CraftingSystem,
  type CraftingRecipe,
  CraftResult,
  ROCKET_STAGE_SPECS,
  getAssemblerRecipe,
  GEAR_SECONDS,
} from '../items/craftingSystem';
import { Inventory } from '../items/inventory';
import {
  ItemCategory,
  ItemId,
  ToolKind,
  ToolTier,
  getItemDefinition,
  getTierDisplayName,
  isPreservedOnDeath,
  isStackEmpty,
  type ItemStack,
  type Forge,
} from '../items/itemTypes';
import { getTechDefinition, type TechId } from '../items/researchCatalog';
import type { SimEventPacket } from '../net/protocol';
import {
  offsetTile,
  tileDistanceSq,
  tileEquals,
  tileKey,
  type TileCoord,
} from '../world/coords';
import { BiomeType, GroundType, TileObjectType, footprint, footprintCenter, isObjectSolid, type TileSize } from '../world/types';
import { FIRST_DAY, FIRST_DAY_DONE, FIRST_DAY_START, isFirstDay } from './firstDay';
import { PROLOGUE, PROLOGUE_START, nextPrologueWave, prologueWaveFlag } from './prologue';
import { CLIMATE, CLIMATES, CLIMATE_OF, type Climate } from './climate';
import { ANIMALS, KEEPER_ACTS, LOCAL_BEAST, WILD, crackAngles, isAnimal } from './wildlife';
import { PET, TAMABLE, petFood, petFoodName, petKey, type PetEntity, type PetRecord } from './pets';
import { CAVE, DEN, HIVE, HIVE_NAME, SITE_NAMES, WRECK, caveLayout, hiveLayout, hiveReward, hiveStage, denLayout, denReward, siteStage, wreckLayout, type ExpeditionSite, type SiteKind, type SiteMark, ROAD, TRAP, trapSpots } from './expeditions';
import { BOSS, BOSS_HINTS, BOSS_NAMES, bossForNight, bossPatternFor, bossReturns, withParticle, type BossKind } from './bosses';
import { NO_TREE, TREE_BANDS, TREE_FX, TREE_TABLE, treeNode, adoptTree, boostFor, cancelPick, fillTree, newTree, openJob, pick, pickBlock, pointsFor, pointsLeft, resetTree, settleTree, stepsOf, treeKey, unlocked, type PickBlock, type TreeState } from './statTree';
import { LESSON, LESSON_FOE, lessonKey, lessonStep, type LessonStep } from './lessons';
import { BUILD_FX, GATHER_FX, COMBAT_FX, COOK, CRAFT_FX, SKILLS, SKILL_IDS, type SkillId, thriftCost, JOB_LEVEL, SKILL_FX, STATS, STAT_XP, STAT_XP_TOP, adoptStats, carcassCut, cookLevelOf, gatherCut, isStatId, processNeed, STAT_IDS, unlockName, statLevelOf, statXpFor, PLAYER_LEVEL, levelKey, levelXpFor, playerLevelOf, type StatId } from './skills';
import { bodyTools, emptied, tileTools, toolLabel, toolOf, FINE_OF, GATHER, carcassName, carcassYields, findsOf, isGatherable, leftOf, perkYields, sureOf, unitChance, unitCount, unitSeconds, type Carcass, type GatherState, type GotCount, type Yield } from './gathering';
import { DIGGABLE, NATURAL_ROCK, glitterLoot, hiddenIn, roomCenters, roomLoot } from './mountain';
import { isCrashLayout, CARGO_LOOT, TRAINING, trainingTile, FIELD_CARGO_LOOT, createTileWithObject, getCargoCrates, getFieldCargoCrates, getFieldCargoSite, getLandmarkSites, getObjectDefinition, type WorldLayout } from '../world/worldGenerator';
import { PowerGrid, type PowerComponentStats, type PowerEvent, type PowerNodeKind } from './powerSystem';
import { WorldMap } from '../world/worldMap';
import type {
  AssemblerState,
  CoreDamagedEvent,
  CoreModuleId,
  CoreProposalState,
  CoreState,
  DeathDropBag,
  EnemyDamagedEvent,
  EnemyEntity,
  EnemyKind,
  WildKind,
  EscapeRocketState,
  FurnaceState,
  GeneratorState,
  GameStats,
  GrenadeEntity,
  MineEntity,
  SporeCloud,
  NestEntity,
  PingEvent,
  ChatEvent,
  PlayerDamagedEvent,
  PlayerRevivedEvent,
  PowerAlertEvent,
  ProjectileEntity,
  RocketEvent,
  StructureRepairedEvent,
  TurretState,
  VictorySummary,
} from './entities';
import {
  ALL_NEST_MODIFIER_IDS,
  NEST_ARCHETYPES,
  NEST_MODIFIERS,
  NEST_SIZE_CONFIGS,
  resolveArchetypeForBiome,
  type NestArchetypeId,
  type NestModifierId,
  type NestSizeTier,
} from './nestCatalog';
import {
  HOTBAR_SLOT_COUNT,
  PLAYER_COLORS,
  PlayerState,
  createEmptyInput,
  type PlayerInputState,
} from './playerState';
import { ThreatSystem, directionLabel } from './threatSystem';
import { CARD_FX, CARDS, LASTING_CARDS, drawCards, tallyVotes, type CardId } from './dawnCards';
import { carryGrowth, hasGrowth, NIGHT, attackCount, bossStrength, createNights, isBossNight, nightStrength, noiseBonus, planAttacks, planGreatRaid, strengthCap, wildAttacks, waveShare, waveTimes, type NightState, type WorkOrder } from './nightRaids';
import { evaluateAdvancements } from './advancements';
import { evaluateLore } from './lore';
import { DASH_BOOTS_MULT, GLOVES_COOLDOWN_MULT, HEART_COOLDOWN_SECONDS, HEART_HP_RATIO, RELICS, RELIC_FALLBACK, pickRelic, relicFlag, relicFoundFlag, type RelicSource } from './relics';
import { TOOL_GEAR_FX, isToolGear } from './tools';
import { SEEN_ALL, SEEN_TRACKING, seenFlag } from '../items/recipeReveal';

export const CHEST_INVENTORY_SLOTS = 16;

export enum GamePhase {
  BaseSelection = 0,
  ActiveDefense = 1,
  GameOver = 2,
  Victory = 3,
}

export interface GameSimulationOptions {
  worldLayout?: WorldLayout;
  difficulty?: Difficulty;
  hardcore?: boolean;
  localPlayerId?: string;
  localPlayerName?: string;
}

export interface TileBrokenEvent {
  /** 재료 한 칸만 챙겼고 물건은 그대로 서 있다. */
  readonly partial?: boolean;
  readonly coord: TileCoord;
  readonly objectType: TileObjectType;
  readonly drops: ReadonlyArray<{ readonly id: ItemId; readonly count: number }>;
}

export interface TileDamagedEvent {
  readonly coord: TileCoord;
  readonly hp: number;
  readonly maxHp: number;
}

export interface MeleeSwingEvent {
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
  readonly range: number;
  readonly arcRad: number;
  readonly kind: 'thrust' | 'arc';
  readonly color: string;
  readonly skill?: SkillId | 'steam';
}

export interface ExplosionEvent {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface CorePulseEvent {
  readonly coord: TileCoord;
  readonly radius: number;
}

export interface WaveWarningEvent {
  readonly waveNumber: number;
  readonly directionRad: number;
  readonly directionLabel: string;
  readonly enemyCount: number;
}

export type RaidReportEntry =
  | { readonly kind: 'structure'; readonly coord: TileCoord; readonly object: TileObjectType }
  | { readonly kind: 'wire'; readonly coord: TileCoord; readonly reason: PowerEvent['reason'] }
  | { readonly kind: 'ammo'; readonly coord: TileCoord };

export interface RaidReport {
  readonly wave: number;
  readonly entries: readonly RaidReportEntry[];
}

export interface ShotEvent {
  readonly source: 'player' | 'turret';
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
  readonly turretCoord?: TileCoord;
  readonly weaponId?: string;
}

export function isStorageObject(obj: TileObjectType): boolean {
  return obj === TileObjectType.Chest || obj === TileObjectType.RestoredWreck || obj === TileObjectType.CargoCrate;
}

function isPlayerBuiltStructure(obj: TileObjectType): boolean {
  switch (obj) {
    case TileObjectType.BuildingPart:
    case TileObjectType.WoodWall:
    case TileObjectType.StoneWallBuilt:
    case TileObjectType.Workbench:
    case TileObjectType.Chest:
    case TileObjectType.Torch:
    case TileObjectType.Furnace:
    case TileObjectType.Turret:
    case TileObjectType.Relay:
    case TileObjectType.OutpostCore:
    case TileObjectType.Generator:
    case TileObjectType.Battery:
    case TileObjectType.SolarPanel:
    case TileObjectType.OxygenGenerator:
    case TileObjectType.GeothermalGenerator:
    case TileObjectType.RocketPad:
    case TileObjectType.Assembler:
    case TileObjectType.ResearchStation:
    case TileObjectType.ReinforcedWall:
    case TileObjectType.SteelWall:
    case TileObjectType.GreatWall:
    case TileObjectType.StoneThrower:
    case TileObjectType.ElectricLamp:
    case TileObjectType.GrowTray:
    case TileObjectType.CookTable:
    case TileObjectType.HeartyPot:
    case TileObjectType.AlloyFurnace:
    case TileObjectType.AutoMiner:
    case TileObjectType.Gatherer:
    case TileObjectType.Pipe:
    case TileObjectType.GlassWall:
    case TileObjectType.VibrationSensor:
    case TileObjectType.DecoyBeacon:
    case TileObjectType.PowerSwitch:
    case TileObjectType.ElectricFence:
    case TileObjectType.DischargeCoil:
    case TileObjectType.Gate:
    case TileObjectType.SpikeTrap:
    case TileObjectType.StickyBog:
    case TileObjectType.RepairTower:
    case TileObjectType.WatchTower:
    case TileObjectType.ShieldTower:
    case TileObjectType.Core:
      return true;
    default:
      return false;
  }
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const CHAT_MAX_LENGTH = 100;

/** 전초기지를 세울 때 밀려나는 것. */
const NATURE: ReadonlySet<TileObjectType> = new Set([TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree, TileObjectType.StoneWall]);

/** 건물 크기가 생긴 뒤의 월드. 없으면 불러올 때 한 번 건물을 키운다. */
export const SIZED_FLAG = 'sized-buildings';

const POWER_SOURCE_KINDS = new Set<string>(['generator', 'battery', 'relay']);

function crateFlag(coord: TileCoord): string {
  return `crate-emptied:${coord.x},${coord.y}`;
}

/** 제작 목록이 열리는 기준이 되는 재료. */
const RECIPE_MATERIALS: ReadonlySet<ItemId> = new Set([ItemId.GrainSeed, ItemId.Spore, ...new CraftingSystem().recipes.flatMap((r) => r.ingredients.map((i) => i.id))]);

/** 습격 길찾기를 하는 코어 주변 반경과, 밤 습격이 나타나는 가장 먼 거리. */
const RAID_FIELD_RADIUS = 56;
const RAID_SPAWN_MAX = 45;
const RARE_MATERIALS: ReadonlySet<ItemId> = new Set([ItemId.NestCrystal, ItemId.BossHeart, ItemId.Crystal]);
const ORES: ReadonlySet<ItemId> = new Set([ItemId.CopperOre, ItemId.IronOre, ItemId.RareOre, ItemId.Coal, ItemId.TinOre, ItemId.Quartz]);
/** 기지 둘레의 바위 능선(초안): 거리, 개수, 호의 절반(라디안). */
const RIDGE = { RADIUS: 15, COUNT: 3, HALF: 0.45 } as const;
/** 제작소 곁에서 거들 때(초안). */
export const HELP = { REACH: 3.5, SPEED: 1.5 } as const;
const LEDGER_MAX = 80;
/** 참가자의 입력과 위치가 늦게 닿는 만큼 봐주는 시간(초). */
const CLAIM_LAG = 0.3;
/** 아슬아슬 구르기 보상(초안): 다음 공격 배수, 남는 시간, 구르기 대기 배수. */
export const DODGE = { DAMAGE: 1.8, SECONDS: 3, COOLDOWN: 0.4 } as const;

/** 벽은 업그레이드하면 종류가 바뀌므로 하나로 센다. */
const TRAPS: ReadonlySet<TileObjectType> = new Set([TileObjectType.SpikeTrap, TileObjectType.StickyBog]);
const razeKey = (spec: BuildingSpec): string => (WALLS.has(spec.object) && spec.object !== TileObjectType.GreatWall ? 'wall' : spec.id);
const WALLS: ReadonlySet<TileObjectType> = new Set([TileObjectType.WoodWall, TileObjectType.StoneWallBuilt, TileObjectType.ReinforcedWall, TileObjectType.SteelWall, TileObjectType.GreatWall, TileObjectType.GlassWall]);

/** 코어 등급이 올라야 짓는 포탑. */

const RETIRED_MODULES: ReadonlySet<TileObjectType> = new Set([TileObjectType.HangarFrame, TileObjectType.DroneHangar,
  TileObjectType.AntennaFrame, TileObjectType.Antenna, TileObjectType.GreenhouseFrame, TileObjectType.Greenhouse]);

/** 예전 저장에만 있는 함선 모듈 칸. */
export interface RemovedModules {
  readonly hangar?: { readonly stock: readonly number[] } | null;
  readonly hangarContributions?: readonly (readonly [ItemId, number])[];
  readonly antennaContributions?: readonly (readonly [ItemId, number])[];
  readonly greenhouse?: { readonly slots: readonly { readonly crop: ItemId }[] } | null;
  readonly greenhouseContributions?: readonly (readonly [ItemId, number])[];
}

/** 굴을 다시 만들 때 치워도 되는 자연물. */
const DEN_SOFT: ReadonlySet<TileObjectType> = new Set([TileObjectType.StoneWall, TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree]);

/** '굴로', '심장으로'. */
const toward = (name: string): string => (/[장층]$/.test(name) ? '으로' : '로');
/** 그 층에서 나는 재료의 가장 높은 레벨. */
const layerTop = (layer: number): number => (layer <= HEART.LAYER ? TOP_LEVEL : layer <= LAKE.LAYER ? SURFACE_TOP + 4 : layer <= DEEP.LAYER ? SURFACE_TOP + 2 : SURFACE_TOP);

const TOOL_SPENT = '도구가 다 닳았어요. 힘이 절반이고 Lv1 재료만 나와요. C의 ‘골라 만들기’에서 고치세요.';
/** 도구가 그것을 캐는 힘. 도끼는 나무, 곡괭이는 돌, 삽은 풀에 맞는다. */
function digPower(object: TileObjectType, basePower: number, toolKind: ToolKind): number {
  const wood = object === TileObjectType.AlienTree || object === TileObjectType.GlowTree || object === TileObjectType.CrystalTree
    || object === TileObjectType.AlienGrass || object === TileObjectType.WoodWall;
  const stone = DIGGABLE.has(object) || object === TileObjectType.CopperOreWall || object === TileObjectType.IronOreWall || object === TileObjectType.RareOreWall
    || object === TileObjectType.QuartzWall || object === TileObjectType.GlassWall || object === TileObjectType.StoneWallBuilt || object === TileObjectType.ReinforcedWall || object === TileObjectType.SteelWall || object === TileObjectType.BlackIronWall || object === TileObjectType.FrostIronWall || object === TileObjectType.HeartStoneWall || object === TileObjectType.GreatWall;
  if (toolKind === ToolKind.Axe) return wood ? Math.round(basePower * 1.5) : Math.max(8, Math.round(basePower * 0.5));
  if (toolKind === ToolKind.Pickaxe) return stone ? basePower : Math.max(10, Math.round(basePower * 0.5));
  if (toolKind === ToolKind.Shovel && object === TileObjectType.AlienGrass) return Math.round(basePower * 1.5);
  return basePower;
}

export class GameSimulation {
  public readonly world: WorldMap;
  public readonly players = new Map<string, PlayerState>();
  public localPlayerId: string;
  public difficulty: Difficulty;
  public hardcore: boolean;

  public readonly threat: ThreatSystem;
  private readonly signalNoise = new Map<string, number>();
  private readonly recentResearch = new Map<string, number>();
  public readonly guideFlags = new Set<string>([SIZED_FLAG]);
  public readonly planters = new Map<string, PlanterState>();
  public readonly pots = new Map<string, PotState>();
  public readonly miners = new Map<string, MinerState>();
  /** 팀 공용 창고. 코어에서 가방의 재료를 넣고, 채굴기가 바로 채운다. */
  public readonly stock = new Stock();
  public elevator: ElevatorState | null = null;
  public readonly elevatorContributions = new Map<ItemId, number>();
  private caveNoise = 0;
  public readonly landmarkSites: ReturnType<typeof getLandmarkSites>;
  private nextSurvey = 0;
  private nightRoamerTimer: number = BALANCE.NIGHT_ROAMER_INTERVAL;
  private wildTimer: number = WILD.FIRST_SPAWN_SECONDS;
  private deepTimer = 0;
  private throwers: TileCoord[] = [];
  private lessonTimer = 0;
  private treeTimer = 0;
  private readonly treeTold = new Set<string>();
  /** 연구 시간은 월드 시간이 아니라 이 시계로 잰다. */
  public clock: () => number = Date.now;
  public clockSkew = 0;
  private wildRolls = 0;
  public readonly crafting: CraftingSystem;
  public readonly chests = new Map<string, Inventory>();
  /** 함선 복원 1단계에 넣은 재료(아이템 id → 수량). 팀 공용이며 저장된다. */
  public readonly shipContributions = new Map<ItemId, number>();
  public readonly furnaces = new Map<string, FurnaceState>();
  public readonly assemblers = new Map<string, AssemblerState>();
  public readonly researchStations = new Map<string, TileCoord>();
  public readonly electricLamps = new Map<string, TileCoord>();
  public readonly vibrationSensors = new Map<string, TileCoord>();
  public readonly decoyBeacons = new Map<string, TileCoord>();
  public readonly unlockedTechs = new Set<TechId>();
  public readonly turrets = new Map<string, TurretState>();
  public readonly generators = new Map<string, GeneratorState>();
  public readonly solarPanels = new Map<string, TileCoord>();
  public readonly oxygenGenerators = new Map<string, TileCoord>();
  public readonly geothermalGenerators = new Map<string, TileCoord>();
  public readonly nests: NestEntity[] = [];
  private readonly nodeDrainMap = new Map<string, number>();
  private repairDroneTickAccum = 0;
  /** 0~1 하루 시각. 0.22~0.80 낮, 그 외 밤. 시뮬레이션이 시계의 주인이다. */
  public timeOfDay = 0.3;
  /** 착륙 후 며칠째인지(1부터). */
  public day = 1;
  public readonly power = new PowerGrid();

  public readonly enemies: EnemyEntity[] = [];
  public readonly projectiles: ProjectileEntity[] = [];
  public readonly grenades: GrenadeEntity[] = [];
  /** 길들인 동물의 몸. 저장하지 않고 `nights.pets`에서 다시 만든다. */
  public readonly pets: PetEntity[] = [];
  public readonly sporeClouds: SporeCloud[] = [];
  private sporeDamageTimer = 0;
  /** 파수꾼이 이미 깨어난 원정지. 모두 쓰러지면 guideFlags에 남는다. */
  private readonly wokenSites = new Set<string>();
  public readonly mines: MineEntity[] = [];
  public readonly dropBags: DeathDropBag[] = [];
  /** 사람이 잡은 적의 사체. 저장하지 않는다. */
  public readonly carcasses: Carcass[] = [];
  private gatherRolls = 0;
  /** 일부만 챙긴 나무·바위. 저장하지 않는다. */
  private readonly gatherGot = new Map<string, { readonly object: TileObjectType; readonly got: GotCount }>();

  public readonly exploredCells = new Set<string>();
  public readonly stats: GameStats = {
    survivedSeconds: 0,
    enemiesKilled: 0,
    wavesCleared: 0,
    structuresBuilt: 0,
    nestsDestroyed: 0,
  };

  public phase = GamePhase.BaseSelection;
  public coreCoord: TileCoord | null = null;
  public coreState: CoreState | null = null;
  public coreProposal: CoreProposalState | null = null;
  public coreBuildRadius: number = BALANCE.CORE_LV1_BUILD_RADIUS;
  public rocketState: EscapeRocketState | null = null;
  public victorySummary: VictorySummary | null = null;
  private lastRocketCountdownSec = -1;

  private nextEntityId = 1;
  private activeWaveInProgress = false;
  /** 밤마다 오는 습격과 보상 카드. 예전 저장 월드는 null이고 둥지 신호 규칙을 쓴다. */
  public nights: NightState | null = null;
  /** 이번 밤에 부서진 구조물. 새벽 결산과 자가 수리에 쓴다. */
  private raidFieldCache: { core: TileCoord; at: number; x0: number; y0: number; steps: Int16Array } | null = null;
  private readonly raidWaypoints = new WeakMap<EnemyEntity, { x: number; y: number; direct: boolean; until: number }>();
  private nightLosses: Array<{ coord: TileCoord; object: TileObjectType; vein?: TileObjectType; mod?: BuildingMod; size?: TileSize; maxHp: number; tuned?: true }> = [];
  /** 이번 틱에 코어가 깨졌다. 적을 도는 중에는 치우지 않는다. */
  private coreFell = false;
  /** 사람이 스스로 때린 건물의 피해. */
  private readonly selfHurt = new Map<string, number>();
  private readonly repairTimers = new Map<string, number>();
  /** 자동 용광로·조립기가 이번 산물에 들인 초. 저장하지 않는다. */
  private readonly workSeconds = new Map<string, number>();
  /** 투표가 동점일 때 정하는 사람. 없으면 월드를 만든 사람. */
  public captainId: string | null = null;
  /** 첫 습격까지 남은 시간. 저장을 불러오면 처음부터 다시 센다. */
  private prologueTimer: number | null = null;
  private prologueFight = 0;
  private raidEntries: RaidReportEntry[] = [];
  public latestRaidReport: RaidReport | null = null; // Session only; mirrored by StatePacket, not stored in saves.
  private readonly lastFogByPlayer = new Map<string, string>();
  private readonly pendingExploredCells: string[] = [];
  private backupOn = false;

  private readonly toastListeners = new Set<(message: string, targetPlayerId?: string) => void>();
  private readonly tileDamagedListeners = new Set<(event: TileDamagedEvent) => void>();
  /** '비어 있는 것 같아요'를 이미 알린 숨은 방. */
  private readonly hollowHints = new Set<string>();
  private readonly tileBrokenListeners = new Set<(event: TileBrokenEvent) => void>();
  private readonly corePlacedListeners = new Set<(coord: TileCoord) => void>();
  /** 자리를 비운 사람에게 전할 소식. 서버 일지가 받는다. */
  private readonly newsListeners = new Set<(text: string) => void>();
  private readonly waveReachedListeners = new Set<(waveNumber: number) => void>();
  private readonly waveWarningListeners = new Set<(event: WaveWarningEvent) => void>();
  private readonly waveClearedListeners = new Set<(waveNumber: number) => void>();
  private readonly meleeSwingListeners = new Set<(event: MeleeSwingEvent) => void>();
  private readonly explosionListeners = new Set<(event: ExplosionEvent) => void>();
  private readonly corePulseListeners = new Set<(event: CorePulseEvent) => void>();
  private readonly shotListeners = new Set<(event: ShotEvent) => void>();
  private readonly enemyDamagedListeners = new Set<(event: EnemyDamagedEvent) => void>();
  private readonly playerDamagedListeners = new Set<(event: PlayerDamagedEvent) => void>();
  private readonly structureRepairedListeners = new Set<(event: StructureRepairedEvent) => void>();
  private readonly playerRevivedListeners = new Set<(event: PlayerRevivedEvent) => void>();
  private readonly pingListeners = new Set<(event: PingEvent) => void>();
  private duskMemo: { stamp: string; lines: string[] } | null = null;
  private readonly chatListeners = new Set<(event: ChatEvent) => void>();
  private readonly lastChatAt = new Map<string, number>();
  private readonly powerEventListeners = new Set<(event: PowerAlertEvent) => void>();
  private readonly rocketEventListeners = new Set<(event: RocketEvent) => void>();
  private readonly coreDamagedListeners = new Set<(event: CoreDamagedEvent) => void>();
  private readonly milestoneListeners = new Set<() => void>();
  private readonly surveyedTerminalListeners = new Set<(coord: TileCoord, playerId: string) => void>();

  public onSurveyedTerminalUsed(listener: (coord: TileCoord, playerId: string) => void): () => void {
    this.surveyedTerminalListeners.add(listener);
    return () => this.surveyedTerminalListeners.delete(listener);
  }

  public onWorldMilestone(listener: () => void): () => void {
    this.milestoneListeners.add(listener);
    return () => this.milestoneListeners.delete(listener);
  }

  constructor(seed: number, worldRadius = 256, options: GameSimulationOptions = {}) {
    this.world = new WorldMap(seed, worldRadius, options.worldLayout);
    this.landmarkSites = getLandmarkSites(this.world.seed, this.world.generator.layout);
    this.difficulty = options.difficulty ?? 'normal';
    this.hardcore = options.hardcore ?? false;
    this.localPlayerId = options.localPlayerId ?? 'player-1';

    const localPlayer = new PlayerState(
      this.localPlayerId,
      options.localPlayerName ?? '개척자 1',
      PLAYER_COLORS[0],
      !isCrashLayout(options.worldLayout),
    );
    this.players.set(localPlayer.id, localPlayer);

    this.threat = new ThreatSystem(seed, this.difficulty);
    this.threat.setScaling(1, this.difficulty);
    this.crafting = new CraftingSystem();
    this.guideFlags.add(SEEN_TRACKING);
    if (isCrashLayout(options.worldLayout)) this.nights = createNights();
    this.world.ensureChunksAround(localPlayer.currentTileCoord, 2);
    this.revealFogAround(localPlayer.x, localPlayer.y, localPlayer.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
  }

  public get player(): PlayerState {
    const existing = this.players.get(this.localPlayerId);
    if (existing) return existing;
    const first = this.players.values().next().value;
    if (first) return first;
    const fallback = new PlayerState(this.localPlayerId, '개척자 1', PLAYER_COLORS[0], this.coreCoord === null && !this.hasShipBase);
    this.players.set(fallback.id, fallback);
    return fallback;
  }

  public get openChestCoord(): TileCoord | null {
    return this.player.openChestCoord;
  }
  public set openChestCoord(v: TileCoord | null) {
    this.player.openChestCoord = v;
  }

  public get openFurnaceCoord(): TileCoord | null {
    return this.player.openFurnaceCoord;
  }
  public set openFurnaceCoord(v: TileCoord | null) {
    this.player.openFurnaceCoord = v;
  }

  public get isWaveInProgress(): boolean {
    return this.activeWaveInProgress;
  }

  public ensureNextEntityIdAbove(id: number): void {
    if (id >= this.nextEntityId) {
      this.nextEntityId = id + 1;
    }
  }

  public consumeNewExploredCells(): string[] {
    if (this.pendingExploredCells.length === 0) return [];
    const batch = this.pendingExploredCells.slice();
    this.pendingExploredCells.length = 0;
    return batch;
  }

  public applyExploredCells(cells: readonly string[]): void {
    for (const c of cells) {
      this.exploredCells.add(c);
    }
  }

  public getPlayer(playerId?: string): PlayerState | undefined {
    return this.players.get(playerId ?? this.localPlayerId);
  }

  /** 접속한 사람 가운데 훈련장에 있지 않은 사람. 습격의 크기와 투표는 이 수로 정한다. */
  public surfaceCrew(): PlayerState[] { return this.getConnectedPlayers().filter((p) => p.layer <= 0); }

  public getConnectedPlayers(): PlayerState[] {
    const list: PlayerState[] = [];
    for (const p of this.players.values()) {
      if (p.connected) list.push(p);
    }
    return list;
  }

  /** 접속 중인 다른 사람과 이름이 겹치면 뒤에 번호를 붙인다. 스탯과 트리가 이름마다 쌓이기 때문이다. */
  private freeName(wanted: string, self?: PlayerState): string {
    const taken = new Set(this.getConnectedPlayers().filter((p) => p !== self).map((p) => p.name));
    if (!taken.has(wanted)) return wanted;
    for (let i = 2; ; i++) {
      const name = `${wanted.slice(0, 17)} ${i}`;
      if (!taken.has(name) && !(this.nights && hasGrowth(this.nights, name))) return name;
    }
  }

  /** 이름을 바꾸고 그 이름으로 쌓은 스탯·직업·트리를 함께 옮긴다. */
  public renamePlayer(p: PlayerState, name: string): void {
    const wanted = name.trim().slice(0, 20), from = p.name;
    // 번호를 붙여 준 사람이 다시 들어온 것이면 그 이름을 그대로 쓴다.
    if (!wanted || (from.startsWith(`${wanted.slice(0, 17)} `) && /^\d+$/.test(from.slice(wanted.slice(0, 17).length + 1)))) return;
    const to = this.freeName(wanted, p);
    if (to === from) return;
    if (this.nights && !hasGrowth(this.nights, to)) this.nights = carryGrowth(this.nights, from, to, [...this.players.values()].some((o) => o !== p && o.name === from));
    p.name = to;
  }

  public addOrReconnectPlayer(id: string, name?: string): PlayerState {
    const existing = this.players.get(id);
    if (existing) {
      existing.connected = true;
      if (name && name.trim()) this.renamePlayer(existing, name);
      this.revealFogAround(existing.x, existing.y, existing.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
      this.threat.setScaling(this.surfaceCrew().length, this.difficulty);
      this.emitToast(`${existing.name} 재참가! (${this.getConnectedPlayers().length}명 접속 중)`);
      return existing;
    }

    const idx = this.players.size + 1;
    let anyHasCoreKit = false;
    for (const p of this.players.values()) {
      if (p.inventory.countOf(ItemId.CoreKit) > 0) {
        anyHasCoreKit = true;
        break;
      }
    }
    const giveCoreKit = this.coreCoord === null && !anyHasCoreKit && !this.hasShipBase;
    const displayName = this.freeName(name && name.trim() ? name.trim().slice(0, 20) : `개척자 ${idx}`);
    const color = PLAYER_COLORS[(idx - 1) % PLAYER_COLORS.length];
    const p = new PlayerState(id, displayName, color, giveCoreKit);

    if (this.coreCoord) {
      const spawn = offsetTile(this.coreCoord, 0, 1);
      p.x = spawn.x + 0.5;
      p.y = spawn.y + 0.5;
      p.layer = spawn.layer;
      p.respawnCoord = spawn;
    } else {
      const offset = (this.players.size % 9) * 0.7;
      p.x = 0.5 + Math.cos(offset) * 1.1;
      p.y = 0.5 + Math.sin(offset) * 1.1;
    }

    this.players.set(id, p);
    this.world.ensureChunksAround(p.currentTileCoord, 1);
    this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.threat.setScaling(this.surfaceCrew().length, this.difficulty);
    this.emitToast(`${p.name} 합류! (${this.getConnectedPlayers().length}명 접속 중)`);
    return p;
  }

  public disconnectPlayer(id: string): void {
    const p = this.players.get(id);
    if (!p || !p.connected) return;
    p.connected = false;
    p.isMoving = false;
    p.openChestCoord = null;
    p.openFurnaceCoord = null;
    p.openCoreConsole = false;
    p.openRocketConsole = false;
    p.openAssemblerCoord = null;
    p.openResearchCoord = null;
    p.reviveProgress = 0;
    if (this.rocketState) {
      this.rocketState.boardedPlayerIds = this.rocketState.boardedPlayerIds.filter((bid) => bid !== id);
    }

    const remaining = this.surfaceCrew();
    this.threat.setScaling(Math.max(1, remaining.length), this.difficulty);

    if (this.coreProposal) {
      this.coreProposal.approvals = this.coreProposal.approvals.filter((aid) => aid !== id);
      if (this.coreProposal.proposerId === id && remaining.length === 0) {
        this.coreProposal = null;
      } else if (
        this.coreProposal.proposerId !== id &&
        remaining.length > 0 &&
        remaining.every((r) => this.coreProposal!.approvals.includes(r.id))
      ) {
        this.commitCorePlacement(this.coreProposal.coord);
      } else if (this.coreProposal.proposerId === id) {
        this.coreProposal = null;
      }
    }

    this.emitToast(`${p.name} 퇴장 (캐릭터·소지품 보존)`);
  }

  // Event subscriptions
  public onToast(listener: (message: string, targetPlayerId?: string) => void): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }
  public onTileDamaged(listener: (event: TileDamagedEvent) => void): () => void {
    this.tileDamagedListeners.add(listener);
    return () => this.tileDamagedListeners.delete(listener);
  }
  public onNews(listener: (text: string) => void): () => void {
    this.newsListeners.add(listener);
    return () => this.newsListeners.delete(listener);
  }

  private news(text: string): void {
    for (const listener of this.newsListeners) listener(text);
  }

  public onTileBroken(listener: (event: TileBrokenEvent) => void): () => void {
    this.tileBrokenListeners.add(listener);
    return () => this.tileBrokenListeners.delete(listener);
  }
  public onCorePlaced(listener: (coord: TileCoord) => void): () => void {
    this.corePlacedListeners.add(listener);
    return () => this.corePlacedListeners.delete(listener);
  }
  public onWaveTimerReached(listener: (waveNumber: number) => void): () => void {
    this.waveReachedListeners.add(listener);
    return () => this.waveReachedListeners.delete(listener);
  }
  public onWaveWarningStarted(listener: (event: WaveWarningEvent) => void): () => void {
    this.waveWarningListeners.add(listener);
    return () => this.waveWarningListeners.delete(listener);
  }
  public onWaveCleared(listener: (waveNumber: number) => void): () => void {
    this.waveClearedListeners.add(listener);
    return () => this.waveClearedListeners.delete(listener);
  }
  public onMeleeSwing(listener: (event: MeleeSwingEvent) => void): () => void {
    this.meleeSwingListeners.add(listener);
    return () => this.meleeSwingListeners.delete(listener);
  }
  public onExplosion(listener: (event: ExplosionEvent) => void): () => void {
    this.explosionListeners.add(listener);
    return () => this.explosionListeners.delete(listener);
  }
  public onCorePulse(listener: (event: CorePulseEvent) => void): () => void {
    this.corePulseListeners.add(listener);
    return () => this.corePulseListeners.delete(listener);
  }
  public onShot(listener: (event: ShotEvent) => void): () => void {
    this.shotListeners.add(listener);
    return () => this.shotListeners.delete(listener);
  }
  public onEnemyDamaged(listener: (event: EnemyDamagedEvent) => void): () => void {
    this.enemyDamagedListeners.add(listener);
    return () => this.enemyDamagedListeners.delete(listener);
  }
  public onPlayerDamaged(listener: (event: PlayerDamagedEvent) => void): () => void {
    this.playerDamagedListeners.add(listener);
    return () => this.playerDamagedListeners.delete(listener);
  }
  public onStructureRepaired(listener: (event: StructureRepairedEvent) => void): () => void {
    this.structureRepairedListeners.add(listener);
    return () => this.structureRepairedListeners.delete(listener);
  }
  public onPlayerRevived(listener: (event: PlayerRevivedEvent) => void): () => void {
    this.playerRevivedListeners.add(listener);
    return () => this.playerRevivedListeners.delete(listener);
  }
  public onChat(listener: (event: ChatEvent) => void): () => void {
    this.chatListeners.add(listener);
    return () => this.chatListeners.delete(listener);
  }

  public onPing(listener: (event: PingEvent) => void): () => void {
    this.pingListeners.add(listener);
    return () => this.pingListeners.delete(listener);
  }
  public onPowerEvent(listener: (event: PowerAlertEvent) => void): () => void {
    this.powerEventListeners.add(listener);
    return () => this.powerEventListeners.delete(listener);
  }
  public onRocketEvent(listener: (event: RocketEvent) => void): () => void {
    this.rocketEventListeners.add(listener);
    return () => this.rocketEventListeners.delete(listener);
  }
  public onCoreDamaged(listener: (event: CoreDamagedEvent) => void): () => void {
    this.coreDamagedListeners.add(listener);
    return () => this.coreDamagedListeners.delete(listener);
  }

  public dispatchRemoteEvent(ev: SimEventPacket): void {
    switch (ev.type) {
      case 'toast':
        if (!ev.targetPlayerId || ev.targetPlayerId === this.localPlayerId) {
          this.emitToast(ev.message);
        }
        break;
      case 'tile_damaged':
        this.emitTileDamaged(ev.event);
        break;
      case 'tile_broken':
        for (const l of this.tileBrokenListeners) l(ev.event);
        break;
      case 'melee_swing':
        for (const l of this.meleeSwingListeners) l(ev.event);
        break;
      case 'shot':
        for (const l of this.shotListeners) l(ev.event);
        break;
      case 'explosion':
        for (const l of this.explosionListeners) l(ev.event);
        break;
      case 'core_pulse':
        for (const l of this.corePulseListeners) l(ev.event);
        break;
      case 'wave_warning':
        for (const l of this.waveWarningListeners) l(ev.event);
        break;
      case 'enemy_damaged':
        for (const l of this.enemyDamagedListeners) l(ev.event);
        break;
      case 'player_damaged':
        for (const l of this.playerDamagedListeners) l(ev.event);
        break;
      case 'structure_repaired':
        for (const l of this.structureRepairedListeners) l(ev.event);
        break;
      case 'player_revived':
        for (const l of this.playerRevivedListeners) l(ev.event);
        break;
      case 'chat':
        for (const l of this.chatListeners) l(ev.event);
        break;
      case 'ping':
        for (const l of this.pingListeners) l(ev.event);
        break;
      case 'wave_cleared':
        for (const l of this.waveClearedListeners) l(ev.waveNumber);
        break;
      case 'power_event':
        for (const l of this.powerEventListeners) l(ev.event);
        break;
      case 'rocket_event':
        for (const l of this.rocketEventListeners) l(ev.event);
        break;
      case 'core_damaged':
        for (const l of this.coreDamagedListeners) l(ev.event);
        break;
    }
  }

  /** 팀 채팅. 저장하지 않으며, 네트워크에서 온 값이라 길이와 속도를 제한한다. */
  public sendChat(raw: unknown, playerId = this.localPlayerId, now = Date.now()): boolean {
    const p = this.players.get(playerId);
    if (!p || typeof raw !== 'string') return false;
    const text = Array.from(raw.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()).slice(0, CHAT_MAX_LENGTH).join('');
    if (!text || now - (this.lastChatAt.get(playerId) ?? -Infinity) < 500) return false;
    this.lastChatAt.set(playerId, now);
    for (const l of this.chatListeners) l({ playerId, name: p.name, color: p.color, text });
    return true;
  }

  public emitPing(x: number, y: number, playerId = this.localPlayerId, kind?: 'help'): void {
    const p = this.players.get(playerId);
    // 도와달라는 핑은 가리킨 곳이 아니라 내 자리를 알린다.
    if (kind === 'help' && p) {
      x = p.x;
      y = p.y;
      const where = this.coreCoord && p.layer === this.coreCoord.layer ? ` (${directionLabel(Math.atan2(y - this.coreCoord.y, x - this.coreCoord.x))}쪽)` : '';
      this.emitToast(`🆘 ${p.name}님이 도움을 청해요${where}`);
    }
    const ev: PingEvent = {
      ...(kind ? { kind } : {}),
      playerId,
      x,
      y,
      color: p?.color ?? '#ffe066',
    };
    if (this.hasCard('commander')) {
      for (const e of this.enemies) if (e.layer === (p?.layer ?? 0) && Math.hypot(e.x - x, e.y - y) <= CARD_FX.MARK_RADIUS) e.markSeconds = CARD_FX.MARK_SECONDS;
    }
    for (const l of this.pingListeners) l(ev);
  }

  public isWorldExplored(wx: number, wy: number, layer = 0): boolean {
    const cx = Math.floor(wx / BALANCE.FOG_CELL_SIZE);
    const cy = Math.floor(wy / BALANCE.FOG_CELL_SIZE);
    return this.exploredCells.has(`${cx},${cy},${layer}`);
  }

  public revealFogAround(worldX: number, worldY: number, layer: number, radiusTiles: number): void {
    const cellSize = BALANCE.FOG_CELL_SIZE;
    const minCx = Math.floor((worldX - radiusTiles) / cellSize);
    const maxCx = Math.floor((worldX + radiusTiles) / cellSize);
    const minCy = Math.floor((worldY - radiusTiles) / cellSize);
    const maxCy = Math.floor((worldY + radiusTiles) / cellSize);
    const rSq = radiusTiles * radiusTiles;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const centerX = (cx + 0.5) * cellSize;
        const centerY = (cy + 0.5) * cellSize;
        const dx = centerX - worldX;
        const dy = centerY - worldY;
        if (dx * dx + dy * dy <= rSq) {
          const key = `${cx},${cy},${layer}`;
          if (!this.exploredCells.has(key)) {
            this.exploredCells.add(key);
            this.pendingExploredCells.push(key);
          }
        }
      }
    }
  }

  public tick(dt: number, input: PlayerInputState, isNight = false): void {
    const inputs = new Map<string, PlayerInputState>();
    inputs.set(this.localPlayerId, input);
    this.tickMultiplayer(dt, inputs, isNight);
  }

  /** 접속한 모두가 쓰러져 아침을 기다리는 중인지. */
  public get fastForward(): boolean {
    if (!this.coreCoord || !this.nights || isFirstDay(this.guideFlags)) return false;
    const connected = this.surfaceCrew();
    return connected.length > 0 && connected.every((p) => !p.isAlive);
  }

  public tickMultiplayer(
    dt: number,
    inputs: ReadonlyMap<string, PlayerInputState>,
    isNight = false,
  ): void {
    const steps = this.fastForward ? FAST_FORWARD_STEPS : 1;
    for (let i = 0; i < steps; i++) {
      if (steps > 1 && this.nights?.started) this.nights.wiped = true;
      const wasNight = this.isNight();
      this.stepWorld(dt, inputs, isNight);
      if (this.coreFell) this.loseCore();
      else if (wasNight && !this.isNight()) this.wakeDowned();
      if (steps > 1 && !this.fastForward) break;
    }
  }

  private wakeDowned(): void {
    for (const p of this.players.values()) if (!p.isAlive) this.respawnPlayerAtCore(p, '아침이 밝았어요. 기지에서 일어났어요.');
  }

  private stepWorld(
    dt: number,
    inputs: ReadonlyMap<string, PlayerInputState>,
    isNight = false,
  ): void {
    const safeDt = dt < 0 ? 0 : dt;
    if (this.phase === GamePhase.GameOver || this.phase === GamePhase.Victory) {
      return;
    }
    const nextTime = this.timeOfDay + (safeDt * this.nightPace) / BALANCE.DAY_CYCLE_SECONDS;
    if (!this.holdsFirstDay(nextTime)) {
      this.day += Math.floor(nextTime);
      this.timeOfDay = nextTime % 1;
    }
    isNight = this.isNight();

    if (this.phase === GamePhase.ActiveDefense) {
      this.stats.survivedSeconds += safeDt;
    }

    const connected = this.getConnectedPlayers();
    const beingRevivedBy = new Map<string, PlayerState>();

    // Co-op revive pass: alive player holding E/interact within REVIVE_RADIUS pauses bleedout & revives
    for (const reviver of connected) {
      if (!reviver.isAlive) continue;
      const inp = inputs.get(reviver.id);
      if (!inp?.interactHeld) continue;
      for (const target of connected) {
        if (target.id === reviver.id || target.lifeState !== 'downed' || target.layer !== reviver.layer) {
          continue;
        }
        const dx = target.x - reviver.x;
        const dy = target.y - reviver.y;
        if (dx * dx + dy * dy <= BALANCE.REVIVE_RADIUS * BALANCE.REVIVE_RADIUS) {
          if (!beingRevivedBy.has(target.id)) {
            beingRevivedBy.set(target.id, reviver);
          }
        }
      }
    }

    for (const p of connected) {
      const inp = inputs.get(p.id) ?? createEmptyInput(p.selectedHotbarIndex);
      if (inp.moveX || inp.moveY) this.guideFlags.add('move');
      if (inp.dashPressed && p.dashCooldownTimer <= 0 && p.isAlive) {
        this.guideFlags.add('dash');
        if (!p.isDashing && this.hasCard('bombbag')) this.dropBomb(p);
      }
      if (typeof inp.suitColor === 'string' && /^#[a-f0-9]{6}$/i.test(inp.suitColor)) p.color = inp.suitColor;
      if (typeof inp.visorColor === 'string' && /^#[a-f0-9]{6}$/i.test(inp.visorColor)) p.visorColor = inp.visorColor;
      if (inp.toggleHotbarSetPressed) {
        p.toggleHotbarSet();
      } else if (inp.selectedHotbarSlot >= 0 && inp.selectedHotbarSlot < HOTBAR_SLOT_COUNT) {
        p.selectedHotbarIndex = inp.selectedHotbarSlot;
      }

      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - safeDt);
      if (p.perfectSeconds > 0) p.perfectSeconds = Math.max(0, p.perfectSeconds - safeDt);
      if (p.hurtFlashTimer > 0) p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - safeDt);
      if (p.swingCooldownTimer > 0) p.swingCooldownTimer = Math.max(0, p.swingCooldownTimer - safeDt);
      if (p.attackCooldownTimer > 0) p.attackCooldownTimer = Math.max(0, p.attackCooldownTimer - safeDt);

      const reviver = beingRevivedBy.get(p.id);
      this.updatePlayerLifecycleFor(p, safeDt, inp, reviver);

      if (p.isAlive) {
        const aimDx = inp.aimWorldX - p.x;
        const aimDy = inp.aimWorldY - p.y;
        if (aimDx * aimDx + aimDy * aimDy > 0.0001) {
          p.aimAngleRad = Math.atan2(aimDy, aimDx);
        }

        if (inp.skillPressed) this.trySkill(p, inp.skillPressed);
        this.updateMovementAndDashFor(p, safeDt, inp);
        this.acceptClaimedPosition(p, inp, safeDt);
        this.tickRush(p, safeDt);
        this.tickWhirl(p, safeDt);
        this.tickStar(p, safeDt);
        const curKey = tileKey(p.currentTileCoord);
        if (curKey !== this.lastFogByPlayer.get(p.id)) {
          this.lastFogByPlayer.set(p.id, curKey);
          this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
        }

        this.tryPickupDropBagsFor(p);
        this.validateOpenModalsFor(p);

        if (inp.interactPressed) {
          this.handleInteractFor(p, inp.aimWorldX, inp.aimWorldY);
        }
        if (inp.primaryPressed) p.gather = null;
        this.tickGather(p, safeDt);
        this.handRepair(p, safeDt, inp, beingRevivedBy);

        // 설치에 쓴 클릭은 버튼을 뗄 때까지 채굴로 이어지지 않는다.
        if (!inp.primaryHeld || inp.primaryPressed) p.primaryLocked = false;

        if (inp.primaryHeld || inp.primaryPressed) {
          const wasReady = p.attackCooldownTimer <= 0;
          const couldSwing = p.swingCooldownTimer <= 0;
          this.handlePrimaryActionFor(p, inp);
          if (p.inventory.countOf(ItemId.SwiftGloves) > 0) {
            if (wasReady) p.attackCooldownTimer *= GLOVES_COOLDOWN_MULT;
            if (couldSwing) p.swingCooldownTimer *= GLOVES_COOLDOWN_MULT;
          }
        }
      } else {
        p.rush = null;
        p.rushTimer = 0;
        p.whirlTimer = 0;
        p.starTimer = 0;
        p.riding = false;
        p.isMoving = false;
        p.gather = null;
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        if (this.rocketState) {
          this.rocketState.boardedPlayerIds = this.rocketState.boardedPlayerIds.filter((bid) => bid !== p.id);
        }
      }
    }

    this.world.tickRegrowth(safeDt);
    this.tickPlanters(safeDt, isNight);
    this.tickMiners(safeDt);
    this.tickWorkshops(safeDt);
    this.tickCave(safeDt);
    for (const p of this.getConnectedPlayers()) this.tickFood(p, safeDt, inputs.get(p.id));
    this.tickFurnaces(safeDt);
    this.tickPower(safeDt);
    this.tickAssemblers(safeDt);
    this.tickFirstDay();
    this.tickLessons(safeDt);
    this.tickTrees(safeDt);
    this.tickResearch(safeDt);
    this.tickOutposts(safeDt);
    this.tickDayEvents(safeDt);
    for (const p of this.getConnectedPlayers()) {
      if (!p.isAlive) continue;
      this.updateOxygenFor(p, safeDt);
      this.tickClimate(p, safeDt);
      if (!p.isAlive) {
        p.isMoving = false;
        p.gather = null;
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        if (this.rocketState) {
          this.rocketState.boardedPlayerIds = this.rocketState.boardedPlayerIds.filter((bid) => bid !== p.id);
        }
      }
    }
    this.tickTurrets(safeDt);
    this.tickCore(safeDt);
    this.tickRocket(safeDt);
    if ((this.phase as GamePhase) === GamePhase.Victory) {
      return;
    }
    this.tickProjectiles(safeDt);
    this.tickGrenades(safeDt);
    this.tickMines(safeDt);
    this.tickSporeClouds(safeDt);
    this.tickNightRoamers(safeDt, isNight);
    this.tickElectricalDefenses(safeDt);
    this.tickDefenseBuildings(safeDt);
    this.tickEnemies(safeDt);
    this.syncAttractedPowerDrain();
    this.tickNests(safeDt);

    const threatTick = this.tickPrologue(safeDt) ?? this.tickActivitySignal(safeDt, isNight);
    this.tickSurvey(safeDt);
    if (threatTick.warningStarted) {
      if (nextPrologueWave(this.guideFlags) === null) this.guideOnce('raid-warning', '둥지가 출격을 준비해요. 방향을 확인하고 설비를 끄거나 방어선을 준비하세요.');
      const ev: WaveWarningEvent = {
        waveNumber: this.threat.waveNumber,
        directionRad: this.threat.upcomingDirectionRad,
        directionLabel: this.threat.upcomingDirectionLabel,
        enemyCount: this.threat.upcomingEnemyCount,
      };
      const kindDesc = ev.waveNumber >= 3 ? '혼합 군단' : ev.waveNumber === 2 ? '돌격·굴착형' : '돌격형';
      const modText =
        this.hasPoweredModule('scanner') && this.threat.upcomingNestModifiers.length > 0
          ? ` [${this.threat.upcomingNestModifiers.map((m) => NEST_MODIFIERS[m].displayName).join('·')}]`
          : '';
      const raid = this.threat.upcomingRaid && NAMED_RAIDS[this.threat.upcomingRaid];
      this.emitToast(nextPrologueWave(this.guideFlags) !== null
        ? `⚠ 놈들이 함선 신호를 잡았어! ${ev.directionLabel}에서 ${ev.enemyCount}마리, ${Math.ceil(this.threat.timeUntilNextWave)}초 뒤 도착`
        : raid
        ? `⚠ ${raid.name}, ${ev.directionLabel}.${modText} ${raid.hint}`
        : `⚠ 웨이브 ${ev.waveNumber} 예고! ${ev.directionLabel}에서 ${kindDesc}${modText} ${ev.enemyCount}마리 접근`);
      for (const listener of this.waveWarningListeners) {
        listener(ev);
      }
    }

    if (threatTick.waveTriggered) {
      const triggeredWave = this.threat.waveNumber - 1;
      const count = this.threat.upcomingEnemyCount;
      const dir = this.threat.upcomingDirectionRad;
      const label = this.threat.upcomingDirectionLabel;
      const sourceNest =
        this.threat.upcomingNestId !== null
          ? this.nests.find((n) => n.id === this.threat.upcomingNestId) ?? null
          : null;
      const raidType = this.threat.upcomingRaid;
      this.spawnWave(count, dir, triggeredWave, sourceNest, sourceNest?.signalTarget, raidType);
      if (raidType) this.guideFlags.add(`raid-seen:${raidType}`);
      if (sourceNest) {
        sourceNest.wavesDispatched += 1;
      }
      if (!this.activeWaveInProgress) this.raidEntries = [];
      this.activeWaveInProgress = true;
      const kindDesc = triggeredWave >= 3 ? '혼합 군단' : triggeredWave === 2 ? '돌격·굴착형' : '돌격형';
      this.emitToast(`웨이브 ${triggeredWave} 습격 시작! (${label} ${raidType ? NAMED_RAIDS[raidType].name : kindDesc} ×${count})`);
      for (const listener of this.waveReachedListeners) {
        listener(triggeredWave);
      }
    }

    // 밤 습격은 마지막 차수까지 막아야 한 번을 막은 것이다.
    const moreWaves = !!this.nights?.started && this.nights.attacks.length > 0 && this.nights.sent < this.nights.waves;
    if (this.activeWaveInProgress && !moreWaves && !this.enemies.some((e) => !e.isNestGuard && !e.nightRoamer)) {
      this.activeWaveInProgress = false;
      this.stats.wavesCleared += 1;
      const clearedWave = Math.max(1, this.threat.waveNumber - 1);
      
      this.latestRaidReport = { wave: clearedWave, entries: this.raidEntries };
      this.raidEntries = [];
      this.emitToast('습격을 막았어요. 피해 보고에서 거점을 점검하세요.');
      for (const listener of this.waveClearedListeners) {
        listener(clearedWave);
      }
    }
  }

  private guideOnce(flag: string, text: string, playerId?: string): void {
    if (this.guideFlags.has(flag)) return;
    this.guideFlags.add(flag);
    this.emitToast(`함선 AI · ${text}`, playerId);
  }

  private tickSurvey(dt: number): void {
    this.nextSurvey -= dt;
    if (this.nextSurvey > 0) return;
    this.nextSurvey = 1;
    // 비운 화물 상자는 기록해 둔다. 참가자 화면은 자기가 연 상자만 받고, 비운 상자는 보관에 다시 쓰이기 때문이다.
    this.ensureElevator();
    for (const c of this.uncheckedCrates()) if (this.chests.get(tileKey(c))?.isEmpty) this.guideFlags.add(crateFlag(c));
    if (this.isNight() && this.coreCoord) this.guideFlags.add('night');
    if ([...this.generators.values()].some((g) => g.fuelSeconds > 0)) this.guideFlags.add('generator-running');
    if ([...this.turrets.values()].some((t) => this.getAdjacentChests(t.coord, BALANCE.TURRET_SUPPLY_RADIUS).length > 0)) this.guideFlags.add('turret-supply');
    if (this.coreCoord && [...this.power.nodes.values()].some((n) => n.kind === 'relay' && this.power.isConnected(n.id, tileKey(this.coreCoord!)))) this.guideFlags.add('relay-linked');
    for (const site of this.landmarkSites) {
      if (this.guideFlags.has(`found:${site.kind}`)) continue;
      const near = this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - site.x - .5, p.y - site.y - .5) <= 5);
      if (near) this.guideOnce(`found:${site.kind}`, `${site.label} 발견. ${site.kind === 'wreck' && this.hasShipBase ? '함선을 우클릭하면 비상 기지가 돼요.' : site.kind === 'cargo' ? '안으로 들어가 상자를 우클릭해 보세요.' : site.kind === 'wreck' || site.kind === 'ruins' ? '가까이에서 우클릭해 조사하세요.' : '지도에 위치를 기록했어요.'}`);
    }
    if (!this.guideFlags.has('nest-signal') && this.nests.some((n) => (n.agitation ?? 0) > 0)) {
      this.guideOnce('nest-signal', '둥지가 활동 신호에 반응해요. F4에서 신호 반경을 확인하세요.');
    }
    this.tickSiteGuards();
    this.tickExpeditions();
    this.noteFinds();
    evaluateAdvancements(this);
    evaluateLore(this);
  }

  /** 처음 만난 재료(제작 목록이 열린다)와 전설 장비를 월드에 적어 둔다. */
  private noteFinds(): void {
    const trackAll = !this.guideFlags.has(SEEN_ALL);
    // 채굴기·용광로가 창고로 바로 넣은 재료도 만난 것이다.
    if (trackAll) for (const [id, count] of this.stock) if (count > 0 && RECIPE_MATERIALS.has(id)) this.guideFlags.add(seenFlag(id));
    for (const p of this.getConnectedPlayers()) {
      for (let i = 0; i < p.inventory.slotCount; i++) {
        const { id } = p.inventory.getSlot(i);
        if (id === ItemId.None) continue;
        if (trackAll && RECIPE_MATERIALS.has(id)) this.guideFlags.add(seenFlag(id));
        const relic = RELICS.find((r) => r.id === id);
        if (!relic || this.guideFlags.has(relicFoundFlag(id))) continue;
        this.guideFlags.add(relicFoundFlag(id));
        this.guideFlags.add(relicFlag(id));
        this.emitToast(`★ ${p.name}님이 전설 장비를 찾았어요: ${getItemDefinition(id).displayName}`);
        for (const listener of this.milestoneListeners) listener();
      }
    }
  }

  /** 이 장소에서 나올 전설 장비 하나. 다 나온 월드에서는 티타늄 주괴를 준다. */
  private takeRelic(source: RelicSource, x: number, y: number): ItemStack {
    const relic = pickRelic(source, this.guideFlags, this.nestRand(x + this.world.seed, y));
    if (!relic) return { ...RELIC_FALLBACK };
    this.guideFlags.add(relicFlag(relic.id));
    return { id: relic.id, count: 1 };
  }

  public get expeditions(): readonly ExpeditionSite[] {
    return this.nights?.sites ?? [];
  }

  /** 괴수 굴과 추락선: 생기고, 다가가면 깨어나고, 비우면 며칠 뒤 다시 생긴다. */
  private tickExpeditions(): void {
    const n = this.nights;
    if (!n || !this.coreCoord) return;
    this.tickDen(n);
    this.tickWreck(n);
    this.tickCrystalCave(n);
    this.tickHive(n);
    this.tickSiteExtras(n);
    this.tickCaveRooms();
  }

  /** 가는 길의 짐과 그것을 지키는 놈들, 다시 생긴 원정지의 함정. */
  private tickSiteExtras(n: NightState): void {
    const core = this.coreCoord!;
    const players = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === 0);
    for (const site of n.sites ?? []) {
      if (site.cleared !== undefined) continue;
      site.road ??= this.roadSpot(core, site);
      const road = site.road;
      if (!site.stash && !site.roadQuiet) {
        const key = `road:${site.kind}:${site.visit}`;
        if (!this.enemies.some((e) => e.guardAt?.key === key)) {
          if (this.wokenSites.has(key)) {
            site.roadQuiet = true;
            this.emitToast('길목의 놈들을 쓰러뜨렸어요. 버려진 짐을 우클릭하세요.');
          } else if (players.some((p) => Math.hypot(p.x - road.x, p.y - road.y) <= ROAD.WAKE)) {
            this.spawnGuards({ x: road.x, y: road.y, key }, ROAD.GUARDS + Math.max(0, players.length - 1), 2);
            this.wokenSites.add(key);
            this.emitToast('⚠ 가는 길에 버려진 짐을 놈들이 뒤지고 있어요!');
          }
        }
      }
      trapSpots(site, this.siteRoll(site)).forEach((spot, index) => {
        if ((site.sprung ?? 0) & (1 << index)) return;
        const x = site.x + spot.dx + 0.5, y = site.y + spot.dy + 0.5;
        const victim = players.find((p) => Math.hypot(p.x - x, p.y - y) <= TRAP.REACH);
        if (!victim) return;
        site.sprung = (site.sprung ?? 0) | (1 << index);
        this.damagePlayer(TRAP.DAMAGE, victim.id);
        this.emitToast('💥 함정을 밟았어요! 바닥의 가시를 살펴요.', victim.id);
        for (const l of this.explosionListeners) l({ x, y, radius: 1.2 });
      });
    }
  }

  private spawnGuards(at: { x: number; y: number; key: string }, count: number, spread: number, layer = 0): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const x = at.x + Math.cos(angle) * spread, y = at.y + Math.sin(angle) * spread;
      const open = !this.overlapsSolid(x, y, 0.42, layer);
      this.spawnEnemy(i % 4 === 3 ? 'spore' : 'charger', open ? x : at.x, open ? y : at.y, layer, { isNestGuard: true }).guardAt = at;
    }
  }

  /** 코어와 원정지 사이의 빈 땅. 저장해 두고 다시 고르지 않는다. */
  private roadSpot(core: TileCoord, site: ExpeditionSite): { x: number; y: number } {
    const x = Math.floor(core.x + (site.x - core.x) * ROAD.AT), y = Math.floor(core.y + (site.y - core.y) * ROAD.AT);
    for (let r = 0; r <= 8; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const at = { x: x + dx, y: y + dy, layer: 0 };
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && this.world.isInBounds(at) && this.world.getTile(at).object === TileObjectType.None) return { x: at.x + 0.5, y: at.y + 0.5 };
      }
    }
    return { x: x + 0.5, y: y + 0.5 };
  }

  /** 지하의 잠긴 방 둘. 승강기를 고친 월드에 한 번 만들고, 다가가면 지키는 놈이 깨어난다. */
  private tickCaveRooms(): void {
    const elevator = this.elevator;
    if (!elevator?.open) return;
    if (!this.guideFlags.has('cave_rooms')) {
      this.guideFlags.add('cave_rooms');
      CAVE_ROOMS.forEach((room) => {
        for (const t of caveRoomTiles(elevator, room)) {
          const at = { x: t.x, y: t.y, layer: -1 };
          const tile = this.world.getTile(at);
          if (!isPlayerBuiltStructure(tile.object) && tile.object !== TileObjectType.Bedrock) this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, t.object));
        }
        const chest = new Inventory(CHEST_INVENTORY_SLOTS);
        for (const { id, count } of room.loot) chest.addItem(id, count, isStockItem(id) ? SURFACE_TOP - 1 : 1);
        this.chests.set(tileKey({ x: elevator.x + room.x, y: elevator.y + room.y, layer: -1 }), chest);
      });
    }
    this.ensureShafts();
    CAVE_ROOMS.forEach((room, i) => {
      if (this.guideFlags.has(`cave_room:${i}`)) return;
      const x = elevator.x + room.x + 0.5, y = elevator.y + room.y + 0.5;
      if (!this.getConnectedPlayers().some((p) => p.isAlive && p.layer === -1 && Math.hypot(p.x - x, p.y - y) <= 7)) return;
      this.guideFlags.add(`cave_room:${i}`);
      this.spawnGuards({ x, y, key: `cave_room:${i}` }, 3, 1.5, -1);
      this.emitToast('⚠ 잠겨 있던 방에서 뭔가 깨어났어요!');
    });
  }

  private tickDen(n: NightState): void {
    if (this.day < DEN.DAY) return;
    const site = n.sites?.find((s) => s.kind === 'den');
    if (!site) { this.foundSite('den'); return; }
    if (site.cleared !== undefined) {
      if (this.day < site.cleared + DEN.RESPAWN_DAYS) return;
      this.reopenSite(site, '괴수 굴에 새 주인이 들었');
      return;
    }
    if (this.enemies.some((e) => e.den)) return;
    if (this.someoneNear(site, DEN.WAKE)) this.wakeDen(site);
  }

  private tickWreck(n: NightState): void {
    if (this.day < WRECK.DAY) return;
    const site = n.sites?.find((s) => s.kind === 'wreck');
    if (!site) { this.foundSite('wreck'); return; }
    if (site.cleared !== undefined) {
      if (this.day < site.cleared + WRECK.RESPAWN_DAYS) return;
      this.reopenSite(site, '새 추락선이 떨어졌');
      return;
    }
    const near = this.someoneNear(site, WRECK.WAKE);
    for (let room = 0; room <= (site.opened ?? 0); room++) {
      if ((site.quiet ?? 0) & (1 << room)) continue;
      const key = `wreck:${site.visit}:${room}`;
      if (this.enemies.some((e) => e.guardAt?.key === key)) continue;
      if (this.wokenSites.has(key)) {
        site.quiet = (site.quiet ?? 0) | (1 << room);
        this.emitToast('방의 파수꾼을 모두 쓰러뜨렸어요. 상자와 문이 열려요.');
      } else if (near) this.wakeRoom(site, room, key);
    }
  }

  private tickCrystalCave(n: NightState): void {
    if (this.era < CAVE.ERA) return;
    const site = n.sites?.find((s) => s.kind === 'cave');
    if (!site) { this.foundSite('cave'); return; }
    if (site.cleared !== undefined && this.day >= site.cleared + CAVE.RESPAWN_DAYS) this.reopenSite(site, '결정 동굴에 결정이 다시 자랐');
  }

  private tickHive(n: NightState): void {
    if (this.era < HIVE.ERA) return;
    const site = n.sites?.find((s) => s.kind === 'hive');
    if (!site) { this.foundSite('hive'); return; }
    if (site.cleared !== undefined) {
      if (this.day >= site.cleared + HIVE.RESPAWN_DAYS) this.reopenSite(site, '거대 둥지에 새 여왕이 들었');
      return;
    }
    if (!this.enemies.some((e) => e.hive) && this.someoneNear(site, HIVE.WAKE)) this.wakeHive(site);
  }

  private wakeHive(site: ExpeditionSite): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const stage = hiveStage(site, this.day);
    const at = { x: site.x + 0.5, y: site.y + 0.5, key: `hive:${site.visit}` };
    const queen = this.spawnEnemy('charger', at.x, at.y, 0, { isNestGuard: true });
    // 대장의 능력치에서 시작하고, 인원 몫은 보스가 될 때 곱해진다.
    queen.hp = queen.maxHp = Math.round(queen.maxHp * SIEGE_LEADER.HP * HIVE.BOSS_HP * (1 + stage * HIVE.BOSS_HP_PER_STAGE));
    queen.attackDamage = Math.round(queen.attackDamage * SIEGE_LEADER.DAMAGE);
    queen.speed *= SIEGE_LEADER.SPEED;
    this.crownBoss(queen, 'mother', false, HIVE_NAME);
    queen.hive = true;
    queen.guardAt = at;
    const roll = this.siteRoll(site);
    for (let i = 0; i < HIVE.GUARDS + team - 1; i++) {
      const angle = (i / (HIVE.GUARDS + team - 1)) * Math.PI * 2 + roll(400);
      const x = at.x + Math.cos(angle) * 4.5, y = at.y + Math.sin(angle) * 4.5;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      this.spawnEnemy((i + site.visit) % 3 === 0 ? 'spore' : 'charger', open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true }).guardAt = at;
    }
  }

  private clearHive(): void {
    const site = this.nights?.sites?.find((s) => s.kind === 'hive');
    const core = this.coreCoord;
    if (!site || !core || site.cleared !== undefined) return;
    const hearts = hiveReward(Math.hypot(site.x - core.x, site.y - core.y), hiveStage(site, this.day));
    this.addStock(ItemId.BossHeart, hearts, this.levelAt(site.x, site.y));
    site.cleared = this.day;
    this.emitToast(`${HIVE_NAME}을 쓰러뜨렸어요! 보스의 심장 ${hearts}개가 창고로 갔어요. ${HIVE.RESPAWN_DAYS}일 뒤 새 여왕이 들어와요.`);
    this.news(`거대 둥지에서 보스의 심장 ${hearts}개를 얻었어`);
  }

  /** 동굴 안은 낮에도 어둡다. */
  public inDarkCave(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const site = this.nights?.sites?.find((s) => s.kind === 'cave');
    return !!p && !!site && p.layer === 0 && Math.hypot(p.x - site.x - 0.5, p.y - site.y - 0.5) <= CAVE.RADIUS - 0.5;
  }

  /** 광맥을 한 번 친다. 칠 때마다 무언가 몰려온다. */
  private digCaveVein(p: PlayerState, site: ExpeditionSite, mark: SiteMark): void {
    const core = this.coreCoord;
    if (!core || p.attackCooldownTimer > 0) return;
    p.attackCooldownTimer = CAVE.HIT_SECONDS;
    const mined = [...(site.mined ?? [0, 0, 0, 0])];
    mined[mark.index] = (mined[mark.index] ?? 0) + 1;
    site.mined = mined;
    this.wakeSwarm(site, mark.index * CAVE.HITS + mined[mark.index]!);
    if (mined[mark.index]! < CAVE.HITS) return;
    const done = mined.filter((hits) => hits >= CAVE.HITS).length;
    const bonus = done === CAVE.VEINS && Math.hypot(site.x - core.x, site.y - core.y) >= CAVE.FAR_BONUS_AT ? 1 : 0;
    this.addStock(ItemId.Crystal, 1 + bonus, this.levelAt(site.x, site.y));
    this.emitToast(`결정 ${1 + bonus}개가 창고로 갔어요.`);
    if (done === CAVE.VEINS) {
      site.cleared = this.day;
      this.emitToast(`동굴의 결정을 다 캤어요. ${CAVE.RESPAWN_DAYS}일 뒤 다시 자라요.`);
      this.news('결정 동굴을 다 캤어');
    }
  }

  private wakeSwarm(site: ExpeditionSite, salt: number): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const key = `cave:${site.visit}`;
    const alive = this.enemies.filter((e) => e.guardAt?.key === key).length;
    const count = Math.min(CAVE.SWARM + team - 1, CAVE.SWARM_MAX - alive);
    const at = { x: site.x + 0.5, y: site.y + 0.5, key };
    const roll = this.siteRoll(site);
    for (let i = 0; i < count; i++) {
      const angle = roll(300 + salt * 7 + i) * Math.PI * 2;
      const x = at.x + Math.cos(angle) * 3.8, y = at.y + Math.sin(angle) * 3.8;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      this.spawnEnemy((salt + i) % 4 === 0 ? 'spore' : 'charger', open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true }).guardAt = at;
    }
    if (count > 0) this.emitToast('⚠ 곡괭이 소리를 듣고 무언가 몰려와요!');
  }

  private someoneNear(site: ExpeditionSite, reach: number): boolean {
    return this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - site.x - 0.5, p.y - site.y - 0.5) <= reach);
  }

  private reopenSite(site: ExpeditionSite, what: string): void {
    delete site.cleared;
    site.born = this.day;
    site.visit += 1;
    if (site.kind === 'wreck') Object.assign(site, { opened: 0, quiet: 0, taken: 0 });
    if (site.kind === 'cave') delete site.mined;
    Object.assign(site, { stash: false, roadQuiet: false, sprung: 0, cache: false });
    this.shapeSite(site);
    this.emitToast(`도담 · ${this.sideOf({ ...site, layer: 0 })}에 ${what}어. 지도(M)를 봐.`);
    this.news(`${what}어`);
  }

  private foundSite(kind: SiteKind): void {
    const n = this.nights!, core = this.coreCoord!;
    const cfg = { den: DEN, wreck: WRECK, cave: CAVE, hive: HIVE }[kind];
    const halfW = { den: DEN.RADIUS, wreck: WRECK.HALF_W, cave: CAVE.RADIUS, hive: HIVE.RADIUS }[kind];
    const halfH = { den: DEN.RADIUS, wreck: WRECK.HALF_H, cave: CAVE.RADIUS, hive: HIVE.RADIUS }[kind];
    const roll = (i: number): number => this.nestRand(i + { den: 4211, wreck: 5323, cave: 6421, hive: 7529 }[kind], 7);
    // 바위산 속이면 들어갈 길이 없으므로 탁 트인 곳을 먼저 찾고, 없으면 조건을 늦춘다.
    for (let i = 0; i < 800; i++) {
      const angle = roll(i) * Math.PI * 2, far = cfg.NEAR + roll(i + 500) * (cfg.FAR - cfg.NEAR);
      const x = Math.floor(core.x + Math.cos(angle) * far), y = Math.floor(core.y + Math.sin(angle) * far);
      if (!this.world.isInBounds({ x: x - halfW - 1, y: y - halfH - 1, layer: 0 }) || !this.world.isInBounds({ x: x + halfW + 1, y: y + halfH + 1, layer: 0 })) continue;
      if (this.nests.some((nest) => Math.hypot(nest.x - x, nest.y - y) < 14) || this.outposts.some((o) => Math.hypot(o.x - x, o.y - y) < 24)) continue;
      if (this.landmarkSites.some((mark) => Math.hypot(mark.x - x, mark.y - y) < 16) || this.expeditions.some((o) => Math.hypot(o.x - x, o.y - y) < 24)) continue;
      let open = true;
      for (let dy = -halfH; open && dy <= halfH; dy++) for (let dx = -halfW; open && dx <= halfW; dx++) {
        const at = { x: x + dx, y: y + dy, layer: 0 };
        const object = this.world.getTile(at).object;
        // 광맥이나 지은 것 위에는 앉지 않는다. 끝내 자리가 없으면 광맥은 남겨 둔 채 그 둘레에 앉는다.
        open = !isPlayerBuiltStructure(object) && (i >= 400 || !this.world.isSolid(at) || DEN_SOFT.has(object));
      }
      if (!open || this.solidShare(x, y, halfW + 3, halfH + 3) > (i < 250 ? 0.2 : i < 600 ? 0.45 : 0.65)) continue;
      const site: ExpeditionSite = { kind, x, y, born: this.day, visit: 0 };
      (n.sites ??= []).push(site);
      this.shapeSite(site);
      const where = this.sideOf({ x, y, layer: 0 });
      this.emitToast({
        den: `도담 · ${where}에 괴수 굴이 보여. 주인을 잡으면 괴수 핵이 나와. 지도(M)를 봐.`,
        wreck: `도담 · ${where}에 추락선이 있어. 방마다 상자가 있고 고대 칩이 나와. 파수꾼 조심해.`,
        cave: `도담 · ${where}에 결정 동굴을 찾았어. 캐면 시끄러워서 뭔가 몰려올 거야.`,
        hive: `도담 · ${where}에 거대 둥지가 있어. 여왕이 보스의 심장을 품고 있어. 혼자 가지 마.`,
      }[kind]);
      this.news(`${SITE_NAMES[kind]}을 찾았어`);
      return;
    }
  }

  /** 둘레에서 막힌 칸의 비율. */
  private solidShare(x: number, y: number, halfW: number, halfH: number): number {
    let solid = 0, all = 0;
    for (let dy = -halfH; dy <= halfH; dy++) for (let dx = -halfW; dx <= halfW; dx++, all++) {
      if (this.world.isSolid({ x: x + dx, y: y + dy, layer: 0 })) solid++;
    }
    return solid / all;
  }

  private siteRoll(site: ExpeditionSite): (i: number) => number {
    return (i) => this.nestRand(i + 977 * (site.visit + 1), { den: 11, wreck: 13, cave: 17, hive: 19 }[site.kind]);
  }

  /** 추락선의 아직 안 연 문과 상자, 동굴의 남은 광맥. */
  public get siteMarks(): readonly SiteMark[] {
    const marks: SiteMark[] = [];
    for (const site of this.nights?.sites ?? []) {
      if (site.cleared !== undefined) continue;
      const at = (o: { dx: number; dy: number }) => ({ x: site.x + o.dx + 0.5, y: site.y + o.dy + 0.5 });
      if (site.kind === 'wreck') {
        const layout = wreckLayout(this.siteRoll(site));
        const locked = (index: number): boolean => !((site.quiet ?? 0) & (1 << index));
        layout.hatches.forEach((o, index) => { if (index >= (site.opened ?? 0)) marks.push({ kind: 'hatch', index, ...at(o), locked: locked(index) }); });
        layout.crates.forEach((o, index) => { if (!((site.taken ?? 0) & (1 << index))) marks.push({ kind: 'crate', index, ...at(o), locked: locked(index) }); });
      } else if (site.kind === 'cave') {
        caveLayout(this.siteRoll(site)).veins.forEach((o, index) => {
          const left = CAVE.HITS - (site.mined?.[index] ?? 0);
          if (left > 0) marks.push({ kind: 'vein', index, ...at(o), locked: false, left });
        });
      }
      if (site.road && !site.stash) marks.push({ kind: 'stash', index: 0, x: site.road.x, y: site.road.y, locked: !site.roadQuiet });
      if (site.visit > 0 && !site.cache) marks.push({ kind: 'stash', index: 1, ...at(site.kind === 'wreck' ? { dx: 0, dy: 0 } : { dx: 0, dy: -2 }), locked: false });
      trapSpots(site, this.siteRoll(site)).forEach((o, index) => { if (!((site.sprung ?? 0) & (1 << index))) marks.push({ kind: 'trap', index: index + { den: 0, wreck: 10, cave: 20, hive: 30 }[site.kind], ...at(o), locked: false }); });
    }
    return marks;
  }

  private useSiteMark(p: PlayerState, mark: SiteMark): void {
    if (mark.kind === 'stash') { this.takeStash(p, mark); return; }
    const site = this.nights?.sites?.find((s) => s.kind === (mark.kind === 'vein' ? 'cave' : 'wreck'));
    const core = this.coreCoord;
    if (!site || !core) return;
    if (mark.kind === 'vein') { this.digCaveVein(p, site, mark); return; }
    if (mark.locked) { this.emitToast('파수꾼을 먼저 쓰러뜨려야 해요.', p.id); return; }
    if (mark.kind === 'hatch') {
      const at = { x: Math.floor(mark.x), y: Math.floor(mark.y), layer: 0 };
      const tile = this.world.getTile(at);
      this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
      site.opened = mark.index + 1;
      this.emitToast('⚠ 격벽이 열렸어요. 안쪽에서 무언가 움직여요.');
      return;
    }
    site.taken = (site.taken ?? 0) | (1 << mark.index);
    if (mark.index === 0) {
      this.addStock(ItemId.IronIngot, 8, this.levelAt(site.x, site.y));
      this.addStock(ItemId.MechanicalPart, 4, this.levelAt(site.x, site.y));
      this.emitToast('상자에서 철 주괴 8개와 기계 부품 4개를 챙겼어요.');
    } else {
      const far = Math.hypot(site.x - core.x, site.y - core.y) >= WRECK.FAR_BONUS_AT;
      this.addChips(mark.index === 2 && far ? 2 : 1);
    }
    if (site.taken === (1 << WRECK.ROOMS) - 1) {
      site.cleared = this.day;
      this.emitToast(`추락선을 다 뒤졌어요. ${WRECK.RESPAWN_DAYS}일 뒤 새 배가 떨어져요.`);
      this.news('추락선을 다 뒤졌어');
    }
  }

  private takeStash(p: PlayerState, mark: SiteMark): void {
    const site = this.nights?.sites?.find((s) => s.cleared === undefined && (mark.index === 0
      ? !s.stash && s.road && s.road.x === mark.x && s.road.y === mark.y
      : !s.cache && Math.hypot(s.x + 0.5 - mark.x, s.y + 0.5 - mark.y) <= 2.5));
    if (!site) return;
    if (mark.locked) { this.emitToast('지키는 놈들을 먼저 쓰러뜨려야 해요.', p.id); return; }
    if (mark.index === 0) site.stash = true;
    else site.cache = true;
    const lv = this.levelAt(mark.x, mark.y);
    this.addStock(ItemId.Wood, 40, lv);
    this.addStock(ItemId.Stone, 40, lv);
    this.addStock(ItemId.IronIngot, 6, lv);
    this.addStock(ItemId.MechanicalPart, mark.index === 0 ? 3 : 6, lv);
    this.emitToast(`${mark.index === 0 ? '버려진 짐' : '숨겨진 짐'}에서 목재 40·돌 40·철 주괴 6·기계 부품 ${mark.index === 0 ? 3 : 6}개를 챙겼어요.`);
  }

  private wakeRoom(site: ExpeditionSite, room: number, key: string): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const middle = wreckLayout(this.siteRoll(site)).rooms[room]!;
    const at = { x: site.x + middle.dx + 0.5, y: site.y + middle.dy + 0.5, key };
    const odd: EnemyKind = site.visit % 2 ? 'spore' : 'charger';
    const kinds: EnemyKind[] = [['charger', odd], ['charger', 'spore', odd], ['tank', 'spore']][room] as EnemyKind[];
    for (let i = 1; i < team; i++) kinds.push('charger');
    kinds.forEach((kind, i) => {
      const x = at.x + (i % 2 ? 1 : -1) * 0.8 * (room === 2 ? 0.5 : 1), y = at.y + (i - (kinds.length - 1) / 2) * 0.9;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      const guard = this.spawnEnemy(kind, open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true });
      guard.guardAt = at;
      guard.hp = guard.maxHp = Math.round(guard.maxHp * (kind === 'tank' ? WRECK.KEEPER_HP : 1) * (1 + (team - 1) * WRECK.HP_PER_PLAYER));
    });
    this.wokenSites.add(key);
    this.emitToast('⚠ 배를 지키는 파수꾼이 깨어났어요!');
  }

  /** 굴의 바위나 배의 선체를 다시 쌓는다. 광맥과 사람이 지은 것은 건드리지 않는다. */
  private shapeSite(site: ExpeditionSite): void {
    const roll = this.siteRoll(site);
    const tiles = site.kind === 'den' ? denLayout(roll) : site.kind === 'hive' ? hiveLayout(roll) : site.kind === 'cave' ? caveLayout(roll).tiles : wreckLayout(roll).tiles;
    const hull = site.kind === 'wreck' ? TileObjectType.CargoBulkhead : TileObjectType.StoneWall;
    for (const { dx, dy, wall } of tiles) {
      const at = { x: site.x + dx, y: site.y + dy, layer: 0 };
      const tile = this.world.getTile(at);
      if (isPlayerBuiltStructure(tile.object) || (this.world.isSolid(at) && !DEN_SOFT.has(tile.object) && tile.object !== TileObjectType.CargoBulkhead)) continue;
      const object = wall ? hull : TileObjectType.None;
      if (object !== tile.object) this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, object));
    }
  }

  private wakeDen(site: ExpeditionSite): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const stage = siteStage(site, this.day);
    const at = { x: site.x + 0.5, y: site.y + 0.5, key: `den:${site.x},${site.y}` };
    const boss = this.spawnEnemy('tank', at.x, at.y, 0, { isNestGuard: true });
    boss.den = true;
    boss.guardAt = at;
    boss.radius = 0.7;
    boss.hp = boss.maxHp = Math.round(boss.maxHp * DEN.BOSS_HP * (1 + stage * DEN.BOSS_HP_PER_STAGE) * (1 + (team - 1) * DEN.HP_PER_PLAYER));
    boss.attackDamage = Math.round(boss.attackDamage * DEN.BOSS_DAMAGE);
    const kinds: EnemyKind[] = ['charger', 'spore', 'flyer', 'charger'];
    const count = DEN.GUARDS + stage + team - 1;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const x = at.x + Math.cos(angle) * 2, y = at.y + Math.sin(angle) * 2;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      this.spawnEnemy(kinds[(i + site.visit) % kinds.length]!, open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true }).guardAt = at;
    }
    this.emitToast('⚠ 굴의 주인이 깨어났어요!');
  }

  private clearDen(): void {
    const site = this.nights?.sites?.find((s) => s.kind === 'den');
    const core = this.coreCoord;
    if (!site || !core || site.cleared !== undefined) return;
    const cores = denReward(site, this.day, Math.hypot(site.x - core.x, site.y - core.y));
    site.cleared = this.day;
    this.addStock(ItemId.NestCrystal, cores, this.levelAt(site.x, site.y));
    this.emitToast(`괴수 굴을 비웠어요! 괴수 핵 ${cores}개가 창고로 갔어요. ${DEN.RESPAWN_DAYS}일 뒤 다시 생겨요.`);
    this.news('괴수 굴을 비웠어');
  }

  /** 아직 다 비우지 않은 화물칸 원정지에 다가가면 파수꾼이 깨어난다. */
  private tickSiteGuards(): void {
    if (!this.coreCoord) return;
    const field = getFieldCargoSite(this.world.seed, this.world.generator.layout);
    for (const site of field ? [field] : []) {
      const key = `guards:${site.x},${site.y}`;
      if (this.guideFlags.has(key) || this.enemies.some((e) => e.guardAt?.key === key)) continue;
      if (this.wokenSites.has(key)) {
        this.guideFlags.add(key);
        this.emitToast('원정지의 파수꾼을 모두 쓰러뜨렸어요. 이제 상자를 살펴보세요.');
        continue;
      }
      const near = this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - site.x, p.y - site.y) <= BALANCE.SITE_GUARD_WAKE_RADIUS);
      if (!near || getFieldCargoCrates(this.world.seed, this.world.generator.layout).every((c) => this.chests.get(tileKey({ ...c, layer: 0 }))?.isEmpty)) continue;
      const kinds: EnemyKind[] = (this.coreState?.level ?? 1) >= 2 ? ['flyer', 'flyer', 'flyer'] : ['flyer', 'flyer'];
      const at = { x: site.x + 0.5, y: site.y + 4.5, key };
      kinds.forEach((kind, i) => {
        const x = at.x + (i - (kinds.length - 1) / 2) * 1.8;
        const y = this.overlapsSolid(x, at.y, 0.42, 0) ? at.y + 1.5 : at.y;
        this.spawnEnemy(kind, x, y, 0, { isNestGuard: true }).guardAt = at;
      });
      this.wokenSites.add(key);
      this.emitToast('⚠ 원정지를 지키는 파수꾼이 있어요!');
    }
  }

  private tickNightRoamers(dt: number, night: boolean): void {
    if (!night || !this.coreCoord) {
      for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].nightRoamer) this.enemies.splice(i, 1);
      this.nightRoamerTimer = BALANCE.NIGHT_ROAMER_INTERVAL;
      return;
    }
    this.nightRoamerTimer -= dt;
    if (this.nightRoamerTimer > 0) return;
    this.nightRoamerTimer = BALANCE.NIGHT_ROAMER_INTERVAL;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.nightRoamer && !this.getConnectedPlayers().some((p) => p.isAlive && p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) < 25)) this.enemies.splice(i, 1);
    }
    const explorers = this.getConnectedPlayers().filter((p) => p.isAlive && this.world.getTile(p.currentTileCoord).biome !== BiomeType.LandingPlains);
    for (const p of explorers) {
      if (p.layer !== 0 || this.enemies.filter((e) => e.nightRoamer).length >= 4 || this.enemies.some((e) => e.nightRoamer && e.layer === p.layer && Math.hypot(e.x - p.x, e.y - p.y) < 13)) continue;
      const angle = this.nestRand(Math.floor(p.x + p.y), Math.floor(this.threat.elapsedActiveTime)) * Math.PI * 2;
      for (let i = 0; i < 8; i++) {
        const x = p.x + Math.cos(angle + i * Math.PI / 4) * 8;
        const y = p.y + Math.sin(angle + i * Math.PI / 4) * 8;
        const tile = { x: Math.floor(x), y: Math.floor(y), layer: p.layer };
        if (!this.world.isInBounds(tile) || this.world.getTile(tile).biome === BiomeType.LandingPlains || this.overlapsSolid(x, y, .4, p.layer) || this.isInBuildArea(tile)) continue;
        this.spawnEnemy(this.roamerKind(tile), x, y, p.layer).nightRoamer = true;
        this.guideOnce('roamer', '야행성 개체가 나타났어요. 착륙 평원은 배회 개체가 들어오지 않아요.');
        break;
      }
    }
  }

  /** 코어 Lv2부터는 지형에 맞는 다른 종도 돌아다닌다. */
  private roamerKind(tile: TileCoord): EnemyKind {
    if ((this.coreState?.level ?? 1) < 2) return 'charger';
    const { biome } = this.world.getTile(tile);
    const roll = this.nestRand(tile.x, tile.y + this.day);
    if (roll < 0.4) return 'charger';
    return biome === BiomeType.DeepRocks ? 'tank' : biome === BiomeType.GlowingForest ? 'spore' : 'flyer';
  }

  private tickElectricalDefenses(dt: number): void {
    for (const n of this.power.nodes.values()) {
      if (n.kind !== 'fence' && n.kind !== 'coil') continue;
      n.pulseCooldown = Math.max(0, (n.pulseCooldown ?? 0) - dt);
      if (n.pulseCooldown > 0 || this.power.satisfactionOf(n.id) < .999) continue;
      if (this.nights && !this.isLinked({ x: Math.floor(n.x), y: Math.floor(n.y), layer: Number(n.id.split(',')[2]) })) continue;
      const coil = n.kind === 'coil';
      const layer = Number(n.id.split(',')[2]);
      const radius = coil ? BALANCE.COIL_SHOCK_RADIUS : BALANCE.FENCE_SHOCK_RADIUS;
      const targets = this.enemies.filter((e) => e.layer === layer && !e.burrowed && !e.wild && (coil || e.kind !== 'flyer') && Math.hypot(n.x - e.x, n.y - e.y) <= radius + (coil ? 0 : e.radius));
      if (!targets.length) continue;
      n.pulseCooldown = coil ? BALANCE.COIL_SHOCK_COOLDOWN : BALANCE.FENCE_SHOCK_COOLDOWN;
      for (const e of targets) {
        e.shockSeconds = coil ? 1 : 1.3;
        e.shockStun = coil;
        this.damageEnemy(e, coil ? BALANCE.COIL_SHOCK_DAMAGE : BALANCE.FENCE_SHOCK_DAMAGE, 0, 0);
      }
      if (coil) {
        for (const p of this.getConnectedPlayers()) if (p.layer === layer && Math.hypot(n.x - p.x, n.y - p.y) <= radius) this.damagePlayer(BALANCE.COIL_FRIENDLY_DAMAGE, p.id);
        for (const l of this.explosionListeners) l({ x: n.x, y: n.y, radius });
      }
    }
  }

  private addSignalNoise(coord: TileCoord, amount: number): void {
    const key = tileKey(coord);
    this.signalNoise.set(key, Math.min(BALANCE.SIGNAL_NOISE_LIMIT, (this.signalNoise.get(key) ?? 0) + amount));
  }

  /** 첫 두 번의 습격이 남아 있으면 둥지 신호 대신 진행한다. 해당 없으면 null. */
  private tickPrologue(dt: number): { warningStarted: boolean; waveTriggered: boolean } | null {
    const t = this.threat;
    const index = nextPrologueWave(this.guideFlags);
    if (index === null || !this.coreCoord || !this.coreState) return null;
    t.signalSources = [];
    t.signalCircles = [];
    t.isWarningActive = false;
    t.upcomingNestId = null;
    t.upcomingRaid = null;
    // 앞 습격을 다 막은 뒤에 다음을 센다.
    if (this.activeWaveInProgress && (this.prologueFight += dt) < PROLOGUE.MAX_FIGHT_SECONDS) return { warningStarted: false, waveTriggered: false };
    const [seconds, base] = PROLOGUE.WAVES[index]!;
    const first = this.prologueTimer === null;
    this.prologueTimer = (this.prologueTimer ?? seconds) - dt;
    // 예고 방향과 실제로 오는 길이 같도록 셀 때마다 뚫린 방향을 쓴다.
    if (first) t.upcomingDirectionRad = this.openApproach(t.upcomingDirectionRad).angle;
    const angle = t.upcomingDirectionRad;
    t.upcomingDirectionLabel = directionLabel(angle);
    t.upcomingEnemyCount = Math.max(1, Math.round(base * t.getEnemyScaleMultiplier()));
    t.timeUntilNextWave = Math.max(0, this.prologueTimer);
    t.isWarningActive = this.prologueTimer > 0;
    if (this.prologueTimer > 0) return { warningStarted: first, waveTriggered: false };
    this.prologueTimer = null;
    this.guideFlags.add(prologueWaveFlag(index));
    // 평소 습격처럼 번호를 세지는 않아, 이후 첫 둥지 습격은 여전히 1번이다.
    for (let i = 0; i < t.upcomingEnemyCount; i++) {
      const from = this.openApproach(angle + (i - (t.upcomingEnemyCount - 1) / 2) * 0.12);
      const enemy = this.spawnEnemy('charger', from.x, from.y, this.coreCoord.layer, { isNestGuard: false });
      enemy.hp = enemy.maxHp = PROLOGUE.ENEMY_HP;
      enemy.attackDamage = PROLOGUE.ENEMY_DAMAGE;
    }
    this.prologueFight = 0;
    this.activeWaveInProgress = true;
    this.raidEntries = [];
    this.emitToast(`습격 시작! ${t.upcomingDirectionLabel}에서 ${t.upcomingEnemyCount}마리`);
    return { warningStarted: false, waveTriggered: false };
  }

  /** 원하는 방향에서 가장 가까우면서, 기지까지 곧게 걸어올 수 있는 출발점. */
  private openApproach(preferred: number): { angle: number; x: number; y: number } {
    const core = this.coreCoord!;
    const cx = core.x + 0.5;
    const cy = core.y + 0.5;
    for (let distance = PROLOGUE.SPAWN_DISTANCE; distance >= 6; distance -= 3) {
      for (let turn = 0; turn <= 16; turn++) {
        const angle = preferred + (turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * (Math.PI / 8);
        let clear = true;
        // 모퉁이에 걸리지 않게 몸보다 넉넉한 폭으로 본다.
        for (let d = 1.6; d <= distance && clear; d += 0.2) {
          clear = !this.overlapsSolid(cx + Math.cos(angle) * d, cy + Math.sin(angle) * d, BALANCE.CHARGER_RADIUS + 0.2, core.layer);
        }
        if (clear) return { angle, x: cx + Math.cos(angle) * distance, y: cy + Math.sin(angle) * distance };
      }
    }
    return { angle: preferred, x: cx + Math.cos(preferred) * 6, y: cy + Math.sin(preferred) * 6 };
  }

  private tickActivitySignal(dt: number, night: boolean): { warningStarted: boolean; waveTriggered: boolean } {
    const t = this.threat;
    const none = { warningStarted: false, waveTriggered: false };
    if (!this.coreCoord || !this.coreState || !t.isActive) {
      t.signalSources = [];
      return none;
    }
    t.elapsedActiveTime += dt;
    const core = this.coreCoord;
    const anchors: Array<{ coord: TileCoord; radius: number; noise: number }> = [{ coord: core, radius: BALANCE.SIGNAL_CORE_RADIUS[this.coreState.level - 1], noise: 0 }];
    for (const n of this.power.nodes.values()) {
      if (n.kind !== 'relay' || this.power.satisfactionOf(n.id) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const coord = { x: Math.floor(n.x), y: Math.floor(n.y), layer: core.layer };
      if (Math.hypot(coord.x - core.x, coord.y - core.y) > this.coreBuildRadius &&
          anchors.slice(1).every((a) => Math.hypot(a.coord.x - coord.x, a.coord.y - coord.y) >= BALANCE.RELAY_BUILD_RADIUS)) {
        anchors.push({ coord, radius: BALANCE.SIGNAL_OUTPOST_RADIUS, noise: 0 });
      }
    }
    const closest = (x: number, y: number) => anchors.reduce((best, a) =>
      Math.hypot(a.coord.x + .5 - x, a.coord.y + .5 - y) < Math.hypot(best.coord.x + .5 - x, best.coord.y + .5 - y) ? a : best);
    const sources = new Map<string, { coord: TileCoord; anchor: typeof anchors[number]; power: number; machinery: number; noise: number }>();
    const addSource = (x: number, y: number, kind: 'power' | 'machinery' | 'noise', amount: number) => {
      if (amount <= 0) return;
      const coord = { x: Math.floor(x), y: Math.floor(y), layer: core.layer };
      const key = tileKey(coord);
      let source = sources.get(key);
      if (!source) {
        source = { coord, anchor: closest(x, y), power: 0, machinery: 0, noise: 0 };
        sources.set(key, source);
      }
      source[kind] += amount;
      if (kind === 'noise') source.anchor.noise += amount;
      else source.anchor.radius += amount;
    };
    for (const n of this.power.nodes.values()) {
      const sat = this.power.satisfactionOf(n.id);
      if (sat < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      addSource(n.x, n.y, 'power', n.demandWatts * sat * BALANCE.SIGNAL_RADIUS_PER_WATT);
    }
    for (const f of this.furnaces.values()) {
      if (f.fuel > 0 && f.inputCount > 0 && f.progress > 0) addSource(f.coord.x + .5, f.coord.y + .5, 'machinery', BALANCE.SIGNAL_MACHINE_RADIUS);
    }
    for (const a of this.assemblers.values()) {
      if (a.status === 'working') addSource(a.coord.x + .5, a.coord.y + .5, 'machinery', BALANCE.SIGNAL_MACHINE_RADIUS);
    }
    for (const [key, seconds] of this.recentResearch) {
      if (seconds <= dt) { this.recentResearch.delete(key); continue; }
      this.recentResearch.set(key, seconds - dt);
      const n = this.power.nodes.get(key);
      if (n && this.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION) addSource(n.x, n.y, 'machinery', BALANCE.SIGNAL_MACHINE_RADIUS);
    }
    for (const [key, amount] of this.signalNoise) {
      const next = amount - BALANCE.SIGNAL_NOISE_DECAY * dt;
      if (next <= 0) { this.signalNoise.delete(key); continue; }
      this.signalNoise.set(key, next);
      const [x, y, layer] = key.split(',').map(Number);
      if (layer !== core.layer) continue;
      addSource(x! + .5, y! + .5, 'noise', next);
    }
    const dayScale = night ? BALANCE.SIGNAL_NIGHT_MULTIPLIER : 1;
    t.signalCircles = anchors.map(({ coord, radius, noise }) => ({
      x: coord.x + .5, y: coord.y + .5, layer: coord.layer,
      radius: (radius + Math.min(BALANCE.SIGNAL_NOISE_LIMIT, noise)) * dayScale,
    }));
    t.signalSources = Array.from(sources.values(), ({ coord, anchor, power, machinery, noise }) => ({
      coord, anchor: anchor.coord,
      power: power * dayScale,
      machinery: machinery * dayScale,
      // When noise hits its cap, divide its effective radius among the contributing tiles.
      noise: noise * (anchor.noise > BALANCE.SIGNAL_NOISE_LIMIT ? BALANCE.SIGNAL_NOISE_LIMIT / anchor.noise : 1) * dayScale,
    }));
    this.tickCarcasses(dt);
    this.tickWildlife(dt);
    this.tickDeep(dt);
    this.tickPets(dt);
    if (this.nights) {
      // 소음은 습격을 부르지 않고 그 밤의 적 수만 늘린다.
      const extra = t.signalSources.reduce((sum, s) => sum + s.power + s.machinery + s.noise, 0) / dayScale;
      this.tickNights(this.nights, dt, extra);
      return none;
    }
    const previousId = t.isWarningActive ? t.upcomingNestId : null;
    let pending: NestEntity | undefined;
    let triggered: NestEntity | undefined;
    if (t.debugWaveDelay !== null) {
      t.debugWaveDelay -= dt;
      const target = this.nests.find((n) => n.id === t.upcomingNestId) ?? this.nests[0];
      if (target) { target.signalWarning = Math.max(0, t.debugWaveDelay + dt); target.signalCooldown = 0; target.signalTarget = core; }
      if (t.debugWaveDelay <= 0 || !target) t.debugWaveDelay = null;
    }
    for (const n of this.nests) {
      if ((n.signalCooldown ?? 0) > 0) { n.signalCooldown = Math.max(0, n.signalCooldown! - dt); continue; }
      if (n.signalWarning !== undefined) {
        n.signalWarning = Math.max(0, n.signalWarning - dt);
        if (n.signalWarning === 0 && !triggered) triggered = n;
        if (!pending || n.signalWarning < pending.signalWarning!) pending = n;
        continue;
      }
      let depth = 0, target: TileCoord | undefined;
      for (const circle of t.signalCircles) {
        if (n.layer !== circle.layer) continue;
        const overlap = 1 - Math.hypot(n.x - circle.x, n.y - circle.y) / circle.radius;
        if (overlap <= depth) continue;
        depth = overlap; target = { x: Math.floor(circle.x), y: Math.floor(circle.y), layer: circle.layer };
      }
      n.agitation = Math.max(0, Math.min(100, (n.agitation ?? 0) + dt * (target
        ? BALANCE.SIGNAL_NEST_GAIN * (1 + depth) * t.getThreatRateMultiplier() * (this.weather === 'rain' ? BALANCE.WEATHER_RAIN_NEST_GAIN_MULTIPLIER : 1)
        : -BALANCE.SIGNAL_NEST_DECAY)));
      if (n.agitation >= 100 && target) {
        n.signalTarget = target; n.signalWarning = t.warningSeconds;
        if (!pending || n.signalWarning < pending.signalWarning!) pending = n;
      }
    }
    t.threatLevel = Math.max(0, ...this.nests.map((n) => n.agitation ?? 0));
    const next = triggered ?? pending;
    t.isWarningActive = !!pending && !triggered;
    t.timeUntilNextWave = next?.signalWarning ?? 0;
    t.upcomingNestId = next?.id ?? null;
    if (next) {
      t.setUpcomingFromNest(next, next.signalTarget ?? core, t.waveNumber);
      t.upcomingRaid = raidTypeFor(next, this.coreState?.level ?? 1, t.waveNumber);
      if (t.upcomingRaid) t.upcomingEnemyCount = raidSize(t.upcomingRaid, t.upcomingEnemyCount, !this.guideFlags.has(`raid-seen:${t.upcomingRaid}`));
    } else t.upcomingRaid = null;
    if (triggered) {
      triggered.signalWarning = undefined; triggered.agitation = 0; triggered.signalCooldown = BALANCE.SIGNAL_NEST_COOLDOWN;
      t.waveNumber += 1;
    }
    return { warningStarted: !!pending && !triggered && previousId !== pending.id, waveTriggered: !!triggered };
  }

  /** 창고에 작물이 넉넉하면 해가 질 때 모두 먹고 그 밤 동안 힘을 낸다. */
  private serveNightMeal(n: NightState): void {
    const need = FARM.MEAL * Math.max(1, this.surfaceCrew().length);
    const eat = (id: ItemId): boolean => {
      if ((this.stock.get(id) ?? 0) < need) return false;
      this.stock.set(id, this.stock.get(id)! - need);
      return true;
    };
    n.meal = { grain: eat(ItemId.Grain), mushroom: eat(ItemId.Mushroom) };
    if (n.meal.grain || n.meal.mushroom) this.guideFlags.add('meal');
    const effects = [n.meal.grain ? '덜 아프고' : '', n.meal.mushroom ? '쉬면 빨리 나아요' : ''].filter(Boolean);
    if (effects.length) this.emitToast(`밤참을 먹었어요. 오늘 밤은 ${effects.join(' ')}${n.meal.mushroom ? '' : ' 버텨요'}.`);
  }

  private nightMeal(kind: 'grain' | 'mushroom'): boolean {
    return !!this.nights?.started && !!this.nights.meal?.[kind];
  }

  private tickNights(n: NightState, dt: number, extraSignal: number): void {
    const t = this.threat;
    if (t.debugWaveDelay !== null) {
      t.debugWaveDelay = null;
      if (!this.isNight()) this.timeOfDay = NIGHT.DUSK;
    }
    this.tickDawnVote(n, dt);
    const night = this.isNight();
    // 해가 진 뒤로 흐른 초. 낮에는 밤 길이를 넘긴다.
    const elapsed = ((this.timeOfDay - NIGHT.DUSK + 1) % 1) * BALANCE.DAY_CYCLE_SECONDS;
    const raiders = (): number => this.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer).length;

    if (!n.started) {
      // 연습 습격이 늦게 끝나도 그 밤을 거르지 않는다. 밤에 정해지면 준비할 시간을 잠깐 준다.
      if (!n.planned && !isFirstDay(this.guideFlags) && (!night || elapsed < NIGHT.LATE_PLAN_SECONDS)) {
        this.planNight(n);
        if (n.planned && (night || this.timeOfDay >= NIGHT.PLAN_UNTIL)) n.hold = NIGHT.LATE_WARN_SECONDS;
      }
      if (n.planned) {
        n.noise = noiseBonus(n.night, extraSignal) * (this.hasCard('dim') ? CARD_FX.DIM_NOISE : 1);
        if (night) {
          n.started = true;
          n.fell = false;
          n.wiped = false;
          n.killsAt = this.stats.enemiesKilled;
          n.tally = {};
          this.nightLosses = [];
          this.raidOutposts(n);
          this.serveNightMeal(n);
        }
      }
    }
    // 둥지가 사라진 방향에서는 오지 않는다.
    const gone = n.attacks.filter((a) => a.nestId >= 0 && !this.nests.some((nest) => nest.id === a.nestId));
    if (gone.length) {
      n.attacks = n.attacks.filter((a) => !gone.includes(a));
      const rest = n.attacks.length ? '' : n.started ? ' 더 올 적이 없어요.' : ' 오늘 밤은 조용해요.';
      this.emitToast(`${gone.map((a) => a.directionLabel).join('·')} 둥지가 사라져 그쪽 습격이 없어졌어요.${rest}`);
    }

    const times = waveTimes(n.waves);
    if (n.started) {
      n.hold = Math.max(0, n.hold - dt);
      if (!n.attacks.length) n.sent = n.waves;
      if (n.sent < n.waves && elapsed >= times[n.sent]! && n.hold <= 0) this.sendNightWave(n);
      n.remaining = raiders();
      if (elapsed >= NIGHT.SECONDS && n.sent >= n.waves) {
        if (n.remaining && elapsed < NIGHT.SECONDS + NIGHT.RETREAT_SECONDS) return this.showNextWave(n, null);
        if (n.remaining) {
          for (let i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i]!.isNestGuard && !this.enemies[i]!.nightRoamer) this.enemies.splice(i, 1);
          this.emitToast('해가 뜨자 남은 적이 물러갔어요.');
        }
        this.endNight(n);
        return this.showNextWave(n, null);
      }
    }

    if (!n.planned || !n.attacks.length || n.sent >= n.waves) return this.showNextWave(n, null);
    const seconds = n.started ? Math.max(n.hold, (times[n.sent]! - elapsed) / this.nightPace) : BALANCE.DAY_CYCLE_SECONDS - elapsed + times[0]!;
    const early = this.watching ? DEFENSE.WATCH_WARN : 0;
    this.showNextWave(n, seconds, n.started ? !n.remaining || seconds <= 10 + early : seconds <= NIGHT.WARN_SECONDS + times[0]! + early);
  }

  /** 경고 배너·화살표·음악이 읽는 값을 다음 차수에 맞춘다. */
  private showNextWave(n: NightState, seconds: number | null, warn = false): void {
    const t = this.threat;
    const main = n.attacks[0];
    const wasWarning = t.isWarningActive;
    t.threatLevel = 0;
    t.isWarningActive = warn && seconds !== null && !!main;
    t.timeUntilNextWave = seconds ?? 0;
    t.upcomingNestId = main?.nestId ?? null;
    t.upcomingRaid = main?.raid ?? null;
    if (!main) return;
    t.upcomingDirectionRad = main.directionRad;
    t.upcomingDirectionLabel = [...new Set(n.attacks.map((a) => a.directionLabel))].join('·');
    t.upcomingEnemyCount = this.nightWaveCounts(n, n.sent).reduce((a, b) => a + b, 0);
    t.upcomingNestModifiers = n.night > 5
      ? [...new Set(n.attacks.flatMap((a) => this.nests.find((nest) => nest.id === a.nestId)?.modifiers ?? []))] : [];
    if (!t.isWarningActive || wasWarning || n.started) return;
    this.emitToast(`⚠ 곧 밤이에요! ${this.describeAttacks(n)}. ${this.turrets.size ? '포탑과 벽을 확인하세요.' : '창을 들고 기지 곁을 지키세요.'}`);
    const ev: WaveWarningEvent = {
      waveNumber: t.waveNumber, directionRad: main.directionRad, directionLabel: t.upcomingDirectionLabel, enemyCount: t.upcomingEnemyCount,
    };
    for (const listener of this.waveWarningListeners) listener(ev);
  }

  private describeAttacks(n: NightState): string {
    return n.attacks.map((a) => `${a.directionLabel} ${a.raid ? NAMED_RAIDS[a.raid].name : '돌격형'}`).join(', ');
  }

  private planNight(n: NightState): void {
    Object.assign(n, { planned: true, sent: 0, waves: n.night > 5 || isBossNight(n.night) ? 3 : 2, damaged: false, lost: false, hold: 0 });
    const rand = (i: number): number => this.nestRand(i + 701, n.night);
    this.checkGreatDeadline(n);
    const seen = (raid: RaidTypeId): boolean => this.guideFlags.has(`raid-seen:${raid}`);
    const strength = nightStrength(n.night, strengthCap(n.tier ?? 0));
    if (n.great) n.attacks = planGreatRaid(n.tier ?? 0, this.nests, this.coreCoord!, rand);
    else {
      const hasNest = this.nests.some((nest) => nest.layer === this.coreCoord!.layer);
      n.attacks = hasNest ? planAttacks(n.night, this.nests, this.coreCoord!, seen, rand, strength)
        : wildAttacks(n.night, this.coreCoord!, seen, rand, strength);
    }
    if (n.great) n.waves = 3;
    this.planOutpostRaids(n);
    // 오래 둔 둥지는 본진으로도 습격대를 보낸다.
    for (const nest of this.nests) {
      if (!nest.born || this.day - nest.born < OUTPOST.NEST_RAID_DAYS || n.attacks.some((a) => a.nestId === nest.id)) continue;
      const directionRad = Math.atan2(nest.y - this.coreCoord!.y - 0.5, nest.x - this.coreCoord!.x - 0.5);
      n.attacks.push({ nestId: nest.id, directionRad, directionLabel: directionLabel(directionRad), raid: 'rush', firstTime: false, size: 8 });
    }
    n.raided = n.attacks.length > 0 || !!n.raidOn?.length;
    if (n.attacks.length) this.emitToast(`함선 AI · 오늘 밤(${n.great ? '대습격' : `${n.night}번째`})은 ${this.describeAttacks(n)}. 지도(M)에서 방향을 확인하세요.`);
  }

  /** 대습격을 너무 오래 미루면 그날 밤 저절로 온다. 계획을 세우는 낮에 알린다. */
  private checkGreatDeadline(n: NightState): void {
    // 처음 보는 월드: 새 월드는 25번째 밤, 기한이 지난 예전 월드는 며칠 뒤, 이미 깬 팀은 지금부터 다시 센다.
    n.greatDue ??= (n.tier ?? 0) > 0 ? n.night + NIGHT.GREAT_DEADLINE
      : n.night < NIGHT.GREAT_DEADLINE ? NIGHT.GREAT_DEADLINE : n.night + NIGHT.GREAT_GRACE;
    if (n.great || (n.tier ?? 0) >= MAX_TIER || n.night < n.greatDue) return;
    Object.assign(n, { great: true, forced: true, greatVotes: [] });
    this.news('대습격을 오래 미뤄서 저절로 몰려왔어');
    this.emitToast('⚠ 더는 미룰 수 없어요! 오늘 밤 대습격이 저절로 와요.');
  }

  /** 카드가 바꾼 오늘 밤의 적 수 배율. */
  private get nightEnemyScale(): number {
    return this.threat.getEnemyScaleMultiplier() * (this.hasCard('blood') ? CARD_FX.BLOOD_ENEMIES : 1)
      * (this.hasCard('silence') ? CARD_FX.SILENCE_ENEMIES : 1) * (this.hasCard('greed') ? CARD_FX.GREED_ENEMIES : 1)
      * (this.nights?.weak ? CORE_LOSS.WEAK_SCALE : 1);
  }

  /** 밤에 시간이 흐르는 빠르기. 1보다 작으면 밤이 길다. */
  public get nightPace(): number { return this.isNight() && this.hasCard('greed') ? CARD_FX.GREED_NIGHT_PACE : 1; }

  /** 방향마다 k번째 차수에 오는 수. */
  private nightWaveCounts(n: NightState, k: number): number[] {
    return n.attacks.map((a) => waveShare(this.attackSize(n, a), n.waves, k));
  }

  /** 오늘 밤 모두 몇 마리가 오는지. */
  public get nightEnemyTotal(): number {
    const n = this.nights;
    return n ? n.attacks.reduce((sum, a) => sum + this.attackSize(n, a), n.attacks.length && this.hasCard('black') ? 1 : 0) : 0;
  }

  /** 습격 방향에 전초기지가 있으면 그쪽은 약해진다. */
  private attackSize(n: NightState, a: NightState['attacks'][number]): number {
    const core = this.coreCoord;
    const guarded = !!core && this.outposts.some((o) => {
      const gap = Math.atan2(o.y - core.y, o.x - core.x) - a.directionRad;
      return Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap))) < Math.PI / 8;
    });
    const gap = n.calm == null ? Math.PI : n.calm - a.directionRad;
    const calmed = Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap))) < Math.PI / 3;
    return attackCount(a, this.nightEnemyScale * (guarded ? 0.8 : 1) * (calmed ? 0.7 : 1), n.noise, n.attacks.length);
  }

  private sendNightWave(n: NightState): void {
    const t = this.threat;
    const last = n.sent === n.waves - 1;
    const counts = this.nightWaveCounts(n, n.sent);
    if (n.sent === 0) {
      t.waveNumber += 1;
      for (const listener of this.waveReachedListeners) listener(t.waveNumber - 1);
    }
    if (!this.activeWaveInProgress) this.raidEntries = [];
    this.activeWaveInProgress = true;
    n.attacks.forEach((a, i) => {
      const nest = this.nests.find((other) => other.id === a.nestId) ?? null;
      const cap = 5 + (n.tier ?? 0) * 5;
      const boss = !last ? 0 : n.great ? bossStrength(cap) * GREAT_BOSS_MULT : bossStrength(Math.max(5, nightStrength(n.night, cap)));
      if (counts[i]) this.spawnWave(counts[i]!, a.directionRad, n.night > 5 || n.great ? 2 : 1, nest, this.coreCoord, a.raid, boss, !n.great || bossForNight(n.night) === 'mother' ? bossForNight(n.night) : null);
      if (a.raid) this.guideFlags.add(`raid-seen:${a.raid}`);
      if (n.sent === 0 && nest) nest.wavesDispatched += 1;
    });
    const extra = last ? n.attacks[0] : undefined;
    if (extra && this.hasCard('black')) {
      this.spawnWave(1, extra.directionRad + 0.3, 1, this.nests.find((nest) => nest.id === extra.nestId) ?? null, this.coreCoord, 'siege', Math.max(0.5, bossStrength(n.night)));
      this.emitToast('검은 결정에 이끌려 대장이 하나 더 나타났어요!');
    }
    n.sent += 1;
    n.hold = NIGHT.WAVE_GAP_SECONDS;
    this.emitToast(`${n.great ? '대습격' : `${n.night}번째 밤`} · ${n.sent}/${n.waves}차 습격! ${this.describeAttacks(n)} ×${counts.reduce((a, b) => a + b, 0)}`);
  }

  /** 카드를 드물게 주는 만큼 높은 등급이 더 잘 나온다. */
  private cardLuck(night: number): number {
    return night + 6;
  }

  private endNight(n: NightState): void {
    n.hold = 0;
    const lost = this.nightLosses;
    this.nightLosses = [];
    const { night, damaged, raided } = n;
    const won = !!n.great && !n.lost;
    if (won) this.winGreatRaid(n);
    if (n.great) n.greatDue = n.night + NIGHT.GREAT_DEADLINE;
    if (!n.lost) n.weak = Math.max(0, (n.weak ?? 0) - 1);
    Object.assign(n, { great: false, forced: false, greatVotes: [] });
    Object.assign(n, { planned: false, started: false, sent: 0, remaining: 0, noise: 0, braced: [], phoenix: [], backupUsed: 0 });
    n.attacks = [];
    if (n.lost) { this.emitToast('날이 밝았어요. 같은 밤을 다시 준비해요.'); return; }
    n.night += 1;
    n.raidOn = [];
    n.calm = null;
    // 결정은 노려진 전초기지를 곁에서 지킨 밤에만 나온다.
    const defended = (n.held ?? []).length;
    n.held = [];
    if (defended) {
      this.addStock(ItemId.Crystal, defended, this.dangerLevel);
      this.emitToast(`전초기지를 지켜 냈어요! 결정 ${defended}개를 창고에 넣었어요.`);
    }
    if (raided || won) {
      const sides = [...new Set(lost.map(({ coord }) => (this.coreCoord ? this.sideOf(coord) : '')))].filter(Boolean);
      this.news(won ? '대습격을 막아 냈어!' : lost.length ? `${night}번째 밤: ${sides.join('·')} 건물 ${lost.length}개가 부서졌어` : `${night}번째 밤은 잘 막았어`);
    }
    for (const nest of this.nests) {
      if (!nest.born || nest.sizeTier !== 'small' || this.day - nest.born < OUTPOST.NEST_ELITE_DAYS) continue;
      const size = NEST_SIZE_CONFIGS.medium;
      Object.assign(nest, { sizeTier: 'medium', hp: size.maxHp, maxHp: size.maxHp, radius: size.radius });
      this.emitToast('전초기지 자리의 둥지가 커졌어요.');
    }
    if (n.cards.includes('mend')) this.mendWalls(lost);
    this.giveDawnGifts();
    if (raided || won) for (const p of this.surfaceCrew()) this.gainLevelXp(p, PLAYER_LEVEL.NIGHT);
    if (!raided && !won) return;
    // 카드는 첫 밤, 5의 배수 밤, 대습격 승리에만 준다. 모두 쓰러진 밤에는 없다.
    // '다음 밤' 카드(침묵·피의 신호)는 보상이 없는 새벽에도 여기서 끝난다. 피의 신호는 버티면 카드를 준다.
    const silenced = n.cards.includes('silence');
    const blood = n.cards.includes('blood');
    n.cards = n.cards.filter((id) => id !== 'silence' && id !== 'blood');
    if (!won && (n.wiped || (night !== 1 && night % 5 !== 0 && !blood))) {
      this.emitToast(`${night}번째 밤을 버텼어요!`);
      for (const listener of this.milestoneListeners) listener();
      return;
    }
    if (silenced) {
      this.emitToast(`${night}번째 밤을 버텼어요! 침묵의 대가로 이번 새벽에는 카드가 없어요.`);
      for (const listener of this.milestoneListeners) listener();
      return;
    }
    const picks = blood ? 2 : 1;
    const options = drawCards(n.cards, damaged ? 3 : 4, (i) => this.nestRand(i + 301, night), [], this.cardLuck(night), this.players.size < 2,
      won ? 'legend' : undefined);
    if (options.length) {
      n.dawn = { night, options, votes: {}, rerolled: false, clean: !damaged, kills: this.stats.enemiesKilled - n.killsAt, killsBy: Object.entries(n.tally ?? {}).sort((a, b) => b[1] - a[1]), lost: lost.length, picks, voteTimer: null };
      this.emitToast(`${night}번째 밤을 버텼어요! 보상 카드를 ${picks > 1 ? `${picks}장 ` : ''}고르세요.`);
    } else if (this.coreCoord) {
      this.dropBags.push({ id: this.nextEntityId++, x: this.coreCoord.x + 0.5, y: this.coreCoord.y + 1.5, layer: this.coreCoord.layer, items: [{ id: ItemId.RareIngot, count: 2 }] });
      this.emitToast(`${night}번째 밤을 버텼어요! 카드를 모두 모아서 티타늄 주괴 2개를 코어 앞에 뒀어요.`);
    }
    for (const listener of this.milestoneListeners) listener();
  }

  /** 새벽의 자가 수리: 벽을 다 채우고, 그 밤에 부서진 벽을 빈자리에 다시 세운다. */
  private mendWalls(lost: ReadonlyArray<{ coord: TileCoord; object: TileObjectType }>): void {
    for (const entry of lost) {
      if (!WALLS.has(entry.object)) continue;
      const tile = this.world.getTile(entry.coord);
      const occupied = [...this.players.values()].some((p) => tileEquals(p.currentTileCoord, entry.coord));
      if (tile.object === TileObjectType.None && !occupied) this.world.setTile(entry.coord, createTileWithObject(tile.ground, tile.biome, entry.object));
    }
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!WALLS.has(newTile.object) || newTile.objectHp >= newTile.objectMaxHp) continue;
      const tile = this.world.getTile(coord);
      tile.objectHp = tile.objectMaxHp;
      this.world.setTile(coord, tile);
      this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    }
  }

  /** 새벽마다 물건을 주는 카드. only가 있으면 그 카드만 준다. */
  private giveDawnGifts(only?: CardId): void {
    const gifts: ReadonlyArray<readonly [CardId, ItemId, number]> = [
      ['mines', ItemId.Arrow, CARD_FX.ARROWS_PER_PLAYER], ['decoy', ItemId.DecoyBeaconItem, CARD_FX.DECOYS_PER_PLAYER],
    ];
    for (const [card, item, count] of gifts) {
      if (only ? card !== only : !this.hasCard(card)) continue;
      for (const p of this.getConnectedPlayers()) {
        const left = p.inventory.addItem(item, count);
        if (left > 0) this.dropBags.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, items: [{ id: item, count: left }] });
        this.emitToast(`${CARDS[card].name} 카드로 ${getItemDefinition(item).displayName} ${count}개를 받았어요.`, p.id);
      }
    }
  }

  public hasCard(id: CardId): boolean { return !!this.nights?.cards.includes(id); }
  public get turretRange(): number {
    return BALANCE.TURRET_RANGE * (this.hasCard('tower') ? CARD_FX.TOWER_RANGE : 1) * (this.hasCard('glass') ? CARD_FX.GLASS_RANGE : 1);
  }
  /** 쓰러진 팀원을 일으키는 데 걸리는 초. */
  public get reviveSeconds(): number { return this.hasCard('rescue') ? CARD_FX.RESCUE_SECONDS : BALANCE.REVIVE_HOLD_SECONDS; }
  /** 최후의 저항이 켜진 상태. */
  public get lastStand(): boolean {
    const core = this.coreState;
    return !!core && core.hp > 0 && core.hp < core.maxHp * CARD_FX.LAST_STAND_BELOW && this.hasCard('laststand');
  }

  private turretInterval(): number {
    return BALANCE.TURRET_FIRE_INTERVAL * (this.hasCard('twin') ? CARD_FX.TWIN_INTERVAL : 1) * (this.hasCard('glass') ? CARD_FX.GLASS_INTERVAL : 1);
  }

  private turretDamage(coord: TileCoord): number {
    const post = this.outpostAt(coord);
    let damage = BALANCE.TURRET_DAMAGE * (post && isFort(post) ? OUTPOST.FORT_DAMAGE : 1) * (this.hasCard('overcharge') ? CARD_FX.OVERCHARGE_DAMAGE : 1) * (this.researched('turret_tune') ? RESEARCH_EFFECT.TURRET : 1);
    const stance = this.nights?.stance;
    if (this.hasCard('oneleg') && typeof stance === 'number' && this.coreCoord) {
      const gap = Math.abs(angleDiff(Math.atan2(coord.y - this.coreCoord.y, coord.x - this.coreCoord.x), stance));
      damage *= gap <= Math.PI / 4 ? CARD_FX.ONE_LEG_FRONT : gap >= (Math.PI * 3) / 4 ? CARD_FX.ONE_LEG_BACK : 1;
    }
    return damage;
  }

  /** 동서남북 가운데 포탑이 가장 많은 쪽. */
  private busiestSide(): number {
    const sides = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const core = this.coreCoord!;
    const count = (side: number): number => [...this.turrets.values()]
      .filter((t) => Math.abs(angleDiff(Math.atan2(t.coord.y - core.y, t.coord.x - core.x), side)) <= Math.PI / 4).length;
    return sides.reduce((best, side) => (count(side) > count(best) ? side : best));
  }

  /** 가끔 탄약을 아끼는 카드. */
  private savesAmmo(): boolean { return this.hasCard('recycle') && this.nestRand(this.nextEntityId, 911) < CARD_FX.RECYCLE_CHANCE; }

  private dropBomb(p: PlayerState): void {
    const { radius, damage, fuse } = CARD_FX.BOMB;
    this.grenades.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, startX: p.x, startY: p.y, targetX: p.x, targetY: p.y,
      fuseTimer: fuse, maxFuse: fuse, damage, blastRadius: radius, knockback: 2, ownerPlayerId: p.id, safe: true });
  }

  /** 미끼 인형 카드가 있으면 전기 없이도 켜져 있다. */
  private isDecoyOn(key: string): boolean {
    return this.hasCard('decoy') || this.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
  }

  /** 끈끈이 바닥이 붙는 함정 자리. */
  private stickySpots(): Array<{ x: number; y: number; layer: number }> {
    if (!this.hasCard('sticky')) return [];
    const spots: Array<{ x: number; y: number; layer: number }> = this.mines.map((m) => ({ x: m.x, y: m.y, layer: m.layer }));
    for (const n of this.power.nodes.values()) if (n.kind === 'fence' || n.kind === 'coil') spots.push({ x: n.x, y: n.y, layer: Number(n.id.split(',')[2]) });
    return spots;
  }

  /** 불타는 적에게 1초마다 피해를 주고, 표시와 냉기를 줄인다. */
  private tickAfflictions(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (e.markSeconds) e.markSeconds = Math.max(0, e.markSeconds - dt);
      if (e.chillSeconds) e.chillSeconds = Math.max(0, e.chillSeconds - dt);
      if (e.poisonSeconds) {
        e.poisonTick = (e.poisonTick ?? 1) - dt;
        e.poisonSeconds = Math.max(0, e.poisonSeconds - dt);
        if (e.poisonTick <= 0 || e.poisonSeconds === 0) {
          e.poisonTick = 1;
          this.damageEnemy(e, Math.round(e.poisonDps ?? 0), 0, 0, true, undefined, !!e.hunted);
          if (e.hp <= 0) continue;
        }
      }
      if (!e.burnSeconds) continue;
      e.burnTick = (e.burnTick ?? 1) - dt;
      e.burnSeconds = Math.max(0, e.burnSeconds - dt);
      if (e.burnTick > 0 && e.burnSeconds > 0) continue;
      e.burnTick = 1;
      this.damageEnemy(e, CARD_FX.BURN_DPS, 0, 0, true, undefined, !!e.hunted);
    }
  }
  public get turretWatts(): number { return BALANCE.POWER_TURRET_WATTS * (this.hasCard('overcharge') ? CARD_FX.OVERCHARGE_WATTS : 1); }
  /** 동점일 때 정하는 사람. */
  public get captain(): string | null { return this.captainId ?? this.players.keys().next().value ?? null; }

  /** 새벽 카드에 투표한다. 접속한 모두가 고르면 바로 정해진다. */
  public voteCard(index: number, playerId = this.localPlayerId): void {
    const dawn = this.nights?.dawn;
    if (!dawn || !this.players.get(playerId)?.connected || !Number.isInteger(index) || !dawn.options[index]) return;
    dawn.votes[playerId] = index;
    dawn.voteTimer ??= NIGHT.VOTE_SECONDS;
    if (this.surfaceCrew().length && this.surfaceCrew().every((p) => dawn.votes[p.id] !== undefined)) this.settleCard();
  }

  /** 새벽마다 한 번, 모두의 카드를 다시 뽑는다. */
  public rerollCards(playerId = this.localPlayerId): void {
    const n = this.nights;
    const p = this.players.get(playerId);
    if (!n?.dawn || n.dawn.rerolled || !p?.connected) return;
    const old = n.dawn.options;
    n.dawn.options = drawCards(n.cards, old.length, (i) => this.nestRand(i + 501 + n.cards.length, n.dawn!.night), old, this.cardLuck(n.dawn.night), this.players.size < 2,
      old.every((id) => CARDS[id].rarity === 'legend') ? 'legend' : undefined);
    n.dawn.rerolled = true;
    n.dawn.votes = {};
    n.dawn.voteTimer = null;
    this.emitToast(`${p.name}님이 보상 카드를 다시 뽑았어요.`);
  }

  private tickDawnVote(n: NightState, dt: number): void {
    const dawn = n.dawn;
    if (!dawn) return;
    // 나간 사람의 표는 세지 않는다.
    for (const id of Object.keys(dawn.votes)) if (!this.players.get(id)?.connected) delete dawn.votes[id];
    const connected = this.surfaceCrew();
    if (dawn.voteTimer !== null) dawn.voteTimer -= dt;
    const late = this.timeOfDay >= NIGHT.PICK_UNTIL;
    const all = connected.length > 0 && connected.every((p) => dawn.votes[p.id] !== undefined);
    if (late || all || (dawn.voteTimer !== null && dawn.voteTimer <= 0)) this.settleCard();
  }

  private settleCard(): void {
    const n = this.nights;
    if (!n?.dawn) return;
    const id = n.dawn.options[tallyVotes(n.dawn.votes, this.captain) ?? 0]!;
    const dawn = n.dawn;
    const note = CARDS[id].once === 'now' ? this.playInstantCard(id, dawn.night) : this.gainCard(id);
    n.lastPick = { id, note };
    this.emitToast(`★ 보상 카드: ${CARDS[id].name}. ${note || CARDS[id].effect}`);
    // 피의 신호: 남은 카드에서 한 장 더 고른다.
    const rest = dawn.options.filter((other) => other !== id && !n.cards.includes(other));
    if ((dawn.picks ?? 1) > 1 && rest.length) Object.assign(dawn, { options: rest, picks: dawn.picks! - 1, votes: {}, voteTimer: null });
    else n.dawn = null;
    for (const listener of this.milestoneListeners) listener();
  }

  /** 카드를 갖고, 바로 일어나는 일을 처리한다. 알릴 말이 있으면 돌려준다. */
  private gainCard(id: CardId): string {
    const n = this.nights!;
    n.cards.push(id);
    this.giveDawnGifts(id);
    if (id === 'overcharge') for (const turret of this.turrets.values()) this.power.setDemand(tileKey(turret.coord), this.turretWatts);
    if (id === 'oneleg' && this.coreCoord) {
      n.stance = this.busiestSide();
      return `${directionLabel(n.stance)} 포탑이 강해졌어요.`;
    }
    return '';
  }

  private playInstantCard(id: CardId, night: number): string {
    const n = this.nights!;
    const pick = (salt: number, ok: (card: CardId) => boolean): CardId | undefined => {
      const pool = LASTING_CARDS.filter((card) => !n.cards.includes(card) && !isParkedCard(card) && ok(card) && !(this.players.size < 2 && CARDS[card].coop));
      return pool[Math.min(pool.length - 1, Math.floor(this.nestRand(salt, night) * pool.length))];
    };
    const gain = (cards: ReadonlyArray<CardId | undefined>): string =>
      cards.filter((card) => card !== undefined).map((card) => { this.gainCard(card); return CARDS[card].name; }).join(', ');
    if (id === 'allin') {
      const got = gain([pick(801, (card) => CARDS[card].rarity === 'legend')]);
      this.halveDefenses();
      return `${got} 획득! 코어와 벽의 체력이 절반이 됐어요.`;
    }
    const roll = this.nestRand(802, night);
    if (roll < 0.75) {
      const first = pick(803, (card) => CARDS[card].group !== '도박' && (roll >= 0.4 || CARDS[card].rarity !== 'common'));
      const second = roll < 0.4 ? undefined : pick(804, (card) => card !== first && CARDS[card].group !== '도박');
      const got = gain([first, second]);
      if (got) return `${got} 획득!`;
    }
    return '빈 그릇이었어요. 아무 일도 없었어요.';
  }

  private halveDefenses(): void {
    if (this.coreState) this.coreState.hp = Math.max(1, Math.ceil(this.coreState.hp / 2));
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!WALLS.has(newTile.object)) continue;
      const tile = this.world.getTile(coord);
      tile.objectHp = Math.max(1, Math.ceil(tile.objectHp / 2));
      this.world.setTile(coord, tile);
      this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    }
  }

  private updatePlayerLifecycleFor(
    p: PlayerState,
    dt: number,
    input: PlayerInputState,
    reviver?: PlayerState,
  ): void {
    if (p.lifeState === 'downed') {
      if (reviver) {
        p.reviveProgress += dt;
        if (p.reviveProgress >= this.reviveSeconds) {
          p.lifeState = 'alive';
          p.hp = Math.max(1, Math.round(p.maxHp * BALANCE.REVIVE_HP_RATIO));
          p.oxygen = p.maxOxygen;
          p.oxygenDamageTimer = 0;
          p.inLowOxygenZone = false;
          p.downedTimer = 0;
          p.reviveProgress = 0;
          p.invulnTimer = 1.5;
          this.emitToast(`${reviver.name}님이 ${p.name}님을 구조했습니다!`);
          const ev: PlayerRevivedEvent = {
            targetId: p.id,
            reviverId: reviver.id,
            x: p.x,
            y: p.y,
          };
          for (const l of this.playerRevivedListeners) l(ev);
        }
        return;
      }

      p.reviveProgress = Math.max(0, p.reviveProgress - dt * 2);
      if (this.coreCoord && this.nights) {
        if (isFirstDay(this.guideFlags)) {
          p.downedTimer = Math.min(p.downedTimer, FIRST_DAY.WAKE_SECONDS) - dt;
          if (p.downedTimer <= 0) this.respawnPlayerAtCore(p);
          return;
        }
        // 남은 시간은 아침까지다. 일어나는 것은 wakeDowned가 한다.
        p.downedTimer = ((0.2 - this.timeOfDay + 1) % 1) * BALANCE.DAY_CYCLE_SECONDS;
        return;
      }
      p.downedTimer -= dt;
      if (p.downedTimer <= 0 || input.skipBleedoutPressed) {
        this.dropPartialInventoryFor(p);
        p.lifeState = 'respawning';
        p.respawnTimer = BALANCE.RESPAWN_WAIT_SECONDS;
        p.reviveProgress = 0;
        this.emitToast('쓰러짐 만료 — 소지품 일부를 떨어뜨렸습니다. 코어에서 부활 대기 중...', p.id);
      }
    } else if (p.lifeState === 'respawning') {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        this.respawnPlayerAtCore(p);
      }
    }
  }

  private dropPartialInventoryFor(p: PlayerState): void {
    const dropped: ItemStack[] = [];
    for (let i = 0; i < p.inventory.slotCount; i++) {
      const s = p.inventory.getSlot(i);
      if (isStackEmpty(s) || isPreservedOnDeath(s.id)) {
        continue;
      }
      const dropCount = Math.floor(s.count * BALANCE.DEATH_RESOURCE_DROP_RATIO);
      if (dropCount > 0) {
        p.inventory.removeAt(i, dropCount);
        dropped.push({ ...s, count: dropCount });
      }
    }
    if (dropped.length > 0) {
      this.dropBags.push({
        id: this.nextEntityId++,
        x: p.x,
        y: p.y,
        layer: p.layer,
        items: dropped,
      });
    }
  }

  public skipBleedout(playerId = this.localPlayerId): void {
    const p = this.players.get(playerId);
    if (!p || (this.coreCoord && this.nights)) return;
    if (p.lifeState === 'downed') {
      this.dropPartialInventoryFor(p);
      p.lifeState = 'respawning';
      p.respawnTimer = BALANCE.RESPAWN_WAIT_SECONDS;
      p.reviveProgress = 0;
      this.emitToast('코어 부활 대기 시작 (15초)...', p.id);
    } else if (p.lifeState === 'respawning') {
      this.respawnPlayerAtCore(p);
    }
  }

  private respawnPlayerAtCore(p: PlayerState, message = '코어에서 부활했습니다! 떨어진 가방을 회수하세요.'): void {
    const r = p.respawnCoord;
    p.x = r.x + 0.5;
    p.y = r.y + 0.5;
    p.moveEpoch++;
    p.layer = r.layer;
    p.hp = p.maxHp;
    p.oxygen = p.maxOxygen;
    p.oxygenDamageTimer = 0;
    p.inLowOxygenZone = false;
    p.lifeState = 'alive';
    p.downedTimer = 0;
    p.respawnTimer = 0;
    p.reviveProgress = 0;
    p.invulnTimer = 1.5;
    this.emitToast(message, p.id);
  }

  private tryPickupDropBagsFor(p: PlayerState): void {
    for (let i = this.dropBags.length - 1; i >= 0; i--) {
      const bag = this.dropBags[i];
      if (bag.layer !== p.layer) continue;
      const dx = bag.x - p.x;
      const dy = bag.y - p.y;
      if (dx * dx + dy * dy <= 1.2 * 1.2) {
        const remaining: ItemStack[] = [];
        let recovered = 0;
        for (const item of bag.items) {
          const left = p.inventory.addStack(item);
          recovered += item.count - left;
          if (left > 0) {
            remaining.push({ ...item, count: left });
          }
        }
        if (remaining.length === 0) {
          this.dropBags.splice(i, 1);
          this.emitToast('떨어진 소지품을 모두 회수했습니다!', p.id);
        } else {
          bag.items = remaining;
          if (recovered > 0) {
            this.emitToast('인벤토리가 부족해 일부 소지품만 회수했습니다.', p.id);
          }
        }
      }
    }
  }

  public damagePlayer(amount: number, playerId = this.localPlayerId, bypassInvuln = false): void {
    const p = this.players.get(playerId);
    if (p && !bypassInvuln && p.invulnTimer > 0 && amount > 0) this.dodged(p);
    else if (p?.isAlive && !bypassInvuln && p.parryTimer > 0 && amount > 0) { this.parried(p); return; }
    if (!p || !p.isAlive || (!bypassInvuln && p.invulnTimer > 0) || amount <= 0) {
      return;
    }
    if (p.foodBuff === 'pot' && !bypassInvuln) amount *= POT_DAMAGE_MULT;
    if (this.nightMeal('grain') && !bypassInvuln) amount *= FARM.GUARD;
    if (!bypassInvuln) {
      if (this.lastStand) amount *= CARD_FX.LAST_STAND_HURT;
      if (this.hasCard('comrade') && this.getConnectedPlayers().some((o) => o.id !== p.id && o.isAlive && o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= CARD_FX.COMRADE_RADIUS)) {
        amount *= CARD_FX.COMRADE_DAMAGE;
      }
    }
    if (!bypassInvuln) amount *= guardMultiplier(p.inventory.getSlot(p.selectedHotbarSlot), p.hp <= p.maxHp * 0.3);
    const coreArmor = p.inventory.countOf(ItemId.CoreArmor) > 0;
    if (!bypassInvuln) {
      const slots = p.inventory.getSlotsSnapshot(), total = wornTotal(slots, p.climate);
      amount *= 1 - total.cut;
      // 독처럼 조금씩 다치는 것에는 닳지 않는다.
      if (amount >= 2) for (const slot of [wornSlot(slots, p.climate), ...trimSlots(slots)]) {
        if (slot >= 0) this.wearDown(p, slot, slots[slot]!, `${withParticle(getItemDefinition(slots[slot]!.id).displayName, '이', '가')} 다 해졌어요. 힘이 절반이에요. 제작소에서 고치세요.`);
      }
    }
    p.calmSeconds = 0;
    if (p.riding && !bypassInvuln) { p.riding = false; this.emitToast('맞아서 내렸어요!', p.id); }
    // 핵 갑옷: 하룻밤(하루)에 한 번은 쓰러지지 않는다.
    if (amount >= p.hp && coreArmor && this.nights && this.nights.armorUsed?.[p.id] !== this.nights.night) {
      (this.nights.armorUsed ??= {})[p.id] = this.nights.night;
      p.hp = Math.round(p.maxHp * ARMOR.SAVE_HP);
      p.invulnTimer = 2;
      p.hurtFlashTimer = 0.2;
      this.emitToast('핵 갑옷이 버텨 줬어요! 오늘은 한 번뿐이에요.', p.id);
      return;
    }
    if (amount >= p.hp && p.heartCooldown <= 0 && p.inventory.countOf(ItemId.GuardianHeart) > 0) {
      p.heartCooldown = HEART_COOLDOWN_SECONDS;
      p.hp = Math.round(p.maxHp * HEART_HP_RATIO);
      p.invulnTimer = 2;
      p.hurtFlashTimer = 0.2;
      this.emitToast('수호자의 심장이 크게 뛰었어요! 한 번 버텼어요.', p.id);
      return;
    }
    if (amount >= p.hp && this.hasCard('phoenix') && !this.nights!.phoenix?.includes(p.id)) {
      (this.nights!.phoenix ??= []).push(p.id);
      p.hp = Math.round(p.maxHp * CARD_FX.PHOENIX_HP);
      p.invulnTimer = 2;
      p.hurtFlashTimer = 0.2;
      this.emitToast('불사조! 쓰러지지 않고 다시 일어섰어요.', p.id);
      return;
    }
    p.hp = Math.max(0, p.hp - amount);
    p.hurtFlashTimer = 0.2;
    if (!bypassInvuln) {
      p.invulnTimer = BALANCE.PLAYER_HURT_INVULN_DURATION;
    }

    const dmgEvent: PlayerDamagedEvent = {
      playerId: p.id,
      x: p.x,
      y: p.y,
      damage: amount,
    };
    for (const l of this.playerDamagedListeners) l(dmgEvent);

    p.eatTimer = 0;

    if (p.hp <= 0) {
      p.lifeState = 'downed';
      p.downedTimer = BALANCE.DOWNED_BLEEDOUT_SECONDS;
      p.reviveProgress = 0;
      const others = this.getConnectedPlayers().filter((o) => o.id !== p.id).length;
      if (others > 0) {
        this.emitToast(`${p.name}님이 쓰러졌습니다! 근처에서 상호작용(우클릭)을 ${this.reviveSeconds}초간 눌러 구조하세요.`);
      } else {
        this.emitToast(this.coreCoord && this.nights ? '쓰러졌습니다!' : '쓰러졌습니다! (구조 제한 30초 · 솔로는 R키로 코어 부활)', p.id);
      }
    }
  }

  private updateMovementAndDashFor(p: PlayerState, dt: number, input: PlayerInputState): void {
    if (p.dashCooldownTimer > 0) {
      p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - dt);
    }
    p.slamCooldown = Math.max(0, p.slamCooldown - dt);
    p.rushCooldown = Math.max(0, p.rushCooldown - dt);
    p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.whirlCooldown = Math.max(0, p.whirlCooldown - dt);
    p.starCooldown = Math.max(0, p.starCooldown - dt);

    let mx = input.moveX;
    let my = input.moveY;
    const lenSq = mx * mx + my * my;
    if (lenSq > 0.0001) {
      const len = Math.sqrt(lenSq);
      mx /= len;
      my /= len;
      p.isMoving = true;
    } else {
      mx = 0;
      my = 0;
      p.isMoving = false;
    }

    if (input.skillPressed === 'rush' && !this.skillBlock(p, 'rush')) {
      p.dashTimer = 0;
      p.dashDirX = Math.cos(p.aimAngleRad);
      p.dashDirY = Math.sin(p.aimAngleRad);
      p.rushTimer = SKILLS.rush.seconds;
      p.rushCooldown = SKILLS.rush.cooldown * this.moveWait(p.id);
      p.rush = { left: SKILLS.rush.seconds + (p.claimAge === null ? 0 : CLAIM_LAG), x: p.x, y: p.y, layer: p.layer, hits: new Set(), weapon: null };
      p.invulnTimer = Math.max(p.invulnTimer, SKILLS.rush.seconds);
    }
    if (input.dashPressed && !p.isDashing && p.rushTimer <= 0 && p.dashCooldownTimer <= 0) {
      p.riding = false;
      if (mx === 0 && my === 0) {
        p.dashDirX = Math.cos(p.aimAngleRad);
        p.dashDirY = Math.sin(p.aimAngleRad);
      } else {
        p.dashDirX = mx;
        p.dashDirY = my;
      }
      p.dashTimer = p.dashDuration * (p.inventory.countOf(ItemId.JetBoots) > 0 ? DASH_BOOTS_MULT : 1) * (p.tools.includes(ItemId.RocketBoots) ? TOOL_GEAR_FX.BOOTS_DASH : 1);
      p.dashCooldownTimer = this.dashWait(p);
      p.invulnTimer = Math.max(p.invulnTimer, BALANCE.PLAYER_DASH_INVULN_DURATION);
    }

    let vx: number;
    let vy: number;
    if (p.rushTimer > 0) {
      // 마지막 조각은 남은 시간만큼만 움직여야 화면이 느려도 같은 거리를 간다.
      const speed = SKILLS.rush.speed * (dt > 0 ? Math.min(1, p.rushTimer / dt) : 1);
      vx = p.dashDirX * speed;
      vy = p.dashDirY * speed;
      p.rushTimer = Math.max(0, p.rushTimer - dt);
      p.isMoving = true;
    } else if (p.isDashing) {
      vx = p.dashDirX * p.dashSpeed;
      vy = p.dashDirY * p.dashSpeed;
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.isMoving = true;
    } else {
      const speedMult = (p.oxygen <= 0 ? BALANCE.OXYGEN_ZERO_SPEED_MULT : 1) * satietyMultiplier(p.satiety, SATIETY.FULL_MOVE_MULT) * (p.tools.includes(ItemId.RocketBoots) ? TOOL_GEAR_FX.BOOTS_SPEED : 1) * this.wornStats(p).move * (p.riding ? PET.RIDE_SPEED : 1);
      vx = mx * p.moveSpeed * speedMult;
      vy = my * p.moveSpeed * speedMult;
    }

    // 위치를 직접 보내는 참가자는 서버가 앞질러 옮기지 않는다. 회선이 밀렸을 때 앞뒤로 튀는 원인이 된다.
    if (p.claimAge !== null) {
      if (p.claimAge > 0.3) p.isMoving = false;
      return;
    }
    this.movePlayerWithCollision(p, vx * dt, vy * dt);
  }

  /** 한 번 구른 뒤 다시 구를 때까지의 시간. */
  public dashWait(p = this.player): number {
    return p.dashCooldown * (p.foodBuff === 'lunch' ? LUNCH_DASH_MULT : 1) * (this.hasUnlock('combat', COMBAT_FX.DASH_AT, p.id) ? COMBAT_FX.DASH : 1) * this.moveWait(p.id);
  }

  /** 전투 스탯으로 열린 기술. */
  public skillsOf(playerId = this.localPlayerId): SkillId[] {
    return this.nights ? SKILL_IDS.filter((id) => this.hasUnlock('combat', SKILLS[id].at, playerId)) : [];
  }

  /** 기술을 못 쓰는 까닭. 쓸 수 있으면 null. */
  private skillBlock(p: PlayerState, id: SkillId): 'locked' | 'wait' | 'weapon' | null {
    if (!p.isAlive || !this.skillsOf(p.id).includes(id)) return 'locked';
    // 참가자 화면에서는 이미 뛰었으므로, 회선 때문에 조금 일찍 닿은 것은 받아 준다.
    const wait = p[`${id}Cooldown`];
    if (p.rushTimer > 0 || p.whirlTimer > 0 || p.starTimer > 0 || wait > (id === 'rush' && p.claimAge !== null ? CLAIM_LAG : 0)) return 'wait';
    return this.meleeInHand(p) ? null : 'weapon';
  }

  /** 손에 든 것이 지금 쓸 수 있는 근접 무기면 그 무기. */
  private meleeInHand(p: PlayerState): WeaponDefinition | null {
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const weapon = isStackEmpty(held) || this.useNeed(held, p.id) ? undefined : weaponFor(held);
    return weapon && weapon.kind !== 'ranged' ? weapon : null;
  }

  /** 막아냈다: 다치지 않고 둘레의 적을 세게 되받아친다. */
  private parried(p: PlayerState): void {
    p.parryTimer = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.35);
    p.parryCooldown *= SKILLS.parry.refund;
    const held = this.meleeInHand(p), { radius, push, slow, damage } = SKILLS.parry;
    this.emitToast('막아냈어요! 되받아쳐요', p.id);
    if (!held) return;
    const base = this.sharpened(p, held);
    const weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.max(push, base.knockback), slowSeconds: Math.max(slow, base.slowSeconds ?? 0) };
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'parry' });
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius)) this.wearHeld(p, weapon);
  }

  /** 내려찍기는 여기서 바로, 돌진 베기는 이어지는 이동에서 시작한다. */
  private trySkill(p: PlayerState, id: SkillId): void {
    if (!SKILL_IDS.includes(id)) return;
    const block = this.skillBlock(p, id);
    if (block) {
      if (block === 'weapon') this.emitToast(`${withParticle(SKILLS[id].name, '은', '는')} 창·도끼·검 같은 근접 무기를 들고 써요.`, p.id);
      return;
    }
    p.gather = null;
    p.eatTimer = 0;
    p.riding = false;
    if (id === 'star') {
      p.starTimer = SKILLS.star.seconds;
      p.starCooldown = SKILLS.star.cooldown * this.moveWait(p.id);
      p.invulnTimer = Math.max(p.invulnTimer, SKILLS.star.seconds + 0.15);
      p.attackCooldownTimer = Math.max(p.attackCooldownTimer, SKILLS.star.seconds + 0.3);
      return;
    }
    if (id === 'parry') {
      // 참가자가 누른 것은 늦게 닿으므로 그만큼 더 막는다.
      p.parryTimer = SKILLS.parry.seconds + (p.claimAge !== null ? CLAIM_LAG / 2 : 0);
      p.parryCooldown = SKILLS.parry.cooldown * this.moveWait(p.id);
      return;
    }
    if (id === 'whirl') {
      p.whirlTimer = SKILLS.whirl.seconds;
      p.whirlNext = 0;
      p.whirlWorn = false;
      p.whirlCooldown = SKILLS.whirl.cooldown * this.moveWait(p.id);
      p.attackCooldownTimer = Math.max(p.attackCooldownTimer, SKILLS.whirl.seconds);
      return;
    }
    if (id !== 'slam') return;
    const { radius, push, slow, damage, cooldown } = SKILLS.slam, base = this.sharpened(p, this.meleeInHand(p)!);
    const weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.max(push, base.knockback), slowSeconds: Math.max(slow, base.slowSeconds ?? 0) };
    p.slamCooldown = cooldown * this.moveWait(p.id);
    p.attackCooldownTimer = Math.max(p.attackCooldownTimer, 0.45);
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'slam' });
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius)) this.wearHeld(p, weapon);
  }

  /** 회오리: 걸으면서 도는 동안 둘레를 되풀이해 벤다. 무기를 바꾸면 멈춘다. */
  private tickWhirl(p: PlayerState, dt: number): void {
    if (p.whirlTimer <= 0) return;
    const held = this.meleeInHand(p), { radius, damage, every } = SKILLS.whirl;
    if (!held) { p.whirlTimer = 0; return; }
    p.whirlTimer = Math.max(0, p.whirlTimer - dt);
    const due = p.whirlNext <= 1e-6;
    p.whirlNext += (due ? every : 0) - dt;
    if (!due) return;
    const base = this.sharpened(p, held), weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.min(1.5, base.knockback) };
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'whirl' }, p.whirlTimer * 14);
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius) && !p.whirlWorn) { p.whirlWorn = true; this.wearHeld(p, weapon); }
  }

  /** 별 떨구기: 뛰어오른 뒤 떨어진 자리의 둘레를 한꺼번에 내리친다. 떠 있는 동안 걸어서 자리를 고를 수 있다. */
  private tickStar(p: PlayerState, dt: number): void {
    if (p.starTimer <= 0) return;
    p.starTimer = Math.max(0, p.starTimer - dt);
    if (p.starTimer > 0) return;
    const held = this.meleeInHand(p), { radius, damage, push, slow } = SKILLS.star;
    if (!held) return;
    const base = this.sharpened(p, held), weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.max(push, base.knockback), slowSeconds: Math.max(slow, base.slowSeconds ?? 0), armorPierce: true };
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'star' });
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius)) this.wearHeld(p, weapon);
  }

  /** 돌진하며 지나간 자리의 적을 한 번씩 벤다. 멈추면 앞을 크게 휘두른다. */
  private tickRush(p: PlayerState, dt: number): void {
    const run = p.rush;
    if (!run) return;
    const step = Math.hypot(p.x - run.x, p.y - run.y), reach = SKILLS.rush.radius;
    // 도중에 다른 곳으로 옮겨졌으면 그만둔다.
    if (run.layer !== p.layer || step > SKILLS.rush.speed * SKILLS.rush.seconds + 1.5) { p.rush = null; return; }
    const fresh = !run.weapon;
    if (!run.weapon) {
      const held = this.meleeInHand(p);
      if (!held) { p.rush = null; return; }
      const base = this.sharpened(p, held);
      run.weapon = { ...base, damage: Math.round(base.damage * SKILLS.rush.damage) };
      p.attackCooldownTimer = Math.max(p.attackCooldownTimer, SKILLS.rush.seconds);
      this.emitSwing(p, { range: base.range, arcRad: 2.4, kind: 'arc', color: base.color, skill: 'rush' });
    }
    const weapon = run.weapon, fromX = run.x, fromY = run.y, dx = p.x - fromX, dy = p.y - fromY;
    const onPath = (o: { x: number; y: number; radius: number }): boolean => {
      const t = step > 0 ? Math.max(0, Math.min(1, ((o.x - fromX) * dx + (o.y - fromY) * dy) / (step * step))) : 0;
      return Math.hypot(o.x - fromX - dx * t, o.y - fromY - dy * t) <= reach + o.radius;
    };
    const none = !run.hits.size;
    this.meleeHit(p, weapon, onPath, run.hits);
    run.x = p.x; run.y = p.y;
    run.left -= dt;
    if (!fresh && run.left <= 1e-6) {
      const angle = Math.atan2(p.dashDirY, p.dashDirX);
      this.emitSwing(p, { range: weapon.range, arcRad: 2.4, kind: 'arc', color: weapon.color }, angle);
      this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= weapon.range + o.radius && Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), angle)) <= 1.2, run.hits);
      p.rush = null;
    }
    if (none && run.hits.size) this.wearHeld(p, weapon);
  }

  private emitSwing(p: PlayerState, swing: Omit<MeleeSwingEvent, 'x' | 'y' | 'angleRad'>, angleRad = p.aimAngleRad): void {
    for (const listener of this.meleeSwingListeners) listener({ x: p.x, y: p.y, angleRad, ...swing });
  }

  /** 참가자 화면용: 내 캐릭터의 이동·구르기·돌진만 먼저 계산한다. */
  public predictMovement(input: PlayerInputState, dt: number): void {
    const p = this.player;
    p.aimAngleRad = Math.atan2(input.aimWorldY - p.y, input.aimWorldX - p.x);
    this.updateMovementAndDashFor(p, Math.min(0.05, dt), input);
  }

  private acceptClaimedPosition(p: PlayerState, input: PlayerInputState, dt: number): void {
    const { claimX: x, claimY: y } = input;
    if (p.claimAge !== null) p.claimAge += dt;
    p.claimBudget = Math.min(CLAIM_BUDGET.MAX, p.claimBudget + CLAIM_BUDGET.SPEED * dt);
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    p.claimAge ??= 0;
    // 강제로 옮기기 전에 보낸 위치가 늦게 도착한 것은 버린다.
    if ((input.claimEpoch ?? p.moveEpoch) !== p.moveEpoch) return;
    const moved = Math.hypot(x - p.x, y - p.y);
    if (moved > p.claimBudget) {
      p.moveEpoch++;
      return;
    }
    if (this.overlapsSolid(x, y, p.radius, p.layer, this.hasCard('door'), true)) {
      // 벽 소식이 늦게 닿는 동안은 기다리고, 계속 겹쳐 있으면 서버 위치로 되돌린다.
      p.claimBlocked += dt;
      if (p.claimBlocked > CLAIM_BLOCKED_SECONDS) { p.claimBlocked = 0; p.moveEpoch++; }
      return;
    }
    p.claimBudget -= moved;
    p.claimBlocked = 0;
    p.claimAge = 0;
    p.x = x;
    p.y = y;
  }

  private movePlayerWithCollision(p: PlayerState, dx: number, dy: number): void {
    if (dx !== 0) {
      const nextX = p.x + dx;
      if (!this.overlapsSolid(nextX, p.y, p.radius, p.layer, this.hasCard('door'), true)) {
        p.x = nextX;
      }
    }
    if (dy !== 0) {
      const nextY = p.y + dy;
      if (!this.overlapsSolid(p.x, nextY, p.radius, p.layer, this.hasCard('door'), true)) {
        p.y = nextY;
      }
    }
  }

  /** throughWalls: 자동문 카드가 있는 팀은 직접 지은 벽을 지나간다. */
  private overlapsSolid(centerX: number, centerY: number, radius: number, layer: number, throughWalls = false, friendly = false): boolean {
    const eps = 0.001;
    const minX = Math.floor(centerX - radius + eps);
    const maxX = Math.floor(centerX + radius - eps);
    const minY = Math.floor(centerY - radius + eps);
    const maxY = Math.floor(centerY + radius - eps);

    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const at = { x: tx, y: ty, layer };
        if (friendly && this.world.getTile(at).object === TileObjectType.Gate) continue;
        if (this.world.isSolid(at) && !(throughWalls && WALLS.has(this.world.getTile(at).object))) {
          return true;
        }
      }
    }
    return false;
  }

  private validateOpenModalsFor(p: PlayerState): void {
    if (p.openChestCoord) {
      const c = p.openChestCoord;
      const dx = c.x + 0.5 - p.x;
      const dy = c.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || !isStorageObject(this.world.getTile(c).object)) {
        p.openChestCoord = null;
      }
    }
    if (p.openFurnaceCoord) {
      const f = p.openFurnaceCoord;
      const dx = f.x + 0.5 - p.x;
      const dy = f.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || this.world.getTile(f).object !== TileObjectType.Furnace) {
        p.openFurnaceCoord = null;
      }
    }
    if (p.openCoreConsole) {
      if (!this.coreCoord) {
        p.openCoreConsole = false;
      } else {
        const dx = this.coreCoord.x + 0.5 - p.x;
        const dy = this.coreCoord.y + 0.5 - p.y;
        if (dx * dx + dy * dy > 4.5 * 4.5) {
          p.openCoreConsole = false;
        }
      }
    }
    if (p.openRocketConsole) {
      if (!this.rocketState) {
        p.openRocketConsole = false;
      } else {
        const dx = this.rocketState.coord.x + 0.5 - p.x;
        const dy = this.rocketState.coord.y + 0.5 - p.y;
        if (dx * dx + dy * dy > BALANCE.ROCKET_BOARD_RADIUS * BALANCE.ROCKET_BOARD_RADIUS) {
          p.openRocketConsole = false;
        }
      }
    }
    if (p.openAssemblerCoord) {
      const a = p.openAssemblerCoord;
      const dx = a.x + 0.5 - p.x;
      const dy = a.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || this.world.getTile(a).object !== TileObjectType.Assembler) {
        p.openAssemblerCoord = null;
      }
    }
    if (p.openResearchCoord) {
      const rc = p.openResearchCoord;
      const dx = rc.x + 0.5 - p.x;
      const dy = rc.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 4.0 * 4.0 || this.world.getTile(rc).object !== TileObjectType.ResearchStation) {
        p.openResearchCoord = null;
      }
    }
  }

  public getAimedTile(aimWorldX: number, aimWorldY: number, playerId = this.localPlayerId): TileCoord {
    const p = this.players.get(playerId) ?? this.player;
    // 큰 건물은 어느 칸을 겨눠도 그 건물이다.
    return this.world.anchorOf({
      x: Math.floor(aimWorldX),
      y: Math.floor(aimWorldY),
      layer: p.layer,
    });
  }

  /** 건물 한가운데. 큰 포탑은 여기서 쏜다. */
  public buildingCenter(coord: TileCoord): { x: number; y: number } {
    const mid = footprintCenter(this.world.getTile(coord).size);
    return { x: coord.x + mid.x, y: coord.y + mid.y };
  }

  /** 건물에서 가장 가까운 칸까지의 거리. */
  public distanceTo(coord: TileCoord, playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    if (!p) return Infinity;
    return Math.min(...footprint(this.world.getTile(coord).size).map(({ dx, dy }) => Math.hypot(coord.x + dx + 0.5 - p.x, coord.y + dy + 0.5 - p.y)));
  }

  public isWithinReach(target: TileCoord, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || target.layer !== p.layer) {
      return false;
    }
    return this.distanceTo(target, playerId) <= p.reach;
  }

  /** 코어에서 연결기를 타고 닿는 자리들. 코어가 맨 앞이다. */
  public get dayEvents(): readonly DayEvent[] {
    return this.nights?.events ?? [];
  }

  /** 낮 사건 하나를 코어 둘레의 빈 땅에 만든다. */
  public spawnDayEvent(kind: DayEventKind, salt = 0): DayEvent | null {
    const n = this.nights, core = this.coreCoord;
    if (!n || !core) return null;
    const cfg = DAY_EVENTS[kind];
    const roll = (i: number): number => this.nestRand(salt * 97 + i + kind.length * 31 + kind.charCodeAt(0), this.day * 13 + i);
    for (let i = 0; i < 40; i++) {
      const angle = roll(i) * Math.PI * 2, far = cfg.near + roll(i + 50) * (cfg.far - cfg.near);
      const at = { x: Math.floor(core.x + Math.cos(angle) * far), y: Math.floor(core.y + Math.sin(angle) * far), layer: 0 };
      if (!this.world.isInBounds(at) || this.world.isSolid(at)) continue;
      const event: DayEvent = { id: this.nextEntityId++, kind, x: at.x + 0.5, y: at.y + 0.5, hp: cfg.hp };
      if (kind === 'merchant') event.offers = merchantOffers((k) => roll(200 + k));
      (n.events ??= []).push(event);
      return event;
    }
    return null;
  }

  /** 낮마다 굴리고, 해가 지면 치운다. */
  private tickDayEvents(dt: number): void {
    const n = this.nights;
    if (!n || !this.coreCoord) return;
    if (this.isNight()) {
      if (n.events?.length) n.events = [];
      return;
    }
    if (n.eventDay !== this.day) {
      n.eventDay = this.day;
      n.events = [];
      // 첫날은 조용하다.
      if (this.day < 2) return;
      (Object.keys(DAY_EVENTS) as DayEventKind[]).forEach((kind, i) => {
        if (this.dayEvents.length >= EVENT_MAX || this.nestRand(i + 1201, this.day) >= DAY_EVENTS[kind].chance) return;
        if (this.spawnDayEvent(kind, i)) this.emitToast(kind === 'merchant' ? '상인의 우주선이 기지 근처에 추락했어요. 해가 지기 전까지 거래할 수 있어요.' : `${DAY_EVENTS[kind].name} 발견! 지도(M)에서 확인하세요.`);
      });
      return;
    }
    const alive = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === 0);
    for (const e of [...(n.events ?? [])]) {
      // 화물은 가까이 가면 지키는 놈이, 로봇은 데려가기 시작하면 덮치는 놈이 나온다.
      if (!e.woke && ((e.kind === 'cargo' && alive.some((p) => Math.hypot(p.x - e.x, p.y - e.y) <= 7)) || (e.kind === 'robot' && e.follow))) {
        e.woke = true;
        this.spawnGuards({ x: e.x, y: e.y, key: `event:${e.id}` }, 3, e.kind === 'robot' ? 4 : 1.8);
        this.emitToast(e.kind === 'cargo' ? '⚠ 화물을 지키는 놈들이 있어요!' : '⚠ 로봇 신호를 듣고 놈들이 덮쳐요!');
      }
      if (e.kind === 'bug') {
        const near = alive.map((p) => ({ p, d: Math.hypot(p.x - e.x, p.y - e.y) })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < 6 && near.d > 0.05) this.moveEvent(e, (e.x - near.p.x) / near.d, (e.y - near.p.y) / near.d, BUG_SPEED * dt);
      } else if (e.kind === 'robot' && e.follow) {
        const core = this.coreCoord;
        if (Math.hypot(core.x + 0.5 - e.x, core.y + 0.5 - e.y) < 6) { this.robotRepairs(e); continue; }
        const lead = alive.find((p) => p.id === e.follow);
        if (!lead) continue;
        const d = Math.hypot(lead.x - e.x, lead.y - e.y);
        // 순간이동처럼 멀어지면 곁으로 온다.
        if (d > 14) { e.x = lead.x; e.y = lead.y; } else if (d > 1.5) this.moveEvent(e, (lead.x - e.x) / d, (lead.y - e.y) / d, ROBOT_SPEED * dt);
      }
    }
  }

  private moveEvent(e: DayEvent, dx: number, dy: number, step: number): void {
    const free = (x: number, y: number): boolean => !this.world.isSolid({ x: Math.floor(x), y: Math.floor(y), layer: 0 });
    if (free(e.x + dx * step, e.y)) e.x += dx * step;
    if (free(e.x, e.y + dy * step)) e.y += dy * step;
  }

  private removeEvent(e: DayEvent): void {
    if (this.nights?.events) this.nights.events = this.nights.events.filter((other) => other.id !== e.id);
  }

  private sideOf(coord: TileCoord): string {
    return directionLabel(Math.atan2(coord.y - this.coreCoord!.y, coord.x - this.coreCoord!.x));
  }

  private robotRepairs(e: DayEvent): void {
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (newTile.objectHp < newTile.objectMaxHp && buildingFor(newTile.object, this.buildingMod(coord)?.kind)) this.world.setTile(coord, { ...newTile, objectHp: newTile.objectMaxHp });
    }
    if (this.coreState) this.coreState.hp = this.coreState.maxHp;
    this.removeEvent(e);
    this.emitToast('로봇이 기지의 건물을 모두 고쳐 줬어요!');
    this.addChips(1);
  }

  /** 가진 것을 가방에 넣고 넘치면 창고에 넣는다. */
  private gift(p: PlayerState, id: ItemId, count: number, lv = 1): void {
    const left = isStockItem(id) ? count - this.addStock(id, count, lv) : count;
    if (left > 0) p.inventory.addItem(id, left, isStockItem(id) ? lv : 1);
  }

  private useDayEvent(p: PlayerState, e: DayEvent): void {
    if (e.kind === 'merchant') return;
    if (e.kind === 'robot') {
      e.follow = p.id;
      this.emitToast('로봇이 따라와요. 코어까지 데려가 주세요.', p.id);
      return;
    }
    if (e.kind === 'cargo' && this.enemies.some((other) => other.guardAt?.key === `event:${e.id}`)) {
      this.emitToast('지키는 놈들을 먼저 쓰러뜨려야 해요.', p.id);
      return;
    }
    e.hp -= 1;
    // 씨앗과 운석은 칠 때마다 시끄러워 한 마리씩 튀어나온다.
    if ((e.kind === 'seed' || e.kind === 'meteor') && e.hp > 0) this.spawnGuards({ x: e.x, y: e.y, key: `event:${e.id}` }, 1, 2.5);
    if (e.hp > 0) return;
    this.removeEvent(e);
    const roll = this.nestRand(e.id + 1301, this.day), lv = this.levelAt(e.x, e.y);
    if (e.kind === 'seed') {
      const core = this.coreCoord!;
      this.nights!.calm = Math.atan2(e.y - core.y - 0.5, e.x - core.x - 0.5);
      this.emitToast('둥지 씨앗을 없앴어요. 오늘 밤 그 방향의 적이 줄어요.');
      return;
    }
    if (e.kind === 'meteor') {
      this.gift(p, ItemId.RareOre, this.withBackpack(p, 6), lv);
      this.gift(p, ItemId.Quartz, this.withBackpack(p, 8), lv);
      this.emitToast('운석에서 티타늄 광석 6개와 석영 8개를 캤어요.');
    } else {
      this.gift(p, ItemId.Wood, this.withBackpack(p, 60), lv);
      this.gift(p, ItemId.Stone, this.withBackpack(p, 60), lv);
      if (e.kind === 'cargo') {
        this.gift(p, ItemId.IronIngot, this.withBackpack(p, 8), lv);
        this.addChips(1);
      }
      else this.gift(p, ItemId.CopperOre, this.withBackpack(p, 8), lv);
      if (e.kind === 'cargo' && roll < 0.1) {
        const relic = this.takeRelic('hold', Math.floor(e.x), Math.floor(e.y));
        this.gift(p, relic.id, relic.count);
      }
      this.emitToast(`${DAY_EVENTS[e.kind].name}에서 자원 한 뭉치를 얻었어요.`);
    }
  }

  /** 상인과 거래한다. 값은 창고에서 먼저 낸다. */
  public trade(eventId: number, index: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), n = this.nights;
    const e = this.dayEvents.find((other) => other.id === eventId);
    const offer = e?.offers?.[index];
    if (!p?.isAlive || !n || !e || !offer || offer.sold || Math.hypot(e.x - p.x, e.y - p.y) > 5) return false;
    const short = offer.cost.find((c) => this.teamCount(c.id, playerId) < c.count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return false;
    }
    const gain = offer.gain;
    const tech = n.tech;
    const spec = gain.kind === 'blueprint' && tech?.current ? findResearch(tech.current) : undefined;
    if (gain.kind === 'blueprint' && !spec) {
      this.emitToast('연구소에서 연구를 먼저 골라 주세요.', playerId);
      return false;
    }
    this.spend(p, offer.cost);
    if (!offer.repeat) offer.sold = true;
    if (gain.kind === 'chip') this.addChips(1);
    else if (gain.kind === 'item') this.gift(p, gain.id, gain.count);
    else if (gain.kind === 'ammo') n.ammo = { type: gain.ammo, charges: (n.ammo?.type === gain.ammo ? n.ammo.charges : 0) + gain.shots };
    else if (gain.kind === 'relic') {
      const relic = this.takeRelic('hold', Math.floor(e.x), Math.floor(e.y));
      this.gift(p, relic.id, relic.count);
    } else {
      // 남은 자원의 절반을 채운다. 연구는 연구소가 이어서 마친다.
      const paid = (tech!.paid[spec!.id] ??= {});
      for (const need of spec!.cost) paid[need.id] = (paid[need.id] ?? 0) + Math.ceil((need.count - (paid[need.id] ?? 0)) / 2);
    }
    this.emitToast(`상인에게서 ${offer.name}을(를) 샀어요.`, playerId);
    return true;
  }

  public get outposts(): readonly Outpost[] {
    return this.nights?.outposts ?? [];
  }

  /** 이 자리를 맡은 전초기지. */
  public outpostAt(at: TileCoord): Outpost | undefined {
    return at.layer !== 0 ? undefined : this.outposts.find((o) => Math.hypot(o.x - at.x, o.y - at.y) <= OUTPOST.RADIUS);
  }

  public outpostRegion(o: Outpost): (typeof REGIONS)[keyof typeof REGIONS] | null {
    return regionOf(this.world.getTile({ x: o.x, y: o.y, layer: 0 }).biome);
  }

  /** 멀수록, 오래 지킬수록 많이 캔다. */
  public outpostYield(at: TileCoord): number {
    const o = this.outpostAt(at), core = this.coreCoord;
    if (!o || !core) return 1;
    const far = Math.min(0.5, Math.max(0, Math.hypot(o.x - core.x, o.y - core.y) - OUTPOST.FROM_CORE) / 100);
    const old = Math.min(0.5, Math.max(0, this.day - o.born) * 0.1);
    const region = this.outpostRegion(o)?.id;
    const second = this.outposts.indexOf(o) > this.outposts.findIndex((other) => this.outpostRegion(other)?.id === region);
    return (1 + far + old) * (isMine(o) ? OUTPOST.MINE_BONUS : 1) * (second ? OUTPOST.SECOND_IN_REGION : 1);
  }

  private outpostProblem(at: TileCoord): string | null {
    const core = this.coreCoord;
    if (!core || at.layer !== core.layer) return '코어를 켠 뒤 땅 위에 세울 수 있어요.';
    if (this.outposts.length >= OUTPOST.MAX) return `전초기지는 ${OUTPOST.MAX}곳까지예요.`;
    if (Math.hypot(at.x - core.x, at.y - core.y) < OUTPOST.FROM_CORE) return `코어에서 ${OUTPOST.FROM_CORE}칸 넘게 떨어져야 해요.`;
    if (this.outposts.some((o) => Math.hypot(at.x - o.x, at.y - o.y) < OUTPOST.APART)) return '다른 전초기지와 너무 가까워요.';
    if (!regionOf(this.world.getTile(at).biome)) return '암석 지대·발광 숲·화산 지대에 세워 주세요.';
    return null;
  }

  private foundOutpost(at: TileCoord): void {
    const n = this.nights!;
    (n.outposts ??= []).push({ x: at.x, y: at.y, born: this.day, store: {} });
    const region = regionOf(this.world.getTile(at).biome)!;
    // 둘레의 빈 땅에 그 지역의 광맥이 드러난다.
    let made = 0;
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 2], [-3, -2], [2, -3], [-2, 3], [4, 0], [0, 4]]) {
      if (made >= OUTPOST.VEINS) break;
      const spot = { x: at.x + dx!, y: at.y + dy!, layer: at.layer };
      const tile = this.world.getTile(spot);
      if (tile.ground === GroundType.Lava || isPlayerBuiltStructure(tile.object) || this.nests.some((nest) => nest.coord.x === spot.x && nest.coord.y === spot.y)) continue;
      this.world.setTile(spot, createTileWithObject(tile.ground, tile.biome, region.vein));
      made += 1;
    }
    this.emitToast(`${region.name} 전초기지를 세웠어요! 드러난 광맥에 채굴기를 놓으세요.`);
  }

  private dropOutpost(at: TileCoord): Outpost | undefined {
    const list = this.nights?.outposts;
    const i = list?.findIndex((o) => o.x === at.x && o.y === at.y) ?? -1;
    return i < 0 ? undefined : list!.splice(i, 1)[0];
  }

  /** 전초기지가 무너지면 건물과 쌓인 광물을 잃고, 그 자리에 둥지가 생긴다. */
  private loseOutpost(at: TileCoord): void {
    const post = this.dropOutpost(at);
    if (!post) return;
    const name = this.outpostRegion(post)?.name ?? '';
    const near = this.world.getModifiedTiles().filter(({ coord, newTile }) => coord.layer === at.layer &&
      Math.hypot(coord.x - at.x, coord.y - at.y) <= OUTPOST.RADIUS && buildingFor(newTile.object, this.buildingMod(coord)?.kind));
    for (const { coord } of near) this.destroyTileObject(coord, null);
    this.news(`${name} 전초기지를 뺏겼어`);
    this.enemies.splice(0, this.enemies.length, ...this.enemies.filter((e) => !(e.raidTarget?.x === at.x && e.raidTarget.y === at.y)));
    this.spawnNest('plains_nest', 'small', at).born = this.day;
    if (this.nights?.raidOn) {
      this.nights.raidOn = this.nights.raidOn.filter((k) => k !== tileKey(at));
      this.nights.held = this.nights.held?.filter((k) => k !== tileKey(at));
    }
    this.emitToast(`${name} 전초기지를 빼앗겼어요. 그 자리에 둥지가 생겼어요. 커지기 전에 부수세요!`);
  }

  private playersNear(p: PlayerState, at: { x: number; y: number }): boolean {
    return p.layer === 0 && Math.hypot(at.x + 0.5 - p.x, at.y + 0.5 - p.y) <= 6;
  }

  /** 손에 든 탐험 도구를 착용한다. 자리가 차 있으면 가장 먼저 찬 것과 바꾼다. */
  private wearTool(p: PlayerState): void {
    const id = p.inventory.getSlot(p.selectedHotbarSlot).id;
    if (p.tools.includes(id)) {
      this.emitToast('같은 도구를 이미 착용했어요.', p.id);
      return;
    }
    const { forge } = p.inventory.getSlot(p.selectedHotbarSlot);
    p.inventory.removeAt(p.selectedHotbarSlot, 1);
    const old = p.tools.length >= TOOL_GEAR_FX.SLOTS ? p.tools.shift() : undefined;
    if (old !== undefined) p.inventory.addStack(this.takenOff(p, old));
    if (id === ItemId.Backpack) p.packForge = forge;
    p.tools.push(id);
    this.emitToast(`${getItemDefinition(id).displayName} 착용!`, p.id);
  }

  /** 벗은 것. 배낭은 무엇으로 만들었는지를 되돌려 받는다. */
  private takenOff(p: PlayerState, id: ItemId): ItemStack {
    const forge = id === ItemId.Backpack ? p.packForge : undefined;
    if (id === ItemId.Backpack) p.packForge = undefined;
    return { id, count: 1, ...(forge ? { forge } : {}) };
  }

  public takeOffTool(index: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), id = p?.tools[index];
    if (!p?.isAlive || id === undefined) return false;
    if (!p.inventory.canFit(id, 1)) {
      this.emitToast('가방에 자리가 없어요.', playerId);
      return false;
    }
    p.tools.splice(index, 1);
    p.inventory.addStack(this.takenOff(p, id));
    return true;
  }

  /** 신호기: 어디서든 기지로. */
  public recallBase(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), core = this.coreCoord;
    if (!p?.isAlive || !core || p.layer > 0 || !p.tools.includes(ItemId.SignalBeacon)) return false;
    if (p.recallCooldown > 0) {
      this.emitToast(`신호기가 충전 중이에요. ${Math.ceil(p.recallCooldown)}초`, playerId);
      return false;
    }
    this.closeModals(playerId);
    p.layer = core.layer;
    p.x = core.x + 0.5;
    p.y = core.y + 1.5;
    p.moveEpoch++;
    p.recallCooldown = TOOL_GEAR_FX.RECALL_COOLDOWN;
    this.emitToast('기지로 돌아왔어요.', playerId);
    return true;
  }

  private withBackpack(p: PlayerState, count: number): number {
    return p.tools.includes(ItemId.Backpack) ? Math.round(count * packFor(p.packForge)) : count;
  }

  /** 코어와 전초기지 사이의 순간이동. to가 null이면 본진이다. */
  public travelOutpost(to: number | null, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), core = this.coreCoord;
    if (!p?.isAlive || !core || p.layer > 0) return false;
    const here = this.playersNear(p, core) || this.outposts.some((o) => this.playersNear(p, o));
    const goal = to === null ? core : this.outposts[to];
    if (!here || !goal) {
      this.emitToast('코어나 전초기지 곁에서 이동할 수 있어요.', playerId);
      return false;
    }
    this.closeModals(playerId);
    p.x = goal.x + 0.5;
    p.y = goal.y + 1.5;
    p.moveEpoch++;
    return true;
  }

  public manageOutpost(x: number, y: number, op: 'mine' | 'fort' | 'link' | 'collect' | 'upgrade', playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const post = this.outposts.find((o) => o.x === x && o.y === y);
    if (!p?.isAlive || !post || !this.playersNear(p, post)) return false;
    if (op === 'collect') {
      for (const [id, count] of Object.entries(post.store) as [string, number][]) {
        const item = Number(id) as ItemId;
        post.store[item] = p.inventory.addItem(item, count);
      }
      this.emitToast(Object.values(post.store).some((v) => v) ? '가방이 가득 차 일부는 남겨 뒀어요.' : '쌓인 광물을 가방에 담았어요.', playerId);
    } else if (op === 'link') {
      const short = OUTPOST.LINK_COST.find((c) => this.teamCount(c.id, playerId) < c.count);
      if (post.link || short) {
        if (short) this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
        return false;
      }
      this.spend(p, OUTPOST.LINK_COST);
      post.link = true;
      for (const [id, count] of Object.entries(post.store) as [string, number][]) post.store[Number(id) as ItemId] = count - this.addStock(Number(id) as ItemId, count);
      this.emitToast('장거리 전송을 달았어요. 캔 광물이 바로 창고로 가요.');
    } else if (op === 'upgrade') {
      if (post.strong || !post.kind || !this.hasUnlock('build', BUILD_FX.OUTPOST, playerId)) return false;
      const short = OUTPOST.STRONG_COST.find((c) => this.teamCount(c.id, playerId) < c.count);
      if (short) { this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId); return false; }
      this.spend(p, OUTPOST.STRONG_COST);
      if (post.kind === 'mine') this.fortifyPost(x, y);
      post.strong = true;
      this.train(p, 'build', STAT_XP.KILL_BIG);
      this.emitToast('전초기지를 강화했어요! 채굴형과 요새형을 함께 갖췄어요.');
    } else {
      if (post.kind || (op !== 'mine' && op !== 'fort')) return false;
      post.kind = op;
      if (op === 'fort') this.fortifyPost(x, y);
    }
    return true;
  }

  private fortifyPost(x: number, y: number): void {
    const at = { x, y, layer: 0 }, tile = this.world.getTile(at);
    this.world.setTile(at, { ...tile, objectHp: tile.objectHp * OUTPOST.FORT_HP, objectMaxHp: tile.objectMaxHp * OUTPOST.FORT_HP });
  }

  /** 낮에 그 밤 노려지는 전초기지를 정한다. 세운 날에는 노리지 않는다. */
  private addChips(count: number): void {
    const n = this.nights;
    if (!n) return;
    const before = this.era;
    n.data = (n.data ?? 0) + count;
    this.emitToast(`고대 칩 ${count}개를 찾았어요. (모두 ${n.data}개)`);
    this.announceEra(before);
  }

  /** 노려진 전초기지 곁에 팀원이 있으면 지킨 것으로 적어 둔다. 무너지면 raidOn에서 빠진다. */
  private markHeldOutposts(n: NightState): void {
    for (const o of this.outposts) {
      const key = tileKey({ x: o.x, y: o.y, layer: 0 });
      if (!n.raidOn?.includes(key) || n.held?.includes(key)) continue;
      if (this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - o.x, p.y - o.y) <= OUTPOST.RADIUS)) (n.held ??= []).push(key);
    }
  }

  private planOutpostRaids(n: NightState): void {
    const ready = this.outposts.filter((o) => o.born < this.day);
    const count = outpostTargets(ready.length, this.nestRand(n.night + 911, this.day));
    n.raidOn = ready.map((o, i) => ({ o, r: this.nestRand(i + 933, n.night) })).sort((a, b) => a.r - b.r).slice(0, count)
      .map(({ o }) => tileKey({ x: o.x, y: o.y, layer: 0 }));
    for (const o of this.outposts) {
      if (!n.raidOn.includes(tileKey({ x: o.x, y: o.y, layer: 0 }))) continue;
      this.emitToast(`함선 AI · 오늘 밤 ${this.outpostRegion(o)?.name ?? ''} 전초기지가 노려져요. 코어에서 순간이동해 지키세요.`);
    }
  }

  private raidOutposts(n: NightState): void {
    const online = Math.max(1, this.surfaceCrew().length);
    const scale = online === 1 ? 0.7 : 0.7 + online * 0.3;
    const count = Math.max(3, Math.round((4 + nightStrength(n.night, strengthCap(n.tier ?? 0)) * 0.6) * scale * (n.weak ? CORE_LOSS.WEAK_SCALE : 1)));
    for (const o of this.outposts) {
      const at = { x: o.x, y: o.y, layer: 0 };
      if (!n.raidOn?.includes(tileKey(at))) continue;
      const region = this.outpostRegion(o)?.id;
      const from = this.nestRand(o.x + 955, n.night + o.y) * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const angle = from + (i - count / 2) * 0.12;
        let sx = o.x + 0.5, sy = o.y + 0.5;
        // 나타날 자리는 바깥에서부터 빈 곳을 찾는다.
        for (let d = 18; d > 5; d--) {
          sx = o.x + 0.5 + Math.cos(angle) * d;
          sy = o.y + 0.5 + Math.sin(angle) * d;
          if (!this.world.isSolid({ x: Math.floor(sx), y: Math.floor(sy), layer: 0 })) break;
        }
        const kind: EnemyKind = i % 3 === 0 && region === 'canyon' ? 'flyer' : i % 3 === 0 && region === 'swamp' ? 'spore' : 'charger';
        this.spawnEnemy(kind, sx, sy, 0, { modifiers: [], homeNestId: null, isNestGuard: false }).raidTarget = { ...at };
      }
    }
  }

  /** 화산 전초기지의 건물은 조금씩 닳는다. 닳아서 부서지지는 않는다. */
  private tickOutposts(dt: number): void {
    if (!this.outposts.length) return;
    if (this.nights?.started && this.isNight()) this.markHeldOutposts(this.nights);
    const time = (this.workSeconds.get('wear') ?? 0) + dt;
    if (time < 20) { this.workSeconds.set('wear', time); return; }
    this.workSeconds.set('wear', 0);
    const hot = this.outposts.filter((o) => this.outpostRegion(o)?.id === 'volcano');
    if (!hot.length) return;
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!hot.some((o) => Math.hypot(coord.x - o.x, coord.y - o.y) <= OUTPOST.RADIUS) || !buildingFor(newTile.object, this.buildingMod(coord)?.kind) || newTile.objectHp <= 2) continue;
      this.world.setTile(coord, { ...newTile, objectHp: newTile.objectHp - 2 });
    }
  }

  public researched(id: ResearchId): boolean {
    return this.nights?.tech?.done.includes(id) ?? false;
  }

  public get era(): number {
    return currentEra(this.nights?.tech?.done ?? [], this.nights?.tier ?? 0, this.nights?.data ?? 0);
  }

  public get connectRadius(): number {
    return this.researched('long_link') ? RESEARCH_EFFECT.LONG_LINK : CONNECT_RADIUS;
  }

  /** 아직 연구하지 않아 지을 수 없으면 그 연구 이름. */
  public lockedBy(buildingId: string, playerId = this.localPlayerId): string | null {
    const stat = this.nights ? findBuilding(buildingId)?.need : undefined;
    if (stat && !this.hasUnlock('build', stat, playerId)) return `건설 ‘${unlockName('build', stat)}’ 칸`;
    const need = this.nights ? researchFor(buildingId) : undefined;
    // 구조도: 대포·돌 벽·탄약 공장·연구소는 첫 업그레이드, 화살 포탑은 두 번째 업그레이드 뒤에 열린다.
    const core = this.nights ? CORE_LEVEL_LOCKS[buildingId] : undefined;
    if (core && (this.coreState?.level ?? 1) < core) return `코어 Lv.${core}`;
    if (buildingId === 'rocket') return this.nights && this.era < ERA_NAMES.length ? '우주 시대' : null;
    const era = this.nights ? ERA_LOCKS[buildingId] : undefined;
    if (era && this.era < era) return `${ERA_NAMES[era - 1]} 시대`;
    return need && !this.researched(need.id) ? need.name : null;
  }

  /** 잠긴 까닭을 할 일로 풀어 쓴다. */
  private unlockHint(locked: string, verb: string): string {
    if (locked.endsWith('칸')) return `스탯에서 ${locked}을 열면 ${verb} 수 있어요.`;
    if (locked.startsWith('코어')) return `코어를 우클릭해 ${locked.slice(3)}로 올리면 ${verb} 수 있어요.`;
    if (locked.endsWith(' 시대')) return `‘${locked}’가 되면 ${verb} 수 있어요. 다음 시대 조건은 연구소에서 볼 수 있어요.`;
    return `연구소에서 '${locked}'을(를) 먼저 연구해 주세요.`;
  }

  /** 팀이 연구를 고른다. null이면 멈춘다. */
  public pickResearch(id: ResearchId | null): boolean {
    const n = this.nights;
    if (!n) return false;
    const tech = (n.tech ??= createTech());
    if (id !== null) {
      const spec = findResearch(id);
      if (!spec || tech.done.includes(id) || spec.era > this.era) return false;
    }
    tech.current = id;
    return true;
  }

  /** 이어진 연구소마다 창고에서 자원을 가져다 쓴다. */
  private tickResearch(dt: number): void {
    const tech = this.nights?.tech;
    const spec = tech?.current ? findResearch(tech.current) : undefined;
    if (!tech || !spec) return;
    const hubs = this.connectorHubs();
    const labs = [...this.researchStations.values()].filter((at) => this.isLinked(at, hubs)).length;
    if (!labs) return;
    const time = (this.workSeconds.get('research') ?? 0) + dt;
    if (time < 1) { this.workSeconds.set('research', time); return; }
    this.workSeconds.set('research', time - 1);
    const paid = (tech.paid[spec.id] ??= {});
    for (const need of spec.cost) {
      const have = this.stock.get(need.id) ?? 0;
      const take = Math.min(have, need.count - (paid[need.id] ?? 0), LAB_PER_SECOND * labs);
      if (take <= 0) continue;
      this.stock.set(need.id, have - take);
      paid[need.id] = (paid[need.id] ?? 0) + take;
    }
    if (spec.cost.some((need) => (paid[need.id] ?? 0) < need.count)) return;
    const before = this.era;
    this.news(`연구를 마쳤어: ${spec.name}`);
    tech.done.push(spec.id);
    tech.current = null;
    delete tech.paid[spec.id];
    this.emitToast(`연구 완료: ${spec.name}! 연구소에서 다음 연구를 골라 주세요.`);
    this.announceEra(before);
  }

  private announceEra(before: number): void {
    if (this.era > before) this.emitToast(`${ERA_NAMES[this.era - 1]} 시대가 열렸어요! 새로 만들 수 있는 것: ${openedByEra(this.era).join('·')}`);
  }

  public connectorHubs(without?: string): Hub[] {
    const core = this.coreCoord;
    if (!core) return [];
    const relays = [...this.power.nodes.values()].filter((n) => n.kind === 'relay' && n.id !== without).map((n) => ({ key: n.id, x: n.x, y: n.y }));
    const hubs = connectorNetwork({ x: core.x + 0.5, y: core.y + 0.5 }, relays, this.connectRadius);
    // 전초기지도 저마다 뿌리가 된다.
    for (const o of this.outposts) {
      const root = { x: o.x + 0.5, y: o.y + 0.5 };
      const [own, ...rest] = connectorNetwork(root, relays, this.connectRadius);
      hubs.push({ ...own!, key: `outpost:${o.x},${o.y}` }, ...rest);
    }
    return hubs;
  }

  /** 줄이 꽉 차서 멈춘 포탑. */
  public overloadedTurrets(hubs = this.connectorHubs()): Set<string> {
    const users = [...this.turrets].filter(([, t]) => t.coord.layer === this.coreCoord?.layer)
      .map(([key, t]) => ({ key, x: t.coord.x + 0.5, y: t.coord.y + 0.5 }))
      // 코어와 마찬가지로 전초기지 코어에 바로 닿는 포탑은 세지 않는다.
      .filter((u) => !this.outposts.some((o) => Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) <= this.connectRadius));
    return overloadedKeys(hubs, users, this.connectRadius, LINE_CAPACITY);
  }

  /** 이 연결기가 끊기면 멈추는 건물. */
  public dependentsOf(relay: TileCoord): TileCoord[] {
    const before = this.connectorHubs();
    const after = this.connectorHubs(tileKey(relay));
    const full = this.overloadedTurrets(before);
    const fullAfter = this.overloadedTurrets(after);
    return [...this.turrets.values(), ...this.miners.values(), ...this.furnaces.values(), ...this.assemblers.values()].map((m) => m.coord)
      .filter((at) => this.isLinked(at, before) && !full.has(tileKey(at)) && (!this.isLinked(at, after) || fullAfter.has(tileKey(at))));
  }

  /** 설비가 작동하려면 코어나 이어진 연결기 둘레에 있어야 한다. 지하는 예외다. */
  public isLinked(coord: TileCoord, hubs: readonly { x: number; y: number }[] = this.connectorHubs()): boolean {
    if (!this.coreCoord || coord.layer !== this.coreCoord.layer) return true;
    return hubs.some((h) => Math.hypot(h.x - (coord.x + 0.5), h.y - (coord.y + 0.5)) <= this.connectRadius);
  }

  public isInBuildArea(target: TileCoord): boolean {
    if (!this.coreCoord) {
      return true;
    }
    // 지하는 동굴 안이 전부다. 전력이 닿기 전에도 횃불을 놓을 수 있어야 한다.
    if (target.layer < 0) return true;
    if (target.layer !== this.coreCoord.layer) {
      return false;
    }
    if (tileDistanceSq(this.coreCoord, target) <= this.coreBuildRadius * this.coreBuildRadius) {
      return true;
    }
    // 코어 전력망에 연결된 중계기는 건설 가능 영역을 넓힌다 (v0.5 §6-3)
    return this.isLinked(target);
  }

  /** 곁에 있는 제작 설비들. */
  public nearStations(playerId = this.localPlayerId): Set<CraftStation> {
    const found = new Set<CraftStation>();
    const p = this.players.get(playerId);
    if (!p) return found;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const object = this.world.getTile(this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer })).object;
      if (object === TileObjectType.CookTable) found.add('cook');
      else if (object === TileObjectType.AlloyFurnace) found.add('alloy');
      else if (object === TileObjectType.Furnace) found.add('furnace');
      else if (object === TileObjectType.Workbench) {
        // 위 단계 제작대는 아래 단계 일도 한다.
        const tier = this.benchTierAt(this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer }));
        found.add('workshop');
        if (tier >= 2) found.add('advanced');
        if (tier >= 3) found.add('elite');
      }
    }
    return found;
  }

  private benchTierAt(coord: TileCoord): number {
    const kind = this.buildingMod(coord)?.kind;
    return kind === 'elite' ? 3 : kind === 'advanced' ? 2 : 1;
  }

  /** 곁에 있는 가장 높은 제작대 단계. 없으면 0. */
  public benchTier(playerId = this.localPlayerId): number {
    const near = this.nearStations(playerId);
    return near.has('elite') ? 3 : near.has('advanced') ? 2 : near.has('workshop') ? 1 : 0;
  }

  /** 아직 안 쓴 고대 칩. */
  public get chips(): number {
    return (this.nights?.data ?? 0) - (this.nights?.chipsSpent ?? 0);
  }

  private spendChips(count: number): void {
    if (this.nights && count) this.nights.chipsSpent = Math.max(0, (this.nights.chipsSpent ?? 0) + count);
  }

  public isNearWorkbench(radius = 3.5, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p) return false;
    const r = Math.ceil(radius);
    const center = p.currentTileCoord;
    const rSq = radius * radius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const tc = offsetTile(center, dx, dy);
        if (this.world.getTile(this.world.anchorOf(tc)).object === TileObjectType.Workbench) {
          const ddx = tc.x + 0.5 - p.x;
          const ddy = tc.y + 0.5 - p.y;
          if (ddx * ddx + ddy * ddy <= rSq) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public canPlaceObjectAt(target: TileCoord, objType: TileObjectType, playerId = this.localPlayerId, size?: TileSize): boolean {
    if (size) {
      // 광맥 노출이나 건설 범위는 기준 칸으로 보고, 나머지 칸은 비어 있기만 하면 된다.
      for (const { dx, dy } of footprint(size)) {
        if ((dx || dy) && !this.partFits({ x: target.x + dx, y: target.y + dy, layer: target.layer }, undefined, objType === TileObjectType.OutpostCore)) return false;
      }
    }
    if (!this.world.isInBounds(target)) {
      return false;
    }
    if (target.layer > 0) return false;
    const existing = this.world.getTile(target);
    if (existing.ground === GroundType.Lava) {
      return false;
    }
    if (objType === TileObjectType.GeothermalGenerator && existing.ground !== GroundType.GeothermalVent) {
      return false;
    }
    if (target.layer < 0 && (objType === TileObjectType.SolarPanel || objType === TileObjectType.Core || objType === TileObjectType.RocketPad)) return false;
    // 검은 굴에는 연결기 신호가 닿지 않아 횃불만 놓는다.
    if (target.layer <= DEEP.LAYER && objType !== TileObjectType.Torch) return false;
    if (objType === TileObjectType.AutoMiner && this.veinBeside(target) === undefined) return false;
    if (existing.object !== TileObjectType.None && existing.object !== TileObjectType.AlienGrass &&
        !(existing.object === TileObjectType.GeothermalVent && objType === TileObjectType.GeothermalGenerator)) {
      return false;
    }
    if (objType !== TileObjectType.Core && objType !== TileObjectType.OutpostCore && !this.isInBuildArea(target)) {
      return false;
    }
    if (objType === TileObjectType.Core && this.coreCoord !== null) {
      return false;
    }
    if (isObjectSolid(objType)) {
      const checkPlayers = this.getConnectedPlayers();
      const targets = checkPlayers.length > 0 ? checkPlayers : [this.players.get(playerId) ?? this.player];
      for (const pl of targets) {
        const minX = pl.x - pl.radius;
        const maxX = pl.x + pl.radius;
        const minY = pl.y - pl.radius;
        const maxY = pl.y + pl.radius;
        if (maxX > target.x && minX < target.x + 1 && maxY > target.y && minY < target.y + 1) {
          return false;
        }
      }
    }
    return true;
  }

  /** 큰 건물의 나머지 칸이 들어갈 수 있는 빈 땅인지. 전초기지는 나무와 바위를 밀어내고 앉는다. */
  private partFits(at: TileCoord, players: readonly PlayerState[] = this.getConnectedPlayers(), overNature = false): boolean {
    if (!this.world.isInBounds(at)) return false;
    const tile = this.world.getTile(at);
    if (tile.ground === GroundType.Lava || (tile.object !== TileObjectType.None && tile.object !== TileObjectType.AlienGrass && !(overNature && NATURE.has(tile.object)))) return false;
    return !players.some((p) => p.layer === at.layer && p.x + p.radius > at.x && p.x - p.radius < at.x + 1 && p.y + p.radius > at.y && p.y - p.radius < at.y + 1);
  }

  /** 이 자리에 들어가면 건물 크기를, 막혀 있으면 undefined(1칸)를 돌려준다. */
  private sizeThatFits(at: TileCoord, size: TileSize | undefined, players?: readonly PlayerState[]): TileSize | undefined {
    return size && footprint(size).every(({ dx, dy }) => (!dx && !dy) || this.partFits({ x: at.x + dx, y: at.y + dy, layer: at.layer }, players)) ? size : undefined;
  }

  /** 옛 저장의 한 칸짜리 건물을 새 크기로 키운다. 곁이 막힌 건물은 그대로 둔다. */
  public adoptBuildingSizes(): void {
    // 저격 포탑은 그림만 높고 땅은 한 칸이다. 두 칸으로 지었던 것도 줄인다.
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      const size = buildingFor(newTile.object, this.buildingMod(coord)?.kind)?.size;
      if (size?.w === 1 && size.h === 1 && newTile.size?.h !== 1) this.world.setTile(coord, { ...this.world.getTile(coord), size });
    }
    if (this.guideFlags.has(SIZED_FLAG)) return;
    this.guideFlags.add(SIZED_FLAG);
    const players = [...this.players.values()];
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (newTile.size) continue;
      const size = this.sizeThatFits(coord, buildingFor(newTile.object, this.buildingMod(coord)?.kind)?.size, players);
      if (size) this.world.setTile(coord, { ...this.world.getTile(coord), size });
    }
  }

  private handlePrimaryActionFor(p: PlayerState, input: PlayerInputState): void {
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Weapon) {
      const weapon = weaponFor(held), need = this.useNeed(held, p.id);
      if (need) {
        // 아직 못 쓰는 무기를 들면 주먹으로 싸운다.
        if (input.primaryPressed) this.emitToast(`${craftedByItem(held.id)!.name}은(는) 스탯에서 ‘${unlockName(...need)}’ 칸을 열어야 쓸 수 있어요.`, p.id);
        this.useWeaponFor(p, FIST);
      } else if (weapon) {
        this.useWeaponFor(p, weapon);
      }
      return;
    }

    if (!isStackEmpty(held) && isToolGear(held.id)) {
      if (input.primaryPressed) this.wearTool(p);
      return;
    }

    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Food) {
      if (input.primaryPressed && p.eatTimer <= 0) {
        if (p.hp >= p.maxHp && !foodFor(held)?.buff) this.emitToast('체력이 가득해요. 다치면 먹어요.', p.id);
        else { p.eatItem = held.id; p.eatTimer = SATIETY.EAT_SECONDS; }
      }
      return;
    }

    // 무기가 없어도 앞에 적이나 둥지가 닿으면 주먹이 먼저 나간다. 놓을 물건을 들었을 때는 놓는다.
    if ((isStackEmpty(held) || heldDef.category !== ItemCategory.Placeable) && !p.primaryLocked && this.fistReaches(p)) {
      this.useWeaponFor(p, FIST);
      return;
    }

    const target = this.getAimedTile(input.aimWorldX, input.aimWorldY, p.id);
    if (!this.isWithinReach(target, p.id)) {
      return;
    }

    if (
      !isStackEmpty(held) &&
      heldDef.category === ItemCategory.Placeable &&
      heldDef.placesObject !== TileObjectType.None
    ) {
      const building = this.nights ? buildingForItem(held.id) : undefined;
      if (building) {
        // 벽·연결기·횃불은 누른 채 끌면 지나간 칸에 이어 놓는다. 못 놓는 칸은 조용히 건너뛴다.
        const dragging = input.primaryHeld && DRAG_BUILDINGS.has(building.id) && !this.buildProblem(building.id, target, p.id);
        if ((input.primaryPressed || dragging) && this.tryBuild(building.id, target.x, target.y, p.id)) p.primaryLocked = true;
      } else if (input.primaryPressed && this.tryPlaceItemFor(p, target, heldDef.placesObject)) {
        p.primaryLocked = true;
      }
      return;
    }

    if (p.primaryLocked || p.swingCooldownTimer > 0) {
      return;
    }

    let tier = ToolTier.Hand;
    let power = 10;
    let toolKind = ToolKind.None;
    let repairPower = 0;
    let pace = 1;

    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Tool) {
      const tool = toolFor(held);
      tier = tool.tier;
      power = tool.power;
      toolKind = tool.kind;
      repairPower = tool.repair;
      pace = tool.pace;
    }

    if (toolKind === ToolKind.Wrench) {
      if (this.tryRepairStructure(target, (repairPower || 25) * this.repairScale(p.id), p.id)) {
        p.swingCooldownTimer = p.swingInterval * pace;
        return;
      }
    }

    if (toolKind === ToolKind.Shovel) {
      const tile = this.world.getTile(target);
      if (tile.object === TileObjectType.None) {
        if (tile.ground === GroundType.Grass) {
          tile.ground = GroundType.Dirt;
          this.world.setTile(target, tile);
          p.swingCooldownTimer = p.swingInterval * pace;
          return;
        }
        if (tile.ground === GroundType.Dirt) {
          tile.ground = GroundType.Grass;
          this.world.setTile(target, tile);
          p.swingCooldownTimer = p.swingInterval * pace;
          return;
        }
      }
    }

    // 자연의 것은 채집 창에서만 캔다. 좌클릭은 지은 것을 철거한다.
    if (target.layer > 0 || isGatherable(this.world.getTile(target).object)) return;
    this.tryMineTileFor(p, target, tier, power, toolKind);
    p.swingCooldownTimer = p.swingInterval * pace;
  }

  private leaveCarcass(enemy: EnemyEntity): void {
    if (this.carcasses.length >= GATHER.CARCASS_MAX) this.carcasses.splice(Math.max(0, this.carcasses.findIndex((c) => !c.boss)), 1);
    this.carcasses.push({ id: this.nextEntityId++, kind: enemy.kind, ...(enemy.leader ? { leader: true } : {}), ...(enemy.boss ? { boss: enemy.boss } : {}), ...(enemy.how ? { how: enemy.how } : {}), ...(enemy.rare ? { rare: true } : {}), lv: Math.min(layerTop(enemy.layer), (enemy.lv ?? Math.max(this.levelAt(enemy.x, enemy.y, enemy.layer), enemy.wild ? 1 : this.dangerLevel)) + (enemy.boss ? 2 : enemy.leader || enemy.rare ? 1 : 0)), x: enemy.x, y: enemy.y, layer: enemy.layer, left: enemy.boss ? BOSS.CARCASS_LIFE : GATHER.CARCASS_LIFE });
  }

  /** 겨눈 곳이나 발밑의 사체. 화면의 안내와 채집이 같이 쓴다. */
  public carcassNear(p: PlayerState, aimX: number, aimY: number): Carcass | null {
    const near = this.carcasses.filter((c) => c.layer === p.layer && Math.hypot(c.x - p.x, c.y - p.y) <= GATHER.REACH);
    const gap = (c: Carcass): number => Math.min(Math.hypot(c.x - aimX, c.y - aimY), Math.hypot(c.x - p.x, c.y - p.y) + 0.2);
    return near.filter((c) => gap(c) <= 1.4).sort((a, b) => gap(a) - gap(b))[0] ?? null;
  }

  private beginGather(p: PlayerState, carcass: number | null, tile: TileCoord | null, object: TileObjectType, seconds: number): void {
    this.closeModals(p.id);
    p.gather = { carcass, tile, object, pick: null, got: this.gotOf(carcass, tile, object), base: seconds, left: seconds, total: seconds, x: p.x, y: p.y, hp: p.hp };
  }

  /** 이미 챙긴 수. */
  private gotOf(carcass: number | null, tile: TileCoord | null, object: TileObjectType): GotCount {
    if (!tile) return { ...this.carcasses.find((c) => c.id === carcass)?.got };
    const known = this.gatherGot.get(tileKey(tile));
    return known?.object === object ? { ...known.got } : {};
  }

  /** 채집 창에서 누른 칸의 재료를 캐기 시작한다. */
  public pickGather(id: ItemId, playerId = this.localPlayerId): boolean {
    this.guideFlags.add('gathered');
    const g = this.getPlayer(playerId)?.gather;
    const items = g && this.gatherInfo(g, playerId)?.items, y = items && sureOf(items).find((o) => o.id === id && leftOf(o, g.got) > 0);
    if (!g || !items || !y || g.pick === id) return false;
    const lock = this.gatherLock(y, playerId);
    if (lock?.endsWith('칸')) { this.emitToast(`${getItemDefinition(id).displayName}: 스탯에서 ${lock}을 열어야 캘 수 있어요.`, playerId); return false; }
    if (lock) { this.emitToast(`${getItemDefinition(id).displayName}: ${lock}${/[삽칼]$/.test(lock) ? '이' : '가'} 있어야 캘 수 있어요. C의 ‘골라 만들기’에서 만들어요.`, playerId); return false; }
    g.pick = id;
    g.left = g.total = unitSeconds(items, g.base);
    return true;
  }

  /** 창이 열린 채 다시 우클릭하면 앞의 칸부터 차례로 캔다. */
  private pickNext(p: PlayerState): void {
    const g = p.gather;
    if (!g || g.pick !== null) return;
    const left = sureOf(this.gatherInfo(g, p.id)?.items ?? []).filter((y) => leftOf(y, g.got) > 0);
    // 맨손이면 잠긴 칸을 건너뛰고, 잠긴 것만 남았으면 무엇이 필요한지 알린다.
    const next = left.find((y) => !this.gatherLock(y, p.id)) ?? left[0];
    if (next) this.pickGather(next.id, p.id);
  }

  private startCarcassGather(p: PlayerState, aimX: number, aimY: number): boolean {
    const body = this.carcassNear(p, aimX, aimY);
    if (!body) return false;
    if (p.gather?.carcass === body.id) this.pickNext(p);
    else {
      const slot = this.toolSlotFor(p, { tool: ToolKind.Knife }), knife = slot < 0 ? null : toolFor(p.inventory.getSlot(slot));
      const cut = knife ? Math.max(0.5, Math.min(1.5, (getItemDefinition(ItemId.StoneKnife).miningPower / Math.max(1, knife.power)) * knife.pace)) : 1;
      this.beginGather(p, body.id, null, TileObjectType.None, GATHER.CARCASS_SECONDS * cut * (1 - carcassCut(this.boostOf('gather', 0, p.id))));
    }
    return true;
  }

  private startTileGather(p: PlayerState, target: TileCoord): boolean {
    const tile = this.world.getTile(target);
    const object = tile.object;
    if (!isGatherable(object) || !this.isWithinReach(target, p.id)) return false;
    const current = p.gather?.tile;
    if (current && current.x === target.x && current.y === target.y && current.layer === target.layer) { this.pickNext(p); return true; }
    const slot = this.toolSlotFor(p, { tool: toolOf(object), tier: getObjectDefinition(object).requiredToolTier }), tool = slot < 0 ? null : toolFor(p.inventory.getSlot(slot));
    const hits = Math.ceil(tile.objectHp / Math.max(10, (tool ? digPower(object, tool.power, tool.kind) : 10) * (p.foodBuff === 'pie' ? PIE_MINING_MULT : 1)));
    const seconds = Math.min(GATHER.MAX_SECONDS, Math.max(GATHER.MIN_SECONDS, hits * p.swingInterval * (tool?.pace ?? 1)));
    this.beginGather(p, null, { ...target }, object, seconds * this.gatherPace(p) * (p.inventory.countOf(ItemId.SwiftGloves) > 0 ? GLOVES_COOLDOWN_MULT : 1));
    return true;
  }

  /** 채집하는 것의 재료 레벨. */
  public gatherLevel(g: GatherState): number {
    if (g.tile) return this.levelAt(g.tile.x, g.tile.y, g.tile.layer);
    return this.carcasses.find((c) => c.id === g.carcass)?.lv ?? 1;
  }

  /** 밤이 깊어질수록 습격해 온 적의 재료 레벨이 오른다. */
  public get dangerLevel(): number { return Math.min(SURFACE_TOP, 1 + Math.floor(((this.nights?.night ?? 1) - 1) / 5)); }

  /** 채집 창에 보여 줄 이름과 얻는 것. */
  private gatherPerk(playerId: string): (at: number) => boolean { return (at) => !!this.nights && this.hasUnlock('gather', at, playerId); }

  public gatherInfo(gather: GatherState, playerId = this.localPlayerId): { title: string; items: Yield[] } | null {
    if (gather.carcass !== null) {
      const body = this.carcasses.find((c) => c.id === gather.carcass);
      const more = SKILL_FX.HUNT_CHANCE * this.boostOf('gather', 2, playerId);
      return body ? { title: carcassName(body), items: bodyTools(perkYields(carcassYields(body.kind, body.leader, body.boss, body.how, body.rare).map((y) => (y.chance === undefined ? y : { ...y, chance: Math.min(1, y.chance + more) })), this.gatherPerk(playerId), body)) } : null;
    }
    return { title: getObjectDefinition(gather.object).displayName, items: this.tileYields(gather.object, playerId) };
  }

  /** 땅의 것 하나에서 나오는 것. 때려서 캐도 같다. */
  public tileYields(object: TileObjectType, playerId: string): Yield[] {
    const def = getObjectDefinition(object), amount = this.world.generator.dropsOf(object);
    const items: Yield[] = [];
    if (def.primaryDrop !== ItemId.None) items.push({ id: def.primaryDrop, count: amount.primary });
    if (def.secondaryDrop !== ItemId.None) items.push({ id: def.secondaryDrop, count: amount.secondary });
    const fine = FINE_OF[def.primaryDrop];
    if (fine !== undefined) items.push({ id: fine, count: 1, chance: GATHER.FINE_CHANCE + SKILL_FX.GATHER_FINE * this.boostOf('gather', 2, playerId) });
    return perkYields(tileTools(object, def.requiredToolTier, items), this.gatherPerk(playerId));
  }

  private tickGather(p: PlayerState, dt: number): void {
    const g = p.gather;
    if (!g) return;
    const body = g.carcass === null ? null : this.carcasses.find((c) => c.id === g.carcass);
    const gone = g.tile ? this.world.getTile(g.tile).object !== g.object : !body;
    if (gone || p.hp < g.hp || Math.hypot(p.x - g.x, p.y - g.y) > GATHER.MOVE_CANCEL) { p.gather = null; return; }
    g.got = this.gotOf(g.carcass, g.tile, g.object);
    const items = this.gatherInfo(g, p.id)!.items, picked = items.find((y) => y.id === g.pick);
    // 팀원이 먼저 챙겼으면 다시 고른다.
    if (!picked || leftOf(picked, g.got) <= 0 || this.gatherLock(picked, p.id)) { g.pick = null; return; }
    g.left -= dt;
    if (g.left > 0) return;
    g.left = g.total = unitSeconds(items, g.base);
    if (body) this.takeFromBody(p, body, picked, items);
    else {
      const at = g.tile!, slot = this.toolSlotFor(p, picked);
      this.takeFromTile(p, at, g.object, picked, items, slot);
      // 공명 곡괭이는 붙어 있는 같은 것에서도 하나씩 캔다.
      if (slot >= 0 && p.inventory.getSlot(slot).id === ItemId.ResonantPickaxe) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = offsetTile(at, dx, dy), got = this.gotOf(null, next, g.object);
        const y = this.world.getTile(next).object === g.object ? [picked, ...sureOf(items)].find((o) => leftOf(o, got) > 0 && !this.gatherLock(o, p.id)) : undefined;
        if (y) this.takeFromTile(p, next, g.object, y, items, slot);
      }
    }
    if (!p.gather) return;
    g.got = this.gotOf(g.carcass, g.tile, g.object);
    if (leftOf(picked, g.got) > 0) return;
    // 그 재료가 떨어지면 다음 재료로 넘어가고, 마르지 않는 광맥은 다시 누를 때까지 쉰다.
    const vein = !!g.tile && this.isEndless(g.object);
    if (vein) this.gatherGot.delete(tileKey(g.tile!));
    g.pick = null;
    if (vein) g.got = {}; else this.pickNext(p);
  }

  private isEndless(object: TileObjectType): boolean { return VEIN_ORES[object] !== undefined && !DIGGABLE.has(object); }

  private takeFromBody(p: PlayerState, body: Carcass, picked: Yield, items: readonly Yield[]): void {
    const slot = this.toolSlotFor(p, picked), lv = this.gatheredLevel(p, picked, body.lv ?? 1), got = (body.got ??= {});
    got[picked.id] = (got[picked.id] ?? 0) + 1;
    this.addStock(picked.id, 1, lv);
    this.emitToast(`채집 · ${getItemDefinition(picked.id).displayName} ${got[picked.id]}/${picked.count} (팀 창고)`, p.id);
    this.rollFinds(p, items, got, 1, body.lv ?? 1);
    this.train(p, 'gather', (STAT_XP.GATHER * items.length) / unitCount(items));
    if (sureOf(items).some((y) => leftOf(y, got) > 0)) return;
    if (slot >= 0) this.wearDown(p, slot, p.inventory.getSlot(slot), TOOL_SPENT);
    this.carcasses.splice(this.carcasses.indexOf(body), 1);
    for (const o of this.players.values()) if (o.gather?.carcass === body.id) o.gather = null;
  }

  /** 땅의 것에서 재료를 하나 챙긴다. 남은 것이 없으면 없애고, 마르지 않는 광맥은 처음부터 다시 센다. */
  private takeFromTile(p: PlayerState, at: TileCoord, object: TileObjectType, picked: Yield, items: readonly Yield[], slot: number): void {
    const got = this.gotOf(null, at, object), from = got[picked.id] ?? 0, mine = !!p.gather?.tile && tileEquals(p.gather.tile, at);
    got[picked.id] = from + 1;
    this.gatherGot.set(tileKey(at), { object, got });
    const count = this.giveDrop(p, at, picked.id, from, from + 1, picked.count, picked.id === getObjectDefinition(object).primaryDrop, slot, false, this.gatheredLevel(p, picked, this.levelAt(at.x, at.y, at.layer)));
    if (picked.scrap) this.train(p, 'gather', (STAT_XP.GATHER * GATHER.SCRAP_XP) / picked.count);
    else this.rollFinds(p, items, got, 1, this.levelAt(at.x, at.y, at.layer));
    this.guideFlags.add('gather');
    const endless = this.isEndless(object);
    if (endless && from + 1 >= picked.count) {
      this.threat.addActivity(0.15);
      this.addSignalNoise(at, 1.3);
      if (!mine) this.gatherGot.delete(tileKey(at));
    }
    const last = !endless && !picked.scrap && emptied(items, got);
    for (const listener of this.tileBrokenListeners) listener({ coord: at, objectType: object, partial: true, drops: count > 0 ? [{ id: picked.id, count }] : [] });
    if (!last) return;
    if (mine) p.gather = null;
    this.destroyTileObject(at, p);
  }

  /** 가방에서 그것을 캐기에 가장 좋은 도구의 칸. 맞는 도구가 없으면 -1. 손에 들지 않아도 알아서 꺼내 쓴다. */
  public toolSlotFor(p: PlayerState, y: Pick<Yield, 'tool' | 'tier'>): number {
    let best = -1, top = -1;
    if (!y.tool) return best;
    p.inventory.getSlotsSnapshot().forEach((stack, i) => {
      if (isStackEmpty(stack) || getItemDefinition(stack.id).category !== ItemCategory.Tool) return;
      const tool = toolFor(stack), force = toolLevel(stack) * 1000 + tool.power / tool.pace;
      if (tool.kind !== y.tool || tool.tier < (y.tier ?? ToolTier.Hand) || force <= top) return;
      best = i; top = force;
    });
    return best;
  }

  /** 지금 캘 수 없으면 필요한 도구의 이름. 캘 수 있으면 null. */
  public gatherLock(y: Yield, playerId = this.localPlayerId): string | null {
    const p = this.players.get(playerId);
    if (p && y.id === ItemId.BlackIron && this.nights && !this.hasUnlock('gather', GATHER_FX.BLACK_AT, p.id)) return `채집 ‘${unlockName('gather', GATHER_FX.BLACK_AT)}’ 칸`;
    if (p && y.id === ItemId.FrostIron && this.nights && !this.hasUnlock('gather', GATHER_FX.FROST_AT, p.id)) return `채집 ‘${unlockName('gather', GATHER_FX.FROST_AT)}’ 칸`;
    if (p && y.id === ItemId.HeartStone && this.nights && !this.hasUnlock('gather', GATHER_FX.HEART_AT, p.id)) return `채집 ‘${unlockName('gather', GATHER_FX.HEART_AT)}’ 칸`;
    return !p || !y.tool || y.bare || this.toolSlotFor(p, y) >= 0 ? null : toolLabel(y);
  }

  /** 지금 가진 도구나 맨손으로 거기서 하나라도 캘 수 있는지. */
  public canGather(object: TileObjectType, playerId = this.localPlayerId): boolean {
    return sureOf(this.tileYields(object, playerId)).some((y) => !this.gatherLock(y, playerId));
  }

  /** 실제로 들어오는 레벨. 도구보다 한 단계 높은 재료까지 제 레벨로 나오고, 맨손은 늘 레벨 1이다. */
  public gatheredLevel(p: PlayerState, y: Yield, raw: number): number {
    if (!y.tool) return raw;
    const slot = this.toolSlotFor(p, y);
    return slot < 0 ? 1 : Math.min(raw, toolLevel(p.inventory.getSlot(slot)) + 1);
  }

  /** 하나를 캘 때마다 좋은 재료가 나오는지 본다. 나온 것은 got에 적어 한 번만 나온다. */
  private rollFinds(p: PlayerState, items: readonly Yield[], got: GotCount, units: number, lv: number): void {
    const all = unitCount(items);
    for (const y of findsOf(items)) {
      if (p.layer > 0 || got[y.id] || this.gatherLock(y, p.id)) continue;
      if (this.nestRand(++this.gatherRolls + 977, this.day) >= 1 - (1 - unitChance(y.chance!, all)) ** units) continue;
      got[y.id] = y.count;
      this.addStock(y.id, y.count, this.gatheredLevel(p, y, lv));
      this.emitToast(`✨ ${getItemDefinition(y.id).displayName}을(를) 찾았어요! 팀 창고에 넣었어요.`, p.id);
    }
  }

  /** 땅에서 캔 재료의 from+1번째부터 to번째까지를 가방에 넣고 실제로 넣은 수를 돌려준다. 덤과 도구가 닳는 것은 마지막 하나에서 셈한다. */
  private giveDrop(p: PlayerState, target: TileCoord, id: ItemId, from: number, to: number, total: number, primary: boolean, slot = -1, spill = false, level?: number): number {
    let amount = to - from;
    if (primary) {
      const far = !!this.coreCoord && (target.layer !== this.coreCoord.layer || Math.hypot(target.x - this.coreCoord.x, target.y - this.coreCoord.y) > TOOL_GEAR_FX.FAR);
      const grown = (n: number): number => {
        const base = Math.round(n * (ORES.has(id) && this.hasCard('greed') ? CARD_FX.GREED_ORE : 1));
        return far ? this.withBackpack(p, base) : base;
      };
      amount = grown(to) - grown(from);
      this.train(p, 'gather', (STAT_XP.GATHER * (to - from)) / total);
    }
    this.learnGather(p, id);
    if (primary && to >= total) {
      const up = this.boostOf('gather', 1, p.id);
      if (up > 0 && this.nestRand(++this.gatherRolls + 2203, this.day) < SKILL_FX.GATHER_BONUS * up) amount += 1;
      const held = slot < 0 ? null : p.inventory.getSlot(slot);
      if (held?.forge?.part) {
        if (this.nestRand(++this.gatherRolls + 1511, this.day) < toolFor(held).bonus) amount += 1;
        this.wearDown(p, slot, held, TOOL_SPENT);
      }
    }
    const lv = isStockItem(id) ? level ?? this.levelAt(target.x, target.y, target.layer) : 1;
    const left = p.inventory.addItem(id, amount, lv);
    if (left > 0 && spill) this.addStock(id, left, lv);
    else if (left > 0) this.spillDrop(p, withLevel(id, left, lv));
    return amount - left;
  }

  /** 가방에 못 넣은 것을 발밑에 둔다. 곁에 둔 것이 있으면 합친다. */
  private spillDrop(p: PlayerState, stack: ItemStack): void {
    const near = this.dropBags.find((b) => b.layer === p.layer && Math.hypot(b.x - p.x, b.y - p.y) < 2);
    const same = near?.items.find((s) => sameKind(s, stack));
    if (same) same.count += stack.count;
    else if (near) near.items.push({ ...stack });
    else this.dropBags.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, items: [{ ...stack }] });
    this.emitToast('가방이 가득 차 바닥에 뒀어요. 창고나 상자에 비우고 오세요.', p.id);
  }

  private tickCarcasses(dt: number): void {
    for (const c of this.carcasses) c.left -= dt;
    for (let i = this.carcasses.length - 1; i >= 0; i--) if (this.carcasses[i]!.left <= 0) this.carcasses.splice(i, 1);
  }

  /** 우클릭을 누르고 있으면 겨눈 건물을 고친다. 재료는 들지 않는다. */
  private canBuild(level: number, playerId: string): boolean { return !!this.nights && this.hasUnlock('build', level, playerId); }

  private repairScale(playerId: string): number {
    return (this.hasCard('mechanic') ? CARD_FX.MECHANIC_REPAIR : 1) * (this.canBuild(BUILD_FX.QUICK, playerId) ? BUILD_FX.REPAIR : 1) * (1 + TREE_FX.REPAIR * stepsOf(this.treeOf(playerId), 'build', 0));
  }

  /** 지금 그 사람이 이 건물을 손볼 수 있는지(함정 10, 포탑 25). */
  public canTune(coord: TileCoord, playerId = this.localPlayerId): boolean {
    const tile = this.world.getTile(coord);
    const need = TRAPS.has(tile.object) ? BUILD_FX.TRAP : tile.object === TileObjectType.Turret ? BUILD_FX.TUNE : null;
    return need !== null && !tile.tuned && this.canBuild(need, playerId);
  }

  /** 함정이나 포탑을 손본다. 함정은 둘레 8칸의 함정도 함께. */
  public tryTune(x: number, y: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const target = { x, y, layer: p.layer };
    if (!this.world.isInBounds(target)) return false;
    const at = this.world.anchorOf(target);
    if (this.distanceTo(at, playerId) > 6) return false;
    const trap = TRAPS.has(this.world.getTile(at).object), spots = [at];
    if (trap) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) spots.push(offsetTile(at, dx, dy));
    let done = 0;
    for (const spot of spots) {
      if (!this.world.isInBounds(spot) || !this.canTune(spot, playerId) || TRAPS.has(this.world.getTile(spot).object) !== trap) continue;
      this.world.setTile(spot, { ...this.world.getTile(spot), tuned: true });
      done += 1;
    }
    if (done) this.emitToast(trap ? `함정 ${done}개를 손봤어요.` : `포탑을 손봤어요. 피해 +${Math.round((BUILD_FX.TURRET - 1) * 100)}%`, playerId);
    return done > 0;
  }

  /** 건설 30: 재료를 들여 코어의 최대 체력을 한 번 올린다. */
  public tryFortifyCore(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), core = this.coreState, at = this.coreCoord;
    if (!p?.isAlive || !core || !at || !this.nights || this.nights.fortified || !this.canBuild(BUILD_FX.FORTIFY, playerId)) return false;
    if (p.layer !== at.layer || Math.hypot(at.x + 0.5 - p.x, at.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 강화할 수 있어요.', playerId);
      return false;
    }
    const short = CORE_FORTIFY_COST.find(({ id, count }) => this.teamCount(id, playerId) < count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return false;
    }
    this.spend(p, CORE_FORTIFY_COST);
    this.nights.fortified = true;
    this.setCoreLevel(core.level);
    this.emitToast(`${p.name}님이 코어를 강화했어요! 최대 체력 ${core.maxHp}`);
    return true;
  }

  private handRepair(p: PlayerState, dt: number, inp: PlayerInputState, reviving: ReadonlyMap<string, PlayerState>): void {
    const busy = !inp.interactHeld || [...reviving.values()].includes(p);
    const target = busy ? null : this.getAimedTile(inp.aimWorldX, inp.aimWorldY, p.id);
    if (!target || !this.isWithinReach(target, p.id)) { this.repairTimers.delete(p.id); return; }
    const time = (this.repairTimers.get(p.id) ?? 0) + dt;
    if (time < HAND_REPAIR.SECONDS) { this.repairTimers.set(p.id, time); return; }
    this.repairTimers.set(p.id, 0);
    const amount = HAND_REPAIR.HP * this.repairScale(p.id);
    this.tryRepairStructure(target, amount, p.id, true);
    // 벽이나 문을 가리키면 둘레 8칸의 벽·문도 함께 고친다.
    const aimed = this.world.getTile(target).object;
    if (!WALLS.has(aimed) && aimed !== TileObjectType.Gate) return;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const near = offsetTile(target, dx, dy);
        const object = this.world.getTile(near).object;
        if (WALLS.has(object) || object === TileObjectType.Gate) this.tryRepairStructure(near, amount, p.id, true);
      }
    }
  }

  private tryRepairStructure(target: TileCoord, amount: number, playerId: string, quiet = false): boolean {
    const tile = this.world.getTile(target);
    if (!isPlayerBuiltStructure(tile.object)) {
      return false;
    }
    if (tile.object === TileObjectType.Core && this.coreState) {
      if (this.coreState.hp >= this.coreState.maxHp) {
        return false;
      }
      const next = Math.min(this.coreState.maxHp, this.coreState.hp + amount);
      const gained = next - this.coreState.hp;
      this.coreState.hp = next;
      this.trainRepair(target, gained, playerId);
      const ev: StructureRepairedEvent = {
        coord: target,
        amount: gained,
        hp: this.coreState.hp,
        maxHp: this.coreState.maxHp,
      };
      for (const l of this.structureRepairedListeners) l(ev);
      if (!quiet) this.emitToast(`기지 코어 수리 +${gained} (${this.coreState.hp}/${this.coreState.maxHp})`, playerId);
      return true;
    }
    if (tile.objectHp >= tile.objectMaxHp) {
      return false;
    }
    const next = Math.min(tile.objectMaxHp, tile.objectHp + amount);
    const gained = next - tile.objectHp;
    tile.objectHp = next;
    this.trainRepair(target, gained, playerId);
    if (tile.object === TileObjectType.RocketPad && this.rocketState) {
      this.rocketState.hp = next;
    }
    this.world.setTile(target, tile);
    this.emitTileDamaged({ coord: target, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    if (quiet) return true;
    const ev: StructureRepairedEvent = {
      coord: target,
      amount: gained,
      hp: tile.objectHp,
      maxHp: tile.objectMaxHp,
    };
    for (const l of this.structureRepairedListeners) l(ev);
    this.emitToast(`${getObjectDefinition(tile.object).displayName} 수리 +${gained}`, playerId);
    return true;
  }

  private critical(onHit: OnHit | undefined): number {
    return onHit?.crit && this.nestRand(++this.gatherRolls + 613, this.day) < onHit.crit ? 2 : 1;
  }

  private strikeByHand(p: PlayerState, e: EnemyEntity, damage: number, kx: number, ky: number, pierce: boolean, onHit: OnHit | undefined): void {
    e.lastBy = p.id;
    e.how = 'melee';
    this.damageEnemy(e, damage * this.critical(onHit), kx, ky, pierce, undefined, true);
    if (onHit) this.applyOnHit(p, e, onHit);
  }

  /** 불·독은 적에게, 흡혈·회복은 때린 사람에게. */
  private applyOnHit(p: PlayerState | undefined, e: EnemyEntity, onHit: OnHit): void {
    if (e.hp > 0) {
      if (onHit.burn) e.burnSeconds = Math.max(e.burnSeconds ?? 0, onHit.burn);
      if (onHit.poison) { e.poisonSeconds = 3; e.poisonDps = Math.max(e.poisonDps ?? 0, onHit.poison); }
    }
    if (!p || !p.isAlive) return;
    const heal = (onHit.leech ?? 0) + (e.hp <= 0 ? onHit.mend ?? 0 : 0);
    if (heal) p.hp = Math.min(p.maxHp, p.hp + Math.round(heal));
  }

  private fistReaches(p: PlayerState): boolean {
    const touches = (o: { x: number; y: number; layer: number; radius: number }): boolean =>
      o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= FIST.range + o.radius
      && Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), p.aimAngleRad)) <= FIST.arcRad * 0.5;
    return this.enemies.some((e) => !e.burrowed && touches(e)) || this.nests.some(touches);
  }

  /** 전투 스탯의 덤과, 아슬아슬하게 피한 뒤 첫 공격의 덤을 얹는다. */
  private sharpened(p: PlayerState, weapon: WeaponDefinition): WeaponDefinition {
    const hunt = this.boostOf('combat', 0, p.id);
    if (hunt > 0) weapon = { ...weapon, damage: Math.round(weapon.damage * (1 + SKILL_FX.HUNT_DAMAGE * hunt)) };
    if (p.perfectSeconds > 0) {
      weapon = { ...weapon, damage: Math.round(weapon.damage * DODGE.DAMAGE) };
      p.perfectSeconds = 0;
    }
    return weapon;
  }

  /** 닿는 적과 둥지를 모두 때린다. hits에 있는 것은 건너뛰고 새로 때린 것을 적는다. 적을 때렸으면 true. */
  private meleeHit(p: PlayerState, weapon: WeaponDefinition, touches: (o: { x: number; y: number; radius: number }) => boolean, hits = new Set<number>()): boolean {
    const struck: EnemyEntity[] = [];
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e || e.layer !== p.layer || hits.has(e.id) || e.burrowed || (e.bossPattern === 'storm' && e.bossPhase !== 'land') || !touches(e)) continue;
      hits.add(e.id);
      const toEnemy = Math.atan2(e.y - p.y, e.x - p.x);
      this.strikeByHand(p, e, weapon.damage, Math.cos(toEnemy) * weapon.knockback, Math.sin(toEnemy) * weapon.knockback, !!weapon.armorPierce, weapon.onHit);
      if (weapon.slowSeconds) { e.shockSeconds = weapon.slowSeconds; e.shockStun = false; }
      struck.push(e);
    }
    if (weapon.chain && struck[0]) this.chainLightning(struck, weapon.chain);
    for (let i = this.nests.length - 1; i >= 0; i--) {
      const n = this.nests[i];
      if (!n || n.layer !== p.layer || hits.has(n.id) || !touches(n)) continue;
      hits.add(n.id);
      this.damageNest(n, weapon.damage, p);
    }
    return struck.length > 0;
  }

  private useWeaponFor(p: PlayerState, weapon: WeaponDefinition): void {
    if (p.attackCooldownTimer > 0) {
      return;
    }
    p.riding = false;
    weapon = this.sharpened(p, weapon);

    const angle = p.aimAngleRad;
    if (weapon.kind === 'melee_thrust' || weapon.kind === 'melee_arc') {
      p.attackCooldownTimer = weapon.cooldown;
      this.emitSwing(p, { range: weapon.range, arcRad: weapon.arcRad, kind: weapon.kind === 'melee_thrust' ? 'thrust' : 'arc', color: weapon.color }, angle);
      const near = (o: { x: number; y: number; radius: number }): boolean =>
        Math.hypot(o.x - p.x, o.y - p.y) <= weapon.range + o.radius && Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), angle)) <= weapon.arcRad * 0.5;
      if (this.meleeHit(p, weapon, near)) this.wearHeld(p, weapon);
      return;
    }

    if (weapon.kind === 'ranged') {
      // 가방에서 가장 앞에 있는 화살을 쏜다.
      const ammoSlot = weapon.ammoId === ItemId.None ? -1 : p.inventory.getSlotsSnapshot().findIndex((s) => s.id === weapon.ammoId);
      const arrow = ammoSlot < 0 ? null : p.inventory.getSlot(ammoSlot);
      if (weapon.ammoId !== ItemId.None && !(arrow && (this.savesAmmo() || p.inventory.removeAt(ammoSlot, 1)))) {
        this.emitToast(`${getItemDefinition(weapon.ammoId).displayName}이 부족합니다!`, p.id);
        p.attackCooldownTimer = 0.35;
        return;
      }
      p.attackCooldownTimer = weapon.cooldown;
      this.wearHeld(p, weapon);
      if (arrow) weapon = withArrow(weapon, arrow);
      const pellets = Math.max(1, weapon.pelletCount ?? 1);
      const spread = weapon.spreadRad ?? 0;
      for (let i = 0; i < pellets; i++) {
        const offset = pellets === 1 ? 0 : (i / (pellets - 1) - 0.5) * spread;
        this.spawnProjectile(
          'player',
          p.x,
          p.y,
          p.layer,
          angle + offset,
          weapon.projectileSpeed,
          weapon.damage,
          weapon.knockback,
          weapon.range,
          weapon.color,
          undefined,
          p.id,
          i === 0,
          weapon.id,
          weapon.burst,
          weapon.armorPierce,
        );
        const shot = this.projectiles[this.projectiles.length - 1]!;
        if (weapon.through) { shot.pierce = weapon.through; shot.hitIds = []; }
        if (weapon.onHit) shot.onHit = pellets === 1 ? weapon.onHit : { ...weapon.onHit, ...(weapon.onHit.leech ? { leech: weapon.onHit.leech / pellets } : {}) };
        if (weapon.chain && i === 0) shot.chain = weapon.chain;
      }
      return;
    }
  }

  private spawnProjectile(
    source: 'player' | 'turret',
    x: number,
    y: number,
    layer: number,
    angleRad: number,
    speed: number,
    damage: number,
    knockback: number,
    range: number,
    color: string,
    turretCoord?: TileCoord,
    ownerPlayerId?: string,
    emitSound = true,
    weaponId?: string,
    burst?: ProjectileEntity['burst'],
    armorPierce = false,
  ): void {
    this.projectiles.push({
      ...(burst ? { burst } : {}),
      ...(armorPierce ? { armorPierce } : {}),
      ...(this.hasCard('pierce') ? { pierce: CARD_FX.PIERCE, hitIds: [] } : {}),
      ...(weaponId === 'bow' || weaponId === 'burst_rifle' ? { rifle: true } : {}),
      id: this.nextEntityId++,
      source,
      x: x + Math.cos(angleRad) * 0.45,
      y: y + Math.sin(angleRad) * 0.45,
      layer,
      vx: Math.cos(angleRad) * speed,
      vy: Math.sin(angleRad) * speed,
      damage,
      knockback,
      remainingDistance: range,
      color,
      ownerPlayerId,
    });
    if (emitSound) {
      this.addSignalNoise({ x: Math.floor(x), y: Math.floor(y), layer }, source === 'turret' ? 1 : 2.4);
      const ev: ShotEvent = {
        source,
        x,
        y,
        angleRad,
        ...(turretCoord ? { turretCoord } : {}),
        ...(weaponId ? { weaponId } : {}),
      };
      for (const listener of this.shotListeners) {
        listener(ev);
      }
    }
  }

  /** 가방과 팀 창고를 합친 수. lv를 주면 그 레벨만 센다. */
  public teamCount(id: ItemId, playerId = this.localPlayerId, lv?: number): number {
    const p = this.players.get(playerId), own = p?.inventory.countOf(id, lv) ?? 0;
    // 훈련장에서는 팀 창고를 쓰지 않는다.
    return p && p.layer > 0 ? own : own + (lv === undefined ? this.stock.get(id) ?? 0 : this.stock.countAt(id, lv));
  }

  /** 모자란 첫 재료. 레벨을 고른 것을 먼저 떼어 놓고 나머지를 센다. */
  public shortOf(cost: readonly LevelCost[], playerId = this.localPlayerId): LevelCost | undefined {
    return cost.find((c) => c.lv !== undefined ? this.teamCount(c.id, playerId, c.lv) < c.count
      : this.teamCount(c.id, playerId) - cost.reduce((sum, o) => sum + (o.id === c.id && o.lv !== undefined ? o.count : 0), 0) < c.count);
  }

  /** 창고에서 먼저 쓰고, 모자란 만큼 가방에서 꺼낸다. 레벨을 고르지 않은 것은 낮은 레벨부터 쓴다. 쓴 것을 돌려준다. */
  private spend(p: PlayerState, cost: readonly LevelCost[]): UsedLot[] {
    const used: UsedLot[] = [];
    for (const { id, count, lv } of [...cost].sort((a, b) => Number(b.lv !== undefined) - Number(a.lv !== undefined))) {
      const lots = p.layer > 0 ? [] : this.stock.take(id, count, lv), fromStock = lots.reduce((sum, l) => sum + l[2], 0);
      if (fromStock) this.logStock(p.name, id, fromStock);
      used.push(...lots, ...(count > fromStock ? p.inventory.takeItem(id, count - fromStock, lv) : []));
    }
    return used;
  }

  /** 설비에 넣을 재료를 쓴다. 2단계 규칙에서는 창고 것도 쓴다. 모자라면 아무것도 쓰지 않는다. */
  private takeMaterial(p: PlayerState, id: ItemId, count: number): boolean {
    if (this.teamCount(id, p.id) < count) return false;
    this.spend(p, [{ id, count }]);
    return true;
  }

  /** 그 자리에서 나는 재료의 레벨. 코어에서 멀수록 높고 지하는 한 단계 더 높다. 지하 2층은 갱도에서의 거리로 정한다. */
  public levelAt(x: number, y: number, layer = 0): number {
    if (layer > 0) return 1;
    if (layer <= HEART.LAYER) return TOP_LEVEL;
    if (layer <= LAKE.LAYER) {
      const ice = this.iceShaftAt();
      return SURFACE_TOP + (ice && Math.hypot(x - ice.x, y - ice.y) >= LAKE.FAR ? 4 : 3);
    }
    if (layer <= DEEP.LAYER) {
      const shaft = this.shaftAt();
      return SURFACE_TOP + (shaft && Math.hypot(x - shaft.x, y - shaft.y) >= DEEP.FAR ? 2 : 1);
    }
    const core = this.coreCoord;
    return Math.min(SURFACE_TOP, ringLevel(Math.hypot(x - (core?.x ?? 0), y - (core?.y ?? 0))) + (layer === 0 ? 0 : 1));
  }

  /** 누가 창고에서 무엇을 썼는지. 같은 날 같은 사람·재료는 합친다. */
  private logStock(name: string, id: ItemId, count: number): void {
    const n = this.nights;
    if (!n) return;
    const ledger = (n.ledger ??= []);
    const at = ledger.findIndex((l) => l.day === this.day && l.name === name && l.id === id);
    const before = at < 0 ? 0 : ledger.splice(at, 1)[0]!.count;
    ledger.push({ day: this.day, name, id, count: before + count });
    if (ledger.length > LEDGER_MAX) ledger.splice(0, ledger.length - LEDGER_MAX);
  }

  /** 창고에 넣는다. 가득 찼으면 더 낮은 레벨을 밀어내고 들어간다. */
  private addStock(id: ItemId, count: number, lv = 1): number {
    const added = Math.max(0, Math.min(count, STOCK_CAP - (this.stock.get(id) ?? 0)));
    this.stock.put(id, added, lv);
    let left = count - added;
    for (let low = 1; low < lv && left > 0; low++) {
      const out = this.stock.take(id, left, low).reduce((sum, l) => sum + l[2], 0);
      this.stock.put(id, out, lv);
      left -= out;
    }
    return count - left;
  }

  /** 코어 곁에서 가방의 재료를 모두 창고에 넣는다. */
  public depositStock(playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    const core = this.coreCoord;
    if (!p || !core || !p.isAlive || p.layer !== core.layer) return 0;
    if (Math.hypot(core.x + 0.5 - p.x, core.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 넣을 수 있어요.', playerId);
      return 0;
    }
    let total = 0;
    for (const [slot, stack] of p.inventory.getSlotsSnapshot().entries()) {
      if (!isStockItem(stack.id) || stack.count <= 0) continue;
      const added = this.addStock(stack.id, stack.count, stack.lv);
      if (added) p.inventory.removeAt(slot, added);
      total += added;
    }
    this.emitToast(total ? `창고에 재료 ${total}개를 넣었어요.` : '넣을 재료가 없어요.', playerId);
    return total;
  }

  /** 코어 곁에서 창고의 재료를 가방으로 꺼낸다. 가방에 들어간 만큼만 빠진다. */
  public withdrawStock(id: ItemId, count: number, playerId = this.localPlayerId, level: unknown = undefined): number {
    const p = this.players.get(playerId);
    const core = this.coreCoord;
    const lv = level === undefined ? Math.max(1, this.stock.levels(id).findIndex((n) => n > 0) + 1) : clampLevel(level);
    const want = Math.min(Math.floor(count), this.stock.countAt(id, lv));
    if (!p || !core || !p.isAlive || p.layer !== core.layer || !(want > 0)) return 0;
    if (Math.hypot(core.x + 0.5 - p.x, core.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 꺼낼 수 있어요.', playerId);
      return 0;
    }
    const taken = want - p.inventory.addItem(id, want, lv);
    if (taken) { this.stock.take(id, taken, lv); this.logStock(p.name, id, taken); }
    this.emitToast(taken ? `${getItemDefinition(id).displayName}${lv > 1 ? ` Lv${lv}` : ''} ${taken}개를 꺼냈어요.` : '가방이 가득 찼어요.', playerId);
    return taken;
  }

  /** 지을 수 있는지. 못 지으면 까닭을 돌려준다. */
  public buildProblem(buildingId: string, target: TileCoord, playerId = this.localPlayerId): string | null {
    const spec = findBuilding(buildingId);
    if (!spec) return '지을 수 없어요.';
    if (!this.coreCoord) return '먼저 함선 기지를 켜 주세요.';
    if (target.layer > 0) return '훈련장에서는 지을 수 없어요.';
    // 만든 것을 가방에서 꺼내 놓는다(nights가 없는 시험 월드는 재료로 바로).
    const made = !!this.nights;
    const short = made ? undefined : spec.cost.find((cost) => this.teamCount(cost.id, playerId) < cost.count);
    const stocked = made && this.kitCount(spec.id, playerId) > 0;
    const post = spec.id === 'outpost' ? this.outpostProblem(target) : null;
    if (post) return post;
    // 이미 만들어 둔 것은 잠겨도 놓을 수 있다.
    const locked = stocked ? null : this.lockedBy(spec.id, playerId);
    if (locked) return spec.id === 'rocket' ? '다섯 번째 ‘우주’ 시대가 돼야 지을 수 있어요.' : this.unlockHint(locked, '지을');
    if (spec.id === 'rocket' && this.rocketState) return '탈출 로켓은 하나만 지을 수 있어요.';
    if (short) return `재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`;
    if (spec.object === TileObjectType.AutoMiner && this.veinBeside(target) === undefined) return '채굴기는 광맥 바로 옆(위·아래·양옆)에 지어요.';
    if (spec.object === TileObjectType.Gatherer && !this.gatherSources(target).length) return `채집기는 나무나 바위 ${GATHER_REACH}칸 안에 지어야 해요.`;
    if (spec.id !== 'outpost' && !this.isInBuildArea(target)) return '건설 범위 밖이에요. 연결기로 넓혀 주세요.';
    if (!this.canPlaceObjectAt(target, spec.object, playerId, spec.size)) {
      return spec.size && spec.size.w * spec.size.h > 1 ? `가로 ${spec.size.w}칸·세로 ${spec.size.h}칸의 빈 땅이 필요해요.` : '여기에는 지을 수 없어요.';
    }
    return made && !stocked ? `${spec.name}을(를) 먼저 만들어 주세요.` : null;
  }

  /** 만들어 가방에 둔 건물 수. */
  public kitCount(buildingId: string, playerId = this.localPlayerId): number {
    const spec = findBuilding(buildingId);
    return spec ? this.players.get(playerId)?.inventory.countOf(spec.item) ?? 0 : 0;
  }

  private noteWorkshop(key: string): void {
    const n = this.nights;
    if (n && !n.workshops?.includes(key)) (n.workshops ??= []).push(key);
  }

  /** 지금 만들 수 없는 까닭. 만들 수 있으면 null. */
  public orderProblem(buildingId: string, playerId = this.localPlayerId): string | null {
    const spec = findBuilding(buildingId);
    const p = this.players.get(playerId);
    if (!this.nights || !spec || !p?.isAlive) return '만들 수 없어요.';
    const bench = spec.bench ?? 1;
    if (!DIRECT_BUILDINGS.has(buildingId) && this.benchTier(playerId) < bench) return `${BENCH_NAMES[bench]} 곁에서 만들 수 있어요.`;
    const locked = this.lockedBy(buildingId, playerId);
    if (locked) return this.unlockHint(locked, '만들');
    if (buildingId === 'rocket' && this.rocketState) return '탈출 로켓은 하나만 지을 수 있어요.';
    if ((this.nights.orders?.length ?? 0) >= ORDER_CAP) return `예약은 ${ORDER_CAP}개까지예요.`;
    if ((spec.chips ?? 0) > this.chips) return `고대 칩 ${spec.chips}개가 필요해요. 원정 상자나 추락 화물에서 찾아요.`;
    const short = this.buildCost(spec, playerId).find((cost) => this.teamCount(cost.id, playerId) < cost.count);
    return short ? `재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요` : null;
  }

  /** 제작소에 예약한다. 재료는 지금 창고(모자라면 가방)에서 빠진다. 예약한 수를 돌려준다. */
  /** 그 사람이 이 건물을 만들 때 드는 재료. 건설 20이면 덜 든다. */
  public buildCost(spec: BuildingSpec, playerId = this.localPlayerId): BuildingSpec['cost'] {
    return this.canBuild(BUILD_FX.SAVE, playerId) ? thriftCost(spec.cost) : spec.cost;
  }

  /** 덜 들여 만든 건물의 수를 센다. 뺄 것이 없으면 false. */
  private countCheap(id: string, by: 1 | -1): boolean {
    const all = (this.nights!.cheap ??= {}), left = (all[id] ?? 0) + by;
    if (left < 0) return false;
    if (left) all[id] = left; else delete all[id];
    return true;
  }

  public orderBuilding(buildingId: string, count = 1, playerId = this.localPlayerId): number {
    if (!Number.isInteger(count) || count < 1) return 0;
    let done = 0;
    for (; done < Math.min(count, ORDER_CAP); done++) {
      const problem = this.orderProblem(buildingId, playerId);
      if (problem) {
        if (!done) this.emitToast(problem, playerId);
        break;
      }
      const player = this.players.get(playerId)!, spec = findBuilding(buildingId)!;
      const cheap = this.canBuild(BUILD_FX.SAVE, playerId);
      const used = this.spend(player, this.buildCost(spec, playerId));
      if (cheap) this.countCheap(spec.id, 1);
      this.spendChips(spec.chips ?? 0);
      // 제작소는 손으로 바로 만든다.
      if (DIRECT_BUILDINGS.has(buildingId)) this.grantRewards(player, [{ id: spec.item, count: 1 }]);
      else (this.nights!.orders ??= []).push({ id: buildingId, owner: playerId, ...this.timed(BUILD_SECONDS[buildingId] ?? 10, 'build', playerId), used, ...(cheap ? { cheap: true as const } : {}) });
    }
    // 예전에 지은 작업대도 제작소로 센다.
    if (done) this.noteNearWorkshops(playerId);
    return done;
  }

  private noteNearWorkshops(playerId: string): void {
    const p = this.players.get(playerId)!;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const at = this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer });
      if (this.world.getTile(at).object === TileObjectType.Workbench) this.noteWorkshop(tileKey(at));
    }
  }

  /** 내가 예약한 그 건물 가운데 마지막 하나를 물리고 재료를 창고에 돌려준다. */
  public cancelOrder(buildingId: string, playerId = this.localPlayerId): boolean {
    const orders = this.nights?.orders;
    const index = orders?.map((o) => o.id === buildingId && o.owner === playerId).lastIndexOf(true) ?? -1;
    const player = this.players.get(playerId);
    if (!orders || index < 0 || !player) return false;
    const spec = this.orderSpec(buildingId, orders[index]!);
    if (!spec) return false;
    const [order] = orders.splice(index, 1);
    if (order!.cheap) this.countCheap(buildingId, -1);
    // 쓴 재료를 레벨까지 그대로 돌려준다. 예전 저장의 예약에는 쓴 기록이 없다.
    const lots: readonly UsedLot[] = order!.used ?? spec.cost.map(({ id, count }) => [id, 1, count] as const);
    for (const [id, lv, count] of lots) {
      const left = isStockItem(id) ? count - this.addStock(id, count, lv) : count;
      if (left > 0) this.giveStack(player, withLevel(id, left, lv));
    }
    this.spendChips(-spec.chips);
    return true;
  }

  /** 예약의 내용. 건물이면 건물 목록에서, 아니면 골라 만들기·손질·제작법에서 읽는다. */
  public orderSpec(id: string, order?: Pick<WorkOrder, 'forge' | 'n' | 'pace'>): { item: ItemId; count: number; name: string; cost: readonly { id: ItemId; count: number }[]; chips: number; seconds: number } | null {
    const pace = order?.pace ?? 1;
    const arm = id.startsWith('arm:') ? findCrafted(id.slice(4)) : undefined;
    if (arm) return { item: order?.forge ? craftedItem(arm, order.forge.mats) : arm.item, count: arm.count ?? 1, name: arm.name, cost: order?.forge ? assembleCost(arm, order.forge.mats) : [], chips: arm.chips ?? 0, seconds: this.gearSeconds({ station: order?.forge ? stationOf(arm, order.forge.mats) : arm.station, seconds: arm.seconds }) * pace };
    const prep = id.startsWith('prep:') ? findProcess(id.slice(5)) : undefined;
    const n = order?.n ?? 1;
    if (prep) return { item: prep.to, count: n, name: prep.name, cost: [], chips: 0, seconds: prep.seconds * n * pace };
    const b = findBuilding(id);
    if (b) return { item: b.item, count: 1, name: b.name, cost: b.cost, chips: b.chips ?? 0, seconds: (BUILD_SECONDS[id] ?? 10) * pace };
    const r = this.crafting.getRecipe(id);
    return r ? { item: r.outputId, count: r.outputCount, name: r.displayName, cost: r.ingredients, chips: r.chips ?? 0, seconds: this.gearSeconds(r) * pace } : null;
  }

  /** 장비를 만드는 데 걸리는 초. 0이면 손으로 바로 만든다. */
  public gearSeconds(recipe: { station?: CraftStation; seconds?: number }): number {
    return this.nights && recipe.station ? recipe.seconds ?? GEAR_SECONDS[recipe.station] ?? 0 : 0;
  }

  private giveStack(p: PlayerState, stack: ItemStack): void {
    const left = p.inventory.addStack(stack);
    if (left) this.spillDrop(p, { ...stack, count: left });
  }

  /** 곁에서 그 단계의 일을 하는 가장 가까운 제작대. */
  private nearestBench(p: PlayerState, station: CraftStation): string | undefined {
    const need = station === 'elite' ? 3 : station === 'advanced' ? 2 : 1;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    let best: string | undefined, near = Infinity;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const at = this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer });
      if (this.world.getTile(at).object !== TileObjectType.Workbench || this.benchTierAt(at) < need) continue;
      const far = Math.hypot(x + dx + 0.5 - p.x, y + dy + 0.5 - p.y);
      if (far < near) { near = far; best = tileKey(at); }
    }
    return best;
  }

  /** 제작소마다 지금 만드는 것과, 곁에서 거드는 사람. */
  public workJobs(): { order: WorkOrder; at: TileCoord; helpers: PlayerState[] }[] {
    const waiting = [...(this.nights?.orders ?? [])];
    if (!waiting.length) return [];
    const benches = this.nights?.workshops ?? [];
    // 장비는 주문한 제작대가 하던 일을 잠깐 멈추고 먼저 만든다. 나머지는 빈 제작대가 앞에서부터 맡는다.
    const own = new Map<string, WorkOrder>();
    for (const key of benches) {
      const i = waiting.findIndex((o) => o.at === key);
      if (i >= 0) own.set(key, waiting.splice(i, 1)[0]!);
    }
    return benches.flatMap((key) => {
      const order = own.get(key) ?? waiting.shift();
      if (!order) return [];
      const [x, y, layer] = key.split(',').map(Number) as [number, number, number];
      return [{ order, at: { x, y, layer },
        helpers: this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === layer && Math.hypot(p.x - x - 0.5, p.y - y - 0.5) <= HELP.REACH) }];
    });
  }

  public get helpSpeed(): number { return HELP.SPEED; }

  private tickWorkshops(dt: number): void {
    const n = this.nights;
    // 예전 저장의 '가진 것'은 가방 아이템으로 옮긴다.
    for (const [id, mine] of Object.entries(n?.kits ?? {})) {
      const owner = this.players.get(id);
      if (!owner) continue;
      this.grantRewards(owner, Object.entries(mine).flatMap(([building, count]) => count > 0 ? [{ id: findBuilding(building)!.item, count }] : []));
      delete n!.kits![id];
    }
    if (!n?.orders?.length) return;
    n.workshops = (n.workshops ?? []).filter((key) => {
      const [x, y, layer] = key.split(',').map(Number);
      return this.world.getTile({ x: x!, y: y!, layer: layer! }).object === TileObjectType.Workbench;
    });
    const done = new Set<WorkOrder>();
    // 누가 그 제작소 곁에서 거들면 빨리 끝난다.
    this.workJobs().forEach(({ order, helpers }) => {
      order.left -= dt * (helpers.length ? HELP.SPEED : 1);
      if (order.left <= 0) done.add(order);
    });
    if (!done.size) return;
    const finished = n.orders.filter((o) => done.has(o));
    n.orders = n.orders.filter((o) => !done.has(o));
    for (const o of finished) {
      const owner = this.players.get(o.owner), spec = this.orderSpec(o.id, o);
      if (!spec) continue;
      if (o.id.startsWith('prep:')) {
        // 손질한 재료는 팀 창고로, 먹을 것은 만든 사람의 가방으로 간다.
        const lv = o.lv ?? 1, left = isStockItem(spec.item) ? spec.count - this.addStock(spec.item, spec.count, lv) : spec.count;
        if (owner && left > 0) this.giveStack(owner, withLevel(spec.item, left, lv));
        if (owner && findProcess(o.id.slice(5))?.skill === 'cook') this.learnCook(owner);
        else if (owner) this.train(owner, 'craft', STAT_XP.PROCESS * (o.n ?? 1));
        this.emitToast(`${getItemDefinition(spec.item).displayName} ${spec.count}개를 다 손질했어요.${isStockItem(spec.item) ? ' (팀 창고)' : ''}`, o.owner);
        continue;
      }
      if (owner) this.giveStack(owner, { id: spec.item, count: spec.count, ...(o.forge ? { forge: this.masterwork(owner, o.forge) } : {}) });
      if (owner && !findBuilding(o.id)) this.train(owner, 'craft', STAT_XP.GEAR);
      // 같은 것을 여러 개 예약했으면 마지막 것이 끝날 때 한 번만 알린다.
      if (!n.orders.some((left) => left.id === o.id && left.owner === o.owner)) {
        this.emitToast(`${spec.name} 제작이 끝나 가방에 들어왔어요.${findBuilding(o.id) ? ' 들고 땅을 눌러 놓으세요.' : ''}`, o.owner);
      }
    }
  }

  /** 지은 사람의 건설 스탯을 건물에 남긴다: 튼튼함(15), 손본 함정(10)·포탑(25). */
  private finishBuilding(p: PlayerState, target: TileCoord): void {
    const sturdy = this.sturdyScale(p.id), tuned = this.canTune(target, p.id);
    if (sturdy === 1 && !tuned) return;
    const tile = this.world.getTile(target), maxHp = Math.round(tile.objectMaxHp * sturdy);
    this.world.setTile(target, { ...tile, objectHp: maxHp, objectMaxHp: maxHp, ...(tuned ? { tuned: true as const } : {}) });
    // 로켓은 체력을 따로 들고 있다.
    if (tile.object === TileObjectType.RocketPad && this.rocketState) Object.assign(this.rocketState, { hp: maxHp, maxHp });
  }

  /** 그 사람이 지은 건물의 체력 배수. */
  private sturdyScale(playerId: string): number {
    return this.nights ? (this.canBuild(BUILD_FX.STRONG, playerId) ? BUILD_FX.STURDY : 1) * (1 + TREE_FX.STURDY * stepsOf(this.treeOf(playerId), 'build', 1)) : 1;
  }

  private armorTile(coord: TileCoord): void {
    const tile = this.world.getTile(coord);
    tile.objectMaxHp *= ARMORED_HP;
    tile.objectHp = tile.objectMaxHp;
    this.world.setTile(coord, tile);
  }

  /** 적이 연결기를 끊었다. 전력망에서 빠지기 전에 불러야 한다. */
  private reportCut(relay: TileCoord): void {
    const stopped = this.dependentsOf(relay).length;
    if (!stopped) return;
    const side = directionLabel(Math.atan2(relay.y - this.coreCoord!.y, relay.x - this.coreCoord!.x));
    this.emitToast(`${side} 연결기가 끊겼어요! 건물 ${stopped}개가 멈췄어요.`);
  }

  public buildingMod(coord: TileCoord): BuildingMod | undefined {
    return this.nights?.mods?.[tileKey(coord)];
  }

  private setBuildingMod(coord: TileCoord, mod: BuildingMod): void {
    if (this.nights) (this.nights.mods ??= {})[tileKey(coord)] = mod;
  }

  /** 곁의 건물을 한 단계 올린다. 벽은 다음 벽으로 바뀐다. */
  public upgradeBuilding(x: number, y: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!this.coreState || !p?.isAlive || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const target = this.world.anchorOf({ x, y, layer: p.layer });
    if (this.distanceTo(target, playerId) > 6) return false;
    const tile = this.world.getTile(target);
    const mod = this.buildingMod(target) ?? {};
    const cost = upgradeCost(tile.object, mod);
    if (!cost) return false;
    const wall = WALL_UPGRADES[tile.object];
    const level = mod.level ?? 1;
    const need = wall === undefined ? null : buildingFor(wall)!.need && this.lockedBy(buildingFor(wall)!.id, playerId);
    if (need) { this.emitToast(this.unlockHint(need, '바꿀'), playerId); return false; }
    if (wall === undefined && level >= MAX_LEVEL[this.coreState.level]) {
      this.emitToast('코어 등급을 올리면 더 올릴 수 있어요.', playerId);
      return false;
    }
    const short = cost.find((c) => this.teamCount(c.id, playerId) < c.count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return false;
    }
    this.spend(p, cost);
    if (wall !== undefined) {
      // 전에 튼튼하게 지은 벽은 바꿔도 튼튼하다.
      const next = createTileWithObject(tile.ground, tile.biome, wall);
      const most = BUILD_FX.STURDY * (1 + TREE_FX.STURDY * TREE_BANDS.length), before = Math.min(most, tile.objectMaxHp / getObjectDefinition(tile.object).maxHp);
      const scale = Math.max(this.sturdyScale(playerId), before);
      this.world.setTile(target, { ...next, objectHp: Math.round(next.objectHp * scale), objectMaxHp: Math.round(next.objectMaxHp * scale) });
    }
    else this.setBuildingMod(target, { ...mod, level: level + 1 });
    return true;
  }

  /** 포탑의 특화를 고른다(건설 55). 값을 다시 내면 다른 것으로 바꾼다. */
  public trySpecialize(x: number, y: number, special: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || !isSpecial(special) || !Number.isInteger(x) || !Number.isInteger(y) || !this.canBuild(BUILD_FX.SPECIAL, playerId)) return false;
    const target = this.world.anchorOf({ x, y, layer: p.layer }), mod = this.buildingMod(target) ?? {};
    if (this.world.getTile(target).object !== TileObjectType.Turret || this.distanceTo(target, playerId) > 6 || mod.special === special) return false;
    const short = this.shortOf(SPECIAL_COST, playerId);
    if (short) { this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId); return false; }
    this.spend(p, SPECIAL_COST);
    this.setBuildingMod(target, { ...mod, special });
    this.emitToast(`포탑 특화: ${TURRET_SPECIALS[special].name}. ${TURRET_SPECIALS[special].desc}`, playerId);
    return true;
  }

  public setAmmo(type: AmmoKind): boolean {
    if (!this.nights || !(type in AMMO_NAMES) || (type !== 'pierce' && !this.researched('ammo'))) return false;
    this.nights.ammo = { type, charges: this.nights.ammo?.charges ?? 0 };
    return true;
  }

  public tryBuild(buildingId: string, x: number, y: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !p.isAlive || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const target = { x, y, layer: p.layer };
    const problem = this.buildProblem(buildingId, target, playerId);
    if (problem) {
      this.emitToast(problem, playerId);
      return false;
    }
    const spec = findBuilding(buildingId)!;
    const built = this.tryPlaceItemFor(p, target, spec.object, () => {
      if (!this.nights) this.spend(p, spec.cost);
      else if (p.inventory.getSlot(p.selectedHotbarSlot).id === spec.item) p.inventory.removeAt(p.selectedHotbarSlot, 1);
      else p.inventory.removeItem(spec.item, 1);
    }, spec.size);
    if (built) {
      this.trainBuild(p, spec);
      this.guideFlags.add(`build:${spec.id}`);
      if (spec.kind) this.setBuildingMod(target, { kind: spec.kind });
      if (spec.kind === 'armored') this.armorTile(target);
      this.finishBuilding(p, target);
      if (spec.id === 'outpost') this.foundOutpost(target);
      if (spec.object === TileObjectType.Workbench) this.noteWorkshop(tileKey(target));
    }
    return built;
  }

  private tryPlaceItemFor(p: PlayerState, target: TileCoord, objType: TileObjectType,
    pay: () => void = () => { p.inventory.removeAt(p.selectedHotbarSlot, 1); }, size?: TileSize): boolean {
    if (target.layer > 0) { this.emitToast('훈련장에서는 설치할 수 없어요.', p.id); return false; }
    const existing = this.world.getTile(target);
    if (existing.ground === GroundType.Lava) {
      this.emitToast('용암 위에는 설치할 수 없습니다.', p.id);
      return false;
    }
    if (objType === TileObjectType.GeothermalGenerator && existing.ground !== GroundType.GeothermalVent) {
      this.emitToast('지열 발전기는 지열 분출구 위에만 설치할 수 있습니다.', p.id);
      return false;
    }
    if (target.layer < 0 && (objType === TileObjectType.SolarPanel || objType === TileObjectType.Core || objType === TileObjectType.RocketPad)) {
      this.emitToast('지하에는 설치할 수 없어요.', p.id);
      return false;
    }
    if (objType === TileObjectType.AutoMiner && this.veinBeside(target) === undefined) {
      this.emitToast('채굴기는 광맥 바로 옆에 지어야 해요.', p.id);
      return false;
    }
    if (existing.object !== TileObjectType.None && existing.object !== TileObjectType.AlienGrass &&
        !(existing.object === TileObjectType.GeothermalVent && objType === TileObjectType.GeothermalGenerator)) {
      this.emitToast('빈 타일에만 설치할 수 있습니다.', p.id);
      return false;
    }
    if (objType !== TileObjectType.Core && objType !== TileObjectType.OutpostCore && !this.isInBuildArea(target)) {
      this.emitToast('건설 영역 밖입니다. F2로 영역을 확인하고 코어에 이어진 연결기로 넓히세요.', p.id);
      return false;
    }
    if (objType === TileObjectType.RocketPad) {
      if (!this.coreState || this.coreState.level < 3) {
        this.emitToast('탈출 로켓은 코어 Lv.3 달성 후 건설할 수 있습니다.', p.id);
        return false;
      }
      if (this.rocketState) {
        this.emitToast('탈출 로켓은 월드당 1기만 건설할 수 있습니다.', p.id);
        return false;
      }
    }
    if (!this.canPlaceObjectAt(target, objType, p.id)) {
      this.emitToast('캐릭터 위치나 설치 불가 지점입니다.', p.id);
      return false;
    }

    // Co-op consensus rule (v0.5 §4-1): with 2+ connected players, placing Core proposes a candidate
    if (objType === TileObjectType.Core && this.getConnectedPlayers().length >= 2) {
      this.coreProposal = {
        coord: { ...target },
        proposerId: p.id,
        approvals: [p.id],
        okRadius: BALANCE.CORE_PROPOSAL_OK_RADIUS,
      };
      this.emitToast(
        `${p.name}님이 기지 후보 (${target.x}, ${target.y})를 제안했습니다! 전원 반경 ${BALANCE.CORE_PROPOSAL_OK_RADIUS}타일 내 OK 필요`,
      );
      return true;
    }

    if (objType === TileObjectType.Core) {
      p.inventory.removeAt(p.selectedHotbarSlot, 1);
      this.commitCorePlacement(target);
      return true;
    }

    const placed = createTileWithObject(existing.ground, existing.biome, objType);
    this.world.setTile(target, size ? { ...placed, size } : placed);
    pay();
    this.stats.structuresBuilt += 1;

    if (objType === TileObjectType.Chest) {
      this.chests.set(tileKey(target), new Inventory(CHEST_INVENTORY_SLOTS));
      this.emitToast('보관·보급 상자를 설치했습니다.', p.id);
    } else if (objType === TileObjectType.Workbench) {
      this.threat.addActivity(2);
      this.emitToast('제작대를 놓았어요. 곁에서 C를 눌러 건물과 장비를 만드세요.', p.id);
    } else if (objType === TileObjectType.Furnace) {
      this.furnaces.set(tileKey(target), {
        coord: { ...target },
        fuel: 0,
        inputOre: ItemId.None,
        inputCount: 0,
        outputIngot: ItemId.None,
        outputCount: 0,
        progress: 0,
      });
      this.threat.addActivity(2.5);
      this.emitToast('설치했어요. 연결기로 이어 두면 알아서 일해요.', p.id);
    } else if (objType === TileObjectType.Turret) {
      this.turrets.set(tileKey(target), {
        coord: { ...target },
        ammo: 0,
        maxAmmo: BALANCE.TURRET_MAX_AMMO,
        fireTimer: 0,
        aimAngleRad: 0,
        targetEnemyId: null,
      });
      this.threat.addActivity(4);
      this.addPowerNodeFor(target, 'consumer', this.turretWatts);
      this.power.autoLink(tileKey(target));
      this.emitToast(
        (this.isLinked(target) ? '포탑 설치 완료! 알아서 쏴요.' : '포탑 설치 완료. 연결기로 이어야 쏴요.'),
        p.id,
      );
    } else if (objType === TileObjectType.Relay) {
      this.addPowerNodeFor(target, 'relay', BALANCE.POWER_RELAY_WATTS);
      this.power.autoLink(tileKey(target));
      this.threat.addActivity(1);
      this.emitToast(
        (this.isLinked(target) ? `연결기 설치 완료! 둘레 ${this.connectRadius}칸의 설비가 이어져요.` : `코어나 이어진 연결기에서 ${this.connectRadius}칸 안에 놓아야 이어져요.`),
        p.id,
      );
    } else if (objType === TileObjectType.Generator) {
      this.generators.set(tileKey(target), { coord: { ...target }, fuelSeconds: 0 });
      this.addPowerNodeFor(target, 'generator', 0);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(3);
      this.emitPlaced(p.id, linked,
        linked ? '연료 발전기 설치 완료! (우클릭으로 나무 투입 · 나무 1개 = 20초 · 60W)' : '발전기 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.Battery) {
      this.addPowerNodeFor(target, 'battery', 0);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.5);
      this.emitPlaced(p.id, linked,
        linked ? '배터리 설치 완료! 남는 전력을 저장합니다.' : '배터리 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.SolarPanel) {
      this.solarPanels.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'generator', 0);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.5);
      this.emitPlaced(p.id, linked,
        linked ? `태양광 패널 설치 완료! (낮 최대 ${BALANCE.POWER_SOLAR_DAY_WATTS}W / 밤 0W)` : '태양광 패널 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.OxygenGenerator) {
      this.oxygenGenerators.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_OXYGEN_GENERATOR_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(2);
      this.emitPlaced(p.id, linked,
        linked ? `산소 발생기 설치 완료! (반경 ${BALANCE.OXYGEN_GENERATOR_RADIUS}타일, 소비 ${BALANCE.POWER_OXYGEN_GENERATOR_WATTS}W)` : '산소 발생기 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.GeothermalGenerator) {
      this.geothermalGenerators.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'generator', 0);
      this.power.setSupply(tileKey(target), BALANCE.POWER_GEOTHERMAL_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(4);
      this.emitPlaced(p.id, linked,
        linked ? `지열 발전기 설치 완료! (상시 ${BALANCE.POWER_GEOTHERMAL_WATTS}W 발전)` : '지열 발전기 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.RocketPad) {
      this.rocketState = {
        coord: { ...target },
        hp: BALANCE.ROCKET_MAX_HP,
        maxHp: BALANCE.ROCKET_MAX_HP,
        stage: 0,
        status: 'assembling',
        chargeSeconds: 0,
        chargeTargetSeconds: BALANCE.ROCKET_CHARGE_SECONDS,
        chargeWaveTimer: BALANCE.ROCKET_CHARGE_WAVE_INTERVAL,
        launchCountdown: BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS,
        boardedPlayerIds: [],
        powerPaused: false,
      };
      this.threat.addActivity(6);
      this.emitToast('🚀 탈출 로켓 자리를 잡았어요. 연결기로 잇고 우클릭해 동체부터 조립해요.', p.id);
    } else if (objType === TileObjectType.Assembler) {
      this.assemblers.set(tileKey(target), {
        coord: { ...target },
        recipeId: null,
        progress: 0,
        craftSeconds: 3.0,
        outputId: ItemId.None,
        outputCount: 0,
        outputMaxStack: BALANCE.ASSEMBLER_OUTPUT_MAX,
        status: 'idle',
      });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_ASSEMBLER_WATTS);
      this.power.autoLink(tileKey(target));
      this.threat.addActivity(2.5);
      this.emitToast('설치했어요. 연결기로 이어 두면 알아서 일해요.', p.id);
    } else if (objType === TileObjectType.ResearchStation) {
      this.researchStations.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_RESEARCH_STATION_WATTS);
      this.power.autoLink(tileKey(target));
      this.threat.addActivity(2.0);
      this.emitToast('연구소를 지었어요. 연결기로 잇고 우클릭해 연구를 골라 주세요.', p.id);
    } else if (objType === TileObjectType.Gatherer) {
      this.miners.set(tileKey(target), { coord: { ...target }, vein: TileObjectType.None, progress: 0, stored: 0 });
      this.addPowerNodeFor(target, 'consumer', MINER_WATTS);
      this.power.autoLink(tileKey(target));
      this.emitToast('채집기를 지었어요. 연결기로 이으면 모으기 시작해요.', p.id);
    } else if (objType === TileObjectType.AutoMiner) {
      this.miners.set(tileKey(target), { coord: { ...target }, vein: this.veinBeside(target)!, progress: 0, stored: 0, face: true });
      this.addPowerNodeFor(target, 'consumer', MINER_WATTS);
      this.power.autoLink(tileKey(target));
      this.threat.addActivity(2.0);
      this.emitToast((this.isLinked(target) ? '채굴기 설치! 광석이 창고로 들어와요.' : '채굴기 설치. 연결기로 코어까지 이어 주세요.'), p.id);
    } else if (objType === TileObjectType.GrowTray) {
      this.addPowerNodeFor(target, 'consumer', TRAY_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.emitToast(linked ? `재배판 설치! 씨앗을 들고 우클릭해 심어요 (${TRAY_WATTS}W)` : '재배판 설치. 중계기/코어 16타일 안에 두어야 자라요.', p.id);
    } else if (objType === TileObjectType.ElectricLamp) {
      this.electricLamps.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_ELECTRIC_LAMP_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(0.5);
      this.emitToast(
        linked
          ? `전기 조명 설치 완료! (반경 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일 · ${BALANCE.POWER_ELECTRIC_LAMP_WATTS}W)`
          : '전기 조명 설치 완료. 중계기/코어 16타일 안에 두어야 점등됩니다.',
        p.id,
      );
    } else if (objType === TileObjectType.VibrationSensor) {
      this.vibrationSensors.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_VIBRATION_SENSOR_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.0);
      this.emitToast(
        linked
          ? `진동 센서 설치 완료! (굴착형 감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}타일 · ${BALANCE.POWER_VIBRATION_SENSOR_WATTS}W)`
          : '진동 센서 설치 완료. 중계기/코어 16타일 안에 두어야 작동합니다.',
        p.id,
      );
    } else if (objType === TileObjectType.DecoyBeacon) {
      this.decoyBeacons.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_DECOY_BEACON_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.5);
      this.emitToast(
        linked
          ? `미끼 설비 설치 완료! (끌림형 유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일 · ${BALANCE.POWER_DECOY_BEACON_WATTS}W)`
          : '미끼 설비 설치 완료. 중계기/코어 16타일 안에 두어야 작동합니다.',
        p.id,
      );
    } else if (objType === TileObjectType.PowerSwitch || objType === TileObjectType.ElectricFence || objType === TileObjectType.DischargeCoil) {
      const kind = objType === TileObjectType.PowerSwitch ? 'switch' : objType === TileObjectType.ElectricFence ? 'fence' : 'coil';
      this.addPowerNodeFor(target, kind, kind === 'switch' ? 0 : kind === 'fence' ? BALANCE.POWER_FENCE_WATTS : BALANCE.POWER_COIL_WATTS);
      this.power.autoLink(tileKey(target));
      if (kind === 'switch') this.emitToast('전력 스위치 설치 · 우클릭으로 하위 가지를 켜거나 꺼요. 다음 설비를 스위치 가까이 배치하세요.', p.id);
      if (kind === 'coil') this.emitToast('방전 코일 설치 · 적 감지 시 자동 방전해요. 4타일 안의 팀원도 피해를 입어요.', p.id);
    } else if (objType === TileObjectType.ReinforcedWall || objType === TileObjectType.SteelWall) {
      this.threat.addActivity(0.4);
    } else {
      this.threat.addActivity(0.25);
    }

    this.guideFlags.add(`placed:${objType}`);
    if (objType === TileObjectType.Workbench) this.guideFlags.add('built:workbench');
    if (objType === TileObjectType.Furnace) this.guideFlags.add('built:furnace');
    if (objType === TileObjectType.Torch || objType === TileObjectType.ElectricLamp) this.guideFlags.add('light-built');
    return true;
  }

  private commitCorePlacement(target: TileCoord): void {
    const existing = this.world.getTile(target);
    const placed = createTileWithObject(existing.ground, existing.biome, TileObjectType.Core);
    this.world.setTile(target, placed);
    this.stats.structuresBuilt += 1;

    // Remove CoreKit from whichever player still holds it (in case consensus committed it)
    for (const pl of this.players.values()) {
      if (pl.inventory.countOf(ItemId.CoreKit) > 0) {
        pl.inventory.removeItem(ItemId.CoreKit, 1);
        break;
      }
    }

    this.coreCoord = { ...target };
    for (const [id, count] of STARTING_STOCK) this.addStock(id, count);
    this.coreProposal = null;
    this.coreBuildRadius = CORE_LEVELS[1].buildRadius;
    this.coreState = {
      coord: { ...target },
      hp: CORE_LEVELS[1].maxHp,
      maxHp: CORE_LEVELS[1].maxHp,
      pulseTimer: 0,
      pulseInterval: BALANCE.CORE_PULSE_INTERVAL,
      lastDamagedTimer: 0,
      level: 1,
      modules: [],
      barrierHp: 0,
      barrierMaxHp: 0,
      barrierRegenDelayTimer: 0,
      emergencyShieldCooldown: 0,
      emergencyShieldActiveTimer: 0,
      repairDrones: [],
    };
    this.phase = GamePhase.ActiveDefense;
    this.addPowerNodeFor(target, 'core', 0);
    this.relinkOrphanPowerNodes();
    const respawn = offsetTile(target, 0, 1);
    for (const pl of this.players.values()) {
      pl.respawnCoord = respawn;
    }
    this.revealFogAround(target.x + 0.5, target.y + 0.5, target.layer, BALANCE.CORE_FOG_REVEAL_RADIUS_TILES);
    this.threat.coreLevel = 1;
    this.threat.setScaling(this.surfaceCrew().length, this.difficulty);
    this.threat.activate();
    this.initInitialNests();
    this.threat.timeUntilNextWave = 0;
    this.emitToast('기지 코어를 설치했어요. 설비를 가동하면 활동 신호가 넓어져요.');
    for (const listener of this.corePlacedListeners) {
      listener(target);
    }
  }

  public approveCoreProposal(playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    if (this.phase !== GamePhase.BaseSelection || !this.coreProposal) {
      return { ok: false, reason: 'no_proposal' };
    }
    const p = this.players.get(playerId);
    if (!p || !p.connected) {
      return { ok: false, reason: 'not_connected' };
    }
    const dx = p.x - (this.coreProposal.coord.x + 0.5);
    const dy = p.y - (this.coreProposal.coord.y + 0.5);
    if (dx * dx + dy * dy > this.coreProposal.okRadius * this.coreProposal.okRadius) {
      this.emitToast(`후보 위치 반경 ${this.coreProposal.okRadius}타일 안으로 이동해야 OK할 수 있습니다!`, playerId);
      return { ok: false, reason: 'too_far' };
    }
    if (!this.coreProposal.approvals.includes(playerId)) {
      this.coreProposal.approvals.push(playerId);
    }
    const connected = this.getConnectedPlayers();
    if (connected.every((cp) => this.coreProposal!.approvals.includes(cp.id))) {
      this.commitCorePlacement(this.coreProposal.coord);
    } else {
      this.emitToast(`${p.name}님 OK! (${this.coreProposal.approvals.length}/${connected.length})`);
    }
    return { ok: true };
  }

  public rejectCoreProposal(playerId = this.localPlayerId): void {
    if (!this.coreProposal) return;
    const p = this.players.get(playerId);
    this.coreProposal = null;
    this.emitToast(`${p?.name ?? '팀원'}님이 다른 위치를 보자고 제안했습니다. 후보 초기화`);
  }

  private tryMineTileFor(
    p: PlayerState,
    target: TileCoord,
    toolTier: ToolTier,
    basePower: number,
    toolKind: ToolKind,
  ): boolean {
    const tile = this.world.getTile(target);
    if (tile.object === TileObjectType.None) {
      return false;
    }
    if (tile.object === TileObjectType.Core) {
      this.emitToast('기지 코어는 철거할 수 없습니다.', p.id);
      return false;
    }
    if (
      tile.object === TileObjectType.RocketPad &&
      this.rocketState &&
      (this.rocketState.stage > 0 || this.rocketState.status !== 'assembling' || Object.keys(this.rocketState.paid ?? {}).length > 0)
    ) {
      this.emitToast('조립이 시작된 탈출 로켓은 철거할 수 없습니다.', p.id);
      return false;
    }

    const def = getObjectDefinition(tile.object);
    if (def.maxHp <= 0) return false;
    if (toolTier < def.requiredToolTier) {
      this.emitToast(
        `${def.displayName} 채굴에는 더 좋은 도구가 필요합니다! (${getTierDisplayName(def.requiredToolTier)} 이상)`,
        p.id,
      );
      return false;
    }

    if (tile.object === TileObjectType.Chest) {
      const chestInv = this.chests.get(tileKey(target));
      if (chestInv && !chestInv.isEmpty) {
        this.emitToast('비어 있지 않은 상자는 철거할 수 없습니다.', p.id);
        return false;
      }
    }

    let power = digPower(tile.object, basePower, toolKind);

    if (p.oxygen <= 0) {
      power = Math.max(1, Math.round(power * BALANCE.OXYGEN_ZERO_SPEED_MULT));
    }
    power = Math.max(1, Math.round(power * satietyMultiplier(p.satiety, SATIETY.FULL_MINING_MULT) * (p.foodBuff === 'pie' ? PIE_MINING_MULT : 1)));

    // 스스로 때린 만큼은 고쳐도 건설 경험이 되지 않는다.
    if (isPlayerBuiltStructure(tile.object)) this.selfHurt.set(tileKey(target), (this.selfHurt.get(tileKey(target)) ?? 0) + power);
    tile.objectHp -= power;
    if (tile.objectHp > 0) {
      this.world.setTile(target, tile);
      this.emitTileDamaged({ coord: target, hp: tile.objectHp, maxHp: tile.objectMaxHp });
      return true;
    }

    this.destroyTileObject(target, p);
    return true;
  }

  /** 이미 챙긴 것은 빼고 남은 재료를 준다. */
  private destroyTileObject(target: TileCoord, byPlayer: PlayerState | null): void {
    const got = this.gotOf(null, target, this.world.getTile(target).object);
    const tile = this.world.getTile(target);
    const broken = tile.object;
    if (broken === TileObjectType.None || broken === TileObjectType.Core) {
      return;
    }
    const def = getObjectDefinition(broken);
    const key = tileKey(target);
    this.gatherGot.delete(key);
    this.selfHurt.delete(key);
    if (this.activeWaveInProgress && !byPlayer && def.isPlayerBuilt) {
      this.raidEntries.push({ kind: 'structure', coord: { ...target }, object: broken });
    }
    if (!byPlayer) this.alertBreach(target, broken);
    if (this.nights && !byPlayer && def.isPlayerBuilt) this.nightLosses.push({ coord: { ...target }, object: broken, vein: this.miners.get(tileKey(target))?.vein, mod: this.buildingMod(target), size: tile.size, maxHp: tile.objectMaxHp, tuned: tile.tuned });

    tile.object = TileObjectType.None;
    tile.objectHp = 0;
    tile.objectMaxHp = 0;
    delete tile.tuned;
    if (def.regrowSeconds > 0) {
      tile.regrowObject = broken;
      tile.regrowTimer = def.regrowSeconds;
    }
    this.world.setTile(target, tile);

    if (broken === TileObjectType.Chest) {
      // 적이 부순 상자의 내용물은 가방으로 남는다.
      const spilled = byPlayer ? [] : (this.chests.get(key)?.getSlotsSnapshot().filter((slot) => slot.id !== ItemId.None) ?? []);
      if (spilled.length) this.dropBags.push({ id: this.nextEntityId++, x: target.x + .5, y: target.y + .5, layer: target.layer, items: spilled.map((slot) => ({ ...slot })) });
      this.chests.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openChestCoord && tileEquals(pl.openChestCoord, target)) {
          pl.openChestCoord = null;
        }
      }
    } else if (broken === TileObjectType.Furnace) {
      const f = this.furnaces.get(key);
      if (f && byPlayer) {
        if (f.inputOre !== ItemId.None && f.inputCount > 0) byPlayer.inventory.addItem(f.inputOre, f.inputCount);
        if (f.outputIngot !== ItemId.None && f.outputCount > 0) byPlayer.inventory.addItem(f.outputIngot, f.outputCount);
      }
      this.furnaces.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openFurnaceCoord && tileEquals(pl.openFurnaceCoord, target)) {
          pl.openFurnaceCoord = null;
        }
      }
    } else if (broken === TileObjectType.Assembler) {
      const a = this.assemblers.get(key);
      if (a && byPlayer && a.outputId !== ItemId.None && a.outputCount > 0) {
        byPlayer.inventory.addItem(a.outputId, a.outputCount);
      }
      this.assemblers.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openAssemblerCoord && tileEquals(pl.openAssemblerCoord, target)) {
          pl.openAssemblerCoord = null;
        }
      }
    } else if (broken === TileObjectType.ResearchStation) {
      this.researchStations.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openResearchCoord && tileEquals(pl.openResearchCoord, target)) {
          pl.openResearchCoord = null;
        }
      }
    } else if (broken === TileObjectType.AutoMiner || broken === TileObjectType.Gatherer) {
      const miner = this.miners.get(key);
      const ore = miner ? VEIN_ORES[miner.vein] : undefined;
      if (miner && ore !== undefined && byPlayer && miner.stored > 0) byPlayer.inventory.addItem(ore, miner.stored);
      this.miners.delete(key);
      this.power.removeNode(key);
    } else if (broken === TileObjectType.HeartyPot) {
      this.pots.delete(key);
    } else if (broken === TileObjectType.Planter || broken === TileObjectType.GrowTray) {
      if (broken === TileObjectType.GrowTray) this.power.removeNode(key);
      const planter = this.planters.get(key);
      // 심어 둔 씨앗은 돌려준다.
      if (planter && byPlayer && CROPS[planter.crop]) byPlayer.inventory.addItem(planter.crop, 1);
      this.planters.delete(key);
    } else if (broken === TileObjectType.Turret) {
      this.turrets.delete(key);
      if (!byPlayer && this.hasCard('lastblast')) this.burstAt(target.x + 0.5, target.y + 0.5, target.layer, CARD_FX.LAST_BLAST, -1);
    }

    if (broken === TileObjectType.RocketPad) {
      this.rocketState = null;
      for (const pl of this.players.values()) {
        pl.openRocketConsole = false;
      }
    }

    if (
      broken === TileObjectType.Turret ||
      broken === TileObjectType.Relay ||
      broken === TileObjectType.Generator ||
      broken === TileObjectType.Battery ||
      broken === TileObjectType.SolarPanel ||
      broken === TileObjectType.OxygenGenerator ||
      broken === TileObjectType.GeothermalGenerator ||
      broken === TileObjectType.RocketPad ||
      broken === TileObjectType.Assembler ||
      broken === TileObjectType.ResearchStation ||
      broken === TileObjectType.ElectricLamp ||
      broken === TileObjectType.VibrationSensor ||
      broken === TileObjectType.DecoyBeacon || broken === TileObjectType.PowerSwitch ||
      broken === TileObjectType.ElectricFence || broken === TileObjectType.DischargeCoil
    ) {
      this.generators.delete(key);
      this.solarPanels.delete(key);
      this.oxygenGenerators.delete(key);
      this.geothermalGenerators.delete(key);
      this.assemblers.delete(key);
      this.researchStations.delete(key);
      this.electricLamps.delete(key);
      this.vibrationSensors.delete(key);
      this.decoyBeacons.delete(key);
      this.nodeDrainMap.delete(key);
      this.power.removeNode(key);
      this.relinkOrphanPowerNodes();
    }

    if (!byPlayer && broken === TileObjectType.Relay && this.coreCoord) this.reportCut(target);
    if (broken === TileObjectType.OutpostCore) {
      if (byPlayer) {
        const left = this.dropOutpost(target);
        for (const [id, count] of Object.entries(left?.store ?? {}) as [string, number][]) this.addStock(Number(id) as ItemId, count);
      } else this.loseOutpost(target);
    }
    const mod = this.buildingMod(target);
    if (this.nights?.mods) delete this.nights.mods[tileKey(target)];

    const drops: Array<{ readonly id: ItemId; readonly count: number }> = [];
    if (byPlayer) {
      const built = buildingFor(broken, mod?.kind);
      if (built) {
        if (this.nights) (this.nights.razed ??= {})[razeKey(built)] = (this.nights.razed[razeKey(built)] ?? 0) + 1;
        // 올린 단계에 낸 것까지 돌려준다(1 + 1 + 2 + …배).
        const level = mod?.level ?? 1;
        // 덜 들여 만든 것은 실제로 든 만큼만 돌려준다. 단계를 올린 값은 그대로다.
        const paid = this.nights && this.countCheap(built.id, -1) ? thriftCost(built.cost) : built.cost;
        built.cost.forEach(({ id, count }, i) => this.addStock(id, paid[i]!.count + (count * level * (level - 1)) / 2));
        this.spendChips(-(built.chips ?? 0));
        this.emitToast(`${built.name} 철거 · 재료가 창고로 돌아왔어요`, byPlayer.id);
      } else if (def.isPlayerBuilt) {
        if (def.refundItem !== ItemId.None) {
          byPlayer.inventory.addItem(def.refundItem, 1);
          drops.push({ id: def.refundItem, count: 1 });
          this.emitToast(`${def.displayName} 회수 완료`, byPlayer.id);
        }
      } else {
        const items = this.tileYields(broken, byPlayer.id), lv = this.levelAt(target.x, target.y, target.layer);
        for (const y of sureOf(items)) {
          if (y.scrap) continue;
          const left = leftOf(y, got);
          if (left <= 0) continue;
          const gained = this.giveDrop(byPlayer, target, y.id, y.count - left, y.count, y.count, y.id === def.primaryDrop, -1, broken === TileObjectType.GlitterRock);
          if (gained > 0) drops.push({ id: y.id, count: gained });
          this.rollFinds(byPlayer, items, got, left, lv);
        }
        if (broken === TileObjectType.GlitterRock) {
          for (const { id, count } of glitterLoot(tile.biome)) {
            // 대박은 가방이 차도 잃지 않게 창고로 보낸다.
            const left = byPlayer.inventory.addItem(id, count, lv);
            if (left > 0) this.addStock(id, left, lv);
            drops.push({ id, count });
          }
          this.emitToast('대박! 광석이 쏟아졌어요!', byPlayer.id);
        }
        this.threat.addActivity(0.15);
        this.addSignalNoise(target, 1.3);
        this.guideFlags.add('gather');
      }
    }

    // 채굴기가 붙은 석탄·주석은 광맥으로 남는다.
    const mined = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.world.getTile(offsetTile(target, dx!, dy!)).object === TileObjectType.AutoMiner);
    if (byPlayer && VEIN_ORES[broken] !== undefined && (!DIGGABLE.has(broken) || mined)) {
      const ground = this.world.getTile(target);
      this.world.setTile(target, createTileWithObject(ground.ground, ground.biome, broken));
    }
    this.emitTileDamaged({ coord: target, hp: 0, maxHp: def.maxHp });
    for (const listener of this.tileBrokenListeners) {
      listener({ coord: target, objectType: broken, drops });
    }
    if (byPlayer && target.layer === 0 && DIGGABLE.has(broken) && !mined) this.openMountain(target, byPlayer);
  }

  /** 방금 판 칸의 옆에 숨은 광석을 드러내고, 숨은 방에 닿았으면 연다. */
  private openMountain(at: TileCoord, p: PlayerState): void {
    const seed = this.world.seed;
    const object = (x: number, y: number) => this.world.getTile({ x, y, layer: 0 }).object;
    for (const { x, y } of roomCenters(at.x, at.y, seed)) {
      const dx = Math.abs(at.x - x), dy = Math.abs(at.y - y), far = Math.max(dx, dy);
      if (far > 4 || far < 2 || (far === 2 && dx === dy)) continue;
      // 방 자리와 둘레(모서리 빼고)가 아직 모두 바위여야 한다.
      let closed = true;
      for (let ry = -2; ry <= 2 && closed; ry++) for (let rx = -2; rx <= 2; rx++) {
        if ((Math.abs(rx) === 2 && Math.abs(ry) === 2) || (x + rx === at.x && y + ry === at.y)) continue;
        if (!NATURAL_ROCK.has(object(x + rx, y + ry))) { closed = false; break; }
      }
      if (!closed) continue;
      if (far > 2) {
        const key = `${x},${y}`;
        if (!this.hollowHints.has(key)) this.emitToast('텅… 가까운 바위 너머가 비어 있는 것 같아요.', p.id);
        this.hollowHints.add(key);
        continue;
      }
      for (let ry = -1; ry <= 1; ry++) for (let rx = -1; rx <= 1; rx++) {
        const c = { x: x + rx, y: y + ry, layer: 0 };
        this.world.setTile(c, createTileWithObject(GroundType.RockFloor, this.world.getTile(c).biome, !rx && !ry ? TileObjectType.CargoCrate : TileObjectType.None));
      }
      const chest = new Inventory(CHEST_INVENTORY_SLOTS);
      for (const { id, count } of roomLoot(x, y, seed)) chest.addItem(id, count, isStockItem(id) ? this.levelAt(x, y) : 1);
      this.chests.set(tileKey({ x, y, layer: 0 }), chest);
      this.emitToast('숨은 방을 찾았어요! 상자를 열어 보세요.');
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = offsetTile(at, dx, dy);
      const tile = this.world.getTile(next);
      if (tile.object !== TileObjectType.StoneWall) continue;
      const found = hiddenIn(next.x, next.y, tile.biome, seed);
      if (found !== null) this.world.setTile(next, createTileWithObject(tile.ground, tile.biome, found));
    }
  }

  private handleInteractFor(p: PlayerState, aimWorldX: number, aimWorldY: number): void {
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);
    const aimed = this.getAimedTile(aimWorldX, aimWorldY, p.id);

    const mark = p.layer === 0 ? this.siteMarks.find((m) => m.kind !== 'trap' && Math.hypot(m.x - aimWorldX, m.y - aimWorldY) < 0.9 && Math.hypot(m.x - p.x, m.y - p.y) <= 2.5) : undefined;
    if (mark) {
      this.useSiteMark(p, mark);
      return;
    }

    if (aimed && TRAPS.has(this.world.getTile(aimed).object) && this.tryTune(aimed.x, aimed.y, p.id)) return;

    if (this.tryTame(p, aimWorldX, aimWorldY)) return;

    // 특성을 넣은 무기를 든 채 동료를 우클릭하면 건넨다.
    const friend = held.forge ? this.getConnectedPlayers().find((o) => o.id !== p.id && o.isAlive && o.layer === p.layer && Math.hypot(o.x - aimWorldX, o.y - aimWorldY) < 0.9 && Math.hypot(o.x - p.x, o.y - p.y) <= 2.5) : undefined;
    if (friend) {
      const gift = { ...held };
      if (friend.inventory.addStack(gift) > 0) { this.emitToast(`${friend.name}님의 가방이 가득해요.`, p.id); return; }
      p.inventory.removeAt(p.selectedHotbarSlot, 1);
      const label = gift.forge?.name ?? getItemDefinition(gift.id).displayName;
      this.emitToast(`${p.name}님이 ${friend.name}님에게 ‘${label}’을 선물했어요 🎁`);
      return;
    }

    const event = this.dayEvents.find((e) => p.layer === 0 && Math.hypot(e.x - aimWorldX, e.y - aimWorldY) < 1.2 && Math.hypot(e.x - p.x, e.y - p.y) <= 3.5);
    if (event) {
      this.useDayEvent(p, event);
      return;
    }

    if (this.startCarcassGather(p, aimWorldX, aimWorldY)) return;
    if (heldDef.toolKind !== ToolKind.Wrench && this.startTileGather(p, aimed)) return;

    if (heldDef.category === ItemCategory.Tool && heldDef.toolKind === ToolKind.Wrench && this.isWithinReach(aimed, p.id)) {
      const tile = this.world.getTile(aimed);
      if (isPlayerBuiltStructure(tile.object) && tile.object !== TileObjectType.Core) {
        if (tile.object === TileObjectType.Chest) {
          const c = this.chests.get(tileKey(aimed));
          if (c && !c.isEmpty) {
            this.emitToast('비어 있지 않은 상자는 회수할 수 없습니다.', p.id);
            return;
          }
        }
        if (
          tile.object === TileObjectType.RocketPad &&
          this.rocketState &&
          (this.rocketState.stage > 0 || this.rocketState.status !== 'assembling' || Object.keys(this.rocketState.paid ?? {}).length > 0)
        ) {
          this.emitToast('조립이 시작된 탈출 로켓은 철거할 수 없습니다.', p.id);
          return;
        }
        this.destroyTileObject(aimed, p);
        return;
      }
    }

    if (this.isWithinReach(aimed, p.id)) {
      const aimedObj = this.world.getTile(aimed).object;
      // 알아서 돌아가는 설비는 화면의 건물 창만 쓴다. 옛 창을 열면 보이지 않는 창이 조작을 막는다.
      if (aimedObj === TileObjectType.Furnace || aimedObj === TileObjectType.Assembler || aimedObj === TileObjectType.ResearchStation) {
        this.closeModals(p.id);
        return;
      }
      if (this.hasShipBase && !this.coreCoord && (aimedObj === TileObjectType.ShipWreck || aimedObj === TileObjectType.WreckHull)) {
        this.closeModals(p.id);
        this.activateShipBase(p); return;
      }
      if (aimedObj === TileObjectType.ShipWreck || aimedObj === TileObjectType.AncientTerminal || aimedObj === TileObjectType.SurveyedWreck || aimedObj === TileObjectType.SurveyedTerminal) {
        this.closeModals(p.id);
        this.interactLandmark(p, aimed, aimedObj); return;
      }
      if (aimedObj === TileObjectType.ElevatorBroken) {
        this.closeModals(p.id);
        this.repairElevator(p, aimed); return;
      }
      if (aimedObj === TileObjectType.Elevator) {
        this.closeModals(p.id);
        this.rideElevator(p); return;
      }
      if (aimedObj === TileObjectType.DeepShaft) {
        this.closeModals(p.id);
        this.rideShaft(p, aimed); return;
      }
      if (aimedObj === TileObjectType.AutoMiner || aimedObj === TileObjectType.Gatherer) {
        this.closeModals(p.id);
        this.useMiner(p, aimed); return;
      }
      if (aimedObj === TileObjectType.HeartyPot) {
        this.closeModals(p.id);
        this.usePot(p, aimed); return;
      }
      if (aimedObj === TileObjectType.GrowTray) {
        this.tryRelinkPowerNode(aimed, p);
      }
      if (aimedObj === TileObjectType.Planter || aimedObj === TileObjectType.GrowTray) {
        this.closeModals(p.id);
        this.usePlanter(p, aimed); return;
      }
      if (aimedObj === TileObjectType.PowerSwitch) {
        const node = this.power.nodes.get(tileKey(aimed));
        if (!node) return;
        this.tryRelinkPowerNode(aimed, p);
        node.switchOff = !node.switchOff; this.power.tick(0);
        this.guideFlags.add('switch-used');
        this.emitToast(node.switchOff ? '전력 스위치 꺼짐 · 하위 가지 차단' : '전력 스위치 켜짐 · 하위 가지 공급', p.id); return;
      }
      if (aimedObj === TileObjectType.ElectricFence || aimedObj === TileObjectType.DischargeCoil) {
        this.tryRelinkPowerNode(aimed, p);
        this.emitToast(aimedObj === TileObjectType.ElectricFence ? '전기 울타리 · 연결되어 있으면 닿은 적을 감전·둔화' : '방전 코일 · 연결되어 있으면 둘레를 감전. 4칸 안 팀원도 맞아요', p.id); return;
      }
      if (aimedObj === TileObjectType.Core) {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        p.openCoreConsole = !p.openCoreConsole;
        return;
      }
      if (aimedObj === TileObjectType.RocketPad) {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        p.openRocketConsole = !p.openRocketConsole;
        return;
      }
      if (isStorageObject(aimedObj)) {
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        this.toggleChestFor(p, aimed);
        return;
      }
      if (aimedObj === TileObjectType.Turret) {
        this.tryRelinkPowerNode(aimed, p);
        return;
      }
      if (aimedObj === TileObjectType.Generator) {
        this.interactGeneratorFor(p, aimed);
        return;
      }
      if (
        aimedObj === TileObjectType.Relay ||
        aimedObj === TileObjectType.Battery ||
        aimedObj === TileObjectType.SolarPanel ||
        aimedObj === TileObjectType.OxygenGenerator ||
        aimedObj === TileObjectType.GeothermalGenerator ||
        aimedObj === TileObjectType.ElectricLamp ||
        aimedObj === TileObjectType.VibrationSensor ||
        aimedObj === TileObjectType.DecoyBeacon
      ) {
        this.interactPowerNodeFor(p, aimed);
        return;
      }
    }

    const center = p.currentTileCoord;
    let bestChest: TileCoord | null = null;
    let bestChestSq = 2.5 * 2.5;

    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tc = offsetTile(center, dx, dy);
        const obj = this.world.getTile(tc).object;
        const ddx = tc.x + 0.5 - p.x;
        const ddy = tc.y + 0.5 - p.y;
        const dSq = ddx * ddx + ddy * ddy;
        if (isStorageObject(obj) && dSq <= bestChestSq) {
          bestChestSq = dSq;
          bestChest = tc;
        }
      }
    }

    // 용광로·조립기·연구소는 업그레이드 창(buildingPanel)이 맡는다.
    if (bestChest) {
      p.openCoreConsole = false;
      p.openRocketConsole = false;
      p.openFurnaceCoord = null;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
      this.toggleChestFor(p, bestChest);
    } else if (this.rocketState && Math.hypot(this.rocketState.coord.x + 0.5 - p.x, this.rocketState.coord.y + 0.5 - p.y) <= 3.0) {
      p.openChestCoord = null;
      p.openFurnaceCoord = null;
      p.openCoreConsole = false;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
      p.openRocketConsole = !p.openRocketConsole;
    } else if (this.coreCoord) {
      const cdx = this.coreCoord.x + 0.5 - p.x;
      const cdy = this.coreCoord.y + 0.5 - p.y;
      if (cdx * cdx + cdy * cdy <= 3.0 * 3.0) {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        p.openCoreConsole = !p.openCoreConsole;
      } else {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
      }
    } else {
      p.openChestCoord = null;
      p.openFurnaceCoord = null;
      p.openCoreConsole = false;
      p.openRocketConsole = false;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
    }
  }

  private interactLandmark(p: PlayerState, coord: TileCoord, object: TileObjectType): void {
    const wreck = object === TileObjectType.ShipWreck || object === TileObjectType.SurveyedWreck;
    const surveyed = object === TileObjectType.SurveyedWreck || object === TileObjectType.SurveyedTerminal;
    const log = wreck ? '비행 기록: 궤도에서 알 수 없는 신호를 포착했어요. 지표 코어는 아직 복구 가능해요.' : '행성 기록: 오래된 설비가 내보낸 신호에 둥지가 반응했어요.';
    if (surveyed) {
      if (wreck) { this.contributeToShip(p, coord); return; }
      this.emitToast(`함선 AI · ${log}`, p.id);
      if (!wreck) for (const listener of this.surveyedTerminalListeners) listener(coord, p.id);
      return;
    }
    const tile = this.world.getTile(coord);
    this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, wreck ? TileObjectType.SurveyedWreck : TileObjectType.SurveyedTerminal));
    this.guideFlags.add(wreck ? 'found:wreck' : 'found:ruins');
    const bonus = this.world.generator.scoutRoute.bonus;
    this.grantRewards(p, wreck ? this.wreckRewards() : [{ id: ItemId.ScannerModuleItem, count: 1 }, { id: ItemId.RareIngot, count: 2 }]);
    if (!wreck) this.unlockedTechs.add('fortified_defense');
    this.emitToast(`함선 AI · ${wreck ? `기계 부품·철 광석·${getItemDefinition(bonus.id).displayName} ${bonus.count}개를 회수했어요.` : '스캐너와 방어 기술 설계도를 해독했어요.'} ${log}${wreck ? ` 목재·돌·붉은 크리스탈을 모아 다시 우클릭하면 함선을 복원해요.` : ''}`, p.id);
    for (const listener of this.milestoneListeners) listener();
  }

  /** 새 월드에서는 기지 위치가 추락한 함선으로 정해져 있다. */
  public get hasShipBase(): boolean {
    return isCrashLayout(this.world.generator.layout);
  }

  private wreckRewards(): { id: ItemId; count: number }[] {
    return [{ id: ItemId.MechanicalPart, count: 2 }, { id: ItemId.IronOre, count: 5 }, this.world.generator.scoutRoute.bonus];
  }

  private grantRewards(p: PlayerState, rewards: readonly { id: ItemId; count: number }[]): void {
    const leftovers = rewards.flatMap(({ id, count }) => { const left = p.inventory.addItem(id, count); return left ? [{ id, count: left }] : []; });
    if (leftovers.length) this.dropBags.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, items: leftovers });
  }

  /** 함선이 접혀 기지가 된다. 선체 자리는 비우고 해치 자리에 코어가 선다. */
  private activateShipBase(p: PlayerState): void {
    const [x, y] = this.world.generator.scoutRoute.wreck;
    for (let dy = -2; dy <= 0; dy++) for (let dx = -3; dx <= 3; dx++) {
      const coord = { x: x + dx, y: y + dy, layer: 0 };
      const tile = this.world.getTile(coord);
      if (tile.object === TileObjectType.WreckHull) this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    }
    this.guideFlags.add('found:wreck');
    this.grantRewards(p, this.wreckRewards());
    this.commitCorePlacement({ x, y, layer: 0 });
    this.raiseRidges({ x, y, layer: 0 });
    this.guideFlags.add(FIRST_DAY_START);
    this.emitToast('함선 AI · 철컥, 철컥. 함선을 비상 기지로 전환했어요. 쓸 만한 부품도 회수했어요.');
    for (const listener of this.milestoneListeners) listener();
  }

  /**
   * 기지 둘레에 바위 능선 셋을 세워 길목을 만든다. 적은 돌아서 오고, 사람은 캐서 뚫을 수 있다.
   * 기지를 켤 때 한 번만 하므로 이미 켠 월드의 지형은 바뀌지 않는다.
   */
  private raiseRidges(core: TileCoord): void {
    const first = this.nestRand(8801, 1) * Math.PI * 2;
    for (let i = 0; i < RIDGE.COUNT; i++) {
      const mid = first + (i / RIDGE.COUNT) * Math.PI * 2 + (this.nestRand(8803 + i, 1) - 0.5) * 0.5;
      for (let a = -RIDGE.HALF; a <= RIDGE.HALF; a += 1 / RIDGE.RADIUS / 1.5) {
        for (const r of [RIDGE.RADIUS, RIDGE.RADIUS + 1]) {
          const at = { x: Math.floor(core.x + 0.5 + Math.cos(mid + a) * r), y: Math.floor(core.y + 0.5 + Math.sin(mid + a) * r), layer: core.layer };
          if (!this.world.isInBounds(at)) continue;
          const tile = this.world.getTile(at);
          if (tile.ground === GroundType.Lava || (tile.object !== TileObjectType.None && tile.object !== TileObjectType.AlienGrass)) continue;
          if ([...this.players.values()].some((p) => Math.hypot(p.x - at.x - 0.5, p.y - at.y - 0.5) < 1.5)) continue;
          this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.StoneWall));
        }
      }
    }
  }

  /** 함선 복원 1단계: 가방과 창고의 재료를 필요한 만큼만 넣는다. */
  private contributeToShip(p: PlayerState, coord: TileCoord): void {
    const needs = [
      { id: ItemId.Wood, need: BALANCE.SHIP_POWER_WOOD },
      { id: ItemId.Stone, need: BALANCE.SHIP_POWER_STONE },
      { id: ItemId.CopperOre, need: BALANCE.SHIP_POWER_COPPER_ORE },
    ];
    const given = (id: ItemId): number => this.shipContributions.get(id) ?? 0;
    const progress = (): string =>
      needs.map(({ id, need }) => `${getItemDefinition(id).displayName} ${given(id)}/${need}`).join(' · ');

    // 창고가 있는 규칙에서는 손에 들지 않아도 창고 재료를 차례로 넣는다.
    const wanted = needs.find(({ id, need: total }) => given(id) < total && this.teamCount(id, p.id) > 0);
    const amount = wanted ? Math.min(wanted.need - given(wanted.id), this.teamCount(wanted.id, p.id) - (0)) : 0;
    if (!wanted || amount <= 0 || !this.takeMaterial(p, wanted.id, amount)) {
      this.emitToast(`함선 AI · 비상 전원 복원 ${progress()} (${'창고에 재료를 모아 우클릭'})`, p.id);
      return;
    }
    this.shipContributions.set(wanted.id, given(wanted.id) + amount);

    if (needs.every(({ id, need }) => given(id) >= need)) {
      const tile = this.world.getTile(coord);
      this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.RestoredWreck));
      this.emitToast(`함선 AI · ${p.name}님이 마지막 재료를 넣어 비상 전원이 돌아왔어요! 이제 우클릭으로 함선 창고를 열 수 있어요.`);
      for (const listener of this.milestoneListeners) listener();
      return;
    }
    this.emitToast(`${p.name}님이 함선에 ${getItemDefinition(wanted.id).displayName} ${amount}개를 넣었어요. ${progress()}`);
  }

  // ───────────── Stage 4a: 전력망 ─────────────

  private addPowerNodeFor(coord: TileCoord, kind: PowerNodeKind, demandWatts: number): void {
    this.power.addNode({
      id: tileKey(coord),
      kind,
      x: coord.x + 0.5,
      y: coord.y + 0.5,
      demandWatts,
      supplyWatts: kind === 'core' ? BALANCE.POWER_CORE_AUX_WATTS_LV1 : 0,
    });
  }

  /** 고립된 설비 또는 가지를 코어망에 다시 연결한다. 기존 전선은 유지한다. */
  private tryRelinkPowerNode(coord: TileCoord, p: PlayerState): 'unchanged' | 'restored' | 'out_of_range' {
    const id = tileKey(coord);
    if (!this.power.nodes.has(id)) return 'unchanged';
    if (this.coreCoord) {
      if (this.power.isConnected(tileKey(this.coreCoord), id)) return 'unchanged';
    } else if ([...this.power.links.values()].some((l) => l.a === id || l.b === id)) {
      return 'unchanged';
    }
    const withIron = false;
    const link = this.power.autoLink(id, withIron ? 'iron' : 'copper');
    if (link) {
      if (withIron) p.inventory.removeItem(ItemId.IronIngot, 2);
      this.emitToast(withIron ? '철선으로 다시 연결했어요.' : '다시 이었어요.', p.id);
      return 'restored';
    }
    this.emitToast(`코어 또는 코어에 이어진 연결기가 ${BALANCE.POWER_MAX_LINK_DISTANCE}타일 안에 없어요. F2로 영역을 확인해 연결기를 이어 지으세요.`, p.id);
    return 'out_of_range';
  }

  /** 전선이 하나도 없는 노드를 가능한 곳에 자동 연결한다 (중계기 → 나머지 순서). */
  private relinkOrphanPowerNodes(): void {
    const hasLink = new Set<string>();
    for (const l of this.power.links.values()) {
      hasLink.add(l.a);
      hasLink.add(l.b);
    }
    const orphans = Array.from(this.power.nodes.values()).filter((n) => n.kind !== 'core' && !hasLink.has(n.id));
    orphans.sort((a, b) => (a.kind === 'relay' ? 0 : 1) - (b.kind === 'relay' ? 0 : 1));
    for (const n of orphans) {
      if (!this.power.nodes.has(n.id)) continue;
      this.power.autoLink(n.id);
    }
  }

  private interactGeneratorFor(p: PlayerState, coord: TileCoord): void {
    const key = tileKey(coord);
    const gen = this.generators.get(key);
    if (!gen) return;
    this.tryRelinkPowerNode(coord, p);
    // 석탄을 손에 들었거나 나무가 없으면 석탄을 넣는다.
    const coal = p.inventory.countOf(ItemId.Coal) > 0 && (p.inventory.getSlot(p.selectedHotbarSlot).id === ItemId.Coal || p.inventory.countOf(ItemId.Wood) <= 0);
    const fuel = coal ? ItemId.Coal : ItemId.Wood;
    const seconds = BALANCE.POWER_GENERATOR_SECONDS_PER_WOOD * (coal ? COAL_FUEL_MULT : 1);
    const room = BALANCE.POWER_GENERATOR_MAX_FUEL_SECONDS - gen.fuelSeconds;
    if (room < seconds) {
      this.emitToast(`발전기 연료가 가득 찼습니다 (${Math.ceil(gen.fuelSeconds)}초).`, p.id);
      return;
    }
    if (p.inventory.countOf(fuel) <= 0) {
      this.emitToast(`발전기 연료 ${Math.ceil(gen.fuelSeconds)}초 남음 — 나무나 석탄을 들고 우클릭하면 투입합니다.`, p.id);
      return;
    }
    p.inventory.removeItem(fuel, 1);
    gen.fuelSeconds += seconds;
    this.emitToast(`발전기에 ${coal ? '석탄' : '나무'} 1개 투입 (연료 ${Math.ceil(gen.fuelSeconds)}초)`, p.id);
  }

  private interactPowerNodeFor(p: PlayerState, coord: TileCoord): void {
    const id = tileKey(coord);
    if (this.tryRelinkPowerNode(coord, p) !== 'unchanged') return;
    // 전선 손보기(퓨즈·철선·고급선)는 전력을 켠 규칙에만 있다.
    const obj = this.world.getTile(coord).object;
    if (obj === TileObjectType.SolarPanel) {
      const solarW = this.solarOutputWatts();
      this.emitToast(`태양광 패널 출력: ${solarW}W / ${BALANCE.POWER_SOLAR_DAY_WATTS}W`, p.id);
      return;
    }
    if (obj === TileObjectType.GeothermalGenerator) {
      this.emitToast(`지열 발전기 상시 출력: ${BALANCE.POWER_GEOTHERMAL_WATTS}W`, p.id);
      return;
    }
    if (obj === TileObjectType.OxygenGenerator) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`산소 발생기 (${BALANCE.OXYGEN_GENERATOR_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    if (obj === TileObjectType.ElectricLamp) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`전기 조명 (반경 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    if (obj === TileObjectType.VibrationSensor) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`진동 센서 (감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}타일 / 노출 ${BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    if (obj === TileObjectType.DecoyBeacon) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`미끼 설비 (유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    const comp = this.power.componentOf(id);
    if (comp) {
      this.emitToast(`전력망 ${Math.round(comp.supplyWatts)}W 공급 / ${Math.round(comp.demandWatts)}W 사용`, p.id);
    }
  }

  public getModuleWatts(moduleId: CoreModuleId): number {
    if (moduleId === 'scanner') return BALANCE.POWER_MODULE_SCANNER_WATTS;
    if (moduleId === 'barrier') return BALANCE.POWER_MODULE_BARRIER_WATTS;
    return BALANCE.POWER_MODULE_REPAIR_DRONE_WATTS;
  }

  public hasPoweredModule(moduleId: CoreModuleId): boolean {
    if (!this.coreState || !this.coreCoord) return false;
    if (!this.coreState.modules.includes(moduleId)) return false;
    const coreId = tileKey(this.coreCoord);
    return this.power.satisfactionOf(coreId) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
  }

  private syncCorePowerNode(): void {
    if (!this.coreState || !this.coreCoord) return;
    const coreId = tileKey(this.coreCoord);
    if (!this.power.nodes.has(coreId)) return;
    const cfg = CORE_LEVELS[this.coreState.level] ?? CORE_LEVELS[1];
    this.power.setSupply(coreId, cfg.auxWatts);
    const modDemand = this.coreState.modules.reduce((acc, m) => acc + this.getModuleWatts(m), 0);
    const attractedDrain = this.nodeDrainMap.get(coreId) ?? 0;
    this.power.setDemand(coreId, modDemand + attractedDrain);
  }

  /** 코어 곁에서 창고(모자라면 가방) 자원으로 등급을 올린다. */
  public tryUpgradeCore(playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    const at = this.coreCoord;
    if (!p?.isAlive || !core || !at) return { ok: false, reason: 'no_core' };
    if (core.level >= 3) return { ok: false, reason: 'max_level' };
    if (p.layer !== at.layer || Math.hypot(at.x + 0.5 - p.x, at.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 올릴 수 있어요.', playerId);
      return { ok: false, reason: 'too_far' };
    }
    const level = (core.level + 1) as 2 | 3;
    const cost = CORE_UPGRADE_COSTS[level];
    const short = cost.find(({ id, count }) => this.teamCount(id, playerId) < count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return { ok: false, reason: 'materials' };
    }
    this.spend(p, cost);
    this.setCoreLevel(level);
    this.emitToast(level === 2 ? `코어가 Lv.2가 됐어요! 새로 만들 수 있는 것: ${openedByCore(2).join('·')}` : `코어가 Lv.3이 됐어요! 새로 만들 수 있는 것: ${openedByCore(3).join('·')}`);
    for (const listener of this.milestoneListeners) listener();
    return { ok: true };
  }

  public tryInstallCoreModule(
    moduleId: CoreModuleId,
    playerId = this.localPlayerId,
  ): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    if (!p || !core) return { ok: false, reason: 'no_core' };
    if (core.modules.includes(moduleId)) {
      this.emitToast('이미 장착된 모듈입니다.', playerId);
      return { ok: false, reason: 'already_installed' };
    }
    const maxSlots = CORE_LEVELS[core.level].moduleSlots;
    if (core.modules.length >= maxSlots) {
      this.emitToast(`모듈 슬롯이 가득 찼습니다 (${core.modules.length}/${maxSlots}).`, playerId);
      return { ok: false, reason: 'slots_full' };
    }
    const itemId = CORE_MODULE_ITEMS[moduleId];
    if (!p.inventory.removeItem(itemId, 1)) {
      this.emitToast(`${getItemDefinition(itemId).displayName}이 필요합니다.`, playerId);
      return { ok: false, reason: 'missing_item' };
    }
    core.modules.push(moduleId);
    if (moduleId === 'barrier') {
      core.barrierMaxHp = BALANCE.BARRIER_MAX_SHIELD;
      core.barrierHp = BALANCE.BARRIER_MAX_SHIELD;
      core.barrierRegenDelayTimer = 0;
    } else if (moduleId === 'repair_drone') {
      const cx = this.coreCoord ? this.coreCoord.x + 0.5 : 0;
      const cy = this.coreCoord ? this.coreCoord.y + 0.5 : 0;
      core.repairDrones = Array.from({ length: BALANCE.REPAIR_DRONE_COUNT }, (_, i) => ({
        x: cx + Math.cos(i * Math.PI) * 1.4,
        y: cy + Math.sin(i * Math.PI) * 1.4,
        targetCoord: null,
      }));
    }
    this.syncCorePowerNode();
    this.emitToast(`${getItemDefinition(itemId).displayName} 장착 완료! (-${this.getModuleWatts(moduleId)}W)`, playerId);
    return { ok: true };
  }

  public tryUninstallCoreModule(
    moduleId: CoreModuleId,
    playerId = this.localPlayerId,
  ): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    if (!p || !core) return { ok: false, reason: 'no_core' };
    const idx = core.modules.indexOf(moduleId);
    if (idx === -1) return { ok: false, reason: 'not_installed' };
    const itemId = CORE_MODULE_ITEMS[moduleId];
    if (p.inventory.addItem(itemId, 1) > 0) {
      this.emitToast('인벤토리가 가득 차 모듈을 해제할 수 없습니다.', playerId);
      return { ok: false, reason: 'inventory_full' };
    }
    core.modules.splice(idx, 1);
    if (moduleId === 'barrier') {
      core.barrierHp = 0;
      core.barrierMaxHp = 0;
      core.barrierRegenDelayTimer = 0;
    } else if (moduleId === 'repair_drone') {
      core.repairDrones = [];
    }
    this.syncCorePowerNode();
    this.emitToast(`${getItemDefinition(itemId).displayName} 해제 완료`, playerId);
    return { ok: true };
  }

  public tryActivateEmergencyShield(playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    if (!p || !core || !this.coreCoord) return { ok: false, reason: 'no_core' };
    const cx = this.coreCoord.x + 0.5;
    const cy = this.coreCoord.y + 0.5;
    const dxp = p.x - cx;
    const dyp = p.y - cy;
    if (dxp * dxp + dyp * dyp > 4.5 * 4.5) {
      this.emitToast('코어 가까이에서 비상 방어막을 발동할 수 있습니다.', playerId);
      return { ok: false, reason: 'too_far' };
    }
    if (core.emergencyShieldCooldown > 0) {
      this.emitToast(`비상 방어막 충전 중 (${Math.ceil(core.emergencyShieldCooldown)}초 남음)`, playerId);
      return { ok: false, reason: 'cooldown' };
    }
    core.emergencyShieldActiveTimer = BALANCE.CORE_EMERGENCY_SHIELD_DURATION;
    core.emergencyShieldCooldown = BALANCE.CORE_EMERGENCY_SHIELD_COOLDOWN;

    const r = BALANCE.CORE_EMERGENCY_SHIELD_RADIUS;
    const rSq = r * r;
    let hits = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.layer !== this.coreCoord.layer) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (dx * dx + dy * dy <= rSq) {
        if (e.burrowed) e.burrowed = false;
        const dist = Math.max(0.01, Math.hypot(dx, dy));
        this.damageEnemy(
          e,
          BALANCE.CORE_EMERGENCY_SHIELD_DAMAGE,
          (dx / dist) * BALANCE.CORE_EMERGENCY_SHIELD_KNOCKBACK,
          (dy / dist) * BALANCE.CORE_EMERGENCY_SHIELD_KNOCKBACK,
          true,
        );
        hits += 1;
      }
    }
    const pulseEv: CorePulseEvent = { coord: this.coreCoord, radius: r };
    for (const l of this.corePulseListeners) l(pulseEv);
    const expEv: ExplosionEvent = { x: cx, y: cy, radius: r };
    for (const l of this.explosionListeners) l(expEv);
    this.emitToast(`비상 방어막 발동! (${BALANCE.CORE_EMERGENCY_SHIELD_DURATION}초 무적 · 적 ${hits}기 타격)`);
    return { ok: true };
  }

  /** 비상 발전: 밤에 코어 연결망이 모자라면 잠깐 전기를 보탠다. */
  private runBackupPower(dt: number): void {
    const n = this.nights;
    const used = n?.backupUsed ?? 0;
    if (!n || !this.coreCoord || !this.isNight() || !this.hasCard('backup') || used >= CARD_FX.BACKUP_SECONDS) return;
    const grid = this.getCorePowerStats();
    const node = this.power.nodes.get(tileKey(this.coreCoord));
    if (!grid || !node || grid.demandWatts <= grid.supplyWatts - (this.backupOn ? CARD_FX.BACKUP_WATTS : 0)) { this.backupOn = false; return; }
    if (!this.backupOn) this.emitToast('비상 발전이 켜졌어요. 잠깐 전기를 보태요.');
    this.backupOn = true;
    this.power.setSupply(node.id, node.supplyWatts + CARD_FX.BACKUP_WATTS);
    n.backupUsed = used + dt;
  }

  private tickPower(dt: number): void {
    for (const [key, gen] of this.generators) {
      if (gen.fuelSeconds > 0) gen.fuelSeconds = Math.max(0, gen.fuelSeconds - dt);
      this.power.setSupply(key, gen.fuelSeconds > 0 ? BALANCE.POWER_GENERATOR_WATTS : 0);
    }
    const solarWatts = this.solarOutputWatts();
    for (const key of this.solarPanels.keys()) {
      this.power.setSupply(key, solarWatts);
    }
    for (const key of this.geothermalGenerators.keys()) {
      this.power.setSupply(key, BALANCE.POWER_GEOTHERMAL_WATTS);
    }

    this.syncCorePowerNode();
    this.syncAttractedPowerDrain();
    this.runBackupPower(dt);

    const events = this.power.tick(dt);
    for (const ev of events) {
      if (ev.reason === 'overload') {
        this.guideOnce('first-overload', '처음 과부하로 전선이 끊어졌어요. F1로 끊긴 곳을 찾아 부하를 줄이거나 철선으로 복구하세요.');
        this.emitToast('⚡ 과부하 단선! 고립된 쪽 중계기나 설비에서 철 주괴 2개를 들고 우클릭해 철선으로 복구하세요.');
        for (const l of this.powerEventListeners) l({ kind: 'overload', linkId: ev.linkId });
      } else if (ev.reason === 'fuse') {
        this.guideOnce('first-fuse', '퓨즈가 먼저 끊어져 본선을 보호했어요. 부하를 줄인 뒤 연결을 복구하세요.');
        this.emitToast('⚡ 퓨즈 차단! 부하를 줄인 뒤 고립된 쪽 중계기나 설비를 우클릭해 다시 연결하세요.');
        for (const l of this.powerEventListeners) l({ kind: 'fuse', linkId: ev.linkId });
      }
    }

    const coreComp = this.getCorePowerStats();
    this.threat.gridDemandWatts = coreComp ? coreComp.demandWatts : 0;
    this.threat.coreLevel = this.coreState?.level ?? 1;
    this.threat.warningSeconds = this.hasPoweredModule('scanner')
      ? BALANCE.SCANNER_WAVE_WARNING_SECONDS
      : BALANCE.WAVE_WARNING_SECONDS;
  }

  private syncAttractedPowerDrain(): void {
    // Apply delta-based energy drain from attached 'attracted' enemies (never clobbers synthetic node demands)
    const nextDrain = new Map<string, number>();
    for (const e of this.enemies) {
      if (e.kind === 'attracted' && e.drainingNodeId && this.power.nodes.has(e.drainingNodeId)) {
        nextDrain.set(e.drainingNodeId, (nextDrain.get(e.drainingNodeId) ?? 0) + BALANCE.ATTRACTED_DRAIN_WATTS);
      }
    }
    for (const [nodeId, prev] of this.nodeDrainMap) {
      if (!nextDrain.has(nodeId)) {
        const node = this.power.nodes.get(nodeId);
        if (node) this.power.setDemand(nodeId, Math.max(0, node.demandWatts - prev));
        this.nodeDrainMap.delete(nodeId);
      }
    }
    for (const [nodeId, cur] of nextDrain) {
      const prev = this.nodeDrainMap.get(nodeId) ?? 0;
      if (cur !== prev) {
        const node = this.power.nodes.get(nodeId);
        if (node) this.power.setDemand(nodeId, Math.max(0, node.demandWatts + (cur - prev)));
        this.nodeDrainMap.set(nodeId, cur);
      }
    }
  }

  /** 구역 기반 산소: 화산/깊은 암석 지대만 저산소 구역으로 판정한다. */
  public isLowOxygenBiome(biome: BiomeType): boolean {
    return biome === BiomeType.VolcanicZone || biome === BiomeType.DeepRocks;
  }

  public isInPoweredOxygenZone(x: number, y: number, layer: number): boolean {
    const rSq = BALANCE.OXYGEN_GENERATOR_RADIUS * BALANCE.OXYGEN_GENERATOR_RADIUS;
    for (const [key, coord] of this.oxygenGenerators) {
      if (coord.layer !== layer) continue;
      if (this.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const dx = x - (coord.x + 0.5);
      const dy = y - (coord.y + 0.5);
      if (dx * dx + dy * dy <= rSq) return true;
    }
    return false;
  }

  private isInSporeCloud(p: PlayerState): boolean {
    return this.sporeCloudsOn(p).length > 0;
  }

  private sporeCloudsOn(p: PlayerState): SporeCloud[] {
    return this.sporeClouds.filter((c) => c.fly <= 0 && c.layer === p.layer && Math.hypot(p.x - c.x, p.y - c.y) <= BALANCE.SPORE_CLOUD_RADIUS);
  }

  /** 그 자리의 날씨. 코어와 전초기지 둘레, 지하 1·2층과 훈련장에는 없다. */
  public climateAt(x: number, y: number, layer = 0): Climate | null {
    // 얼음 호수는 갱도와 횃불 곁만 따뜻하다.
    if (layer === LAKE.LAYER) {
      const ice = this.iceShaftAt(), reach = LAKE.WARM_TORCH;
      if (ice && Math.hypot(x - ice.x - 0.5, y - ice.y - 0.5) <= LAKE.WARM_SHAFT) return null;
      for (let ty = Math.floor(y) - reach; ty <= Math.floor(y) + reach; ty++) for (let tx = Math.floor(x) - reach; tx <= Math.floor(x) + reach; tx++) {
        if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= reach && this.world.getTile({ x: tx, y: ty, layer }).object === TileObjectType.Torch) return null;
      }
      return 'cold';
    }
    // 행성의 심장은 갱도 곁만 식어 있다.
    if (layer === HEART.LAYER) {
      const shaft = this.shaftOf(FLOORS[2]!);
      return shaft && Math.hypot(x - shaft.x - 0.5, y - shaft.y - 0.5) <= HEART.COOL_SHAFT ? null : 'heat';
    }
    if (layer !== 0) return null;
    const at = { x: Math.floor(x), y: Math.floor(y), layer }, kind = CLIMATE_OF[this.world.getTile(at).biome] ?? null, core = this.coreCoord;
    if (!kind || (core && Math.hypot(core.x - at.x, core.y - at.y) <= CLIMATE.CORE_SAFE) || this.outpostAt(at)) return null;
    return kind;
  }
  /** 입은 옷이 지금 날씨를 막는 비율(0~1). 이끼 방독면은 독기를 다 막는다. */
  public shelterFor(p: PlayerState): number {
    if (!p.climate) return 1;
    if (p.climate === 'toxin' && p.inventory.countOf(ItemId.SporeMask) > 0) return 1;
    return shelterTotal(p.inventory.getSlotsSnapshot(), p.climate);
  }

  private tickClimate(p: PlayerState, dt: number): void {
    const before = p.climate;
    p.climate = this.climateAt(p.x, p.y, p.layer);
    const bare = 1 - this.shelterFor(p), hold = CLIMATE.HOLD_SECONDS;
    if (!p.climate || bare <= 0) { p.exposure = Math.max(0, p.exposure - CLIMATE.RECOVER * dt); return; }
    const c = CLIMATES[p.climate], was = p.exposure;
    if (before !== p.climate && !p.warned.has(p.climate)) {
      p.warned.add(p.climate);
      this.emitToast(`${c.icon} ${c.place}의 ${c.name} — 오래 있으면 체력이 줄어요. ${c.wear}으로 만든 옷이 막아 줘요.`, p.id);
    }
    p.exposure = Math.min(hold, was + bare * dt);
    if (p.exposure < hold) return;
    if (was < hold) this.emitToast(`${c.icon} ${withParticle(c.name, '을', '를')} 더 버티기 힘들어요! 이곳을 벗어나세요.`, p.id);
    // 쉬어도 낫지 않지만 이것만으로 쓰러지지는 않는다. 채집은 끊지 않는다.
    p.calmSeconds = 0;
    const lost = Math.min(CLIMATE.DRAIN * bare * dt, Math.max(0, p.hp - p.maxHp * CLIMATE.FLOOR));
    p.hp -= lost;
    if (p.gather) p.gather.hp -= lost;
  }

  private updateOxygenFor(p: PlayerState, dt: number): void {
    const mask = p.inventory.countOf(ItemId.SporeMask) > 0;
    p.oxygen = p.maxOxygen;
p.inLowOxygenZone = false;
p.oxygenDamageTimer = !mask && this.isInSporeCloud(p) ? p.oxygenDamageTimer + dt : 0;
while (p.oxygenDamageTimer >= BALANCE.OXYGEN_ZERO_DAMAGE_INTERVAL && p.isAlive) {
        p.oxygenDamageTimer -= BALANCE.OXYGEN_ZERO_DAMAGE_INTERVAL;
        this.damagePlayer(BALANCE.OXYGEN_ZERO_DAMAGE_PER_TICK, p.id, true);
      }
return;
  }

  /** 전력 정보가 없는 이전 세이브를 불러올 때, 월드에 있는 설비로 전력 노드를 다시 만든다. */
  public rebuildPowerNodesFromWorld(): void {
    if (this.coreCoord) this.addPowerNodeFor(this.coreCoord, 'core', 0);
    for (const t of this.turrets.values()) {
      this.addPowerNodeFor(t.coord, 'consumer', this.turretWatts);
    }
    for (const g of this.generators.values()) {
      this.addPowerNodeFor(g.coord, 'generator', 0);
    }
    for (const delta of this.world.getModifiedTiles()) {
      const obj = delta.newTile.object;
      const key = tileKey(delta.coord);
      if (obj === TileObjectType.SolarPanel) {
        this.solarPanels.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'generator', 0);
      } else if (obj === TileObjectType.GeothermalGenerator) {
        this.geothermalGenerators.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) {
          this.addPowerNodeFor(delta.coord, 'generator', 0);
          this.power.setSupply(key, BALANCE.POWER_GEOTHERMAL_WATTS);
        }
      } else if (obj === TileObjectType.OxygenGenerator) {
        this.oxygenGenerators.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_OXYGEN_GENERATOR_WATTS);
      } else if (obj === TileObjectType.Relay && !this.power.nodes.has(key)) {
        this.addPowerNodeFor(delta.coord, 'relay', BALANCE.POWER_RELAY_WATTS);
      } else if (obj === TileObjectType.Battery && !this.power.nodes.has(key)) {
        this.addPowerNodeFor(delta.coord, 'battery', 0);
      } else if (obj === TileObjectType.Assembler) {
        if (!this.assemblers.has(key)) {
          this.assemblers.set(key, {
            coord: { ...delta.coord },
            recipeId: null,
            progress: 0,
            craftSeconds: 3.0,
            outputId: ItemId.None,
            outputCount: 0,
            outputMaxStack: BALANCE.ASSEMBLER_OUTPUT_MAX,
            status: 'idle',
          });
        }
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_ASSEMBLER_WATTS);
      } else if (obj === TileObjectType.ResearchStation) {
        this.researchStations.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_RESEARCH_STATION_WATTS);
      } else if (obj === TileObjectType.AutoMiner || obj === TileObjectType.Gatherer) {
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', MINER_WATTS);
      } else if (obj === TileObjectType.GrowTray) {
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', TRAY_WATTS);
      } else if (obj === TileObjectType.ElectricLamp) {
        this.electricLamps.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_ELECTRIC_LAMP_WATTS);
      } else if (obj === TileObjectType.VibrationSensor) {
        this.vibrationSensors.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_VIBRATION_SENSOR_WATTS);
      } else if (obj === TileObjectType.DecoyBeacon) {
        this.decoyBeacons.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_DECOY_BEACON_WATTS);
      }
    }
    this.syncCorePowerNode();
    this.relinkOrphanPowerNodes();
  }

  /** HUD용: 코어 전력망의 공급/사용/저장량. 코어가 없으면 null. */
  /** 태양광 패널 1개의 현재 출력(W). 비가 오면 줄어든다. */
  public solarOutputWatts(): number {
    const rain = this.weather === 'rain' ? BALANCE.WEATHER_RAIN_SOLAR_MULTIPLIER : 1;
    return Math.round(BALANCE.POWER_SOLAR_DAY_WATTS * getSolarEfficiency(this.timeOfDay) * rain);
  }

  public get weather(): Weather {
    return weatherAt(this.world.seed, this.day, this.timeOfDay);
  }

  public isNight(): boolean {
    return this.timeOfDay < 0.2 || this.timeOfDay >= 0.8;
  }

  public getCorePowerStats(): PowerComponentStats | null {
    if (!this.coreCoord) return null;
    return this.power.componentOf(tileKey(this.coreCoord));
  }

  /** 손에 든 수리 재료를 필요한 만큼 넣는다. 다 모이면 true. */
  private contributeToModule(p: PlayerState, name: string, cost: readonly { id: ItemId; need: number }[], given: Map<ItemId, number>): boolean {
    const count = (id: ItemId): number => given.get(id) ?? 0;
    const progress = (): string => cost.map(({ id, need }) => `${getItemDefinition(id).displayName} ${count(id)}/${need}`).join(' · ');
    // 창고가 있는 규칙에서는 손에 들지 않아도 창고 재료를 차례로 넣는다.
    const wanted = cost.find(({ id, need: total }) => count(id) < total && this.teamCount(id, p.id) > 0);
    const amount = wanted ? Math.min(wanted.need - count(wanted.id), this.teamCount(wanted.id, p.id) - (0)) : 0;
    if (!wanted || amount <= 0 || !this.takeMaterial(p, wanted.id, amount)) {
      this.emitToast(`${name} ${progress()} (${'창고에 재료를 모아 우클릭'})`, p.id);
      return false;
    }
    given.set(wanted.id, count(wanted.id) + amount);
    if (cost.every(({ id, need }) => count(id) >= need)) return true;
    this.emitToast(`${p.name}님이 ${name}에 재료를 넣었어요. ${progress()}`);
    return false;
  }

  private usePlanter(p: PlayerState, coord: TileCoord): void {
    const key = tileKey(coord);
    const planter = this.planters.get(key) ?? { coord: { ...coord }, crop: ItemId.None, progress: 0 };
    const growing = CROPS[planter.crop];
    if (this.nights && this.world.getTile(coord).object === TileObjectType.Planter) {
      // 우클릭하면 곡물과 버섯을 바꾼다.
      const next = planter.crop === ItemId.GrainSeed ? ItemId.Spore : ItemId.GrainSeed;
      this.planters.set(key, { coord: { ...coord }, crop: next, progress: 0 });
      this.emitToast(`이제 ${CROPS[next]!.name}을(를) 키워요.`, p.id);
      return;
    }
    if (growing) {
      if (planter.progress < 1) {
        const rest = growing.dayOnly && this.isNight() ? ' · 낮에만 자라요' : '';
        this.emitToast(`${growing.name} ${Math.floor(planter.progress * 100)}% 자랐어요${rest}`, p.id);
        return;
      }
      // 수확물과 씨앗이 모두 들어갈 때만 거둔다.
      const slots = p.inventory.getSlotsSnapshot().map((slot) => ({ ...slot }));
      if (p.inventory.addItem(growing.yield, HARVEST_YIELD) > 0 || p.inventory.addItem(planter.crop, 1) > 0) {
        p.inventory.replaceAllSlots(slots);
        this.emitToast('가방이 가득 차 거둘 수 없어요.', p.id);
        return;
      }
      this.emitToast(`${growing.name} 수확! ${HARVEST_YIELD}개와 씨앗 1개`, p.id);
      planter.crop = ItemId.None; planter.progress = 0;
      return;
    }
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const crop = CROPS[held.id];
    if (!crop) { this.emitToast('곡물 씨앗이나 버섯 포자를 손에 들고 심으세요.', p.id); return; }
    planter.crop = held.id; planter.progress = 0;
    p.inventory.removeAt(p.selectedHotbarSlot, 1);
    this.planters.set(key, planter);
    this.emitToast(`${crop.name}을(를) 심었어요.`, p.id);
  }

  /** 채굴기에 붙어 있거나 파이프로 이어진 상자들. */
  public minerChests(coord: TileCoord): Inventory[] {
    const out: Inventory[] = [];
    const seen = new Set([tileKey(coord)]);
    const queue = [coord];
    for (let i = 0; i < queue.length && i < 256; i++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = offsetTile(queue[i]!, dx, dy);
        const key = tileKey(next);
        if (seen.has(key)) continue;
        seen.add(key);
        const object = this.world.getTile(next).object;
        if (object === TileObjectType.Pipe) queue.push(next);
        else if (object === TileObjectType.Chest) {
          let chest = this.chests.get(key);
          if (!chest) this.chests.set(key, chest = new Inventory(CHEST_INVENTORY_SLOTS));
          out.push(chest);
        }
      }
    }
    return out;
  }

  /** 자동은 양, 손은 질: 채굴기·채집기가 모은 것은 어디서든(전초기지 포함) 레벨 1이다. */
  private tickMiners(dt: number): void {
    const hubs = this.connectorHubs();
    for (const [key, miner] of this.miners) {
      if (!this.isLinked(miner.coord, hubs)) continue;
      // 채집기는 광맥이 없고, 곁에 있는 것(나무·바위)을 종류마다 하나씩 모은다.
      const gathered = miner.vein === TileObjectType.None ? this.gatherSources(miner.coord) : [];
      const ore = miner.vein === TileObjectType.None ? gathered[0] : VEIN_ORES[miner.vein];
      if (ore === undefined || miner.stored >= MINER_STORE_MAX) continue;
      // 곁의 광맥이 사라졌거나 창고가 가득 차면 멈춘다.
      if (miner.vein !== TileObjectType.None && this.veinBeside(miner.coord, miner.vein) === undefined) continue;
      if (this.minerFull(miner)) continue;
      const power = this.power.satisfactionOf(key);
      if (power <= 0) continue;
      miner.progress += (dt * power * levelScale(this.buildingMod(miner.coord)?.level) * (this.researched('better_miner') ? RESEARCH_EFFECT.MINER : 1) * this.outpostYield(miner.coord)) / MINER_SECONDS;
      if (miner.progress < 1) continue;
      miner.progress = 0;
      const post = this.outpostAt(miner.coord);
      for (const extra of gathered.slice(1)) {
        if (post && !post.link) post.store[extra] = Math.min(OUTPOST.STORE_MAX, (post.store[extra] ?? 0) + 1);
        else this.addStock(extra, 1);
      }
      if (post && !post.link) {
        miner.stored += 1;
        const have = post.store[ore] ?? 0;
        const put = Math.min(miner.stored, OUTPOST.STORE_MAX - have);
        post.store[ore] = have + put;
        miner.stored -= put;
        continue;
      }
      miner.stored += 1;
miner.stored -= this.addStock(ore, miner.stored);
    }
  }

  /** 위·아래·양옆의 광맥. want를 주면 그 광맥만 찾는다. */
  private veinBeside(at: TileCoord, want?: TileObjectType): TileObjectType | undefined {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const object = this.world.getTile({ x: at.x + dx, y: at.y + dy, layer: at.layer }).object;
      if (want === undefined ? VEIN_ORES[object] !== undefined : object === want) return object;
    }
    return undefined;
  }

  /** 넣을 곳이 가득 차 멈춘 채굴기·채집기. */
  public minerFull(miner: MinerState): boolean {
    const ores = miner.vein === TileObjectType.None ? this.gatherSources(miner.coord) : [VEIN_ORES[miner.vein]!];
    const post = this.outpostAt(miner.coord);
    const full = (id: ItemId) => (post && !post.link ? (post.store[id] ?? 0) >= OUTPOST.STORE_MAX : (this.stock.get(id) ?? 0) >= STOCK_CAP);
    return ores.length > 0 && ores.every(full);
  }

  /** 옛 저장: 숙련을 스탯으로 옮기고, 이미 만든 무기는 레벨이 낮아도 쓸 수 있게 표시한다. */
  private adoptPersonalStats(): void {
    if (!this.nights || !adoptStats(this.nights)) return;
    this.keepOldArms();
  }

  /** 이미 만든 무기는 칸이 없어도 누구나 쓰게 한다. */
  private keepOldArms(): void {
    const made = (item: ItemStack): boolean => !!item.forge && craftedByItem(item.id)?.kind === 'weapon';
    const keep = (forge: Forge): Forge => ({ ...forge, old: true });
    for (const inventory of [...[...this.players.values()].map((p) => p.inventory), ...this.chests.values()]) inventory.getSlotsSnapshot().forEach((slot, i) => {
      if (made(slot)) inventory.setSlot(i, { ...slot, forge: keep(slot.forge!) });
    });
    for (const bag of this.dropBags) for (const item of bag.items) if (made(item)) item.forge = keep(item.forge!);
    for (const order of this.nights?.orders ?? []) if (order.forge?.part) order.forge = keep(order.forge);
  }

  /** 옛 저장: 없앤 드론 격납고·통신 안테나·온실에 넣은 재료와 드론이 모은 것을 창고에 돌려주고 자리를 비운다. */
  /** 총을 없앤 뒤의 옛 저장: 총은 활로, 총알은 화살로, 던지는 무기·지뢰는 재료로 바꾼다. */
  private adoptDurangoArms(): void {
    const guns: ReadonlySet<ItemId> = new Set([ItemId.BoltRifle, ItemId.Shotgun, ItemId.PierceRifle]);
    const rounds: ReadonlySet<ItemId> = new Set([ItemId.BasicAmmo, ItemId.ShotgunAmmo]);
    const boom: ReadonlySet<ItemId> = new Set([ItemId.FragGrenade, ItemId.Molotov, ItemId.ShockMine]);
    const inventories = [...[...this.players.values()].map((p) => p.inventory), ...this.chests.values()];
    for (const inventory of inventories) inventory.getSlotsSnapshot().forEach((slot, i) => {
      if (guns.has(slot.id)) inventory.setSlot(i, { ...slot, id: ItemId.Bow });
      else if (rounds.has(slot.id)) inventory.setSlot(i, { ...slot, id: ItemId.Arrow });
      else if (boom.has(slot.id)) {
        inventory.setSlot(i, { id: ItemId.None, count: 0 });
        this.addStock(ItemId.Stone, slot.count * 5);
        this.addStock(ItemId.Wood, slot.count * 3);
      }
    });
    for (const bag of this.dropBags) for (const item of bag.items) {
      if (guns.has(item.id)) item.id = ItemId.Bow;
      else if (rounds.has(item.id) || boom.has(item.id)) item.id = boom.has(item.id) ? ItemId.Stone : ItemId.Arrow;
    }
  }

  public adoptRemovedModules(old: RemovedModules): void {
    const refund = (id: ItemId, count: number): void => { if (count > 0) this.stock.set(id, (this.stock.get(id) ?? 0) + count); };
    for (const given of [old.hangarContributions, old.antennaContributions, old.greenhouseContributions]) for (const [id, count] of given ?? []) refund(id, count);
    old.hangar?.stock.forEach((count, i) => refund([ItemId.Wood, ItemId.Stone, ItemId.Fiber][i]!, count));
    for (const slot of old.greenhouse?.slots ?? []) if (slot.crop !== ItemId.None) refund(slot.crop, 1);
    const core = this.coreCoord;
    if (!core) return;
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3]] as const) {
      const at = { x: core.x + dx, y: core.y + dy, layer: core.layer };
      const tile = this.world.getTile(at);
      if (RETIRED_MODULES.has(tile.object)) this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    }
  }

  /** 옛 저장: 구리 주괴는 붉은 크리스탈로, 광맥 위 채굴기는 광맥을 남기고 값을 창고에 돌려준다. */
  public adoptCrystalRules(): void {
    this.adoptDurangoArms();
    this.adoptPersonalStats();
    this.adoptTrees();
    this.adoptLevels();
    const ingots = this.stock.get(ItemId.CopperIngot) ?? 0;
    if (ingots) {
      this.stock.delete(ItemId.CopperIngot);
      this.stock.set(ItemId.CopperOre, (this.stock.get(ItemId.CopperOre) ?? 0) + ingots);
    }
    for (const inventory of [...[...this.players.values()].map((p) => p.inventory), ...this.chests.values()]) {
      const slots = inventory.getSlotsSnapshot();
      if (slots.some((slot) => slot.id === ItemId.CopperIngot)) inventory.replaceAllSlots(slots.map((slot) => (slot.id === ItemId.CopperIngot ? { ...slot, id: ItemId.CopperOre } : { ...slot })));
    }
    for (const [key, miner] of this.miners) {
      if (miner.vein === TileObjectType.None || miner.face) continue;
      const level = this.buildingMod(miner.coord)?.level ?? 1;
      // 처음 값에 올린 단계의 값(처음 값 × 그때 단계)을 더해 돌려준다.
      const times = 1 + (level * (level - 1)) / 2;
      for (const cost of findBuilding('miner')!.cost) this.stock.set(cost.id, (this.stock.get(cost.id) ?? 0) + cost.count * times);
      const tile = this.world.getTile(miner.coord);
      this.world.setTile(miner.coord, createTileWithObject(tile.ground, tile.biome, miner.vein));
      this.miners.delete(key);
      this.power.removeNode(key);
      delete this.nights?.mods?.[key];
    }
  }

  /** 채집기가 닿는 곳에서 모을 수 있는 것. */
  private gatherSources(at: TileCoord): ItemId[] {
    const near = new Set<TileObjectType>();
    for (let dy = -GATHER_REACH; dy <= GATHER_REACH; dy++) for (let dx = -GATHER_REACH; dx <= GATHER_REACH; dx++) near.add(this.world.getTile({ x: at.x + dx, y: at.y + dy, layer: at.layer }).object);
    return GATHER_SOURCES.filter((source) => source.objects.some((object) => near.has(object))).map((source) => source.id);
  }

  private useMiner(p: PlayerState, coord: TileCoord): void {
    const miner = this.miners.get(tileKey(coord));
    const ore = miner ? VEIN_ORES[miner.vein] : undefined;
    this.tryRelinkPowerNode(coord, p);
    if (miner?.vein === TileObjectType.None) {
      const names = this.gatherSources(coord).map((id) => getItemDefinition(id).displayName).join('·');
      this.emitToast(!this.isLinked(coord) ? '연결기가 닿지 않아 멈춰 있어요.' : names ? `채집기 · ${names}을(를) 모으는 중` : '곁에 나무나 바위가 없어 쉬고 있어요.', p.id);
      return;
    }
    if (!miner || ore === undefined) return;
    const name = getItemDefinition(ore).displayName;
    this.emitToast(!this.isLinked(coord) ? '연결기가 닿지 않아 멈춰 있어요.' : `${name} 채굴기 · 창고에 ${this.stock.get(ore) ?? 0}개`, p.id);
return;
  }

  /** 대습격을 두 번 이기면 기지 근처에 고장 난 승강기가 나타난다. 자리가 막히면 빌 때까지 기다린다. */
  private ensureElevator(): void {
    if (!this.elevator) {
      if (!this.coreCoord || (this.nights?.tier ?? 0) < ELEVATOR_TIER) return;
      const spot = this.findElevatorSpot(this.coreCoord);
      if (!spot) return;
      this.elevator = { ...spot, open: false };
      this.emitToast('함선 AI · 기지 근처에서 고장 난 승강기를 찾았어요! 철 주괴와 기계 부품을 모아 우클릭해 고치세요.');
    }
    const coord = { x: this.elevator.x, y: this.elevator.y, layer: 0 };
    const tile = this.world.getTile(coord);
    if (!this.elevator.open && tile.object === TileObjectType.None) this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.ElevatorBroken));
  }

  /** 코어에서 가까운 빈 땅 가운데, 내려설 자리까지 비어 있는 곳. */
  private findElevatorSpot(core: TileCoord): { x: number; y: number } | null {
    for (let r = 6; r <= 20; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const clear = [[0, 0], [0, 1], [-1, 1], [1, 1]].every(([ox, oy]) => {
          const at = { x: core.x + dx + ox!, y: core.y + dy + oy!, layer: 0 };
          return this.world.getTile(at).object === TileObjectType.None && !this.overlapsSolid(at.x + 0.5, at.y + 0.5, 0.4, 0);
        });
        if (clear) return { x: core.x + dx, y: core.y + dy };
      }
    }
    return null;
  }

  private repairElevator(p: PlayerState, coord: TileCoord): void {
    if (coord.layer !== 0) return;
    const elevator = this.elevator ?? (this.elevator = { x: coord.x, y: coord.y, open: false });
    if (elevator.x !== coord.x || elevator.y !== coord.y || elevator.open) return;
    if (!this.contributeToModule(p, '승강기', ELEVATOR_COST, this.elevatorContributions)) return;
    elevator.open = true;
    const tile = this.world.getTile(coord);
    this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.Elevator));
    for (const t of caveTiles(elevator, this.world.seed)) this.world.setTile({ x: t.x, y: t.y, layer: -1 }, createTileWithObject(t.ground, t.biome, t.object));
    const chest = new Inventory(CHEST_INVENTORY_SLOTS);
    for (const { id, count } of OLD_CHEST_LOOT) chest.addItem(id, count, isStockItem(id) ? SURFACE_TOP - 1 : 1);
    const relic = this.takeRelic('old_chest', elevator.x, elevator.y);
    chest.addItem(relic.id, relic.count);
    this.chests.set(tileKey({ x: elevator.x + OLD_CHEST_OFFSET.x, y: elevator.y + OLD_CHEST_OFFSET.y, layer: -1 }), chest);
    // 도관: 지상 전력망이 닿으면 지하까지 흐른다.
    this.addPowerNodeFor(coord, 'relay', 0);
    this.addPowerNodeFor({ ...coord, layer: -1 }, 'relay', 0);
    this.power.addLink(tileKey(coord), tileKey({ ...coord, layer: -1 }), 'iron', false, true);
    this.power.autoLink(tileKey(coord));
    this.emitToast(`함선 AI · 승강기가 움직여요! 우클릭해 내려가세요. 지하는 어둡고 ${'위험해요'}.`);
    for (const listener of this.milestoneListeners) listener();
  }

  private rideElevator(p: PlayerState): void {
    const elevator = this.elevator;
    if (!elevator?.open) return;
    const layer = p.layer < 0 ? 0 : -1;
    const spot = ([[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1]] as const)
      .find(([dx, dy]) => !this.overlapsSolid(elevator.x + dx + 0.5, elevator.y + dy + 0.5, p.radius, layer));
    if (!spot) { this.emitToast('승강기 앞이 막혀 있어요.', p.id); return; }
    p.layer = layer;
    p.moveEpoch++;
    p.x = elevator.x + spot[0] + 0.5; p.y = elevator.y + spot[1] + 0.5;
    this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.emitToast(layer < 0 ? '지하로 내려왔어요.' : '지상으로 올라왔어요.', p.id);
  }

  /** 그 층으로 내려가는 갱도의 자리. 위아래 층의 좌표는 같다. */
  public shaftOf(floor: Floor): { x: number; y: number } | null {
    if (!this.elevator?.open) return null;
    const at = { x: this.elevator.x, y: this.elevator.y };
    for (const f of FLOORS) { at.x += f.at.SHAFT.x; at.y += f.at.SHAFT.y; if (f === floor) break; }
    return at;
  }
  /** 깊은 갱도(지하 2층)와 얼음 갱도(지하 3층)의 자리. */
  public shaftAt(): { x: number; y: number } | null { return this.shaftOf(FLOORS[0]!); }
  public iceShaftAt(): { x: number; y: number } | null { return this.shaftOf(FLOORS[1]!); }

  /** 그 갱도가 어느 층의 것인지. up이면 그 층에서 올라가는 쪽이다. */
  public shaftFloor(at: TileCoord): { floor: Floor; up: boolean } | null {
    const down = FLOORS.find((f) => f.at.LAYER === at.layer - 1), up = FLOORS.find((f) => f.at.LAYER === at.layer);
    const shaft = down && this.shaftOf(down);
    if (down && shaft && shaft.x === at.x && shaft.y === at.y) return { floor: down, up: false };
    return up ? { floor: up, up: true } : null;
  }

  /** 앞 층이 열린 월드에 갱도를 한 번 만든다. 사람이나 지은 것이 있으면 비킬 때까지 기다린다. */
  private ensureShafts(): void {
    FLOORS.forEach((f, i) => {
      const shaft = this.shaftOf(f), layer = f.at.LAYER + 1;
      if (!shaft || this.guideFlags.has(f.flag) || (i > 0 && !this.elevator![FLOORS[i - 1]!.open])) return;
      const spots = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: shaft.x + dx, y: shaft.y + dy, layer })));
      if (spots.some((at) => isPlayerBuiltStructure(this.world.getTile(at).object)) || this.getConnectedPlayers().some((p) => p.layer === layer && Math.hypot(p.x - shaft.x - 0.5, p.y - shaft.y - 0.5) < 3)) return;
      this.guideFlags.add(f.flag);
      for (const at of spots) {
        const tile = this.world.getTile(at);
        this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, at.x === shaft.x && at.y === shaft.y ? TileObjectType.DeepShaft : TileObjectType.None));
      }
    });
  }

  /** 그 갱도가 닫혀 있으면 아직 못 여는 까닭. 열려 있거나 열 수 있으면 null. */
  public shaftLock(at: TileCoord, playerId = this.localPlayerId): string | null {
    const e = this.elevator, way = this.shaftFloor(at);
    if (!e || !way || way.up || e[way.floor.open]) return null;
    const { floor } = way, above = FLOORS[FLOORS.indexOf(floor) - 1];
    if (above && e[above.slain] === undefined) return `${floor.sealed} ${withParticle(above.boss, '을', '를')} 한 번 쓰러뜨려야 열려요.`;
    return this.canOpenFloor(floor, playerId) ? null : `${floor.weak} 채집이나 전투 스탯이 ${floor.at.OPEN_AT}인 사람이 길을 열 수 있어요.`;
  }
  /** 갱도를 열 만큼 자란 사람인가. */
  public canOpenFloor(floor: Floor, playerId = this.localPlayerId): boolean {
    return Math.max(this.statLevel('gather', playerId), this.statLevel('combat', playerId)) >= floor.at.OPEN_AT;
  }

  private rideShaft(p: PlayerState, at: TileCoord): void {
    const way = this.shaftFloor(at), elevator = this.elevator, shaft = way && this.shaftOf(way.floor);
    if (!way || !shaft || !elevator || p.layer >= 0) return;
    const lock = this.shaftLock(at, p.id), { floor, up } = way;
    if (lock) { this.emitToast(lock, p.id); return; }
    if (!elevator[floor.open]) {
      elevator[floor.open] = true;
      // 새로 만든 층에는 다음 갱도도 이미 있다.
      const next = FLOORS[FLOORS.indexOf(floor) + 1];
      if (next) this.guideFlags.add(next.flag);
      const layer = floor.at.LAYER;
      for (const t of floor.tiles(shaft, this.world.seed)) this.world.setTile({ x: t.x, y: t.y, layer }, createTileWithObject(t.ground, t.biome, t.object));
      const chest = new Inventory(CHEST_INVENTORY_SLOTS);
      for (const { id, count } of floor.chest) chest.addItem(id, count, isStockItem(id) ? layerTop(layer) - 1 : 1);
      this.chests.set(tileKey({ x: shaft.x + floor.at.CHEST.x, y: shaft.y + floor.at.CHEST.y, layer }), chest);
      this.emitToast(`지하 ${-layer}층 ‘${floor.name}’${toward(floor.name)} 가는 길이 열렸어요! 이제 모두 내려갈 수 있어요.`);
      this.news(`${floor.name} 가는 길을 열었어`);
    }
    const layer = floor.at.LAYER + (up ? 1 : 0);
    const spot = ([[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1]] as const).find(([dx, dy]) => !this.overlapsSolid(shaft.x + dx + 0.5, shaft.y + dy + 0.5, p.radius, layer));
    if (!spot) { this.emitToast('갱도 앞이 막혀 있어요.', p.id); return; }
    p.layer = layer;
    p.moveEpoch++;
    p.x = shaft.x + spot[0] + 0.5; p.y = shaft.y + spot[1] + 0.5;
    this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.emitToast(!up ? floor.arrive : `${floorName(layer) ?? '지하 1층'}${toward(floorName(layer) ?? '지하 1층')} 올라왔어요.`, p.id);
  }

  /** 지하 2~4층의 짐승을 채우고 주인을 자리에 둔다. 아무도 없는 층은 치운다. */
  private tickDeep(dt: number): void {
    const elevator = this.elevator;
    if (!elevator?.open || !elevator.deep) return;
    this.deepTimer -= dt;
    if (this.deepTimer > 0) return;
    this.deepTimer = WILD.SPAWN_SECONDS / 2;
    for (const f of FLOORS) if (elevator[f.open]) this.tickFloor(f, this.shaftOf(f)!, elevator[f.slain]);
  }

  private tickFloor(f: Floor, shaft: { x: number; y: number }, slain: number | undefined): void {
    const floor = f.at, kinds = f.kinds;
    const layer = floor.LAYER, players = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === layer);
    if (!players.length) {
      for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i]!.layer === layer) this.enemies.splice(i, 1);
      return;
    }
    const lair = { x: shaft.x + floor.LAIR.x + 0.5, y: shaft.y + floor.LAIR.y + 0.5 };
    if ((slain === undefined || this.day >= slain + floor.RESPAWN_DAYS) && !this.enemies.some((e) => e.warden && e.layer === layer) && players.some((p) => Math.hypot(p.x - lair.x, p.y - lair.y) <= floor.WAKE)) this.wakeWarden(f, lair.x, lair.y, players.length);
    const roll = (): number => this.nestRand(++this.wildRolls + 6131, this.day);
    for (const p of players) {
      if (this.enemies.filter((e) => e.layer === layer && !e.warden && Math.hypot(p.x - e.x, p.y - e.y) <= WILD.FAR).length >= floor.BEASTS) continue;
      for (let tries = 0; tries < 8; tries++) {
        const angle = roll() * Math.PI * 2, r = WILD.NEAR - 1 + roll() * 7, x = p.x + Math.cos(angle) * r, y = p.y + Math.sin(angle) * r;
        const home = Math.hypot(x - shaft.x - 0.5, y - shaft.y - 0.5);
        if (home < floor.CLEAR || home > floor.RADIUS - 1.5 || Math.hypot(x - lair.x, y - lair.y) < 6 || this.overlapsSolid(x, y, 0.7, layer)) continue;
        const kind = roll();
        let at = 0;
        while (typeof kinds[at + 1] === 'number' && kind >= (kinds[at + 1] as number)) at += 2;
        this.spawnAnimal(kinds[at] as WildKind, x, y, this.levelAt(x, y, layer), layer);
        break;
      }
    }
  }

  private wakeWarden({ kind, at, hp, damage, wake }: Floor, x: number, y: number, players: number): void {
    const boss = this.spawnAnimal(kind, x, y, layerTop(at.LAYER), at.LAYER);
    boss.warden = true;
    boss.radius *= 1.4;
    boss.hp = boss.maxHp = Math.round(boss.maxHp * hp * (1 + (players - 1) * BOSS.HP_PER_PLAYER));
    boss.attackDamage = Math.round(boss.attackDamage * damage);
    this.emitToast(wake);
  }

  /** 지하의 주인을 쓰러뜨렸다: 귀한 재료가 창고로 가고 며칠 뒤 다시 온다. */
  private clearWarden(e: EnemyEntity): void {
    const f = FLOORS.find((o) => o.at.LAYER === e.layer);
    if (!f) return;
    const first = f === FLOORS[FLOORS.length - 1] && this.elevator?.[f.slain] === undefined, name = withParticle(f.boss, '을', '를');
    if (this.elevator) this.elevator[f.slain] = this.day;
    for (const { id, count } of f.loot) this.addStock(id, count, RARE_MATERIALS.has(id) ? 1 : layerTop(e.layer));
    this.emitToast(`${name} 쓰러뜨렸어요! ${f.loot.map(({ id, count }) => `${getItemDefinition(id).displayName} ${count}`).join('·')}이(가) 창고로 갔어요. ${f.at.RESPAWN_DAYS}일 뒤 다시 나타나요.`);
    if (first) this.emitToast('✦ 행성의 가장 깊은 곳까지 정복했어요!');
    this.news(`${name} 쓰러뜨렸어`);
  }

  /** 그 이름으로 길들인 동물. */
  public petOf(playerId = this.localPlayerId): PetRecord | null {
    return this.nights?.pets?.[petKey(this.players.get(playerId)?.name ?? '')] ?? null;
  }

  /** 길들일 수 있는 동물을 겨눴는지. 안내와 규칙이 같이 쓴다. */
  public tameTarget(p: PlayerState, aimX: number, aimY: number): EnemyEntity | null {
    if (!this.nights || !this.hasUnlock('gather', GATHER_FX.TAME_AT, p.id)) return null;
    return this.enemies.find((e) => e.wild && !e.lesson && !e.warden && TAMABLE.has(e.kind) && e.layer === p.layer
      && Math.hypot(e.x - aimX, e.y - aimY) <= e.radius + 0.6 && Math.hypot(e.x - p.x, e.y - p.y) <= PET.REACH) ?? null;
  }

  /** 손이 닿는 곳의 힘 빠진 동물. 마우스 없이 상호작용할 때 이것부터 겨눈다. */
  public weakBeastNear(p = this.player): EnemyEntity | null {
    return this.enemies.find((e) => e.wild && e.hp <= e.maxHp * PET.WEAK && this.tameTarget(p, e.x, e.y) === e) ?? null;
  }

  /** 힘 빠진 동물에게 가방의 먹이를 준다. 전에 길들인 동물은 자연으로 돌아간다. */
  private tryTame(p: PlayerState, aimX: number, aimY: number): boolean {
    const e = this.tameTarget(p, aimX, aimY);
    if (!e || !this.nights) return false;
    const kind = e.kind as WildKind, name = ANIMALS[kind].name, foods = petFood(kind);
    if (e.hp > e.maxHp * PET.WEAK) { this.emitToast(`${withParticle(name, '은', '는')} 아직 힘이 넘쳐요. 체력을 ${Math.round(PET.WEAK * 100)}% 아래로 줄이면 먹이를 받아먹어요.`, p.id); return true; }
    if (foods.reduce((sum, id) => sum + p.inventory.countOf(id), 0) < PET.FOOD) { this.emitToast(`${petFoodName(kind)} ${PET.FOOD}개가 있어야 길들여요.`, p.id); return true; }
    let left = PET.FOOD;
    for (const id of foods) { const use = Math.min(left, p.inventory.countOf(id)); if (use) p.inventory.removeItem(id, use); left -= use; }
    this.enemies.splice(this.enemies.indexOf(e), 1);
    const old = this.petOf(p.id);
    (this.nights.pets ??= {})[petKey(p.name)] = { kind, lv: e.lv ?? 1 };
    this.dropPet(p.id);
    this.pets.push(this.petBody(p, { kind, lv: e.lv ?? 1 }, e.x, e.y));
    this.train(p, 'gather', STAT_XP.KILL_BIG);
    this.emitToast(`${withParticle(name, '을', '를')} 길들였어요! 이제 따라다니며 도와요.${old ? ` ${withParticle(ANIMALS[old.kind].name, '은', '는')} 자연으로 돌아갔어요.` : ''}`, p.id);
    return true;
  }

  /** 탈 수 있는 내 동물이 곁에 있는지. 버튼과 안내가 같이 쓴다. */
  public canRide(p = this.player): boolean {
    return p.isAlive && !!this.nights && this.hasUnlock('gather', GATHER_FX.RIDE_AT, p.id)
      && this.pets.some((o) => o.owner === p.id && o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= PET.RIDE_REACH);
  }

  /** 길들인 동물에 타거나 내린다. 맞거나 공격하거나 구르면 저절로 내린다. */
  public tryRide(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive) return false;
    if (p.riding) { p.riding = false; return true; }
    if (!this.canRide(p)) {
      if (!this.petOf(p.id)) this.emitToast('길들인 동물이 있어야 탈 수 있어요.', p.id);
      else if (!this.hasUnlock('gather', GATHER_FX.RIDE_AT, p.id)) this.emitToast(`채집 스탯에서 ‘${unlockName('gather', GATHER_FX.RIDE_AT)}’ 칸을 열면 탈 수 있어요.`, p.id);
      return false;
    }
    p.riding = true;
    p.gather = null;
    return true;
  }

  private dropPet(owner: string): void {
    const at = this.pets.findIndex((o) => o.owner === owner);
    if (at >= 0) this.pets.splice(at, 1);
  }

  private petBody(p: PlayerState, pet: PetRecord, x: number, y: number): PetEntity {
    return { id: this.nextEntityId++, owner: p.id, kind: pet.kind, lv: pet.lv, x, y, layer: p.layer, facingX: 1, radius: 0.32, attackTimer: 0 };
  }

  /** 길들인 동물: 주인을 따라다니다 가까운 적에게 덤빈다. 풀뜯이는 싸우지 않는다. */
  private tickPets(dt: number): void {
    const owners = this.nights?.pets ? this.getConnectedPlayers().filter((p) => p.layer <= 0 && this.petOf(p.id)) : [];
    for (let i = this.pets.length - 1; i >= 0; i--) if (!owners.some((p) => p.id === this.pets[i]!.owner)) this.pets.splice(i, 1);
    for (const p of this.players.values()) if (p.riding && !owners.includes(p)) p.riding = false;
    for (const p of owners) {
      const record = this.petOf(p.id)!;
      let pet = this.pets.find((o) => o.owner === p.id);
      if (pet && (pet.kind !== record.kind || pet.lv !== record.lv)) { this.dropPet(p.id); pet = undefined; }
      if (!pet) this.pets.push(pet = this.petBody(p, record, p.x, p.y));
      if (pet.layer !== p.layer || Math.hypot(p.x - pet.x, p.y - pet.y) > PET.LOST) { pet.x = p.x; pet.y = p.y; pet.layer = p.layer; }
      pet.attackTimer = Math.max(0, pet.attackTimer - dt);
      if (p.riding) {
        if (Math.abs(p.x - pet.x) > 0.01) pet.facingX = p.x > pet.x ? 1 : -1;
        pet.x = p.x; pet.y = p.y;
        continue;
      }
      let foe: EnemyEntity | null = null, near: number = PET.SEE;
      if (pet.kind !== 'grazer' && p.isAlive) for (const e of this.enemies) {
        // 사람을 노리지 않는 야생 동물은 건드리지 않는다.
        if (e.layer !== p.layer || e.burrowed || e.lesson || (e.wild && !e.prowl && !e.warden && (e.angrySeconds ?? 0) <= 0) || (e.bossPattern === 'storm' && e.bossPhase !== 'land')) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < near) { near = d; foe = e; }
      }
      if (foe) {
        const angle = Math.atan2(foe.y - pet.y, foe.x - pet.x), gap = Math.hypot(foe.x - pet.x, foe.y - pet.y) - foe.radius;
        if (gap > (pet.kind === 'spitter' ? 4 : PET.BITE_RANGE)) { this.walkAnimal(pet, angle, PET.SPEED, dt); continue; }
        pet.facingX = foe.x >= pet.x ? 1 : -1;
        if (pet.attackTimer > 0) continue;
        const spec = ANIMALS[pet.kind], damage = Math.round(spec.damage * WILD.DAMAGE[pet.lv - 1]! * PET.DAMAGE), push = pet.kind === 'rockback' ? 6 : 1;
        pet.attackTimer = spec.cooldown;
        foe.lastBy = p.id;
        foe.how = 'melee';
        this.damageEnemy(foe, damage, Math.cos(angle) * push, Math.sin(angle) * push, false, undefined, true);
        if (pet.kind === 'spitter') this.applyOnHit(undefined, foe, { poison: Math.round(damage / 2) });
        if (pet.kind === 'firemane') this.applyOnHit(undefined, foe, { burn: 2 });
      } else if (Math.hypot(p.x - pet.x, p.y - pet.y) > PET.FOLLOW) this.walkAnimal(pet, Math.atan2(p.y - pet.y, p.x - pet.x), PET.SPEED, dt);
    }
  }

  /** 채굴기 소음이 쌓이면 굴착형이 나오고, 옛 광부의 상자를 찾으면 설계도를 얻는다. */
  private tickCave(dt: number): void {
    const elevator = this.elevator;
    if (!elevator?.open) return;
    const chestX = elevator.x + OLD_CHEST_OFFSET.x, chestY = elevator.y + OLD_CHEST_OFFSET.y;
    if (!this.guideFlags.has('old-blueprint') && this.getConnectedPlayers().some((p) => p.layer < 0 && Math.hypot(p.x - chestX - .5, p.y - chestY - .5) <= 3)) {
      this.guideFlags.add('old-blueprint');
      this.unlockedTechs.add('industrial_tools');
    }
    const running = [...this.miners].filter(([key, m]) => m.coord.layer < 0 && this.power.satisfactionOf(key) > 0 && m.stored < MINER_STORE_MAX);
    this.caveNoise += running.length * dt;
    if (this.caveNoise < CAVE_NOISE_LIMIT) return;
    this.caveNoise = 0;
    const miner = running[0]![1].coord;
    let spawned = 0;
    for (let i = 0; i < 12 && spawned < CAVE_BURROWERS; i++) {
      const angle = i * 2.4;
      const x = miner.x + 0.5 + Math.cos(angle) * 6, y = miner.y + 0.5 + Math.sin(angle) * 6;
      if (Math.hypot(x - elevator.x, y - elevator.y) > 20) continue;
      this.spawnEnemy('burrower', x, y, -1);
      spawned++;
    }
    if (spawned) this.emitToast('⚠ 채굴기 소음을 듣고 지하에서 뭔가 파고 와요!');
  }

  private tickPlanters(dt: number, night: boolean): void {
    for (const [key, planter] of this.planters) {
      const crop = CROPS[planter.crop];
      if (!crop) continue;
      const tray = this.world.getTile(planter.coord).object === TileObjectType.GrowTray;
      if (tray) {
        if (this.power.satisfactionOf(key) <= 0 || (night && crop.dayOnly && !this.hasGrowLight(planter.coord))) continue;
      } else if ((night && crop.dayOnly) || (this.nights && !this.isLinked(planter.coord))) continue;
      planter.progress = Math.min(1, planter.progress + (dt * (tray ? TRAY_SPEED : 1)) / crop.seconds);
      // 다 자라면 창고에 넣고 다시 자란다. 창고가 가득하면 기다린다.
      if (this.nights && !tray && planter.progress >= 1 && this.addStock(crop.yield, FARM.YIELD) > 0) planter.progress = 0;
    }
  }

  /** 자리를 비운 시간만큼 전력·조명이 유지된 재배판을 1회분까지 키운다. 다 자란 칸 수를 돌려준다. */
  public settleCrops(seconds: number): number {
    let ripened = 0;
    const sources = [...(this.coreCoord ? [tileKey(this.coreCoord)] : []), ...this.geothermalGenerators.keys()];
    for (const [key, planter] of this.planters) {
      const crop = CROPS[planter.crop];
      if (!crop || planter.progress >= 1 || this.world.getTile(planter.coord).object !== TileObjectType.GrowTray) continue;
      if (!sources.some((source) => this.power.isConnected(source, key)) || (crop.dayOnly && !this.hasGrowLight(planter.coord))) continue;
      planter.progress = Math.min(1, planter.progress + (seconds * TRAY_SPEED) / crop.seconds);
      if (planter.progress >= 1) ripened++;
    }
    return ripened;
  }

  /** 발광수나 전력이 들어온 전기 조명이 곁에 있으면 밤에도 곡물이 자란다. */
  public hasGrowLight(coord: TileCoord): boolean {
    for (const [key, lamp] of this.electricLamps) {
      if (lamp.layer === coord.layer && this.power.satisfactionOf(key) > 0 && Math.hypot(lamp.x - coord.x, lamp.y - coord.y) <= BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS * (this.hasCard('dim') ? CARD_FX.DIM_LIGHT : 1)) return true;
    }
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      if (this.world.getTile({ x: coord.x + dx, y: coord.y + dy, layer: coord.layer }).object === TileObjectType.GlowTree) return true;
    }
    return false;
  }

  private usePot(p: PlayerState, coord: TileCoord): void {
    const key = tileKey(coord);
    const pot = this.pots.get(key) ?? { coord: { ...coord }, eaters: [] };
    if (pot.eaters.includes(p.id)) { this.emitToast('이 냄비에서는 이미 먹었어요.', p.id); return; }
    pot.eaters.push(p.id);
    this.pots.set(key, pot);
    p.hp = Math.min(p.maxHp, p.hp + POT_FULLNESS);
    p.foodBuff = 'pot'; p.foodBuffTimer = SATIETY.BUFF_SECONDS;
    this.emitToast(`든든해요! ${BUFF_TOASTS.pot} (${pot.eaters.length}/${POT_SERVINGS}그릇)`, p.id);
    if (pot.eaters.length < POT_SERVINGS) return;
    const tile = this.world.getTile(coord);
    this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    this.pots.delete(key);
  }

  private tickFood(p: PlayerState, dt: number, input: PlayerInputState | undefined): void {
    if (!p.isAlive) { p.eatTimer = 0; return; }
    p.calmSeconds += dt;
    p.heartCooldown = Math.max(0, p.heartCooldown - dt);
    p.recallCooldown = Math.max(0, p.recallCooldown - dt);
    if (p.calmSeconds >= REST_CALM_SECONDS) p.hp = Math.min(p.maxHp, p.hp + (REST_REGEN_PER_SECOND + this.wornStats(p).rest) * (this.nightMeal('mushroom') ? FARM.REST : 1) * dt);
    if (p.foodBuff === 'soup' && p.calmSeconds >= SOUP_CALM_SECONDS) p.hp = Math.min(p.maxHp, p.hp + SOUP_REGEN_PER_SECOND * dt);
    if (p.foodBuffTimer > 0) {
      p.foodBuffTimer = Math.max(0, p.foodBuffTimer - dt);
      if (p.foodBuffTimer === 0) p.foodBuff = null;
    }
    if (p.eatTimer <= 0) return;
    // 손에 든 것을 바꾸면 먹기를 그만둔다.
    if (p.inventory.getSlot(p.selectedHotbarSlot).id !== p.eatItem || input?.dashPressed) { p.eatTimer = 0; return; }
    p.eatTimer = Math.max(0, p.eatTimer - dt);
    const food = foodFor(p.inventory.getSlot(p.selectedHotbarSlot));
    if (p.eatTimer > 0 || !food) return;
    p.inventory.removeAt(p.selectedHotbarSlot, 1);
    p.hp = Math.min(p.maxHp, p.hp + food.fullness);
    if (food.buff) { p.foodBuff = food.buff; p.foodBuffTimer = food.seconds; }
    this.emitToast(food.buff ? `든든해요! ${BUFF_TOASTS[food.buff].replace('5분', `${Math.round(food.seconds / 60)}분`)}` : `냠! 체력이 ${food.fullness} 회복됐어요.`, p.id);
  }

  /** 화물 상자는 처음 열 때 내용물이 채워진다. 꺼내는 건 일반 상자와 같다. */
  private fillCargoCrate(coord: TileCoord): void {
    const at = (c: { x: number; y: number }) => c.x === coord.x && c.y === coord.y;
    const start = getCargoCrates(this.world.seed, this.world.generator.layout).findIndex(at);
    const fieldIndex = getFieldCargoCrates(this.world.seed, this.world.generator.layout).findIndex(at);
    const loot = start >= 0 ? CARGO_LOOT[start] : FIELD_CARGO_LOOT[fieldIndex];
    const chest = this.chests.get(tileKey(coord))!;
    // 건물 목록으로 짓는 규칙에서는 첫 대포를 직접 짓는다.
    for (const { id, count } of loot ?? []) if (start < 0 || id !== ItemId.TurretItem) chest.addItem(id, count, isStockItem(id) ? this.levelAt(coord.x, coord.y) : 1);
    if (start < 0 && fieldIndex === 1) {
      const relic = this.takeRelic('hold', coord.x, coord.y);
      chest.addItem(relic.id, relic.count);
    }
    // 화물칸은 두 상자에 하나씩.
    if (fieldIndex === 0 || fieldIndex === 2) this.addChips(1);
    this.guideFlags.add('gather');
    for (const listener of this.milestoneListeners) listener();
  }

  public isCrateEmptied(coord: TileCoord): boolean {
    return this.guideFlags.has(crateFlag(coord));
  }

  /** 한 번도 비워진 적 없는 화물 상자. */
  private uncheckedCrates(): TileCoord[] {
    return getCargoCrates(this.world.seed, this.world.generator.layout)
      .map((c) => ({ ...c, layer: 0 }))
      .filter((c) => !this.isCrateEmptied(c) && this.world.getTile(c).object === TileObjectType.CargoCrate);
  }

  /** 아직 열지 않았거나 재료가 남은 화물 상자 수. */
  public get cargoCratesLeft(): number {
    return this.uncheckedCrates().filter((c) => !this.chests.get(tileKey(c))?.isEmpty).length;
  }

  private toggleChestFor(p: PlayerState, coord: TileCoord): void {
    if (p.openChestCoord && tileEquals(p.openChestCoord, coord)) {
      p.openChestCoord = null;
      return;
    }
    const key = tileKey(coord);
    if (!this.chests.has(key)) {
      this.chests.set(key, new Inventory(CHEST_INVENTORY_SLOTS));
      if (this.world.getTile(coord).object === TileObjectType.CargoCrate) this.fillCargoCrate(coord);
    }
    p.openChestCoord = { ...coord };
  }

  public getOpenChestInventory(playerId = this.localPlayerId): Inventory | null {
    const p = this.players.get(playerId);
    if (!p?.openChestCoord) return null;
    return this.chests.get(tileKey(p.openChestCoord)) ?? null;
  }

  public getOpenFurnaceState(_playerId = this.localPlayerId): FurnaceState | null {
    return null;
  }

  public closeChest(playerId = this.localPlayerId): void {
    const p = this.players.get(playerId);
    if (p) p.openChestCoord = null;
  }

  public closeModals(playerId = this.localPlayerId): void {
    const p = this.players.get(playerId);
    if (p) {
      p.openChestCoord = null;
      p.openFurnaceCoord = null;
      p.openCoreConsole = false;
      p.openRocketConsole = false;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
    }
  }

  public getOpenAssemblerState(_playerId = this.localPlayerId): AssemblerState | null {
    return null;
  }

  public getOpenResearchCoord(_playerId = this.localPlayerId): TileCoord | null {
    return null;
  }

  public isResearchStationPowered(coord: TileCoord): boolean {
    const key = tileKey(coord);
    if (!this.researchStations.has(key)) return false;
    return this.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
  }

  public trySetAssemblerRecipe(recipeId: string | null, playerId = this.localPlayerId): boolean {
    const a = this.getOpenAssemblerState(playerId);
    if (!a) return false;
    if (recipeId === null) {
      a.recipeId = null;
      a.progress = 0;
      a.status = 'idle';
      this.emitToast('조립기 생산을 중지했습니다.', playerId);
      return true;
    }
    const spec = getAssemblerRecipe(recipeId);
    if (!spec) return false;
    if (spec.requiredTech && !this.unlockedTechs.has(spec.requiredTech)) {
      const tech = getTechDefinition(spec.requiredTech);
      this.emitToast(`연구 필요: ${tech?.displayName ?? spec.requiredTech}`, playerId);
      return false;
    }
    if (a.recipeId !== recipeId) {
      a.recipeId = recipeId;
      a.progress = 0;
      a.craftSeconds = spec.craftSeconds;
      a.status = 'waiting_input';
    }
    this.emitToast(`조립기 레시피 설정: ${spec.displayName} ×${spec.outputCount}`, playerId);
    return true;
  }

  public tryCollectAssemblerOutput(playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    const a = this.getOpenAssemblerState(playerId);
    if (!p || !a || a.outputId === ItemId.None || a.outputCount <= 0) {
      return 0;
    }
    const left = p.inventory.addItem(a.outputId, a.outputCount);
    const taken = a.outputCount - left;
    if (taken > 0) {
      this.emitToast(`${getItemDefinition(a.outputId).displayName} ×${taken} 수령!`, playerId);
    }
    a.outputCount = left;
    if (a.outputCount <= 0) {
      a.outputId = ItemId.None;
    }
    return taken;
  }

  public tryUnlockTech(techId: TechId, playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false, reason: 'no_player' };
    const tech = getTechDefinition(techId);
    if (!tech) return { ok: false, reason: 'unknown_tech' };
    if (this.unlockedTechs.has(techId)) {
      return { ok: false, reason: 'already_unlocked' };
    }
    let stationCoord: TileCoord | null = this.getOpenResearchCoord(playerId);
    if (!stationCoord) {
      for (const rc of this.researchStations.values()) {
        if (rc.layer !== p.layer) continue;
        if (Math.hypot(rc.x + 0.5 - p.x, rc.y + 0.5 - p.y) <= 4.0) {
          stationCoord = rc;
          break;
        }
      }
    }
    if (!stationCoord) {
      this.emitToast('연구대 근처에서만 연구할 수 있습니다.', playerId);
      return { ok: false, reason: 'no_station' };
    }
    if (!this.isResearchStationPowered(stationCoord)) {
      this.emitToast('⚡ 연구대에 전력이 공급되어야 연구할 수 있습니다 (25W).', playerId);
      return { ok: false, reason: 'no_power' };
    }
    for (const c of tech.cost) {
      if (this.teamCount(c.id, playerId) < c.count) {
        this.emitToast('연구 재료가 부족합니다.', playerId);
        return { ok: false, reason: 'missing_ingredients' };
      }
    }
    this.spend(p, tech.cost);
    this.unlockedTechs.add(techId);
    this.recentResearch.set(tileKey(stationCoord), 20);
    this.threat.addActivity(2.0);
    this.emitToast(`🔬 연구 완료: ${tech.displayName} 해금!`);
    return { ok: true };
  }

  private getAdjacentChests(coord: TileCoord, radius: number): Inventory[] {
    const out: Inventory[] = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const chest = this.chests.get(tileKey(offsetTile(coord, dx, dy)));
        if (chest) out.push(chest);
      }
    }
    return out;
  }




  /** 용광로 연료. 석탄 한 개는 목재의 세 배를 제련한다. */
  public tryLoadFurnaceFuel(count = 1, playerId = this.localPlayerId, coal = false): boolean {
    const p = this.players.get(playerId);
    const f = this.getOpenFurnaceState(playerId);
    if (!Number.isInteger(count) || count <= 0) return false;
    const name = coal ? '석탄' : '목재';
    if (!p || !f || !this.takeMaterial(p, coal ? ItemId.Coal : ItemId.Wood, count)) {
      this.emitToast(`연료로 넣을 ${name}${coal ? '이' : '가'} 부족합니다.`, playerId);
      return false;
    }
    const smelts = count * BALANCE.FURNACE_WOOD_FUEL_SMELTS * (coal ? COAL_FUEL_MULT : 1);
    f.fuel += smelts;
    this.emitToast(`용광로에 ${name} 투입 (+${smelts}회 제련)`, playerId);
    return true;
  }

  public tryLoadFurnaceOre(oreId: ItemId, count = 1, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const f = this.getOpenFurnaceState(playerId);
    if (!p || !f || !Number.isInteger(count)) return false;
    if (oreId !== ItemId.IronOre && oreId !== ItemId.RareOre) return false;
    const expectedOut =
      oreId === ItemId.IronOre
          ? ItemId.IronIngot
          : ItemId.RareIngot;
    if (
      (f.inputOre !== ItemId.None && f.inputOre !== oreId && f.inputCount > 0) ||
      (f.outputIngot !== ItemId.None && f.outputIngot !== expectedOut && f.outputCount > 0)
    ) {
      this.emitToast('다른 광석을 제련하려면 먼저 기존 광석/주괴를 회수하세요.', playerId);
      return false;
    }
    const available = Math.min(count, this.teamCount(oreId, playerId));
    if (available <= 0) {
      this.emitToast(`${getItemDefinition(oreId).displayName}이 부족합니다.`, playerId);
      return false;
    }
    this.takeMaterial(p, oreId, available);
    f.inputOre = oreId;
    f.inputCount += available;
    return true;
  }

  public tryCollectFurnaceOutput(playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    const f = this.getOpenFurnaceState(playerId);
    if (!p || !f || f.outputIngot === ItemId.None || f.outputCount <= 0) {
      return 0;
    }
    const left = p.inventory.addItem(f.outputIngot, f.outputCount);
    const taken = f.outputCount - left;
    if (taken > 0) {
      this.emitToast(`${getItemDefinition(f.outputIngot).displayName} ×${taken} 수령!`, playerId);
    }
    f.outputCount = left;
    if (f.outputCount <= 0) {
      f.outputIngot = ItemId.None;
    }
    return taken;
  }

  /** 산물이 가장 적게 쌓인 것부터 굽는다. */
  private tickAutoFurnaces(dt: number): void {
    const hubs = this.connectorHubs();
    const count = (id: ItemId): number => this.stock.get(id) ?? 0;
    for (const [key, f] of this.furnaces) {
      const next = SMELTING.RECIPES.filter(([ore, made]) => count(ore) > 0 && count(made) < STOCK_CAP).sort((a, b) => count(a[1]) - count(b[1]))[0];
      if (!next || !this.isLinked(f.coord, hubs)) { this.workSeconds.delete(key); continue; }
      const time = (this.workSeconds.get(key) ?? 0) + dt * levelScale(this.buildingMod(f.coord)?.level);
      if (time < SMELTING.SECONDS) { this.workSeconds.set(key, time); continue; }
      this.workSeconds.set(key, 0);
      const [lot] = this.stock.take(next[0], 1);
      this.addStock(next[1], 1, lot?.[1]);
    }
  }

  private tickAutoAssemblers(dt: number): void {
    const hubs = this.connectorHubs();
    const count = (id: ItemId): number => this.stock.get(id) ?? 0;
    for (const [key, a] of this.assemblers) {
      const mod = this.buildingMod(a.coord);
      if (mod?.kind === 'ammo') { this.tickAmmoFactory(key, a.coord, dt * levelScale(mod.level), hubs); continue; }
      const outputs = [{ id: ItemId.MechanicalPart, parts: ASSEMBLY.PARTS as readonly { id: ItemId; count: number }[] },
        ...(this.era >= PLATE_ASSEMBLY.ERA ? [{ id: ItemId.AlloyPlate, parts: PLATE_ASSEMBLY.PARTS }] : [])];
      const next = outputs.filter((o) => count(o.id) < STOCK_CAP && o.parts.every((part) => count(part.id) >= part.count))
        .sort((x, y) => count(x.id) - count(y.id))[0];
      if (!next || !this.isLinked(a.coord, hubs)) { this.workSeconds.delete(key); continue; }
      const time = (this.workSeconds.get(key) ?? 0) + dt * levelScale(mod?.level);
      if (time < ASSEMBLY.SECONDS) { this.workSeconds.set(key, time); continue; }
      this.workSeconds.set(key, 0);
      // 넣은 재료 가운데 가장 낮은 레벨을 따른다.
      const lots = next.parts.flatMap((part) => this.stock.take(part.id, part.count));
      this.addStock(next.id, 1, Math.min(...lots.map((l) => l[1])));
    }
  }

  /** 탄약 공장: 재료 하나로 포탑 특수탄을 만든다. 가득 차면 쉰다. */
  private tickAmmoFactory(key: string, coord: TileCoord, dt: number, hubs: Hub[]): void {
    const n = this.nights;
    if (!n || !this.isLinked(coord, hubs)) { this.workSeconds.delete(key); return; }
    const ammo = (n.ammo ??= { type: 'pierce', charges: 0 });
    const material = AMMO_COST[ammo.type];
    const count = (id: ItemId) => this.stock.get(id) ?? 0;
    if (ammo.charges >= AMMO.CAP || count(material) <= 0) { this.workSeconds.delete(key); return; }
    const time = (this.workSeconds.get(key) ?? 0) + dt;
    if (time < AMMO.SECONDS) { this.workSeconds.set(key, time); return; }
    this.workSeconds.set(key, 0);
    this.stock.set(material, count(material) - 1);
    ammo.charges = Math.min(AMMO.CAP, ammo.charges + AMMO.SHOTS);
  }

  private tickFurnaces(dt: number): void {
    this.tickAutoFurnaces(dt);
return;
  }

  private tickAssemblers(dt: number): void {
    this.tickAutoAssemblers(dt);
return;
  }

  /** 이 자리 포탑의 사거리. */
  public turretRangeAt(coord: TileCoord): number {
    const mod = this.buildingMod(coord), kind = mod?.kind;
    return this.turretRange * (mod?.special ? TURRET_SPECIALS[mod.special].range ?? 1 : 1) * (kind && kind in TURRET_STATS ? TURRET_STATS[kind as TurretKind].range / TURRET_STATS.arrow.range : 1)
      + (this.watchedBy(coord) ? DEFENSE.WATCH_RANGE : 0);
  }

  private tickTurrets(dt: number): void {

    const hubs = this.connectorHubs();
    const full = this.overloadedTurrets(hubs);
    for (const t of this.turrets.values()) {
      if (!this.isLinked(t.coord, hubs) || full.has(tileKey(t.coord))) { t.targetEnemyId = null; continue; }

      if (t.fireTimer > 0) {
        t.fireTimer = Math.max(0, t.fireTimer - dt);
      }

      const powerSat = this.power.satisfactionOf(tileKey(t.coord));
      if (powerSat < BALANCE.POWER_MIN_OPERATING_SATISFACTION) {
        // 전력이 없으면 조준도 사격도 하지 않는다 (v0.5 §4-5: 포탑은 전력 + 탄약)
        t.targetEnemyId = null;
        continue;
      }

      const mod = this.buildingMod(t.coord);
      const kind = mod?.kind && mod.kind in TURRET_STATS ? mod.kind as TurretKind : 'arrow';
      const stats = TURRET_STATS[kind], special = mod?.special && TURRET_SPECIALS[mod.special];
      const wait = (this.turretInterval() * (stats.interval / TURRET_STATS.arrow.interval) * (special?.pace ?? 1)) / Math.min(1, powerSat);
      const scale = levelScale(mod?.level) * (special?.damage ?? 1);
      const range = this.turretRangeAt(t.coord);
      const { x: tx, y: ty } = this.buildingCenter(t.coord);
      let target: { id: number; x: number; y: number } | null = null;
      let bestDistSq = range * range;
      let toughest = -1;
      for (const e of this.enemies) {
        if (e.layer !== t.coord.layer || e.burrowed || e.wild) continue;
        const dx = e.x - tx;
        const dy = e.y - ty;
        const dSq = dx * dx + dy * dy;
        if (kind === 'mortar') {
          if (dSq > range * range || dSq < DEFENSE.MORTAR_MIN ** 2) continue;
          // 가장 많이 뭉친 곳. 비행형은 덜 친다.
          const crowd = this.enemies.reduce((sum, o) => sum + (o.layer === e.layer && !o.burrowed && Math.hypot(o.x - e.x, o.y - e.y) <= stats.splash! ? (o.kind === 'flyer' ? stats.flyerMult! : 1) : 0), 0);
          if (crowd > toughest) { toughest = crowd; target = e; }
        } else if (kind === 'sniper' || kind === 'laser') {
          // 저격은 대장, 그다음 가장 튼튼한 적을 고른다.
          const weight = e.leader ? Infinity : e.maxHp;
          if (dSq <= range * range && weight > toughest) { toughest = weight; target = e; }
        } else if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          target = e;
        }
      }
      if (!target) {
        for (const n of this.nests) {
          if (n.layer !== t.coord.layer) continue;
          const dx = n.x - tx;
          const dy = n.y - ty;
          const dSq = dx * dx + dy * dy;
          if (dSq <= bestDistSq && !(kind === 'mortar' && dSq < DEFENSE.MORTAR_MIN ** 2)) {
            bestDistSq = dSq;
            target = n;
          }
        }
      }

      if (target) {
        t.targetEnemyId = target.id;
        t.aimAngleRad = Math.atan2(target.y - ty, target.x - tx);
        if (t.fireTimer <= 0 && kind === 'steam') {
          t.fireTimer = wait;
          this.blowSteam(t.coord, t.aimAngleRad, range, scale);
        }
        if (t.fireTimer <= 0) {
          t.fireTimer = wait;
          const ammo = this.nights?.ammo;
          // 레이저는 총알을 먹지 않는다.
          const shot = kind !== 'laser' && kind !== 'steam' && ammo && ammo.charges > 0 ? ammo.type : null;
          if (kind === 'laser') {
            t.ramp = t.rampTarget === target.id ? (t.ramp ?? 0) + 1 : 0;
            t.rampTarget = target.id;
          }
          const ramp = kind === 'laser' ? Math.min(DEFENSE.LASER_MAX, 1 + (t.ramp ?? 0) * DEFENSE.LASER_RAMP) : 1;
          if (shot) ammo!.charges -= 1;
          this.spawnProjectile(
            'turret',
            tx,
            ty,
            t.coord.layer,
            t.aimAngleRad,
            BALANCE.TURRET_PROJECTILE_SPEED * (kind === 'sniper' || kind === 'laser' ? 2 : 1),
            Math.round(this.turretDamage(t.coord) * (stats.damage / TURRET_STATS.arrow.damage) * scale * (this.world.getTile(t.coord).tuned ? BUILD_FX.TURRET : 1) * (shot === 'pierce' ? AMMO.PIERCE_DAMAGE : 1) * (kind === 'cannon' && this.researched('cannon') ? RESEARCH_EFFECT.CANNON : 1) * ramp),
            1.4,
            range + 1.5,
            stats.color,
            t.coord,
          );
          Object.assign(this.projectiles[this.projectiles.length - 1]!, {
            splash: stats.splash,
            burn: shot === 'flame' ? Math.max(stats.burn ?? 0, AMMO.BURN) : stats.burn,
            chill: shot === 'frost' ? Math.max(stats.chill ?? 0, AMMO.CHILL) : stats.chill,
            armorPierce: shot === 'pierce' || stats.armorPierce,
            flyerMult: stats.flyerMult,
          });
          if (kind === 'mortar') {
            // 총구에서 노린 자리까지만 날아간다.
            const shell = this.projectiles[this.projectiles.length - 1]!;
            shell.lobbed = true;
            shell.remainingDistance = Math.hypot(target.x - shell.x, target.y - shell.y);
          }
        }
      } else {
        t.targetEnemyId = null;
      }
    }
  }

  /** 증기 포탑: 앞의 부채꼴을 한꺼번에 뿜어 밀친다. 총알을 먹지 않고 중장갑도 뚫는다. */
  private blowSteam(coord: TileCoord, angle: number, range: number, scale: number): void {
    const { x, y } = this.buildingCenter(coord), stats = TURRET_STATS.steam;
    const damage = Math.round(this.turretDamage(coord) * (stats.damage / TURRET_STATS.arrow.damage) * scale * (this.world.getTile(coord).tuned ? BUILD_FX.TURRET : 1));
    const inside = (o: { x: number; y: number; layer: number; radius: number }): boolean => o.layer === coord.layer && Math.hypot(o.x - x, o.y - y) <= range + o.radius
      && Math.abs(angleDiff(Math.atan2(o.y - y, o.x - x), angle)) <= DEFENSE.STEAM_ARC / 2;
    for (const listener of this.meleeSwingListeners) listener({ x, y, angleRad: angle, range, arcRad: DEFENSE.STEAM_ARC, kind: 'arc', color: stats.color, skill: 'steam' });
    for (const e of this.enemies.filter((o) => !o.burrowed && !o.wild && !(o.bossPattern === 'storm' && o.bossPhase !== 'land') && inside(o))) {
      const away = Math.atan2(e.y - y, e.x - x);
      e.chillSeconds = Math.max(e.chillSeconds ?? 0, stats.chill ?? 0);
      this.damageEnemy(e, damage, Math.cos(away) * DEFENSE.STEAM_PUSH, Math.sin(away) * DEFENSE.STEAM_PUSH, true);
    }
    for (const n of this.nests.filter(inside)) this.damageNest(n, damage);
  }

  private tickCore(dt: number): void {
    const core = this.coreState;
    if (!core) return;

    if (core.lastDamagedTimer > 0) {
      core.lastDamagedTimer = Math.max(0, core.lastDamagedTimer - dt);
    }
    if (core.emergencyShieldCooldown > 0) {
      core.emergencyShieldCooldown = Math.max(0, core.emergencyShieldCooldown - dt);
    }
    if (core.emergencyShieldActiveTimer > 0) {
      core.emergencyShieldActiveTimer = Math.max(0, core.emergencyShieldActiveTimer - dt);
    }

    const coreId = tileKey(core.coord);
    const coreSat = this.power.satisfactionOf(coreId);

    // Barrier Field module (400 HP shield within 12 tiles, 15s regen delay, 20 HP/s)
    if (this.hasPoweredModule('barrier')) {
      core.barrierMaxHp = BALANCE.BARRIER_MAX_SHIELD;
      let regenDt = dt;
      if (core.barrierRegenDelayTimer > 0) {
        const consumed = Math.min(core.barrierRegenDelayTimer, regenDt);
        core.barrierRegenDelayTimer = Math.max(0, core.barrierRegenDelayTimer - consumed);
        regenDt -= consumed;
      }
      if (core.barrierRegenDelayTimer <= 0 && regenDt > 0 && core.barrierHp < core.barrierMaxHp) {
        core.barrierHp = Math.min(
          core.barrierMaxHp,
          core.barrierHp + BALANCE.BARRIER_REGEN_PER_SEC * Math.min(1, coreSat) * regenDt,
        );
      }
    } else if (!core.modules.includes('barrier')) {
      core.barrierMaxHp = 0;
      core.barrierHp = 0;
      core.barrierRegenDelayTimer = 0;
    }

    // Repair Drone module (up to 2 drones within 22 tiles, 15 HP/s each)
    if (this.hasPoweredModule('repair_drone')) {
      const cx = core.coord.x + 0.5;
      const cy = core.coord.y + 0.5;
      if (!core.repairDrones || core.repairDrones.length !== BALANCE.REPAIR_DRONE_COUNT) {
        core.repairDrones = Array.from({ length: BALANCE.REPAIR_DRONE_COUNT }, (_, i) => ({
          x: cx + Math.cos(i * Math.PI) * 1.4,
          y: cy + Math.sin(i * Math.PI) * 1.4,
          targetCoord: null,
        }));
      }

      const damagedTargets: Array<{ coord: TileCoord; isCore: boolean; distSq: number }> = [];
      if (core.hp < core.maxHp) {
        damagedTargets.push({ coord: core.coord, isCore: true, distSq: 0 });
      }
      const r = BALANCE.REPAIR_DRONE_RADIUS;
      const rSq = r * r;
      for (const delta of this.world.getModifiedTiles()) {
        if (delta.coord.layer !== core.coord.layer) continue;
        const t = delta.newTile;
        if (!isPlayerBuiltStructure(t.object) || t.object === TileObjectType.Core) continue;
        if (t.objectHp >= t.objectMaxHp) continue;
        const dx = delta.coord.x + 0.5 - cx;
        const dy = delta.coord.y + 0.5 - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq) {
          damagedTargets.push({ coord: delta.coord, isCore: false, distSq: dSq });
        }
      }
      damagedTargets.sort((a, b) => a.distSq - b.distSq);

      const healRate = BALANCE.REPAIR_DRONE_HP_PER_SEC * Math.min(1, coreSat);
      this.repairDroneTickAccum += dt;
      const doHeal = this.repairDroneTickAccum >= 0.2;
      const healStep = doHeal ? healRate * this.repairDroneTickAccum : 0;
      if (doHeal) this.repairDroneTickAccum = 0;

      for (let i = 0; i < core.repairDrones.length; i++) {
        const drone = core.repairDrones[i];
        const target = damagedTargets[i] ?? null;
        if (target) {
          drone.targetCoord = { ...target.coord };
          const tx = target.coord.x + 0.5;
          const ty = target.coord.y + 0.5;
          const lerp = Math.min(1, dt * 4.5);
          drone.x += (tx - drone.x) * lerp;
          drone.y += (ty - drone.y) * lerp;
          if (doHeal && healStep > 0) {
            if (target.isCore) {
              const nextHp = Math.min(core.maxHp, core.hp + healStep);
              const gained = nextHp - core.hp;
              if (gained > 0) {
                core.hp = nextHp;
                const prevInt = Math.floor(core.hp - gained);
                if (Math.floor(core.hp) !== prevInt || core.hp >= core.maxHp) {
                  for (const l of this.structureRepairedListeners) {
                    l({ coord: core.coord, amount: Math.max(1, Math.round(gained)), hp: Math.round(core.hp), maxHp: core.maxHp });
                  }
                }
              }
            } else {
              const liveTile = this.world.getTile(target.coord);
              if (isPlayerBuiltStructure(liveTile.object) && liveTile.objectHp < liveTile.objectMaxHp) {
                const prevInt = Math.floor(liveTile.objectHp);
                liveTile.objectHp = Math.min(liveTile.objectMaxHp, liveTile.objectHp + healStep);
                if (liveTile.object === TileObjectType.RocketPad && this.rocketState) {
                  this.rocketState.hp = liveTile.objectHp;
                }
                if (Math.floor(liveTile.objectHp) !== prevInt || liveTile.objectHp >= liveTile.objectMaxHp) {
                  this.world.setTile(target.coord, liveTile);
                  this.emitTileDamaged({
                    coord: target.coord,
                    hp: Math.round(liveTile.objectHp),
                    maxHp: liveTile.objectMaxHp,
                  });
                }
              }
            }
          }
        } else {
          drone.targetCoord = null;
          const ang = this.threat.elapsedActiveTime * 1.4 + i * Math.PI;
          const ox = cx + Math.cos(ang) * 1.6;
          const oy = cy + Math.sin(ang) * 1.6;
          drone.x += (ox - drone.x) * Math.min(1, dt * 4);
          drone.y += (oy - drone.y) * Math.min(1, dt * 4);
        }
      }
    }

    core.pulseTimer += dt;
    if (core.pulseTimer >= core.pulseInterval) {
      const cx = core.coord.x + 0.5;
      const cy = core.coord.y + 0.5;
      const rSq = BALANCE.CORE_PULSE_RADIUS * BALANCE.CORE_PULSE_RADIUS;
      let hitAny = false;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.burrowed) continue;
        const dx = e.x - cx;
        const dy = e.y - cy;
        if (dx * dx + dy * dy <= rSq) {
          hitAny = true;
          const dist = Math.max(0.01, Math.hypot(dx, dy));
          this.damageEnemy(
            e,
            BALANCE.CORE_PULSE_DAMAGE,
            (dx / dist) * BALANCE.CORE_PULSE_KNOCKBACK,
            (dy / dist) * BALANCE.CORE_PULSE_KNOCKBACK,
            true,
          );
        }
      }
      if (hitAny) {
        core.pulseTimer = 0;
        const ev: CorePulseEvent = { coord: core.coord, radius: BALANCE.CORE_PULSE_RADIUS };
        for (const listener of this.corePulseListeners) {
          listener(ev);
        }
      } else {
        core.pulseTimer = core.pulseInterval;
      }
    }
  }

  // ───────────── Stage 6: 탈출 로켓 엔딩 ─────────────

  private emitRocketEvent(ev: RocketEvent): void {
    for (const l of this.rocketEventListeners) {
      l(ev);
    }
  }

  /** 지금 부품에 필요한데 전초기지가 없는 지역. */
  public rocketMissingRegions(): Region[] {
    const spec = this.rocketState && ROCKET_STAGE_SPECS[this.rocketState.stage];
    if (!spec) return [];
    return spec.regions.filter((id) => !this.outposts.some((o) => this.outpostRegion(o)?.id === id)).map((id) => REGIONS[id]);
  }

  private rocketAt(playerId: string): EscapeRocketState | null {
    const p = this.players.get(playerId);
    const rocket = this.rocketState;
    if (!p?.isAlive || !rocket) return null;
    if (p.layer !== rocket.coord.layer || Math.hypot(rocket.coord.x + 0.5 - p.x, rocket.coord.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('로켓 가까이에서 해 주세요.', playerId);
      return null;
    }
    return rocket;
  }

  /** 지금 부품의 조립을 시작하거나 멈춘다. 넣은 자원은 남는다. */
  public tryAdvanceRocketStage(playerId = this.localPlayerId): boolean {
    const rocket = this.rocketAt(playerId);
    if (!rocket || rocket.status !== 'assembling') return false;
    const spec = ROCKET_STAGE_SPECS[rocket.stage];
    if (!spec) return false;
    if (rocket.filling) {
      rocket.filling = false;
      return true;
    }
    const missing = this.rocketMissingRegions();
    if (missing.length) {
      this.emitToast(`${spec.displayName}에는 ${missing.map((r) => r.name).join('·')} 전초기지가 필요해요.`, playerId);
      return false;
    }
    rocket.filling = true;
    this.emitToast(`${spec.displayName} 조립을 시작해요. 창고 자원이 알아서 들어가요.`);
    return true;
  }

  /** 부품을 다 모은 뒤 발사를 건다. 접속자의 과반이 동의하면 마지막 방어전이 시작된다. */
  public tryStartRocketCharging(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const rocket = this.rocketAt(playerId);
    if (!p || !rocket) return false;
    if (rocket.status !== 'assembling' || rocket.stage < BALANCE.ROCKET_MAX_STAGE) {
      this.emitToast('부품 다섯을 모두 조립해야 발사할 수 있어요.', playerId);
      return false;
    }
    if (!this.isLinked(rocket.coord)) {
      this.emitToast('로켓에 연결기가 닿지 않아요.', playerId);
      return false;
    }
    const connected = this.surfaceCrew().map((other) => other.id);
    const votes = (rocket.votes ?? []).filter((id) => connected.includes(id) && id !== playerId);
    if (!(rocket.votes ?? []).includes(playerId)) votes.push(playerId);
    rocket.votes = votes;
    if (votes.length * 2 <= connected.length) {
      this.emitToast(`${p.name}님이 발사하자고 해요 (${votes.length}/${Math.floor(connected.length / 2) + 1}). 로켓에서 동의할 수 있어요.`);
      return true;
    }
    Object.assign(rocket, { status: 'charging', chargeSeconds: 0, chargeWaveTimer: 10, powerPaused: false, votes: [] });
    this.emitRocketEvent({ kind: 'charge_start', stage: rocket.stage });
    this.emitToast(`🚀 발사 준비 시작! ${BALANCE.ROCKET_CHARGE_SECONDS / 60}분 동안 로켓을 지키세요. 사방에서 몰려와요.`);
    this.news('로켓 발사 준비를 시작했어');
    return true;
  }

  private abortLaunch(): void {
    const rocket = this.rocketState;
    if (!rocket || rocket.status === 'launched') return;
    Object.assign(rocket, { status: 'assembling', chargeSeconds: 0, launchCountdown: BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS, boardedPlayerIds: [], powerPaused: false, votes: [] });
  }

  /** 마지막 방어전의 한 차수. 다섯 시대의 대습격을 다섯으로 나눠 보낸다. */
  private sendLaunchWave(rocket: EscapeRocketState): void {
    const waves = BALANCE.ROCKET_CHARGE_SECONDS / BALANCE.ROCKET_CHARGE_WAVE_INTERVAL;
    const k = Math.min(waves - 1, Math.floor(rocket.chargeSeconds / BALANCE.ROCKET_CHARGE_WAVE_INTERVAL));
    const attacks = planGreatRaid(MAX_TIER, this.nests, this.coreCoord!, (i) => this.nestRand(i + 901 + k, this.day));
    let total = 0;
    attacks.forEach((a, i) => {
      const count = waveShare(attackCount(a, this.threat.getEnemyScaleMultiplier(), 0, attacks.length), waves, k);
      const boss = k === 2 || k === waves - 1 ? bossStrength(5 + MAX_TIER * 5) : 0;
      total += count;
      if (count) this.spawnWave(count, a.directionRad, 2, this.nests.find((nest) => nest.id === a.nestId) ?? null, i === 1 ? rocket.coord : this.coreCoord, a.raid, boss);
    });
    this.activeWaveInProgress = true;
    this.emitToast(`마지막 방어전 ${k + 1}/${waves}차! ×${total}`);
  }

  public tryToggleBoardRocket(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const rocket = this.rocketState;
    if (!p || !rocket || !p.connected || !p.isAlive) return false;
    if (rocket.status !== 'ready_to_launch' && rocket.status !== 'launching') {
      this.emitToast('충전 완료 후에만 탑승할 수 있습니다.', playerId);
      return false;
    }
    const dist = Math.hypot(rocket.coord.x + 0.5 - p.x, rocket.coord.y + 0.5 - p.y);
    if (p.layer !== rocket.coord.layer || dist > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('로켓 곁에서만 탑승할 수 있습니다.', playerId);
      return false;
    }
    const idx = rocket.boardedPlayerIds.indexOf(playerId);
    if (idx >= 0) {
      rocket.boardedPlayerIds.splice(idx, 1);
      this.emitToast(`${p.name}님이 로켓에서 하차했습니다.`);
    } else {
      rocket.boardedPlayerIds.push(playerId);
      this.emitToast(`${p.name}님이 탈출 로켓에 탑승했습니다! (${rocket.boardedPlayerIds.length}명 탑승)`);
    }
    return true;
  }

  public tryStartRocketLaunch(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const rocket = this.rocketState;
    if (!p || !rocket || !p.connected || !p.isAlive) return false;
    if (rocket.status !== 'ready_to_launch') {
      this.emitToast('충전이 완료된 뒤 발사할 수 있습니다.', playerId);
      return false;
    }
    const dist = Math.hypot(rocket.coord.x + 0.5 - p.x, rocket.coord.y + 0.5 - p.y);
    if (p.layer !== rocket.coord.layer || dist > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('로켓 곁에서만 발사를 시작할 수 있습니다.', playerId);
      return false;
    }
    rocket.status = 'launching';
    rocket.launchCountdown = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
    this.lastRocketCountdownSec = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
    if (!rocket.boardedPlayerIds.includes(playerId)) {
      rocket.boardedPlayerIds.push(playerId);
    }
    this.emitRocketEvent({ kind: 'launch_start', countdownSec: BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS });
    this.emitToast(`🚀 발사 카운트다운 시작! ${BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS}초 후 이륙합니다! 로켓으로 모이세요!`);
    return true;
  }

  /** 조립 중인 부품에 창고 자원을 넣는다. */
  private fillRocket(rocket: EscapeRocketState, dt: number): void {
    const spec = ROCKET_STAGE_SPECS[rocket.stage];
    if (!rocket.filling || !spec) return;
    rocket.powerPaused = !this.isLinked(rocket.coord) || this.rocketMissingRegions().length > 0;
    if (rocket.powerPaused) return;
    const time = (this.workSeconds.get('rocket') ?? 0) + dt;
    if (time < 1) { this.workSeconds.set('rocket', time); return; }
    this.workSeconds.set('rocket', time - 1);
    const paid = (rocket.paid ??= {});
    for (const need of spec.ingredients) {
      const have = this.stock.get(need.id) ?? 0;
      const take = Math.min(have, need.count - (paid[need.id] ?? 0), BALANCE.ROCKET_FLOW_PER_SECOND);
      if (take <= 0) continue;
      this.stock.set(need.id, have - take);
      paid[need.id] = (paid[need.id] ?? 0) + take;
    }
    if (spec.ingredients.some((need) => (paid[need.id] ?? 0) < need.count)) {
      const total = spec.ingredients.reduce((sum, need) => sum + need.count, 0);
      const done = spec.ingredients.reduce((sum, need) => sum + (paid[need.id] ?? 0), 0);
      const quarter = Math.floor((done / total) * 4);
      const key = `rocketmark:${spec.stage}:${quarter}`;
      if (quarter >= 1 && !this.workSeconds.has(key)) {
        this.workSeconds.set(key, 1);
        this.emitToast(`🚀 ‘${spec.displayName}’ ${quarter * 25}% — ${quarter === 3 ? '거의 다 됐어요!' : '계속 쌓여요.'}`);
      }
      return;
    }
    Object.assign(rocket, { stage: spec.stage, filling: false, paid: {} });
    this.emitRocketEvent({ kind: 'stage_complete', stage: spec.stage });
    this.emitToast(spec.stage < BALANCE.ROCKET_MAX_STAGE ? `🚀 ${spec.stage}/5 ‘${spec.displayName}’ 조립 완료!` : '🚀 로켓 완성! 준비가 되면 로켓에서 발사를 시작하세요.');
    this.news(`로켓 ${spec.displayName}을(를) 다 만들었어`);
  }

  private tickRocket(dt: number): void {
    const rocket = this.rocketState;
    if (!rocket || rocket.status === 'launched') return;

    if (rocket.status === 'assembling') this.fillRocket(rocket, dt);

    if (rocket.status === 'charging') {
      if (this.isLinked(rocket.coord)) {
        rocket.powerPaused = false;
        rocket.chargeWaveTimer -= dt;
        if (rocket.chargeWaveTimer <= 0) {
          this.sendLaunchWave(rocket);
          rocket.chargeWaveTimer += BALANCE.ROCKET_CHARGE_WAVE_INTERVAL;
        }
        rocket.chargeSeconds = Math.min(rocket.chargeTargetSeconds, rocket.chargeSeconds + dt);
      } else if (!rocket.powerPaused) {
        rocket.powerPaused = true;
        this.emitToast('로켓 연결이 끊겨 발사 준비가 멈췄어요! 연결기를 다시 이어 주세요.');
      }

      if (rocket.chargeSeconds >= rocket.chargeTargetSeconds) {
        rocket.status = 'ready_to_launch';
        rocket.powerPaused = false;
        this.emitRocketEvent({ kind: 'charge_complete', stage: rocket.stage });
        this.emitToast('🚀 발사 준비 끝! 로켓에 타고 발사 카운트다운을 시작하세요!');
      }
    }

    if (rocket.status === 'ready_to_launch' || rocket.status === 'launching') {
      const maxR = BALANCE.ROCKET_BOARD_RADIUS + 1.0;
      const maxRSq = maxR * maxR;
      rocket.boardedPlayerIds = rocket.boardedPlayerIds.filter((pid) => {
        const pl = this.players.get(pid);
        if (!pl || !pl.connected || !pl.isAlive || pl.layer !== rocket.coord.layer) return false;
        const dx = rocket.coord.x + 0.5 - pl.x;
        const dy = rocket.coord.y + 0.5 - pl.y;
        return dx * dx + dy * dy <= maxRSq;
      });
    }

    if (rocket.status === 'launching') {
      rocket.launchCountdown = Math.max(0, rocket.launchCountdown - dt);
      const sec = Math.ceil(rocket.launchCountdown);
      if (sec !== this.lastRocketCountdownSec && sec > 0) {
        this.lastRocketCountdownSec = sec;
        this.emitRocketEvent({ kind: 'countdown_tick', countdownSec: sec });
      }
      if (rocket.launchCountdown <= 0) {
        if (rocket.boardedPlayerIds.length >= 1) {
          rocket.status = 'launched';
          const connected = this.getConnectedPlayers();
          const escaped = connected.filter((pl) => rocket.boardedPlayerIds.includes(pl.id));
          const leftBehind = connected.filter((pl) => !rocket.boardedPlayerIds.includes(pl.id));
          this.victorySummary = {
            escapedPlayerIds: escaped.map((pl) => pl.id),
            escapedPlayerNames: escaped.map((pl) => pl.name),
            leftBehindPlayerIds: leftBehind.map((pl) => pl.id),
            leftBehindPlayerNames: leftBehind.map((pl) => pl.name),
            survivedSeconds: this.stats.survivedSeconds,
            enemiesKilled: this.stats.enemiesKilled,
            wavesCleared: this.stats.wavesCleared,
            structuresBuilt: this.stats.structuresBuilt,
            nestsDestroyed: this.stats.nestsDestroyed ?? 0,
            hardcore: this.hardcore,
          };
          for (const pl of this.players.values()) {
            pl.openChestCoord = null;
            pl.openFurnaceCoord = null;
            pl.openCoreConsole = false;
            pl.openRocketConsole = false;
            pl.openAssemblerCoord = null;
            pl.openResearchCoord = null;
          }
          this.phase = GamePhase.Victory;
          evaluateAdvancements(this);
          evaluateLore(this);
          this.emitRocketEvent({ kind: 'launched' });
          this.emitToast('🎉 탈출 로켓 이륙 성공! 행성 탈출에 성공했습니다!');
        } else {
          rocket.status = 'ready_to_launch';
          rocket.launchCountdown = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
          this.lastRocketCountdownSec = -1;
          this.emitToast('탑승한 인원이 없어 발사가 취소되었습니다! 탑승 후 다시 시도하세요.');
        }
      }
    }
  }

  public spawnEnemy(
    kind: EnemyKind,
    x: number,
    y: number,
    layer = 0,
    opts?: {
      modifiers?: readonly NestModifierId[];
      homeNestId?: number | null;
      isNestGuard?: boolean;
    },
  ): EnemyEntity {
    const hpMult = this.threat.getEnemyHpMultiplier();
    const dmgMult = this.threat.getEnemyDamageMultiplier();
    const mods = opts?.modifiers ? [...opts.modifiers] : [];
    const swarmHpMult = mods.includes('swarm') ? BALANCE.NEST_MOD_SWARM_HP_MULT : 1.0;

    let baseHp: number = BALANCE.CHARGER_MAX_HP;
    let baseDmg: number = BALANCE.CHARGER_DAMAGE;
    let radius: number = BALANCE.CHARGER_RADIUS;
    let speed: number = BALANCE.CHARGER_SPEED;
    let cooldown: number = BALANCE.CHARGER_ATTACK_COOLDOWN;

    if (kind === 'burrower') {
      baseHp = BALANCE.BURROWER_MAX_HP;
      baseDmg = BALANCE.BURROWER_DAMAGE;
      radius = BALANCE.BURROWER_RADIUS;
      speed = BALANCE.BURROWER_SPEED;
      cooldown = BALANCE.BURROWER_ATTACK_COOLDOWN;
    } else if (kind === 'attracted') {
      baseHp = BALANCE.ATTRACTED_MAX_HP;
      baseDmg = BALANCE.ATTRACTED_DAMAGE;
      radius = BALANCE.ATTRACTED_RADIUS;
      speed = BALANCE.ATTRACTED_SPEED;
      cooldown = BALANCE.ATTRACTED_ATTACK_COOLDOWN;
    } else if (isAnimal(kind)) {
      ({ hp: baseHp, damage: baseDmg, radius, speed, cooldown } = ANIMALS[kind]);
    } else if (kind === 'flyer' || kind === 'tank' || kind === 'spore') {
      const k = kind.toUpperCase() as 'FLYER' | 'TANK' | 'SPORE';
      baseHp = BALANCE[`${k}_MAX_HP`];
      baseDmg = BALANCE[`${k}_DAMAGE`];
      radius = BALANCE[`${k}_RADIUS`];
      speed = BALANCE[`${k}_SPEED`];
      cooldown = BALANCE[`${k}_ATTACK_COOLDOWN`];
    }

    const maxHp = Math.max(10, Math.round(baseHp * hpMult * swarmHpMult));
    const attackDamage = Math.max(1, Math.round(baseDmg * dmgMult));
    const enemy: EnemyEntity = {
      id: this.nextEntityId++,
      kind,
      x,
      y,
      layer,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      radius,
      speed,
      attackDamage,
      attackCooldown: cooldown,
      attackTimer: 0,
      hurtFlashTimer: 0,
      facingX: -1,
      burrowed: kind === 'burrower',
      drainingNodeId: null,
      modifiers: mods,
      lastDamagedTimer: 0,
      homeNestId: opts?.homeNestId ?? null,
      isNestGuard: opts?.isNestGuard ?? false,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  /** 둥지·웨이브 수에 영향을 주지 않는 약한 돌격형 2마리. 시작하지 못하면 false. */
  public startPracticeRaid(playerId?: string): boolean {
    const core = this.coreCoord;
    if (!core || this.phase !== GamePhase.ActiveDefense) {
      this.emitToast('연습 습격은 코어를 설치한 뒤에 할 수 있어요.', playerId);
      return false;
    }
    if (this.threat.isWarningActive || this.enemies.some((e) => !e.isNestGuard && !e.nightRoamer)) {
      this.emitToast('지금은 적이 있거나 습격 예고 중이에요.', playerId);
      return false;
    }
    const angle = this.timeOfDay * Math.PI * 2;
    for (let i = 0; i < 2; i++) {
      const a = angle + i * 0.2;
      let dist = 14;
      while (dist > 4 && this.world.isSolid({ x: Math.floor(core.x + .5 + Math.cos(a) * dist), y: Math.floor(core.y + .5 + Math.sin(a) * dist), layer: core.layer })) dist -= 1;
      const enemy = this.spawnEnemy('charger', core.x + .5 + Math.cos(a) * dist, core.y + .5 + Math.sin(a) * dist, core.layer, {
        modifiers: [], homeNestId: null, isNestGuard: false,
      });
      enemy.practice = true;
      enemy.hp = Math.ceil(enemy.hp / 2);
    }
    this.emitToast('연습 습격 시작! 약한 돌격형 2마리가 옵니다.');
    return true;
  }

  private spawnWave(
    count: number,
    directionRad: number,
    waveNumber = 1,
    sourceNest: NestEntity | null = null,
    target = this.coreCoord,
    raid: RaidTypeId | null = null,
    /** 공성 대장의 세기. 0이면 대장 없이 호위만 온다. */
    leaderScale = 1,
    boss: BossKind | null = null,
  ): void {
    if (!this.coreCoord || !target) return;
    const cx = target.x + 0.5;
    const cy = target.y + 0.5;
    // 밤 습격은 둥지 쪽에서 오되, 밤이 끝나기 전에 닿도록 멀어도 45칸 앞에서 나타난다.
    const baseDist = sourceNest ? Math.min(this.nights?.started ? RAID_SPAWN_MAX : Infinity, Math.hypot(sourceNest.x - cx, sourceNest.y - cy)) : 22;

    const mods = sourceNest ? sourceNest.modifiers : [];
    const effectiveCount =
      waveNumber >= 2 && mods.includes('swarm') && !this.nights?.started
        ? Math.max(count + 1, Math.round(count * BALANCE.NEST_MOD_SWARM_COUNT_MULT))
        : count;

    const burrowerCount =
      waveNumber === 2
        ? effectiveCount >= 4
          ? Math.max(1, Math.floor(effectiveCount * 0.25))
          : 0
        : waveNumber >= 3
          ? Math.floor(effectiveCount * 0.25)
          : 0;
    const attractedCount = waveNumber >= 3 ? Math.floor(effectiveCount * 0.25) : 0;

    for (let i = 0; i < effectiveCount; i++) {
      const spread = (i - (effectiveCount - 1) * 0.5) * 0.14;
      const ang = directionRad + spread;
      let sx = cx + Math.cos(ang) * baseDist;
      let sy = cy + Math.sin(ang) * baseDist;

      let kind: EnemyKind = 'charger';
      if (waveNumber >= 2 && sourceNest && i >= effectiveCount - Math.max(1, Math.floor(effectiveCount * 0.3))) {
        const pool = NEST_ARCHETYPES[sourceNest.archetypeId].enemyPool;
        const pick = pool[i % pool.length];
        // 새 종은 코어 Lv2부터 만난다.
        kind = (this.coreState?.level ?? 1) < 2 && (pick === 'flyer' || pick === 'tank' || pick === 'spore') ? 'charger' : pick;
      } else if (i >= effectiveCount - attractedCount) {
        kind = 'attracted';
      } else if (i >= effectiveCount - attractedCount - burrowerCount) {
        kind = 'burrower';
      }

      // 이름 붙은 습격은 구성이 정해져 있다.
      if (raid) kind = raidEnemy(raid, i, effectiveCount);
      // 가운데 한 마리가 대장이다.
      const leads = raid === 'siege' && leaderScale > 0 && i === Math.floor(effectiveCount / 2);
      if (leads && boss) kind = boss === 'queen' ? 'burrower' : 'charger';

      if (kind !== 'burrower') {
        for (let step = 0; step < 8; step++) {
          const tc = { x: Math.floor(sx), y: Math.floor(sy), layer: this.coreCoord.layer };
          if (!this.world.isSolid(tc)) break;
          sx -= Math.cos(ang) * 1.1;
          sy -= Math.sin(ang) * 1.1;
        }
        if (this.nights?.started) [sx, sy] = this.raidSpawnPoint(cx + Math.cos(ang) * baseDist, cy + Math.sin(ang) * baseDist);
      }

      const enemy = this.spawnEnemy(kind, sx, sy, this.coreCoord.layer, {
        modifiers: waveNumber >= 2 ? mods : [],
        homeNestId: sourceNest?.id ?? null,
        isNestGuard: false,
      });
      enemy.facingX = Math.cos(ang) > 0 ? -1 : 1;
      if (sourceNest || this.nights?.started) enemy.raidTarget = { ...target };
      if (raid) enemy.raid = raid;
      if (this.nights?.started && this.nights.night === 1 && !this.nights.great) enemy.attackDamage = Math.ceil(enemy.attackDamage / 2);
      if (raid === 'rush') enemy.hp = enemy.maxHp = Math.max(10, Math.round(enemy.maxHp * 0.6));
      if (leads) {
        enemy.leader = true;
        enemy.hp = enemy.maxHp = Math.round(enemy.maxHp * SIEGE_LEADER.HP * leaderScale);
        enemy.attackDamage = Math.round(enemy.attackDamage * SIEGE_LEADER.DAMAGE);
        enemy.speed *= SIEGE_LEADER.SPEED;
        if (boss) this.crownBoss(enemy, boss, bossReturns(this.nights?.night ?? 0));
      }
    }
  }

  private tickProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.remainingDistance -= Math.hypot(stepX, stepY);

      if (p.lobbed) {
        if (p.remainingDistance > 0) continue;
        for (const e of this.enemies.filter((o) => o.layer === p.layer && !o.burrowed && Math.hypot(o.x - p.x, o.y - p.y) <= (p.splash ?? 0))) {
          this.damageEnemy(e, Math.round(p.damage * (e.kind === 'flyer' ? p.flyerMult ?? 1 : 1)), 0, 0, p.armorPierce);
        }
        for (const n of this.nests.filter((o) => o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= (p.splash ?? 0))) this.damageNest(n, p.damage, null);
        for (const l of this.explosionListeners) l({ x: p.x, y: p.y, radius: p.splash ?? 1 });
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.remainingDistance <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const tc = { x: Math.floor(p.x), y: Math.floor(p.y), layer: p.layer };
      const tile = this.world.getTile(tc);
      if (
        tile.object !== TileObjectType.None &&
        tile.object !== TileObjectType.AlienGrass &&
        tile.object !== TileObjectType.Torch &&
        !isPlayerBuiltStructure(tile.object)
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (e.burrowed || p.hitIds?.includes(e.id)) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const r = e.radius + 0.22;
        if (dx * dx + dy * dy <= r * r) {
          const speed = Math.max(0.01, Math.hypot(p.vx, p.vy));
          const flying = (other: EnemyEntity): number => other.kind === 'flyer' ? p.flyerMult ?? 1 : 1;
          const near = p.splash ? this.enemies.filter((o) => o !== e && o.layer === p.layer && !o.burrowed && Math.hypot(o.x - e.x, o.y - e.y) <= p.splash!) : [];
          for (const hurt of [e, ...near]) {
            if (p.burn) hurt.burnSeconds = Math.max(hurt.burnSeconds ?? 0, p.burn);
            if (p.chill) hurt.chillSeconds = Math.max(hurt.chillSeconds ?? 0, p.chill);
          }
          if (p.source === 'player') for (const other of near) other.lastBy = p.ownerPlayerId;
          for (const other of near) this.damageEnemy(other, Math.round(p.damage * flying(other)), 0, 0, false, undefined, p.source === 'player');
          if (p.source === 'player') { e.lastBy = p.ownerPlayerId; e.how = p.burst ? 'blast' : 'shot'; }
          this.damageEnemy(e, this.critical(p.onHit) * Math.round(p.damage * flying(e) * (p.rifle && e.leader && this.hasCard('marksman') ? CARD_FX.MARKSMAN_DAMAGE : 1)), (p.vx / speed) * p.knockback, (p.vy / speed) * p.knockback, p.armorPierce, undefined, p.source === 'player');
          const owner = p.ownerPlayerId ? this.players.get(p.ownerPlayerId) : undefined;
          if (p.onHit) this.applyOnHit(owner, e, p.onHit);
          if (p.chain) this.chainLightning([e], p.chain);
          if (p.burst) this.burstAt(p.x, p.y, p.layer, p.burst, e.id);
          if (this.hasCard('fire')) e.burnSeconds = Math.max(e.burnSeconds ?? 0, CARD_FX.BURN_SECONDS);
          if (this.hasCard('frost')) e.chillSeconds = Math.max(e.chillSeconds ?? 0, CARD_FX.FROST_SECONDS);
          if (p.source === 'turret' && this.hasCard('chain')) this.chainLightning([e], { ...CARD_FX.CHAIN, damage: Math.round(p.damage * CARD_FX.CHAIN.share) });
          hit = !p.pierce;
          if (p.pierce) { p.pierce -= 1; p.hitIds!.push(e.id); }
          break;
        }
      }
      if (!hit) {
        for (let j = this.nests.length - 1; j >= 0; j--) {
          const n = this.nests[j];
          if (n.layer !== p.layer) continue;
          const dx = n.x - p.x;
          const dy = n.y - p.y;
          const r = n.radius + 0.22;
          if (dx * dx + dy * dy <= r * r) {
            const attacker = p.ownerPlayerId ? this.players.get(p.ownerPlayerId) ?? null : null;
            this.damageNest(n, p.damage, attacker);
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private tickGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuseTimer -= dt;
      const progress = Math.min(1, 1 - g.fuseTimer / g.maxFuse);
      g.x = g.startX + (g.targetX - g.startX) * progress;
      g.y = g.startY + (g.targetY - g.startY) * progress;

      if (g.fuseTimer <= 0) {
        if (g.safe) {
          if (g.burn) {
            for (const e of this.enemies) {
              if (e.layer === g.layer && !e.burrowed && Math.hypot(e.x - g.targetX, e.y - g.targetY) <= g.blastRadius) e.burnSeconds = Math.max(e.burnSeconds ?? 0, g.burn);
            }
          }
          this.burstAt(g.targetX, g.targetY, g.layer, { radius: g.blastRadius, damage: g.damage }, -1);
        } else this.detonateBlast(g.targetX, g.targetY, g.layer, g.damage, g.blastRadius, g.knockback, g.ownerPlayerId);
        this.grenades.splice(i, 1);
      }
    }
  }

  private tickMines(dt: number): void {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (!m.armed) {
        m.armTimer = Math.max(0, m.armTimer - dt);
        if (m.armTimer <= 0) {
          m.armed = true;
        }
        continue;
      }
      let triggered = false;
      for (const e of this.enemies) {
        if (e.layer !== m.layer || e.burrowed || e.kind === 'flyer') continue;
        const r = m.triggerRadius + e.radius;
        const dx = e.x - m.x;
        const dy = e.y - m.y;
        if (dx * dx + dy * dy <= r * r) {
          triggered = true;
          break;
        }
      }
      if (triggered) {
        this.detonateBlast(m.x, m.y, m.layer, m.damage, m.blastRadius, m.knockback, m.ownerPlayerId);
        if (this.hasCard('rearm') && !m.rearmed) Object.assign(m, { rearmed: true, armed: false, armTimer: CARD_FX.REARM_SECONDS });
        else this.mines.splice(i, 1);
      }
    }
  }

  private detonateBlast(
    tx: number,
    ty: number,
    layer: number,
    damage: number,
    blastRadius: number,
    knockback: number,
    ownerPlayerId?: string,
  ): void {
    const rSq = blastRadius * blastRadius;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - tx;
      const dy = e.y - ty;
      const dSq = dx * dx + dy * dy;
      if (dSq <= rSq) {
        if (e.burrowed) e.burrowed = false;
        const dist = Math.max(0.01, Math.sqrt(dSq));
        e.lastBy = ownerPlayerId;
        e.how = 'blast';
        this.damageEnemy(e, damage, (dx / dist) * knockback, (dy / dist) * knockback, true, undefined, true);
      }
    }

    // 폭발은 독구름을 흩어 버린다.
    for (let i = this.sporeClouds.length - 1; i >= 0; i--) {
      const c = this.sporeClouds[i]!;
      if (c.fly <= 0 && c.layer === layer && Math.hypot(c.x - tx, c.y - ty) <= blastRadius) this.sporeClouds.splice(i, 1);
    }

    const attacker = ownerPlayerId ? this.players.get(ownerPlayerId) ?? null : null;
    for (let i = this.nests.length - 1; i >= 0; i--) {
      const n = this.nests[i];
      if (n.layer !== layer) continue;
      const dx = n.x - tx;
      const dy = n.y - ty;
      const maxR = blastRadius + n.radius;
      if (dx * dx + dy * dy <= maxR * maxR) {
        this.damageNest(n, damage, attacker);
      }
    }

    // v0.5 §4-4: Explosives & traps inflict friendly/environmental damage on ALL connected players inside blast
    const friendlyDmg = Math.round(damage * 0.45);
    for (const pl of this.getConnectedPlayers()) {
      if (!pl.isAlive || pl.layer !== layer) continue;
      const pdx = pl.x - tx;
      const pdy = pl.y - ty;
      if (pdx * pdx + pdy * pdy <= rSq) {
        this.damagePlayer(friendlyDmg, pl.id);
      }
    }

    const ev: ExplosionEvent = { x: tx, y: ty, radius: blastRadius };
    for (const listener of this.explosionListeners) {
      listener(ev);
    }
  }

  /** 맞은 적들에서 가까운 다른 적으로 번개가 튄다. */
  private chainLightning(struck: readonly EnemyEntity[], chain: { targets: number; radius: number; damage: number; burn?: number }): void {
    const from = struck[0]!;
    const near = this.enemies
      .filter((e) => !e.burrowed && e.layer === from.layer && !struck.includes(e) && Math.hypot(e.x - from.x, e.y - from.y) <= chain.radius)
      .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
      .slice(0, chain.targets);
    for (const e of near) {
      if (chain.burn) e.burnSeconds = Math.max(e.burnSeconds ?? 0, chain.burn);
      this.damageEnemy(e, chain.damage, 0, 0, true, { x: from.x, y: from.y }, true);
    }
  }

  private burstAt(x: number, y: number, layer: number, burst: { radius: number; damage: number }, skipId: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      const d = Math.hypot(e.x - x, e.y - y);
      if (e.id === skipId || e.layer !== layer || e.burrowed || d > burst.radius) continue;
      this.damageEnemy(e, burst.damage, ((e.x - x) / Math.max(0.01, d)) * 2, ((e.y - y) / Math.max(0.01, d)) * 2, true, undefined, true);
    }
    for (const l of this.explosionListeners) l({ x, y, radius: burst.radius });
  }

  /** pierce: 폭발·감전처럼 방향이 없어 중장갑의 앞판이 막지 못하는 피해. */
  /** 구르는 도중에 공격이 스치면 다음 공격이 세지고 구르기가 빨리 돌아온다. 한 번 구를 때 한 번. */
  private dodged(p: PlayerState): void {
    if (!p.isAlive || !p.isDashing || p.perfectSeconds > 0) return;
    p.perfectSeconds = DODGE.SECONDS;
    p.dashCooldownTimer *= DODGE.COOLDOWN;
    this.emitToast('아슬아슬! 다음 공격이 훨씬 세져요', p.id);
  }

  private damageEnemy(enemy: EnemyEntity, rawDamage: number, kx: number, ky: number, pierce = false, arcFrom?: { x: number; y: number }, hunter = false): void {
    enemy.hunted = hunter;
    if (enemy.wild) enemy.angrySeconds = WILD.ANGRY_SECONDS;
    if (enemy.bossPhase === 'stun') rawDamage = Math.round(rawDamage * BOSS.STUN_HURT);
    if (enemy.bossPhase === 'land') rawDamage = Math.round(rawDamage * BOSS.LAND_HURT);
    const boost = (this.hasCard('black') ? CARD_FX.BLACK_DAMAGE : 1) * (this.lastStand ? CARD_FX.LAST_STAND_DAMAGE : 1)
      * (enemy.markSeconds ? CARD_FX.MARK_DAMAGE : 1) * (enemy.hp >= enemy.maxHp && this.hasCard('firstshot') ? CARD_FX.FIRST_SHOT : 1);
    if (boost !== 1) rawDamage = Math.round(rawDamage * boost);
    const push = Math.hypot(kx, ky);
    const stone = enemy.bossPattern === 'colossus';
    const plated = enemy.kind === 'tank' || enemy.kind === 'rockback';
    const blocked = (plated || stone) && !pierce && push > 0 &&
      (kx * Math.cos(enemy.heading ?? 0) + ky * Math.sin(enemy.heading ?? 0)) / push < -0.35;
    if (plated) { kx *= 0.25; ky *= 0.25; }
    const damage = blocked || enemy.modifiers?.includes('armored')
      ? Math.max(1, Math.round(rawDamage * (blocked ? (stone ? BOSS.COLOSSUS_FRONT : BALANCE.TANK_FRONT_DAMAGE_MULT) : 1) * (enemy.modifiers?.includes('armored') ? BALANCE.NEST_MOD_ARMORED_DAMAGE_MULT : 1)))
      : rawDamage;
    const fighter = hunter && enemy.lastBy ? this.players.get(enemy.lastBy) : undefined;
    if (fighter) this.train(fighter, 'combat', Math.min(damage, Math.max(0, enemy.hp)) * STAT_XP.DAMAGE);
    enemy.hp -= damage;
    if (!enemy.leader && !enemy.den && !enemy.hive && !enemy.warden && enemy.hp > 0 && enemy.hp < enemy.maxHp * CARD_FX.EXECUTE_BELOW && this.hasCard('execute')) enemy.hp = 0;
    enemy.hurtFlashTimer = 0.16;
    enemy.lastDamagedTimer = BALANCE.NEST_REGEN_DELAY_SECONDS;
    enemy.vx += kx;
    enemy.vy += ky;
    let killed = false;
    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx !== -1) {
        this.enemies.splice(idx, 1);
        if (!enemy.wild) { this.stats.enemiesKilled += 1; this.threat.addActivity(0.1); }
        const killer = !enemy.wild && enemy.hunted && enemy.lastBy ? this.players.get(enemy.lastBy)?.name : undefined;
        if (killer && this.nights) (this.nights.tally ??= {})[killer] = (this.nights.tally[killer] ?? 0) + 1;
        this.learnFight(enemy, fighter);
        if (fighter) this.train(fighter, 'combat', enemy.boss || enemy.den || enemy.hive || enemy.warden || enemy.leader ? STAT_XP.KILL_BIG : enemy.wild ? STAT_XP.KILL_WILD : STAT_XP.KILL);
        killed = true;
        // 둥지 여왕은 심장이 바로 창고로 간다. 모체의 전용 재료는 나오지 않는다.
        if (!enemy.hive && (enemy.hunted || enemy.boss || enemy.den)) this.leaveCarcass(enemy);
        if (enemy.den) this.clearDen();
        if (enemy.warden) this.clearWarden(enemy);
        if (enemy.hive) this.clearHive();
        if (enemy.kind === 'spore') this.addSporeCloud(enemy, enemy.x, enemy.y, 0, BALANCE.SPORE_DEATH_CLOUD_SECONDS);
        if (enemy.leader) {
          this.dropBags.push({ id: this.nextEntityId++, x: enemy.x, y: enemy.y, layer: enemy.layer,
            items: [{ id: ItemId.MechanicalPart, count: SIEGE_LEADER.REWARD_PARTS }, { id: ItemId.NestCrystal, count: 1 }] });
          this.emitToast(enemy.boss ? `${withParticle(BOSS_NAMES[enemy.boss], '을', '를')} 쓰러뜨렸어요! 사체를 우클릭해 채집하세요.` : '공성 대장을 쓰러뜨렸어요! 괴수 핵과 기계 부품을 떨어뜨렸어요.');
        }
      }
    }
    const ev: EnemyDamagedEvent = {
      enemyId: enemy.id,
      x: enemy.x,
      y: enemy.y,
      damage,
      killed,
      remainingHp: Math.max(0, enemy.hp),
      ...(blocked ? { blocked } : {}),
      ...(arcFrom ? { arcFrom } : {}),
    };
    for (const l of this.enemyDamagedListeners) l(ev);
  }

  /** 포탑에 탄약을 대는 상자 중 가장 가까운 것. */
  private findNearestSupplyChest(x: number, y: number, layer: number): TileCoord | null {
    let best: TileCoord | null = null;
    let bestSq = Infinity;
    const radius = BALANCE.TURRET_SUPPLY_RADIUS;
    for (const turret of this.turrets.values()) {
      if (turret.coord.layer !== layer) continue;
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
        const c = { x: turret.coord.x + dx, y: turret.coord.y + dy, layer };
        if (this.world.getTile(c).object !== TileObjectType.Chest) continue;
        const d = (c.x + .5 - x) ** 2 + (c.y + .5 - y) ** 2;
        if (d < bestSq) { bestSq = d; best = c; }
      }
    }
    return best;
  }

  private findNearestInfraTarget(x: number, y: number, layer: number): TileCoord | null {
    let best: TileCoord | null = null;
    let bestSq = Infinity;
    const consider = (c: TileCoord): void => {
      if (c.layer !== layer) return;
      const dx = c.x + 0.5 - x;
      const dy = c.y + 0.5 - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = c;
      }
    };
    for (const g of this.generators.values()) consider(g.coord);
    if (layer < 0) for (const m of this.miners.values()) consider(m.coord);
    for (const c of this.solarPanels.values()) consider(c);
    for (const c of this.geothermalGenerators.values()) consider(c);
    for (const c of this.oxygenGenerators.values()) consider(c);
    for (const a of this.assemblers.values()) consider(a.coord);
    for (const c of this.researchStations.values()) consider(c);
    for (const c of this.vibrationSensors.values()) consider(c);
    for (const c of this.decoyBeacons.values()) consider(c);
    for (const c of this.electricLamps.values()) consider(c);
    for (const t of this.turrets.values()) consider(t.coord);
    for (const f of this.furnaces.values()) consider(f.coord);
    if (this.rocketState) consider(this.rocketState.coord);
    for (const n of this.power.nodes.values()) {
      if (n.kind === 'relay' || n.kind === 'battery') {
        const tc = { x: Math.floor(n.x), y: Math.floor(n.y), layer: 0 };
        if (this.world.getTile(tc).object !== TileObjectType.None) {
          consider(tc);
        }
      }
    }
    if (!best && this.coreCoord && this.coreCoord.layer === layer) {
      return this.coreCoord;
    }
    return best;
  }

  // ───────────── Stage 5: 둥지(Nest) 시스템 ─────────────

  private nestRand(seedA: number, seedB: number): number {
    let h = (this.world.seed ^ Math.imul(seedA + 1, 374761393) ^ Math.imul(seedB + 1, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  public spawnNest(
    archetypeId: NestArchetypeId,
    sizeTier: NestSizeTier,
    coord: TileCoord,
    modifiers?: readonly NestModifierId[],
  ): NestEntity {
    const sizeCfg = NEST_SIZE_CONFIGS[sizeTier];
    const tile = this.world.getTile(coord);
    if (tile.object !== TileObjectType.None || tile.ground === GroundType.Lava) {
      const ground = tile.ground === GroundType.Lava ? GroundType.VolcanicFloor : tile.ground;
      this.world.setTile(coord, createTileWithObject(ground, tile.biome, TileObjectType.None));
    }
    const id = this.nextEntityId++;
    const mods: NestModifierId[] = modifiers ? [...new Set(modifiers)] : [];
    const nest: NestEntity = {
      id,
      archetypeId,
      sizeTier,
      coord: { ...coord },
      x: coord.x + 0.5,
      y: coord.y + 0.5,
      layer: coord.layer,
      hp: sizeCfg.maxHp,
      maxHp: sizeCfg.maxHp,
      radius: sizeCfg.radius,
      modifiers: mods,
      wavesDispatched: 0,
      breedTimer: BALANCE.NEST_BREED_INTERVAL_SECONDS,
      alarmWavesTriggered: 0,
      alarmCooldownTimer: 0,
      patrolSpawned: false,
      discovered: false,
      lastDamagedTimer: 0,
      hurtFlashTimer: 0,
    };
    this.nests.push(nest);
    return nest;
  }

  private pickNestModifiers(sizeTier: NestSizeTier, salt: number): NestModifierId[] {
    const cfg = NEST_SIZE_CONFIGS[sizeTier];
    const span = cfg.maxModifiers - cfg.minModifiers;
    const count = cfg.minModifiers + (span > 0 ? Math.floor(this.nestRand(salt, 77) * (span + 1)) : 0);
    if (count <= 0) return [];
    const out: NestModifierId[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(this.nestRand(salt + i * 19, 131 + i) * ALL_NEST_MODIFIER_IDS.length);
      const m = ALL_NEST_MODIFIER_IDS[idx % ALL_NEST_MODIFIER_IDS.length];
      if (!out.includes(m)) out.push(m);
    }
    return out;
  }

  private isValidNestCoord(cand: TileCoord, minSpacing = 12): boolean {
    if (!this.world.isInBounds(cand)) return false;
    if (this.coreCoord) {
      if (cand.layer !== this.coreCoord.layer) return false;
      const d = Math.hypot(cand.x - this.coreCoord.x, cand.y - this.coreCoord.y);
      if (d < BALANCE.NEST_SAFE_RADIUS_FROM_CORE) return false;
    }
    if (this.isInBuildArea(cand)) return false;
    if (this.world.getTile(cand).ground === GroundType.Lava) return false;
    for (const existing of this.nests) {
      if (existing.layer !== cand.layer) continue;
      if (Math.hypot(existing.coord.x - cand.x, existing.coord.y - cand.y) < minSpacing) return false;
    }
    return true;
  }

  private initInitialNests(): void {
    if (!this.coreCoord || this.nests.length > 0) return;
    const sizes: NestSizeTier[] = ['small', 'small', 'small', 'medium', 'medium', 'large'];
    const dists = [33, 39, 56, 70, 82, 98];
    const baseAngle = this.nestRand(this.coreCoord.x, this.coreCoord.y) * Math.PI * 2;

    for (let i = 0; i < BALANCE.NEST_INITIAL_COUNT; i++) {
      const size = sizes[i % sizes.length];
      let placedCoord: TileCoord | null = null;
      for (let attempt = 0; attempt < 18; attempt++) {
        const ang = baseAngle + (i * Math.PI * 2) / BALANCE.NEST_INITIAL_COUNT + attempt * 0.25;
        const dist = dists[i % dists.length] + (i < 2 ? attempt % 3 : attempt * 2);
        const cand: TileCoord = {
          x: Math.round((i < 2 ? 0 : this.coreCoord.x) + Math.cos(ang) * dist),
          y: Math.round((i < 2 ? 0 : this.coreCoord.y) + Math.sin(ang) * dist),
          layer: this.coreCoord.layer,
        };
        if (this.isValidNestCoord(cand, 14) && (i >= 2 || this.world.getTile(cand).biome === BiomeType.LandingPlains)) {
          placedCoord = cand;
          break;
        }
      }
      if (!placedCoord) continue;
      const tile = this.world.getTile(placedCoord);
      // 네 번째는 늘 협곡, 다섯 번째는 숲이면 포자·아니면 중장갑이라 어느 월드든 새 종을 만난다.
      const archetype =
        i < 2
          ? 'plains_nest'
          : i === 3
          ? 'canyon_nest'
          : i === 4
          ? (tile.biome === BiomeType.GlowingForest || this.nestRand(placedCoord.x, placedCoord.y) < 0.5 ? 'spore_nest' : 'armored_nest')
          : resolveArchetypeForBiome(
              tile.biome,
              i % 3 === 1 ? 'burrow_nest' : i % 3 === 2 ? 'thermal_nest' : 'plains_nest',
            );
      // Keep Nest #0 modifier-free so Wave 1 stays predictable (exact 3 chargers).
      const mods = i === 0 ? [] : this.pickNestModifiers(size, i + 10);
      this.spawnNest(archetype, size, placedCoord, mods);
    }
  }

  public tryBreedFromNest(parent: NestEntity): NestEntity | null {
    if (!this.coreCoord) return null;
    if (parent.sizeTier !== 'large') return null;
    if (this.threat.threatLevel < BALANCE.NEST_BREED_MIN_THREAT) return null;
    if (this.nests.length >= BALANCE.NEST_MAX_COUNT) return null;

    const toCoreAngle = Math.atan2(this.coreCoord.y - parent.coord.y, this.coreCoord.x - parent.coord.x);
    const parentDist = Math.hypot(parent.coord.x - this.coreCoord.x, parent.coord.y - this.coreCoord.y);
    const breedR = NEST_ARCHETYPES[parent.archetypeId].breedRadius;

    for (let attempt = 0; attempt < 24; attempt++) {
      const spread = ((attempt % 9) - 4) * 0.28;
      const stepDist = Math.min(breedR, 14 + (attempt % 4) * 4);
      const ang = toCoreAngle + spread;
      const cand: TileCoord = {
        x: Math.round(parent.coord.x + Math.cos(ang) * stepDist),
        y: Math.round(parent.coord.y + Math.sin(ang) * stepDist),
        layer: parent.layer,
      };
      const candDist = Math.hypot(cand.x - this.coreCoord.x, cand.y - this.coreCoord.y);
      if (candDist >= parentDist) continue;
      if (!this.isValidNestCoord(cand, 12)) continue;
      const tile = this.world.getTile(cand);
      const childArch = resolveArchetypeForBiome(tile.biome, parent.archetypeId);
      const childMods = parent.modifiers.slice(0, 1);
      const child = this.spawnNest(childArch, 'small', cand, childMods);
      this.emitToast(`⚠ 대형 둥지가 코어 방향으로 ${NEST_ARCHETYPES[childArch].displayName}(소형)를 번식시켰습니다!`);
      return child;
    }
    return null;
  }

  private spawnNestGuards(nest: NestEntity, baseCount: number): void {
    const pool = NEST_ARCHETYPES[nest.archetypeId].enemyPool;
    const count = nest.modifiers.includes('swarm')
      ? Math.max(baseCount + 1, Math.round(baseCount * BALANCE.NEST_MOD_SWARM_COUNT_MULT))
      : baseCount;
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2;
      const sx = nest.x + Math.cos(ang) * (nest.radius + 1.4);
      const sy = nest.y + Math.sin(ang) * (nest.radius + 1.4);
      const kind = pool[i % pool.length];
      this.spawnEnemy(kind, sx, sy, nest.layer, {
        modifiers: nest.modifiers,
        homeNestId: nest.id,
        isNestGuard: true,
      });
    }
  }

  public damageNest(nest: NestEntity, rawDamage: number, attacker: PlayerState | null = null): void {
    const dmg = nest.modifiers.includes('armored')
      ? Math.max(1, Math.round(rawDamage * BALANCE.NEST_MOD_ARMORED_DAMAGE_MULT))
      : rawDamage;
    nest.hp -= dmg;
    nest.hurtFlashTimer = 0.16;
    nest.lastDamagedTimer = BALANCE.NEST_REGEN_DELAY_SECONDS;
    nest.discovered = true;

    const cfg = NEST_SIZE_CONFIGS[nest.sizeTier];
    if (
      nest.hp > 0 &&
      nest.alarmWavesTriggered < cfg.alarmWaves &&
      nest.alarmCooldownTimer <= 0 &&
      (nest.alarmWavesTriggered === 0 || nest.hp <= nest.maxHp * 0.45)
    ) {
      nest.alarmWavesTriggered += 1;
      nest.alarmCooldownTimer = 12;
      this.spawnNestGuards(nest, cfg.alarmPerWave);
      this.emitToast(`⚠ ${NEST_ARCHETYPES[nest.archetypeId].displayName} 경보! 수호 개체 증원!`);
    }

    if (nest.hp <= 0) {
      const idx = this.nests.indexOf(nest);
      if (idx !== -1) this.nests.splice(idx, 1);
      this.stats.nestsDestroyed = (this.stats.nestsDestroyed ?? 0) + 1;
      this.addChips(1);

      const lv = this.levelAt(nest.x, nest.y);
      const dropItems: ItemStack[] = [];
      const give = (itemId: ItemId, count: number): void => {
        if (count <= 0) return;
        if (attacker) {
          const left = attacker.inventory.addItem(itemId, count, lv);
          if (left > 0) dropItems.push(withLevel(itemId, left, lv));
        } else {
          dropItems.push(withLevel(itemId, count, lv));
        }
      };
      give(ItemId.NestCrystal, cfg.crystalDrops);
      give(ItemId.RareOre, cfg.rareOreDrops);
      if (nest.sizeTier === 'large') {
        const relic = this.takeRelic('nest', nest.coord.x, nest.coord.y);
        give(relic.id, relic.count);
      }
      if (dropItems.length > 0) {
        this.dropBags.push({
          id: this.nextEntityId++,
          x: nest.x,
          y: nest.y,
          layer: nest.layer,
          items: dropItems,
        });
      }

      const expEv: ExplosionEvent = { x: nest.x, y: nest.y, radius: nest.radius + 1.8 };
      for (const l of this.explosionListeners) l(expEv);
      this.emitToast(
        `${cfg.label} ${NEST_ARCHETYPES[nest.archetypeId].displayName} 영구 제거 · 괴수 핵 ×${cfg.crystalDrops}`,
      );

      if (this.threat.upcomingNestId === nest.id) {
        this.threat.upcomingNestId = null;
        this.threat.isWarningActive = false;
        this.threat.timeUntilNextWave = 0;
      }
      for (const listener of this.milestoneListeners) listener();
    }
  }

  public isNestVisibleOnMap(nest: NestEntity): boolean {
    if (this.hasPoweredModule('scanner') && this.coreCoord) {
      const dist = Math.hypot(nest.x - (this.coreCoord.x + 0.5), nest.y - (this.coreCoord.y + 0.5));
      if (dist <= BALANCE.SCANNER_MODULE_RADIUS) return true;
    }
    const connected = this.getConnectedPlayers();
    for (const pl of connected) {
      if (pl.layer !== nest.layer) continue;
      if (Math.hypot(pl.x - nest.x, pl.y - nest.y) <= 10) return true;
    }
    if (nest.modifiers.includes('cloaked')) return false;
    return nest.discovered;
  }

  private tickNests(dt: number): void {
    if (!this.coreCoord) return;
    const connected = this.getConnectedPlayers();

    for (let i = 0; i < this.nests.length; i++) {
      const n = this.nests[i];
      if (n.hurtFlashTimer > 0) n.hurtFlashTimer = Math.max(0, n.hurtFlashTimer - dt);
      if (n.alarmCooldownTimer > 0) n.alarmCooldownTimer = Math.max(0, n.alarmCooldownTimer - dt);
      if (n.lastDamagedTimer > 0) n.lastDamagedTimer = Math.max(0, n.lastDamagedTimer - dt);

      if (n.modifiers.includes('regenerating') && n.lastDamagedTimer <= 0 && n.hp < n.maxHp) {
        n.hp = Math.min(n.maxHp, n.hp + n.maxHp * BALANCE.NEST_MOD_REGEN_PCT_PER_SEC * dt);
      }

      if (!n.discovered) {
        if (!n.modifiers.includes('cloaked') && this.isWorldExplored(n.coord.x, n.coord.y, n.layer)) {
          n.discovered = true;
        }
      }

      for (const pl of connected) {
        if (pl.layer !== n.layer) continue;
        const d = Math.hypot(pl.x - n.x, pl.y - n.y);
        if (d <= 10) n.discovered = true;
        if (!n.patrolSpawned && d <= BALANCE.NEST_PATROL_ACTIVATE_RADIUS) {
          n.patrolSpawned = true;
          this.spawnNestGuards(n, NEST_SIZE_CONFIGS[n.sizeTier].patrolCount);
        }
      }

    }
  }

  private tickEnemies(dt: number): void {
    const alivePlayers = this.getConnectedPlayers().filter((pl) => pl.isAlive);
    const night = this.isNight();
    this.tickAfflictions(dt);
    const sticky = this.stickySpots();
    const sight = this.hasCard('dim') ? CARD_FX.DIM_SIGHT : 1;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.detectedBySensor = false;
      if (e.hurtFlashTimer > 0) e.hurtFlashTimer = Math.max(0, e.hurtFlashTimer - dt);
      if (e.attackTimer > 0) e.attackTimer = Math.max(0, e.attackTimer - dt);
      if ((e.lastDamagedTimer ?? 0) > 0) {
        e.lastDamagedTimer = Math.max(0, (e.lastDamagedTimer ?? 0) - dt);
      }
      if (e.modifiers?.includes('regenerating') && (e.lastDamagedTimer ?? 0) <= 0 && e.hp < e.maxHp) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * BALANCE.NEST_MOD_REGEN_PCT_PER_SEC * dt);
      }

      const nocMult = e.modifiers?.includes('nocturnal') && night ? BALANCE.NEST_MOD_NOCTURNAL_MULT : 1.0;
      e.shockSeconds = Math.max(0, (e.shockSeconds ?? 0) - dt);
      if (e.shockSeconds > 0 && e.shockStun) continue;
      const stuck = e.kind !== 'flyer' && !e.burrowed && sticky.some((s) => s.layer === e.layer && Math.hypot(s.x - e.x, s.y - e.y) <= CARD_FX.STICKY_RADIUS);
      const moveSpeed = e.speed * nocMult * (e.shockSeconds > 0 ? .45 : 1) * (e.chillSeconds ? CARD_FX.FROST_SPEED : 1) * (stuck ? CARD_FX.STICKY_SPEED : 1)
        * this.bogSpeed(e);
      const effDamage = Math.max(1, Math.round(e.attackDamage * nocMult));

      if (e.boss) {
        e.vx = e.vy = 0;
        this.tickBoss(e, dt, e.speed * nocMult * (e.chillSeconds ? CARD_FX.FROST_SPEED : 1) * this.bogSpeed(e), Math.max(1, Math.round(e.attackDamage * nocMult)), alivePlayers);
        continue;
      }

      if (!e.burrowed && (Math.abs(e.vx) > 0.01 || Math.abs(e.vy) > 0.01)) {
        const kx = e.vx * dt;
        const ky = e.vy * dt;
        if (!this.overlapsSolid(e.x + kx, e.y, e.radius, e.layer)) e.x += kx;
        if (!this.overlapsSolid(e.x, e.y + ky, e.radius, e.layer)) e.y += ky;
        const damp = Math.exp(-8 * dt);
        e.vx *= damp;
        e.vy *= damp;
      }

      // Stage 7: Vibration sensor checks for burrowed enemies
      let burrowSensorMult = 1.0;
      if (e.burrowed && this.vibrationSensors.size > 0) {
        let minSensorDist = Infinity;
        for (const [key, sc] of this.vibrationSensors) {
          if (sc.layer !== e.layer) continue;
          if (this.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
          const d = Math.hypot(sc.x + 0.5 - e.x, sc.y + 0.5 - e.y);
          if (d < minSensorDist) minSensorDist = d;
        }
        if (minSensorDist <= BALANCE.VIBRATION_SENSOR_RADIUS) {
          e.detectedBySensor = true;
          burrowSensorMult = BALANCE.VIBRATION_SENSOR_BURROW_SLOW_MULT;
          if (
            minSensorDist <= BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS &&
            !this.overlapsSolid(e.x, e.y, e.radius, e.layer)
          ) {
            e.burrowed = false;
          }
        }
      }

      if (e.wild) {
        this.tickAnimal(e, dt, moveSpeed, effDamage, alivePlayers);
        continue;
      }

      if (e.kind === 'flyer' || e.kind === 'tank' || e.kind === 'spore' || e.guardAt) {
        this.tickSpecialEnemy(e, dt, moveSpeed, effDamage, alivePlayers);
        continue;
      }

      // Nest guard patrol AI (stays around home nest unless player enters 9-tile aggro range)
      if (e.nightRoamer) {
        const prey = alivePlayers.filter((p) => p.layer === e.layer && this.world.getTile(p.currentTileCoord).biome !== BiomeType.LandingPlains)
          .reduce<PlayerState | null>((best, p) => {
            const d = Math.hypot(p.x - e.x, p.y - e.y);
            return d < (best ? Math.hypot(best.x - e.x, best.y - e.y) : 8 * sight) ? p : best;
          }, null);
        const angle = prey ? Math.atan2(prey.y - e.y, prey.x - e.x) : this.threat.elapsedActiveTime * .38 + e.id;
        if (prey && Math.hypot(prey.x - e.x, prey.y - e.y) <= BALANCE.CHARGER_ATTACK_RANGE) {
          if (e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.damagePlayer(effDamage, prey.id); }
        } else {
          const nx = e.x + Math.cos(angle) * moveSpeed * dt * (prey ? 1 : .35);
          const ny = e.y + Math.sin(angle) * moveSpeed * dt * (prey ? 1 : .35);
          const tc = { x: Math.floor(nx), y: Math.floor(ny), layer: e.layer };
          if (this.world.getTile(tc).biome !== BiomeType.LandingPlains && !this.overlapsSolid(nx, ny, e.radius, e.layer)) { e.x = nx; e.y = ny; e.facingX = Math.cos(angle) >= 0 ? 1 : -1; }
        }
        continue;
      }
      if (e.isNestGuard && e.homeNestId !== null && e.homeNestId !== undefined) {
        const homeNest = this.nests.find((n) => n.id === e.homeNestId) ?? null;
        let guardTarget: PlayerState | null = null;
        let bestSq = (9 * sight) ** 2;
        for (const pl of alivePlayers) {
          if (pl.layer !== e.layer) continue;
          const dSq = (pl.x - e.x) * (pl.x - e.x) + (pl.y - e.y) * (pl.y - e.y);
          if (dSq <= bestSq) {
            bestSq = dSq;
            guardTarget = pl;
          }
        }
        if (guardTarget) {
          if (e.burrowed && bestSq <= BALANCE.BURROWER_EMERGE_RANGE * BALANCE.BURROWER_EMERGE_RANGE) {
            e.burrowed = false;
          }
          const dx = guardTarget.x - e.x;
          const dy = guardTarget.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;
          if (!e.burrowed && dist <= BALANCE.CHARGER_ATTACK_RANGE) {
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackCooldown;
              this.damagePlayer(effDamage, guardTarget.id);
            }
          } else if (dist > 0.05) {
            const step = (e.burrowed ? BALANCE.BURROWER_UNDERGROUND_SPEED * burrowSensorMult : moveSpeed) * dt;
            const nx = e.x + (dx / dist) * step;
            const ny = e.y + (dy / dist) * step;
            if (e.burrowed || !this.overlapsSolid(nx, ny, e.radius, e.layer)) {
              e.x = nx;
              e.y = ny;
            }
          }
          continue;
        }
        if (homeNest) {
          const dx = homeNest.x - e.x;
          const dy = homeNest.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist > homeNest.radius + 2.8) {
            const step = moveSpeed * 0.65 * dt;
            if (!this.overlapsSolid(e.x + (dx / dist) * step, e.y + (dy / dist) * step, e.radius, e.layer)) {
              e.x += (dx / dist) * step;
              e.y += (dy / dist) * step;
            }
          }
          continue;
        }
      }

      if (e.kind === 'burrower') {
        const infraCoord = (e.raid === 'tunnel' ? this.findNearestSupplyChest(e.x, e.y, e.layer) : null) ?? this.findNearestInfraTarget(e.x, e.y, e.layer);
        // 지하의 굴착형은 설비가 없으면 승강기로 가고, 닿으면 지상으로 올라온다.
        const shaft = e.layer < 0 ? this.elevator : null;
        if (shaft && Math.hypot(shaft.x + 0.5 - e.x, shaft.y + 1.5 - e.y) < 1.6 && !alivePlayers.some((pl) => pl.layer < 0)) {
          e.layer = 0;
          this.emitToast('⚠ 굴착형이 승강기를 타고 지상으로 올라왔어요!');
        }
        const unwatched = shaft !== null && !alivePlayers.some((pl) => pl.layer === e.layer);
        const fallback = shaft && e.layer < 0 ? { x: shaft.x, y: shaft.y + 1 } : this.coreCoord;
        const goal = unwatched ? fallback : infraCoord ?? fallback;
        const tx = goal ? goal.x + 0.5 : this.player.x;
        const ty = goal ? goal.y + 0.5 : this.player.y;
        const dx = tx - e.x;
        const dy = ty - e.y;
        const dist = Math.hypot(dx, dy);
        if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;

        if (e.burrowed) {
          if (dist > 0.05) {
            const step = Math.min(dist, BALANCE.BURROWER_UNDERGROUND_SPEED * nocMult * burrowSensorMult * dt);
            e.x += (dx / dist) * step;
            e.y += (dy / dist) * step;
          }
          const nearEnough = dist <= BALANCE.BURROWER_EMERGE_RANGE;
          const openHere = !this.overlapsSolid(e.x, e.y, e.radius, e.layer);
          if ((nearEnough && openHere) || dist <= 1.4) {
            e.burrowed = false;
          }
          continue;
        }

        if (infraCoord && dist <= 1.45) {
          if (e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            this.enemyAttackStructure(infraCoord, effDamage, e);
          }
          continue;
        }
      } else if (e.kind === 'attracted') {
        let targetNode: { id: string; x: number; y: number; kind: string } | null = null;
        let bestSq = Infinity;
        // Stage 7: Powered Decoy Beacons lure attracted enemies within 16 tiles first
        const lureRSq = BALANCE.DECOY_BEACON_LURE_RADIUS * BALANCE.DECOY_BEACON_LURE_RADIUS;
        for (const [key, dc] of this.decoyBeacons) {
          if (dc.layer !== e.layer) continue;
          if (!this.isDecoyOn(key)) continue;
          const n = this.power.nodes.get(key);
          if (!n) continue;
          const dSq = (n.x - e.x) * (n.x - e.x) + (n.y - e.y) * (n.y - e.y);
          if (dSq <= lureRSq && dSq < bestSq) {
            bestSq = dSq;
            targetNode = n;
          }
        }
        if (!targetNode) {
          bestSq = Infinity;
          for (const n of this.power.nodes.values()) {
            if (n.kind === 'core') continue;
            // 정전 사냥꾼은 발전기·배터리·중계기가 있으면 그것부터 노린다.
            if (e.raid === 'blackout' && !POWER_SOURCE_KINDS.has(n.kind) && [...this.power.nodes.values()].some((o) => POWER_SOURCE_KINDS.has(o.kind))) continue;
            const dSq = (n.x - e.x) * (n.x - e.x) + (n.y - e.y) * (n.y - e.y);
            if (dSq < bestSq) {
              bestSq = dSq;
              targetNode = n;
            }
          }
        }
        if (!targetNode && this.coreCoord) {
          const coreNode = this.power.nodes.get(tileKey(this.coreCoord));
          if (coreNode) targetNode = coreNode;
        }
        if (targetNode) {
          const dx = targetNode.x - e.x;
          const dy = targetNode.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;
          if (dist <= BALANCE.ATTRACTED_ATTACH_RANGE) {
            e.drainingNodeId = targetNode.id;
            const nodeTile: TileCoord = { x: Math.floor(targetNode.x), y: Math.floor(targetNode.y), layer: e.layer };
            if (e.attackTimer <= 0 && this.world.getTile(nodeTile).object !== TileObjectType.None) {
              e.attackTimer = e.attackCooldown;
              this.enemyAttackStructure(nodeTile, effDamage, e);
            }
            continue;
          }
          e.drainingNodeId = null;
          const [mx, my] = this.raidHeading(e, targetNode.x, targetNode.y);
          const stepX = mx * moveSpeed * dt;
          const stepY = my * moveSpeed * dt;
          const canX = !this.overlapsSolid(e.x + stepX, e.y, e.radius, e.layer);
          const canY = !this.overlapsSolid(e.x, e.y + stepY, e.radius, e.layer);
          if (canX) e.x += stepX;
          if (canY) e.y += stepY;
          if (!canX || !canY) {
            const probeX = e.x + mx * (e.radius + 0.35);
            const probeY = e.y + my * (e.radius + 0.35);
            const blockCoord = { x: Math.floor(probeX), y: Math.floor(probeY), layer: e.layer };
            const blockTile = this.world.getTile(blockCoord);
            if (isPlayerBuiltStructure(blockTile.object) && e.attackTimer <= 0) {
              e.attackTimer = e.attackCooldown;
              this.enemyAttackStructure(blockCoord, effDamage, e);
            } else if (!canX && !canY) {
              const sideX = (-my) * moveSpeed * dt * 0.7;
              const sideY = mx * moveSpeed * dt * 0.7;
              if (!this.overlapsSolid(e.x + sideX, e.y + sideY, e.radius, e.layer)) {
                e.x += sideX;
                e.y += sideY;
              }
            }
          }
          continue;
        }
        e.drainingNodeId = null;
      }

      const targetRocket = e.raidTarget && this.world.getTile(e.raidTarget).object !== TileObjectType.None ? e.raidTarget :
        e.kind === 'charger' &&
        this.rocketState &&
        (this.rocketState.status === 'charging' || this.rocketState.status === 'launching') &&
        e.id % 2 === 0
          ? this.rocketState.coord
          : null;
      let tx =
        e.kind === 'burrower'
          ? (this.findNearestInfraTarget(e.x, e.y, e.layer)?.x ?? (this.coreCoord?.x ?? Math.floor(this.player.x))) + 0.5
          : targetRocket
            ? targetRocket.x + 0.5
            : this.coreCoord
              ? this.coreCoord.x + 0.5
              : this.player.x;
      let ty =
        e.kind === 'burrower'
          ? (this.findNearestInfraTarget(e.x, e.y, e.layer)?.y ?? (this.coreCoord?.y ?? Math.floor(this.player.y))) + 0.5
          : targetRocket
            ? targetRocket.y + 0.5
            : this.coreCoord
              ? this.coreCoord.y + 0.5
              : this.player.y;
      let targetPlayer: PlayerState | null = null;
      if (e.kind === 'charger' || e.kind === 'attracted') {
        let bestAggroSq = (BALANCE.CHARGER_PLAYER_AGGRO_RANGE * sight) ** 2;
        for (const pl of alivePlayers) {
          if (pl.layer !== e.layer) continue;
          const pdx = pl.x - e.x;
          const pdy = pl.y - e.y;
          const pDistSq = pdx * pdx + pdy * pdy;
          if (pDistSq <= bestAggroSq) {
            bestAggroSq = pDistSq;
            targetPlayer = pl;
            tx = pl.x;
            ty = pl.y;
          }
        }
      }

      let lured = false;
      if (!targetPlayer && e.kind === 'charger' && this.hasCard('decoy')) {
        let near: number = BALANCE.DECOY_BEACON_LURE_RADIUS;
        for (const dc of this.decoyBeacons.values()) {
          const d = dc.layer === e.layer ? Math.hypot(dc.x + 0.5 - e.x, dc.y + 0.5 - e.y) : Infinity;
          if (d < near) { near = d; tx = dc.x + 0.5; ty = dc.y + 0.5; lured = true; }
        }
      }

      const dx = tx - e.x;
      const dy = ty - e.y;
      const dist = Math.hypot(dx, dy);
      if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;

      if (!targetPlayer && !lured && targetRocket && dist <= 1.1) {
        if (e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.enemyAttackStructure(targetRocket, effDamage, e); }
        continue;
      }

      if (targetPlayer && dist <= BALANCE.CHARGER_ATTACK_RANGE) {
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          this.damagePlayer(effDamage, targetPlayer.id);
        }
        continue;
      }

      if (dist > 0.05) {
        const [mx, my] = targetPlayer || lured ? [dx / dist, dy / dist] : this.raidHeading(e, tx, ty);
        const stepX = mx * moveSpeed * dt;
        const stepY = my * moveSpeed * dt;
        const canX = !this.overlapsSolid(e.x + stepX, e.y, e.radius, e.layer);
        const canY = !this.overlapsSolid(e.x, e.y + stepY, e.radius, e.layer);

        if (canX) e.x += stepX;
        if (canY) e.y += stepY;

        if (!canX || !canY) {
          const probeX = e.x + mx * (e.radius + 0.35);
          const probeY = e.y + my * (e.radius + 0.35);
          const blockCoord = { x: Math.floor(probeX), y: Math.floor(probeY), layer: e.layer };
          const blockTile = this.world.getTile(blockCoord);

          if (isPlayerBuiltStructure(blockTile.object) && e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            this.enemyAttackStructure(blockCoord, effDamage, e);
          } else if (!canX && !canY) {
            const sideX = -my * moveSpeed * dt * 0.7;
            const sideY = mx * moveSpeed * dt * 0.7;
            if (!this.overlapsSolid(e.x + sideX, e.y + sideY, e.radius, e.layer)) {
              e.x += sideX;
              e.y += sideY;
            }
          }
        }
      }
    }
  }

  /** 사람 둘레의 들에 동물을 채우고, 멀어진 것은 치운다. */
  private tickWildlife(dt: number): void {
    if (!this.nights) return;
    this.wildTimer -= dt;
    if (this.wildTimer > 0) return;
    this.wildTimer = WILD.SPAWN_SECONDS;
    const players = this.surfaceCrew().filter((p) => p.isAlive && p.layer === 0);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (e.wild && e.layer === 0 && !players.some((p) => Math.hypot(p.x - e.x, p.y - e.y) <= WILD.GONE)) this.enemies.splice(i, 1);
    }
    const core = this.coreCoord;
    const roll = (): number => this.nestRand(++this.wildRolls + 4211, this.day);
    for (const p of players) {
      const near = (kind: EnemyKind): number => this.enemies.filter((e) => e.kind === kind && Math.hypot(p.x - e.x, p.y - e.y) <= WILD.GONE).length;
      // 맹수는 기지를 켠 뒤부터 나온다.
      const fierce = this.enemies.filter((e) => e.wild && !e.lesson && e.kind !== 'grazer' && Math.hypot(p.x - e.x, p.y - e.y) <= WILD.GONE).length;
      const kind: WildKind | null = near('grazer') < WILD.GRAZERS && (!core || fierce >= WILD.BEASTS || roll() < 0.6) ? 'grazer'
        : core && fierce < WILD.BEASTS ? 'beast' : null;
      if (!kind) continue;
      const clear = kind === 'beast' ? WILD.BEAST_FROM_CORE : WILD.GRAZER_FROM_CORE;
      for (let tries = 0; tries < 8; tries++) {
        const angle = roll() * Math.PI * 2, r = WILD.NEAR + roll() * (WILD.FAR - WILD.NEAR);
        const x = p.x + Math.cos(angle) * r, y = p.y + Math.sin(angle) * r;
        const tile = { x: Math.floor(x), y: Math.floor(y), layer: 0 };
        if (!this.world.isInBounds(tile) || this.overlapsSolid(x, y, 0.45, 0) || this.isInBuildArea(tile)) continue;
        if (core && Math.hypot(x - core.x, y - core.y) < clear) continue;
        const local = LOCAL_BEAST[this.world.getTile(tile).biome];
        const animal = this.spawnAnimal(kind === 'beast' && local && roll() < WILD.LOCAL_CHANCE ? local : kind, x, y);
        // 따로 뽑는다. 자리를 정하는 굴림이 밀리지 않게.
        if (this.nestRand(animal.id * 31 + 977, this.day) < WILD.RARE_CHANCE) {
          animal.rare = true;
          animal.hp = animal.maxHp = Math.round(animal.maxHp * WILD.RARE_HP);
          this.emitToast(`✨ 근처에 빛나는 ${withParticle(ANIMALS[animal.kind as WildKind].name, '이', '가')} 나타났어요!`, p.id);
        }
        break;
      }
    }
  }

  /** 그 자리의 재료 레벨만큼 자란 야생 동물. */
  public spawnAnimal(kind: WildKind, x: number, y: number, lv = this.levelAt(x, y), layer = 0): EnemyEntity {
    const e = this.spawnEnemy(kind, x, y, layer, { isNestGuard: true });
    e.wild = true;
    e.lv = lv;
    e.hp = e.maxHp = Math.round(e.maxHp * WILD.HP[lv - 1]!);
    e.attackDamage = Math.round(e.attackDamage * WILD.DAMAGE[lv - 1]!);
    return e;
  }

  /** 지역 동물이 싸우는 법. 갈퀴늑대처럼 그냥 다가가 물면 false. */
  private tickHunter(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    const toward = Math.atan2(near.y - e.y, near.x - e.x);
    if (e.kind === 'rockback') {
      e.heading ??= toward;
      const turn = angleDiff(toward, e.heading), most = BALANCE.TANK_TURN_PER_SEC * dt;
      e.heading += Math.max(-most, Math.min(most, turn));
      e.facingX = Math.cos(e.heading) >= 0 ? 1 : -1;
      if (Math.abs(turn) > 0.6) return true;
      if (dist > BALANCE.TANK_ATTACK_RANGE) this.walkAnimal(e, e.heading, speed, dt);
      else if (e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
      return true;
    }
    if (e.kind === 'spitter') {
      if (e.attackTimer <= 0 && dist <= WILD.SPIT_RANGE) {
        e.attackTimer = e.attackCooldown;
        this.addSporeCloud(e, near.x, near.y, BALANCE.SPORE_FLY_SECONDS, WILD.SPIT_SECONDS, damage);
      }
      if (dist < 3.2) this.walkAnimal(e, toward + Math.PI, speed, dt);
      else if (dist > 5) this.walkAnimal(e, toward, speed, dt);
      e.facingX = near.x >= e.x ? 1 : -1;
      return true;
    }
    if (e.kind === 'magmaw') return this.tickMagmaw(e, near, dist, dt, speed, damage);
    if (e.kind === 'frosthorn') return this.tickCracker(e, near, dist, dt, speed, damage);
    if (e.kind === 'cavebear') return this.tickPounder(e, near, dist, dt, speed, damage);
    if (e.kind !== 'firemane') return false;
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    const over = e.prowlLeft <= 0;
    if (e.prowl === 'aim') {
      if (over) { e.prowl = 'dash'; e.prowlLeft = WILD.DASH_SECONDS; }
    } else if (e.prowl === 'dash') {
      const hit = dist <= BALANCE.CHARGER_ATTACK_RANGE;
      if (hit) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
      if (hit || over || !this.walkAnimal(e, e.heading!, WILD.DASH_SPEED, dt, true)) { e.prowl = 'rest'; e.prowlLeft = WILD.REST_SECONDS; }
    } else if (e.prowl === 'rest') {
      if (over) e.prowl = undefined;
    } else if (dist <= WILD.DASH_RANGE) {
      // 노린 쪽으로만 달리므로 옆으로 비키면 피한다.
      e.prowl = 'aim';
      e.prowlLeft = WILD.AIM_SECONDS;
      e.heading = toward;
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, toward, speed, dt);
    return true;
  }

  /** 용암아귀는 불기둥만, 심장지기는 불기둥·갈라지는 땅·내려찍기를 돌려 쓴다. */
  private tickMagmaw(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    if (!e.warden) return this.tickBurster(e, near, dist, dt, speed, damage);
    const was = e.prowl;
    if (!was) e.act = KEEPER_ACTS[(e.bossTurn ?? 0) % KEEPER_ACTS.length];
    const done = e.act === 'crack' ? this.tickCracker(e, near, dist, dt, speed, damage) : e.act === 'pound' ? this.tickPounder(e, near, dist, dt, speed, damage) : this.tickBurster(e, near, dist, dt, speed, damage);
    if (was === 'aim' && e.prowl === 'rest' && e.hp < e.maxHp / 2) e.prowlLeft! *= WILD.KEEPER_HURRY;
    if (was === 'rest' && !e.prowl) e.bossTurn = (e.bossTurn ?? 0) + 1;
    return done;
  }

  /** 사람들의 발밑과 그 둘레를 달궜다가 불기둥을 터뜨린다. 빨간 원에서 나오면 피한다. */
  private tickBurster(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    if (e.prowl === 'aim') {
      if (e.prowlLeft > 0) return true;
      for (const p of this.getConnectedPlayers()) if (p.isAlive && p.layer === e.layer && e.spots?.some((s) => Math.hypot(p.x - s.x, p.y - s.y) <= WILD.BURST_RADIUS + p.radius * 0.5)) this.damagePlayer(damage, p.id);
      e.prowl = 'rest';
      e.prowlLeft = WILD.BURST_REST;
      e.attackTimer = e.attackCooldown;
    } else if (e.prowl === 'rest') {
      if (e.prowlLeft <= 0) { e.prowl = undefined; e.spots = undefined; }
    } else if (dist <= WILD.BURST_RANGE) {
      const roll = (): number => this.nestRand(++this.wildRolls + 7411, this.day);
      const spots = (e.warden ? this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= 14) : [near]).map((p) => ({ x: p.x, y: p.y }));
      for (let i = 1; i < (e.warden ? WILD.KEEPER_BURSTS : WILD.BURSTS); i++) {
        const angle = roll() * Math.PI * 2, r = 1.8 + roll() * (e.warden ? 3.5 : 1.4);
        spots.push({ x: near.x + Math.cos(angle) * r, y: near.y + Math.sin(angle) * r });
      }
      e.prowl = 'aim';
      e.prowlLeft = WILD.BURST_AIM;
      e.spots = spots;
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, Math.atan2(near.y - e.y, near.x - e.x), speed, dt);
    return true;
  }

  /** 굴곰: 다가와 몸을 일으켰다가 둘레를 내려찍고 잠깐 쉰다. 일으킨 동안 물러나면 피한다. */
  private tickPounder(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    const reach = WILD.POUND_RANGE * (e.warden ? 1.35 : 1);
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    if (e.prowl === 'aim') {
      if (e.prowlLeft > 0) return true;
      for (const p of this.getConnectedPlayers()) if (p.isAlive && p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= reach + p.radius) this.damagePlayer(damage, p.id);
      e.prowl = 'rest';
      e.prowlLeft = WILD.POUND_REST;
      e.attackTimer = e.attackCooldown;
    } else if (e.prowl === 'rest') {
      if (e.prowlLeft <= 0) e.prowl = undefined;
    } else if (dist <= reach * 0.7) {
      e.prowl = 'aim';
      e.prowlLeft = WILD.REAR_SECONDS;
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, Math.atan2(near.y - e.y, near.x - e.x), speed, dt);
    return true;
  }

  /** 서리뿔: 노린 쪽으로 땅을 찍어 얼음을 한 줄로 갈라 보내고 쉰다. 옆으로 비키면 피한다. */
  private tickCracker(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    if (e.prowl === 'aim') {
      if (e.prowlLeft > 0) return true;
      const lines = crackAngles(e.heading!, !!e.warden).map((angle) => [angle, this.crackReach(e, angle)] as const);
      for (const p of this.getConnectedPlayers()) {
        if (!p.isAlive || p.layer !== e.layer) continue;
        const dx = p.x - e.x, dy = p.y - e.y;
        if (lines.some(([a, far]) => { const along = dx * Math.cos(a) + dy * Math.sin(a); return along >= -0.2 && along <= far + p.radius && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= WILD.CRACK_WIDTH + p.radius; })) this.damagePlayer(damage, p.id);
      }
      e.prowl = 'rest';
      e.prowlLeft = WILD.CRACK_REST;
      e.attackTimer = e.attackCooldown;
    } else if (e.prowl === 'rest') {
      if (e.prowlLeft <= 0) e.prowl = undefined;
    } else if (dist <= WILD.CRACK_LENGTH * 0.7) {
      e.prowl = 'aim';
      e.prowlLeft = WILD.CRACK_AIM;
      e.heading = Math.atan2(near.y - e.y, near.x - e.x);
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, Math.atan2(near.y - e.y, near.x - e.x), speed, dt);
    return true;
  }

  /** 얼음 줄기가 뻗는 길이. 바위에 막히면 거기서 끝난다. */
  public crackReach(e: Pick<EnemyEntity, 'x' | 'y' | 'layer'>, angle: number): number {
    let far = 0.5;
    while (far < WILD.CRACK_LENGTH && !this.world.isSolid({ x: Math.floor(e.x + Math.cos(angle) * far), y: Math.floor(e.y + Math.sin(angle) * far), layer: e.layer })) far += 0.25;
    return Math.min(far, WILD.CRACK_LENGTH);
  }

  /** 막히면 비스듬히 돌아간다(straight면 멈춘다). 한 걸음이라도 가면 true. */
  private walkAnimal(e: Pick<EnemyEntity, 'x' | 'y' | 'layer' | 'radius'> & { facingX?: number }, angle: number, pace: number, dt: number, straight = false): boolean {
    for (const turn of straight ? [0] : [0, 0.8, -0.8, 1.6, -1.6]) {
      const x = e.x + Math.cos(angle + turn) * pace * dt, y = e.y + Math.sin(angle + turn) * pace * dt;
      if (this.overlapsSolid(x, y, e.radius, e.layer)) continue;
      e.x = x;
      e.y = y;
      if (Math.abs(Math.cos(angle + turn)) > 0.1) e.facingX = Math.cos(angle + turn) > 0 ? 1 : -1;
      return true;
    }
    return false;
  }

  private tickAnimal(e: EnemyEntity, dt: number, speed: number, damage: number, alive: readonly PlayerState[]): void {
    e.angrySeconds = Math.max(0, (e.angrySeconds ?? 0) - dt);
    const near = alive.filter((p) => p.layer === e.layer && (!e.lesson || p.id === e.lesson))
      .reduce<PlayerState | null>((best, p) => (!best || Math.hypot(p.x - e.x, p.y - e.y) < Math.hypot(best.x - e.x, best.y - e.y) ? p : best), null);
    const dist = near ? Math.hypot(near.x - e.x, near.y - e.y) : Infinity;
    let angle: number;
    let pace = speed;
    const sight = isAnimal(e.kind) ? ANIMALS[e.kind].sight : 0;
    if (near && e.kind === 'firemane' && dist <= WILD.HEAT_RANGE) {
      const beat = this.threat.elapsedActiveTime + e.id * 0.37;
      if (Math.floor(beat) !== Math.floor(beat - dt)) this.damagePlayer(Math.round(WILD.HEAT_DAMAGE * WILD.DAMAGE[(e.lv ?? 1) - 1]!), near.id, true);
    }
    if (near && (e.lesson || e.prowl || (sight > 0 && (dist <= sight || (e.angrySeconds > 0 && dist <= 14))))) {
      if (!e.lesson && this.tickHunter(e, near, dist, dt, speed, damage)) return;
      if (dist <= BALANCE.CHARGER_ATTACK_RANGE) {
        // 연습 상대는 사람을 쓰러뜨리지 않는다.
        if (e.attackTimer <= 0 && !(e.lesson && near.hp <= near.maxHp * LESSON_FOE.SPARE_HP)) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
        return;
      }
      angle = Math.atan2(near.y - e.y, near.x - e.x);
    } else if (e.kind === 'grazer' && near && e.angrySeconds > 0) {
      angle = Math.atan2(e.y - near.y, e.x - near.x);
      pace = WILD.GRAZER_FLEE;
    } else {
      // 한가하면 잠깐 걷고 잠깐 선다.
      const beat = Math.floor((this.threat.elapsedActiveTime + e.id * 1.3) / 3);
      if ((beat + e.id) % 2) return;
      angle = this.nestRand(e.id, beat) * Math.PI * 2;
      pace = speed * 0.45;
    }
    if (e.kind === 'rockback') e.heading = angle;
    this.walkAnimal(e, angle, pace, dt);
  }

  private crownBoss(e: EnemyEntity, boss: BossKind, returns = false, name = BOSS_NAMES[boss]): void {
    const team = Math.max(1, this.surfaceCrew().length);
    e.boss = boss;
    e.bossReturns = returns;
    e.hp = e.maxHp = Math.round(e.maxHp * BOSS.HP[boss] * (returns ? BOSS.RETURN_HP : 1) * (1 + (team - 1) * BOSS.HP_PER_PLAYER));
    // 능력치는 대장 그대로이고 겉모습만 바꾼다.
    if (boss === 'storm') e.kind = 'flyer';
    if (boss === 'colossus') e.kind = 'tank';
    if (boss === 'mother') e.kind = 'spore';
    e.radius = boss === 'colossus' || boss === 'mother' ? 0.75 : 0.6;
    e.burrowed = false;
    e.bossTurn = 0;
    this.restBoss(e);
    this.emitToast(`⚠ ${withParticle(name, '이', '가')} 나타났어요! ${BOSS_HINTS[boss]}`);
  }

  /** 걷는 상태로 돌아가며 다음에 쓸 패턴을 고른다. */
  private restBoss(e: EnemyEntity): void {
    const turn = e.bossTurn ?? 0;
    e.bossTurn = turn + 1;
    e.bossPattern = bossPatternFor(e.boss!, e.hp / e.maxHp, !!e.bossReturns, turn);
    e.bossPhase = 'walk';
    e.bossTimer = { charge: BOSS.CHARGE_EVERY, queen: BOSS.QUEEN_WALK, storm: BOSS.STORM_EVERY, colossus: BOSS.COLOSSUS_EVERY }[e.bossPattern];
  }

  private tickBoss(e: EnemyEntity, dt: number, speed: number, damage: number, alive: readonly PlayerState[]): void {
    const home = e.guardAt;
    const near = alive.filter((p) => p.layer === e.layer && (!home || Math.hypot(p.x - home.x, p.y - home.y) <= HIVE.LEASH))
      .reduce<PlayerState | null>((best, p) => (Math.hypot(p.x - e.x, p.y - e.y) < (best ? Math.hypot(best.x - e.x, best.y - e.y) : 10) ? p : best), null);
    const core = home ? null : this.coreCoord;
    const tx = near ? near.x : core ? core.x + 0.5 : home?.x ?? e.x;
    const ty = near ? near.y : core ? core.y + 0.5 : home?.y ?? e.y;
    const dist = Math.hypot(tx - e.x, ty - e.y);
    const pattern = e.bossPattern ?? 'charge';
    e.bossTimer = (e.bossTimer ?? 0) - dt;

    // 걷지 않는 동안: 예고, 기술, 쉬기.
    if (e.bossPhase !== 'walk') {
      if (e.bossPhase === 'charge') { this.tickCharge(e, dt, damage, alive); return; }
      if (e.bossTimer > 0) return;
      if (e.bossPhase === 'aim') {
        if (pattern === 'storm') { this.stormGust(e, damage, alive); e.bossPhase = 'land'; e.bossTimer = BOSS.STORM_LAND; }
        else if (pattern === 'colossus') { this.colossusSlam(e, damage, alive); e.bossPhase = 'rest'; e.bossTimer = BOSS.SLAM_REST; }
        else { e.bossPhase = 'charge'; e.bossTimer = BOSS.CHARGE_DISTANCE / BOSS.CHARGE_SPEED; e.bossHit = false; }
      } else if (e.bossPhase === 'dig') this.queenEmerge(e, damage, alive);
      else this.restBoss(e);
      return;
    }

    const aim = (seconds: number): void => {
      e.bossPhase = 'aim';
      e.bossTimer = seconds;
      e.bossX = (tx - e.x) / Math.max(0.01, dist);
      e.bossY = (ty - e.y) / Math.max(0.01, dist);
      e.facingX = e.bossX >= 0 ? 1 : -1;
    };
    if (e.bossTimer <= 0 && (!home || near)) {
      if (pattern === 'charge' && dist <= BOSS.CHARGE_DISTANCE && dist > 0.1) { aim(BOSS.CHARGE_AIM); return; }
      if (pattern === 'storm' && near && dist <= BOSS.GUST_RADIUS && !this.overlapsSolid(e.x, e.y, e.radius, e.layer)) { aim(BOSS.GUST_AIM); return; }
      if (pattern === 'colossus' && dist <= BOSS.SLAM_RADIUS) { aim(BOSS.SLAM_AIM); return; }
      if (pattern === 'queen' && (home || (core && e.layer === core.layer && Math.hypot(e.x - core.x, e.y - core.y) <= 20))) {
        const spot = home ? { x: near!.x, y: near!.y } : this.queenSpot(e, alive);
        e.bossPhase = 'dig';
        e.bossTimer = BOSS.QUEEN_DIG;
        e.bossX = spot.x;
        e.bossY = spot.y;
        e.burrowed = true;
        return;
      }
    }

    let turning = false;
    if (pattern === 'colossus' && dist > 0.01) {
      const angle = Math.atan2(ty - e.y, tx - e.x);
      e.heading ??= angle;
      const turn = angleDiff(angle, e.heading);
      e.heading += Math.max(-BOSS.COLOSSUS_TURN * dt, Math.min(BOSS.COLOSSUS_TURN * dt, turn));
      e.facingX = Math.cos(e.heading) >= 0 ? 1 : -1;
      turning = Math.abs(turn) > 1;
    }
    // 걸어서 다가가 문다. 막히면 앞을 부순다.
    if (near && dist <= BALANCE.CHARGER_ATTACK_RANGE + e.radius - 0.3) {
      if (!turning && e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
      return;
    }
    if (dist <= 0.1) return;
    // 나는 패턴은 벽을 넘는다. 패턴이 바뀔 때 벽 위였으면 빠져나올 때까지 넘는다.
    const flies = pattern === 'storm' || this.overlapsSolid(e.x, e.y, e.radius, e.layer);
    const [mx, my] = near || flies ? [(tx - e.x) / dist, (ty - e.y) / dist] : this.raidHeading(e, tx, ty);
    const step = speed * dt * (pattern === 'colossus' ? BOSS.COLOSSUS_SPEED : 1);
    const canX = flies || !this.overlapsSolid(e.x + mx * step, e.y, e.radius, e.layer);
    const canY = flies || !this.overlapsSolid(e.x, e.y + my * step, e.radius, e.layer);
    if (canX) e.x += mx * step;
    if (canY) e.y += my * step;
    if (Math.abs(mx) > 0.05 && pattern !== 'colossus') e.facingX = mx > 0 ? 1 : -1;
    if ((!canX || !canY) && e.attackTimer <= 0) {
      const at = { x: Math.floor(e.x + mx * (e.radius + 0.35)), y: Math.floor(e.y + my * (e.radius + 0.35)), layer: e.layer };
      if (isPlayerBuiltStructure(this.world.getTile(at).object)) { e.attackTimer = e.attackCooldown; this.enemyAttackStructure(at, damage, e); }
    }
  }

  /** 돌풍: 둘레의 사람을 밀쳐 낸다. 구르는 순간은 버틴다. */
  private stormGust(e: EnemyEntity, damage: number, alive: readonly PlayerState[]): void {
    for (const p of alive) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (p.layer !== e.layer || p.invulnTimer > 0 || d > BOSS.GUST_RADIUS) continue;
      const dx = d > 0.01 ? (p.x - e.x) / d : 1, dy = d > 0.01 ? (p.y - e.y) / d : 0;
      for (let left = BOSS.GUST_PUSH; left > 0; left -= 0.25) {
        const x = p.x + dx * 0.25, y = p.y + dy * 0.25;
        if (this.overlapsSolid(x, y, p.radius, p.layer, false, true)) break;
        p.x = x;
        p.y = y;
      }
      p.moveEpoch++;
      this.damagePlayer(Math.round(damage * BOSS.GUST_DAMAGE), p.id);
    }
  }

  private colossusSlam(e: EnemyEntity, damage: number, alive: readonly PlayerState[]): void {
    for (const p of alive) {
      if (p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= BOSS.SLAM_RADIUS) this.damagePlayer(Math.round(damage * BOSS.SLAM_DAMAGE), p.id);
    }
    this.smashAround(e, Math.ceil(BOSS.SLAM_RADIUS), damage * BOSS.SLAM_WALL_DAMAGE);
  }

  /** 둘레의 건물을 한 번씩 친다. */
  private smashAround(e: EnemyEntity, reach: number, damage: number): void {
    const hit = new Set<string>();
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const at = this.world.anchorOf({ x: Math.floor(e.x) + dx, y: Math.floor(e.y) + dy, layer: e.layer });
      if (hit.has(tileKey(at)) || !isPlayerBuiltStructure(this.world.getTile(at).object)) continue;
      hit.add(tileKey(at));
      this.enemyAttackStructure(at, damage, e);
    }
  }

  /** 돌진: 곧게 달리며 부딪힌 사람을 치고, 벽이나 건물에 박으면 부수고 기절한다. 구르는 순간은 맞지 않는다. */
  private tickCharge(e: EnemyEntity, dt: number, damage: number, alive: readonly PlayerState[]): void {
    const dx = e.bossX ?? 0, dy = e.bossY ?? 0;
    // 한 번에 멀리 건너뛰면 벽을 지나치므로 잘게 나눠 간다.
    for (let left = BOSS.CHARGE_SPEED * dt; left > 0; left -= 0.3) {
      const step = Math.min(0.3, left);
      const ahead = { x: Math.floor(e.x + dx * (step + e.radius)), y: Math.floor(e.y + dy * (step + e.radius)), layer: e.layer };
      const built = isPlayerBuiltStructure(this.world.getTile(ahead).object);
      if (this.overlapsSolid(e.x + dx * step, e.y + dy * step, e.radius, e.layer)) {
        if (built) this.enemyAttackStructure(ahead, damage * BOSS.CHARGE_WALL_DAMAGE, e);
        e.bossPhase = 'stun';
        e.bossTimer = BOSS.STUN;
        return;
      }
      e.x += dx * step;
      e.y += dy * step;
      if (!e.bossHit) {
        for (const p of alive) {
          if (p.layer !== e.layer || Math.hypot(p.x - e.x, p.y - e.y) > BOSS.CHARGE_HIT) continue;
          if (p.invulnTimer > 0) { this.dodged(p); continue; }
          e.bossHit = true;
          this.damagePlayer(Math.round(damage * BOSS.CHARGE_DAMAGE), p.id);
        }
      }
    }
    if ((e.bossTimer ?? 0) <= 0) { e.bossPhase = 'walk'; e.bossTimer = BOSS.CHARGE_EVERY; }
  }

  /** 여왕이 솟을 자리: 기지에 있는 사람 곁, 없으면 코어 둘레의 빈 땅. */
  private queenSpot(e: EnemyEntity, alive: readonly PlayerState[]): { x: number; y: number } {
    const core = this.coreCoord!;
    const home = alive.filter((p) => p.layer === core.layer && Math.hypot(p.x - core.x, p.y - core.y) <= 14);
    const roll = (i: number): number => this.nestRand(e.id * 31 + Math.floor(this.threat.elapsedActiveTime * 10) + i, this.day);
    if (home.length) {
      const p = home[Math.floor(roll(1) * home.length)]!;
      return { x: p.x, y: p.y };
    }
    for (let i = 0; i < 12; i++) {
      const angle = roll(i * 2) * Math.PI * 2, r = 2 + roll(i * 2 + 1) * 3;
      const x = core.x + 0.5 + Math.cos(angle) * r, y = core.y + 0.5 + Math.sin(angle) * r;
      if (!this.overlapsSolid(x, y, e.radius, core.layer)) return { x, y };
    }
    return { x: e.x, y: e.y };
  }

  private queenEmerge(e: EnemyEntity, damage: number, alive: readonly PlayerState[]): void {
    e.x = e.bossX ?? e.x;
    e.y = e.bossY ?? e.y;
    e.burrowed = false;
    e.bossPhase = 'rest';
    e.bossTimer = BOSS.QUEEN_REST;
    for (const p of alive) {
      if (p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= BOSS.QUEEN_HIT) this.damagePlayer(damage, p.id);
    }
    this.smashAround(e, 1, damage);
    const brood = Math.min(BOSS.QUEEN_BROOD + this.surfaceCrew().length - 1, BOSS.QUEEN_BROOD_MAX - (e.brood ?? 0));
    for (let i = 0; i < brood; i++) {
      const angle = (i / Math.max(1, brood)) * Math.PI * 2;
      const x = e.x + Math.cos(angle) * 1.2, y = e.y + Math.sin(angle) * 1.2;
      const open = !this.overlapsSolid(x, y, BALANCE.CHARGER_RADIUS, e.layer);
      const child = this.spawnEnemy('charger', open ? x : e.x, open ? y : e.y, e.layer, { homeNestId: e.homeNestId ?? null });
      child.hp = child.maxHp = Math.max(10, Math.round(child.maxHp * 0.6));
      if (e.guardAt) Object.assign(child, { isNestGuard: true, guardAt: e.guardAt });
      else if (this.coreCoord) child.raidTarget = { ...this.coreCoord };
    }
    e.brood = (e.brood ?? 0) + Math.max(0, brood);
  }

  /** 감시탑이 하나라도 이어져 있는지. 방어 건물 틱에서 갱신한다. */
  private watching = false;
  private shielding = false;

  /** 보호막이 지금 켜져 있는지. */
  public get shieldUp(): boolean {
    return this.threat.elapsedActiveTime < (this.nights?.shield?.until ?? 0);
  }

  /** 코어 둘레가 맞으면 이어진 발생기가 잠깐 막는다. */
  private shieldBlocks(coord: TileCoord): boolean {
    const core = this.coreCoord, n = this.nights;
    if (!n || !core || coord.layer !== core.layer || Math.hypot(coord.x - core.x, coord.y - core.y) > DEFENSE.SHIELD_RADIUS) return false;
    if (this.shieldUp) return true;
    const now = this.threat.elapsedActiveTime;
    if (!this.shielding || now < (n.shield?.ready ?? 0)) return false;
    n.shield = { until: now + DEFENSE.SHIELD_SECONDS, ready: now + DEFENSE.SHIELD_SECONDS + DEFENSE.SHIELD_COOLDOWN };
    this.emitToast(`보호막이 켜졌어요! ${DEFENSE.SHIELD_SECONDS}초 동안 코어 둘레를 막아요.`);
    return true;
  }

  private tickDefenseBuildings(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (e.spikeSeconds) e.spikeSeconds = Math.max(0, e.spikeSeconds - dt);
      if (e.spikeSeconds || this.underfoot(e) !== TileObjectType.SpikeTrap) continue;
      e.spikeSeconds = DEFENSE.SPIKE_SECONDS;
      this.damageEnemy(e, DEFENSE.SPIKE_DAMAGE * (this.groundOf(e).tuned ? BUILD_FX.SPIKE : 1), 0, 0, true);
    }
    this.tickThrowers(dt);
    const time = (this.workSeconds.get('towers') ?? DEFENSE.REPAIR_SECONDS) + dt;
    if (time < DEFENSE.REPAIR_SECONDS) { this.workSeconds.set('towers', time); return; }
    this.workSeconds.set('towers', 0);
    const hubs = this.connectorHubs();
    const built = [...this.world.getModifiedTiles()];
    this.throwers = built.filter((t) => t.newTile.object === TileObjectType.StoneThrower).map((t) => ({ ...t.coord }));
    const linked = (object: TileObjectType) => built.filter((t) => t.newTile.object === object && this.isLinked(t.coord, hubs));
    this.watching = linked(TileObjectType.WatchTower).length > 0;
    this.shielding = linked(TileObjectType.ShieldTower).length > 0;
    // 새로 놓은 텃밭은 곡물부터 키운다.
    for (const t of linked(TileObjectType.Planter)) {
      const key = tileKey(t.coord);
      if (!CROPS[this.planters.get(key)?.crop ?? ItemId.None]) this.planters.set(key, { coord: { ...t.coord }, crop: ItemId.GrainSeed, progress: 0 });
    }
    const towers = linked(TileObjectType.RepairTower);
    if (!towers.length) return;
    for (const { coord, newTile } of built) {
      if (newTile.objectHp <= 0 || newTile.objectHp >= newTile.objectMaxHp || !buildingFor(newTile.object, this.buildingMod(coord)?.kind)) continue;
      if (!towers.some((t) => t.coord.layer === coord.layer && Math.hypot(t.coord.x - coord.x, t.coord.y - coord.y) <= DEFENSE.REPAIR_RADIUS)) continue;
      this.world.setTile(coord, { ...newTile, objectHp: Math.min(newTile.objectMaxHp, newTile.objectHp + DEFENSE.REPAIR_HP) });
    }
  }

  /** 투석 함정: 연결 없이 가장 뭉친 곳에 돌을 던진다. */
  private tickThrowers(dt: number): void {
    for (const at of this.throwers) {
      const key = `throw:${tileKey(at)}`, left = (this.workSeconds.get(key) ?? 0) - dt;
      this.workSeconds.set(key, Math.max(0, left));
      if (left > 0 || this.world.getTile(at).object !== TileObjectType.StoneThrower) continue;
      const x = at.x + 0.5, y = at.y + 0.5;
      const foes = this.enemies.filter((e) => e.layer === at.layer && !e.burrowed && !e.wild && Math.hypot(e.x - x, e.y - y) <= DEFENSE.THROW_RANGE);
      const crowd = (e: EnemyEntity): number => foes.reduce((sum, o) => sum + (Math.hypot(o.x - e.x, o.y - e.y) <= DEFENSE.THROW_SPLASH ? (o.kind === 'flyer' ? 0.35 : 1) : 0), 0);
      const aim = foes.sort((a, b) => crowd(b) - crowd(a))[0];
      if (!aim) continue;
      this.workSeconds.set(key, DEFENSE.THROW_SECONDS);
      this.spawnProjectile('turret', x, y, at.layer, Math.atan2(aim.y - y, aim.x - x), BALANCE.TURRET_PROJECTILE_SPEED * 0.8, DEFENSE.THROW_DAMAGE, 0, DEFENSE.THROW_RANGE + 1, '#c9b99a', at);
      const stone = this.projectiles[this.projectiles.length - 1]!;
      Object.assign(stone, { lobbed: true, splash: DEFENSE.THROW_SPLASH, flyerMult: 0.35, remainingDistance: Math.hypot(aim.x - stone.x, aim.y - stone.y) });
    }
  }

  /** 땅을 걷는 적이 밟고 있는 것. */
  private underfoot(e: EnemyEntity): TileObjectType {
    if (e.kind === 'flyer' || e.burrowed) return TileObjectType.None;
    return this.groundOf(e).object;
  }

  private groundOf(e: EnemyEntity) { return this.world.getTile({ x: Math.floor(e.x), y: Math.floor(e.y), layer: e.layer }); }

  private bogSpeed(e: EnemyEntity): number {
    return this.underfoot(e) !== TileObjectType.StickyBog ? 1 : this.groundOf(e).tuned ? BUILD_FX.BOG : DEFENSE.BOG_SPEED;
  }

  /** 곁에 이어진 감시탑이 있는 포탑은 더 멀리 쏜다. 여러 개여도 한 번만. */
  private watchedBy(coord: TileCoord): boolean {
    const r = DEFENSE.WATCH_RADIUS;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.hypot(dx, dy) > r) continue;
      const at = { x: coord.x + dx, y: coord.y + dy, layer: coord.layer };
      if (this.world.getTile(at).object === TileObjectType.WatchTower && this.isLinked(at)) return true;
    }
    return false;
  }

  /** 비행형·중장갑·포자형. 습격·둥지·배회·원정지 어디서든 같은 규칙으로 움직인다. */
  private tickSpecialEnemy(e: EnemyEntity, dt: number, speed: number, damage: number, alive: readonly PlayerState[]): void {
    const home = e.guardAt ?? (e.isNestGuard ? this.nests.find((n) => n.id === e.homeNestId) : undefined);
    const outside = (p: PlayerState): boolean => this.world.getTile(p.currentTileCoord).biome !== BiomeType.LandingPlains;
    const coreTile = this.coreCoord;
    const raidTile = e.raidTarget && this.world.getTile(e.raidTarget).object !== TileObjectType.None ? e.raidTarget : coreTile;
    const goal = home || e.nightRoamer ? null : e.kind === 'flyer' ? this.findNearestPerch(e) ?? coreTile : raidTile;
    let sight = (home ? 10 : e.kind === 'spore' || e.nightRoamer ? 8 : 4.5) * (this.hasCard('dim') ? CARD_FX.DIM_SIGHT : 1);
    let prey: PlayerState | null = null;
    for (const p of alive) {
      if (p.layer !== e.layer || (e.nightRoamer && !outside(p)) || (home && Math.hypot(p.x - home.x, p.y - home.y) > 14)) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d <= sight) { sight = d; prey = p; }
    }

    const wander = this.threat.elapsedActiveTime * 0.38 + e.id;
    const tx = prey ? prey.x : goal ? goal.x + 0.5 : home ? home.x : e.x + Math.cos(wander) * 3;
    const ty = prey ? prey.y : goal ? goal.y + 0.5 : home ? home.y : e.y + Math.sin(wander) * 3;
    const dist = Math.hypot(tx - e.x, ty - e.y);
    const [mx, my] = prey || !goal || e.kind === 'flyer' ? [tx - e.x, ty - e.y] : this.raidHeading(e, tx, ty);
    const angle = Math.atan2(my, mx);
    if (!prey && !goal && home && dist <= 2.5) return;
    if (!prey && e.nightRoamer) speed *= 0.4;
    const hit = (range: number): boolean => (!!prey || !!goal) && dist <= range;
    const strike = (amount: number): void => {
      e.attackTimer = e.attackCooldown;
      if (prey) this.damagePlayer(damage, prey.id);
      else if (goal) this.enemyAttackStructure(goal, amount, e);
    };
    if (e.kind !== 'tank' && Math.abs(tx - e.x) > 0.05) e.facingX = tx > e.x ? 1 : -1;

    if (e.kind === 'flyer') {
      // 쪼고 나서 비스듬히 물러났다가 다시 내려온다. 벽과 울타리는 넘어간다.
      const away = e.attackTimer > e.attackCooldown * 0.45;
      if (!away && hit(BALANCE.FLYER_ATTACK_RANGE)) { if (e.attackTimer <= 0) strike(damage); return; }
      const a = away ? angle + Math.PI + (e.id % 2 ? 0.7 : -0.7) : angle;
      const step = Math.min(speed * dt, away ? Infinity : dist);
      const nx = e.x + Math.cos(a) * step, ny = e.y + Math.sin(a) * step;
      if (e.nightRoamer && this.world.getTile({ x: Math.floor(nx), y: Math.floor(ny), layer: e.layer }).biome === BiomeType.LandingPlains) return;
      e.x = nx;
      e.y = ny;
      return;
    }

    if (e.kind === 'tank') {
      // 천천히 돌기 때문에 뒤로 돌아갈 틈이 있다.
      e.heading ??= angle;
      const turn = angleDiff(angle, e.heading);
      e.heading += Math.max(-BALANCE.TANK_TURN_PER_SEC * dt, Math.min(BALANCE.TANK_TURN_PER_SEC * dt, turn));
      e.facingX = Math.cos(e.heading) >= 0 ? 1 : -1;
      if (Math.abs(turn) > 0.6) return;
      if (hit(BALANCE.TANK_ATTACK_RANGE)) { if (e.attackTimer <= 0) strike(damage); return; }
      this.stepGround(e, e.heading, speed * dt, damage * BALANCE.TANK_WALL_DAMAGE_MULT);
      return;
    }

    // 자리를 지키는 나머지(돌격 벌레)는 다가가 문다.
    if (e.kind !== 'spore') {
      if (hit(BALANCE.CHARGER_ATTACK_RANGE)) { if (e.attackTimer <= 0) strike(damage); return; }
      this.stepGround(e, angle, speed * dt, damage);
      return;
    }

    if (prey) {
      if (e.attackTimer <= 0 && dist <= BALANCE.SPORE_THROW_RANGE) {
        e.attackTimer = e.attackCooldown;
        this.addSporeCloud(e, prey.x, prey.y, BALANCE.SPORE_FLY_SECONDS, BALANCE.SPORE_CLOUD_SECONDS);
      }
      if (dist < 3.5) this.stepGround(e, angle + Math.PI, speed * dt, 0);
      else if (dist > 5.5) this.stepGround(e, angle, speed * dt, damage);
      return;
    }
    if (hit(1.4)) {
      if (e.attackTimer <= 0) { strike(damage); e.attackTimer = 1.2; }
      return;
    }
    this.stepGround(e, angle, speed * dt, damage);
  }

  /** 지형(사람이 지은 것은 뺀다)에 막히는지. 습격대는 사람이 지은 것을 부수고 지나간다. */
  private terrainBlocks(x: number, y: number): boolean {
    const at = { x: Math.floor(x), y: Math.floor(y), layer: 0 };
    return this.world.isSolid(at) && !isPlayerBuiltStructure(this.world.getTile(at).object);
  }

  /** 코어까지의 걸음 수. 나무와 바위에 걸려 멈추지 않도록 습격대가 따라간다. */
  private raidField(): { core: TileCoord; at: number; x0: number; y0: number; steps: Int16Array } | null {
    const core = this.coreCoord;
    if (!core || !this.nights) return null;
    const now = this.threat.elapsedActiveTime;
    const old = this.raidFieldCache;
    if (old && old.core === core && now - old.at < 60 && now >= old.at) return old;
    const R = RAID_FIELD_RADIUS, size = R * 2 + 1;
    const x0 = core.x - R, y0 = core.y - R;
    const steps = new Int16Array(size * size).fill(-1);
    const queue = [R * size + R];
    steps[queue[0]!] = 0;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q]!, x = i % size, y = (i - x) / size;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy, n = ny * size + nx;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || steps[n] !== -1 || this.terrainBlocks(x0 + nx, y0 + ny)) continue;
        steps[n] = steps[i]! + 1;
        queue.push(n);
      }
    }
    return (this.raidFieldCache = { core, at: now, x0, y0, steps });
  }

  /** 두 점 사이를 몸이 지형에 걸리지 않고 곧장 갈 수 있는지. */
  private raidPathClear(x: number, y: number, tx: number, ty: number, radius: number): boolean {
    const dist = Math.hypot(tx - x, ty - y);
    for (let d = 0.4; d < dist; d += 0.4) {
      const px = x + ((tx - x) / dist) * d, py = y + ((ty - y) / dist) * d;
      for (const ox of [-radius, radius]) for (const oy of [-radius, radius]) if (this.terrainBlocks(px + ox, py + oy)) return false;
    }
    return true;
  }

  /** 습격대가 걸을 방향(단위 벡터). 길이 트였으면 곧장, 막혔으면 돌아가는 길을 따른다. */
  private raidHeading(e: EnemyEntity, tx: number, ty: number): [number, number] {
    const toward = (x: number, y: number): [number, number] => {
      const d = Math.max(0.01, Math.hypot(x - e.x, y - e.y));
      return [(x - e.x) / d, (y - e.y) / d];
    };
    const field = e.layer === 0 && !e.nightRoamer && !e.isNestGuard && !e.guardAt && !(e.raidTarget && this.outposts.some((o) => o.x === e.raidTarget!.x && o.y === e.raidTarget!.y)) ? this.raidField() : null;
    if (!field) return toward(tx, ty);
    const now = this.threat.elapsedActiveTime;
    let way = this.raidWaypoints.get(e);
    if (!way || now >= way.until || (!way.direct && Math.hypot(way.x - e.x, way.y - e.y) < 0.15)) {
      way = { x: tx, y: ty, direct: true, until: now + 0.4 };
      const radius = Math.min(e.radius, 0.45);
      const size = RAID_FIELD_RADIUS * 2 + 1;
      let cx = Math.floor(e.x) - field.x0, cy = Math.floor(e.y) - field.y0;
      const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= size || y >= size ? -1 : field.steps[y * size + x]!);
      if (at(cx, cy) > 0 && !this.raidPathClear(e.x, e.y, tx, ty, radius)) {
        way = { x: cx + field.x0 + 0.5, y: cy + field.y0 + 0.5, direct: false, until: now + 1.5 };
        for (let k = 0; k < 10; k++) {
          const here = at(cx, cy);
          const next = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).find(([dx, dy]) => { const n = at(cx + dx, cy + dy); return n >= 0 && n < here; });
          if (!next) break;
          cx += next[0]; cy += next[1];
          const x = cx + field.x0 + 0.5, y = cy + field.y0 + 0.5;
          if (!this.raidPathClear(e.x, e.y, x, y, radius)) break;
          way.x = x; way.y = y;
        }
      }
      this.raidWaypoints.set(e, way);
    }
    return way.direct ? toward(tx, ty) : toward(way.x, way.y);
  }

  /** 습격대가 나타날 자리. 코어까지 걸어올 수 있는 칸 중 가장 가까운 곳. */
  private raidSpawnPoint(x: number, y: number): [number, number] {
    const field = this.raidField();
    if (!field) return [x, y];
    const size = RAID_FIELD_RADIUS * 2 + 1;
    let best: [number, number] = [x, y], bestDist = Infinity;
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const tx = Math.floor(x) + dx - field.x0, ty = Math.floor(y) + dy - field.y0;
      if (tx < 0 || ty < 0 || tx >= size || ty >= size || field.steps[ty * size + tx]! <= 0) continue;
      const px = tx + field.x0 + 0.5, py = ty + field.y0 + 0.5, d = Math.hypot(px - x, py - y);
      if (d < bestDist && !this.overlapsSolid(px, py, 0.45, 0)) { bestDist = d; best = [px, py]; }
    }
    return best;
  }

  /** 땅으로 걷는다. 사람이 지은 것에 막히면 부수고, 지형에 막히면 옆으로 비켜 간다. */
  private stepGround(e: EnemyEntity, angle: number, step: number, structureDamage: number): void {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const free = (x: number, y: number): boolean => !this.overlapsSolid(x, y, e.radius, e.layer) &&
      (!e.nightRoamer || this.world.getTile({ x: Math.floor(x), y: Math.floor(y), layer: e.layer }).biome !== BiomeType.LandingPlains);
    const canX = free(e.x + dx * step, e.y);
    const canY = free(e.x, e.y + dy * step);
    if (canX) e.x += dx * step;
    if (canY && free(e.x, e.y + dy * step)) e.y += dy * step;
    if (canX && canY) return;
    const block = { x: Math.floor(e.x + dx * (e.radius + 0.35)), y: Math.floor(e.y + dy * (e.radius + 0.35)), layer: e.layer };
    if (structureDamage > 0 && isPlayerBuiltStructure(this.world.getTile(block).object)) {
      if (e.attackTimer <= 0) { e.attackTimer = Math.min(e.attackCooldown, 1.6); this.enemyAttackStructure(block, structureDamage, e); }
      return;
    }
    const side = (e.id % 2 ? 1 : -1) * step * 0.8;
    if (free(e.x - dy * side, e.y + dx * side)) { e.x -= dy * side; e.y += dx * side; }
    else if (free(e.x + dy * side, e.y - dx * side)) { e.x += dy * side; e.y -= dx * side; }
  }

  /** 비행형이 노리는 포탑과 발전 설비 중 가장 가까운 것. */
  private findNearestPerch(e: EnemyEntity): TileCoord | null {
    let best: TileCoord | null = null;
    let bestDist = Infinity;
    const consider = (c: TileCoord): void => {
      const d = Math.hypot(c.x + 0.5 - e.x, c.y + 0.5 - e.y);
      if (c.layer === e.layer && d < bestDist) { bestDist = d; best = c; }
    };
    for (const t of this.turrets.values()) consider(t.coord);
    for (const g of this.generators.values()) consider(g.coord);
    for (const c of this.solarPanels.values()) consider(c);
    for (const c of this.geothermalGenerators.values()) consider(c);
    return best;
  }

  private addSporeCloud(e: EnemyEntity, x: number, y: number, fly: number, life: number, damage?: number): void {
    if (this.sporeClouds.length >= 24) this.sporeClouds.shift();
    this.sporeClouds.push({ id: this.nextEntityId++, x, y, layer: e.layer, fromX: e.x, fromY: e.y, fly, life, ...(damage ? { damage } : {}) });
  }

  private tickSporeClouds(dt: number): void {
    for (let i = this.sporeClouds.length - 1; i >= 0; i--) {
      const c = this.sporeClouds[i]!;
      if (c.fly > 0) { c.fly = Math.max(0, c.fly - dt); continue; }
      // 산소 발생기 곁에서는 금세 걷힌다.
      c.life -= dt * (this.isInPoweredOxygenZone(c.x, c.y, c.layer) ? 5 : 1);
      if (c.life <= 0) this.sporeClouds.splice(i, 1);
    }
    this.sporeDamageTimer -= dt;
    if (this.sporeDamageTimer > 0) return;
    this.sporeDamageTimer = BALANCE.SPORE_CLOUD_TICK;
    for (const p of this.getConnectedPlayers()) {
      if (p.isAlive && p.inventory.countOf(ItemId.SporeMask) === 0 && this.isInSporeCloud(p)) this.damagePlayer(Math.max(...this.sporeCloudsOn(p).map((c) => c.damage ?? BALANCE.SPORE_CLOUD_DAMAGE)), p.id, true);
    }
  }

  private enemyAttackStructure(at: TileCoord, damage: number, by?: EnemyEntity): void {
    const coord = this.world.anchorOf(at);
    const tile = this.world.getTile(coord);
    const isWall = WALLS.has(tile.object);
    if (by && isWall && this.hasCard('thorns')) this.damageEnemy(by, CARD_FX.THORNS_DAMAGE, 0, 0, true);
    if (by && isWall && by.hp > 0 && this.hasCard('shockwall')) {
      by.shockSeconds = Math.max(by.shockSeconds ?? 0, CARD_FX.SHOCK_WALL_SECONDS);
      by.shockStun = false;
      this.damageEnemy(by, CARD_FX.SHOCK_WALL_DAMAGE, 0, 0, true);
    }
    if (isWall && this.hasCard('glass')) damage *= CARD_FX.GLASS_WALL_HURT;
    if (this.shieldBlocks(coord)) return;
    const core = this.coreState;

    // Core Emergency Shield makes the Core completely invulnerable for 10s
    if (tile.object === TileObjectType.Core && core && core.emergencyShieldActiveTimer > 0) {
      core.lastDamagedTimer = 0.4;
      for (const l of this.coreDamagedListeners) {
        l({ coord, remainingHp: core.hp, maxHp: core.maxHp, shielded: true });
      }
      return;
    }

    // Barrier Field module absorbs damage on Core and player structures within 12 tiles
    let remainingDamage = damage;
    if (core && this.coreCoord && this.hasPoweredModule('barrier') && core.barrierHp > 0 && coord.layer === this.coreCoord.layer) {
      const dist = Math.hypot(coord.x - this.coreCoord.x, coord.y - this.coreCoord.y);
      if (tile.object === TileObjectType.Core || dist <= BALANCE.BARRIER_MODULE_RADIUS) {
        const absorbed = Math.min(core.barrierHp, remainingDamage);
        core.barrierHp = Math.max(0, core.barrierHp - absorbed);
        core.barrierRegenDelayTimer = BALANCE.BARRIER_REGEN_DELAY;
        remainingDamage -= absorbed;
        if (remainingDamage <= 0) {
          return;
        }
      }
    }

    if (tile.object === TileObjectType.OutpostCore && this.nights && !this.workSeconds.has(`alarm:${this.nights.night}`)) {
      this.workSeconds.set(`alarm:${this.nights.night}`, 1);
      this.emitToast('비상 호출! 전초기지가 공격받고 있어요. 코어에서 순간이동하세요.');
    }
    if (this.nights?.started) this.nights.damaged = true;
    if (tile.object === TileObjectType.Core && core) {
      core.hp = Math.max(0, core.hp - remainingDamage);
      core.lastDamagedTimer = 1.0;
      for (const l of this.coreDamagedListeners) {
        l({ coord, remainingHp: core.hp, maxHp: core.maxHp, shielded: false });
      }
      if (core.hp <= 0 && this.nights && !this.hardcore) {
        this.coreFell = true;
      } else if (core.hp <= 0) {
        this.phase = GamePhase.GameOver;
        this.emitToast(
          this.hardcore
            ? '기지 코어가 파괴되었습니다! (하드코어 영구 종료)'
            : '기지 코어가 파괴되었습니다! (게임 오버)',
        );
      }
      return;
    }

    if (tile.object === TileObjectType.RocketPad && this.rocketState) {
      this.rocketState.hp = Math.max(0, this.rocketState.hp - remainingDamage);
      tile.objectHp = this.rocketState.hp;
      if (this.rocketState.hp <= 0) {
        const rocket = this.rocketState;
        const defending = rocket.status !== 'assembling';
        if (!defending) rocket.stage = Math.max(0, rocket.stage - 1);
        this.abortLaunch();
        Object.assign(rocket, { hp: rocket.maxHp, filling: false, paid: {} });
        tile.objectHp = rocket.maxHp;
        this.world.setTile(coord, tile);
        this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
        this.emitRocketEvent({ kind: 'regressed', stage: rocket.stage });
        this.emitToast(defending ? '⚠ 로켓이 부서졌어요! 부품은 남았어요. 정비하고 발사를 다시 시작해요.' : `⚠ 로켓이 부서졌어요! 부품이 ${rocket.stage}/5로 줄었어요.`);
      } else {
        this.world.setTile(coord, tile);
        this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
      }
      return;
    }

    tile.objectHp -= remainingDamage;
    if (tile.objectHp <= 0 && isWall && this.hasCard('double') && !this.nights!.braced?.includes(tileKey(coord))) {
      (this.nights!.braced ??= []).push(tileKey(coord));
      tile.objectHp = Math.ceil(tile.objectMaxHp / 2);
    }
    if (tile.objectHp <= 0) {
      this.destroyTileObject(coord, null);
    } else {
      this.world.setTile(coord, tile);
      this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    }
  }

  /** 적이 벽·문·포탑·채굴기를 부수면 방향을 알리고 자리를 짚어 준다. 밤마다 방향·종류별로 한 번. */
  private alertBreach(at: TileCoord, broken: TileObjectType): void {
    if (!this.nights || !this.coreCoord || at.layer !== this.coreCoord.layer) return;
    const wall = WALLS.has(broken) || broken === TileObjectType.Gate;
    const what = wall ? '벽이 뚫렸어요' : broken === TileObjectType.Turret ? '포탑이 부서졌어요' : broken === TileObjectType.AutoMiner ? '채굴기가 부서졌어요' : null;
    if (!what) return;
    const side = this.sideOf(at);
    const key = `breach:${this.nights.night}:${side}:${wall ? 'wall' : broken}`;
    if (this.workSeconds.has(key)) return;
    this.workSeconds.set(key, 1);
    this.emitToast(`⚠ ${side}쪽 ${what}!`);
    for (const l of this.pingListeners) l({ playerId: '', x: at.x + 0.5, y: at.y + 0.5, color: '#ff5a4a' });
  }

  /** 해 지기 전에 챙길 것. 1초에 한 번만 다시 센다. */
  public duskCheck(): string[] {
    const stamp = `${this.day}:${Math.floor(this.timeOfDay * 600)}`;
    if (this.duskMemo?.stamp === stamp) return this.duskMemo.lines;
    const hubs = this.connectorHubs();
    const full = this.overloadedTurrets(hubs);
    const cut = [...this.turrets.values(), ...this.miners.values(), ...this.furnaces.values(), ...this.assemblers.values()]
      .filter((m) => !this.isLinked(m.coord, hubs) || full.has(tileKey(m.coord))).length;
    const hurt = this.world.getModifiedTiles().filter(({ newTile }) => isPlayerBuiltStructure(newTile.object) && newTile.objectHp < newTile.objectMaxHp).length;
    const dry = [...this.players.values()].some((p) => (p.inventory.countOf(ItemId.Bow) || p.inventory.countOf(ItemId.BurstRifle)) && !p.inventory.countOf(ItemId.Arrow));
    const lines = [
      cut ? `멈춘 설비 ${cut}개(연결기)` : '',
      hurt ? `다친 건물 ${hurt}개(우클릭 꾹)` : '',
      dry ? '화살 없음(C에서 만들기)' : '',
    ].filter(Boolean);
    this.duskMemo = { stamp, lines };
    return lines;
  }

  /** 코어가 깨졌다. 게임은 이어지고 아침에 함선에서 다시 켜진다. */
  private loseCore(): void {
    this.coreFell = false;
    const n = this.nights!, core = this.coreState!;
    const first = !n.losses;
    n.losses = (n.losses ?? 0) + 1;
    // 코어를 잃어도 대습격은 치른 것이다. 다음 기한을 다시 센다.
    if (n.great && n.started) n.greatDue = n.night + NIGHT.GREAT_DEADLINE;
    this.news('코어가 깨졌다가 다시 켜졌어');
    this.clearRaid();
    // 발사 준비는 처음부터. 조립한 부품은 남는다.
    this.abortLaunch();
    if (first) {
      this.restoreLosses();
    } else {
      // 직접 가져온 희귀 재료는 남는다.
      for (const [id, count] of this.stock) if (!RARE_MATERIALS.has(id)) this.stock.set(id, Math.floor(count * (1 - CORE_LOSS.STOCK)));
      this.setCoreLevel(Math.max(1, core.level - 1) as 1 | 2 | 3);
      const buildings = this.world.getModifiedTiles().filter(({ coord, newTile }) => newTile.object !== TileObjectType.Chest && newTile.object !== TileObjectType.OutpostCore && newTile.object !== TileObjectType.RocketPad && !this.outpostAt(coord) && buildingFor(newTile.object, this.buildingMod(coord)?.kind));
      for (const { coord } of buildings) this.destroyTileObject(coord, null);
    }
    core.hp = core.maxHp;
    const tile = this.world.getTile(core.coord);
    if (tile.object === TileObjectType.Core) { tile.objectHp = tile.objectMaxHp; this.world.setTile(core.coord, tile); }
    this.nightLosses = [];
    Object.assign(n, { planned: false, started: false, sent: 0, remaining: 0, noise: 0, hold: 0, attacks: [], braced: [], phoenix: [], backupUsed: 0,
      great: false, forced: false, greatVotes: [], weak: CORE_LOSS.WEAK_NIGHTS, fell: true });
    if (this.timeOfDay >= 0.2) this.day += 1;
    this.timeOfDay = 0.2;
    for (const p of this.players.values()) if (p.layer <= 0) this.respawnPlayerAtCore(p, '코어가 다시 켜졌어요. 기지에서 일어났어요.');
    this.emitToast(first
      ? '코어가 깨졌지만 함선이 다시 켰어요. 부서진 건물까지 모두 되살렸어요.'
      : `코어가 깨졌어요. 창고 자원 ${CORE_LOSS.STOCK * 100}%와 코어 등급 1, 본진 건물을 잃었어요.`);
  }

  private clearRaid(): void {
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.grenades.length = 0;
    this.sporeClouds.length = 0;
    this.wokenSites.clear();
    this.activeWaveInProgress = false;
    this.raidEntries = [];
    this.threat.isWarningActive = false;
    this.threat.timeUntilNextWave = 0;
  }

  /** 그 밤에 부서진 건물을 되세우고 다친 건물을 모두 고친다. */
  private restoreLosses(): void {
    for (const { coord, object, vein, mod, size, maxHp, tuned } of this.nightLosses) {
      const tile = this.world.getTile(coord);
      if (tile.object !== TileObjectType.None || (object === TileObjectType.AutoMiner && vein === undefined)) continue;
      const key = tileKey(coord);
      this.world.setTile(coord, { ...createTileWithObject(tile.ground, tile.biome, object), size: this.sizeThatFits(coord, size, []), objectHp: maxHp, objectMaxHp: maxHp, ...(tuned ? { tuned } : {}) });
      if (mod) this.setBuildingMod(coord, { ...mod });
      if (object === TileObjectType.Chest) this.chests.set(key, new Inventory(CHEST_INVENTORY_SLOTS));
      else if (object === TileObjectType.Assembler) this.assemblers.set(key, { coord: { ...coord }, recipeId: null, progress: 0, craftSeconds: 0, outputId: ItemId.None, outputCount: 0, outputMaxStack: BALANCE.ASSEMBLER_OUTPUT_MAX, status: 'idle' });
      else if (object === TileObjectType.ResearchStation) { this.researchStations.set(key, { ...coord }); this.addPowerNodeFor(coord, 'consumer', BALANCE.POWER_RESEARCH_STATION_WATTS); }
      else if (object === TileObjectType.Furnace) this.furnaces.set(key, { coord: { ...coord }, fuel: 0, inputOre: ItemId.None, inputCount: 0, outputIngot: ItemId.None, outputCount: 0, progress: 0 });
      else if (object === TileObjectType.Turret) {
        this.turrets.set(key, { coord: { ...coord }, ammo: 0, maxAmmo: BALANCE.TURRET_MAX_AMMO, fireTimer: 0, aimAngleRad: 0, targetEnemyId: null });
        this.addPowerNodeFor(coord, 'consumer', this.turretWatts);
      } else if (object === TileObjectType.Relay) this.addPowerNodeFor(coord, 'relay', BALANCE.POWER_RELAY_WATTS);
      else if (object === TileObjectType.Gatherer) {
        this.miners.set(key, { coord: { ...coord }, vein: TileObjectType.None, progress: 0, stored: 0 });
        this.addPowerNodeFor(coord, 'consumer', MINER_WATTS);
      } else if (object === TileObjectType.AutoMiner) {
        this.miners.set(key, { coord: { ...coord }, vein: vein!, progress: 0, stored: 0, face: true });
        this.addPowerNodeFor(coord, 'consumer', MINER_WATTS);
      }
    }
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!isPlayerBuiltStructure(newTile.object) || newTile.objectHp >= newTile.objectMaxHp) continue;
      const tile = this.world.getTile(coord);
      tile.objectHp = tile.objectMaxHp;
      this.world.setTile(coord, tile);
    }
  }

  /** 준비가 끝나기 전에는 첫날의 해가 오후에서 멈춘다. */
  private holdsFirstDay(nextTime: number): boolean {
    if (!this.nights || this.timeOfDay >= FIRST_DAY.HOLD_AT || nextTime < FIRST_DAY.HOLD_AT) return false;
    return isFirstDay(this.guideFlags) || (this.hasShipBase && !this.coreCoord);
  }

  /** 이어진 채굴기가 하나라도 있는지. */
  public get minerLinked(): boolean {
    const hubs = this.connectorHubs();
    return [...this.miners.values()].some((m) => m.vein !== TileObjectType.None && this.isLinked(m.coord, hubs));
  }

  /** 누구든 창을 만들면 첫날 준비가 끝나고 해가 다시 움직인다. */
  private tickFirstDay(): void {
    if (!isFirstDay(this.guideFlags)) return;
    // 이미 밤이면(늦게 켠 월드) 배우는 시간은 끝난 것이다.
    if (this.isNight()) { this.guideFlags.add(FIRST_DAY_DONE); return; }
    const armed = this.guideFlags.has('craft:wood_spear') || [...this.players.values()].some((p) => p.layer <= 0 && FIRST_DAY.WEAPONS.some((id) => p.inventory.countOf(id) > 0));
    if (!armed) return;
    this.guideFlags.add(FIRST_DAY_DONE);
    this.emitToast('창이 생겼어요! 해가 지면 첫 밤이 와요.');
    for (const listener of this.milestoneListeners) listener();
  }

  /** 첫 밤 준비(예전 월드는 연습 습격)가 남아 있는지. */
  public get practicing(): boolean {
    return isFirstDay(this.guideFlags) || (this.guideFlags.has(PROLOGUE_START) && nextPrologueWave(this.guideFlags) !== null);
  }

  /** 대습격을 더 부를 일이 없는지. 엔진에 넣을 심장이 모자라면 5승 뒤에도 부를 수 있다. */
  public get greatRaidDone(): boolean {
    const needsHeart = !!this.rocketState && this.rocketState.stage < 2 && (this.stock.get(ItemId.BossHeart) ?? 0) < 2;
    return (this.nights?.tier ?? 0) >= MAX_TIER && !needsHeart;
  }

  /** 낮에 코어에서 대습격에 동의한다. 접속자의 과반이면 그날 밤에 온다. */
  public callGreatRaid(playerId = this.localPlayerId): boolean {
    const n = this.nights;
    const p = this.players.get(playerId);
    if (!n || !p?.isAlive || !this.coreCoord || n.great) return false;
    if (this.greatRaidDone) return false;
    if (this.practicing) {
      this.emitToast('첫 밤 준비를 먼저 마쳐 주세요.', playerId);
      return false;
    }
    if (n.started || this.isNight()) {
      this.emitToast('대습격은 낮에 부를 수 있어요.', playerId);
      return false;
    }
    const connected = this.surfaceCrew().map((other) => other.id);
    const votes = (n.greatVotes ?? []).filter((id) => connected.includes(id) && id !== playerId);
    if (!(n.greatVotes ?? []).includes(playerId)) votes.push(playerId);
    n.greatVotes = votes;
    if (votes.length * 2 <= connected.length) {
      this.emitToast(`${p.name}님이 대습격을 부르자고 해요 (${votes.length}/${Math.floor(connected.length / 2) + 1}). 코어에서 동의할 수 있어요.`);
      return true;
    }
    Object.assign(n, { great: true, greatVotes: [], planned: false });
    this.emitToast('대습격을 불렀어요! 오늘 밤 세 방향에서 몰려와요.');
    return true;
  }

  private winGreatRaid(n: NightState): void {
    const before = this.era;
    n.tier = Math.min(MAX_TIER, (n.tier ?? 0) + 1);
    this.announceEra(before);
    this.addStock(ItemId.BossHeart, 1, this.dangerLevel);
    this.addStock(ItemId.NestCrystal, 3, this.dangerLevel);
    this.emitToast('대습격 대장에게서 보스의 심장 1개와 괴수 핵 3개를 얻었어요.');
    this.emitToast('대습격을 막아 냈어요! 밤이 더 거세지고, 다음 시대가 가까워졌어요.');
  }

  private setCoreLevel(level: 1 | 2 | 3): void {
    const core = this.coreState!;
    const cfg = CORE_LEVELS[level];
    const maxHp = Math.round(cfg.maxHp * (this.nights?.fortified ? BUILD_FX.CORE : 1));
    const hpDelta = maxHp - core.maxHp;
    core.level = level;
    core.maxHp = maxHp;
    core.hp = Math.min(maxHp, core.hp + Math.max(0, hpDelta));
    this.coreBuildRadius = cfg.buildRadius;
    this.threat.coreLevel = level;
    const tile = this.world.getTile(core.coord);
    if (tile.object === TileObjectType.Core) {
      tile.objectMaxHp = maxHp;
      tile.objectHp = core.hp;
      this.world.setTile(core.coord, tile);
    }
    this.syncCorePowerNode();
  }

  public recoverFromGameOver(): boolean {
    if (this.hardcore) {
      this.emitToast('하드코어 모드에서는 복구할 수 없습니다.');
      return false;
    }
    if (!this.coreState) return false;
    this.coreState.hp = this.coreState.maxHp;
    this.coreState.pulseTimer = 0;
    this.coreState.emergencyShieldActiveTimer = 0;
    if (this.hasPoweredModule('barrier')) {
      this.coreState.barrierHp = this.coreState.barrierMaxHp;
      this.coreState.barrierRegenDelayTimer = 0;
    }
    if (this.rocketState && (this.rocketState.status === 'charging' || this.rocketState.status === 'launching')) {
      this.rocketState.status = 'assembling';
      this.rocketState.powerPaused = false;
      this.rocketState.boardedPlayerIds = [];
      this.rocketState.launchCountdown = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
    }
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.grenades.length = 0;
    this.sporeClouds.length = 0;
    this.wokenSites.clear();
    this.activeWaveInProgress = false;
    this.raidEntries = [];
    this.threat.isWarningActive = false;
    this.threat.timeUntilNextWave = 0;
    for (const nest of this.nests) { nest.signalWarning = undefined; nest.agitation = 0; }
    // 코어를 잃은 밤은 여기서 끝나고, 다음 날 같은 밤을 다시 준비한다.
    if (this.nights?.started) Object.assign(this.nights, { lost: true, attacks: [], sent: this.nights.waves });
    for (const pl of this.players.values()) {
      this.respawnPlayerAtCore(pl);
    }
    this.phase = GamePhase.ActiveDefense;
    this.emitToast('직전 안전 백업으로 복구했습니다!');
    return true;
  }

  private craftFromStock(p: PlayerState, recipe: CraftingRecipe | undefined): CraftResult {
    if (!recipe) return CraftResult.UnknownRecipe;
    if (recipe.requiredTech && !this.unlockedTechs.has(recipe.requiredTech)) return CraftResult.TechLocked;
    if (this.coreLockedRecipe(recipe)) return CraftResult.TechLocked;
    if (recipe.station && !this.nearStations(p.id).has(recipe.station)) return CraftResult.RequiresStation;
    if (recipe.ingredients.some((i) => this.teamCount(i.id, p.id) < i.count) || this.chips < (recipe.chips ?? 0)) return CraftResult.MissingIngredients;
    if (!p.inventory.canFit(recipe.outputId, recipe.outputCount)) return CraftResult.InventoryFull;
    const seconds = this.gearSeconds(recipe);
    if (seconds && (this.nights!.orders?.length ?? 0) >= ORDER_CAP) return CraftResult.QueueFull;
    const used = this.spend(p, recipe.ingredients);
    this.spendChips(recipe.chips ?? 0);
    if (seconds) {
      const at = this.nearestBench(p, recipe.station!);
      (this.nights!.orders ??= []).push({ id: recipe.id, owner: p.id, ...this.timed(seconds, 'craft', p.id), used, ...(at ? { at } : {}) });
      this.noteNearWorkshops(p.id);
    } else {
      p.inventory.addItem(recipe.outputId, recipe.outputCount);
      if (getItemDefinition(recipe.outputId).category === ItemCategory.Food) this.learnCook(p);
      else this.train(p, 'craft', getItemDefinition(recipe.outputId).maxStack > 1 ? STAT_XP.SMALL : STAT_XP.BASIC);
    }
    return CraftResult.Success;
  }

  /** 그 사람이 스탯에 쌓은 경험과 레벨(1~30). */
  public statXp(id: StatId, playerId = this.localPlayerId): number {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? 0 : this.nights?.stats?.[`${id}:${name}`] ?? 0;
  }

  public statLevel(id: StatId, playerId = this.localPlayerId): number { return statLevelOf(this.statXp(id, playerId)); }

  private levelsOf(playerId: string): number[] { return STAT_IDS.map((id) => this.statLevel(id, playerId)); }

  /** 그 사람의 스탯 트리. 읽기만 한다. */
  public treeOf(playerId = this.localPlayerId): TreeState {
    return this.nights?.trees?.[treeKey(this.players.get(playerId)?.name ?? '')] ?? NO_TREE;
  }

  /** 스탯의 큰 칸이 열렸는지. level은 1·5·…·30. */
  public hasUnlock(id: StatId, level: number, playerId = this.localPlayerId): boolean { return unlocked(this.treeOf(playerId), id, level); }

  private boostOf(id: StatId, slot: number, playerId: string): number { return boostFor(this.treeOf(playerId), id, slot); }

  /** 구르기와 기술의 대기가 줄어드는 비율. */
  private moveWait(playerId: string): number { return 1 - TREE_FX.WAIT * stepsOf(this.treeOf(playerId), 'combat', 2); }

  /** 장비·손질이나 건물을 만드는 시간의 비율. */
  public workPace(kind: 'craft' | 'build', playerId = this.localPlayerId): number {
    return 1 - (kind === 'craft' ? TREE_FX.CRAFT_TIME : TREE_FX.BUILD_TIME) * stepsOf(this.treeOf(playerId), kind, 2);
  }

  private timed(seconds: number, kind: 'craft' | 'build', playerId: string): { left: number; pace?: number } {
    const pace = this.workPace(kind, playerId);
    return pace < 1 ? { left: seconds * pace, pace } : { left: seconds };
  }

  /** 만든 물건에 남는 품질(1 + 제작 덤)과, 내구를 정하는 품질. */
  public craftQuality(playerId = this.localPlayerId): number { return Math.round((1 + this.boostOf('craft', 0, playerId)) * 100) / 100; }
  public craftLasting(playerId = this.localPlayerId): number { return 1 + this.boostOf('craft', 1, playerId); }

  /** 실제 시각(ms). 참가자 화면은 방의 시계에 맞춘다. */
  public wallNow(): number { return this.clock() + this.clockSkew; }

  public treePoints(playerId = this.localPlayerId): number { return pointsLeft(this.treeOf(playerId), this.levelsOf(playerId)); }
  /** 지금 찍을 수 있는 칸이 있는지. */
  public treeReady(playerId = this.localPlayerId): boolean {
    const tree = this.treeOf(playerId), levels = this.levelsOf(playerId);
    return !!this.nights && TREE_TABLE.some((x) => !pickBlock(tree, levels, x.n));
  }
  public treeBlock(n: number, playerId = this.localPlayerId): PickBlock | null { return pickBlock(this.treeOf(playerId), this.levelsOf(playerId), n); }

  /** 스탯 트리에서 하는 일: 찍기, 연구 물리기, 다시 찍기, 예전처럼 채우기. */
  public tryTree(act: unknown, node?: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !this.nights) return false;
    const all = (this.nights.trees ??= {}), key = treeKey(p.name), tree = all[key] ?? newTree(), now = this.wallNow(), levels = this.levelsOf(playerId);
    const n = typeof node === 'number' && Number.isInteger(node) ? node : -1;
    let done = false;
    if (act === 'pick') {
      const how = pick(tree, levels, n, now);
      done = how !== null;
      if (how === 'open') this.emitToast(`🔓 ${this.nodeText(n)}`, playerId);
    } else if (act === 'cancel') done = cancelPick(tree, n, now);
    else if (act === 'reset') done = resetTree(tree, this.jobOf(playerId), now);
    else if (act === 'fill') done = fillTree(tree, levels, now);
    if (!done) return false;
    all[key] = tree;
    this.fitHealth(p);
    return true;
  }

  private nodeText(n: number): string {
    const x = treeNode(n)!;
    return `${STATS[x.stat].name} ‘${x.name}’ 열림! ${x.desc}`;
  }

  /** 끝난 연구를 연다. 접속하지 않은 사람 것은 다시 들어왔을 때 열고 알린다. */
  private tickTrees(dt: number): void {
    if (!this.nights?.trees) return;
    this.treeTimer -= dt;
    if (this.treeTimer > 0) return;
    this.treeTimer = 1;
    const now = this.wallNow();
    for (const p of this.getConnectedPlayers()) {
      const tree = this.nights.trees[treeKey(p.name)];
      if (tree?.keep && !this.treeTold.has(p.id)) {
        this.treeTold.add(p.id);
        this.emitToast('스탯 트리가 생겼어요! 가방의 ‘스탯’에서 받은 포인트로 칸을 찍어요.', p.id);
      }
      const done = tree ? settleTree(tree, now) : [];
      if (done.length) this.emitToast(done.length > 1 ? `🔓 연구 ${done.length}개가 끝났어요: ${done.map((n) => treeNode(n)!.name).join(', ')}` : `🔓 연구 끝! ${this.nodeText(done[0]!)}`, p.id);
      this.fitHealth(p);
    }
  }

  /** 최대 체력을 트리와 레벨에 맞춘다. 늘어난 만큼은 채워 준다. */
  private fitHealth(p: PlayerState): void {
    const max = BALANCE.PLAYER_MAX_HP + TREE_FX.HP * stepsOf(this.treeOf(p.id), 'combat', 1) + PLAYER_LEVEL.HP * (this.playerLevel(p.id) - 1);
    if (p.maxHp === max) return;
    if (p.isAlive) p.hp = Math.min(max, p.hp + Math.max(0, max - p.maxHp));
    p.maxHp = max;
  }

  /** 트리 전의 저장: 그때 레벨만큼 포인트를 주고, 갖고 있던 무기는 칸이 없어도 쓰게 한다. */
  private adoptTrees(): void {
    const n = this.nights;
    if (!n || n.trees) return;
    const names = new Set([...Object.keys(n.stats ?? {}), ...Object.keys(n.jobs ?? {})].map((key) => key.slice(key.indexOf(':') + 1)));
    n.trees = Object.fromEntries([...names].map((name) => [treeKey(name), adoptTree(STAT_IDS.map((id) => statLevelOf(n.stats?.[`${id}:${name}`] ?? 0)), n.jobs?.[`job:${name}`] ?? null)]));
    this.keepOldArms();
  }

  private train(p: PlayerState, id: StatId, amount: number): void {
    if (!this.nights || amount <= 0) return;
    this.gainLevelXp(p, amount);
    const before = this.statLevel(id, p.id), xp = Math.min(STAT_XP_TOP, Math.round((this.statXp(id, p.id) + amount) * 100) / 100);
    (this.nights.stats ??= {})[`${id}:${p.name}`] = xp;
    const now = statLevelOf(xp);
    if (now <= before) return;
    const near = STATS[id].unlocks.filter((o) => o.level > before && o.level <= now && !this.hasUnlock(id, o.level, p.id)).map((o) => `‘${o.name}’`);
    this.emitToast(`${STATS[id].icon} ${STATS[id].name} ${now}! 스탯 포인트 +${pointsFor(now) - pointsFor(before)}${near.length ? ` · ${near.join(', ')} 칸의 레벨이 됐어요` : ''}`, p.id);
  }

  /** 플레이어 레벨과 그 경험. */
  public levelXp(playerId = this.localPlayerId): number { return this.nights?.levels?.[levelKey(this.players.get(playerId)?.name ?? '')] ?? 0; }
  public playerLevel(playerId = this.localPlayerId): number { return playerLevelOf(this.levelXp(playerId)); }

  private gainLevelXp(p: PlayerState, amount: number): void {
    if (!this.nights) return;
    const before = this.playerLevel(p.id);
    (this.nights.levels ??= {})[levelKey(p.name)] = Math.min(levelXpFor(PLAYER_LEVEL.TOP), Math.round((this.levelXp(p.id) + amount) * 100) / 100);
    const now = this.playerLevel(p.id);
    if (now === before) return;
    this.fitHealth(p);
    if (p.isAlive) p.hp = p.maxHp;
    this.emitToast(`⭐ 레벨 ${now}! 최대 체력이 ${p.maxHp}이 되고 체력이 가득 찼어요.`, p.id);
  }

  /** 레벨 전의 저장: 그때까지 쌓은 스탯 경험만큼 레벨을 준다. 직업으로 받은 몫은 뺀다. */
  private adoptLevels(): void {
    const n = this.nights;
    if (!n || n.levels) return;
    n.levels = {};
    for (const [key, xp] of Object.entries(n.stats ?? {})) {
      const at = key.indexOf(':'), name = key.slice(at + 1), gift = n.jobs?.[`job:${name}`] === key.slice(0, at) ? statXpFor(JOB_LEVEL) : 0;
      n.levels[levelKey(name)] = Math.min(levelXpFor(PLAYER_LEVEL.TOP), (n.levels[levelKey(name)] ?? 0) + Math.max(0, xp - gift));
    }
    for (const p of this.players.values()) this.fitHealth(p);
  }

  private trainBuild(p: PlayerState, spec: BuildingSpec): void {
    const key = razeKey(spec), razed = this.nights?.razed;
    // 철거한 것을 다시 짓는 동안에는 오르지 않는다.
    if (razed?.[key]) { razed[key]! -= 1; return; }
    this.train(p, 'build', Math.min(STAT_XP.BUILD_MAX, Math.max(STAT_XP.BUILD_MIN, spec.cost.reduce((sum, c) => sum + c.count, 0) * STAT_XP.BUILD_PER)));
  }

  private trainRepair(target: TileCoord, gained: number, playerId: string): void {
    const key = tileKey(target), own = Math.min(gained, this.selfHurt.get(key) ?? 0);
    if (own) this.selfHurt.set(key, this.selfHurt.get(key)! - own);
    const p = this.players.get(playerId);
    if (p) this.train(p, 'build', (gained - own) * STAT_XP.REPAIR);
  }

  /** 지금 배우는 것. 직업까지 골랐으면 null. */
  public lessonOf(playerId = this.localPlayerId): LessonStep | null {
    const name = this.players.get(playerId)?.name;
    if (name === undefined || !this.nights || this.jobOf(playerId)) return null;
    return lessonStep(this.nights.lessons ? this.nights.lessons[lessonKey(name)] ?? 0 : LESSON.JOB);
  }

  /** 배우기 첫 단계에서 캔 것(나무 1, 돌 2). */
  public lessonProgress(playerId = this.localPlayerId): number { return this.nights?.lessons?.[lessonKey(this.players.get(playerId)?.name ?? '')] ?? 0; }

  private setLesson(p: PlayerState, progress: number): void { (this.nights!.lessons ??= {})[lessonKey(p.name)] = progress; }

  /** 아직 아무것도 배우지 않아 훈련장으로 갈 사람인지. */
  public needsTraining(playerId = this.localPlayerId): boolean {
    return this.players.get(playerId)?.layer === 0 && this.lessonOf(playerId) === 'gather' && !this.lessonProgress(playerId);
  }

  /** 처음 온 사람을 혼자만의 훈련장으로 보낸다. 착륙 연출이 끝난 화면이 한 번 부른다. */
  public enterTraining(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.connected || !p.isAlive || !this.needsTraining(playerId)) return false;
    let layer = 1;
    while ([...this.players.values()].some((o) => o.layer === layer)) layer++;
    // 앞사람이 캔 것을 되돌려 놓는다.
    for (const { coord } of this.world.getModifiedTiles()) if (coord.layer === layer) this.world.setTile(coord, trainingTile(coord.x, coord.y));
    for (const key of this.gatherGot.keys()) if (key.endsWith(`,${layer}`)) this.gatherGot.delete(key);
    this.movePlayer(p, TRAINING.START.x + 0.5, TRAINING.START.y + 0.5, layer);
    return true;
  }

  /** 직업까지 고르면 팀이 있는 곳에 내린다. */
  private leaveTraining(p: PlayerState): void {
    const base = this.coreCoord ? offsetTile(this.coreCoord, 0, 1) : { x: 0, y: 0, layer: 0 };
    let at = base;
    search: for (let r = 0; r <= 4; r++) for (let dy = 0; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (this.overlapsSolid(base.x + dx + 0.5, base.y + dy + 0.5, p.radius, 0)) continue;
      at = { x: base.x + dx, y: base.y + dy, layer: 0 };
      break search;
    }
    this.movePlayer(p, at.x + 0.5, at.y + 0.5, 0);
    p.hp = p.maxHp;
    p.invulnTimer = Math.max(p.invulnTimer, 3);
  }

  private movePlayer(p: PlayerState, x: number, y: number, layer: number): void {
    this.closeModals(p.id);
    p.gather = null;
    Object.assign(p, { x, y, layer });
    p.moveEpoch++;
    this.world.ensureChunksAround(p.currentTileCoord, 1);
    this.revealFogAround(x, y, layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.threat.setScaling(Math.max(1, this.surfaceCrew().length), this.difficulty);
  }

  /** 배우기를 건너뛴다. 직업은 그래도 고른다. */
  public skipLesson(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), step = this.lessonOf(playerId);
    if (!p || !step || step === 'job') return false;
    this.setLesson(p, LESSON.JOB);
    return true;
  }

  private learnGather(p: PlayerState, id: ItemId): void {
    const bit = id === ItemId.Wood || id === ItemId.Twig ? LESSON.WOOD : id === ItemId.Stone || id === ItemId.Pebble ? LESSON.STONE : 0;
    if (bit && this.lessonOf(p.id) === 'gather') this.setLesson(p, this.lessonProgress(p.id) | bit);
  }

  /** 적을 하나 잡으면 다음으로 간다. 연습 상대는 다른 사람이 잡아 줘도 된다. */
  private learnFight(enemy: EnemyEntity, fighter?: PlayerState): void {
    if (enemy.kind === 'grazer') return;
    for (const p of [fighter, enemy.lesson ? this.players.get(enemy.lesson) : undefined]) if (p && this.lessonOf(p.id) === 'foe') this.setLesson(p, LESSON.JOB);
  }

  private tickLessons(dt: number): void {
    if (!this.nights?.lessons) return;
    this.lessonTimer -= dt;
    if (this.lessonTimer > 0) return;
    this.lessonTimer = LESSON_FOE.RETRY_SECONDS;
    const learning = (p?: PlayerState): p is PlayerState => !!p?.connected && p.isAlive && p.layer >= 0 && this.lessonOf(p.id) === 'foe';
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!, p = e.lesson ? this.players.get(e.lesson) : undefined;
      if (e.lesson && (!learning(p) || p.layer !== e.layer || Math.hypot(p.x - e.x, p.y - e.y) > LESSON_FOE.GONE)) this.enemies.splice(i, 1);
    }
    // 밤이나 싸움 중에는 몰려온 적 하나를 잡으면 된다.
    const busy = this.isNight() || this.enemies.some((e) => !e.isNestGuard && !e.nightRoamer);
    for (const p of this.getConnectedPlayers()) {
      if (this.lessonOf(p.id) === 'spear' && FIRST_DAY.WEAPONS.some((id) => p.inventory.countOf(id) > 0) && this.toolSlotFor(p, { tool: ToolKind.Axe }) >= 0) this.setLesson(p, LESSON.FOE);
      if (p.layer > 0 && !this.lessonOf(p.id)) this.leaveTraining(p);
      if ((!busy || p.layer > 0) && learning(p) && !this.enemies.some((e) => e.lesson === p.id)) this.sendLessonFoe(p);
    }
  }

  /** 걸어올 길이 트인 가까운 곳에 약한 놈 하나를 세운다. 자리가 없으면 다음 번에 다시 찾는다. */
  private sendLessonFoe(p: PlayerState): void {
    const start = this.nestRand(++this.wildRolls + 6101, this.day) * Math.PI * 2;
    for (let r = LESSON_FOE.FAR; r >= LESSON_FOE.NEAR; r -= 1) for (let i = 0; i < 12; i++) {
      const angle = start + (i / 12) * Math.PI * 2, dx = Math.cos(angle), dy = Math.sin(angle);
      let open = true;
      for (let d = 1; open && d <= r; d += 0.5) open = !this.overlapsSolid(p.x + dx * d, p.y + dy * d, 0.45, p.layer);
      if (!open || !this.world.isInBounds({ x: Math.floor(p.x + dx * r), y: Math.floor(p.y + dy * r), layer: p.layer })) continue;
      const foe = this.spawnEnemy('charger', p.x + dx * r, p.y + dy * r, p.layer, { isNestGuard: true });
      Object.assign(foe, { wild: true, lesson: p.id, hp: LESSON_FOE.HP, maxHp: LESSON_FOE.HP, speed: LESSON_FOE.SPEED, attackDamage: LESSON_FOE.DAMAGE });
      return;
    }
  }

  /** 고른 직업. 아직이면 null. */
  public jobOf(playerId = this.localPlayerId): StatId | null {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? null : this.nights?.jobs?.[`job:${name}`] ?? null;
  }

  /** 직업은 한 번만 고른다. 그 스탯이 15보다 낮으면 15에서 시작한다. */
  public tryChooseJob(job: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !this.nights || !isStatId(job) || this.jobOf(playerId)) return false;
    (this.nights.jobs ??= {})[`job:${p.name}`] = job;
    (this.nights.stats ??= {})[`${job}:${p.name}`] = Math.max(this.statXp(job, playerId), statXpFor(JOB_LEVEL));
    const tree = ((this.nights.trees ??= {})[treeKey(p.name)] ??= newTree());
    openJob(tree, job);
    this.fitHealth(p);
    this.emitToast(`${STATS[job].icon} 직업: ${STATS[job].name}! ${STATS[job].name} 스탯이 ${this.statLevel(job, playerId)}이고 15까지의 칸이 열렸어요.`, playerId);
    if (p.layer > 0) this.leaveTraining(p);
    return true;
  }

  /** 만드는 데 모자란 스탯. 없으면 null. */
  public craftNeed(spec: CraftedSpec, playerId = this.localPlayerId): readonly [StatId, number] | null {
    return this.nights && spec.need && !this.hasUnlock(spec.need[0], spec.need[1], playerId) ? spec.need : null;
  }

  /** 무기를 쓰는 데 모자란 스탯. 스탯 전에 만든 것과 전설 무기는 누구나 쓴다. */
  public useNeed(stack: ItemStack, playerId = this.localPlayerId): readonly [StatId, number] | null {
    const spec = stack.forge && !stack.forge.old ? craftedByItem(stack.id) : undefined;
    return spec?.kind === 'weapon' && !spec.anyone ? this.craftNeed(spec, playerId) : null;
  }

  public canProcess(spec: ProcessSpec, playerId = this.localPlayerId): boolean {
    return spec.skill === 'cook' ? this.cookLevel(playerId) >= spec.level : this.hasUnlock('craft', spec.level, playerId);
  }

  /** 요리 숙련의 경험과 단계(1~5). */
  public cookXp(playerId = this.localPlayerId): number {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? 0 : this.nights?.skills?.[`cook:${name}`] ?? 0;
  }

  public cookLevel(playerId = this.localPlayerId): number { return cookLevelOf(this.cookXp(playerId)); }

  private learnCook(p: PlayerState): void {
    if (!this.nights) return;
    const before = this.cookLevel(p.id), xp = this.cookXp(p.id) + 1, now = cookLevelOf(xp);
    (this.nights.skills ??= {})[`cook:${p.name}`] = xp;
    if (now > before) this.emitToast(`${COOK.icon} ${COOK.name} 숙련 ${now}단계! ${COOK.gains(now - 1)}`, p.id);
  }

  /** 채집 스탯만큼 캐는 간격이 줄어든다. */
  private gatherPace(p: PlayerState): number {
    return (this.petOf(p.id)?.kind === 'grazer' ? 1 - PET.GATHER : 1) * (1 - gatherCut(this.boostOf('gather', 0, p.id))) * (1 - this.wornStats(p).gather);
  }

  /** 조건 칸마다 재료와 레벨을 골라 만든다. 시간이 드는 것은 제작대에 예약된다. */
  public tryAssemble(type: unknown, mats: readonly ItemId[], levels: readonly number[] = [], playerId = this.localPlayerId, rawName: unknown = '', rawExtra?: Forge['extra']): boolean {
    const p = this.players.get(playerId), spec = findCrafted(type);
    // 네트워크에서 온 값이라 모양부터 확인한다.
    if (!p?.isAlive || !spec || !Array.isArray(mats) || mats.length !== spec.parts.length || !mats.every((id, i) => fitsPart(spec, i, id as ItemId))) return false;
    const lvs = mats.map((_, i) => clampLevel(Array.isArray(levels) ? levels[i] : 1));
    const fail = (text: string): false => { this.emitToast(text, p.id); return false; };
    const station = stationOf(spec, mats);
    if (station && !this.nearStations(p.id).has(station)) return fail(`${BENCH_NAMES[station === 'elite' ? 3 : station === 'advanced' ? 2 : 1]} 곁에서만 만들 수 있어요.`);
    const need = this.craftNeed(spec, p.id);
    if (need) return fail(`${spec.name}은(는) 스탯에서 ‘${unlockName(...need)}’ 칸을 열어야 만들 수 있어요.`);
    if ((spec.chips ?? 0) > this.chips) return fail(`고대 칩 ${spec.chips}개가 필요해요. 원정 상자나 추락 화물에서 찾아요.`);
    const extra = rawExtra && typeof rawExtra === 'object' ? { id: rawExtra.id, lv: clampLevel(rawExtra.lv) } : null;
    if (extra && (!this.hasUnlock('craft', CRAFT_FX.SLOT_AT, p.id) || !fitsExtra(spec, extra.id))) return false;
    const cost = assembleCost(spec, mats, lvs, extra && { ...extra, count: extraCost(extra.id) });
    const short = this.shortOf(cost, p.id);
    if (short) return fail(`재료 부족: ${getItemDefinition(short.id).displayName}${short.lv && short.lv > 1 ? ` Lv${short.lv}` : ''} ${short.count}개 필요`);
    const seconds = this.gearSeconds({ station, seconds: spec.seconds }), level = this.craftQuality(p.id);
    const lasting = wearsOut(spec), max = lasting ? durabilityOf(spec, { mats, lvs }, this.craftLasting(p.id)) : 0;
    const name = lasting && typeof rawName === 'string' ? Array.from(rawName.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()).slice(0, 12).join('') : '';
    const forge: Forge = { mats: [...mats], ...(lvs.some((lv) => lv > 1) ? { lvs } : {}), by: p.name, ...(name ? { name } : {}), ...(this.hasUnlock('craft', CRAFT_FX.KEEN_AT, p.id) && (lasting || spec.kind === 'arrow') ? { keen: true as const } : {}), ...(extra ? { extra } : {}), ...(lasting ? { part: { prep: 0, level, dur: max, max } } : {}), ...(spec.kind === 'food' && this.cookLevel(p.id) > 1 ? { cook: this.cookLevel(p.id) } : {}) };
    const made: ItemStack = { id: craftedItem(spec, mats), count: spec.count ?? 1, forge };
    if (seconds && (this.nights!.orders?.length ?? 0) >= ORDER_CAP) return fail(`예약은 ${ORDER_CAP}개까지예요.`);
    if (!seconds && !p.inventory.canFitStack(made)) return fail('가방에 빈칸이 필요해요.');
    const used = this.spend(p, cost);
    this.spendChips(spec.chips ?? 0);
    if (seconds) {
      const at = this.nearestBench(p, station!);
      (this.nights!.orders ??= []).push({ id: `arm:${spec.id}`, owner: p.id, ...this.timed(seconds, 'craft', p.id), used, ...(at ? { at } : {}), forge });
      this.noteNearWorkshops(p.id);
    } else {
      p.inventory.addStack({ ...made, forge: this.masterwork(p, forge) });
      if (spec.kind === 'food') this.learnCook(p);
      else this.train(p, 'craft', spec.kind === 'arrow' ? STAT_XP.SMALL : STAT_XP.BASIC);
    }
    if (spec.id === 'spear' && p.layer <= 0) this.guideFlags.add('craft:wood_spear');
    if (spec.id === 'pickaxe') this.guideFlags.add('craft:stone_pickaxe');
    this.emitToast(seconds ? `${spec.name}을(를) 만들기 시작했어요. 곁에 있으면 빨라요.` : `${spec.name} 완성!${spec.kind === 'food' ? '' : ` ${forgeText(forge)}`}`, p.id);
    this.threat.addActivity(0.5);
    return true;
  }

  /** 다 만든 순간에 걸작인지 정한다(제작 60). 예약을 취소하며 다시 굴릴 수 없게 미리 정하지 않는다. */
  private masterwork(p: PlayerState, forge: Forge): Forge {
    const part = forge.part;
    if (!part || !this.hasUnlock('craft', CRAFT_FX.MASTER_AT, p.id) || this.nestRand(++this.wildRolls + 8821, this.day) >= MASTERWORK.CHANCE) return forge;
    const max = Math.round(part.max * MASTERWORK.DUR);
    this.emitToast('★ 걸작이 나왔어요! 훨씬 세고 오래가요.', p.id);
    return { ...forge, master: true, part: { ...part, dur: max, max } };
  }

  /** 제작소에서 재료를 손질한다. n번 분량이 예약 하나로 들어가고, 그동안 다른 일을 해도 된다. */
  public tryProcess(type: unknown, from: ItemId, level: unknown, times: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), spec = findProcess(type);
    if (!this.nights || !p?.isAlive || !spec || !spec.from.includes(from) || !Number.isInteger(times)) return false;
    const n = Math.max(1, Math.min(PROCESS_MAX, times as number)), lv = clampLevel(level);
    const fail = (text: string): false => { this.emitToast(text, p.id); return false; };
    if (!this.nearStations(p.id).has('workshop')) return fail('제작소 곁에서 손질할 수 있어요.');
    if (!this.canProcess(spec, p.id)) return fail(`‘${spec.name}’는 ${processNeed(spec)} 할 수 있어요.`);
    if ((this.nights.orders?.length ?? 0) >= ORDER_CAP) return fail(`예약은 ${ORDER_CAP}개까지예요.`);
    if (this.teamCount(from, p.id, lv) < spec.cost * n) return fail(`재료 부족: ${getItemDefinition(from).displayName} ${spec.cost * n}개 필요`);
    const more = (spec.also ?? []).map((a) => ({ id: a.id, count: a.count * n })), short = this.shortOf(more, p.id);
    if (short) return fail(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`);
    const used = this.spend(p, [{ id: from, count: spec.cost * n, lv }, ...more]);
    const at = this.nearestBench(p, 'workshop');
    (this.nights.orders ??= []).push({ id: `prep:${spec.id}`, owner: p.id, ...this.timed(spec.seconds * n, 'craft', p.id), n, lv, used, ...(at ? { at } : {}) });
    this.noteNearWorkshops(p.id);
    this.threat.addActivity(0.2);
    return true;
  }

  /** 닳은 물건을 첫 칸과 끈 재료로 고친다. */
  public tryRepairWeapon(slot: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || !Number.isInteger(slot)) return false;
    const stack = p.inventory.getSlot(slot);
    const spec = craftedByItem(stack.id), part = stack.forge?.part;
    if (!spec || !part || part.dur >= part.max) return false;
    if (stationOf(spec, stack.forge!.mats) && !this.nearStations(p.id).has('workshop')) { this.emitToast('제작소 곁에서 고칠 수 있어요.', p.id); return false; }
    const cost = repairCost(spec, stack.forge!);
    if (this.shortOf(cost, p.id)) { this.emitToast('고칠 재료가 부족합니다.', p.id); return false; }
    this.spend(p, cost);
    p.inventory.setSlot(slot, { ...stack, forge: { ...stack.forge!, part: { ...part, dur: part.max } } });
    this.emitToast(`${spec.name}을(를) 고쳤어요.`, p.id);
    return true;
  }

  /** 손에 든 부품 무기가 한 번 닳는다. */
  private wearHeld(p: PlayerState, weapon: WeaponDefinition): void {
    const slot = p.selectedHotbarSlot, stack = p.inventory.getSlot(slot);
    if (stack.id === weapon.itemId) this.wearDown(p, slot, stack, '무기가 다 닳았어요. 힘이 절반이에요. 제작소에서 고치세요.');
  }

  private wearDown(p: PlayerState, slot: number, stack: ItemStack, spent: string): void {
    const part = stack.forge?.part;
    if (!part || part.dur <= 0) return;
    p.inventory.setSlot(slot, { ...stack, forge: { ...stack.forge!, part: { ...part, dur: part.dur - 1 } } });
    if (part.dur === 1) this.emitToast(`⚠ ${spent}`, p.id);
  }

  private wornStats(p: PlayerState): Required<WearStats> {
    return wornTotal(p.inventory.getSlotsSnapshot(), p.climate);
  }

  /** 코어 등급이 모자라 잠긴 제작법인가. */
  public coreLockedRecipe(recipe: { requiredCoreLevel?: number; requiredEra?: number }): boolean {
    return !!this.nights && ((recipe.requiredCoreLevel ?? 1) > (this.coreState?.level ?? 1) || (recipe.requiredEra ?? 1) > this.era);
  }

  public tryCraft(recipeId: string, playerId = this.localPlayerId): CraftResult {
    const p = this.players.get(playerId);
    if (!p) return CraftResult.UnknownRecipe;
    const recipe = this.crafting.getRecipe(recipeId);
    const result = this.craftFromStock(p, recipe);

    if (result === CraftResult.Success && recipe) {
      if (['workbench','furnace','chest'].includes(recipe.id)) this.guideFlags.add(`craft:${recipe.id}`);
      if (!this.gearSeconds(recipe)) this.emitToast(`${recipe.displayName} x${recipe.outputCount} 제작 완료!`, playerId);
      this.threat.addActivity(0.5);
    } else if (result === CraftResult.TechLocked && recipe?.requiredCoreLevel) {
      this.emitToast(`코어를 Lv.${recipe.requiredCoreLevel}로 올리면 만들 수 있어요.`, playerId);
    } else if (result === CraftResult.TechLocked && recipe?.requiredEra) {
      this.emitToast(`‘${ERA_NAMES[recipe.requiredEra - 1]}’ 시대가 되면 만들 수 있어요.`, playerId);
    } else if (result === CraftResult.TechLocked && recipe?.requiredTech) {
      const tech = getTechDefinition(recipe.requiredTech);
      this.emitToast(`연구대에서 먼저 기술을 연구해야 합니다! (${tech?.displayName ?? recipe.requiredTech})`, playerId);
    } else if (result === CraftResult.RequiresStation && recipe?.station) {
      this.emitToast(`${{ cook: '조리대', alloy: '합금로', furnace: '용광로', workshop: '제작소', advanced: '고급 제작대', elite: '첨단 제작대' }[recipe.station]} 근처에서만 만들 수 있어요.`, playerId);
    } else if (result === CraftResult.RequiresWorkbench) {
      this.emitToast('제작소 곁에서만 만들 수 있어요.', playerId);
    } else if (result === CraftResult.MissingIngredients) {
      this.emitToast('재료가 부족합니다.', playerId);
    } else if (result === CraftResult.InventoryFull) {
      this.emitToast('인벤토리 공간이 부족합니다.', playerId);
    } else if (result === CraftResult.QueueFull) {
      this.emitToast(`예약은 ${ORDER_CAP}개까지예요.`, playerId);
    }
    return result;
  }

  public tryTransferPlayerToChest(playerSlotIndex: number, playerId = this.localPlayerId): number {
    if (!Number.isInteger(playerSlotIndex)) return 0;
    const p = this.players.get(playerId);
    const chest = this.getOpenChestInventory(playerId);
    if (!p || !chest) return 0;
    return p.inventory.transferSlotTo(playerSlotIndex, chest);
  }

  public tryTransferChestToPlayer(chestSlotIndex: number, playerId = this.localPlayerId): number {
    if (!Number.isInteger(chestSlotIndex)) return 0;
    const p = this.players.get(playerId);
    const chest = this.getOpenChestInventory(playerId);
    if (!p || !chest) return 0;
    return chest.transferSlotTo(chestSlotIndex, p.inventory);
  }

  /** 가방·열린 상자 사이에서 원하는 칸으로 옮긴다. 네트워크에서 온 값이라 모양을 확인한다. */
  public tryMoveSlot(from: SlotRef, to: SlotRef, amount: MoveAmount, playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    if (!p || (amount !== 'all' && !(Number.isInteger(amount) && amount > 0))) return 0;
    const pick = (ref: SlotRef | undefined): Inventory | null =>
      !ref || !Number.isInteger(ref.index) || ref.index < 0 ? null
        : ref.box === 'bag' ? p.inventory
        : ref.box === 'chest' ? this.getOpenChestInventory(playerId) : null;
    const source = pick(from);
    const target = pick(to);
    return source && target ? source.moveTo(from.index, target, to.index, amount) : 0;
  }

  /** 설치 안내. 전력을 끈 규칙에서는 연결 조건이나 와트를 말하지 않는다. */
  private emitPlaced(playerId: string, linked: boolean, message: string): void {
    this.emitToast((linked ? message : message.split(/[.!] /)[0]!).replace(/\s*\([^()]*(W|전력|소비)[^()]*\)/g, ''), playerId);
  }

  private emitToast(message: string, targetPlayerId?: string): void {
    message = message.replace(/ (—|·) 전력 \d+%/g, '');
    for (const listener of this.toastListeners) {
      listener(message, targetPlayerId);
    }
  }

  private emitTileDamaged(event: TileDamagedEvent): void {
    for (const listener of this.tileDamagedListeners) {
      listener(event);
    }
  }
}
