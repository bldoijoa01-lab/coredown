/** 풍부한 광맥(2026-12-28 사용자 결정 — '풍부한 광맥을 따로 만들자'): 먼 곳에 드물게 있는 큰 광맥. 보통 광맥처럼 마르지 않고 두 배로 나온다. 값은 초안이다. */
import { BiomeType, TileObjectType } from '../world/types';
import { hash01 } from '../world/worldGenerator';

export const RICH = {
  /** 이만한 땅마다 많아야 하나, 그 가운데 이만큼에만 있다. */
  CELL: 72, CHANCE: 0.8,
  /** 함선과 코어에서 이만큼은 떨어진다. */
  FAR: 45,
  /** 이 안에 오면 신호가 잡히며 자리를 잡는다. 화면에 보이는 곳에서는 솟아나지 않는다. */
  SENSE: 40, HIDE: 24,
  /** 캐는 양. 채굴기도 손도 같다. 손으로 캔 것은 레벨도 하나 높다. */
  YIELD: 2,
  /** 지키는 적: 다가오면 깨어난다. */
  WAKE: 11, GUARDS: 3,
  /** 광맥 셋이 붙어 있고, 둘레는 채굴기를 놓을 수 있게 비운다. */
  VEINS: [[0, 0], [1, 0], [0, -1]], CLEAR: 3,
  TRIES: 24,
} as const;

export interface RichSite { readonly x: number; readonly y: number; readonly object: TileObjectType; readonly cell: string; /** 지키던 적을 쓰러뜨렸다. */ quiet?: boolean }

/** 풍부한 광맥 → 보통 광맥. */
const PLAIN: Partial<Record<TileObjectType, TileObjectType>> = {
  [TileObjectType.RichCrystalWall]: TileObjectType.CopperOreWall,
  [TileObjectType.RichIronWall]: TileObjectType.IronOreWall,
  [TileObjectType.RichTitaniumWall]: TileObjectType.RareOreWall,
};
export const isRich = (object: TileObjectType): boolean => PLAIN[object] !== undefined;
export const RICH_NAMES: Partial<Record<TileObjectType, string>> = {
  [TileObjectType.RichCrystalWall]: '풍부한 크리스탈', [TileObjectType.RichIronWall]: '풍부한 철', [TileObjectType.RichTitaniumWall]: '풍부한 티타늄',
};

/** 그 땅 칸에 풍부한 광맥이 있는가. */
export const hasRich = (cx: number, cy: number, seed: number): boolean => hash01(cx, cy, 0, seed + 8111) < RICH.CHANCE;
/** 그 땅 칸에서 `i`번째로 살펴볼 자리. */
export const richSpot = (cx: number, cy: number, seed: number, i: number): { x: number; y: number } => ({
  x: Math.floor((cx + 0.1 + 0.8 * hash01(cx, cy, i, seed + 8117)) * RICH.CELL), y: Math.floor((cy + 0.1 + 0.8 * hash01(cx, cy, i, seed + 8123)) * RICH.CELL),
});
/** 지대마다 나오는 것. */
export function richKind(biome: BiomeType, roll: number): TileObjectType {
  if (biome === BiomeType.VolcanicZone) return roll < 0.75 ? TileObjectType.RichIronWall : TileObjectType.RichTitaniumWall;
  if (biome === BiomeType.DeepRocks || biome === BiomeType.GlowingForest) return roll < 0.5 ? TileObjectType.RichTitaniumWall : TileObjectType.RichCrystalWall;
  return roll < 0.5 ? TileObjectType.RichCrystalWall : TileObjectType.RichIronWall;
}
