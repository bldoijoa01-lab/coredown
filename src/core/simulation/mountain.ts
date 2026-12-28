/** 바위산 파기: 돌을 캐면 옆에 숨은 광석 덩어리·반짝이는 바위가 드러나고, 드물게 숨은 방이 열린다. 값은 초안이다. */
import { ItemId } from '../items/itemTypes';
import { BiomeType, TileObjectType } from '../world/types';
import { hash01, valueNoise } from '../world/worldGenerator';

/** 손으로 파는 바위. 캐면 없어지고 길이 난다. */
export const DIGGABLE: ReadonlySet<TileObjectType> = new Set([
  TileObjectType.StoneWall, TileObjectType.CoalWall, TileObjectType.TinWall,
  TileObjectType.CrystalLump, TileObjectType.IronLump, TileObjectType.TitaniumLump, TileObjectType.GlitterRock,
]);
/** 숨은 방을 둘러싸는 자연 바위(마르지 않는 광맥까지). */
export const NATURAL_ROCK: ReadonlySet<TileObjectType> = new Set([
  ...DIGGABLE, TileObjectType.CopperOreWall, TileObjectType.IronOreWall, TileObjectType.RareOreWall, TileObjectType.QuartzWall,
  TileObjectType.RichCrystalWall, TileObjectType.RichIronWall, TileObjectType.RichTitaniumWall,
]);

const LUMP_NOISE = 0.77;
const GLITTER_CHANCE = 0.012;
const ROOM_CELL = 13;

/** 이 돌 속에 숨은 것. 시드와 자리로 정해져 누가 언제 캐도 같다. */
export function hiddenIn(x: number, y: number, biome: BiomeType, seed: number): TileObjectType | null {
  if (hash01(x, y, 0, seed + 3301) < GLITTER_CHANCE) return TileObjectType.GlitterRock;
  if (valueNoise(x, y, 0, 0.3, seed + 3307) < LUMP_NOISE) return null;
  // 한 덩어리는 대체로 같은 광석이다.
  const kind = valueNoise(x, y, 0, 0.1, seed + 3313);
  if (biome === BiomeType.DeepRocks || biome === BiomeType.VolcanicZone) return kind > 0.55 ? TileObjectType.TitaniumLump : TileObjectType.IronLump;
  if (biome === BiomeType.ShallowRocks) return kind > 0.55 ? TileObjectType.IronLump : TileObjectType.CrystalLump;
  return TileObjectType.CrystalLump;
}

/** 둘레에 있을 수 있는 숨은 방의 한가운데. 정말 방이 되는지는 둘레가 모두 바위인지로 정한다. */
export function roomCenters(x: number, y: number, seed: number): { x: number; y: number }[] {
  const cx = Math.floor(x / ROOM_CELL), cy = Math.floor(y / ROOM_CELL);
  const out: { x: number; y: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = cx + dx, gy = cy + dy;
    out.push({
      x: gx * ROOM_CELL + Math.floor(hash01(gx, gy, 0, seed + 3323) * ROOM_CELL * 0.999),
      y: gy * ROOM_CELL + Math.floor(hash01(gx, gy, 0, seed + 3329) * ROOM_CELL * 0.999),
    });
  }
  return out;
}

const c = (id: ItemId, count: number) => ({ id, count });
type Loot = readonly { readonly id: ItemId; readonly count: number }[];
/** 반짝이는 바위에서 크리스탈과 함께 쏟아지는 것. */
export function glitterLoot(biome: BiomeType): Loot {
  if (biome === BiomeType.DeepRocks || biome === BiomeType.VolcanicZone) return [c(ItemId.IronOre, 8), c(ItemId.RareOre, 6)];
  return biome === BiomeType.ShallowRocks ? [c(ItemId.IronOre, 8)] : [c(ItemId.Stone, 10), c(ItemId.IronOre, 3)];
}
/** 괴수 핵 같은 희귀 재료는 원정과 보스의 몫이라 넣지 않는다. */
const ROOM_LOOT: readonly Loot[] = [
  [c(ItemId.CopperOre, 25), c(ItemId.IronIngot, 6)],
  [c(ItemId.MechanicalPart, 4), c(ItemId.CopperOre, 15)],
  [c(ItemId.Glass, 6), c(ItemId.IronOre, 15), c(ItemId.MechanicalPart, 2)],
];
export function roomLoot(x: number, y: number, seed: number): Loot {
  return ROOM_LOOT[Math.min(ROOM_LOOT.length - 1, Math.floor(hash01(x, y, 0, seed + 3331) * ROOM_LOOT.length))]!;
}
