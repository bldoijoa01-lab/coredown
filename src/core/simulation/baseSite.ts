/** 기지 자리 고르기(2026-12-28 사용자 요청): 코어를 세울 자리 둘레에 무엇이 있는지 센다. */
import { TileObjectType } from '../world/types';
import type { BiomeType } from '../world/types';
import type { WorldMap } from '../world/worldMap';

/** 함선에서 코어를 꺼냈다는 기록. */
export const CORE_OUT = 'core:out';
/** 둘러보는 거리(칸). */
export const SITE_RADIUS = 12;

export interface SiteView {
  readonly biome: BiomeType;
  readonly trees: number;
  readonly rocks: number;
  /** 가장 가까운 광맥까지의 칸 수. 둘레에 없으면 null. */
  readonly crystal: number | null;
  readonly iron: number | null;
}

const TREES = new Set([TileObjectType.AlienTree, TileObjectType.GlowTree, TileObjectType.CrystalTree]);

export function surveySite(world: WorldMap, at: { readonly x: number; readonly y: number }): SiteView {
  const found = { trees: 0, rocks: 0, crystal: Infinity, iron: Infinity }, x = Math.floor(at.x), y = Math.floor(at.y);
  for (let dy = -SITE_RADIUS; dy <= SITE_RADIUS; dy++) for (let dx = -SITE_RADIUS; dx <= SITE_RADIUS; dx++) {
    const far = Math.hypot(dx, dy);
    if (far > SITE_RADIUS) continue;
    const { object } = world.getTile({ x: x + dx, y: y + dy, layer: 0 });
    if (TREES.has(object)) found.trees += 1;
    else if (object === TileObjectType.StoneWall) found.rocks += 1;
    else if (object === TileObjectType.CopperOreWall || object === TileObjectType.RichCrystalWall) found.crystal = Math.min(found.crystal, far);
    else if (object === TileObjectType.IronOreWall || object === TileObjectType.RichIronWall) found.iron = Math.min(found.iron, far);
  }
  const near = (far: number): number | null => (Number.isFinite(far) ? Math.round(far) : null);
  return { biome: world.getTile({ x, y, layer: 0 }).biome, trees: found.trees, rocks: found.rocks, crystal: near(found.crystal), iron: near(found.iron) };
}
