import './classicRules';
import { describe, expect, it } from 'vitest';
import { GameSimulation, NEW_WORLD_LAYOUT, createEmptyInput, deserializeSimulation, nextPrologueWave, serializeSimulation } from '../src/core';

const newWorld = (seed: number) => {
  const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return sim;
};
const run = (sim: GameSimulation, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) sim.tick(0.1, createEmptyInput());
};

describe('첫 두 번의 습격', () => {
  it('comes right after the base starts, and the core survives even an idle beginner', () => {
    for (const seed of [1, 7, 42]) {
      const sim = newWorld(seed);
      run(sim, 1);
      expect(sim.threat.isWarningActive).toBe(true);
      expect(sim.enemies).toHaveLength(0);
      run(sim, 30);
      expect(sim.enemies.filter((e) => !e.isNestGuard)).toHaveLength(2);
      expect(sim.threat.waveNumber).toBe(1);
      run(sim, 200);
      expect(nextPrologueWave(sim.guideFlags)).toBeNull();
      expect(sim.coreState!.hp).toBeGreaterThan(0);
      console.log(seed, 'hp', sim.coreState!.hp, 'left', sim.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer).length, 'cleared', sim.stats.wavesCleared);
    }
  });

  it('keeps progress across a save and never starts in older worlds', () => {
    const sim = newWorld(5);
    run(sim, 31);
    const loaded = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' }));
    expect(nextPrologueWave(loaded.guideFlags)).toBe(1);
    expect(nextPrologueWave(new GameSimulation(5).guideFlags)).toBeNull();
  });
});
