import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, NEW_WORLD_LAYOUT, STAT_IDS, TREE, TREE_COST, TREE_NODES, TREE_TABLE, adoptSoloSave, deserializeSimulation, isOpen, pointsFor, serializeSimulation, spentOf, statXpFor, type StatId,
} from '../src/core';
import { findCrafted } from '../src/core/combat/crafted';
import { applyClientAction, applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { spanText } from '../src/client/ui/treePanel';

const T0 = 1_800_000_000_000, MIN = 60_000;
const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT }), clock = { now: T0 };
  sim.clock = () => clock.now;
  return { sim, clock };
};
const xp = (sim: GameSimulation, levels: Partial<Record<StatId, number>>, name = sim.player.name) => { for (const [id, l] of Object.entries(levels)) (sim.nights!.stats ??= {})[`${id}:${name}`] = statXpFor(l); };
const node = (stat: StatId, level: number, slot = 3) => TREE_TABLE.find((x) => x.stat === stat && x.level === level && x.slot === slot)!.n;
const pick = (sim: GameSimulation, ...nodes: number[]) => nodes.map((n) => sim.tryTree('pick', n));
const second = (sim: GameSimulation) => { sim['treeTimer'] = 0; sim['tickTrees'](0.1); };
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));

describe('스탯 트리', () => {
  it('50까지 모두 512점을 받고 160칸을 다 찍으려면 1108점이 든다', () => {
    expect([pointsFor(1), pointsFor(5), pointsFor(15), pointsFor(30) * 4, pointsFor(50) * 4]).toEqual([0, 11, 37, 304, 512]);
    expect([TREE_NODES, TREE_TABLE.length, TREE_COST]).toEqual([160, 160, 1108]);
    expect(new Set(TREE_TABLE.map((x) => x.n)).size === 160 && TREE_TABLE.every((x) => x.name && x.desc)).toBe(true);
  });

  it('작은 칸 둘과 레벨이 있어야 큰 칸을 찍고, 첫 줄은 바로 열린다', () => {
    const { sim } = world(), axe = node('combat', 5);
    xp(sim, { combat: 4, gather: 5 });
    expect(sim.treePoints()).toBe(17);
    expect(sim.treeBlock(axe)).toBe('level');
    xp(sim, { combat: 5 });
    expect(sim.treeBlock(axe)).toBe('small');
    expect(sim.treeBlock(node('combat', 10, 0))).toBe('order');
    expect(sim.craftNeed(findCrafted('axe')!)).toEqual(['combat', 5]);
    expect(pick(sim, node('combat', 5, 0), node('combat', 5, 1), axe, axe)).toEqual([true, true, true, false]);
    expect([sim.craftNeed(findCrafted('axe')!), sim.treePoints(), sim.player.maxHp, sim.player.hp]).toEqual([null, 13, 105, 105]);
    // 채집에서 얻은 포인트도 전투에 쓴다.
    pick(sim, node('combat', 5, 2), node('combat', 10, 0), node('combat', 10, 1));
    expect(sim.treePoints()).toBe(7);
  });

  it('레벨만 올라서는 아무것도 열리지 않고, 덤도 칸에서 온다', () => {
    const { sim } = world();
    xp(sim, { combat: 30, craft: 30, build: 30, gather: 30 });
    expect([sim.skillsOf(), sim.craftQuality(), sim.hasUnlock('gather', 30), sim.workPace('build')]).toEqual([[], 1, false, 1]);
    pick(sim, node('craft', 5, 0));
    expect(sim.craftQuality()).toBeGreaterThan(1);
    expect(sim.craftLasting()).toBe(1);
  });

  it('연구는 한 번에 하나씩, 저장하고 꺼 둔 동안에도 실제 시각으로 이어진다', () => {
    const { sim, clock } = world(), dash = node('combat', 10), sword = node('combat', 15);
    sim.tryChooseJob('build');
    xp(sim, { combat: 15 });
    pick(sim, ...[0, 1, 3].map((s) => node('combat', 5, s)), ...[0, 1].map((s) => node('combat', 10, s)), dash);
    expect(sim.treeOf().queue).toEqual([[dash, T0 + 10 * MIN]]);
    pick(sim, node('combat', 15, 0), node('combat', 15, 1), sword);
    expect(sim.treeOf().queue.map(([, end]) => (end - T0) / MIN)).toEqual([10, 15, 20, 50]);
    clock.now += 9 * MIN; second(sim);
    expect(sim.hasUnlock('combat', 10)).toBe(false);
    const back = deserializeSimulation(save(sim));
    back.clock = () => T0 + 16 * MIN;
    const toasts: string[] = []; back.onToast((m) => { toasts.push(m); });
    second(back);
    expect([back.hasUnlock('combat', 10), back.hasUnlock('combat', 15), back.treeOf().queue.length]).toEqual([true, false, 2]);
    expect(toasts.filter((t) => t.includes('연구 2개'))).toHaveLength(1);
    back.clock = () => T0 + 50 * MIN; second(back);
    expect(back.hasUnlock('combat', 15)).toBe(true);
  });

  it('줄은 5개까지이고, 물리면 뒤에 기대던 것도 물러나며 시간이 당겨진다', () => {
    const { sim, clock } = world();
    sim.tryChooseJob('build');
    xp(sim, { combat: 30, craft: 30, gather: 30 });
    pick(sim, ...[0, 1, 3].map((s) => node('combat', 5, s)), ...[0, 1, 2].map((s) => node('combat', 10, s)), ...[0, 1, 3].map((s) => node('craft', 5, s)), ...[0, 1].map((s) => node('craft', 10, s)));
    expect(pick(sim, node('combat', 10), node('combat', 15, 0), node('craft', 10), node('combat', 15, 1), node('combat', 15))).toEqual([true, true, true, true, true]);
    expect(sim.treeBlock(node('combat', 15, 2))).toBe('full');
    // 바로 열리는 것은 줄이 차 있어도 찍는다.
    expect(pick(sim, node('gather', 5, 0))).toEqual([true]);
    const left = sim.treePoints();
    clock.now += 4 * MIN;
    expect(sim.tryTree('cancel', node('combat', 10))).toBe(true);
    expect(sim.treeOf().queue).toEqual([[node('craft', 10), clock.now + 10 * MIN]]);
    expect(sim.treePoints()).toBe(left + 5 + 3 + 3 + 6);
  });

  it('직업은 15까지의 칸을 포인트 없이 열고, 다시 찍어도 남는다', () => {
    const { sim, clock } = world();
    expect(sim.tryChooseJob('combat')).toBe(true);
    expect([sim.treePoints(), sim.hasUnlock('combat', 15), sim.hasUnlock('combat', 20), spentOf(sim.treeOf())]).toEqual([0, true, false, 37]);
    expect(sim.player.maxHp).toBe(115);
    expect(sim.tryTree('reset')).toBe(true);
    xp(sim, { gather: 5 });
    clock.now += TREE.RESET_MS;
    pick(sim, node('gather', 5, 0));
    expect(sim.tryTree('reset')).toBe(true);
    expect([sim.treePoints(), sim.hasUnlock('combat', 15), sim.tryTree('reset')]).toEqual([11, true, false]);
    clock.now += TREE.RESET_MS - 1;
    expect(sim.tryTree('reset')).toBe(false);
  });

  it('기기 시계를 되돌려도 연구가 끝없이 남지 않는다', () => {
    const { sim, clock } = world();
    sim.tryChooseJob('combat'); xp(sim, { combat: 20 });
    pick(sim, node('combat', 20, 0));
    clock.now -= 1000 * MIN; second(sim);
    expect(sim.treeOf().queue[0]![1] - clock.now).toBe(15 * MIN);
  });

  const old = (levels: Partial<Record<StatId, number>>, job: StatId | null) => {
    const { sim } = world();
    if (job) sim.tryChooseJob(job);
    xp(sim, levels);
    sim.player.inventory.setSlot(3, { id: ItemId.GreatSword, count: 1, forge: { mats: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], by: 'a' } });
    const data = save(sim);
    delete data.nights.trees;
    const back = deserializeSimulation(data);
    back.clock = () => T0;
    return back;
  };

  it('하던 사람은 첫 칸을 찍기 전까지 그대로 쓰고, 받은 포인트로는 바로 연다', () => {
    const sim = old({ combat: 20, craft: 10, build: 6, gather: 15 }, 'combat');
    expect(sim.treePoints()).toBe(124 - 37);
    expect([sim.hasUnlock('combat', 20), sim.hasUnlock('gather', 15), sim.hasUnlock('combat', 25), sim.useNeed(sim.player.inventory.getSlot(3))]).toEqual([true, true, false, null]);
    expect(sim.craftQuality()).toBe(3.57);
    expect(sim.tryTree('fill')).toBe(true);
    expect(sim.treeOf().keep).toBeUndefined();
    expect([['combat', 20], ['craft', 10], ['build', 5], ['gather', 15]].map(([id, l]) => sim.hasUnlock(id as StatId, l as number))).toEqual([true, true, true, true]);
    expect([sim.treeOf().queue.length, sim.treePoints() >= 0 && sim.treePoints() < 4, sim.tryTree('fill')]).toEqual([0, true, false]);
    const one = old({ combat: 20, gather: 15 }, null);
    pick(one, node('combat', 5, 0));
    expect([one.hasUnlock('combat', 20), one.treeOf().gift]).toEqual([false, one.treePoints()]);
  });

  it('높은 레벨이 여럿이어도 포인트보다 많이 열지 않고, 레벨 1이면 새로 온 사람과 같다', () => {
    const top = old({ combat: 30, craft: 30, build: 30, gather: 30 }, 'craft');
    top.tryTree('fill');
    expect(spentOf(top.treeOf())).toBeLessThanOrEqual(304);
    expect(STAT_IDS.every((id) => top.hasUnlock(id, 15))).toBe(true);
    expect(old({}, null).treeOf().keep).toBeUndefined();
    const job = old({ gather: 10 }, null);
    job.tryChooseJob('build');
    expect([job.hasUnlock('build', 15), job.hasUnlock('gather', 10)]).toEqual([true, true]);
  });

  it('협동에서는 각자의 트리를 서버가 고치고, 참가자의 남은 시간은 방의 시계를 따른다', () => {
    const { sim } = world();
    sim.addOrReconnectPlayer('b', '친구');
    sim.tryChooseJob('combat', 'b'); xp(sim, { combat: 20 }, '친구');
    applyClientAction(sim, 'b', { type: 'tree', act: 'pick', node: node('combat', 20, 1) });
    for (const bad of [NaN, -1, 96, 1.5, '__proto__']) applyClientAction(sim, 'b', { type: 'tree', act: 'pick', node: bad as number });
    applyClientAction(sim, 'b', { type: 'tree', act: 'constructor' });
    const guest = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT, localPlayerId: 'b' });
    guest.clock = () => T0 + 5000 * MIN;
    applyStatePacket(guest, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, 'b'))));
    expect(guest.treeOf().queue).toEqual([[node('combat', 20, 1), T0 + 15 * MIN]]);
    expect([guest.wallNow(), guest.player.maxHp, isOpen(sim.treeOf(), 0)]).toEqual([T0, 115, false]);
  });

  it('솔로 저장을 다른 이름으로 이어받아도 트리가 따라온다', () => {
    const { sim } = world();
    sim.tryChooseJob('gather');
    const moved = deserializeSimulation(adoptSoloSave(save(sim), 'z', '새 이름'), 'z', '새 이름');
    expect(moved.hasUnlock('gather', 15)).toBe(true);
  });

  it('이름을 바꾸면 스탯과 트리가 따라오고, 접속 중인 사람과 겹치면 번호가 붙는다', () => {
    const { sim } = world();
    const a = sim.addOrReconnectPlayer('a', '민수'), b = sim.addOrReconnectPlayer('b', '민수');
    expect([a.name, b.name]).toEqual(['민수', '민수 2']);
    sim.tryChooseJob('combat', 'a');
    expect([sim.jobOf('b'), sim.treePoints('b')]).toEqual([null, 0]);
    // 번호가 붙은 사람은 다시 들어와도 그대로다.
    b.connected = false; sim.addOrReconnectPlayer('b', '민수');
    expect(b.name).toBe('민수 2');
    a.connected = false; sim.addOrReconnectPlayer('a', '새이름');
    expect([a.name, sim.jobOf('a'), sim.hasUnlock('combat', 15, 'a')]).toEqual(['새이름', 'combat', true]);
    // 남이 쌓아 둔 이름으로 바꿔도 그 기록을 덮지 않고, 접속 중이면 가져가지도 못한다.
    sim.tryChooseJob('build', 'b');
    b.connected = false; sim.addOrReconnectPlayer('b', '새이름');
    expect([b.name, sim.jobOf('b'), sim.jobOf('a')]).toEqual(['새이름 2', 'build', 'combat']);
  });

  it('건물과 장비 제작이 칸만큼 빨라진다', () => {
    const { sim } = world();
    xp(sim, { build: 5 });
    pick(sim, node('build', 5, 2));
    expect(sim['timed'](50, 'build', sim.player.id)).toEqual({ left: 48, pace: 0.96 });
    expect(sim.orderSpec('mortar', { pace: 0.96 })!.seconds).toBeCloseTo(57.6);
  });

  it('남은 시간을 짧게 적는다', () => {
    expect([12 * 3600, 5430, 600, 300, 61, 9, 0].map((s) => spanText(s * 1000))).toEqual(['12시간', '1시간 30분', '10분', '5분', '1분 1초', '9초', '0초']);
  });
});
