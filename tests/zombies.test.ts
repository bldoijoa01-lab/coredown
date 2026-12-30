import { describe, expect, it } from 'vitest';
import { BALANCE, FIRST_DAY_DONE, GameSimulation, NEW_WORLD_LAYOUT, NIGHT, createEmptyInput, prologueWaveFlag } from '../src/core';
import { zombieLook } from '../src/client/three/zombies';

const run = (sim: GameSimulation, seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += 0.1) { sim.tick(0.1, createEmptyInput()); each?.(); } };

describe('밤의 좀비', () => {
  it('해가 뜨면 남은 좀비는 볕에 타서 쓰러지고 대장은 버틴다', () => {
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT }), toasts: string[] = [];
    sim['activateShipBase'](sim.player);
    for (const flag of [prologueWaveFlag(0), prologueWaveFlag(1), FIRST_DAY_DONE]) sim.guideFlags.add(flag);
    sim.timeOfDay = 0.5; run(sim, 0.2); sim.timeOfDay = NIGHT.DUSK - 1 / BALANCE.DAY_CYCLE_SECONDS;
    run(sim, NIGHT.SECONDS - 5, () => { sim.enemies.length = 0; });
    expect(sim.nights!.started).toBe(true);
    const c = sim.coreCoord!, put = (kind: 'charger' | 'tank') => { const e = sim['spawnEnemy'](kind, c.x + 30, c.y, 0)!; e.speed = 0; return e; };
    const weak = put('charger'), heavy = put('tank'), chief = put('tank'); chief.leader = true;
    const hp = [weak.hp, heavy.hp, chief.hp];
    run(sim, 3); expect([weak.hp, heavy.hp, chief.hp]).toEqual(hp);
    sim['emitToast'] = (text: string) => { toasts.push(text); };
    run(sim, NIGHT.SUN_SECONDS + 8);
    expect(sim.enemies).toContain(chief); expect(sim.enemies).not.toContain(weak); expect(sim.enemies).not.toContain(heavy);
    expect(toasts.filter((t) => t.includes('볕에'))).toHaveLength(1);
  });
  it('달리는 좀비는 한 마리씩 차림이 다르고 대장은 정해진 차림이다', () => {
    expect(new Set([0, 1, 2, 3].map((id) => zombieLook('charger', id))).size).toBe(3);
    expect(zombieLook('charger', 1, true)).toBe('charger'); expect(zombieLook('tank', 1)).toBe('tank');
  });
});
