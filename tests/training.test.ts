import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, NEW_WORLD_LAYOUT, PLAYER_LEVEL, TileObjectType, createEmptyInput, createTileWithObject, deserializeSimulation, levelKey, levelXpFor, playerLevelOf, serializeSimulation, type PlayerInputState,
} from '../src/core';
import { applyClientAction } from '../src/core/net/mirrorState';
import { findsOf, sureOf } from '../src/core/simulation/gathering';
import { findCrafted, stationOf } from '../src/core/combat/crafted';

const fresh = (seed = 7) => new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
const run = (sim: GameSimulation, seconds: number, input: Partial<PlayerInputState> = {}) => {
  for (let t = 0; t < seconds; t += 0.05) sim.tickMultiplayer(0.05, new Map(sim.getConnectedPlayers().map((p) => [p.id, { ...createEmptyInput(p.selectedHotbarIndex), aimWorldX: p.x + 1, aimWorldY: p.y, ...input }])));
};
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));

describe('훈련장', () => {
  it('처음 온 사람은 훈련장에서 배우고, 직업을 고르면 착륙한다', () => {
    const sim = fresh(), p = sim.player;
    expect(sim.enterTraining()).toBe(true);
    expect(p.layer).toBe(1);
    const things = new Set<TileObjectType>();
    for (let y = -6; y <= 6; y++) for (let x = -9; x <= 9; x++) things.add(sim.world.getTile({ x, y, layer: 1 }).object);
    for (const id of [TileObjectType.AlienTree, TileObjectType.StoneWall, TileObjectType.AlienGrass]) expect(things).toContain(id);
    p.inventory.addItem(ItemId.WorkbenchItem, 1);
    expect(sim.canPlaceObjectAt({ x: 1, y: 1, layer: 1 }, TileObjectType.Workbench)).toBe(false);
    for (const id of [ItemId.Wood, ItemId.Stone]) sim['learnGather'](p, id);
    expect(sim.lessonOf()).toBe('spear');
    for (const [id, n] of [[ItemId.Twig, 4], [ItemId.Pebble, 4], [ItemId.Fiber, 4]] as const) p.inventory.addItem(id, n);
    for (const type of ['spear', 'hatchet'] as const) expect(sim.tryAssemble(type, [ItemId.Pebble, ItemId.Twig, ItemId.Fiber], [])).toBe(true);
    // 밤이어도 연습 상대가 온다.
    sim.timeOfDay = 0.9;
    run(sim, 2.5);
    const foe = sim.enemies.find((e) => e.lesson === p.id)!;
    expect(foe.layer).toBe(1);
    sim['strikeByHand'](p, foe, 999, 0, 0, false, undefined);
    expect([sim.lessonOf(), p.layer]).toEqual(['job', 1]);
    const epoch = p.moveEpoch;
    expect(sim.tryChooseJob('gather')).toBe(true);
    expect([p.layer, p.hp, p.moveEpoch > epoch]).toEqual([0, p.maxHp, true]);
    expect(p.inventory.countOf(ItemId.WoodSpear)).toBe(1);
    expect(sim.enterTraining()).toBe(false);
  });

  it('사람마다 따로 쓰고, 훈련 중인 사람은 습격 규모와 투표에서 뺀다', () => {
    const sim = fresh();
    sim['activateShipBase'](sim.player);
    sim.tryChooseJob('combat');
    for (const id of ['b', 'c']) { sim.addOrReconnectPlayer(id, id); applyClientAction(sim, id, { type: 'enter_training' }); }
    const [b, c] = ['b', 'c'].map((id) => sim.getPlayer(id)!);
    expect(b.layer).toBeGreaterThan(0);
    expect(c.layer).toBeGreaterThan(0);
    expect(b.layer).not.toBe(c.layer);
    expect(sim.surfaceCrew().map((p) => p.id)).toEqual([sim.player.id]);
    // 훈련 중에는 팀 창고를 쓰지 못한다.
    sim['addStock'](ItemId.Wood, 50); sim['addStock'](ItemId.Stone, 50); sim['addStock'](ItemId.Fiber, 50);
    expect(sim.tryAssemble('spear', [ItemId.Stone, ItemId.Wood, ItemId.Fiber], [], 'b')).toBe(false);
    // 접속이 끊겨도 이어서 배운다.
    sim.disconnectPlayer('b');
    sim.addOrReconnectPlayer('b', 'b');
    expect(sim.getPlayer('b')!.layer).toBeGreaterThan(0);
    sim.skipLesson('b');
    expect(sim.tryChooseJob('build', 'b')).toBe(true);
    expect(sim.surfaceCrew()).toHaveLength(2);
  });

  it('저장했다가 열어도 훈련장에서 이어 간다', () => {
    const sim = fresh();
    sim.enterTraining();
    sim['learnGather'](sim.player, ItemId.Wood);
    const back = deserializeSimulation(save(sim));
    expect([back.player.layer, back.lessonProgress()]).toEqual([1, 1]);
    back.skipLesson();
    back.tryChooseJob('craft');
    expect(back.player.layer).toBe(0);
  });
});

describe('하나씩 채집', () => {
  const tree = () => {
    const sim = fresh(), p = sim.player, at = { x: Math.floor(p.x) + 2, y: Math.floor(p.y), layer: 0 }, tile = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.AlienTree));
    p.inventory.addItem(ItemId.StoneAxe, 1);
    return { sim, p, at, aim: { aimWorldX: at.x + .5, aimWorldY: at.y + .5 } };
  };

  it('누른 재료가 하나씩 들어오고, 도중에 멈추면 캔 만큼만 남는다', () => {
    const { sim, p, at, aim } = tree();
    sim.tick(0.05, { ...createEmptyInput(), ...aim, interactPressed: true });
    const wood = sureOf(sim.gatherInfo(p.gather!)!.items).find((y) => y.id === ItemId.Wood)!;
    expect(wood.count).toBeGreaterThan(3);
    sim.pickGather(ItemId.Wood);
    const seen = [0];
    for (let i = 0; i < 400 && seen.length < 4; i++) { sim.tick(0.05, { ...createEmptyInput(), ...aim }); const n = p.inventory.countOf(ItemId.Wood); if (n !== seen.at(-1)) seen.push(n); }
    expect(seen).toEqual([0, 1, 2, 3]);
    for (let i = 0; i < 4; i++) sim.tick(0.05, { ...createEmptyInput(), ...aim, moveX: -1 });
    expect(p.gather).toBeNull();
    sim.tick(0.05, { ...createEmptyInput(), ...aim, interactPressed: true });
    expect(p.gather!.got[ItemId.Wood]).toBe(3);
    expect(sim.world.getTile(at).object).toBe(TileObjectType.AlienTree);
  });

  it('좋은 것은 칸이 아니라 캐는 동안 가끔 나온다', () => {
    let found = 0;
    for (let n = 0; n < 40; n++) {
      const { sim, p, aim } = tree();
      sim['gatherRolls'] = n * 97;
      sim.tick(0.05, { ...createEmptyInput(), ...aim, interactPressed: true });
      const items = sim.gatherInfo(p.gather!)!.items;
      expect(findsOf(items).length).toBeGreaterThan(0);
      expect(sim.pickGather(findsOf(items)[0]!.id)).toBe(false);
      sim.pickGather(ItemId.Wood);
      for (let i = 0; i < 300 && p.gather?.pick; i++) sim.tick(0.05, { ...createEmptyInput(), ...aim });
      found += sim.stock.get(ItemId.FineWood) ?? 0;
    }
    expect(found).toBeGreaterThan(0);
    expect(found).toBeLessThan(30);
  });

  it('좌클릭으로 때려서는 자연물이 캐지지 않는다', () => {
    const { sim, p, at, aim } = tree(), hp = sim.world.getTile(at).objectHp;
    for (let i = 0; i < 100; i++) sim.tick(0.05, { ...createEmptyInput(), ...aim, primaryPressed: true, primaryHeld: true });
    expect([sim.world.getTile(at).objectHp, p.inventory.countOf(ItemId.Wood)]).toEqual([hp, 0]);
  });
});

describe('처음부터 골라 만드는 도구', () => {
  it('기지가 없어도 돌로 바로 만들고, 쇠붙이 날은 제작소가 있어야 한다', () => {
    const sim = fresh(), p = sim.player;
    for (const [id, n] of [[ItemId.Wood, 20], [ItemId.Stone, 20], [ItemId.IronOre, 20], [ItemId.Fiber, 20]] as const) p.inventory.addItem(id, n);
    expect(sim.tryAssemble('pickaxe', [ItemId.Stone, ItemId.Wood, ItemId.Fiber], [])).toBe(true);
    expect(p.inventory.countOf(ItemId.StonePickaxe)).toBe(1);
    const spec = findCrafted('pickaxe')!;
    expect([stationOf(spec, [ItemId.Stone]), stationOf(spec, [ItemId.IronOre])]).toEqual([undefined, 'workshop']);
    expect(sim.tryAssemble('pickaxe', [ItemId.IronOre, ItemId.Wood, ItemId.Fiber], [])).toBe(false);
  });
});

describe('플레이어 레벨', () => {
  it('무엇을 해도 오르고, 레벨마다 체력이 늘며 이름을 바꿔도 따라온다', () => {
    const sim = fresh(), p = sim.player, before = p.maxHp;
    expect([levelXpFor(1), playerLevelOf(levelXpFor(7)), playerLevelOf(levelXpFor(7) - 1), playerLevelOf(1e9)]).toEqual([0, 7, 6, PLAYER_LEVEL.TOP]);
    sim['train'](p, 'gather', levelXpFor(3) / 2);
    sim['train'](p, 'combat', levelXpFor(3) / 2);
    expect([sim.playerLevel(), p.maxHp, p.hp]).toEqual([3, before + 2 * PLAYER_LEVEL.HP, p.maxHp]);
    sim.renamePlayer(p, '새 이름');
    expect(sim.playerLevel()).toBe(3);
    expect(deserializeSimulation(save(sim)).playerLevel()).toBe(3);
  });

  it('레벨이 없던 저장은 쌓은 스탯 경험으로 시작하고, 직업이 준 몫은 뺀다', () => {
    const sim = fresh();
    sim.tryChooseJob('build');
    sim['train'](sim.player, 'gather', levelXpFor(4));
    const old = save(sim);
    delete old.nights.levels;
    const back = deserializeSimulation(old);
    expect(back.playerLevel()).toBe(4);
    expect(back.nights!.levels![levelKey(back.player.name)]).toBe(levelXpFor(4));
  });
});
