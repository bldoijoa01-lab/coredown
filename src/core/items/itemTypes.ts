import { TileObjectType } from '../world/types';

export enum ItemCategory {
  Resource = 0,
  Tool = 1,
  Placeable = 2,
  Weapon = 3,
  Ammo = 4,
}

export enum ToolTier {
  Hand = 0,
  Stone = 1,
  Copper = 2,
  Iron = 3,
}

export enum ToolKind {
  None = 0,
  Pickaxe = 1,
  Axe = 2,
  Shovel = 3,
  Wrench = 4,
}

export enum ItemId {
  None = 0,
  Wood = 1,
  GlowWood = 2,
  CrystalWood = 3,
  Fiber = 4,
  Stone = 5,
  CopperOre = 6,
  IronOre = 7,
  StonePickaxe = 8,
  CopperPickaxe = 9,
  IronPickaxe = 10,
  WoodWallItem = 11,
  StoneWallItem = 12,
  WorkbenchItem = 13,
  ChestItem = 14,
  CoreKit = 15,
  TorchItem = 16,
  // Stage 2 additions (v0.5 §4-5)
  CopperIngot = 17,
  IronIngot = 18,
  BasicAmmo = 19,
  StoneAxe = 20,
  StoneShovel = 21,
  StoneWrench = 22,
  CopperAxe = 23,
  CopperShovel = 24,
  CopperWrench = 25,
  IronAxe = 26,
  WoodSpear = 27,
  CopperSword = 28,
  BoltRifle = 29,
  FragGrenade = 30,
  FurnaceItem = 31,
  TurretItem = 32,
  // Stage 4a additions (v0.5 §6-3)
  RelayItem = 33,
  GeneratorItem = 34,
  BatteryItem = 35,
  // Stage 4c additions (v0.5 §6-3, §8-1)
  SolarPanelItem = 36,
  OxygenTank = 37,
  OxygenGeneratorItem = 38,
  FuseItem = 39,
}

export interface ItemDefinition {
  readonly id: ItemId;
  readonly displayName: string;
  readonly category: ItemCategory;
  readonly maxStack: number;
  readonly toolTier: ToolTier;
  readonly toolKind: ToolKind;
  readonly miningPower: number;
  readonly repairPower?: number;
  readonly placesObject: TileObjectType;
  readonly color: string;
}

export interface ItemStack {
  id: ItemId;
  count: number;
}

export const ITEM_REGISTRY: Record<ItemId, ItemDefinition> = {
  [ItemId.None]: {
    id: ItemId.None,
    displayName: '빈 슬롯',
    category: ItemCategory.Resource,
    maxStack: 0,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#343c4a',
  },
  [ItemId.Wood]: {
    id: ItemId.Wood,
    displayName: '목재',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#9e6b38',
  },
  [ItemId.GlowWood]: {
    id: ItemId.GlowWood,
    displayName: '발광 목재',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#59e6d9',
  },
  [ItemId.CrystalWood]: {
    id: ItemId.CrystalWood,
    displayName: '결정 목재',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#b880fa',
  },
  [ItemId.Fiber]: {
    id: ItemId.Fiber,
    displayName: '섬유',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#73d161',
  },
  [ItemId.Stone]: {
    id: ItemId.Stone,
    displayName: '돌',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#9ea3ad',
  },
  [ItemId.CopperOre]: {
    id: ItemId.CopperOre,
    displayName: '구리 광석',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#db8547',
  },
  [ItemId.IronOre]: {
    id: ItemId.IronOre,
    displayName: '철 광석',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#bdcce0',
  },
  [ItemId.CopperIngot]: {
    id: ItemId.CopperIngot,
    displayName: '구리 주괴',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#f2994a',
  },
  [ItemId.IronIngot]: {
    id: ItemId.IronIngot,
    displayName: '철 주괴',
    category: ItemCategory.Resource,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#d8e6f5',
  },
  [ItemId.BasicAmmo]: {
    id: ItemId.BasicAmmo,
    displayName: '기본 탄약',
    category: ItemCategory.Ammo,
    maxStack: 200,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#ffd15c',
  },
  // Pickaxes
  [ItemId.StonePickaxe]: {
    id: ItemId.StonePickaxe,
    displayName: '돌 곡괭이',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Stone,
    toolKind: ToolKind.Pickaxe,
    miningPower: 20,
    placesObject: TileObjectType.None,
    color: '#b3b8bf',
  },
  [ItemId.CopperPickaxe]: {
    id: ItemId.CopperPickaxe,
    displayName: '구리 곡괭이',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Copper,
    toolKind: ToolKind.Pickaxe,
    miningPower: 35,
    placesObject: TileObjectType.None,
    color: '#eb9452',
  },
  [ItemId.IronPickaxe]: {
    id: ItemId.IronPickaxe,
    displayName: '철 곡괭이',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Iron,
    toolKind: ToolKind.Pickaxe,
    miningPower: 55,
    placesObject: TileObjectType.None,
    color: '#d6e6fa',
  },
  // Axes
  [ItemId.StoneAxe]: {
    id: ItemId.StoneAxe,
    displayName: '돌 도끼',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Stone,
    toolKind: ToolKind.Axe,
    miningPower: 20,
    placesObject: TileObjectType.None,
    color: '#8f9e94',
  },
  [ItemId.CopperAxe]: {
    id: ItemId.CopperAxe,
    displayName: '구리 도끼',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Copper,
    toolKind: ToolKind.Axe,
    miningPower: 34,
    placesObject: TileObjectType.None,
    color: '#d98845',
  },
  [ItemId.IronAxe]: {
    id: ItemId.IronAxe,
    displayName: '철 도끼',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Iron,
    toolKind: ToolKind.Axe,
    miningPower: 50,
    placesObject: TileObjectType.None,
    color: '#bdd4eb',
  },
  // Shovels
  [ItemId.StoneShovel]: {
    id: ItemId.StoneShovel,
    displayName: '돌 삽',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Stone,
    toolKind: ToolKind.Shovel,
    miningPower: 16,
    placesObject: TileObjectType.None,
    color: '#a89f8d',
  },
  [ItemId.CopperShovel]: {
    id: ItemId.CopperShovel,
    displayName: '구리 삽',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Copper,
    toolKind: ToolKind.Shovel,
    miningPower: 26,
    placesObject: TileObjectType.None,
    color: '#d99a59',
  },
  // Wrenches (Repair & reclaim structures)
  [ItemId.StoneWrench]: {
    id: ItemId.StoneWrench,
    displayName: '돌 렌치',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Stone,
    toolKind: ToolKind.Wrench,
    miningPower: 12,
    repairPower: 25,
    placesObject: TileObjectType.None,
    color: '#8da1b5',
  },
  [ItemId.CopperWrench]: {
    id: ItemId.CopperWrench,
    displayName: '구리 렌치',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Copper,
    toolKind: ToolKind.Wrench,
    miningPower: 18,
    repairPower: 40,
    placesObject: TileObjectType.None,
    color: '#f0a65b',
  },
  // Weapons (MVP data-driven catalog)
  [ItemId.WoodSpear]: {
    id: ItemId.WoodSpear,
    displayName: '목재/돌 창',
    category: ItemCategory.Weapon,
    maxStack: 1,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#c9a063',
  },
  [ItemId.CopperSword]: {
    id: ItemId.CopperSword,
    displayName: '구리 전투검',
    category: ItemCategory.Weapon,
    maxStack: 1,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#f59c42',
  },
  [ItemId.BoltRifle]: {
    id: ItemId.BoltRifle,
    displayName: '볼트 소총',
    category: ItemCategory.Weapon,
    maxStack: 1,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#6da6d9',
  },
  [ItemId.FragGrenade]: {
    id: ItemId.FragGrenade,
    displayName: '파편 수류탄',
    category: ItemCategory.Weapon,
    maxStack: 20,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#e85f4d',
  },
  // Placeables
  [ItemId.WoodWallItem]: {
    id: ItemId.WoodWallItem,
    displayName: '나무 벽',
    category: ItemCategory.Placeable,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.WoodWall,
    color: '#94612e',
  },
  [ItemId.StoneWallItem]: {
    id: ItemId.StoneWallItem,
    displayName: '돌 벽',
    category: ItemCategory.Placeable,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.StoneWallBuilt,
    color: '#858c99',
  },
  [ItemId.WorkbenchItem]: {
    id: ItemId.WorkbenchItem,
    displayName: '작업대',
    category: ItemCategory.Placeable,
    maxStack: 10,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Workbench,
    color: '#c78538',
  },
  [ItemId.ChestItem]: {
    id: ItemId.ChestItem,
    displayName: '상자',
    category: ItemCategory.Placeable,
    maxStack: 10,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Chest,
    color: '#d9a83d',
  },
  [ItemId.CoreKit]: {
    id: ItemId.CoreKit,
    displayName: '기지 코어 키트',
    category: ItemCategory.Placeable,
    maxStack: 1,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Core,
    color: '#3dd1ff',
  },
  [ItemId.TorchItem]: {
    id: ItemId.TorchItem,
    displayName: '횃불',
    category: ItemCategory.Placeable,
    maxStack: 99,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Torch,
    color: '#ff9d3b',
  },
  [ItemId.FurnaceItem]: {
    id: ItemId.FurnaceItem,
    displayName: '용광로',
    category: ItemCategory.Placeable,
    maxStack: 10,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Furnace,
    color: '#e06b34',
  },
  [ItemId.TurretItem]: {
    id: ItemId.TurretItem,
    displayName: '기본 포탑',
    category: ItemCategory.Placeable,
    maxStack: 10,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Turret,
    color: '#5ec9b8',
  },
  [ItemId.RelayItem]: {
    id: ItemId.RelayItem,
    displayName: '중계기(파일런)',
    category: ItemCategory.Placeable,
    maxStack: 20,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Relay,
    color: '#7fd1ff',
  },
  [ItemId.GeneratorItem]: {
    id: ItemId.GeneratorItem,
    displayName: '연료 발전기',
    category: ItemCategory.Placeable,
    maxStack: 10,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Generator,
    color: '#ffb347',
  },
  [ItemId.BatteryItem]: {
    id: ItemId.BatteryItem,
    displayName: '배터리',
    category: ItemCategory.Placeable,
    maxStack: 10,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.Battery,
    color: '#9be564',
  },
  [ItemId.SolarPanelItem]: {
    id: ItemId.SolarPanelItem,
    displayName: '태양광 패널',
    category: ItemCategory.Placeable,
    maxStack: 10,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.SolarPanel,
    color: '#3a7bd5',
  },
  [ItemId.OxygenTank]: {
    id: ItemId.OxygenTank,
    displayName: '산소 탱크',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#4de4ff',
  },
  [ItemId.OxygenGeneratorItem]: {
    id: ItemId.OxygenGeneratorItem,
    displayName: '산소 발생기',
    category: ItemCategory.Placeable,
    maxStack: 5,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.OxygenGenerator,
    color: '#5ef2ff',
  },
  [ItemId.FuseItem]: {
    id: ItemId.FuseItem,
    displayName: '퓨즈',
    category: ItemCategory.Resource,
    maxStack: 20,
    toolTier: ToolTier.Hand,
    toolKind: ToolKind.None,
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#ffd54a',
  },
};

export function getItemDefinition(id: ItemId): ItemDefinition {
  return ITEM_REGISTRY[id] ?? ITEM_REGISTRY[ItemId.None];
}

export function emptyStack(): ItemStack {
  return { id: ItemId.None, count: 0 };
}

export function isStackEmpty(stack: ItemStack): boolean {
  return stack.id === ItemId.None || stack.count <= 0;
}

export function getTierDisplayName(tier: ToolTier): string {
  switch (tier) {
    case ToolTier.Stone:
      return '돌 도구';
    case ToolTier.Copper:
      return '구리 도구';
    case ToolTier.Iron:
      return '철 도구';
    default:
      return '맨손';
  }
}

/** v0.5 §4-4: Equipped tools, weapons (non-consumable), and CoreKit are 100% preserved on death. */
export function isPreservedOnDeath(id: ItemId): boolean {
  if (id === ItemId.CoreKit) return true;
  const def = getItemDefinition(id);
  if (def.category === ItemCategory.Tool) return true;
  if (def.category === ItemCategory.Weapon && def.maxStack === 1) return true;
  return false;
}
