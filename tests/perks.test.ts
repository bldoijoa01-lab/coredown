import { setLevel } from './statHelper';
import { ENH } from '../src/core/simulation/skillBook';
import { describe, expect, it } from 'vitest';
import {
  BUILD_FX, CORE_FORTIFY_COST, CORE_LEVELS, GATHER_FX, GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createTileWithObject, deserializeSimulation,
  findBuilding, serializeSimulation, thriftCost,
} from '../src/core';
import { applyClientAction } from '../src/core/net/mirrorState';
import { carcassYields, perkYields } from '../src/core/simulation/gathering';
import { DEFENSE } from '../src/core/simulation/build';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.player.inventory.replaceAllSlots([]);
  sim.enemies.length = 0;
  return sim;
};
/** 코어 곁의 빈 땅. */
const spot = (sim: GameSimulation, dx = 3, dy = 3) => {
  const at = { x: sim.coreCoord!.x + dx, y: sim.coreCoord!.y + dy, layer: 0 };
  for (let y = -2; y <= 1; y++) for (let x = -1; x <= 2; x++) {
    const c = { x: at.x + x, y: at.y + y, layer: 0 }, tile = sim.world.getTile(c);
    if (sim.world.anchorOf(c).x === c.x) sim.world.setTile(c, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
  }
  sim.player.x = at.x + 0.5; sim.player.y = at.y + 2.5;
  return at;
};
const place = (sim: GameSimulation, id: string, at: { x: number; y: number }) => {
  sim.player.inventory.addItem(findBuilding(id)!.item, 1);
  expect(sim.tryBuild(id, at.x, at.y), id).toBe(true);
};
const count = (list: readonly { id: ItemId; count: number; chance?: number }[], id: ItemId) => list.find((y) => y.id === id);

describe('채집 해금', () => {
  it('레벨마다 가죽·발톱·괴수 핵·보스 부위가 늘고, 가끔 나오는 것과 보스 부위는 두 배가 아니다', () => {
    const beast = carcassYields('beast'), tank = carcassYields('tank'), boss = carcassYields('tank', false, 'charge');
    const at = (level: number) => perkYields(beast, level, { kind: 'beast' });
    expect([count(at(4), ItemId.Hide)!.count, count(at(5), ItemId.Hide)!.count, count(at(30), ItemId.Hide)!.count]).toEqual([1, 2, 4]);
    expect([count(at(14), ItemId.Claw)!.count, count(at(15), ItemId.Claw)!.count]).toEqual([2, 3]);
    expect([count(at(14), ItemId.Fang)!.chance, count(at(15), ItemId.Fang)!.chance]).toEqual([0.6, undefined]);
    const core = (level: number) => count(perkYields(tank, level, { kind: 'tank' }), ItemId.NestCrystal)!;
    expect(core(19).chance).toBe(0.1);
    expect(core(30)).toMatchObject({ count: 1, chance: 0.1 + GATHER_FX.RARE });
    // 쏘아 잡아 꼭 나오는 괴수 핵도 한 개다.
    expect(count(perkYields(carcassYields('tank', false, undefined, 'shot'), 30, { kind: 'tank' }), ItemId.NestCrystal)).toEqual({ id: ItemId.NestCrystal, count: 1 });
    const horn = (level: number) => count(perkYields(boss, level, { kind: 'tank', boss: 'charge' }), ItemId.ChargeHorn)!.count;
    expect([horn(1), horn(25), horn(30)]).toEqual([1, 2, 2]);
    expect(count(perkYields(carcassYields('charger', true), 20, { kind: 'charger', leader: true }), ItemId.NestCrystal)!.chance).toBe(GATHER_FX.RARE);
  });

  it('손으로 캔 것은 보여 준 수만큼, 30이면 두 배로 들어온다', () => {
    const dig = (level: number) => {
      const sim = world(), at = spot(sim), p = sim.player, tile = sim.world.getTile(at);
      setLevel(sim, 'gather', level);
      setLevel(sim, 'butcher', level);
      sim['gatherRolls'] = 0;
      sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.IronOreWall));
      p.inventory.setSlot(p.selectedHotbarSlot, { id: ItemId.IronPickaxe, count: 1 });
      expect(sim['startTileGather'](p, at)).toBe(true);
      const shown = sim.gatherInfo(p.gather!)!.items;
      sim['nestRand'] = () => 0.999;
      sim['destroyTileObject'](at, p);
      return { shown: count(shown, ItemId.IronOre)!.count, got: p.inventory.countOf(ItemId.IronOre), fine: count(shown, ItemId.FineIron)!.chance! };
    };
    const low = dig(1), nine = dig(9), ten = dig(10), top = dig(30);
    expect(low.got).toBe(low.shown);
    expect(top.shown).toBe(low.shown * 2);
    expect(top.got).toBe(top.shown);
    expect(ten.fine - nine.fine).toBeCloseTo(GATHER_FX.ORE);
  });
});

describe('건설 해금', () => {
  it('5부터 빨리 고친다', () => {
    const sim = world();
    setLevel(sim, 'build', 4);
    expect(sim['repairScale'](sim.player.id)).toBe(1);
    setLevel(sim, 'build', 5);
    expect(sim['repairScale'](sim.player.id)).toBeCloseTo(BUILD_FX.REPAIR);
  });

  it('함정은 10부터 놓으면 저절로, 있던 것은 우클릭으로 둘레까지 손본다', () => {
    const sim = world(), at = spot(sim), next = { ...at, x: at.x + 1 };
    place(sim, 'spikes', at); place(sim, 'bog', next);
    expect(sim.tryTune(at.x, at.y)).toBe(false);
    setLevel(sim, 'build', 10);
    applyClientAction(sim, sim.player.id, { type: 'tune_building', x: at.x, y: at.y });
    expect([sim.world.getTile(at).tuned, sim.world.getTile(next).tuned]).toEqual([true, true]);
    expect(sim.tryTune(at.x, at.y)).toBe(false);
    const e = sim.spawnEnemy('charger', at.x + 0.5, at.y + 0.5, 0, {});
    e.hp = e.maxHp = 1000;
    sim['tickDefenseBuildings'](0.1);
    expect(1000 - e.hp).toBe(DEFENSE.SPIKE_DAMAGE * BUILD_FX.SPIKE);
    e.x = next.x + 0.5;
    expect(sim['bogSpeed'](e)).toBe(BUILD_FX.BOG);
    // 저장과 협동 화면에도 남고, 철거하면 빈 땅에 남지 않는다.
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(loaded.world.getTile(at).tuned).toBe(true);
    sim['destroyTileObject'](at, sim.player);
    expect(sim.world.getTile(at).tuned).toBeUndefined();
    setLevel(sim, 'build', 1);
    place(sim, 'spikes', at);
    expect(sim.world.getTile(at).tuned).toBeUndefined();
    setLevel(sim, 'build', 10);
    sim['destroyTileObject'](at, sim.player);
    place(sim, 'spikes', at);
    expect(sim.world.getTile(at).tuned).toBe(true);
  });

  it('15부터 지은 건물이 튼튼하고, 벽을 바꾸거나 되살려도 그대로다', () => {
    const plain = world(), a = spot(plain);
    place(plain, 'wood_wall', a);
    const base = plain.world.getTile(a).objectMaxHp;
    const sim = world(), at = spot(sim);
    setLevel(sim, 'build', 15);
    place(sim, 'wood_wall', at);
    const hp = () => sim.world.getTile(at).objectMaxHp;
    expect(hp()).toBe(Math.round(base * BUILD_FX.STURDY * (1 + ENH.build[0].each * 0)));
    expect(sim.world.getTile(at).objectHp).toBe(hp());
    setLevel(sim, 'build', 1);
    sim['addStock'](ItemId.Stone, 200);
    sim['nightLosses'] = [];
    sim['destroyTileObject'](at, null);
    sim['restoreLosses']();
    expect(hp()).toBe(Math.round(base * BUILD_FX.STURDY * (1 + ENH.build[0].each * 0)));
    const before = hp(), stone = createTileWithObject(0, 0, TileObjectType.StoneWallBuilt).objectMaxHp;
    expect(sim.upgradeBuilding(at.x, at.y)).toBe(true);
    expect(hp()).toBe(Math.round(stone * before / base));
  });

  it('벽 속 연결기는 부서졌다 되살려도 체력이 같다', () => {
    const sim = world(), at = spot(sim);
    place(sim, 'armored_connector', at);
    const hp = sim.world.getTile(at).objectMaxHp;
    sim['destroyTileObject'](at, null);
    sim['restoreLosses']();
    expect(sim.world.getTile(at).objectMaxHp).toBe(hp);
  });

  it('20부터 재료가 덜 들고, 취소와 철거로 재료가 늘지 않는다', () => {
    const sim = world(), at = spot(sim), spec = findBuilding('chest')!, stock = () => sim.stock.get(ItemId.Wood) ?? 0;
    sim['nearStations'] = () => new Set(['workshop'] as const);
    sim.benchTier = () => 1;
    sim['addStock'](ItemId.Wood, 100);
    const full = stock(), cheap = thriftCost(spec.cost)[0]!.count;
    setLevel(sim, 'build', 20);
    expect(cheap).toBe(8);
    expect(sim.orderBuilding('chest')).toBe(1);
    expect(stock()).toBe(full - cheap);
    expect(sim.cancelOrder('chest')).toBe(true);
    expect([stock(), sim.nights!.cheap]).toEqual([full, {}]);
    sim.orderBuilding('chest');
    sim.nights!.orders = [];
    const saved = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(saved.nights!.cheap).toEqual({ chest: 1 });
    // 레벨이 낮은 동료가 놓고 철거해도 든 만큼만 돌아온다.
    setLevel(sim, 'build', 1);
    place(sim, 'chest', at);
    sim['destroyTileObject'](at, sim.player);
    expect(stock()).toBe(full);
    // 제값으로 만든 것은 제값이 돌아온다.
    place(sim, 'chest', at);
    sim['destroyTileObject'](at, sim.player);
    expect(stock()).toBe(full + spec.cost[0]!.count);
  });

  it('25부터 포탑을 손봐 피해가 는다', () => {
    const shot = (tune: boolean) => {
      const sim = world(), at = spot(sim);
      sim.nests.length = 0;
      place(sim, 'turret', at);
      if (tune) { expect(sim.tryTune(at.x, at.y)).toBe(false); setLevel(sim, 'build', 25); expect(sim.tryTune(at.x, at.y)).toBe(true); }
      const e = sim.spawnEnemy('charger', at.x + 3, at.y, 0, {});
      e.hp = e.maxHp = 1000;
      sim.projectiles.length = 0;
      for (let i = 0; i < 40 && !sim.projectiles.length; i++) sim['tickTurrets'](0.05);
      return sim.projectiles[0]!.damage;
    };
    expect(Math.abs(shot(true) - shot(false) * BUILD_FX.TURRET)).toBeLessThan(1);
  });

  it('30이면 코어를 한 번 강화하고, 등급이 바뀌고 저장해도 남는다', () => {
    const sim = world(), core = sim.coreCoord!;
    sim.player.x = core.x + 0.5; sim.player.y = core.y + 2;
    for (const { id, count: n } of CORE_FORTIFY_COST) sim['addStock'](id, n);
    const stone = sim.stock.get(ItemId.Stone)!;
    expect(sim.tryFortifyCore()).toBe(false);
    setLevel(sim, 'build', 30);
    applyClientAction(sim, sim.player.id, { type: 'fortify_core' });
    expect([sim.coreState!.maxHp, sim.coreState!.hp]).toEqual([CORE_LEVELS[1].maxHp * BUILD_FX.CORE, CORE_LEVELS[1].maxHp * BUILD_FX.CORE]);
    expect(sim.stock.get(ItemId.Stone)).toBe(stone - 200);
    expect(sim.tryFortifyCore()).toBe(false);
    sim['setCoreLevel'](2);
    expect(sim.coreState!.maxHp).toBe(CORE_LEVELS[2].maxHp * BUILD_FX.CORE);
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect([loaded.coreState!.maxHp, loaded.nights!.fortified]).toEqual([CORE_LEVELS[2].maxHp * BUILD_FX.CORE, true]);
  });

  it('손본 표시가 협동 화면에 전해진다', () => {
    const sim = world(), at = spot(sim);
    setLevel(sim, 'build', 25);
    place(sim, 'turret', at);
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    mirror.world.applyModifiedTiles(JSON.parse(JSON.stringify(sim.world.getModifiedTiles())));
    expect(mirror.world.getTile(at).tuned).toBe(true);
  });
});
