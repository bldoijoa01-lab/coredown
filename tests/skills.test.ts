import { finishMaking } from './helpers/craft';
import { setLevel } from './statHelper';
import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createEmptyInput, createTileWithObject, CAT_IDS, CAT_TOP, adoptSoloSave, bookKey, catXpFor, cookLevelOf, deserializeSimulation, findBuilding, movedXp, serializeSimulation, statLevelOf, statXpFor, levelXpFor } from '../src/core';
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
const reload = (sim: GameSimulation, edit: (save: ReturnType<typeof serializeSimulation>) => void = () => {}) => {
  const save = JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));
  edit(save);
  return deserializeSimulation(save);
};
const blade = (part = true) => ({ mats: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], by: 'a', ...(part ? { part: { prep: 0, level: 1, dur: 50, max: 50 } } : {}) });

describe('분류와 직업', () => {
  it('캐면 채집이 오르고 저장되며 60을 넘지 않는다', () => {
    const sim = world(), toasts: string[] = [];
    sim.onToast((message) => { toasts.push(message); });
    const at = { x: Math.floor(sim.player.x), y: Math.floor(sim.player.y), layer: 0 };
    for (let i = 0; i < 4; i++) sim['giveDrop'](sim.player, at, ItemId.Wood, 0, 1, 1, true);
    expect([sim.catLevel('gather'), sim.catLevel('melee')]).toEqual([2, 1]);
    expect(reload(sim).catXp('gather')).toBe(20);
    sim['train'](sim.player, 'gather', 1e9);
    expect([sim.catLevel('gather'), sim.catXp('gather')]).toEqual([CAT_TOP, catXpFor(CAT_TOP)]);
    expect(toasts.some((t) => t.includes(`채집 ${CAT_TOP}!`))).toBe(true);
  });

  it('이름이 특별해도 다른 물건을 더럽히지 않는다', () => {
    const sim = world();
    sim.player.name = '__proto__';
    sim['train'](sim.player, 'melee', 5);
    expect(sim.tryChooseJob('build')).toBe(true);
    expect([sim.catXp('melee'), sim.jobOf()]).toEqual([5, 'build']);
    expect(({} as Record<string, unknown>).melee).toBeUndefined();
  });

  it('직업은 한 번만 고르고, 그 분류만 15에서 시작한다', () => {
    const sim = world();
    expect(sim.tryChooseJob('combat')).toBe(false);
    expect(sim.tryChooseJob('cook')).toBe(true);
    expect(sim.tryChooseJob('melee')).toBe(false);
    expect(CAT_IDS.filter((id) => sim.catLevel(id) > 1)).toEqual(['cook']);
    expect(sim.catLevel('cook')).toBe(15);
    // 직업에 공짜로 배운 것은 없다.
    expect(sim.bookOf().learned).toEqual([]);
    expect(reload(sim).jobOf()).toBe('cook');
    const high = world();
    setLevel(high, 'gather', 20);
    high.tryChooseJob('gather');
    expect(high.catLevel('gather')).toBe(20);
  });

  it('협동에서 팀원도 자기 직업을 고른다', () => {
    const sim = world();
    sim.players.set('b', new PlayerState('b', '팀원', '#5ee0ff', false));
    applyClientAction(sim, 'b', { type: 'choose_job', job: 'build' });
    expect([sim.jobOf('b'), sim.catLevel('build', 'b'), sim.jobOf()]).toEqual(['build', 15, null]);
  });

  it('직접 때리고 잡으면 전투가 오르고, 피해는 남은 체력까지만 센다', () => {
    const hunt = (melee: number, butcher: number) => {
      const sim = world(), p = sim.player;
      setLevel(sim, 'melee', melee, p.name, true); setLevel(sim, 'butcher', butcher, p.name, true);
      sim.enemies.length = 0;
      const e = sim.spawnEnemy('beast', p.x + 0.9, p.y, 0, { isNestGuard: true });
      e.wild = true; e.hp = e.maxHp = 1000;
      p.aimAngleRad = 0;
      p.inventory.setSlot(0, { id: ItemId.WoodSpear, count: 1 });
      const before = sim.catXp('melee');
      sim['handlePrimaryActionFor'](p, { ...createEmptyInput(), aimWorldX: e.x, aimWorldY: e.y, primaryPressed: true, primaryHeld: true });
      const damage = 1000 - e.hp;
      sim['damageEnemy'](e, 99999, 0, 0, true, undefined, true);
      const chance = sim.gatherInfo({ carcass: sim.carcasses.at(-1)!.id, tile: null, object: TileObjectType.None, pick: null, queue: [], got: {}, base: 1, left: 1, total: 1, x: 0, y: 0, hp: 1 })!.items.find((y) => y.id === ItemId.Fang)!.chance;
      return { damage, chance, gained: sim.catXp('melee') - before };
    };
    const first = hunt(1, 1), last = hunt(15, 15);
    expect(first).toMatchObject({ chance: 0.6, gained: 108 });
    expect(last.damage).toBeGreaterThan(first.damage);
    // 도축 ‘발톱·송곳니’를 배우면 송곳니가 꼭 나온다.
    expect(last.chance).toBeUndefined();
  });

  it('채집이 높으면 채집이 빨리 끝난다', () => {
    const time = (level: number) => {
      const sim = world(), p = sim.player;
      setLevel(sim, 'gather', level, p.name, true);
      const at = { x: Math.floor(p.x) + 1, y: Math.floor(p.y), layer: 0 }, tile = sim.world.getTile(at);
      sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.AlienTree));
      expect(sim['startTileGather'](p, at)).toBe(true);
      return p.gather!.base;
    };
    expect(time(15)).toBeLessThan(time(1));
    expect(time(60)).toBeGreaterThan(0);
  });

  it('도끼·검·대검은 만들 때도 쓸 때도 배워야 한다', () => {
    for (const [id, level] of [['axe', 5], ['sword', 15], ['greatsword', 25]] as const) {
      const sim = world(), spec = findCrafted(id)!;
      setLevel(sim, 'melee', level - 1);
      expect(sim.craftNeed(spec)).toEqual(['melee', level]);
      expect(sim.useNeed({ id: spec.item, count: 1, forge: blade() })).toEqual(['melee', level]);
      setLevel(sim, 'melee', level);
      expect([sim.craftNeed(spec), sim.useNeed({ id: spec.item, count: 1, forge: blade() })]).toEqual([null, null]);
    }
    const sim = world();
    sim['nearStations'] = () => new Set(['workshop'] as const);
    sim.benchReach = () => 10;
    sim['addStock'](ItemId.Stone, 300); sim['addStock'](ItemId.Wood, 300); sim['addStock'](ItemId.Fiber, 100);
    expect(sim.tryAssemble('axe', [ItemId.Stone, ItemId.Wood, ItemId.Fiber])).toBe(false);
    setLevel(sim, 'melee', 5);
    expect(sim.tryAssemble('axe', [ItemId.Stone, ItemId.Wood, ItemId.Fiber])).toBe(true);
  });

  it('아직 못 쓰는 무기를 들면 주먹만 나간다', () => {
    const hit = (level: number) => {
      const sim = world(), p = sim.player;
      setLevel(sim, 'melee', level);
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

  it('손질과 옷은 배운 것을 보고 시대는 보지 않는다', () => {
    const sim = world();
    expect(PROCESSES.map((p) => sim.canProcess(p))).toEqual(PROCESSES.map((p) => p.id === 'roast'));
    setLevel(sim, 'craft', 15);
    expect(PROCESSES.filter((p) => !sim.canProcess(p)).map((p) => p.id)).toEqual(['dry', 'blacksteel']);
    setLevel(sim, 'cook', 10);
    expect(PROCESSES.filter((p) => !sim.canProcess(p)).map((p) => p.id)).toEqual(['blacksteel']);
    expect([sim.era, sim.craftNeed(findCrafted('armor')!), sim.craftNeed(findCrafted('core_armor')!)]).toEqual([1, null, ['tailor', 25]]);
  });

  it('지으면 건설이 오르지만 부수고 다시 짓거나 스스로 때려 고치면 오르지 않는다', () => {
    const sim = world(), p = sim.player, at = { x: sim.coreCoord!.x + 3, y: sim.coreCoord!.y + 3, layer: 0 };
    const clear = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(clear.ground, clear.biome, TileObjectType.None));
    p.x = at.x + 1.5; p.y = at.y + 0.5;
    const build = () => { p.inventory.addItem(findBuilding('wood_wall')!.item, 1); expect(sim.tryBuild('wood_wall', at.x, at.y)).toBe(true); return sim.catXp('build'); };
    const first = build();
    expect(first).toBeGreaterThan(0);
    sim['destroyTileObject'](at, p);
    expect(build()).toBe(first);
    const fix = () => { sim['tryRepairStructure'](at, 9999, p.id, true); return sim.catXp('build'); };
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

describe('옛 저장 옮기기', () => {
  it('숙련의 단계마다 정한 레벨로 옮기고 사이에 쌓인 양도 살린다', () => {
    expect([0, 30, 90, 200, 400, 9999].map((xp) => statLevelOf(movedXp('gather', xp)))).toEqual([1, 5, 8, 11, 15, 15]);
    expect(movedXp('gather', 60)).toBe((statXpFor(5) + statXpFor(8)) / 2);
  });

  it('네 스탯의 저장을 열면 분류로 갈라지고, 점수를 돌려받아 기다리지 않고 배운다', () => {
    const sim = world(), name = sim.player.name;
    sim.player.inventory.setSlot(0, { id: ItemId.GreatSword, count: 1, forge: blade() });
    const old = reload(sim, (save) => {
      const n = save.nights as unknown as Record<string, unknown>;
      delete n.books; delete n.disciplines;
      n.jobs = { [`job:${name}`]: 'craft' };
      n.stats = { [`combat:${name}`]: statXpFor(20), [`craft:${name}`]: statXpFor(30), [`gather:${name}`]: statXpFor(12), [`build:${name}`]: statXpFor(7) };
      n.skills = { [`cook:${name}`]: 9 };
      n.trees = { [`tree:${name}`]: { open: [1, 0, 0, 0], queue: [], gift: 0 } };
      n.levels = { [`level:${name}`]: levelXpFor(12) };
    });
    expect(CAT_IDS.map((id) => old.catLevel(id))).toEqual([20, 20, 20, 1, 12, 12, 1, 30, 30, 30, 7, 15]);
    expect([cookLevelOf(9), old.jobOf(), old.skillPoints(), old.bookOf().learned]).toEqual([3, 'smith', 60, []]);
    // 갖고 있던 무기는 배우지 않아도 쓴다.
    expect(old.useNeed(old.player.inventory.getSlot(0))).toBeNull();
    expect(old.tryBook('learn', 'build:5')).toBe(true);
    expect([old.hasUnlock('build', 5), old.bookOf().learned]).toEqual([true, ['build:5']]);
    const again = reload(old);
    expect([again.catXp('smith'), again.jobOf(), again.bookOf().learned, again.nights!.stats, again.nights!.trees]).toEqual([old.catXp('smith'), 'smith', ['build:5'], undefined, undefined]);
    expect(Object.keys(again.nights!.books!)).toEqual([bookKey(name)]);
  });

  it('배우면 바로 열리고, 연구 시간이 있던 저장에서 기다리던 것도 열린다', () => {
    const sim = world(), name = sim.player.name;
    sim.tryChooseJob('build');
    expect([sim.hasUnlock('build', 5), sim.tryBook('learn', 'build:5'), sim.hasUnlock('build', 5)]).toEqual([false, true, true]);
    expect([sim.tryBook('learn', 'build:5'), sim.tryBook('cancel', 'build:5')]).toEqual([false, false]);
    const old = reload(sim, (save) => {
      const book = (save.nights as unknown as { books: Record<string, Record<string, unknown>> }).books[bookKey(name)]!;
      book.queue = [['build:10', 9e15], ['build:15', 9e15], ['none', 1]]; book.gift = 5;
    });
    expect(old.bookOf()).toEqual({ learned: ['build:5', 'build:10', 'build:15'] });
  });

  it('솔로 저장을 다른 이름으로 이어받아도 분류와 직업, 배운 것이 따라온다', () => {
    const sim = world();
    sim.tryChooseJob('gather');
    setLevel(sim, 'build', 5);
    const save = adoptSoloSave(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }), 'other', '새이름');
    const next = deserializeSimulation(save, 'other', '새이름');
    expect([next.player.name, next.jobOf(), next.catLevel('gather'), next.hasUnlock('build', 5)]).toEqual(['새이름', 'gather', 15, true]);
  });
});

describe('요리', () => {
  it('요리 강화를 배우면 만든 요리가 더 좋고, 다른 요리와 겹치지 않는다', () => {
    const cook = (level: number) => {
      const sim = world();
      setLevel(sim, 'cook', level, sim.player.name, true);
      sim.stock.clear(); sim['addStock'](ItemId.Mushroom, 50); sim.player.inventory.addItem(ItemId.Mushroom, 20);
      const before = sim.catXp('cook');
      expect(sim.tryAssemble('stew', [ItemId.Mushroom, ItemId.Mushroom])).toBe(true);
      finishMaking(sim);
      expect(sim.catXp('cook')).toBeGreaterThanOrEqual(before);
      return sim.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.Stew)!;
    };
    const plain = cook(1), good = cook(50);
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
