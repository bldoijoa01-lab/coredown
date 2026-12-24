import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createEmptyInput, createTileWithObject, COOK, STAT_IDS, STAT_TOP, adoptSoloSave, deserializeSimulation, findBuilding, movedXp, serializeSimulation, statLevelOf, statXpFor, type StatId } from '../src/core';
import { PROCESSES, findCrafted } from '../src/core/combat/crafted';
import { foodFor } from '../src/core/combat/forge';
import { NO_OUTFIT } from '../src/core/combat/outfit';
import { sameKind } from '../src/core/items/materialLevel';
import { applyClientAction, applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { PlayerState } from '../src/core/simulation/playerState';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.player.inventory.replaceAllSlots([]);
  return sim;
};
const setLevel = (sim: GameSimulation, id: StatId, level: number) => { (sim.nights!.stats ??= {})[`${id}:${sim.player.name}`] = statXpFor(level); };
const reload = (sim: GameSimulation, edit: (save: ReturnType<typeof serializeSimulation>) => void = () => {}) => {
  const save = JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));
  edit(save);
  return deserializeSimulation(save);
};
const blade = (part = true) => ({ mats: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], by: 'a', ...(part ? { part: { prep: 0, level: 1, dur: 50, max: 50 } } : {}) });

describe('스탯과 직업', () => {
  it('캐면 채집이 오르고 저장되며 30을 넘지 않는다', () => {
    const sim = world(), toasts: string[] = [];
    sim.onToast((message) => { toasts.push(message); });
    expect([1, 2, 15, 30].map((l) => [statLevelOf(statXpFor(l)), statLevelOf(statXpFor(l) - 1)])).toEqual([[1, 1], [2, 1], [15, 14], [30, 29]]);
    const at = { x: Math.floor(sim.player.x), y: Math.floor(sim.player.y), layer: 0 };
    for (let i = 0; i < 4; i++) sim['giveDrop'](sim.player, at, ItemId.Wood, 1, true);
    expect([sim.statLevel('gather'), sim.statLevel('combat')]).toEqual([2, 1]);
    expect(toasts.filter((t) => t.includes('채집 2!'))).toHaveLength(1);
    expect(reload(sim).statXp('gather')).toBe(20);
    sim['train'](sim.player, 'gather', 1e9);
    expect(sim.statLevel('gather')).toBe(STAT_TOP);
  });

  it('이름이 특별해도 다른 물건을 더럽히지 않는다', () => {
    const sim = world();
    sim.player.name = '__proto__';
    sim['train'](sim.player, 'combat', 5);
    expect(sim.tryChooseJob('build')).toBe(true);
    expect([sim.statXp('combat'), sim.jobOf()]).toEqual([5, 'build']);
    expect(({} as Record<string, unknown>).combat).toBeUndefined();
  });

  it('직업은 한 번만 고르고, 그 스탯만 15에서 시작한다', () => {
    const sim = world();
    expect(sim.tryChooseJob('cook')).toBe(false);
    expect(sim.tryChooseJob('craft')).toBe(true);
    expect(sim.tryChooseJob('combat')).toBe(false);
    expect(STAT_IDS.map((id) => sim.statLevel(id))).toEqual([1, 15, 1, 1]);
    expect(reload(sim).jobOf()).toBe('craft');
    const high = world();
    setLevel(high, 'gather', 20);
    high.tryChooseJob('gather');
    expect(high.statLevel('gather')).toBe(20);
  });

  it('협동에서 팀원도 자기 직업을 고른다', () => {
    const sim = world();
    sim.players.set('b', new PlayerState('b', '팀원', '#5ee0ff', false));
    applyClientAction(sim, 'b', { type: 'choose_job', job: 'build' });
    expect([sim.jobOf('b'), sim.statLevel('build', 'b'), sim.jobOf()]).toEqual(['build', 15, null]);
  });

  it('직접 때리고 잡으면 전투가 오르고, 피해는 남은 체력까지만 센다', () => {
    const hunt = (combat: number, gather: number) => {
      const sim = world(), p = sim.player;
      setLevel(sim, 'combat', combat); setLevel(sim, 'gather', gather);
      sim.enemies.length = 0;
      const e = sim.spawnEnemy('beast', p.x + 0.9, p.y, 0, { isNestGuard: true });
      e.wild = true; e.hp = e.maxHp = 1000;
      p.aimAngleRad = 0;
      p.inventory.setSlot(0, { id: ItemId.WoodSpear, count: 1 });
      const before = sim.statXp('combat');
      sim['handlePrimaryActionFor'](p, { ...createEmptyInput(), aimWorldX: e.x, aimWorldY: e.y, primaryPressed: true, primaryHeld: true });
      const damage = 1000 - e.hp;
      sim['damageEnemy'](e, 99999, 0, 0, true, undefined, true);
      const chance = sim.gatherInfo({ carcass: sim.carcasses.at(-1)!.id, tile: null, object: TileObjectType.None, pick: null, taken: [], base: 1, left: 1, total: 1, x: 0, y: 0, hp: 1 })!.items.find((y) => y.id === ItemId.Fang)!.chance;
      return { damage, chance, gained: sim.statXp('combat') - before };
    };
    const first = hunt(1, 1), last = hunt(15, 15);
    expect(first).toMatchObject({ chance: 0.6, gained: 108 });
    expect(last.damage).toBeGreaterThan(first.damage);
    // 채집 15면 송곳니가 꼭 나온다.
    expect(last.chance).toBeUndefined();
  });

  it('채집이 높으면 채집이 빨리 끝난다', () => {
    const time = (level: number) => {
      const sim = world(), p = sim.player;
      setLevel(sim, 'gather', level);
      const at = { x: Math.floor(p.x) + 1, y: Math.floor(p.y), layer: 0 }, tile = sim.world.getTile(at);
      sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.AlienTree));
      expect(sim['startTileGather'](p, at)).toBe(true);
      return p.gather!.base;
    };
    expect(time(15)).toBeLessThan(time(1));
    expect(time(30)).toBeGreaterThan(0);
  });

  it('도끼·검·대검은 만들 때도 쓸 때도 전투 스탯이 있어야 한다', () => {
    for (const [id, level] of [['axe', 5], ['sword', 15], ['greatsword', 25]] as const) {
      const sim = world(), spec = findCrafted(id)!;
      setLevel(sim, 'combat', level - 1);
      expect(sim.craftNeed(spec)).toEqual(['combat', level]);
      expect(sim.useNeed({ id: spec.item, count: 1, forge: blade() })).toEqual(['combat', level]);
      setLevel(sim, 'combat', level);
      expect([sim.craftNeed(spec), sim.useNeed({ id: spec.item, count: 1, forge: blade() })]).toEqual([null, null]);
    }
    const sim = world();
    sim['nearStations'] = () => new Set(['workshop'] as const);
    sim['addStock'](ItemId.Stone, 300); sim['addStock'](ItemId.Wood, 300); sim['addStock'](ItemId.Fiber, 100);
    expect(sim.tryAssemble('axe', [ItemId.Stone, ItemId.Wood, ItemId.Fiber])).toBe(false);
    setLevel(sim, 'combat', 5);
    expect(sim.tryAssemble('axe', [ItemId.Stone, ItemId.Wood, ItemId.Fiber])).toBe(true);
  });

  it('아직 못 쓰는 무기를 들면 주먹만 나간다', () => {
    const hit = (level: number) => {
      const sim = world(), p = sim.player;
      setLevel(sim, 'combat', level);
      sim.enemies.length = 0;
      const e = sim.spawnEnemy('beast', p.x + 0.9, p.y, 0, { isNestGuard: true });
      e.hp = e.maxHp = 1000;
      p.aimAngleRad = 0;
      p.inventory.setSlot(0, { id: ItemId.GreatSword, count: 1, forge: blade() });
      sim['handlePrimaryActionFor'](p, { ...createEmptyInput(), aimWorldX: e.x, aimWorldY: e.y, primaryPressed: true, primaryHeld: true });
      return { damage: 1000 - e.hp, dur: p.inventory.getSlot(0).forge!.part!.dur };
    };
    const weak = hit(24), strong = hit(25);
    expect(weak.dur).toBe(50);
    expect(weak.damage).toBeGreaterThan(0);
    expect(strong.dur).toBe(49);
    expect(strong.damage).toBeGreaterThan(weak.damage * 2);
  });

  it('손질과 옷은 제작 레벨을 보고 시대는 보지 않는다', () => {
    const sim = world();
    expect(PROCESSES.map((p) => sim.canProcess(p))).toEqual(PROCESSES.map((p) => p.id === 'roast'));
    setLevel(sim, 'craft', 15);
    expect(PROCESSES.filter((p) => !sim.canProcess(p)).map((p) => p.id)).toEqual(['dry']);
    expect([sim.era, sim.craftNeed(findCrafted('armor')!), sim.craftNeed(findCrafted('core_armor')!)]).toEqual([1, null, ['craft', 25]]);
  });

  it('지으면 건설이 오르지만 부수고 다시 짓거나 스스로 때려 고치면 오르지 않는다', () => {
    const sim = world(), p = sim.player, at = { x: sim.coreCoord!.x + 3, y: sim.coreCoord!.y + 3, layer: 0 };
    const clear = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(clear.ground, clear.biome, TileObjectType.None));
    p.x = at.x + 1.5; p.y = at.y + 0.5;
    const build = () => { p.inventory.addItem(findBuilding('wood_wall')!.item, 1); expect(sim.tryBuild('wood_wall', at.x, at.y)).toBe(true); return sim.statXp('build'); };
    const first = build();
    expect(first).toBeGreaterThan(0);
    sim['destroyTileObject'](at, p);
    expect(build()).toBe(first);
    const fix = () => { sim['tryRepairStructure'](at, 9999, p.id, true); return sim.statXp('build'); };
    p.inventory.setSlot(0, { id: ItemId.None, count: 0 });
    p.selectedHotbarSlot = 0;
    sim.enemies.length = 0; sim.nests.length = 0;
    sim['handlePrimaryActionFor'](p, { ...createEmptyInput(), aimWorldX: at.x + 0.5, aimWorldY: at.y + 0.5, primaryPressed: true, primaryHeld: true });
    expect(sim.world.getTile(at).objectHp).toBeLessThan(sim.world.getTile(at).objectMaxHp);
    expect(fix()).toBe(first);
    const tile = sim.world.getTile(at);
    sim.world.setTile(at, { ...tile, objectHp: tile.objectHp - 20 });
    expect(fix()).toBe(first + 1);
    sim['destroyTileObject'](at, p);
    expect(build()).toBe(first + 1);
  });
});

describe('옛 숙련 옮기기', () => {
  it('단계마다 정한 레벨로 옮기고 사이에 쌓인 양도 살린다', () => {
    expect([0, 30, 90, 200, 400, 9999].map((xp) => statLevelOf(movedXp('gather', xp)))).toEqual([1, 5, 8, 11, 15, 15]);
    expect([0, 3, 8, 16, 28, 99].map((xp) => statLevelOf(movedXp('craft', xp)))).toEqual([1, 10, 15, 16, 18, 18]);
    expect(movedXp('gather', 60)).toBe((statXpFor(5) + statXpFor(8)) / 2);
  });

  it('예전 저장을 열면 스탯이 되고, 요리는 그대로이며, 한 번만 옮긴다', () => {
    const sim = world(), name = sim.player.name;
    sim.player.inventory.setSlot(0, { id: ItemId.GreatSword, count: 1, forge: blade() });
    sim.player.inventory.setSlot(1, { id: ItemId.IronSword, count: 1, forge: blade(false) });
    const old = reload(sim, (save) => {
      const n = save.nights as unknown as Record<string, unknown>;
      delete n.jobs; delete n.stats;
      n.mastery = { [name]: 8, 떠난이: 28 };
      n.skills = { [`gather:${name}`]: 30, [`hunt:${name}`]: 140, [`cook:${name}`]: 9 };
    });
    expect(STAT_IDS.map((id) => old.statLevel(id))).toEqual([11, 15, 1, 11]);
    expect([old.cookLevel(), old.cookXp(), old.jobOf()]).toEqual([3, 9, null]);
    expect(statLevelOf(old.nights!.stats!['craft:떠난이']!)).toBe(18);
    // 갖고 있던 무기는 레벨이 낮아도 쓴다.
    expect([old.useNeed(old.player.inventory.getSlot(0)), old.useNeed(old.player.inventory.getSlot(1))]).toEqual([null, null]);
    old.tryChooseJob('craft');
    expect(old.statLevel('craft')).toBe(15);
    const again = reload(old);
    expect([again.statXp('craft'), again.statXp('combat'), again.jobOf(), again.nights!.mastery]).toEqual([old.statXp('craft'), old.statXp('combat'), 'craft', undefined]);
  });

  it('솔로 저장을 다른 이름으로 이어받아도 스탯과 직업이 따라온다', () => {
    const sim = world();
    sim.tryChooseJob('gather');
    const save = adoptSoloSave(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }), 'other', '새이름');
    const next = deserializeSimulation(save, 'other', '새이름');
    expect([next.player.name, next.jobOf(), next.statLevel('gather')]).toEqual(['새이름', 'gather', 15]);
  });
});

describe('요리 숙련', () => {
  it('요리 숙련이 높으면 만든 요리가 더 좋고, 다른 단계의 요리와 겹치지 않는다', () => {
    const cook = (level: number) => {
      const sim = world();
      sim.nights!.skills = { [`cook:${sim.player.name}`]: COOK.xp[level - 1]! };
      sim.stock.clear(); sim['addStock'](ItemId.Mushroom, 50); sim.player.inventory.addItem(ItemId.Mushroom, 20);
      expect(sim.tryAssemble('stew', [ItemId.Mushroom, ItemId.Mushroom])).toBe(true);
      expect(sim.cookXp()).toBe(COOK.xp[level - 1]! + 1);
      return sim.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.Stew)!;
    };
    const plain = cook(1), good = cook(5);
    expect(foodFor(good)!.fullness).toBeGreaterThan(foodFor(plain)!.fullness);
    expect(foodFor(good)!.seconds).toBeGreaterThan(foodFor(plain)!.seconds);
    expect(sameKind(plain, good)).toBe(false);
  });
});

describe('옷차림', () => {
  it('가방에서 가장 잘 막는 옷과 멘 배낭의 재료를 읽는다', () => {
    const sim = world(), p = sim.player;
    expect(p.outfit).toEqual(NO_OUTFIT);
    p.inventory.addItem(ItemId.HideArmor, 1);
    expect(p.outfit.slice(0, 2)).toEqual([ItemId.HideArmor, ItemId.Hide]);
    p.inventory.addStack({ id: ItemId.IronArmor, count: 1, forge: { mats: [ItemId.BigBone, ItemId.Leather, ItemId.Rope], by: 'a', part: { prep: 0, level: 1, dur: 9, max: 9 } } });
    p.tools.push(ItemId.Backpack);
    p.packForge = { mats: [ItemId.Leather, ItemId.Rope], by: 'a' };
    expect(p.outfit).toEqual([ItemId.IronArmor, ItemId.BigBone, ItemId.Leather, ItemId.Backpack, ItemId.Leather]);
  });

  it('팀원에게는 가방 대신 옷차림만 보낸다', () => {
    const host = world(), mate = new PlayerState('b', '팀원', '#5ee0ff', false);
    host.players.set('b', mate);
    host.player.inventory.addItem(ItemId.HideArmor, 1);
    const packet = JSON.parse(JSON.stringify(buildStatePacket(host, 1, 'b')));
    const seen = packet.players.find((p: { id: string }) => p.id === host.localPlayerId);
    expect(seen.inventorySlots).toBeUndefined();
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT, localPlayerId: 'b' });
    applyStatePacket(mirror, packet);
    expect(mirror.players.get(host.localPlayerId)!.outfit).toEqual(host.player.outfit);
  });
});
