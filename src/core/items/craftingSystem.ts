import { isToolGear } from '../simulation/tools';
import type { RegionId } from '../simulation/outposts';
import { ItemCategory, getItemDefinition } from './itemTypes';
import { isParkedItem } from './parked';
import { Inventory } from './inventory';
import { ItemId } from './itemTypes';
import type { TechId } from './researchCatalog';

export interface RecipeIngredient {
  readonly id: ItemId;
  readonly count: number;
}

export interface CraftingRecipe {
  readonly id: string;
  readonly displayName: string;
  readonly outputId: ItemId;
  readonly outputCount: number;
  readonly requiresWorkbench: boolean;
  /** 작업대 말고 따로 필요한 설비. 곁에 있어야 만든다. */
  readonly station?: CraftStation;
  readonly requiredTech?: TechId;
  /** 밤 규칙에서 이 코어 등급부터 만든다. */
  readonly requiredCoreLevel?: number;
  /** 이 시대가 되어야 만들 수 있다. */
  readonly requiredEra?: number;
  /** 함께 드는 고대 칩 수. 팀이 찾은 것에서 쓴다. */
  readonly chips?: number;
  readonly ingredients: readonly RecipeIngredient[];
}

export type CraftStation = 'cook' | 'alloy' | 'furnace' | 'workshop' | 'advanced' | 'elite';

/** 제작대에서 장비 하나를 만드는 데 걸리는 초(초안). 여기 없는 것은 손으로 바로 만든다. */
export const GEAR_SECONDS: Partial<Record<CraftStation, number>> = { workshop: 5, advanced: 8, elite: 10 };

export enum CraftResult {
  Success = 0,
  UnknownRecipe = 1,
  RequiresWorkbench = 2,
  MissingIngredients = 3,
  InventoryFull = 4,
  TechLocked = 5,
  RequiresStation = 6,
  QueueFull = 7,
}

const DEFAULT_RECIPES: readonly CraftingRecipe[] = [
  {
    id: 'planter',
    displayName: '텃밭',
    outputId: ItemId.PlanterItem,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 8 },
      { id: ItemId.Stone, count: 4 },
    ],
  },
  {
    id: 'miner_pie', displayName: '광부의 파이', outputId: ItemId.MinerPie, outputCount: 1,
    requiresWorkbench: false, station: 'cook',
    ingredients: [{ id: ItemId.Grain, count: 3 }, { id: ItemId.Mushroom, count: 1 }],
  },
  {
    id: 'lunchbox', displayName: '개척자 도시락', outputId: ItemId.Lunchbox, outputCount: 1,
    requiresWorkbench: false, station: 'cook',
    ingredients: [{ id: ItemId.Grain, count: 2 }, { id: ItemId.Berry, count: 2 }],
  },
  {
    id: 'heal_soup', displayName: '회복 수프', outputId: ItemId.HealSoup, outputCount: 1,
    requiresWorkbench: false, station: 'cook',
    ingredients: [{ id: ItemId.Mushroom, count: 2 }, { id: ItemId.Fiber, count: 2 }],
  },
  {
    id: 'hearty_pot', displayName: '든든 냄비', outputId: ItemId.PotItem, outputCount: 1,
    requiresWorkbench: false, station: 'cook',
    ingredients: [{ id: ItemId.Grain, count: 4 }, { id: ItemId.Mushroom, count: 2 }],
  },
  {
    id: 'alloy_furnace', displayName: '합금로', outputId: ItemId.AlloyFurnaceItem, outputCount: 1,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.Stone, count: 20 }, { id: ItemId.IronIngot, count: 6 }],
  },
  {
    id: 'bronze', displayName: '청동 합금 (석탄 연료)', outputId: ItemId.Bronze, outputCount: 1,
    requiresWorkbench: false, station: 'alloy',
    ingredients: [{ id: ItemId.CopperOre, count: 3 }, { id: ItemId.TinOre, count: 1 }, { id: ItemId.Coal, count: 1 }],
  },
  {
    id: 'steel_plate', displayName: '강철판', outputId: ItemId.SteelPlate, outputCount: 1,
    requiresWorkbench: false, station: 'alloy',
    ingredients: [{ id: ItemId.IronIngot, count: 2 }, { id: ItemId.Coal, count: 1 }],
  },
  {
    id: 'glass', displayName: '유리', outputId: ItemId.Glass, outputCount: 1,
    requiresWorkbench: false, station: 'furnace',
    ingredients: [{ id: ItemId.Quartz, count: 3 }, { id: ItemId.Coal, count: 1 }],
  },
  {
    id: 'auto_miner', displayName: '자동 채굴기 (20W)', outputId: ItemId.MinerItem, outputCount: 1,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.Bronze, count: 4 }, { id: ItemId.MechanicalPart, count: 2 }],
  },
  {
    id: 'pipe', displayName: '파이프', outputId: ItemId.PipeItem, outputCount: 4,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.CopperOre, count: 1 }],
  },
  {
    id: 'glass_wall', displayName: '유리창 벽', outputId: ItemId.GlassWallItem, outputCount: 2,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.Glass, count: 1 }, { id: ItemId.Stone, count: 2 }],
  },
  {
    id: 'bronze_pickaxe', displayName: '청동 곡괭이', outputId: ItemId.BronzePickaxe, outputCount: 1,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.Bronze, count: 3 }, { id: ItemId.Wood, count: 2 }],
  },
  {
    id: 'miner_helmet', displayName: '광부 헬멧', outputId: ItemId.MinerHelmet, outputCount: 1,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.SteelPlate, count: 1 }, { id: ItemId.Glass, count: 1 }],
  },
  {
    id: 'bread',
    displayName: '곡물빵',
    outputId: ItemId.Bread,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.Grain, count: 2 }],
  },
  {
    id: 'stew',
    displayName: '버섯 스튜',
    outputId: ItemId.Stew,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.Mushroom, count: 1 },
      { id: ItemId.Grain, count: 1 },
    ],
  },
  // 0단계: 맨손 제작 (도구 4종 + 초반 무기 창 + 횃불 + 기초 건축)
  {
    id: 'stone_pickaxe',
    displayName: '돌 곡괭이',
    outputId: ItemId.StonePickaxe,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 3 },
      { id: ItemId.Fiber, count: 2 },
    ],
  },
  {
    id: 'stone_axe',
    displayName: '돌 도끼',
    outputId: ItemId.StoneAxe,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 3 },
      { id: ItemId.Fiber, count: 2 },
    ],
  },
  {
    id: 'stone_shovel',
    displayName: '돌 삽',
    outputId: ItemId.StoneShovel,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 2 },
      { id: ItemId.Stone, count: 2 },
      { id: ItemId.Fiber, count: 1 },
    ],
  },
  {
    id: 'stone_wrench',
    displayName: '돌 렌치',
    outputId: ItemId.StoneWrench,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 2 },
      { id: ItemId.Stone, count: 3 },
      { id: ItemId.Fiber, count: 1 },
    ],
  },
  {
    id: 'wood_spear',
    displayName: '목재/돌 창',
    outputId: ItemId.WoodSpear,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 4 },
      { id: ItemId.Stone, count: 2 },
      { id: ItemId.Fiber, count: 2 },
    ],
  },
  // 공방의 개인 장비 3단계. 값은 초안.
  {
    id: 'bolt_rifle', displayName: '볼트 소총', outputId: ItemId.BoltRifle, outputCount: 1,
    requiresWorkbench: true, station: 'workshop', requiredCoreLevel: 2,
    ingredients: [{ id: ItemId.Wood, count: 20 }, { id: ItemId.IronOre, count: 20 }],
  },
  {
    id: 'iron_sword', displayName: '전투검', outputId: ItemId.IronSword, outputCount: 1,
    requiresWorkbench: true, station: 'advanced', requiredEra: 2,
    ingredients: [{ id: ItemId.WoodSpear, count: 1 }, { id: ItemId.IronIngot, count: 10 }, { id: ItemId.NestCrystal, count: 1 }],
  },
  {
    id: 'shotgun', displayName: '산탄총', outputId: ItemId.Shotgun, outputCount: 1,
    requiresWorkbench: true, station: 'advanced', requiredEra: 2,
    ingredients: [{ id: ItemId.BoltRifle, count: 1 }, { id: ItemId.IronIngot, count: 15 }, { id: ItemId.NestCrystal, count: 1 }],
  },
  {
    id: 'great_sword', displayName: '핵 대검', outputId: ItemId.GreatSword, outputCount: 1,
    requiresWorkbench: true, station: 'elite', requiredEra: 4,
    ingredients: [{ id: ItemId.IronSword, count: 1 }, { id: ItemId.AlloyPlate, count: 5 }, { id: ItemId.BossHeart, count: 1 }],
  },
  {
    id: 'pierce_rifle', displayName: '관통총', outputId: ItemId.PierceRifle, outputCount: 1,
    requiresWorkbench: true, station: 'elite', requiredEra: 4,
    ingredients: [{ id: ItemId.Shotgun, count: 1 }, { id: ItemId.AlloyPlate, count: 5 }, { id: ItemId.MechanicalPart, count: 5 }, { id: ItemId.BossHeart, count: 1 }],
  },
  {
    id: 'iron_armor', displayName: '철 갑옷', outputId: ItemId.IronArmor, outputCount: 1,
    requiresWorkbench: true, station: 'advanced', requiredEra: 2,
    ingredients: [{ id: ItemId.IronIngot, count: 15 }, { id: ItemId.NestCrystal, count: 1 }],
  },
  {
    id: 'core_armor', displayName: '핵 갑옷', outputId: ItemId.CoreArmor, outputCount: 1,
    requiresWorkbench: true, station: 'elite', requiredEra: 4,
    ingredients: [{ id: ItemId.IronArmor, count: 1 }, { id: ItemId.AlloyPlate, count: 8 }, { id: ItemId.BossHeart, count: 1 }],
  },
  {
    id: 'backpack', displayName: '원정 배낭', outputId: ItemId.Backpack, outputCount: 1,
    requiresWorkbench: true, station: 'advanced', requiredEra: 2, chips: 1,
    ingredients: [{ id: ItemId.Wood, count: 60 }, { id: ItemId.IronIngot, count: 8 }],
  },
  {
    id: 'detector', displayName: '탐지기', outputId: ItemId.Detector, outputCount: 1,
    requiresWorkbench: true, station: 'advanced', requiredEra: 2, chips: 1,
    ingredients: [{ id: ItemId.IronIngot, count: 10 }, { id: ItemId.Glass, count: 4 }],
  },
  {
    id: 'signal_beacon', displayName: '귀환 신호기', outputId: ItemId.SignalBeacon, outputCount: 1,
    requiresWorkbench: true, station: 'elite', requiredEra: 4, chips: 2,
    ingredients: [{ id: ItemId.Wood, count: 60 }, { id: ItemId.MechanicalPart, count: 8 }],
  },
  {
    id: 'rocket_boots', displayName: '제트 부츠', outputId: ItemId.RocketBoots, outputCount: 1,
    requiresWorkbench: true, station: 'elite', requiredEra: 4, chips: 2,
    ingredients: [{ id: ItemId.MechanicalPart, count: 6 }, { id: ItemId.AlloyPlate, count: 4 }],
  },
  {
    id: 'torch',
    displayName: '횃불',
    outputId: ItemId.TorchItem,
    outputCount: 3,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 1 },
      { id: ItemId.Fiber, count: 1 },
    ],
  },
  {
    id: 'wood_wall',
    displayName: '나무 벽',
    outputId: ItemId.WoodWallItem,
    outputCount: 2,
    requiresWorkbench: false,
    ingredients: [{ id: ItemId.Wood, count: 2 }],
  },
  {
    id: 'stone_wall',
    displayName: '돌 벽',
    outputId: ItemId.StoneWallItem,
    outputCount: 2,
    requiresWorkbench: false,
    ingredients: [{ id: ItemId.Stone, count: 2 }],
  },
  {
    id: 'workbench',
    displayName: '작업대',
    outputId: ItemId.WorkbenchItem,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [
      { id: ItemId.Wood, count: 4 },
      { id: ItemId.Stone, count: 2 },
    ],
  },
  {
    id: 'chest',
    displayName: '보관·보급 상자',
    outputId: ItemId.ChestItem,
    outputCount: 1,
    requiresWorkbench: false,
    ingredients: [{ id: ItemId.Wood, count: 5 }],
  },

  // 1단계: 기본 작업대 필요 레시피 (v0.5 §4-5)
  {
    id: 'furnace',
    displayName: '용광로',
    outputId: ItemId.FurnaceItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.Stone, count: 10 },
      { id: ItemId.Wood, count: 4 },
    ],
  },
  {
    id: 'copper_pickaxe',
    displayName: '크리스탈 곡괭이',
    outputId: ItemId.CopperPickaxe,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 3 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'copper_axe',
    displayName: '크리스탈 도끼',
    outputId: ItemId.CopperAxe,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 3 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'copper_wrench',
    displayName: '크리스탈 렌치',
    outputId: ItemId.CopperWrench,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 3 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'frag_grenade',
    displayName: '파편 수류탄',
    outputId: ItemId.FragGrenade,
    outputCount: 2,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 2 },
      { id: ItemId.Stone, count: 2 },
    ],
  },
  {
    id: 'turret',
    displayName: '화살 포탑',
    outputId: ItemId.TurretItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 6 },
      { id: ItemId.Stone, count: 5 },
      { id: ItemId.Wood, count: 3 },
    ],
  },
  {
    id: 'relay',
    displayName: '연결기',
    outputId: ItemId.RelayItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 3 },
      { id: ItemId.Stone, count: 2 },
    ],
  },
  {
    id: 'generator',
    displayName: '연료 발전기',
    outputId: ItemId.GeneratorItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 5 },
      { id: ItemId.Stone, count: 6 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'battery',
    displayName: '배터리',
    outputId: ItemId.BatteryItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 6 },
      { id: ItemId.IronIngot, count: 3 },
    ],
  },
  {
    id: 'iron_pickaxe',
    displayName: '철 곡괭이',
    outputId: ItemId.IronPickaxe,
    outputCount: 1,
    requiresWorkbench: true, station: 'workshop',
    ingredients: [{ id: ItemId.IronOre, count: 10 }, { id: ItemId.Wood, count: 10 }],
  },
  {
    id: 'stone_wall_bulk',
    displayName: '돌 벽 묶음',
    outputId: ItemId.StoneWallItem,
    outputCount: 5,
    requiresWorkbench: true,
    ingredients: [{ id: ItemId.Stone, count: 4 }],
  },
  // Stage 4c: 퓨즈, 태양광 패널, 산소 장비 (v0.5 §4-5, §8-1)
  {
    id: 'fuse',
    displayName: '퓨즈',
    outputId: ItemId.FuseItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 2 },
      { id: ItemId.Stone, count: 2 },
    ],
  },
  {
    id: 'solar_panel',
    displayName: '태양광 패널',
    outputId: ItemId.SolarPanelItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 4 },
      { id: ItemId.CopperOre, count: 4 },
      { id: ItemId.Stone, count: 4 },
    ],
  },
  {
    id: 'oxygen_tank',
    displayName: '산소 탱크',
    outputId: ItemId.OxygenTank,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 4 },
      { id: ItemId.CopperOre, count: 3 },
    ],
  },
  {
    id: 'oxygen_generator',
    displayName: '산소 발생기',
    outputId: ItemId.OxygenGeneratorItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 6 },
      { id: ItemId.CopperOre, count: 4 },
      { id: ItemId.Stone, count: 4 },
    ],
  },
  // Stage 5: 지열 발전기 & 코어 모듈 3종 (v0.6 §4-5, §5-2, §8-1)
  {
    id: 'geothermal_generator',
    displayName: '지열 발전기',
    outputId: ItemId.GeothermalGeneratorItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 12 },
      { id: ItemId.CopperOre, count: 8 },
      { id: ItemId.RareIngot, count: 4 },
    ],
  },
  {
    id: 'scanner_module',
    displayName: '스캐너 모듈',
    outputId: ItemId.ScannerModuleItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 10 },
      { id: ItemId.CopperOre, count: 8 },
      { id: ItemId.NestCrystal, count: 2 },
    ],
  },
  {
    id: 'barrier_module',
    displayName: '방벽 필드 모듈',
    outputId: ItemId.BarrierModuleItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 12 },
      { id: ItemId.CopperOre, count: 8 },
      { id: ItemId.NestCrystal, count: 3 },
    ],
  },
  {
    id: 'repair_drone_module',
    displayName: '수리 드론 모듈',
    outputId: ItemId.RepairDroneModuleItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 12 },
      { id: ItemId.CopperOre, count: 6 },
      { id: ItemId.NestCrystal, count: 2 },
    ],
  },
  // Stage 6: Escape Rocket (v0.6 §6-1)
  {
    id: 'mechanical_part',
    displayName: '기계 부품',
    outputId: ItemId.MechanicalPart,
    outputCount: 2,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 1 },
      { id: ItemId.IronIngot, count: 1 },
    ],
  },
  {
    id: 'rocket_pad',
    displayName: '탈출 로켓',
    outputId: ItemId.RocketPadItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 30 },
      { id: ItemId.Stone, count: 40 },
      { id: ItemId.MechanicalPart, count: 10 },
    ],
  },
  // Stage 7: Workbench basics (no tech lock)
  {
    id: 'copper_shovel',
    displayName: '크리스탈 삽',
    outputId: ItemId.CopperShovel,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 3 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'assembler',
    displayName: '조립기',
    outputId: ItemId.AssemblerItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 10 },
      { id: ItemId.IronIngot, count: 4 },
      { id: ItemId.Stone, count: 8 },
    ],
  },
  {
    id: 'research_station',
    displayName: '연구소',
    outputId: ItemId.ResearchStationItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperOre, count: 8 },
      { id: ItemId.Wood, count: 6 },
      { id: ItemId.Stone, count: 6 },
    ],
  },
  // Stage 7: Tech-gated (Research Station) Workbench recipes
  {
    id: 'shock_mine',
    displayName: '충격 지뢰',
    outputId: ItemId.ShockMine,
    outputCount: 2,
    requiresWorkbench: true, station: 'workshop', requiredCoreLevel: 2,
    ingredients: [
      { id: ItemId.Stone, count: 10 },
      { id: ItemId.CopperOre, count: 5 },
    ],
  },
  {
    id: 'reinforced_wall',
    displayName: '강화 벽',
    outputId: ItemId.ReinforcedWallItem,
    outputCount: 2,
    requiresWorkbench: true,
    requiredTech: 'fortified_defense',
    ingredients: [
      { id: ItemId.IronIngot, count: 3 },
      { id: ItemId.Stone, count: 4 },
    ],
  },
  {
    id: 'vibration_sensor',
    displayName: '진동 센서',
    outputId: ItemId.VibrationSensorItem,
    outputCount: 1,
    requiresWorkbench: true,
    requiredTech: 'fortified_defense',
    ingredients: [
      { id: ItemId.CopperOre, count: 4 },
      { id: ItemId.MechanicalPart, count: 2 },
    ],
  },
  {
    id: 'decoy_beacon',
    displayName: '미끼 설비',
    outputId: ItemId.DecoyBeaconItem,
    outputCount: 1,
    requiresWorkbench: true,
    requiredTech: 'fortified_defense',
    ingredients: [
      { id: ItemId.CopperOre, count: 6 },
      { id: ItemId.GlowWood, count: 4 },
      { id: ItemId.MechanicalPart, count: 2 },
    ],
  },
  {
    id: 'power_switch', displayName: '전력 스위치', outputId: ItemId.PowerSwitchItem, outputCount: 1, requiresWorkbench: true,
    ingredients: [{ id: ItemId.CopperOre, count: 2 }, { id: ItemId.Wood, count: 2 }],
  },
  {
    id: 'electric_fence', displayName: '전기 울타리', outputId: ItemId.ElectricFenceItem, outputCount: 1, requiresWorkbench: true, requiredTech: 'fortified_defense',
    ingredients: [{ id: ItemId.CopperOre, count: 2 }, { id: ItemId.IronIngot, count: 2 }, { id: ItemId.MechanicalPart, count: 1 }],
  },
  {
    id: 'discharge_coil', displayName: '방전 코일 (25W · 아군 피해)', outputId: ItemId.DischargeCoilItem, outputCount: 1, requiresWorkbench: true, requiredTech: 'fortified_defense',
    ingredients: [{ id: ItemId.CopperOre, count: 4 }, { id: ItemId.IronIngot, count: 6 }, { id: ItemId.MechanicalPart, count: 3 }],
  },
  {
    id: 'electric_lamp',
    displayName: '전기 조명',
    outputId: ItemId.ElectricLampItem,
    outputCount: 2,
    requiresWorkbench: true,
    requiredTech: 'industrial_tools',
    ingredients: [
      { id: ItemId.CopperOre, count: 3 },
      { id: ItemId.GlowWood, count: 1 },
    ],
  },
  {
    id: 'iron_axe',
    displayName: '철 도끼',
    outputId: ItemId.IronAxe,
    outputCount: 1,
    requiresWorkbench: true, station: 'workshop',
    ingredients: [{ id: ItemId.IronOre, count: 10 }, { id: ItemId.Wood, count: 10 }],
  },
  {
    id: 'iron_shovel',
    displayName: '철 삽',
    outputId: ItemId.IronShovel,
    outputCount: 1,
    requiresWorkbench: true, station: 'workshop',
    ingredients: [{ id: ItemId.IronOre, count: 8 }, { id: ItemId.Wood, count: 8 }],
  },
  {
    id: 'iron_wrench',
    displayName: '철 렌치',
    outputId: ItemId.IronWrench,
    outputCount: 1,
    requiresWorkbench: true, station: 'workshop',
    ingredients: [{ id: ItemId.IronOre, count: 10 }, { id: ItemId.Wood, count: 5 }],
  },
];

export interface RocketStageSpec {
  readonly stage: 1 | 2 | 3 | 4 | 5;
  readonly displayName: string;
  readonly ingredients: readonly RecipeIngredient[];
  /** 이 부품을 조립하려면 전초기지가 있어야 하는 지역. */
  readonly regions: readonly RegionId[];
}

/** 개편 6단계: 탈출 로켓의 부품 다섯. 창고 자원이 천천히 흘러 들어간다. 값은 초안이다. */
export const ROCKET_STAGE_SPECS: readonly RocketStageSpec[] = [
  { stage: 1, displayName: '동체', regions: ['volcano'], ingredients: [
    { id: ItemId.IronIngot, count: 600 }, { id: ItemId.Stone, count: 800 }, { id: ItemId.MechanicalPart, count: 100 } ] },
  { stage: 2, displayName: '엔진', regions: ['swamp'], ingredients: [
    { id: ItemId.RareIngot, count: 200 }, { id: ItemId.IronIngot, count: 400 }, { id: ItemId.MechanicalPart, count: 150 }, { id: ItemId.BossHeart, count: 2 } ] },
  { stage: 3, displayName: '연료', regions: ['canyon', 'swamp'], ingredients: [
    { id: ItemId.Glass, count: 300 }, { id: ItemId.RareIngot, count: 150 }, { id: ItemId.CopperOre, count: 500 }, { id: ItemId.Crystal, count: 3 } ] },
  { stage: 4, displayName: '항법 장치', regions: ['canyon'], ingredients: [
    { id: ItemId.Glass, count: 400 }, { id: ItemId.MechanicalPart, count: 200 }, { id: ItemId.CopperOre, count: 400 } ] },
  { stage: 5, displayName: '발사대', regions: ['volcano', 'canyon', 'swamp'], ingredients: [
    { id: ItemId.IronIngot, count: 800 }, { id: ItemId.RareIngot, count: 200 }, { id: ItemId.MechanicalPart, count: 250 } ] },
];

/** 코어 등급은 자원으로 올린다(docs/GAME_DESIGN.md '처음 10분'). 수치는 초안. */
export const CORE_UPGRADE_COSTS: Record<2 | 3, readonly RecipeIngredient[]> = {
  2: [
    { id: ItemId.CopperOre, count: 30 },
    { id: ItemId.Wood, count: 50 },
    { id: ItemId.Stone, count: 50 },
  ],
  3: [
    { id: ItemId.CopperOre, count: 80 },
    { id: ItemId.IronOre, count: 40 },
  ],
};

export const CORE_MODULE_ITEMS: Record<'scanner' | 'barrier' | 'repair_drone', ItemId> = {
  scanner: ItemId.ScannerModuleItem,
  barrier: ItemId.BarrierModuleItem,
  repair_drone: ItemId.RepairDroneModuleItem,
};

export interface AssemblerRecipeSpec {
  readonly id: string;
  readonly displayName: string;
  readonly outputId: ItemId;
  readonly outputCount: number;
  readonly craftSeconds: number;
  readonly requiredTech?: TechId;
  readonly ingredients: readonly RecipeIngredient[];
}

export const ASSEMBLER_RECIPES: readonly AssemblerRecipeSpec[] = [
  {
    id: 'mechanical_part',
    displayName: '기계 부품',
    outputId: ItemId.MechanicalPart,
    outputCount: 2,
    craftSeconds: 3.5,
    ingredients: [
      { id: ItemId.CopperOre, count: 1 },
      { id: ItemId.IronIngot, count: 1 },
    ],
  },
  {
    id: 'frag_grenade',
    displayName: '파편 수류탄',
    outputId: ItemId.FragGrenade,
    outputCount: 2,
    craftSeconds: 4.5,
    ingredients: [
      { id: ItemId.CopperOre, count: 2 },
      { id: ItemId.Stone, count: 2 },
    ],
  },
  {
    id: 'shock_mine',
    displayName: '충격 지뢰',
    outputId: ItemId.ShockMine,
    outputCount: 2,
    craftSeconds: 4.5,
    requiredTech: 'heavy_ballistics',
    ingredients: [
      { id: ItemId.IronIngot, count: 2 },
      { id: ItemId.MechanicalPart, count: 1 },
    ],
  },
  {
    id: 'fuse',
    displayName: '퓨즈',
    outputId: ItemId.FuseItem,
    outputCount: 1,
    craftSeconds: 3.0,
    ingredients: [
      { id: ItemId.CopperOre, count: 2 },
      { id: ItemId.Stone, count: 2 },
    ],
  },
];

const ASSEMBLER_RECIPE_BY_ID = new Map<string, AssemblerRecipeSpec>();
for (const r of ASSEMBLER_RECIPES) {
  ASSEMBLER_RECIPE_BY_ID.set(r.id, r);
}

export function getAssemblerRecipe(id: string): AssemblerRecipeSpec | undefined {
  return ASSEMBLER_RECIPE_BY_ID.get(id);
}

const isGear = (id: ItemId): boolean => isToolGear(id) || id === ItemId.ShockMine || id === ItemId.IronArmor || id === ItemId.CoreArmor ||
  [ItemCategory.Tool, ItemCategory.Weapon, ItemCategory.Ammo].includes(getItemDefinition(id).category);

export class CraftingSystem {
  public readonly recipes: readonly CraftingRecipe[];
  private readonly recipeById = new Map<string, CraftingRecipe>();

  constructor(recipes: readonly CraftingRecipe[] = DEFAULT_RECIPES) {
    const listed = recipes.filter((recipe) => !isParkedItem(recipe.outputId));
    // 2단계 규칙의 제작은 무기·도구·탄약뿐이고 작업대가 필요 없다. 설비는 건물 목록에서 짓는다.
    this.recipes = listed.filter((recipe) => isGear(recipe.outputId)
      || getItemDefinition(recipe.outputId).category === ItemCategory.Food)
      // 합금로가 없으니 청동·강철판이 드는 것은 숨긴다. 옛 연구대의 해금은 재료(철·기계 부품)가 대신한다.
      .filter((recipe) => !recipe.ingredients.some((i) => i.id === ItemId.Bronze || i.id === ItemId.SteelPlate))
      .map((recipe) => ({ ...recipe, requiresWorkbench: false, requiredTech: undefined, station: ['workshop', 'advanced', 'elite'].includes(recipe.station ?? '') ? recipe.station : undefined }));
    for (const recipe of this.recipes) {
      this.recipeById.set(recipe.id, recipe);
    }
  }

  public getRecipe(recipeId: string): CraftingRecipe | undefined {
    return this.recipeById.get(recipeId);
  }

  public canCraft(
    recipeId: string,
    inventory: Inventory,
    nearWorkbench: boolean,
    unlockedTechs?: ReadonlySet<TechId>,
    stations: ReadonlySet<CraftStation> = new Set(),
  ): CraftResult {
    const recipe = this.recipeById.get(recipeId);
    if (!recipe) {
      return CraftResult.UnknownRecipe;
    }
    if (recipe.requiredTech && (!unlockedTechs || !unlockedTechs.has(recipe.requiredTech))) {
      return CraftResult.TechLocked;
    }
    if (recipe.requiresWorkbench && !nearWorkbench) {
      return CraftResult.RequiresWorkbench;
    }
    if (recipe.station && !stations.has(recipe.station)) {
      return CraftResult.RequiresStation;
    }
    for (const ing of recipe.ingredients) {
      if (inventory.countOf(ing.id) < ing.count) {
        return CraftResult.MissingIngredients;
      }
    }
    if (!inventory.canFit(recipe.outputId, recipe.outputCount)) {
      return CraftResult.InventoryFull;
    }
    return CraftResult.Success;
  }

  public tryCraft(
    recipeId: string,
    inventory: Inventory,
    nearWorkbench: boolean,
    unlockedTechs?: ReadonlySet<TechId>,
    stations: ReadonlySet<CraftStation> = new Set(),
  ): CraftResult {
    const check = this.canCraft(recipeId, inventory, nearWorkbench, unlockedTechs, stations);
    if (check !== CraftResult.Success) {
      return check;
    }
    const recipe = this.recipeById.get(recipeId)!;
    for (const ing of recipe.ingredients) {
      inventory.removeItem(ing.id, ing.count);
    }
    inventory.addItem(recipe.outputId, recipe.outputCount);
    return CraftResult.Success;
  }
}
