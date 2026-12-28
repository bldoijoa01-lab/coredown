import { describe, expect, it } from 'vitest';
import { GameSimulation, HAND_SECONDS, ItemId, NEW_WORLD_LAYOUT, applyStatePacket, buildStatePacket, createEmptyInput } from '../src/core';
import { finishMaking } from './helpers/craft';

const world = () => {
  const sim = new GameSimulation(42, 256, { worldLayout: NEW_WORLD_LAYOUT }), p = sim.player;
  sim['activateShipBase'](p);
  sim.enemies.length = 0;
  for (const id of [ItemId.Wood, ItemId.Stone, ItemId.Fiber]) { sim.stock.set(id, 0); p.inventory.addItem(id, 20); }
  return sim;
};
const spear = (sim: GameSimulation) => sim.tryAssemble('spear', [ItemId.Stone, ItemId.Wood, ItemId.Fiber], []);
const push = { ...createEmptyInput(), moveX: 1, dashPressed: true, primaryPressed: true, primaryHeld: true };

describe('손으로 만들기', () => {
  it('만드는 동안에는 움직이지도 구르지도 못하고, 다 만들면 풀린다', () => {
    const sim = world(), p = sim.player, x = p.x;
    expect(spear(sim)).toBe(true);
    expect([p.inventory.countOf(ItemId.WoodSpear), sim.making()?.id]).toEqual([0, 'arm:spear']);
    for (let t = 0; t < HAND_SECONDS - 0.2; t += 0.05) sim.tick(0.05, push);
    expect([p.x, p.dashTimer, p.isMoving, p.inventory.countOf(ItemId.WoodSpear)]).toEqual([x, 0, false, 0]);
    for (let t = 0; t < 0.4; t += 0.05) sim.tick(0.05, createEmptyInput());
    expect([p.inventory.countOf(ItemId.WoodSpear), sim.making()]).toEqual([1, null]);
    for (let i = 0; i < 6; i++) sim.tick(0.05, { ...createEmptyInput(), moveX: -1 });
    expect(p.x).toBeLessThan(x);
  });

  it('맞거나 그만두면 멈추고 재료를 모두 돌려받는다', () => {
    const sim = world(), p = sim.player, have = () => [ItemId.Wood, ItemId.Stone, ItemId.Fiber].map((id) => sim.teamCount(id)), before = have();
    spear(sim); spear(sim);
    expect(sim.handOrders()).toHaveLength(2);
    expect(have()).not.toEqual(before);
    p.invulnTimer = 0;
    sim.damagePlayer(5, p.id);
    expect([sim.making(), p.inventory.countOf(ItemId.WoodSpear)]).toEqual([null, 0]);
    expect(have()).toEqual(before);
    spear(sim);
    expect(sim.cancelOrder('arm:spear')).toBe(true);
    expect([sim.making(), ...have()]).toEqual([null, ...before]);
  });

  it('건물 예약은 붙들지 않고, 협동의 참가자 화면에서도 묶인다', () => {
    const sim = world(), guest = sim.addOrReconnectPlayer('guest', '친구');
    sim.nights!.orders = [{ id: 'chest', owner: 'guest', left: 9 }];
    expect(sim.making('guest')).toBeNull();
    for (const id of [ItemId.Wood, ItemId.Stone, ItemId.Fiber]) guest.inventory.addItem(id, 5);
    expect(sim.tryAssemble('spear', [ItemId.Stone, ItemId.Wood, ItemId.Fiber], [], 'guest')).toBe(true);
    // 한 사람이 만드는 동안 다른 사람은 자유롭다.
    expect([sim.making()?.id, sim.making('guest')?.id]).toEqual([undefined, 'arm:spear']);
    const mirror = world();
    applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, 'guest'))));
    expect(mirror.making('guest')?.id).toBe('arm:spear');
    // 접속이 끊긴 동안에는 멈춰 있다.
    guest.connected = false;
    const left = sim.making('guest')!.left;
    sim['tickWorkshops'](1);
    expect(sim.making('guest')!.left).toBe(left);
    guest.connected = true;
    finishMaking(sim, 'guest');
    expect(guest.inventory.countOf(ItemId.WoodSpear)).toBe(1);
  });
});
