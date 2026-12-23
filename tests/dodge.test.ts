import { describe, expect, it } from 'vitest';
import { GameSimulation, DODGE } from '../src/core/simulation/gameSimulation';

describe('아슬아슬 구르기', () => {
  it('구르는 중에 맞을 뻔하면 피해 없이 다음 공격이 세진다', () => {
    const sim = new GameSimulation(3, 256);
    const p = sim.player;
    p.dashTimer = 0.2;
    p.invulnTimer = 0.2;
    p.dashCooldownTimer = 1;
    sim.damagePlayer(30, p.id);
    expect(p.hp).toBe(p.maxHp);
    expect(p.perfectSeconds).toBe(DODGE.SECONDS);
    expect(p.dashCooldownTimer).toBeCloseTo(DODGE.COOLDOWN);
    sim.damagePlayer(30, p.id);
    expect(p.dashCooldownTimer).toBeCloseTo(DODGE.COOLDOWN);
  });
});
