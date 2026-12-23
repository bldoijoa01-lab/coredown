import { ItemId } from '../items/itemTypes';
import { BiomeType, GroundType, TileObjectType } from '../world/types';

export const ELEVATOR_COST = [
  { id: ItemId.IronIngot, need: 20 },
  { id: ItemId.MechanicalPart, need: 4 },
] as const;
/** 대습격을 이만큼 이기면 승강기가 나타난다. */
export const ELEVATOR_TIER = 2;
export const CAVE_RADIUS = 22;
/** 채굴기 소음이 이만큼(대·초) 쌓이면 굴착형이 나온다. */
export const CAVE_NOISE_LIMIT = 180;
export const CAVE_BURROWERS = 2;
export const OLD_CHEST_OFFSET = { x: 12, y: -10 } as const;
export const OLD_CHEST_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.RareOre, count: 8 },
  { id: ItemId.MechanicalPart, count: 4 },
  { id: ItemId.MinerItem, count: 1 },
];

/** 기지 근처의 승강기. 고치면 open이 된다. 지상과 지하의 좌표는 같다. */
export interface ElevatorState { readonly x: number; readonly y: number; open: boolean }

const noise = (x: number, y: number, seed: number): number => {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return h - Math.floor(h);
};

/** 승강기 아래의 작은 동굴. 바깥은 부술 수 없는 암반이다. */
export function caveTiles(center: { x: number; y: number }, seed: number): { x: number; y: number; ground: GroundType; biome: BiomeType; object: TileObjectType }[] {
  const tiles = [];
  for (let dy = -CAVE_RADIUS - 3; dy <= CAVE_RADIUS + 3; dy++) for (let dx = -CAVE_RADIUS - 3; dx <= CAVE_RADIUS + 3; dx++) {
    const x = center.x + dx, y = center.y + dy, d = Math.hypot(dx, dy);
    if (d > CAVE_RADIUS + 3) continue;
    let object = TileObjectType.None;
    const chest = dx === OLD_CHEST_OFFSET.x && dy === OLD_CHEST_OFFSET.y;
    const chestRoom = Math.abs(dx - OLD_CHEST_OFFSET.x) <= 2 && Math.abs(dy - OLD_CHEST_OFFSET.y) <= 2;
    if (dx === 0 && dy === 0) object = TileObjectType.Elevator;
    else if (chest) object = TileObjectType.CargoCrate;
    else if (d > CAVE_RADIUS) object = TileObjectType.Bedrock;
    else if (d > 4 && !chestRoom) {
      const h = noise(x, y, seed);
      if (noise(Math.floor(x / 3), Math.floor(y / 3), seed + 1) < 0.42) {
        object = h < 0.14 ? TileObjectType.RareOreWall : h < 0.23 ? TileObjectType.IronOreWall : h < 0.3 ? TileObjectType.CoalWall : TileObjectType.StoneWall;
      } else if (h < 0.045) object = TileObjectType.WildMushroom;
    }
    tiles.push({ x, y, ground: GroundType.RockFloor, biome: BiomeType.DeepRocks, object });
  }
  return tiles;
}

/** 동굴 안의 잠겨 있던 방 둘(승강기에서의 자리). 값은 초안이다. */
export const CAVE_ROOMS: readonly { readonly x: number; readonly y: number; readonly loot: readonly { id: ItemId; count: number }[] }[] = [
  { x: -12, y: -9, loot: [{ id: ItemId.IronIngot, count: 16 }, { id: ItemId.RareOre, count: 8 }] },
  { x: -8, y: 13, loot: [{ id: ItemId.MechanicalPart, count: 8 }, { id: ItemId.NestCrystal, count: 1 }] },
];

/** 방 하나: 7×7 돌벽에 승강기 쪽 입구 하나, 가운데 상자, 구석의 발광 버섯. */
export function caveRoomTiles(center: { x: number; y: number }, room: { x: number; y: number }): { x: number; y: number; object: TileObjectType }[] {
  const tiles: { x: number; y: number; object: TileObjectType }[] = [];
  const door = room.y < 0 ? 3 : -3;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const wall = (Math.abs(dx) === 3 || Math.abs(dy) === 3) && !(dy === door && Math.abs(dx) <= 1);
    const object = dx === 0 && dy === 0 ? TileObjectType.CargoCrate : wall ? TileObjectType.StoneWall
      : Math.abs(dx) === 2 && Math.abs(dy) === 2 ? TileObjectType.WildMushroom : TileObjectType.None;
    tiles.push({ x: center.x + room.x + dx, y: center.y + room.y + dy, object });
  }
  return tiles;
}
