import { describe, expect, it } from 'vitest';
import { GameSimulation, applyClientAction } from '../src/core';
import type { ChatEvent } from '../src/core/simulation/entities';

describe('team chat', () => {
  it('cleans, limits and rate-limits messages', () => {
    const sim = new GameSimulation(1);
    const heard: ChatEvent[] = [];
    sim.onChat((event) => heard.push(event));
    expect(sim.sendChat('  안녕\n\u0007 팀!  ', sim.localPlayerId, 1000)).toBe(true);
    expect(sim.sendChat('너무 빨라', sim.localPlayerId, 1200)).toBe(false);
    expect(sim.sendChat('가'.repeat(300), sim.localPlayerId, 2000)).toBe(true);
    expect(sim.sendChat('   ', sim.localPlayerId, 3000)).toBe(false);
    expect(sim.sendChat(42, sim.localPlayerId, 4000)).toBe(false);
    expect(sim.sendChat('누구', 'nobody', 5000)).toBe(false);
    expect(heard.map((m) => m.text)).toEqual(['안녕 팀!', '가'.repeat(100)]);
  });
  it('ignores malformed network actions', () => {
    const sim = new GameSimulation(1);
    expect(() => applyClientAction(sim, sim.localPlayerId, { type: 'chat' } as never)).not.toThrow();
  });
});
