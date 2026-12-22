import { ItemId } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';

export const DRONE_COST = [
  { id: ItemId.Wood, need: 30 },
  { id: ItemId.Stone, need: 20 },
  { id: ItemId.CopperIngot, need: 5 },
] as const;
/** 드론이 모으는 것. 구리는 모으지 않는다. */
export const DRONE_GOODS = [ItemId.Wood, ItemId.Stone, ItemId.Fiber] as const;
export const DRONE_PER_SECOND = 2 / 60;
export const DRONE_CAP = 200;
/** 격납고 자리는 코어에서 오른쪽으로 세 칸이다. */
export const HANGAR_OFFSET = { x: 3, y: 0 } as const;

export interface DroneHangarState {
  readonly coord: TileCoord;
  stock: [number, number, number];
  /** 한 가지에 집중할 자원. None이면 골고루. */
  focus: ItemId;
  /** 다음 한 개까지 모인 양(0~1). */
  carry: number;
}

export const droneTotal = (hangar: DroneHangarState): number => hangar.stock.reduce((sum, n) => sum + n, 0);

/** seconds만큼 드론이 일한다. 상한에서 멈추고, 새로 모은 개수를 돌려준다. */
export function advanceDrones(hangar: DroneHangarState, seconds: number): number {
  const room = DRONE_CAP - droneTotal(hangar);
  if (room <= 0 || !(seconds > 0)) { if (room <= 0) hangar.carry = 0; return 0; }
  const worked = hangar.carry + seconds * DRONE_PER_SECOND;
  // 부동소수 오차로 마지막 한 개가 밀리지 않게 한다.
  const gained = Math.min(room, Math.floor(worked + 1e-9));
  hangar.carry = gained === room ? 0 : Math.max(0, worked - gained);
  const focus = DRONE_GOODS.indexOf(hangar.focus as typeof DRONE_GOODS[number]);
  for (let i = 0; i < gained; i++) {
    const slot = focus >= 0 ? focus : hangar.stock.indexOf(Math.min(...hangar.stock));
    hangar.stock[slot]!++;
  }
  return gained;
}
