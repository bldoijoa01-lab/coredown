import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { touchWording } from '../src/client/input/touchControls';
import { growthTask, starterTask, type StarterState } from '../src/client/ui/starterTask';

const { ItemId } = core;
const run = (sim: core.GameSimulation, seconds: number) => { for (let t = 0; t < seconds; t += .1) sim.tick(.1, core.createEmptyInput()); };
const world = (seed: number) => {
  const sim = new core.GameSimulation(seed, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return sim;
};
/** 기지 곁 dx,dy부터 지을 수 있는 자리를 찾아 짓는다. */
const build = (sim: core.GameSimulation, id: string, spots: readonly { x: number; y: number }[]) => {
  // 가방 화면에서 만든 뒤(제작소 말고는 제작소 곁에서) 꺼내 놓는다.
  if (id !== 'workshop') {
    const shop = sim.nights!.workshops![0]!.split(',').map(Number);
    sim.player.x = shop[0]! + 2.5; sim.player.y = shop[1]! + .5;
  }
  expect(sim.orderBuilding(id), id).toBe(1);
  for (let t = 0; t < 1200 && !sim.kitCount(id); t++) sim.tick(.1, core.createEmptyInput());
  const spot = spots.find((c) => !sim.buildProblem(id, { ...c, layer: 0 }));
  expect(spot, id).toBeDefined();
  sim.player.x = spot!.x + (['workshop', 'cannon', 'ammo', 'lab'].includes(id) ? 2.6 : 1.5); sim.player.y = spot!.y + .5;
  expect(sim.tryBuild(id, spot!.x, spot!.y), id).toBe(true);
};
const around = (c: { x: number; y: number }, r: number) => {
  const out: { x: number; y: number }[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) out.push({ x: c.x + dx, y: c.y + dy });
  return out.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
};
const step = (sim: core.GameSimulation) => starterTask({
  hasCore: !!sim.coreCoord, turrets: sim.turrets.size, coreLevel: sim.coreState!.level, flags: sim.guideFlags, players: 1, furnaces: 0, shared: false, geared: false,
  count: (id) => sim.teamCount(id), shipBase: true, moved: true, crates: 0, teamBuild: true, night: sim.isNight(),
  firstNightDone: (sim.nights?.night ?? 1) > 1,
} satisfies StarterState);
const grow = (sim: core.GameSimulation) => growthTask({
  coreLevel: sim.coreState!.level, turrets: sim.turrets.size, labs: sim.researchStations.size, flags: sim.guideFlags,
  ammoBuilt: sim.ammoDepots().length > 0, ammoLoaded: sim.ammoRemaining > 0, count: (id) => sim.teamCount(id),
  era: sim.era, rocketBuilt: !!sim.rocketState,
}).title;

describe('천천히 배우는 첫날', () => {
  it('waits in daylight with no raid until someone has a spear', () => {
    const sim = world(7);
    run(sim, 900);
    expect(sim.timeOfDay).toBeLessThan(core.NIGHT.DUSK);
    expect(sim.day).toBe(1);
    expect(sim.nights!.planned).toBe(false);
    expect(sim.enemies.filter((e) => !e.isNestGuard)).toHaveLength(0);
    expect(sim.coreState!.hp).toBe(sim.coreState!.maxHp);
    expect(sim.callGreatRaid()).toBe(false);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.practicing).toBe(true);
  });

  it('first night is fought with a spear alone, with nothing built', () => {
    for (const seed of [7919, 7919 * 4, 7919 * 11, 42]) {
      const sim = world(seed);
      const base = sim.coreCoord!;
      expect(step(sim)?.step).toBe(3);
      expect(sim.practicing).toBe(true);
      sim.player.inventory.addItem(ItemId.WoodSpear, 1);
      expect(step(sim)?.title).toBe('첫 도구 셋 갖추기');
      for (const id of [ItemId.StonePickaxe, ItemId.StoneAxe]) sim.player.inventory.addItem(id, 1);
      expect(step(sim)?.materials.map((m) => m.have)).toEqual([1, 1, 0]);
      sim.player.inventory.addItem(ItemId.StoneKnife, 1);
      expect(step(sim)?.title).toBe('해 지기 전에 재료 모으기');
      run(sim, .3);
      expect(sim.practicing).toBe(false);
      expect(sim.nights!.planned).toBe(true);
      sim.timeOfDay = core.NIGHT.DUSK;
      expect(step(sim)?.title).toBe('첫 밤은 창으로!');
      sim.player.x = base.x + .5; sim.player.y = base.y + 2;
      let met = 0;
      for (let i = 0; i < 9000 && sim.nights!.night === 1; i++) { sim.tick(.1, core.createEmptyInput()); met = Math.max(met, sim.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer).length); }
      expect(met).toBeGreaterThan(0);
      expect(sim.nights!.night).toBe(2);
      expect(sim.nights!.losses ?? 0).toBe(0);
      expect(step(sim)).toBeNull();
    }
  });

  it('then opens one thing at a time: core → cannon → shared ammo → walls → arrow turret → lab', () => {
    const sim = world(7919);
    const base = sim.coreCoord!;
    const near = around({ x: base.x, y: base.y + 5 }, 6);
    const raise = () => { sim.player.x = base.x + 1.5; sim.player.y = base.y + .5; expect(sim.tryUpgradeCore().ok).toBe(true); };
    for (const id of [ItemId.CopperOre, ItemId.Wood, ItemId.Stone, ItemId.IronOre]) sim.stock.set(id, 500);
    expect(sim.lockedBy('cannon')).toBe('코어 Lv.2');
    expect(grow(sim)).toBe('기지 올리기');
    raise();
    expect(grow(sim)).toBe('제작소 짓기');
    build(sim, 'workshop', around({ x: base.x - 3, y: base.y + 3 }, 3));
    expect(grow(sim)).toBe('첫 대포 세우기');
    build(sim, 'cannon', near);
    expect(grow(sim)).toBe('탄약고 세우기');
    build(sim, 'ammo', near);
    expect(grow(sim)).toBe('포탑 탄약 넣기');
    sim.player.inventory.addItem(ItemId.TurretRounds, 20);
    const depot = sim.ammoDepots()[0]!;
    expect(sim.depositAmmo(depot.x, depot.y)).toBe(true);
    expect(grow(sim)).toBe('벽으로 막아 주기');
    build(sim, 'wood_wall', near);
    expect(grow(sim)).toBe('기지 한 번 더 올리기');
    raise();
    expect(grow(sim)).toBe('화살 포탑 세우기');
    build(sim, 'turret', near);
    expect(grow(sim)).toBe('연구소 짓기');
    build(sim, 'lab', near);
    expect(grow(sim)).toBe('이제부턴 네 마음대로');
    expect(touchWording('제작소 곁에서 C를 눌러')).toContain('가방을 열어');
  });

  it('wakes a downed beginner without waiting for a morning that never comes', () => {
    const sim = world(7);
    sim.damagePlayer(9999, sim.player.id, true);
    expect([sim.player.lifeState, sim.fastForward]).toEqual(['downed', false]);
    run(sim, core.FIRST_DAY.WAKE_SECONDS + 1);
    expect(sim.player.lifeState).toBe('alive');
  });

  it('keeps flame and frost shots behind research', () => {
    const sim = world(7);
    sim['setCoreLevel'](2);
    expect(sim.coreLockedRecipe(sim.crafting.getRecipe('flame_rounds')!)).toBe(true);
    expect(sim.coreLockedRecipe(sim.crafting.getRecipe('turret_rounds')!)).toBe(false);
    sim['setCoreLevel'](1);
    expect([sim.lockedBy('cannon'), sim.lockedBy('turret'), sim.lockedBy('miner')]).toEqual(['코어 Lv.2', '코어 Lv.3', null]);
    expect([sim.lockedBy('stone_wall'), sim.lockedBy('ammo'), sim.lockedBy('lab'), sim.lockedBy('reinforced_wall')]).toEqual(['코어 Lv.2', '코어 Lv.2', '코어 Lv.2', '제련 시대']);
  });

  it('raises the core with resources beside it, opening cannon then arrow turret', () => {
    const sim = world(7);
    const base = sim.coreCoord!;
    sim.player.x = base.x + 1.5; sim.player.y = base.y + .5;
    expect(sim.tryUpgradeCore().reason).toBe('materials');
    for (const id of [ItemId.CopperOre, ItemId.Wood, ItemId.Stone, ItemId.IronOre]) sim.stock.set(id, 200);
    expect(sim.tryUpgradeCore().ok).toBe(true);
    expect([sim.coreState!.level, sim.stock.get(ItemId.CopperOre), sim.stock.get(ItemId.Wood)]).toEqual([2, 170, 150]);
    expect([sim.lockedBy('cannon'), sim.lockedBy('turret')]).toEqual([null, '코어 Lv.3']);
    expect(sim.tryUpgradeCore().ok).toBe(true);
    expect([sim.coreState!.level, sim.stock.get(ItemId.IronOre), sim.lockedBy('turret')]).toEqual([3, 160, null]);
    expect(sim.tryUpgradeCore().reason).toBe('max_level');
  });

  it('연구소 뒤에는 시대마다 새로 열린 것을, 늦게 온 사람에게는 자기 장비를 알려 준다', () => {
    const say = (era: number, rocketBuilt = false) => growthTask({ coreLevel: 3, turrets: 3, labs: 1, flags: new Set(['build:turret']), ammoBuilt: true, ammoLoaded: true, count: () => 0, era, rocketBuilt });
    expect(say(2).how).toContain('고급 제작대');
    expect(say(3).how).toContain('박격포');
    expect(say(4).how).toContain('첨단 제작대');
    expect(say(5).how).toContain('탈출 로켓');
    expect(say(5, true).title).toBe('탈출 로켓 완성하기');
    expect(new Set([1, 2, 3, 4, 5].map((era) => say(era).title)).size).toBe(5);
    const late: StarterState = { hasCore: true, turrets: 0, coreLevel: 1, flags: new Set(), players: 2, furnaces: 0, shared: true, geared: false, count: () => 0, shipBase: true, moved: true, crates: 0, teamBuild: true, firstNightDone: true };
    expect(starterTask(late)?.title).toBe('합류 준비: 창 만들기');
    expect(starterTask({ ...late, shared: false })).toBeNull();
    expect(starterTask({ ...late, geared: true })).toBeNull();
  });
});
