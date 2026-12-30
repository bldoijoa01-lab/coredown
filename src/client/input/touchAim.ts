/** 폰·태블릿의 조준: 걷는 쪽을 바라보고, 큰 버튼을 누르면 할 일을 알아서 고른다(적이 있으면 공격, 없으면 앞의 것 캐기). */
import { ItemCategory, ToolKind, buildingForItem, getItemDefinition, getWeaponByItemId, type GameSimulation } from '../../core';
import { isToolGear } from '../../core/simulation/tools';
import { nearestGatherable } from './gatherWalk';
import { KEY_GATHER_RANGE, keyboardAim, type KeyAimKind, type Point } from './keyboardAim';

/** 몰려온 적은 무기를 들었을 때 이만큼, 야생 동물과 둥지는 무기가 닿는 만큼 가까울 때만 겨눈다. */
const FOE_RANGE = 7, BEAST_RANGE = 3, BOW_RANGE = 9, FIST_RANGE = 2;

export type TouchAct = '공격' | '캐기' | '놓기' | '먹기' | '쓰기' | '고치기' | '파기' | '살펴보기';
export interface TouchPlan { readonly at: Point; readonly act: TouchAct }

/** 큰 버튼을 지금 누르면 할 일과 그 자리. */
export function touchPlan(sim: GameSimulation, facing: Point): TouchPlan {
  const p = sim.player, held = getItemDefinition(p.inventory.getSlot(p.selectedHotbarSlot).id);
  const length = Math.hypot(facing.x, facing.y) || 1, fx = facing.x / length, fy = facing.y / length;
  const ahead = { x: p.x + fx * 2, y: p.y + fy * 2 };
  const far = (o: Point): number => Math.hypot(o.x - p.x, o.y - p.y);
  // 구조선에서는 말을 걸고 살펴보기만 한다.
  if (p.layer > 0) return { at: keyboardAim(sim, facing, 'interact'), act: '살펴보기' };
  if (held.category === ItemCategory.Placeable) {
    // 여러 칸 건물은 내 자리를 덮지 않게 그만큼 앞에 놓는다. 누른 칸이 맨 아랫줄 가운데다.
    const { w, h } = buildingForItem(held.id)?.size ?? { w: 1, h: 1 }, sx = Math.round(fx), sy = Math.round(fy);
    const dx = sx > 0 ? Math.floor((w - 1) / 2) + 1 : sx < 0 ? -(Math.floor(w / 2) + 1) : 0;
    return { at: { x: Math.floor(p.x) + dx + .5, y: Math.floor(p.y) + (sy > 0 ? h : sy) + .5 }, act: '놓기' };
  }
  if (held.category === ItemCategory.Food) return { at: ahead, act: '먹기' };
  if (isToolGear(held.id)) return { at: ahead, act: '쓰기' };
  if (held.toolKind === ToolKind.Wrench || held.toolKind === ToolKind.Shovel) return { at: keyboardAim(sim, facing, 'primary'), act: held.toolKind === ToolKind.Wrench ? '고치기' : '파기' };
  /** 가까울수록, 바라보는 쪽일수록 작다. */
  const score = (o: Point): number => { const d = far(o); return d + (d ? (1 - ((o.x - p.x) * fx + (o.y - p.y) * fy) / d) * 1.2 : 0); };
  const weapon = held.category === ItemCategory.Weapon, reach = !weapon ? FIST_RANGE : getWeaponByItemId(held.id)?.kind === 'ranged' ? BOW_RANGE : BEAST_RANGE;
  const foe = [
    ...sim.enemies.filter((e) => e.layer === p.layer && !e.burrowed && e.hp > 0 && far(e) <= (weapon && !e.wild ? Math.max(FOE_RANGE, reach) : reach)),
    ...sim.nests.filter((n) => n.layer === p.layer && n.hp > 0 && far(n) <= reach),
  ].sort((a, b) => score(a) - score(b))[0];
  if (foe) return { at: { x: foe.x, y: foe.y }, act: '공격' };
  // 캐던 것이 있으면 그것을 계속 겨눈다. 다시 누르면 남은 것을 모두 예약한다.
  const g = p.gather, body = g && !g.tile ? sim.carcasses.find((c) => c.id === g.carcass) : null;
  if (g?.tile) return { at: { x: g.tile.x + .5, y: g.tile.y + .5 }, act: '캐기' };
  const near = body ?? sim.carcasses.filter((c) => c.layer === p.layer && far(c) <= p.reach - .5).sort((a, b) => score(a) - score(b))[0];
  if (near) return { at: { x: near.x, y: near.y }, act: '캐기' };
  const node = nearestGatherable(sim, KEY_GATHER_RANGE, { x: fx, y: fy });
  return node ? { at: node, act: '캐기' } : { at: ahead, act: '공격' };
}

/** 화면을 짚지 않을 때 겨눌 곳. */
export function touchAim(sim: GameSimulation, facing: Point, kind: KeyAimKind, moving: boolean): Point {
  if (kind === 'interact') return keyboardAim(sim, facing, 'interact');
  if (kind === 'skill') return keyboardAim(sim, facing, 'primary');
  const p = sim.player, { at, act } = touchPlan(sim, facing);
  if (kind === 'primary' || act === '놓기') return at;
  const length = Math.hypot(facing.x, facing.y) || 1, fx = facing.x / length, fy = facing.y / length;
  const dx = at.x - p.x, dy = at.y - p.y, d = Math.hypot(dx, dy);
  // 서 있을 때만 바로 앞의 것을 짚어 보인다. 걷는 동안에는 늘 걷는 쪽을 본다.
  return p.gather || (!moving && d <= p.reach && dx * fx + dy * fy > d * .5) ? at : { x: p.x + fx * 2, y: p.y + fy * 2 };
}
