import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, LESSON_FOE, NEW_WORLD_LAYOUT, PlayerState, createEmptyInput, deserializeSimulation, serializeSimulation, type PlayerInputState,
} from '../src/core';
import { applyClientAction, applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { lessonTask } from '../src/client/ui/starterTask';

const fresh = () => new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
const dig = (sim: GameSimulation, id: ItemId, p = sim.player) => sim['giveDrop'](p, p.currentTileCoord, id, 0, 1, 1, true);
const idle = (p: PlayerState): PlayerInputState => ({ ...createEmptyInput(p.selectedHotbarIndex), aimWorldX: p.x + 1, aimWorldY: p.y });
const run = (sim: GameSimulation, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) sim.tickMultiplayer(0.05, new Map(sim.getConnectedPlayers().map((p) => [p.id, idle(p)]))); };
const foes = (sim: GameSimulation, id = sim.player.id) => sim.enemies.filter((e) => e.lesson === id);
const toFoe = (sim: GameSimulation, p = sim.player) => { dig(sim, ItemId.Wood, p); dig(sim, ItemId.Stone, p); p.inventory.addItem(ItemId.WoodSpear, 1); p.inventory.addItem(ItemId.StoneAxe, 1); };
const kill = (sim: GameSimulation, by: PlayerState, e = foes(sim)[0]!) => sim['strikeByHand'](by, e, 999, 0, 0, false, undefined);
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));

describe('배우기', () => {
  it('기지를 켜기 전에 직업, 채집, 창, 작은 적 순서로 간다', () => {
    const sim = fresh();
    expect([sim.lessonOf(), sim.needsTraining()]).toEqual(['job', true]);
    expect(sim.tryChooseJob('build')).toBe(true);
    expect(sim.lessonOf()).toBe('gather');
    dig(sim, ItemId.Wood); dig(sim, ItemId.Wood); dig(sim, ItemId.Fiber);
    expect([sim.lessonOf(), sim.lessonProgress()]).toEqual(['gather', 1]);
    dig(sim, ItemId.Stone);
    run(sim, 1.5);
    expect([sim.lessonOf(), foes(sim).length]).toEqual(['spear', 0]);
    sim.player.inventory.addItem(ItemId.WoodSpear, 1);
    run(sim, 1.5);
    expect(sim.lessonOf()).toBe('spear');
    sim.player.inventory.addItem(ItemId.StoneAxe, 1);
    run(sim, 2.5);
    expect([sim.lessonOf(), foes(sim).length, sim.coreCoord]).toEqual(['foe', 1, null]);
    kill(sim, sim.player);
    run(sim, 2);
    expect([sim.lessonOf(), foes(sim).length]).toEqual([null, 0]);
  });

  it('연습 상대는 다가와 때리지만 쓰러뜨리지 않고, 습격으로 세지 않는다', () => {
    for (const seed of [1, 7, 97, 194]) {
      const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT }), p = sim.player;
      sim.tryChooseJob('build');
      toFoe(sim);
      run(sim, 2.5);
      const e = foes(sim)[0]!;
      expect(Math.hypot(e.x - p.x, e.y - p.y), `시드 ${seed}`).toBeLessThanOrEqual(LESSON_FOE.FAR);
      run(sim, 10);
      expect(Math.hypot(e.x - p.x, e.y - p.y), `시드 ${seed}`).toBeLessThan(2);
      expect(p.hp).toBeLessThan(p.maxHp);
      p.hp = p.maxHp * LESSON_FOE.SPARE_HP + 1;
      for (let i = 0; i < 40; i++) { run(sim, 0.5); expect(p.hp).toBeGreaterThan(p.maxHp * LESSON_FOE.SPARE_HP - LESSON_FOE.DAMAGE * 2); }
      const killed = sim.stats.enemiesKilled;
      kill(sim, p);
      expect([sim.stats.enemiesKilled, sim.nights!.tally]).toEqual([killed, undefined]);
    }
  });

  it('늦게 온 사람도 혼자 배우고, 연습 상대는 그 사람만 쫓으며 나가면 사라진다', () => {
    const sim = fresh();
    sim['activateShipBase'](sim.player);
    sim.tryChooseJob('melee');
    sim.skipLesson();
    sim.timeOfDay = 0.3;
    const mate = sim.addOrReconnectPlayer('b', '친구');
    expect([sim.lessonOf(), sim.lessonOf('b')]).toEqual([null, 'job']);
    sim.tryChooseJob('smith', 'b');
    toFoe(sim, mate);
    run(sim, 2.5);
    expect([foes(sim).length, foes(sim, 'b').length]).toEqual([0, 1]);
    const hp = sim.player.hp;
    run(sim, 10);
    expect([sim.player.hp, mate.hp < mate.maxHp]).toEqual([hp, true]);
    sim.disconnectPlayer('b');
    run(sim, 1.5);
    expect(foes(sim, 'b')).toHaveLength(0);
    sim.addOrReconnectPlayer('b', '친구');
    run(sim, 1.5);
    // 다른 사람이 잡아 줘도 막히지 않는다.
    kill(sim, sim.player, foes(sim, 'b')[0]);
    expect(sim.lessonOf('b')).toBeNull();
  });

  it('밤에는 연습 상대를 보내지 않고, 몰려온 적을 잡으면 된다', () => {
    const sim = fresh();
    sim.tryChooseJob('build');
    toFoe(sim);
    sim.timeOfDay = 0.9;
    run(sim, 3);
    expect([sim.lessonOf(), foes(sim).length]).toEqual(['foe', 0]);
    kill(sim, sim.player, sim.spawnEnemy('grazer', sim.player.x + 1, sim.player.y, 0, { isNestGuard: true }));
    expect(sim.lessonOf()).toBe('foe');
    kill(sim, sim.player, sim.spawnEnemy('charger', sim.player.x + 1, sim.player.y, 0, {}));
    expect(sim.lessonOf()).toBeNull();
  });

  it('건너뛰려면 직업부터 골라야 하고, 협동 참가자의 화면과 서버가 같다', () => {
    const host = fresh();
    host.addOrReconnectPlayer('b', '친구');
    applyClientAction(host, 'b', { type: 'skip_lesson' });
    expect(host.lessonOf('b')).toBe('job');
    host.tryChooseJob('gather', 'b');
    applyClientAction(host, 'b', { type: 'skip_lesson' });
    const guest = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT, localPlayerId: 'b' });
    applyStatePacket(guest, JSON.parse(JSON.stringify(buildStatePacket(host, 1, 'b'))));
    expect([host.lessonOf(), host.lessonOf('b'), guest.lessonOf()]).toEqual(['job', null, null]);
    expect([host.skipLesson('b'), host.jobOf('b')]).toEqual([false, 'gather']);
  });

  it('진도는 저장되고, 배우기 전의 저장에 있던 사람은 직업만 고른다', () => {
    const sim = fresh();
    const old = save(sim);
    sim.tryChooseJob('build');
    dig(sim, ItemId.Wood);
    expect(deserializeSimulation(save(sim)).lessonProgress()).toBe(1);
    delete old.nights.lessons;
    const back = deserializeSimulation(old);
    expect([back.lessonOf(), back.needsTraining()]).toEqual(['job', false]);
    back.tryChooseJob('smith');
    expect(back.lessonOf()).toBeNull();
    back.addOrReconnectPlayer('b', '새 친구');
    expect(back.needsTraining('b')).toBe(true);
    // 배운 기록이 남지 않은 채 직업이 있는 사람은 처음부터 다시 시키지 않는다.
    const named = save(sim);
    named.nights.lessons = {};
    expect(deserializeSimulation(named).lessonOf()).toBeNull();
    delete old.nights;
    expect(deserializeSimulation(old).lessonOf()).toBe('job');
  });

  it('안내는 상자가 남았는지, 재료가 모였는지에 맞춰 말한다', () => {
    const say = (step: 'job' | 'gather' | 'spear' | 'foe', more: object = {}) => lessonTask({ step, progress: 1, moved: true, crates: 0, night: false, count: () => 0, ...more });
    expect(say('gather').materials.map((m) => m.have)).toEqual([1, 0]);
    expect(say('gather', { progress: 0, moved: false, training: true }).how).toContain('WASD');
    expect(say('spear', { crates: 3 }).how).toContain('화물 상자');
    expect(say('spear').how).not.toContain('화물 상자');
    expect([say('spear').craft, say('spear', { count: () => 9 }).craft]).toEqual([false, true]);
    expect(say('foe', { night: true }).how).not.toBe(say('foe').how);
  });
});
