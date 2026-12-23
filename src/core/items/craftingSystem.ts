import { FEATURES } from '../config/features';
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
  readonly ingredients: readonly RecipeIngredient[];
}

export type CraftStation = 'cook' | 'alloy' | 'furnace';

export enum CraftResult {
  Success = 0,
  UnknownRecipe = 1,
  RequiresWorkbench = 2,
  MissingIngredients = 3,
  InventoryFull = 4,
  TechLocked = 5,
  RequiresStation = 6,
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
    id: 'grow_tray', displayName: '온실 재배판 (5W)', outputId: ItemId.GrowTrayItem, outputCount: 1,
    requiresWorkbench: true, requiredTech: 'greenhouse_farming',
    ingredients: [{ id: ItemId.IronIngot, count: 2 }, { id: ItemId.Wood, count: 6 }, { id: ItemId.CopperIngot, count: 2 }],
  },
  {
    id: 'cook_table', displayName: '조리대', outputId: ItemId.CookTableItem, outputCount: 1,
    requiresWorkbench: true, requiredTech: 'greenhouse_farming',
    ingredients: [{ id: ItemId.IronIngot, count: 2 }, { id: ItemId.Stone, count: 6 }],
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
    ingredients: [{ id: ItemId.CopperIngot, count: 3 }, { id: ItemId.TinOre, count: 1 }, { id: ItemId.Coal, count: 1 }],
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
    ingredients: [{ id: ItemId.CopperIngot, count: 1 }],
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
    id: 'basic_ammo',
    displayName: '기본 탄약',
    outputId: ItemId.BasicAmmo,
    outputCount: 10,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 1 },
      { id: ItemId.Stone, count: 1 },
    ],
  },
  {
    id: 'copper_pickaxe',
    displayName: '구리 곡괭이',
    outputId: ItemId.CopperPickaxe,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 3 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'copper_axe',
    displayName: '구리 도끼',
    outputId: ItemId.CopperAxe,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 3 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'copper_wrench',
    displayName: '구리 렌치',
    outputId: ItemId.CopperWrench,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 3 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'copper_sword',
    displayName: '구리 전투검',
    outputId: ItemId.CopperSword,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 4 },
      { id: ItemId.Wood, count: 2 },
    ],
  },
  {
    id: 'bolt_rifle',
    displayName: '볼트 소총',
    outputId: ItemId.BoltRifle,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 5 },
      { id: ItemId.Wood, count: 3 },
      { id: ItemId.Fiber, count: 2 },
    ],
  },
  {
    id: 'frag_grenade',
    displayName: '파편 수류탄',
    outputId: ItemId.FragGrenade,
    outputCount: 2,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 2 },
      { id: ItemId.Stone, count: 2 },
    ],
  },
  {
    id: 'turret',
    displayName: '기본 포탑',
    outputId: ItemId.TurretItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 6 },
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
      { id: ItemId.CopperIngot, count: 3 },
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
      { id: ItemId.CopperIngot, count: 5 },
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
      { id: ItemId.CopperIngot, count: 6 },
      { id: ItemId.IronIngot, count: 3 },
    ],
  },
  {
    id: 'iron_pickaxe',
    displayName: '철 곡괭이',
    outputId: ItemId.IronPickaxe,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.IronIngot, count: 4 },
      { id: ItemId.Wood, count: 2 },
    ],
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
      { id: ItemId.CopperIngot, count: 2 },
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
      { id: ItemId.CopperIngot, count: 4 },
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
      { id: ItemId.CopperIngot, count: 3 },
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
      { id: ItemId.CopperIngot, count: 4 },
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
      { id: ItemId.CopperIngot, count: 8 },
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
      { id: ItemId.CopperIngot, count: 8 },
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
      { id: ItemId.CopperIngot, count: 8 },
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
      { id: ItemId.CopperIngot, count: 6 },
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
      { id: ItemId.CopperIngot, count: 1 },
      { id: ItemId.IronIngot, count: 1 },
    ],
  },
  {
    id: 'rocket_pad',
    displayName: '탈출 로켓 발사대',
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
    displayName: '구리 삽',
    outputId: ItemId.CopperShovel,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 3 },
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
      { id: ItemId.CopperIngot, count: 10 },
      { id: ItemId.IronIngot, count: 4 },
      { id: ItemId.Stone, count: 8 },
    ],
  },
  {
    id: 'research_station',
    displayName: '연구대',
    outputId: ItemId.ResearchStationItem,
    outputCount: 1,
    requiresWorkbench: true,
    ingredients: [
      { id: ItemId.CopperIngot, count: 8 },
      { id: ItemId.Wood, count: 6 },
      { id: ItemId.Stone, count: 6 },
    ],
  },
  // Stage 7: Tech-gated (Research Station) Workbench recipes
  {
    id: 'shotgun',
    displayName: '산탄총',
    outputId: ItemId.Shotgun,
    outputCount: 1,
    requiresWorkbench: true,
    requiredTech: 'heavy_ballistics',
    ingredients: [
      { id: ItemId.IronIngot, count: 8 },
      { id: ItemId.MechanicalPart, count: 3 },
      { id: ItemId.Wood, count: 4 },
    ],
  },
  {
    id: 'shotgun_ammo',
    displayName: '산탄 탄약',
    outputId: ItemId.ShotgunAmmo,
    outputCount: 8,
    requiresWorkbench: true,
    requiredTech: 'heavy_ballistics',
    ingredients: [
      { id: ItemId.IronIngot, count: 1 },
      { id: ItemId.CopperIngot, count: 1 },
    ],
  },
  {
    id: 'shock_mine',
    displayName: '충격 지뢰',
    outputId: ItemId.ShockMine,
    outputCount: 2,
    requiresWorkbench: true,
    requiredTech: 'heavy_ballistics',
    ingredients: [
      { id: ItemId.IronIngot, count: 2 },
      { id: ItemId.MechanicalPart, count: 1 },
    ],
  },
  {
    id: 'iron_sword',
    displayName: '철 전투검',
    outputId: ItemId.IronSword,
    outputCount: 1,
    requiresWorkbench: true,
    requiredTech: 'heavy_ballistics',
    ingredients: [
      { id: ItemId.IronIngot, count: 6 },
      { id: ItemId.MechanicalPart, count: 2 },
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
      { id: ItemId.CopperIngot, count: 4 },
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
      { id: ItemId.CopperIngot, count: 6 },
      { id: ItemId.GlowWood, count: 4 },
      { id: ItemId.MechanicalPart, count: 2 },
    ],
  },
  {
    id: 'power_switch', displayName: '전력 스위치', outputId: ItemId.PowerSwitchItem, outputCount: 1, requiresWorkbench: true,
    ingredients: [{ id: ItemId.CopperIngot, count: 2 }, { id: ItemId.Wood, count: 2 }],
  },
  {
    id: 'electric_fence', displayName: '전기 울타리', outputId: ItemId.ElectricFenceItem, outputCount: 1, requiresWorkbench: true, requiredTech: 'fortified_defense',
    ingredients: [{ id: ItemId.CopperIngot, count: 2 }, { id: ItemId.IronIngot, count: 2 }, { id: ItemId.MechanicalPart, count: 1 }],
  },
  {
    id: 'discharge_coil', displayName: '방전 코일 (25W · 아군 피해)', outputId: ItemId.DischargeCoilItem, outputCount: 1, requiresWorkbench: true, requiredTech: 'fortified_defense',
    ingredients: [{ id: ItemId.CopperIngot, count: 4 }, { id: ItemId.IronIngot, count: 6 }, { id: ItemId.MechanicalPart, count: 3 }],
  },
  {
    id: 'electric_lamp',
    displayName: '전기 조명',
    outputId: ItemId.ElectricLampItem,
    outputCount: 2,
    requiresWorkbench: true,
    requiredTech: 'industrial_tools',
    ingredients: [
      { id: ItemId.CopperIngot, count: 3 },
      { id: ItemId.GlowWood, count: 1 },
    ],
  },
  {
    id: 'iron_axe',
    displayName: '철 도끼',
    outputId: ItemId.IronAxe,
    outputCount: 1,
    requiresWorkbench: true,
    requiredTech: 'industrial_tools',
    ingredients: [
      { id: ItemId.IronIngot, count: 6 },
      { id: ItemId.MechanicalPart, count: 2 },
    ],
  },
  {
    id: 'iron_shovel',
    displayName: '철 삽',
    outputId: ItemId.IronShovel,
    outputCount: 1,
    requiresWorkbench: true,
    requiredTech: 'industrial_tools',
    ingredients: [
      { id: ItemId.IronIngot, count: 5 },
      { id: ItemId.MechanicalPart, count: 2 },
    ],
  },
  {
    id: 'iron_wrench',
    displayName: '철 렌치',
    outputId: ItemId.IronWrench,
    outputCount: 1,
    requiresWorkbench: true,
    requiredTech: 'industrial_tools',
    ingredients: [
      { id: ItemId.IronIngot, count: 6 },
      { id: ItemId.MechanicalPart, count: 2 },
    ],
  },
];

export interface RocketStageSpec {
  readonly stage: number;
  readonly displayName: string;
  readonly ingredients: readonly RecipeIngredient[];
  readonly raidKind: 'mini_charger' | 'mini_attracted' | 'medium_burrower' | 'medium_mixed' | 'none';
  readonly raidSummary: string;
}

export const ROCKET_STAGE_SPECS: readonly RocketStageSpec[] = [
  {
    stage: 1,
    displayName: '하부 추진체',
    ingredients: [
      { id: ItemId.IronIngot, count: 25 },
      { id: ItemId.CopperIngot, count: 20 },
      { id: ItemId.MechanicalPart, count: 10 },
    ],
    raidKind: 'mini_charger',
    raidSummary: '소형 습격 (돌격형 4)',
  },
  {
    stage: 2,
    displayName: '연료 탱크',
    ingredients: [
      { id: ItemId.IronIngot, count: 25 },
      { id: ItemId.RareIngot, count: 10 },
      { id: ItemId.NestCrystal, count: 3 },
    ],
    raidKind: 'mini_attracted',
    raidSummary: '소형 습격 (돌격 3 + 끌림 2)',
  },
  {
    stage: 3,
    displayName: '로켓 선체',
    ingredients: [
      { id: ItemId.IronIngot, count: 35 },
      { id: ItemId.RareIngot, count: 12 },
      { id: ItemId.MechanicalPart, count: 12 },
    ],
    raidKind: 'medium_burrower',
    raidSummary: '중형 습격 (돌격 5 + 굴착 2)',
  },
  {
    stage: 4,
    displayName: '생명유지장치',
    ingredients: [
      { id: ItemId.IronIngot, count: 20 },
      { id: ItemId.MechanicalPart, count: 10 },
      { id: ItemId.NestCrystal, count: 4 },
    ],
    raidKind: 'medium_mixed',
    raidSummary: '중형 습격 (돌격 5 + 굴착 2 + 끌림 2)',
  },
  {
    stage: 5,
    displayName: '항법·제어 모듈',
    ingredients: [
      { id: ItemId.RareIngot, count: 18 },
      { id: ItemId.MechanicalPart, count: 15 },
      { id: ItemId.NestCrystal, count: 6 },
    ],
    raidKind: 'none',
    raidSummary: '5분(300W) 충전 방어전 해금',
  },
];

export const CORE_UPGRADE_COSTS: Record<2 | 3, readonly RecipeIngredient[]> = {
  2: [
    { id: ItemId.CopperIngot, count: 20 },
    { id: ItemId.IronIngot, count: 15 },
    { id: ItemId.NestCrystal, count: 3 },
  ],
  3: [
    { id: ItemId.IronIngot, count: 40 },
    { id: ItemId.RareIngot, count: 20 },
    { id: ItemId.NestCrystal, count: 8 },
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
      { id: ItemId.CopperIngot, count: 1 },
      { id: ItemId.IronIngot, count: 1 },
    ],
  },
  {
    id: 'basic_ammo',
    displayName: '기본 탄약',
    outputId: ItemId.BasicAmmo,
    outputCount: 10,
    craftSeconds: 3.0,
    ingredients: [
      { id: ItemId.CopperIngot, count: 1 },
      { id: ItemId.Stone, count: 1 },
    ],
  },
  {
    id: 'shotgun_ammo',
    displayName: '산탄 탄약',
    outputId: ItemId.ShotgunAmmo,
    outputCount: 8,
    craftSeconds: 3.5,
    requiredTech: 'heavy_ballistics',
    ingredients: [
      { id: ItemId.IronIngot, count: 1 },
      { id: ItemId.CopperIngot, count: 1 },
    ],
  },
  {
    id: 'frag_grenade',
    displayName: '파편 수류탄',
    outputId: ItemId.FragGrenade,
    outputCount: 2,
    craftSeconds: 4.5,
    ingredients: [
      { id: ItemId.CopperIngot, count: 2 },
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
      { id: ItemId.CopperIngot, count: 2 },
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

const isGear = (id: ItemId): boolean => id === ItemId.ShockMine ||
  [ItemCategory.Tool, ItemCategory.Weapon, ItemCategory.Ammo].includes(getItemDefinition(id).category);

export class CraftingSystem {
  public readonly recipes: readonly CraftingRecipe[];
  private readonly recipeById = new Map<string, CraftingRecipe>();

  constructor(recipes: readonly CraftingRecipe[] = DEFAULT_RECIPES) {
    const listed = recipes.filter((recipe) => !isParkedItem(recipe.outputId));
    // 2단계 규칙의 제작은 무기·도구·탄약뿐이고 작업대가 필요 없다. 설비는 건물 목록에서 짓는다.
    this.recipes = !FEATURES.teamBuild ? listed : listed.filter((recipe) => isGear(recipe.outputId)
      || getItemDefinition(recipe.outputId).category === ItemCategory.Food)
      // 합금로가 없으니 청동·강철판이 드는 것은 숨긴다. 옛 연구대의 해금은 재료(철·기계 부품)가 대신한다.
      .filter((recipe) => !recipe.ingredients.some((i) => i.id === ItemId.Bronze || i.id === ItemId.SteelPlate))
      .map((recipe) => ({ ...recipe, requiresWorkbench: false, requiredTech: undefined, station: undefined }));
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
