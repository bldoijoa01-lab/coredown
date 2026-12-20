import { TileObjectType } from '../world/types';

export enum ItemCategory {
  Resource = 0,
  Tool = 1,
  Placeable = 2,
}

export enum ToolTier {
  Hand = 0,
  Stone = 1,
  Copper = 2,
  Iron = 3,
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
}

export interface ItemDefinition {
  readonly id: ItemId;
  readonly displayName: string;
  readonly category: ItemCategory;
  readonly maxStack: number;
  readonly toolTier: ToolTier;
  readonly miningPower: number;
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
    miningPower: 10,
    placesObject: TileObjectType.None,
    color: '#bdcce0',
  },
  [ItemId.StonePickaxe]: {
    id: ItemId.StonePickaxe,
    displayName: '돌 곡괭이',
    category: ItemCategory.Tool,
    maxStack: 1,
    toolTier: ToolTier.Stone,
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
    miningPower: 55,
    placesObject: TileObjectType.None,
    color: '#d6e6fa',
  },
  [ItemId.WoodWallItem]: {
    id: ItemId.WoodWallItem,
    displayName: '나무 벽',
    category: ItemCategory.Placeable,
    maxStack: 99,
    toolTier: ToolTier.Hand,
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
    miningPower: 10,
    placesObject: TileObjectType.Torch,
    color: '#ff9d3b',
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
