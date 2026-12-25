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
export interface ElevatorState { readonly x: number; readonly y: number; open: boolean; /** 깊은 갱도가 열렸는지. */ deep?: boolean; /** 굴 주인을 마지막으로 잡은 날. */ warden?: number; /** 얼음 갱도가 열렸는지. */ lake?: boolean; /** 호수 주인을 마지막으로 잡은 날. */ lord?: number }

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

/** 지하 2층 '검은 굴'(docs/GAME_DESIGN.md '60레벨까지'). 값은 초안이다. */
export const DEEP = {
  LAYER: -2,
  /** 지하 1층에서 승강기로부터 갱도의 자리. 지하 2층의 좌표도 같다. */
  SHAFT: { x: 14, y: 9 },
  /** 누군가의 채집이나 전투가 이만큼이면 갱도를 연다. */
  OPEN_AT: 30,
  RADIUS: 24,
  /** 갱도에서 이보다 멀면 재료 레벨이 하나 더 높다. */
  FAR: 12,
  CHEST: { x: 14, y: -8 },
  /** 굴 주인의 자리, 깨어나는 거리, 다시 오는 날수, 체력과 공격 배수, 잡으면 얻는 것. */
  LAIR: { x: -14, y: -9 },
  WAKE: 9,
  RESPAWN_DAYS: 3,
  WARDEN_HP: 2.8,
  WARDEN_DAMAGE: 1.25,
  /** 사람 둘레에 두는 짐승의 수와, 갱도에서 비워 두는 거리. */
  BEASTS: 3,
  CLEAR: 7,
} as const;
export const DEEP_CHEST_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.RareIngot, count: 10 }, { id: ItemId.MechanicalPart, count: 6 }, { id: ItemId.NestCrystal, count: 2 },
];
export const WARDEN_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.DarkHide, count: 4 }, { id: ItemId.NestCrystal, count: 2 }, { id: ItemId.BossHeart, count: 1 },
];

/** 갱도 아래의 검은 굴. 지하 1층보다 넓게 트였고 흑철이 박혀 있다. */
export function deepTiles(shaft: { x: number; y: number }, seed: number): ReturnType<typeof caveTiles> {
  const tiles: ReturnType<typeof caveTiles> = [], edge = DEEP.RADIUS + 3;
  const near = (dx: number, dy: number, at: { x: number; y: number }, r: number): boolean => Math.hypot(dx - at.x, dy - at.y) <= r;
  for (let dy = -edge; dy <= edge; dy++) for (let dx = -edge; dx <= edge; dx++) {
    const x = shaft.x + dx, y = shaft.y + dy, d = Math.hypot(dx, dy);
    if (d > edge) continue;
    let object = TileObjectType.None;
    const h = noise(x, y, seed + 7);
    if ((dx === 0 && dy === 0) || (dx === LAKE.SHAFT.x && dy === LAKE.SHAFT.y)) object = TileObjectType.DeepShaft;
    else if (dx === DEEP.CHEST.x && dy === DEEP.CHEST.y) object = TileObjectType.CargoCrate;
    else if (d > DEEP.RADIUS) object = TileObjectType.Bedrock;
    else if (d > 4 && !near(dx, dy, DEEP.LAIR, 5) && !near(dx, dy, DEEP.CHEST, 2) && !near(dx, dy, LAKE.SHAFT, 2)) {
      if (noise(Math.floor(x / 3), Math.floor(y / 3), seed + 8) < 0.36) {
        object = h < 0.11 ? TileObjectType.BlackIronWall : h < 0.22 ? TileObjectType.RareOreWall : h < 0.33 ? TileObjectType.IronOreWall : h < 0.4 ? TileObjectType.CoalWall : TileObjectType.StoneWall;
      } else if (h < 0.06) object = TileObjectType.WildMushroom;
    }
    tiles.push({ x, y, ground: GroundType.RockFloor, biome: BiomeType.DeepRocks, object });
  }
  return tiles;
}

/** 지하 3층 '얼음 호수'. 늘 춥고, 갱도와 횃불 곁만 따뜻하다. 값은 초안이다. */
export const LAKE = {
  LAYER: -3,
  /** 지하 2층에서 첫 갱도로부터 얼음 갱도의 자리. 지하 3층의 좌표도 같다. */
  SHAFT: { x: -13, y: 13 },
  /** 누군가의 채집이나 전투가 이만큼이고 굴 주인을 잡아 봤으면 연다. */
  OPEN_AT: 40,
  RADIUS: 26,
  FAR: 12,
  CHEST: { x: 15, y: 10 },
  /** 얼음 호수의 한가운데(호수 주인의 자리)와 반지름. */
  LAIR: { x: 1, y: -14 },
  ICE: 10,
  WAKE: 9,
  RESPAWN_DAYS: 4,
  LORD_HP: 3.2,
  LORD_DAMAGE: 1.25,
  BEASTS: 3,
  CLEAR: 7,
  /** 추위가 닿지 않는 거리: 갱도 곁과 횃불 곁. */
  WARM_SHAFT: 5,
  WARM_TORCH: 3,
} as const;
export const LAKE_CHEST_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.BlackIron, count: 12 }, { id: ItemId.MechanicalPart, count: 8 }, { id: ItemId.NestCrystal, count: 3 },
];
export const LORD_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.FrostHide, count: 4 }, { id: ItemId.FrostIron, count: 6 }, { id: ItemId.NestCrystal, count: 3 }, { id: ItemId.BossHeart, count: 2 },
];

/** 얼음 갱도 아래. 북쪽에 탁 트인 언 호수가 있고 둘레 바위에 서리철이 박혀 있다. */
export function lakeTiles(shaft: { x: number; y: number }, seed: number): ReturnType<typeof caveTiles> {
  const tiles: ReturnType<typeof caveTiles> = [], edge = LAKE.RADIUS + 3;
  for (let dy = -edge; dy <= edge; dy++) for (let dx = -edge; dx <= edge; dx++) {
    const x = shaft.x + dx, y = shaft.y + dy, d = Math.hypot(dx, dy);
    if (d > edge) continue;
    const h = noise(x, y, seed + 17), ax = dx - LAKE.LAIR.x, ay = dy - LAKE.LAIR.y, turn = Math.atan2(ay, ax);
    const shore = LAKE.ICE + Math.sin(turn * 3 + seed) * 0.8 + Math.sin(turn * 5 + 1) * 0.5, off = Math.hypot(ax, ay);
    const pond = noise(Math.floor(x / 4), Math.floor(y / 4), seed + 19) < 0.2;
    let object = TileObjectType.None;
    if (dx === 0 && dy === 0) object = TileObjectType.DeepShaft;
    else if (dx === LAKE.CHEST.x && dy === LAKE.CHEST.y) object = TileObjectType.CargoCrate;
    else if (d > LAKE.RADIUS) object = TileObjectType.Bedrock;
    else if (d > 4 && off > shore + 1 && !pond && Math.hypot(dx - LAKE.CHEST.x, dy - LAKE.CHEST.y) > 2) {
      if (noise(Math.floor(x / 3), Math.floor(y / 3), seed + 18) < 0.4) {
        object = h < 0.12 ? TileObjectType.FrostIronWall : h < 0.21 ? TileObjectType.BlackIronWall : h < 0.31 ? TileObjectType.RareOreWall : TileObjectType.StoneWall;
      } else if (h < 0.05) object = TileObjectType.WildMushroom;
    }
    tiles.push({ x, y, ground: off <= shore || pond ? GroundType.Ice : GroundType.RockFloor, biome: BiomeType.DeepRocks, object });
  }
  return tiles;
}
