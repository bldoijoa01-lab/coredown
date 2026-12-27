import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

/** 개편 5단계 ②: 낮 사건과 상인. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  sim.timeOfDay = .3;
  sim.tick(.05, core.createEmptyInput());
  return sim;
};
const visit = (sim: core.GameSimulation, kind: core.DayEventKind) => {
  const event = sim.spawnDayEvent(kind)!;
  sim.player.x = event.x - 1; sim.player.y = event.y;
  return event;
};
const use = (sim: core.GameSimulation, e: core.DayEvent) => sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: e.x, aimWorldY: e.y, interactPressed: true });

describe('overhaul stage 5: day events', () => {
  it('pays out a cargo drop once and leaves nothing behind at night', () => {
    const sim = world();
    const wood = sim.stock.get(core.ItemId.Wood) ?? 0;
    use(sim, visit(sim, 'cargo'));
    expect(sim.stock.get(core.ItemId.Wood)).toBe(wood + 60);
    expect(sim.dayEvents).toHaveLength(0);
    sim.spawnDayEvent('meteor');
    sim.timeOfDay = core.NIGHT.DUSK + .01;
    sim.tick(.05, core.createEmptyInput());
    expect(sim.dayEvents).toHaveLength(0);
  });

  it('sells from the team stock and keeps the offer state in a save', () => {
    const sim = world();
    for (const id of [core.ItemId.Wood, core.ItemId.Stone, core.ItemId.IronIngot, core.ItemId.CopperIngot]) sim.stock.set(id, 400);
    const trader = visit(sim, 'merchant');
    const i = trader.offers!.findIndex((o) => o.gain.kind === 'ammo');
    expect(sim.trade(trader.id, i)).toBe(true);
    const gain = trader.offers![i]!.gain;
    if (gain.kind !== 'ammo') throw new Error('탄약 거래가 없어요');
    expect(sim.player.inventory.countOf(core.ROUND_ITEMS[gain.ammo])).toBe(60);
    expect(sim.trade(trader.id, i)).toBe(false);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.dayEvents[0]!.offers![i]!.sold).toBe(true);
  });

  it('lets a led robot repair the base', () => {
    const sim = world();
    sim.coreState!.hp = 10;
    const robot = visit(sim, 'robot');
    use(sim, robot);
    sim.player.x = sim.coreCoord!.x + 2.5; sim.player.y = sim.coreCoord!.y + .5;
    for (let i = 0; i < 100; i++) sim.tick(.1, core.createEmptyInput());
    expect(sim.coreState!.hp).toBe(sim.coreState!.maxHp);
  });
});
