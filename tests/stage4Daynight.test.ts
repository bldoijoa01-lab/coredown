import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  GameSimulation,
  createEmptyInput,
  deserializeSimulation,
  serializeSimulation,
} from '../src/core';

describe('낮/밤 주기 (stage 4b)', () => {
  it('시계는 600초에 한 바퀴 돌고 밤 판정이 맞다', () => {
    const sim = new GameSimulation(7);
    expect(sim.isNight()).toBe(false);
    const start = sim.timeOfDay;
    for (let i = 0; i < 600; i++) sim.tick(1, createEmptyInput());
    expect(sim.timeOfDay).toBeCloseTo(start, 5);
    sim.timeOfDay = 0.9;
    expect(sim.isNight()).toBe(true);
    sim.timeOfDay = 0.5;
    expect(sim.isNight()).toBe(false);
  });

  it('밤에는 위협이 1.5배 빨리 쌓인다', () => {
    const run = (t: number): number => {
      const sim = new GameSimulation(7);
      sim.threat.activate();
      sim.timeOfDay = t;
      sim.tick(0.01, createEmptyInput()); // 한 틱 후 시각은 거의 그대로
      const before = sim.threat.threatLevel;
      sim.timeOfDay = t;
      sim.tick(1, createEmptyInput());
      return sim.threat.threatLevel - before;
    };
    const day = run(0.5);
    const night = run(0.95);
    expect(night / day).toBeCloseTo(BALANCE.NIGHT_THREAT_MULTIPLIER, 1);
  });

  it('저장/불러오기가 시각을 보존한다', () => {
    const sim = new GameSimulation(7);
    sim.timeOfDay = 0.77;
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'T', worldName: 'T', reason: 'manual' }))));
    expect(loaded.timeOfDay).toBeCloseTo(0.77, 5);
  });
});
