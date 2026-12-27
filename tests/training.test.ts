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
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));

describe('시작 이야기의 땅', () => {
  it('구조선에서 직업을 고르면 숲에 떨어지고, 다 배워 동쪽 길로 나가면 본대에 닿는다', () => {
    const sim = fresh(), p = sim.player;
    expect(sim.enterTraining()).toBe(true);
    expect([p.layer, sim.inCabin(), sim.lessonOf()]).toEqual([1, true, 'job']);
    const { CABIN } = TRAINING, inFront = CABIN.y + 1 - CABIN.HALF_H;
    expect(CABIN.LOCKERS.map((x) => sim.lockerAt(x + 0.5, inFront + 0.5, 1))).toEqual([0, 1, 2, 3]);
    // 객실 밖은 우주라 나갈 수 없다.
    for (const way of [{ moveX: 1 }, { moveY: 1 }, { moveX: -1 }, { moveY: -1 }] as const) { run(sim, 4, way); expect(p.x > CABIN.LEFT && p.x < CABIN.RIGHT + 1 && Math.abs(p.y - CABIN.y - 0.5) < CABIN.HALF_H).toBe(true); }
    const epoch = p.moveEpoch;
    expect(sim.tryChooseJob('gather')).toBe(true);
    // 객실이 떨어지는 장면이 끝나면 화면이 다시 부른다.
    expect(sim.inCabin()).toBe(true);
    expect(sim.enterTraining()).toBe(true);
    expect([p.layer, sim.inCabin(), sim.lessonOf(), p.moveEpoch > epoch]).toEqual([1, false, 'gather', true]);
    const things = new Set<TileObjectType>();
    for (let y = -6; y <= 6; y++) for (let x = -10; x <= 10; x++) things.add(sim.world.getTile({ x, y, layer: 1 }).object);
    for (const id of [TileObjectType.AlienTree, TileObjectType.StoneWall, TileObjectType.AlienGrass, TileObjectType.CabinWreck]) expect(things).toContain(id);
    p.inventory.addItem(ItemId.WorkbenchItem, 1);
    expect(sim.canPlaceObjectAt({ x: 1, y: 1, layer: 1 }, TileObjectType.Workbench)).toBe(false);
    for (const id of [ItemId.Wood, ItemId.Stone]) sim['learnGather'](p, id);
    expect(sim.lessonOf()).toBe('spear');
    for (const [id, n] of [[ItemId.Twig, 4], [ItemId.Pebble, 4], [ItemId.Fiber, 4]] as const) p.inventory.addItem(id, n);
    for (const type of ['spear', 'hatchet'] as const) expect(sim.tryAssemble(type, [ItemId.Pebble, ItemId.Twig, ItemId.Fiber], [])).toBe(true);
    // 밤이어도 작은 적이 온다.
    sim.timeOfDay = 0.9;
    run(sim, 2.5);
    const foe = sim.enemies.find((e) => e.lesson === p.id)!;
    expect(foe.layer).toBe(1);
    sim['strikeByHand'](p, foe, 999, 0, 0, false, undefined);
    expect([sim.lessonOf(), p.layer]).toEqual(['leave', 1]);
    Object.assign(p, { x: 9.5, y: 0.5 });
    run(sim, 4, { moveX: 1 });
    expect([p.layer, p.hp, sim.lessonOf()]).toEqual([0, p.maxHp, null]);
    expect(p.inventory.countOf(ItemId.WoodSpear)).toBe(1);
    expect(sim.enterTraining()).toBe(false);
  });

  it('떨어진 숲은 바위로 막혀 있어 동쪽 길로만 나간다', () => {
    const sim = fresh(), seen = new Set<string>(), todo: number[][] = [[TRAINING.START.x, TRAINING.START.y]];
    while (todo.length) {
      const [x, y] = todo.pop()!, key = `${x},${y}`;
      if (seen.has(key) || sim.world.getTile({ x: x!, y: y!, layer: 1 }).object === TileObjectType.Bedrock) continue;
      seen.add(key);
      expect(Math.abs(y!) < TRAINING.HALF_H && x! > -TRAINING.HALF_W && x! < TRAINING.HALF_W + TRAINING.LANE, key).toBe(true);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) todo.push([x! + i, y! + j]);
    }
    expect(seen.has(`${TRAINING.EXIT},0`)).toBe(true);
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
    sim.disconnectPlayer('b');
    sim.addOrReconnectPlayer('b', 'b');
    expect(sim.getPlayer('b')!.layer).toBeGreaterThan(0);
    expect(sim.tryChooseJob('build', 'b')).toBe(true);
    expect(sim.getPlayer('b')!.layer).toBeGreaterThan(0);
    sim.skipLesson('b');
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
    expect(new Set(ids.map((id) => `${at(id).layer}`)).size).toBe(1);
    // 여럿이 캐도 숲이 다시 찬다.
    const tree = { x: -8, y: 0, layer: at(a).layer }, tile = sim.world.getTile(tree);
    sim.world.setTile(tree, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    run(sim, 21);
    expect(sim.world.getTile(tree).object).toBe(TileObjectType.AlienTree);
    // 모두 본대에 닿으면 일행은 끝난다.
    for (const id of ids) sim.skipLesson(id);
    run(sim, 1.5);
    expect(sim.nights!.party).toBeUndefined();
  });

  it('반 넘게 골랐는데 멈춰 있는 사람은 1분만 기다리고, 나간 사람은 기다리지 않는다', () => {
    const start = (n: number) => {
      const sim = fresh(), ids = [sim.player.id, 'b', 'c'].slice(0, n);
      for (const id of ids.slice(1)) sim.addOrReconnectPlayer(id, id);
      sim.boardTogether(ids);
      for (const id of ids) sim.enterTraining(id);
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
    // 늦게 고른 사람은 고르는 대로 같은 숲으로 뒤따른다.
    slow.enterTraining();
    slow.tryChooseJob('build', 'b');
    expect(slow.enterTraining('b')).toBe(true);
    expect(slow.getPlayer('b')!.layer).toBe(slow.player.layer);
    const gone = start(3);
    gone.disconnectPlayer('b'); gone.disconnectPlayer('c');
    run(gone, 1.5);
    expect(gone.cabinFalling()).toBe(true);
  });

  it('함께 탄 사람이 깨어나고 떨어지는 자리는 모두 비어 있다', () => {
    const sim = fresh();
    for (const [x, dy] of TRAINING.CABIN.SEATS) expect(sim['overlapsSolid'](x + 0.5, TRAINING.CABIN.y + dy + 0.5, 0.3, 1), `${x},${dy}`).toBe(false);
    for (const [x, y] of TRAINING.SPOTS) expect(sim['overlapsSolid'](x + 0.5, y + 0.5, 0.3, 1), `${x},${y}`).toBe(false);
  });

  it('저장했다가 열어도 그 자리에서 이어 간다', () => {
    const sim = fresh();
    sim.enterTraining();
    expect(deserializeSimulation(save(sim)).inCabin()).toBe(true);
    sim.tryChooseJob('smith');
    sim.enterTraining();
    sim['learnGather'](sim.player, ItemId.Wood);
    const back = deserializeSimulation(save(sim));
    expect([back.player.layer, back.lessonProgress()]).toEqual([1, 1]);
    back.skipLesson();
    expect(back.player.layer).toBe(0);
    // 예전 순서로 다 배우고 직업만 남았던 사람은 고르면 바로 본대로 간다.
    const old = fresh();
    old.enterTraining();
    old.nights!.lessons![lessonKey(old.player.name)] = LESSON.DONE;
    Object.assign(old.player, { x: 0.5, y: 1.5 });
    old.tryChooseJob('smith');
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
