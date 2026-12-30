import {
  getItemDefinition, getObjectDefinition, ItemCategory, TileObjectType, ToolKind, type GameSimulation,
} from '../../core';
import { nearestGatherable } from './gatherWalk';
import { isInteractable } from './touchControls';

/** 마우스 없이 F·G로 조작하는 중인지. 마우스를 움직이면 꺼진다. */
let keyboardMode = false;
export const isKeyboardMode = (): boolean => keyboardMode;
export const setKeyboardMode = (on: boolean): void => { keyboardMode = on; };

export interface Point { readonly x: number; readonly y: number }
export type KeyAimKind = 'primary' | 'interact' | 'idle' | 'skill';

const WEAPON_AIM_RANGE = 9;
/** 가리키는 곳 없이 채집할 때 찾는 거리. */
export const KEY_GATHER_RANGE = 5;

/** 키를 누르고 있는 동안 캐던 칸을 계속 겨누도록 기억한다. */
let mining: Point | null = null;
let miningFacing = '';

/** 마우스 대신 겨눌 곳. 바라보는 쪽을 먼저 고른다. */
export function keyboardAim(sim: GameSimulation, facing: Point, kind: KeyAimKind): Point {
  const p = sim.player;
  const length = Math.hypot(facing.x, facing.y) || 1;
  const fx = facing.x / length;
  const fy = facing.y / length;
  const held = getItemDefinition(p.inventory.getSlot(p.selectedHotbarSlot).id);
  const front = { x: Math.floor(p.x) + Math.round(fx) + .5, y: Math.floor(p.y) + Math.round(fy) + .5 };
  /** 가까울수록, 바라보는 쪽일수록 작다. */
  const score = (point: Point): number => {
    const dx = point.x - p.x;
    const dy = point.y - p.y;
    const distance = Math.hypot(dx, dy);
    return distance + (distance ? (1 - (dx * fx + dy * fy) / distance) * 1.2 : 0);
  };
  const objectAt = (point: Point): TileObjectType => {
    const tile = { x: Math.floor(point.x), y: Math.floor(point.y), layer: p.layer };
    return sim.world.isInBounds(tile) ? sim.world.getTile(tile).object : TileObjectType.None;
  };
  const inReach = (point: Point): boolean => (point.x - p.x) ** 2 + (point.y - p.y) ** 2 <= p.reach * p.reach;
  const nearestTile = (match: (object: TileObjectType) => boolean): Point | null => {
    const reach = Math.ceil(p.reach);
    let best: Point | null = null;
    for (let y = Math.floor(p.y) - reach; y <= Math.floor(p.y) + reach; y++) {
      for (let x = Math.floor(p.x) - reach; x <= Math.floor(p.x) + reach; x++) {
        const point = { x: x + .5, y: y + .5 };
        if (inReach(point) && match(objectAt(point)) && (!best || score(point) < score(best))) best = point;
      }
    }
    return best;
  };
  const usable = (): Point | null => nearestTile((object) => isInteractable(object) && !(object === TileObjectType.CabinLocker && sim.lessonOf() === 'talk'));
  const work = (): Point => {
    if (held.category === ItemCategory.Weapon) {
      let target: Point | null = null;
      for (const foe of [
        ...sim.enemies.filter((e) => e.layer === p.layer && !e.burrowed && e.hp > 0),
        ...sim.nests.filter((n) => n.layer === p.layer && n.hp > 0),
      ]) {
        if (Math.hypot(foe.x - p.x, foe.y - p.y) <= WEAPON_AIM_RANGE && (!target || score(foe) < score(target))) target = foe;
      }
      return target ?? { x: p.x + fx * 2, y: p.y + fy * 2 };
    }
    // 설치와 렌치·삽은 엉뚱한 칸을 건드리지 않게 바로 앞 칸만 쓴다.
    if (held.category === ItemCategory.Placeable || held.toolKind === ToolKind.Wrench || held.toolKind === ToolKind.Shovel) return front;
    // 도구는 가방에만 있어도 채집에 쓰인다.
    const known = new Map<TileObjectType, boolean>();
    const minable = (object: TileObjectType): boolean => {
      if (object === TileObjectType.None) return false;
      const old = known.get(object);
      if (old !== undefined) return old;
      const def = getObjectDefinition(object);
      const can = !def.isPlayerBuilt && def.maxHp > 0 && def.primaryDrop !== 0 && sim.canGather(object, p.id);
      known.set(object, can);
      return can;
    };
    const turned = miningFacing !== `${facing.x},${facing.y}`;
    miningFacing = `${facing.x},${facing.y}`;
    if (kind !== 'primary' || turned || !mining || !inReach(mining) || !minable(objectAt(mining))) mining = nearestTile(minable);
    // 캘 것이 없을 때 앞의 내 설비를 때리지 않는다.
    const ahead = objectAt(front);
    return mining ?? (ahead !== TileObjectType.None && getObjectDefinition(ahead).isPlayerBuilt ? { x: p.x, y: p.y } : front);
  };

  if (kind === 'primary') return work();
  // 렌치의 상호작용은 회수라서 바로 앞 칸만 고른다.
  if (held.toolKind === ToolKind.Wrench) return front;
  /** 원정지의 상자·문, 낮 사건, 도담. */
  const mark = (): Point | null => p.layer !== 0 ? null : [...sim.siteMarks.filter((m) => m.kind !== 'trap'), ...sim.dayEvents]
    .filter((m) => Math.hypot(m.x - p.x, m.y - p.y) <= (m.kind === 'dodam' ? 1.8 : 2.5)).sort((a, b) => score(a) - score(b))[0] ?? null;
  if (kind === 'interact') return sim.weakBeastNear() ?? mark() ?? usable() ?? nearestGatherable(sim, KEY_GATHER_RANGE) ?? front;
  // 아무것도 안 누를 때: 곁에 설비가 있으면 그것을, 아니면 캘 것을 표시한다.
  const near = usable();
  return near && Math.hypot(near.x - p.x, near.y - p.y) <= 2 ? near : work();
}
