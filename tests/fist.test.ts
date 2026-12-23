import { describe, expect, it } from 'vitest';
import { FIST, GameSimulation, ItemId, NEW_WORLD_LAYOUT, createEmptyInput } from '../src/core';

const setup = (dx: number) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const e = sim.spawnEnemy('grazer', sim.player.x + dx, sim.player.y, 0, { isNestGuard: true });
  e.wild = true;
  e.speed = 0;
  const punch = (slot = 9) => sim.tick(0.05, { ...createEmptyInput(), primaryHeld: true, primaryPressed: true, aimWorldX: e.x, aimWorldY: e.y, selectedHotbarSlot: slot });
  return { sim, e, punch };
};

describe('맨손 공격', () => {
  it('hits an adjacent enemy with an empty hand', () => {
    const { e, punch } = setup(1);
    punch();
    expect(e.hp).toBe(e.maxHp - FIST.damage);
    expect(e.hunted).toBe(true);
  });

  it('also works with a tool in hand, but not out of reach', () => {
    const { sim, e, punch } = setup(1);
    sim.player.inventory.setSlot(0, { id: ItemId.StonePickaxe, count: 1 });
    punch(0);
    expect(e.hp).toBe(e.maxHp - FIST.damage);
    const far = setup(3);
    far.punch();
    expect(far.e.hp).toBe(far.e.maxHp);
  });
});
