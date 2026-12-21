import { describe, expect, it } from 'vitest';
import { GamePhase, GameSimulation, PlaytestRecorder, createEmptyInput } from '../src/core';

function ready(): GameSimulation {
  const sim = new GameSimulation(42);
  sim.coreCoord = { x: 0, y: 0, layer: 0 };
  (sim as unknown as { phase: GamePhase }).phase = GamePhase.ActiveDefense;
  return sim;
}

describe('플레이테스트 준비', () => {
  it('연습 습격은 코어 설치 전에는 시작하지 않는다', () => {
    expect(new GameSimulation(42).startPracticeRaid()).toBe(false);
  });

  it('연습 습격은 약한 2마리이며 웨이브 수를 올리지 않고, 겹쳐 시작되지 않는다', () => {
    const sim = ready();
    const wave = sim.threat.waveNumber;
    expect(sim.startPracticeRaid()).toBe(true);
    expect(sim.enemies).toHaveLength(2);
    expect(sim.enemies.every((e) => e.practice && e.hp < e.maxHp)).toBe(true);
    expect(sim.threat.waveNumber).toBe(wave);
    expect(sim.startPracticeRaid()).toBe(false);
  });

  it('습격 시작·종료와 쓰러짐을 기록한다', () => {
    const sim = ready();
    const rec = new PlaytestRecorder();
    rec.observe(sim, 1);
    sim.startPracticeRaid();
    rec.observe(sim, 1);
    sim.player.lifeState = 'downed';
    rec.observe(sim, 1);
    sim.enemies.length = 0;
    rec.observe(sim, 5);
    expect(rec.log.events.map((e) => e.type)).toEqual(['raid_start', 'down', 'raid_end']);
    expect(rec.log.events[2]).toMatchObject({ practice: true, downs: 1, seconds: 6 });
  });

  it('첫 성과는 한 번만 알리고, 불러온 월드의 옛 성과는 건너뛴다', () => {
    const sim = ready();
    const rec = new PlaytestRecorder();
    rec.observe(sim, 0);
    sim.power.addNode({ id: 'gen', kind: 'generator', x: 1.5, y: 1.5, supplyWatts: 60 });
    expect(rec.observe(sim, 1)).toMatchObject([{ type: 'milestone', id: 'first_power' }]);
    expect(rec.observe(sim, 1)).toEqual([]);
    const loaded = new PlaytestRecorder();
    expect(loaded.observe(sim, 0)).toEqual([]);
    expect(loaded.observe(sim, 1)).toEqual([]);
  });

  it('연습 적은 실제로 처치될 때까지 시뮬레이션에서 움직인다', () => {
    const sim = ready();
    sim.startPracticeRaid();
    const before = sim.enemies.map((e) => ({ x: e.x, y: e.y }));
    for (let i = 0; i < 20; i++) sim.tick(0.05, createEmptyInput());
    expect(sim.enemies.some((e, i) => e.x !== before[i]!.x || e.y !== before[i]!.y)).toBe(true);
  });
});
