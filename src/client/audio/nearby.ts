import { TileObjectType, type TileCoord, type WorldMap } from '../../core';

/** 둘레에서 나는 소리의 크기(0~1)와 불이 있는 쪽(-1~1). */
export interface Nearby {
  readonly trees: number;
  readonly fire: number;
  readonly firePan: number;
  readonly machines: number;
}

const REACH = 8;
const TREES = new Set([TileObjectType.AlienTree, TileObjectType.GlowTree]);
const MACHINES = new Set([TileObjectType.Core, TileObjectType.Assembler, TileObjectType.AutoMiner, TileObjectType.Gatherer, TileObjectType.ResearchStation, TileObjectType.OutpostCore, TileObjectType.ShieldTower, TileObjectType.RepairTower]);

/** `running`은 그 설비가 이어져 돌아가는지. 멈춘 용광로와 기계는 조용하다. */
export function listenAround(world: Pick<WorldMap, 'getTile'>, ear: { readonly x: number; readonly y: number; readonly layer: number }, running: (coord: TileCoord) => boolean): Nearby {
  let trees = 0, fire = 0, side = 0, machines = 0;
  const cx = Math.floor(ear.x), cy = Math.floor(ear.y);
  for (let y = cy - REACH; y <= cy + REACH; y++) for (let x = cx - REACH; x <= cx + REACH; x++) {
    const { object } = world.getTile({ x, y, layer: ear.layer });
    if (object === TileObjectType.None) continue;
    const dx = x + 0.5 - ear.x, close = 1 - Math.hypot(dx, y + 0.5 - ear.y) / REACH;
    if (close <= 0) continue;
    const coord = { x, y, layer: ear.layer };
    if (TREES.has(object)) trees += close;
    else if (object === TileObjectType.Torch || (object === TileObjectType.Furnace && running(coord))) {
      const heat = close ** 2 * (object === TileObjectType.Furnace ? 1 : 0.6);
      fire += heat;
      side += heat * dx / REACH;
    } else if (MACHINES.has(object) && (object === TileObjectType.Core || running(coord))) machines += close ** 2 * 0.6;
  }
  return { trees: Math.min(1, trees / 6), fire: Math.min(1, fire), firePan: fire ? side / fire : 0, machines: Math.min(1, machines) };
}
