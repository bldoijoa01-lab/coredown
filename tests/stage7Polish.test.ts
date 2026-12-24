import { describe, expect, it } from 'vitest';
import {
  GameSimulation,
  ItemId,
  createEmptyInput,
  type Inventory,
  type ShotEvent,
} from '../src/core';

function slotOf(inv: Inventory, id: ItemId): number {
  for (let i = 0; i < inv.slotCount; i++) {
    if (inv.getSlot(i).id === id) return i;
  }
  throw new Error(`Item not found in inventory: ${id}`);
}



describe('v0.7 polish — advanced 800W wire & weapon ShotEvent metadata', () => {

  it('emits weaponId on ShotEvent for player arrows', () => {
    const sim = new GameSimulation(751);
    const shots: ShotEvent[] = [];
    sim.onShot((ev) => shots.push(ev));
    sim.player.inventory.addItem(ItemId.Bow, 1);
    sim.player.inventory.addItem(ItemId.Arrow, 4);
    const bow = slotOf(sim.player.inventory, ItemId.Bow);
    sim.tick(0.02, { ...createEmptyInput(bow), aimWorldX: sim.player.x + 5, aimWorldY: sim.player.y, primaryPressed: true });
    expect(shots.map((s) => [s.source, s.weaponId])).toEqual([['player', 'bow']]);
    expect(sim.player.inventory.countOf(ItemId.Arrow)).toBe(3);
  });
});
