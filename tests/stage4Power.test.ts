import './classicRules';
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

  it('powers consumers fully when supply covers demand', () => {
    const g = new PowerGrid();
    line(g);
    g.addLink('core', 'relay');
    g.addLink('relay', 'turret');
    g.tick(1);
    expect(g.satisfactionOf('turret')).toBeCloseTo(1);
    expect(g.getComponents()).toHaveLength(1);
  });

  it('browns out proportionally when demand exceeds supply', () => {
    const g = new PowerGrid();
    line(g);
    g.addNode({ id: 't2', kind: 'consumer', x: 8, y: 2, demandWatts: 40 });
    g.addLink('core', 'relay');
    g.addLink('relay', 'turret');
    g.addLink('relay', 't2');
    g.tick(1);
    // 공급 40W, 수요 5+20+40=65W
    expect(g.satisfactionOf('turret')).toBeCloseTo(40 / 65, 3);
  });

  it('isolates a consumer cut off from any generator', () => {
    const g = new PowerGrid();
    line(g);
    g.addLink('core', 'relay');
    g.tick(1);
    expect(g.satisfactionOf('turret')).toBe(0); // 발전원과 끊어진 설비는 전력을 받지 못한다
    expect(g.satisfactionOf('relay')).toBe(1);
  });

  it('charges a battery with surplus and discharges it during a deficit', () => {
    const g = new PowerGrid();
    g.addNode({ id: 'core', kind: 'core', x: 0, y: 0, supplyWatts: 40 });
    g.addNode({ id: 'bat', kind: 'battery', x: 3, y: 0 });
    g.addNode({ id: 'load', kind: 'consumer', x: 6, y: 0, demandWatts: 0 });
    g.addLink('core', 'bat');
    g.addLink('core', 'load');
    g.tick(10); // 잉여 40W로 10초 충전
    expect(g.nodes.get('bat')?.storedWs).toBeCloseTo(400, 0);

    g.setDemand('load', 80); // 수요 80W > 공급 40W, 배터리가 40W 보충
    g.tick(5);
    expect(g.satisfactionOf('load')).toBeCloseTo(1, 3);
    expect(g.nodes.get('bat')?.storedWs).toBeCloseTo(400 - 200, 0);
  });

  it('breaks an overloaded copper wire after 3s, but a fuse trips in 0.5s', () => {
    const plain = new PowerGrid();
    plain.addNode({ id: 'gen', kind: 'generator', x: 0, y: 0, supplyWatts: 200 });
    plain.addNode({ id: 'load', kind: 'consumer', x: 4, y: 0, demandWatts: 150 });
    plain.addLink('gen', 'load', 'copper', false); // 150W > 구리선 100W
    expect(plain.tick(1)).toHaveLength(0);
    expect(plain.tick(1)).toHaveLength(0);
    const ev = plain.tick(1.01);
    expect(ev).toHaveLength(1);
    expect(ev[0].reason).toBe('overload');
    expect(plain.links.size).toBe(0);

    const fused = new PowerGrid();
    fused.addNode({ id: 'gen', kind: 'generator', x: 0, y: 0, supplyWatts: 200 });
    fused.addNode({ id: 'load', kind: 'consumer', x: 4, y: 0, demandWatts: 150 });
    fused.addLink('gen', 'load', 'copper', true);
    expect(fused.tick(0.3)).toHaveLength(0);
    const ev2 = fused.tick(0.3);
    expect(ev2[0]?.reason).toBe('fuse');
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

  it('removing a node drops its wires and splits the network', () => {
    const g = new PowerGrid();
    line(g);
    g.addLink('core', 'relay');
    g.addLink('relay', 'turret');
    const ev = g.removeNode('relay');
    expect(ev).toHaveLength(2);
    g.tick(1);
    expect(g.getComponents()).toHaveLength(2);
  });
});

// ───────────── 시뮬레이션 연동 (4a) ─────────────
import {
  BALANCE,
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

function enemyAt(sim: GameSimulation, x: number, y: number): void {
  sim.enemies.push({
    id: 9000 + sim.enemies.length,
    kind: 'charger',
    x,
    y,
    layer: 0,
    vx: 0,
    vy: 0,
    hp: 15,
    maxHp: BALANCE.CHARGER_MAX_HP,
    radius: BALANCE.CHARGER_RADIUS,
    speed: 0,
    attackDamage: 0,
    attackCooldown: 99,
    attackTimer: 0,
    hurtFlashTimer: 0,
    facingX: -1,
  });
}

describe('Power in the simulation (stage 4a)', () => {
  it('an unpowered turret does not fire, a powered one does', () => {
    const run = (powered: boolean): number => {
      const sim = new GameSimulation(42);
      if (powered) sim.power.addNode({ id: 'src', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 40 });
      sim.player.inventory.addItem(ItemId.TurretItem, 1);
      sim.player.inventory.addItem(ItemId.BasicAmmo, 5);
      place(sim, ItemId.TurretItem, 2, 0);
      const turret = sim.turrets.get(tileKey({ x: 2, y: 0, layer: 0 }))!;
      turret.ammo = 10;
      enemyAt(sim, 5.5, 0.5);
      for (let i = 0; i < 12; i++) sim.tick(0.05, createEmptyInput());
      return turret.ammo;
    };
    expect(run(false)).toBe(10);
    expect(run(true)).toBeLessThan(10);
  });

  it('relay → generator → turret chain works once wood is loaded with E, and stops when fuel runs out', () => {
    const sim = new GameSimulation(42);
    sim.power.addNode({ id: 'src', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 0 });
    const inv = sim.player.inventory;
    inv.addItem(ItemId.RelayItem, 1);
    inv.addItem(ItemId.GeneratorItem, 1);
    inv.addItem(ItemId.TurretItem, 1);
    inv.addItem(ItemId.Wood, 3);

    place(sim, ItemId.RelayItem, 2, 0);
    place(sim, ItemId.GeneratorItem, 3, 1);
    place(sim, ItemId.TurretItem, 2, 2);
    const turretId = tileKey({ x: 2, y: 2, layer: 0 });
    const genId = tileKey({ x: 3, y: 1, layer: 0 });

    sim.tick(0.1, createEmptyInput());
    expect(sim.power.satisfactionOf(turretId)).toBe(0); // 연료 없음

    // 발전기에 E: 나무 1개 = 20초
    sim.tick(0.02, { ...createEmptyInput(), aimWorldX: 3.5, aimWorldY: 1.5, interactPressed: true });
    expect(sim.generators.get(genId)?.fuelSeconds).toBeGreaterThan(19);
    sim.tick(0.1, createEmptyInput());
    expect(sim.power.satisfactionOf(turretId)).toBeCloseTo(1, 3);
    expect(sim.power.componentOf(genId)?.supplyWatts).toBe(BALANCE.POWER_GENERATOR_WATTS);

    for (let i = 0; i < 25; i++) sim.tick(1, createEmptyInput());
    expect(sim.generators.get(genId)?.fuelSeconds).toBe(0);
    expect(sim.power.satisfactionOf(turretId)).toBe(0);
  });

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
