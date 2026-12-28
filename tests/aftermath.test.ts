import { describe, expect, it } from 'vitest';
import { GameSimulation, NEW_WORLD_LAYOUT } from '../src/core';
import { Aftermath } from '../src/client/render/aftermath';

describe('추락한 뒤 눈뜨기', () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  const play = (one: Aftermath, from: number, seconds: number): number => { let now = from; for (let k = 0; k < seconds * 20; k++) one.update(sim, now += 50); return now; };

  it('일어나라고 할 때까지 쓰러져 있다가, 숨을 고르고 일어나며 화면이 물러난다', () => {
    const one = new Aftermath(); one.begin();
    let now = play(one, 0, 5);
    expect(one.down).toBe(1); expect(one.closeUp).toBeGreaterThan(1.5);
    one.rise(); now = play(one, now, 2.5);
    expect(one.down).toBe(1);
    now = play(one, now, 2.2);
    expect(one.down).toBeGreaterThan(0.3); expect(one.down).toBeLessThan(1);
    now = play(one, now, 2);
    expect(one.down).toBe(0); one.rise(true); expect(one.dazed).toBe(false);
    play(one, now, 10);
    expect(one.closeUp).toBe(1);
  });

  it('건너뛰면 곧바로 일어나고, 조각은 비어 있는 땅에만 놓였다가 멀어지면 사라진다', () => {
    const one = new Aftermath(); one.begin();
    const now = play(one, 0, 0.1); one.rise(true); play(one, now, 1.5);
    expect(one.down).toBe(0);
    const bits = one.debris(sim);
    expect(bits.length).toBeGreaterThan(3);
    for (const b of bits) expect(sim.world.isSolid({ x: Math.floor(b.x), y: Math.floor(b.y), layer: 0 })).toBe(false);
    sim.player.x += 40; one.update(sim, now + 9000);
    expect(one.debris(sim)).toEqual([]);
  });
});
