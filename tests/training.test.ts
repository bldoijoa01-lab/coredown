import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, LESSON, lessonKey, NEW_WORLD_LAYOUT, PLAYER_LEVEL, TRAINING, TileObjectType, createEmptyInput, createTileWithObject, deserializeSimulation, levelKey, levelXpFor, statXpFor, playerLevelOf, serializeSimulation, type PlayerInputState,
} from '../src/core';
import { applyClientAction } from '../src/core/net/mirrorState';
import { findsOf, sureOf } from '../src/core/simulation/gathering';
import { findCrafted, stationOf } from '../src/core/combat/crafted';

const fresh = (seed = 7) => new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
const run = (sim: GameSimulation, seconds: number, input: Partial<PlayerInputState> = {}) => {
  for (let t = 0; t < seconds; t += 0.05) sim.tickMultiplayer(0.05, new Map(sim.getConnectedPlayers().map((p) => [p.id, { ...createEmptyInput(p.selectedHotbarIndex), aimWorldX: p.x + 1, aimWorldY: p.y, ...input }])));
};
/** 실습대를 마친 것으로 한다. */
const practise = (sim: GameSimulation, id = sim.player.id) => { for (const item of [ItemId.Twig, ItemId.Pebble]) sim['learnGather'](sim.getPlayer(id)!, item); };
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));

describe('시작 이야기의 땅', () => {
  it('구조선에서 맨손 채집을 익히고 직업을 고르면 본체 곁에 떨어져 창과 도끼, 작은 적을 배운다', () => {
    const sim = fresh(), p = sim.player;
    expect(sim.enterTraining()).toBe(true);
    expect([p.layer, sim.inCabin(), sim.lessonOf()]).toEqual([1, true, 'gather']);
    const { CABIN } = TRAINING, inFront = CABIN.y + 1 - CABIN.HALF_H;
    expect(CABIN.LOCKERS.map((x) => sim.lockerAt(x + 0.5, inFront + 0.5, 1))).toEqual([0, 1, 2, 3]);
    // 객실 밖은 우주라 나갈 수 없다.
    for (const way of [{ moveX: 1 }, { moveY: 1 }, { moveX: -1 }, { moveY: -1 }] as const) { run(sim, 4, way); expect(p.x > CABIN.LEFT && p.x < CABIN.RIGHT + 1 && Math.abs(p.y - CABIN.y - 0.5) < CABIN.HALF_H).toBe(true); }
    // 화단의 나무와 바위를 진짜 채집 창으로 하나씩 캔다. 그전에는 직업을 고르지 못한다.
    expect(sim.tryChooseJob('gather')).toBe(false);
    for (const [x, object, id] of [[19, TileObjectType.AlienTree, ItemId.Twig], [23, TileObjectType.StoneWall, ItemId.Pebble]] as const) {
      expect(sim.world.getTile({ x, y: inFront, layer: 1 }).object).toBe(object);
      Object.assign(p, { x: x + 0.5, y: inFront + 1.5 });
      const aim = { aimWorldX: x + 0.5, aimWorldY: inFront + 0.5 };
      sim.tick(0.05, { ...createEmptyInput(), ...aim, interactPressed: true });
      sim.pickGather(id);
      run(sim, 6, aim);
      expect(p.inventory.countOf(id), String(id)).toBeGreaterThan(0);
    }
    expect(sim.lessonOf()).toBe('job');
    const epoch = p.moveEpoch;
    expect(sim.tryChooseJob('gather')).toBe(true);
    // 객실이 떨어지는 장면이 끝나면 화면이 다시 부른다.
    expect(sim.inCabin()).toBe(true);
    expect(sim.enterTraining()).toBe(true);
    expect([p.layer, sim.inCabin(), sim.lessonOf(), p.moveEpoch > epoch]).toEqual([0, false, 'spear', true]);
    expect(sim['overlapsSolid'](p.x, p.y, p.radius, 0)).toBe(false);
    expect(p.inventory.countOf(ItemId.Twig)).toBeGreaterThan(0);
    for (const [id, n] of [[ItemId.Twig, 4], [ItemId.Pebble, 4], [ItemId.Fiber, 4]] as const) p.inventory.addItem(id, n);
    for (const type of ['spear', 'hatchet'] as const) expect(sim.tryAssemble(type, [ItemId.Pebble, ItemId.Twig, ItemId.Fiber], [])).toBe(true);
    run(sim, 2.5);
    const foe = sim.enemies.find((e) => e.lesson === p.id)!;
    expect(foe.layer).toBe(0);
    sim['strikeByHand'](p, foe, 999, 0, 0, false, undefined);
    expect([sim.lessonOf(), p.layer, sim.enterTraining()]).toEqual([null, 0, false]);
  });

  it('떨어진 숲이 있던 때의 저장은 본체 곁에서 이어 간다', () => {
    const sim = fresh(), p = sim.player;
    sim.enterTraining();
    sim['setLesson'](p, 3);
    sim.tryChooseJob('build');
    Object.assign(p, { x: 0.5, y: 1.5 });
    const back = deserializeSimulation(save(sim));
    run(back, 1.5);
    expect([back.player.layer, back.lessonOf()]).toEqual([0, 'spear']);
  });

  it('사람마다 따로 쓰고, 훈련 중인 사람은 습격 규모와 투표에서 뺀다', () => {
    const sim = fresh();
    sim['activateShipBase'](sim.player);
    sim.tryChooseJob('melee');
    sim.skipLesson();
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
    practise(sim, 'b');
    sim.disconnectPlayer('b');
    sim.addOrReconnectPlayer('b', 'b');
    expect(sim.getPlayer('b')!.layer).toBeGreaterThan(0);
    expect(sim.tryChooseJob('build', 'b')).toBe(true);
    expect(sim.getPlayer('b')!.layer).toBeGreaterThan(0);
    expect(sim.enterTraining('b')).toBe(true);
    expect(sim.surfaceCrew()).toHaveLength(2);
  });

  it('함께 출발한 사람은 한 배에 타고, 모두 직업을 골라야 같이 떨어진다', () => {
    const sim = fresh(), a = sim.player.id, ids = [a, 'b', 'c'];
    for (const id of ['b', 'c', 'late']) sim.addOrReconnectPlayer(id, id);
    sim.boardTogether(ids);
    for (const id of [...ids, 'late']) applyClientAction(sim, id, { type: 'enter_training' });
    const at = (id: string) => sim.getPlayer(id)!;
    expect(new Set(ids.map((id) => at(id).layer)).size).toBe(1);
    expect(at('late').layer).not.toBe(at(a).layer);
    expect(new Set(ids.map((id) => `${at(id).x},${at(id).y}`)).size).toBe(3);
    // 여럿이 캐도 실습대가 다시 찬다.
    const tree = { x: 19, y: TRAINING.CABIN.y - 3, layer: at(a).layer }, tile = sim.world.getTile(tree);
    sim.world.setTile(tree, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    run(sim, 11);
    expect(sim.world.getTile(tree).object).toBe(TileObjectType.AlienTree);
    for (const id of [...ids, 'late']) practise(sim, id);
    sim.tryChooseJob('melee', a); sim.tryChooseJob('build', 'b');
    run(sim, 2);
    expect([sim.cabinFalling(a), sim.waitingForParty(a)]).toEqual([false, { ready: 2, total: 3 }]);
    expect(sim.enterTraining(a)).toBe(false);
    // 혼자 온 사람은 고르면 바로 떨어진다.
    sim.tryChooseJob('smith', 'late');
    expect(sim.cabinFalling('late')).toBe(true);
    sim.tryChooseJob('gather', 'c');
    run(sim, 1.5);
    for (const id of ids) { expect(sim.cabinFalling(id)).toBe(true); expect(sim.enterTraining(id)).toBe(true); expect(sim.inCabin(id)).toBe(false); }
    // 같은 땅에, 서로 겹치지 않게 떨어진다.
    for (const id of ids) for (const other of ids) if (id < other) expect(Math.hypot(at(id).x - at(other).x, at(id).y - at(other).y)).toBeGreaterThan(0.8);
    expect(ids.map((id) => at(id).layer)).toEqual([0, 0, 0]);
    // 모두 떨어지면 일행은 끝난다.
    run(sim, 1.5);
    expect(sim.nights!.party).toBeUndefined();
  });

  it('반 넘게 골랐는데 멈춰 있는 사람은 1분만 기다리고, 나간 사람은 기다리지 않는다', () => {
    const start = (n: number) => {
      const sim = fresh(), ids = [sim.player.id, 'b', 'c'].slice(0, n);
      for (const id of ids.slice(1)) sim.addOrReconnectPlayer(id, id);
      sim.boardTogether(ids);
      for (const id of ids) { sim.enterTraining(id); practise(sim, id); }
      sim.tryChooseJob('melee');
      return sim;
    };
    const slow = start(2);
    run(slow, 50);
    expect(slow.cabinFalling()).toBe(false);
    const back = deserializeSimulation(save(slow));
    expect(back.waitingForParty()).toMatchObject({ ready: 1 });
    run(slow, 12);
    expect(slow.cabinFalling()).toBe(true);
    // 늦게 고른 사람은 고르는 대로 같은 곳으로 뒤따른다.
    slow.enterTraining();
    slow.tryChooseJob('build', 'b');
    expect(slow.enterTraining('b')).toBe(true);
    expect([slow.getPlayer('b')!.layer, slow.player.layer]).toEqual([0, 0]);
    const gone = start(3);
    gone.disconnectPlayer('b'); gone.disconnectPlayer('c');
    run(gone, 1.5);
    expect(gone.cabinFalling()).toBe(true);
  });

  it('함께 탄 사람이 깨어나는 자리는 모두 비어 있다', () => {
    const sim = fresh();
    for (const [x, dy] of TRAINING.CABIN.SEATS) expect(sim['overlapsSolid'](x + 0.5, TRAINING.CABIN.y + dy + 0.5, 0.3, 1), `${x},${dy}`).toBe(false);
  });

  it('저장했다가 열어도 그 자리에서 이어 간다', () => {
    const sim = fresh();
    sim.enterTraining();
    expect(deserializeSimulation(save(sim)).inCabin()).toBe(true);
    sim['learnGather'](sim.player, ItemId.Wood);
    const back = deserializeSimulation(save(sim));
    expect([back.player.layer, back.lessonProgress()]).toEqual([1, 1]);
    // 건너뛰어도 직업은 고르고 떨어진다.
    back.skipLesson();
    expect([back.inCabin(), back.lessonOf()]).toEqual([true, 'job']);
    back.tryChooseJob('smith');
    back.enterTraining();
    expect([back.player.layer, back.lessonOf()]).toEqual([0, null]);
    // 예전 순서로 다 배우고 직업만 남았던 사람은 고르면 바로 본대로 간다.
    const old = fresh();
    old.enterTraining();
    old.nights!.lessons![lessonKey(old.player.name)] = LESSON.DONE;
    Object.assign(old.player, { x: 0.5, y: 1.5 });
    old.tryChooseJob('smith');
    run(old, 1.5);
    expect([old.player.layer, old.lessonOf()]).toEqual([0, null]);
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
    sim['train'](p, 'melee', levelXpFor(3) / 2);
    expect([sim.playerLevel(), p.maxHp, p.hp]).toEqual([3, before + 2 * PLAYER_LEVEL.HP, p.maxHp]);
    sim.renamePlayer(p, '새 이름');
    expect(sim.playerLevel()).toBe(3);
    expect(deserializeSimulation(save(sim)).playerLevel()).toBe(3);
  });

  it('레벨이 없던 저장은 쌓은 스탯 경험으로 시작하고, 직업이 준 몫은 뺀다', () => {
    const sim = fresh();
    const old = save(sim), n = old.nights as unknown as Record<string, unknown>, name = sim.player.name;
    n.jobs = { [`job:${name}`]: 'build' };
    n.stats = { [`build:${name}`]: statXpFor(15), [`gather:${name}`]: levelXpFor(4) };
    delete n.levels; delete n.books;
    const back = deserializeSimulation(old);
    expect(back.playerLevel()).toBe(4);
    expect(back.nights!.levels![levelKey(back.player.name)]).toBe(levelXpFor(4));
  });
});
