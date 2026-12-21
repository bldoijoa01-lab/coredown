import { describe, expect, it } from 'vitest';
import {
  GameSimulation,
  createEmptyInput,
  deserializeSimulation,
  serializeSimulation,
  timeLabel,
  weatherAt,
} from '../src/core';

describe('날씨·시간 시스템', () => {
  it('같은 시드·날짜·시각은 같은 날씨이고 첫날 낮은 맑다', () => {
    for (const t of [0.1, 0.3, 0.6]) expect(weatherAt(42, 1, t)).toBe('clear');
    expect(weatherAt(42, 5, 0.3)).toBe(weatherAt(42, 5, 0.3));
    const seen = new Set<string>();
    for (let day = 2; day < 60; day++) seen.add(weatherAt(42, day, 0.3));
    expect([...seen].sort()).toEqual(['clear', 'fog', 'rain']);
  });

  it('자정을 넘기면 날짜가 올라가고 저장·불러오기가 보존한다', () => {
    const sim = new GameSimulation(42);
    expect(sim.day).toBe(1);
    sim.timeOfDay = 0.999;
    sim.tick(1, createEmptyInput());
    expect(sim.day).toBe(2);
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'T', worldName: 'T', reason: 'manual' }))));
    expect(loaded.day).toBe(2);
    expect(loaded.weather).toBe(sim.weather);
  });

  it('시간 이름이 밤 판정과 맞는다', () => {
    const sim = new GameSimulation(42);
    for (let t = 0; t < 1; t += 0.01) {
      sim.timeOfDay = t;
      expect(timeLabel(t) === '밤').toBe(sim.isNight());
    }
  });
});
