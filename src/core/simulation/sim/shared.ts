import { isRich } from '../riches';
import { type BuildingSpec } from '../build';
import { HEART, LAKE, DEEP } from '../underground';
import { SURFACE_TOP, TOP_LEVEL } from '../../items/materialLevel';
import { type Difficulty } from '../../config/balance';
import { CraftingSystem } from '../../items/craftingSystem';
import { ItemId, ToolKind } from '../../items/itemTypes';
import { type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { type SkillId } from '../skills';
import { DIGGABLE } from '../mountain';
import { type WorldLayout } from '../../world/worldGenerator';
import { type PowerEvent } from '../powerSystem';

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
  readonly drops: ReadonlyArray<{ readonly id: ItemId; readonly count: number; /** 재료 레벨. */ readonly lv?: number }>;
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

export function isPlayerBuiltStructure(obj: TileObjectType): boolean {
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
    case TileObjectType.MushroomBed:
    case TileObjectType.BigGarden:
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

export function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const CHAT_MAX_LENGTH = 100;

/** 전초기지를 세울 때 밀려나는 것. */
export const NATURE: ReadonlySet<TileObjectType> = new Set([TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree, TileObjectType.StoneWall]);

/** 건물 크기가 생긴 뒤의 월드. 없으면 불러올 때 한 번 건물을 키운다. */
export const SIZED_FLAG = 'sized-buildings';

export const POWER_SOURCE_KINDS = new Set<string>(['generator', 'battery', 'relay']);

export function crateFlag(coord: TileCoord): string {
  return `crate-emptied:${coord.x},${coord.y}`;
}

/** 제작 목록이 열리는 기준이 되는 재료. */
export const RECIPE_MATERIALS: ReadonlySet<ItemId> = new Set([ItemId.GrainSeed, ItemId.Spore, ...new CraftingSystem().recipes.flatMap((r) => r.ingredients.map((i) => i.id))]);

/** 습격 길찾기를 하는 코어 주변 반경과, 밤 습격이 나타나는 가장 먼 거리. */
export const RAID_FIELD_RADIUS = 56;
export const RAID_SPAWN_MAX = 45;
export const RARE_MATERIALS: ReadonlySet<ItemId> = new Set([ItemId.NestCrystal, ItemId.BossHeart, ItemId.Crystal]);
export const ORES: ReadonlySet<ItemId> = new Set([ItemId.CopperOre, ItemId.IronOre, ItemId.RareOre, ItemId.Coal, ItemId.TinOre, ItemId.Quartz]);
/** 기지 둘레의 바위 능선(초안): 거리, 개수, 호의 절반(라디안). */
export const RIDGE = { RADIUS: 15, COUNT: 3, HALF: 0.45 } as const;
/** 제작소 곁에서 거들 때(초안). */
export const HELP = { REACH: 3.5, SPEED: 1.5 } as const;
export const LEDGER_MAX = 80;
/** 참가자의 입력과 위치가 늦게 닿는 만큼 봐주는 시간(초). */
export const CLAIM_LAG = 0.3;
/** 아슬아슬 구르기 보상(초안): 다음 공격 배수, 남는 시간, 구르기 대기 배수. */
export const DODGE = { DAMAGE: 1.8, SECONDS: 3, COOLDOWN: 0.4 } as const;

/** 벽은 업그레이드하면 종류가 바뀌므로 하나로 센다. */
export const TRAPS: ReadonlySet<TileObjectType> = new Set([TileObjectType.SpikeTrap, TileObjectType.StickyBog]);
export const razeKey = (spec: BuildingSpec): string => (WALLS.has(spec.object) && spec.object !== TileObjectType.GreatWall ? 'wall' : spec.id);
export const WALLS: ReadonlySet<TileObjectType> = new Set([TileObjectType.WoodWall, TileObjectType.StoneWallBuilt, TileObjectType.ReinforcedWall, TileObjectType.SteelWall, TileObjectType.GreatWall, TileObjectType.GlassWall]);

/** 코어 등급이 올라야 짓는 포탑. */

export const RETIRED_MODULES: ReadonlySet<TileObjectType> = new Set([TileObjectType.HangarFrame, TileObjectType.DroneHangar,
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
export const DEN_SOFT: ReadonlySet<TileObjectType> = new Set([TileObjectType.StoneWall, TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree]);

/** '굴로', '심장으로'. */
export const toward = (name: string): string => (/[장층]$/.test(name) ? '으로' : '로');
/** 그 층에서 나는 재료의 가장 높은 레벨. */
export const layerTop = (layer: number): number => (layer <= HEART.LAYER ? TOP_LEVEL : layer <= LAKE.LAYER ? SURFACE_TOP + 4 : layer <= DEEP.LAYER ? SURFACE_TOP + 2 : SURFACE_TOP);

export const TOOL_SPENT = '도구가 다 닳았어요. 힘이 절반이고 Lv1 재료만 나와요. C의 ‘골라 만들기’에서 고치세요.';
/** 도구가 그것을 캐는 힘. 도끼는 나무, 곡괭이는 돌, 삽은 풀에 맞는다. */
export function digPower(object: TileObjectType, basePower: number, toolKind: ToolKind): number {
  const wood = object === TileObjectType.AlienTree || object === TileObjectType.GlowTree || object === TileObjectType.CrystalTree
    || object === TileObjectType.AlienGrass || object === TileObjectType.WoodWall;
  const stone = DIGGABLE.has(object) || isRich(object) || object === TileObjectType.CopperOreWall || object === TileObjectType.IronOreWall || object === TileObjectType.RareOreWall
    || object === TileObjectType.QuartzWall || object === TileObjectType.GlassWall || object === TileObjectType.StoneWallBuilt || object === TileObjectType.ReinforcedWall || object === TileObjectType.SteelWall || object === TileObjectType.BlackIronWall || object === TileObjectType.FrostIronWall || object === TileObjectType.HeartStoneWall || object === TileObjectType.GreatWall;
  if (toolKind === ToolKind.Axe) return wood ? Math.round(basePower * 1.5) : Math.max(8, Math.round(basePower * 0.5));
  if (toolKind === ToolKind.Pickaxe) return stone ? basePower : Math.max(10, Math.round(basePower * 0.5));
  if (toolKind === ToolKind.Shovel && object === TileObjectType.AlienGrass) return Math.round(basePower * 1.5);
  return basePower;
}
