import { ItemId } from '../items/itemTypes';
import type { WildKind } from './entities';
import { BiomeType, GroundType, TileObjectType } from '../world/types';

export const ELEVATOR_COST = [
  { id: ItemId.IronIngot, need: 20 },
  { id: ItemId.MechanicalPart, need: 4 },
] as const;
/** 대습격을 이만큼 이기면 승강기가 나타난다. */
export const ELEVATOR_TIER = 2;
export const CAVE_RADIUS = 22;
/** 채굴기 소음이 이만큼(대·초) 쌓이면 땅굴 좀비가 나온다. */
export const CAVE_NOISE_LIMIT = 180;
export const CAVE_BURROWERS = 2;
export const OLD_CHEST_OFFSET = { x: 12, y: -10 } as const;
export const OLD_CHEST_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.RareOre, count: 8 },
  { id: ItemId.MechanicalPart, count: 4 },
  { id: ItemId.MinerItem, count: 1 },
];

/** 기지 근처의 승강기. 고치면 open이 된다. 지상과 지하의 좌표는 같다. */
export interface ElevatorState { readonly x: number; readonly y: number; open: boolean; /** 깊은 갱도가 열렸는지. */ deep?: boolean; /** 굴 주인을 마지막으로 잡은 날. */ warden?: number; /** 얼음 갱도가 열렸는지. */ lake?: boolean; /** 호수 주인을 마지막으로 잡은 날. */ lord?: number; /** 심장 갱도가 열렸는지. */ heart?: boolean; /** 심장지기를 마지막으로 잡은 날. */ keeper?: number }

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
    if ((dx === 0 && dy === 0) || (dx === HEART.SHAFT.x && dy === HEART.SHAFT.y)) object = TileObjectType.DeepShaft;
    else if (dx === LAKE.CHEST.x && dy === LAKE.CHEST.y) object = TileObjectType.CargoCrate;
    else if (d > LAKE.RADIUS) object = TileObjectType.Bedrock;
    else if (d > 4 && off > shore + 1 && !pond && Math.hypot(dx - LAKE.CHEST.x, dy - LAKE.CHEST.y) > 2 && Math.hypot(dx - HEART.SHAFT.x, dy - HEART.SHAFT.y) > 2) {
      if (noise(Math.floor(x / 3), Math.floor(y / 3), seed + 18) < 0.4) {
        object = h < 0.12 ? TileObjectType.FrostIronWall : h < 0.21 ? TileObjectType.BlackIronWall : h < 0.31 ? TileObjectType.RareOreWall : TileObjectType.StoneWall;
      } else if (h < 0.05) object = TileObjectType.WildMushroom;
    }
    tiles.push({ x, y, ground: off <= shore || pond ? GroundType.Ice : GroundType.RockFloor, biome: BiomeType.DeepRocks, object });
  }
  return tiles;
}

/** 지하 4층 '행성의 심장'. 늘 뜨겁고 갱도 곁만 괜찮다. 나는 것은 모두 Lv10이다. 값은 초안이다. */
export const HEART = {
  LAYER: -4,
  /** 지하 3층에서 얼음 갱도로부터 심장 갱도의 자리. 지하 4층의 좌표도 같다. */
  SHAFT: { x: -15, y: 8 },
  /** 누군가의 채집이나 전투가 이만큼이고 호수 주인을 잡아 봤으면 연다. */
  OPEN_AT: 50,
  RADIUS: 26,
  CHEST: { x: -15, y: -10 },
  /** 심장지기의 자리와, 그 둘레의 빈 터. */
  LAIR: { x: 4, y: 15 },
  ARENA: 7.5,
  WAKE: 9,
  RESPAWN_DAYS: 5,
  KEEPER_HP: 4.5,
  KEEPER_DAMAGE: 1.3,
  BEASTS: 3,
  CLEAR: 7,
  COOL_SHAFT: 5,
} as const;
export const HEART_CHEST_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.FrostIron, count: 14 }, { id: ItemId.MechanicalPart, count: 10 }, { id: ItemId.NestCrystal, count: 4 },
];
export const KEEPER_LOOT: readonly { id: ItemId; count: number }[] = [
  { id: ItemId.HeartStone, count: 8 }, { id: ItemId.MagmaHide, count: 5 }, { id: ItemId.NestCrystal, count: 4 }, { id: ItemId.BossHeart, count: 3 },
];

/** 심장 갱도 아래. 용암 웅덩이와 심장석이 박힌 바위 사이로 길이 나 있고, 남쪽 빈 터에 심장지기가 있다. */
export function heartTiles(shaft: { x: number; y: number }, seed: number): ReturnType<typeof caveTiles> {
  const tiles: ReturnType<typeof caveTiles> = [], edge = HEART.RADIUS + 3;
  for (let dy = -edge; dy <= edge; dy++) for (let dx = -edge; dx <= edge; dx++) {
    const x = shaft.x + dx, y = shaft.y + dy, d = Math.hypot(dx, dy);
    if (d > edge) continue;
    const h = noise(x, y, seed + 27), clear = d <= 4 || Math.hypot(dx - HEART.LAIR.x, dy - HEART.LAIR.y) <= HEART.ARENA || Math.hypot(dx - HEART.CHEST.x, dy - HEART.CHEST.y) <= 2;
    // 웅덩이는 여섯 칸 격자마다 하나까지라 서로 붙어 길을 막지 않는다.
    const gx = Math.floor(x / 6), gy = Math.floor(y / 6), px = gx * 6 + 2.5 + noise(gx, gy, seed + 30), py = gy * 6 + 2.5 + noise(gx, gy, seed + 31);
    const pool = !clear && d < HEART.RADIUS - 1 && noise(gx, gy, seed + 29) < 0.45 && Math.hypot(x - px, y - py) <= 1.7;
    let object = TileObjectType.None;
    if (dx === 0 && dy === 0) object = TileObjectType.DeepShaft;
    else if (dx === HEART.CHEST.x && dy === HEART.CHEST.y) object = TileObjectType.CargoCrate;
    else if (d > HEART.RADIUS) object = TileObjectType.Bedrock;
    else if (!clear && !pool && noise(Math.floor(x / 3), Math.floor(y / 3), seed + 28) < 0.33) {
      object = h < 0.13 ? TileObjectType.HeartStoneWall : h < 0.22 ? TileObjectType.FrostIronWall : h < 0.31 ? TileObjectType.BlackIronWall : TileObjectType.StoneWall;
    }
    tiles.push({ x, y, ground: pool ? GroundType.Lava : GroundType.RockFloor, biome: BiomeType.VolcanicZone, object });
  }
  return tiles;
}

/** 승강기 아래의 층들. 갱도·주인·열리는 조건을 모두 여기서 읽는다. 위에서부터 차례로 열린다. */
export interface Floor {
  readonly at: { readonly LAYER: number; readonly SHAFT: { readonly x: number; readonly y: number }; readonly OPEN_AT: number; readonly RADIUS: number; readonly CHEST: { readonly x: number; readonly y: number }; readonly LAIR: { readonly x: number; readonly y: number }; readonly WAKE: number; readonly RESPAWN_DAYS: number; readonly BEASTS: number; readonly CLEAR: number };
  readonly name: string;
  readonly open: 'deep' | 'lake' | 'heart';
  readonly slain: 'warden' | 'lord' | 'keeper';
  /** 전에 열린 층에 이 갱도를 만들었다는 표시. */
  readonly flag: string;
  readonly boss: string;
  readonly kind: WildKind;
  readonly hp: number;
  readonly damage: number;
  readonly wake: string;
  readonly loot: readonly { readonly id: ItemId; readonly count: number }[];
  readonly chest: readonly { readonly id: ItemId; readonly count: number }[];
  readonly tiles: typeof caveTiles;
  /** 사는 짐승과, 그 짐승까지의 확률. */
  readonly kinds: readonly (WildKind | number)[];
  /** 앞 층의 주인을 아직 못 잡았을 때와, 스탯이 모자랄 때. */
  readonly sealed: string;
  readonly weak: string;
  readonly arrive: string;
}
export const FLOORS: readonly Floor[] = [
  { at: DEEP, name: '검은 굴', open: 'deep', slain: 'warden', flag: 'deep_shaft', boss: '굴 주인', kind: 'cavebear', hp: DEEP.WARDEN_HP, damage: DEEP.WARDEN_DAMAGE, wake: '⚠ 굴 주인이 깨어났어요! 몸을 일으키면 멀리 피하세요.',
    loot: WARDEN_LOOT, chest: DEEP_CHEST_LOOT, tiles: deepTiles, kinds: ['cavebear', 0.4, 'beast', 0.65, 'spitter', 0.85, 'rockback'],
    sealed: '', weak: '너무 깊고 캄캄해요.', arrive: '검은 굴이에요. 여기서 나는 것은 Lv6부터예요.' },
  { at: LAKE, name: '얼음 호수', open: 'lake', slain: 'lord', flag: 'ice_shaft', boss: '호수 주인', kind: 'frosthorn', hp: LAKE.LORD_HP, damage: LAKE.LORD_DAMAGE, wake: '⚠ 호수 주인이 깨어났어요! 얼음이 세 갈래로 갈라져요. 사이로 피하세요.',
    loot: LORD_LOOT, chest: LAKE_CHEST_LOOT, tiles: lakeTiles, kinds: ['frosthorn', 0.45, 'cavebear', 0.7, 'beast', 0.85, 'spitter'],
    sealed: '얼음으로 막혀 있어요.', weak: '찬바람이 너무 거세요.', arrive: '얼음 호수예요. 여기서 나는 것은 Lv8부터예요. 갱도와 횃불 곁은 따뜻해요.' },
  { at: HEART, name: '행성의 심장', open: 'heart', slain: 'keeper', flag: 'heart_shaft', boss: '심장지기', kind: 'magmaw', hp: HEART.KEEPER_HP, damage: HEART.KEEPER_DAMAGE, wake: '⚠ 심장지기가 깨어났어요! 불기둥, 갈라지는 땅, 내려찍기를 돌려 써요. 빨간 곳을 피하세요.',
    loot: KEEPER_LOOT, chest: HEART_CHEST_LOOT, tiles: heartTiles, kinds: ['magmaw', 0.5, 'firemane', 0.7, 'cavebear', 0.85, 'frosthorn'],
    sealed: '식은 용암으로 막혀 있어요.', weak: '열기가 너무 뜨거워요.', arrive: '행성의 심장이에요. 여기서 나는 것은 모두 Lv10이에요. 갱도를 벗어나면 뜨거우니 불가죽이나 용암 가죽 옷을 입으세요.' },
];
/** 그 층의 이름. 지하 2층보다 위면 null. */
export const floorName = (layer: number): string | null => FLOORS.find((f) => f.at.LAYER === layer)?.name ?? null;
/** 종류로 알아보는 지하 주인의 이름. */
export const wardenName = (kind: string): string => FLOORS.find((f) => f.kind === kind)?.boss ?? '굴 주인';
