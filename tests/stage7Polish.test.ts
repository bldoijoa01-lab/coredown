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

  it('emits weaponId on ShotEvent for Shotgun and BoltRifle player shots', () => {
    const sim = new GameSimulation(751);
    const shots: ShotEvent[] = [];
    sim.onShot((ev) => shots.push(ev));

    sim.player.inventory.addItem(ItemId.Shotgun, 1);
    sim.player.inventory.addItem(ItemId.ShotgunAmmo, 4);
    sim.player.inventory.addItem(ItemId.BoltRifle, 1);
    sim.player.inventory.addItem(ItemId.BasicAmmo, 4);

    // Fire Shotgun (only 1 ShotEvent emitted across pellets)
    const shotgunSlot = slotOf(sim.player.inventory, ItemId.Shotgun);
    sim.tick(0.02, {
      ...createEmptyInput(shotgunSlot),
      aimWorldX: sim.player.x + 5,
      aimWorldY: sim.player.y,
      primaryPressed: true,
    });
    expect(shots.length).toBe(1);
    expect(shots[0].source).toBe('player');
    expect(shots[0].weaponId).toBe('shotgun');

    // Wait out cooldown and fire BoltRifle
    sim.tick(1.5, createEmptyInput());
    const rifleSlot = slotOf(sim.player.inventory, ItemId.BoltRifle);
    sim.tick(0.02, {
      ...createEmptyInput(rifleSlot),
      aimWorldX: sim.player.x + 5,
      aimWorldY: sim.player.y,
      primaryPressed: true,
    });
    expect(shots.length).toBe(2);
    expect(shots[1].source).toBe('player');
    expect(shots[1].weaponId).toBe('bolt_rifle');
  });
});
