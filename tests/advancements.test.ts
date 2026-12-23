import { describe, expect, it } from 'vitest';
import { ADVANCEMENTS, GameSimulation, createEmptyInput, deserializeSimulation, serializeSimulation } from '../src/core';

describe('월드 도전과제', () => {
  it('나무가 끊기지 않고 자리가 겹치지 않는다', () => {
    const ids = new Set(ADVANCEMENTS.map((a) => a.id));
    expect(ids.size).toBe(ADVANCEMENTS.length);
    expect(ADVANCEMENTS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(ADVANCEMENTS.map((a) => `${a.tab},${a.col},${a.row}`)).size).toBe(ADVANCEMENTS.length);
    for (const a of ADVANCEMENTS) if (a.parent) expect(ADVANCEMENTS.find((p) => p.id === a.parent)?.tab).toBe(a.tab);
  });

  it('달성 기록은 월드에 저장된다', () => {
    const sim = new GameSimulation(7, 256, { worldLayout: 'crash_site' });
    sim.tick(1.1, createEmptyInput());
    expect(sim.guideFlags.has('adv:start')).toBe(true);
    expect(sim.guideFlags.has('adv:base')).toBe(false);
    sim.guideFlags.add('gather');
    sim.tick(1.1, createEmptyInput());
    const resumed = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' }));
    expect(resumed.guideFlags.has('adv:cargo')).toBe(true);
  });
});
