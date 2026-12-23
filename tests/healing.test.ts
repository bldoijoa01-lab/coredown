import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

/** 포만감을 끈 규칙에서 체력을 되찾는 방법. */
describe('체력 회복', () => {
  const world = () => {
    const sim = new core.GameSimulation(42, 64);
    sim.damagePlayer(50, sim.player.id, true);
    return sim;
  };
  const run = (sim: core.GameSimulation, seconds: number, input = core.createEmptyInput()) => {
    for (let t = 0; t < seconds; t += .1) sim.tick(.1, input);
  };

  it('comes back after five quiet seconds and stops when hit', () => {
    const sim = world();
    run(sim, 4.5);
    expect(sim.player.hp).toBe(50);
    run(sim, 5.6);
    expect(sim.player.hp).toBeGreaterThan(58);
    sim.damagePlayer(5, sim.player.id, true);
    const hp = sim.player.hp;
    run(sim, 4);
    expect(sim.player.hp).toBe(hp);
    run(sim, 60);
    expect(sim.player.hp).toBe(sim.player.maxHp);
  });

  it('heals at once from food and keeps it when already healthy', () => {
    const sim = world();
    sim.player.inventory.replaceAllSlots(sim.player.inventory.getSlotsSnapshot().map((_, i) => (i ? { id: core.ItemId.None, count: 0 } : { id: core.ItemId.Berry, count: 2 })));
    sim.player.selectedHotbarSlot = 0;
    const eat = () => { sim.tick(.1, { ...core.createEmptyInput(), primaryPressed: true, primaryHeld: true }); run(sim, 1.6); };
    eat();
    expect(sim.player.hp).toBe(65);
    sim.player.hp = sim.player.maxHp;
    eat();
    expect(sim.player.inventory.countOf(core.ItemId.Berry)).toBe(1);
  });
});
