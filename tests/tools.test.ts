import { describe, expect, it } from 'vitest';
import { statXpFor } from '../src/core/simulation/skills';
import * as core from '../src/core';
import { ItemId } from '../src/core/items/itemTypes';
import { serializeSimulation } from '../src/core/persistence/worldSave';
import { TOOL_GEAR_FX } from '../src/core/simulation/tools';

const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return sim;
};
const wear = (sim: core.GameSimulation, id: ItemId) => {
  const p = sim.player;
  p.inventory.addItem(id, 1);
  for (let i = 0; i < p.inventory.slotCount; i++) if (p.inventory.getSlot(i).id === id) p.selectedHotbarSlot = i;
  sim['wearTool'](p);
};

describe('탐험 도구', () => {
  it('wears two at most and gives the oldest back', () => {
    const sim = world();
    for (const id of [ItemId.Backpack, ItemId.Detector, ItemId.RocketBoots]) wear(sim, id);
    expect(sim.player.tools).toEqual([ItemId.Detector, ItemId.RocketBoots]);
    expect(sim.takeOffTool(0)).toBe(true);
    expect([sim.player.tools, sim.player.inventory.countOf(ItemId.Detector)]).toEqual([[ItemId.RocketBoots], 1]);
  });

  it('brings the wearer home with the beacon, then recharges', () => {
    const sim = world(), c = sim.coreCoord!;
    expect(sim.recallBase()).toBe(false);
    wear(sim, ItemId.SignalBeacon);
    Object.assign(sim.player, { x: c.x + 60, y: c.y });
    expect(sim.recallBase()).toBe(true);
    expect([sim.player.x, sim.player.recallCooldown]).toEqual([c.x + 0.5, TOOL_GEAR_FX.RECALL_COOLDOWN]);
    expect(sim.recallBase()).toBe(false);
  });

  it('pays the chip along with the materials and keeps the tools across saves', () => {
    const sim = world(), n = sim['nights']!;
    n.tier = 4; n.data = 1;
    sim.nights!.stats = { [`craft:${sim.player.name}`]: statXpFor(10) };
    sim['nearStations'] = () => new Set(['workshop']);
    sim.stock.set(ItemId.Wood, 100); sim.stock.set(ItemId.IronIngot, 100);
    Object.defineProperty(sim, 'era', { get: () => 2 });
    sim.stock.set(ItemId.Hide, 20);
    expect(sim.tryAssemble('backpack', [ItemId.Hide, ItemId.Hide])).toBe(true);
    expect(sim.chips).toBe(0);
    // 제작소가 다 만든 것과 같다. 배낭이 무엇으로 만들어졌는지는 벗어도 남는다.
    const { forge } = sim.nights!.orders!.pop()!;
    sim.player.inventory.addStack({ id: ItemId.Backpack, count: 1, forge });
    wear(sim, ItemId.Backpack);
    const saved = serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' });
    expect(saved.players.find((p) => p.id === sim.player.id)!.tools).toEqual([ItemId.Backpack]);
    sim.takeOffTool(0);
    expect(sim.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.Backpack)?.forge).toEqual(forge);
  });
});
