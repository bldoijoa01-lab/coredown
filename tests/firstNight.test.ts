import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { MoodPicker } from '../src/client/audio/mood';
import { NIGHT_WORDS } from '../src/client/ui/starterTask';

const world = (seed: number) => {
  const sim = new core.GameSimulation(seed, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.player.inventory.addItem(core.ItemId.WoodSpear, 1);
  return sim;
};

describe('첫 밤의 장면', () => {
  it('goes quiet, watches, holds its breath, then fights, in that order', () => {
    for (const seed of [42, 7919, 7919 * 4]) {
      const sim = world(seed), seen: string[] = [], at: Record<string, number> = {};
      let t = 0, dice = seed;
      const roll = () => (dice = (dice * 48271) % 2147483647) / 2147483647;
      for (; t < 700 && sim.day < 2 || sim.isNight() && t < 700; t += 0.1) {
        sim.tick(0.1, core.createEmptyInput());
        sim.player.hp = sim.player.maxHp; sim.coreState!.hp = sim.coreState!.maxHp;
        const act = core.firstNightAct(sim);
        if (act && act !== seen.at(-1)) { seen.push(act); at[act] ??= t; }
        // 닿은 적은 곧 잡힌다고 친다.
        if (act === 'fight') for (const e of [...sim.enemies]) if (!e.isNestGuard && !e.nightRoamer && roll() < 0.02) sim.enemies.splice(sim.enemies.indexOf(e), 1);
      }
      expect(seen.slice(0, 4), String(seed)).toEqual(['hush', 'eyes', 'still', 'fight']);
      expect(seen).toContain('lull');
      expect(seen.at(-1)).toBe('calm');
      // 눈을 지켜볼 시간과, 꺼진 뒤 달려올 시간이 있다.
      expect(at.still! - at.eyes!).toBeGreaterThan(20);
      expect(at.fight! - at.still!).toBeGreaterThan(2);
    }
  });

  it('happens only on the first night, once', () => {
    const sim = world(42);
    while (!sim.isNight()) sim.tick(0.1, core.createEmptyInput());
    sim.tick(0.1, core.createEmptyInput());
    expect(core.firstNightAct(sim)).toBe('eyes');
    sim.nights!.losses = 1;
    expect(core.firstNightAct(sim)).toBeNull();
    sim.nights!.losses = 0; sim.nights!.night = 2;
    expect(core.firstNightAct(sim)).toBeNull();
    expect(core.waveTimes(2, 1)[0]).toBeGreaterThan(core.waveTimes(2, 2)[0]!);
  });

  it('stops the music until they are close, and has words for every quiet act', () => {
    const moods = new MoodPicker(), scene = { inSession: true, silent: false, rocket: false, warning: true, foes: 0, boss: false, night: true, timeOfDay: 0.82 };
    expect(moods.pick({ ...scene, hush: true }, 0.1)).toBe('hush');
    expect(moods.pick({ ...scene, foes: 2 }, 0.1)).toBe('combat');
    for (const act of ['hush', 'eyes', 'still', 'lull', 'calm'] as const) expect(NIGHT_WORDS[act]).toBeDefined();
  });
});
