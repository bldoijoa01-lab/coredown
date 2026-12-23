import { describe, expect, it } from 'vitest';
import { PowerGrid } from '../src/core/simulation/powerSystem';

function line(grid: PowerGrid): void {
  grid.addNode({ id: 'core', kind: 'core', x: 0, y: 0, supplyWatts: 40 });
  grid.addNode({ id: 'relay', kind: 'relay', x: 5, y: 0, demandWatts: 5 });
  grid.addNode({ id: 'turret', kind: 'consumer', x: 8, y: 0, demandWatts: 20 });
}

describe('PowerGrid (stage 4a)', () => {
  it('links nodes, rejects loops, long links and duplicates', () => {
    const g = new PowerGrid();
    line(g);
    expect(g.addLink('core', 'relay').ok).toBe(true);
    expect(g.addLink('relay', 'turret').ok).toBe(true);
    const loop = g.addLink('core', 'turret');
    expect(loop.ok).toBe(false);
    if (!loop.ok) expect(loop.reason).toBe('loop');
    const dup = g.addLink('relay', 'core');
    expect(dup.ok).toBe(false);
    g.addNode({ id: 'far', kind: 'consumer', x: 100, y: 0, demandWatts: 1 });
    const far = g.addLink('core', 'far');
    expect(far.ok).toBe(false);
    if (!far.ok) expect(far.reason).toBe('too_far');
  });

  it('iron wire carries 300W without breaking', () => {
    const g = new PowerGrid();
    g.addNode({ id: 'gen', kind: 'generator', x: 0, y: 0, supplyWatts: 400 });
    g.addNode({ id: 'load', kind: 'consumer', x: 4, y: 0, demandWatts: 250 });
    g.addLink('gen', 'load', 'iron');
    for (let i = 0; i < 10; i++) expect(g.tick(1)).toHaveLength(0);
    expect(g.links.size).toBe(1);
  });

  it('autoLink connects to the nearest hub and never creates a loop', () => {
    const g = new PowerGrid();
    g.addNode({ id: 'core', kind: 'core', x: 0, y: 0, supplyWatts: 40 });
    g.addNode({ id: 'r1', kind: 'relay', x: 10, y: 0, demandWatts: 5 });
    expect(g.autoLink('r1')?.b).toBe('core');
    g.addNode({ id: 'r2', kind: 'relay', x: 20, y: 0, demandWatts: 5 });
    expect(g.autoLink('r2')?.b).toBe('r1');
    g.addNode({ id: 'far', kind: 'consumer', x: 90, y: 90, demandWatts: 1 });
    expect(g.autoLink('far')).toBeNull();
  });
});

// ───────────── 시뮬레이션 연동 (4a) ─────────────
import {
  GameSimulation,
  ItemId,
  createEmptyInput,
  deserializeSimulation,
  serializeSimulation,
  tileKey,
  type Inventory,
} from '../src/core';

function slotOf(inv: Inventory, id: ItemId): number {
  for (let i = 0; i < inv.slotCount; i++) if (inv.getSlot(i).id === id) return i;
  throw new Error(`item not in inventory: ${id}`);
}

function place(sim: GameSimulation, id: ItemId, x: number, y: number): void {
  sim.tick(0.02, { ...createEmptyInput(slotOf(sim.player.inventory, id)), aimWorldX: x + 0.5, aimWorldY: y + 0.5, primaryPressed: true });
}


describe('Power in the simulation (stage 4a)', () => {

  it('removing the relay re-links orphaned devices to the next hub', () => {
    const sim = new GameSimulation(42);
    sim.power.addNode({ id: 'src', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 40 });
    sim.player.inventory.addItem(ItemId.RelayItem, 2);
    sim.player.inventory.addItem(ItemId.StoneWrench, 1);
    place(sim, ItemId.RelayItem, 2, 0);
    place(sim, ItemId.RelayItem, 2, 2);
    const first = tileKey({ x: 2, y: 0, layer: 0 });
    const second = tileKey({ x: 2, y: 2, layer: 0 });
    expect(sim.power.links.size).toBe(2);
    expect(sim.power.isConnected(second, first)).toBe(true);

    // 렌치로 첫 번째 중계기를 회수하면, 거기 매달려 있던 두 번째 중계기가 코어에 다시 연결된다.
    sim.tick(0.02, {
      ...createEmptyInput(slotOf(sim.player.inventory, ItemId.StoneWrench)),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      interactPressed: true,
    });
    expect(sim.power.nodes.has(first)).toBe(false);
    expect(sim.power.links.size).toBe(1);
    expect(sim.power.isConnected(second, 'src')).toBe(true);
  });

  it('keeps the grid, links and generator fuel across save and load', () => {
    const sim = new GameSimulation(42);
    sim.power.addNode({ id: 'src', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 40 });
    sim.player.inventory.addItem(ItemId.GeneratorItem, 1);
    sim.player.inventory.addItem(ItemId.Wood, 2);
    place(sim, ItemId.GeneratorItem, 2, 0);
    sim.tick(0.02, { ...createEmptyInput(), aimWorldX: 2.5, aimWorldY: 0.5, interactPressed: true });

    const snap = JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'T', worldName: 'T', reason: 'manual' })));
    const loaded = deserializeSimulation(snap);
    const genId = tileKey({ x: 2, y: 0, layer: 0 });
    expect(loaded.generators.get(genId)?.fuelSeconds).toBeGreaterThan(19);
    expect(loaded.power.links.size).toBe(1);
    expect(loaded.power.nodes.has(genId)).toBe(true);
  });
});
