import { describe, expect, it } from 'vitest';
import { CAT_IDS, CAT_TOP, CAT_XP, GameSimulation, NEW_WORLD_LAYOUT, TileObjectType, catLevelOf, catXpFor, createTileWithObject, deserializeSimulation, serializeSimulation } from '../src/core';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.player.inventory.replaceAllSlots([]);
  return sim;
};
const reload = (sim: GameSimulation) => deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));

describe('스킬 12분류', () => {
  it('분류는 12개이고 60레벨까지 오른다', () => {
    expect(CAT_IDS).toHaveLength(12);
    expect([catLevelOf(0), catLevelOf(catXpFor(15)), catLevelOf(1e12)]).toEqual([1, 15, CAT_TOP]);
  });

  it('근접과 활은 다른 분류에 쌓이고 저장해도 남는다', () => {
    const sim = world(), p = sim.player;
    const foe = () => { const e = sim.spawnEnemy('beast', p.x + 0.9, p.y, 0, { isNestGuard: true }); e.hp = e.maxHp = 1000; e.wild = true; return e; };
    const a = foe();
    sim['strikeByHand'](p, a, 40, 1, 0, false, undefined);
    expect(sim.catXp('melee')).toBeGreaterThan(0);
    expect(sim.catXp('ranged')).toBe(0);
    const b = foe();
    sim['shooting'] = true; b.lastBy = p.id; sim['damageEnemy'](b, 40, 1, 0, false, undefined, true); sim['shooting'] = false;
    expect(sim.catXp('ranged')).toBeGreaterThan(0);
    expect(reload(sim).catXp('melee')).toBe(sim.catXp('melee'));
  });

  it('맞으면 방어가, 지하에 있으면 생존이 오른다', () => {
    const sim = world(), p = sim.player;
    p.invulnTimer = 0;
    sim.damagePlayer(20);
    expect(sim.catXp('defense')).toBeGreaterThan(0);
    expect(sim.catXp('survival')).toBe(0);
    p.layer = -1;
    sim['tickClimate'](p, 10);
    expect(sim.catXp('survival')).toBeCloseTo(CAT_XP.SURVIVE * 10);
  });

  it('텃밭에 처음 심을 때만 농사가 오른다', () => {
    const sim = world(), p = sim.player, at = { x: Math.floor(p.x) + 1, y: Math.floor(p.y), layer: 0 };
    sim.world.setTile(at, createTileWithObject(sim.world.getTile(at).ground, sim.world.getTile(at).biome, TileObjectType.Planter));
    sim['usePlanter'](p, at);
    sim['usePlanter'](p, at);
    expect(sim.catXp('farm')).toBe(CAT_XP.PLANT);
  });
});
