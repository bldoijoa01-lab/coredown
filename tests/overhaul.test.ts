import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

/** 개편 1단계: 새 월드에서 포탑이 전력·탄약 없이 바로 쏜다. */
describe('overhaul stage 1', () => {
  const world = () => {
    const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    const [x, y] = sim.world.generator.scoutRoute.wreck;
    sim.player.x = x + .5; sim.player.y = y + 1.5;
    sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
    return { sim, core: sim.coreState!.coord };
  };

  it('a freshly placed turret shoots with no wire and no ammo', () => {
    const { sim, core: base } = world();
    const p = sim.player;
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((_, i) =>
      i === p.selectedHotbarSlot ? { id: core.ItemId.TurretItem, count: 1 } : { id: core.ItemId.None, count: 0 }));
    const at = { x: base.x + 2, y: base.y + 2 };
    p.x = at.x + 1.5; p.y = at.y + .5;
    sim.world.setTile({ ...at, layer: 0 }, { ...sim.world.getTile({ ...at, layer: 0 }), object: core.TileObjectType.None });
    sim.tick(.1, { ...core.createEmptyInput(), aimWorldX: at.x + .5, aimWorldY: at.y + .5, primaryPressed: true });
    const turret = [...sim.turrets.values()][0]!;
    expect(turret.ammo).toBe(0);
    sim.spawnEnemy('charger', at.x + 4.5, at.y + .5, 0);
    for (let i = 0; i < 10; i++) sim.tick(.2, core.createEmptyInput());
    expect(turret.ammo).toBe(0);
    expect(turret.targetEnemyId === null && sim.enemies.length > 0).toBe(false);
  });

  it('never runs out of air or food', () => {
    const { sim } = world();
    for (let i = 0; i < 300; i++) sim.tick(1, core.createEmptyInput());
    expect([sim.player.oxygen, sim.player.satiety]).toEqual([sim.player.maxOxygen, core.SATIETY.START]);
  });

  it('keeps parked items out of crafting and parked cards out of the draw', () => {
    const outputs = new core.CraftingSystem().recipes.map((r) => r.outputId);
    for (const id of [core.ItemId.GeneratorItem, core.ItemId.SolarPanelItem, core.ItemId.OxygenTank, core.ItemId.Bread]) expect(outputs).not.toContain(id);
    // 창과 도구는 재료를 골라 만든다.
    expect(outputs).not.toContain(core.ItemId.WoodSpear);
    expect(outputs).not.toContain(core.ItemId.TurretItem);
    for (let night = 1; night < 30; night++) {
      for (const id of core.drawCards([], 4, (salt) => ((salt * 37 + night * 11) % 97) / 97, [], night)) expect(core.isParkedCard(id)).toBe(false);
    }
  });
});

/** 개편 2단계: 건물 목록에서 짓고, 팀 창고를 쓰고, 연결기로 잇는다. */
describe('overhaul stage 2', () => {
  const world = () => {
    const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    const [x, y] = sim.world.generator.scoutRoute.wreck;
    sim.player.x = x + .5; sim.player.y = y + 1.5;
    sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
    giveKits(sim);
    return { sim, base: sim.coreCoord! };
  };
  const clear = (sim: core.GameSimulation, at: core.TileCoord, object = core.TileObjectType.None) =>
    sim.world.setTile(at, { ...sim.world.getTile(at), ground: core.GroundType.Grass, object, objectHp: 100, objectMaxHp: 100 });

  it('builds from the team stock and takes the rest from the bag', () => {
    const fresh = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    fresh['activateShipBase'](fresh.player);
    const sim = fresh, base = sim.coreCoord!;
    const at = { x: base.x + 3, y: base.y + 3, layer: 0 };
    const spot = { x: at.x + 3, y: at.y, layer: 0 };
    clear(sim, at); clear(sim, spot);
    sim.player.x = at.x - .5; sim.player.y = at.y + .5;
    // 제작소는 손으로 바로 만들어 가방에서 꺼내 놓는다.
    sim.stock.set(core.ItemId.Wood, 22);
    sim.stock.set(core.ItemId.Stone, 20);
    for (let i = 0; i < 6; i++) clear(sim, { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 });
    sim.player.x = at.x - 1.5; sim.player.y = at.y + .5;
    expect(sim.tryBuild('workshop', at.x, at.y)).toBe(false);
    expect(sim.orderBuilding('workshop')).toBe(1);
    expect([sim.kitCount('workshop'), sim.stock.get(core.ItemId.Wood), sim.stock.get(core.ItemId.Stone)]).toEqual([1, 2, 0]);
    expect(sim.tryBuild('workshop', at.x, at.y)).toBe(true);
    // 연결기는 제작소 곁에서 예약하고, 창고에 모자란 나무는 가방에서 나간다.
    sim.player.inventory.addItem(core.ItemId.Wood, 10);
    expect(sim.orderBuilding('connector', 2)).toBe(2);
    expect([sim.stock.get(core.ItemId.Wood), sim.player.inventory.countOf(core.ItemId.Wood)]).toEqual([0, 2]);
    expect(sim.cancelOrder('connector')).toBe(true);
    expect(sim.stock.get(core.ItemId.Wood)).toBe(5);
    expect(sim.tryBuild('connector', spot.x, spot.y)).toBe(false);
    for (let i = 0; i < 40; i++) sim.tick(.1, core.createEmptyInput());
    expect(sim.kitCount('connector')).toBe(1);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.kitCount('connector')).toBe(1);
    // 손에 들고 땅을 누르면 놓인다.
    const p = sim.player;
    p.x = spot.x + 1.5; p.y = spot.y + .5;
    const slot = p.inventory.getSlotsSnapshot().findIndex((s) => s.id === core.ItemId.RelayItem);
    p.inventory.swapSlots(slot, p.selectedHotbarSlot);
    sim.tick(.1, { ...core.createEmptyInput(), aimWorldX: spot.x + .5, aimWorldY: spot.y + .5, primaryPressed: true, primaryHeld: true });
    expect(sim.world.getTile(spot).object).toBe(core.TileObjectType.Relay);
    expect(sim.kitCount('connector')).toBe(0);
  });

  it('a turret out of reach waits for a connector', () => {
    const { sim, base } = world();
    const at = { x: base.x + 14, y: base.y, layer: 0 };
    const mid = { x: base.x + 7, y: base.y, layer: 0 };
    clear(sim, at); clear(sim, mid);
    sim['setCoreLevel'](3);
    expect(sim.tryBuild('turret', at.x, at.y)).toBe(true);
    expect(sim.isLinked(at)).toBe(false);
    expect(sim.tryBuild('connector', mid.x, mid.y)).toBe(true);
    expect(sim.isLinked(at)).toBe(true);
  });

  it('hand mining fills the bag and the vein stays', () => {
    const { sim, base } = world();
    const at = { x: base.x + 4, y: base.y + 4, layer: 0 };
    clear(sim, at);
    clear(sim, { ...at, x: at.x + 1 }, core.TileObjectType.CopperOreWall);
    sim.stock.set(core.ItemId.Wood, 60);
    expect(sim.tryBuild('miner', at.x, at.y)).toBe(true);
    const beforeMining = sim.stock.get(core.ItemId.CopperOre)!;
    for (let i = 0; i < 30; i++) sim.tick(.5, core.createEmptyInput());
    expect(sim.stock.get(core.ItemId.CopperOre)).toBeGreaterThan(beforeMining);

    const vein = { x: base.x - 4, y: base.y + 4, layer: 0 };
    clear(sim, vein, core.TileObjectType.CopperOreWall);
    const p = sim.player;
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((_, i) =>
      i === p.selectedHotbarSlot ? { id: core.ItemId.StonePickaxe, count: 1 } : { id: core.ItemId.None, count: 0 }));
    p.x = vein.x + 1.5; p.y = vein.y + .5;
    for (let i = 0; i < 40; i++) sim.tick(.5, { ...core.createEmptyInput(), aimWorldX: vein.x + .5, aimWorldY: vein.y + .5, interactPressed: i < 2 });
    expect(p.inventory.countOf(core.ItemId.CopperOre)).toBeGreaterThan(1);
    expect(sim.world.getTile(vein).object).toBe(core.TileObjectType.CopperOreWall);
    p.x = base.x + 1.5; p.y = base.y + .5;
    const before = sim.stock.get(core.ItemId.CopperOre)!;
    expect(sim.depositStock()).toBeGreaterThan(0);
    expect(sim.stock.get(core.ItemId.CopperOre)).toBeGreaterThan(before);
    expect(p.inventory.countOf(core.ItemId.StonePickaxe)).toBe(1);
  });

  it('takes materials back out of the stock beside the core, never more than fits', () => {
    const { sim, base } = world();
    const p = sim.player, wood = core.ItemId.Wood;
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map(() => ({ id: core.ItemId.None, count: 0 })));
    sim.stock.set(wood, 25);
    p.x = base.x + 1.5; p.y = base.y + .5;
    core.applyClientAction(sim, p.id, { type: 'withdraw_stock', itemId: wood, count: 10 });
    expect([p.inventory.countOf(wood), sim.stock.get(wood)]).toEqual([10, 15]);
    for (const bad of [-5, 0, NaN]) expect(sim.withdrawStock(wood, bad)).toBe(0);
    expect(sim.withdrawStock(core.ItemId.RareOre, 10)).toBe(0);
    expect(sim.withdrawStock(wood, 99)).toBe(15);
    expect([p.inventory.countOf(wood), sim.stock.get(wood)]).toEqual([25, 0]);
    sim.stock.set(wood, 25);
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map(() => ({ id: core.ItemId.StonePickaxe, count: 1 })));
    expect(sim.withdrawStock(wood, 10)).toBe(0);
    expect(sim.stock.get(wood)).toBe(25);
    p.x = base.x + 40;
    expect(sim.withdrawStock(wood, 10)).toBe(0);
  });

  it('keeps the stock through a save', () => {
    const { sim } = world();
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect([...back.stock]).toEqual([...sim.stock]);
  });
});
