import { Inventory } from './inventory';
import { ItemId } from './itemTypes';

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
  readonly ingredients: readonly RecipeIngredient[];
}

export enum CraftResult {
  Success = 0,
  UnknownRecipe = 1,
  RequiresWorkbench = 2,
  MissingIngredients = 3,
  InventoryFull = 4,
}

const DEFAULT_RECIPES: readonly CraftingRecipe[] = [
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
    displayName: '중계기(파일런)',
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

export class CraftingSystem {
  public readonly recipes: readonly CraftingRecipe[];
  private readonly recipeById = new Map<string, CraftingRecipe>();

  constructor(recipes: readonly CraftingRecipe[] = DEFAULT_RECIPES) {
    this.recipes = recipes;
    for (const recipe of recipes) {
      this.recipeById.set(recipe.id, recipe);
    }
  }

  public getRecipe(recipeId: string): CraftingRecipe | undefined {
    return this.recipeById.get(recipeId);
  }

  public canCraft(recipeId: string, inventory: Inventory, nearWorkbench: boolean): CraftResult {
    const recipe = this.recipeById.get(recipeId);
    if (!recipe) {
      return CraftResult.UnknownRecipe;
    }
    if (recipe.requiresWorkbench && !nearWorkbench) {
      return CraftResult.RequiresWorkbench;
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

  public tryCraft(recipeId: string, inventory: Inventory, nearWorkbench: boolean): CraftResult {
    const check = this.canCraft(recipeId, inventory, nearWorkbench);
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
