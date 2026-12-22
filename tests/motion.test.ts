import { describe, expect, it } from 'vitest';
import { HIT_SEC, LUNGE_SEC, POP_SEC, enemyPose, popScale, turnToward, type EnemyMotion } from '../src/client/render/motion';

const still: EnemyMotion = { speed: 0, velX: 0, lunge: 0, hit: 0, age: 9, lastAttack: 0 };

describe('움직임', () => {
  it('포신은 가까운 쪽으로 돈다', () => {
    expect(turnToward(3, -3, 0.5)).toBeGreaterThan(3);
    expect(Math.cos(turnToward(3, -3, 1))).toBeCloseTo(Math.cos(-3));
  });

  it('새로 놓인 물건은 끝나면 원래 크기다', () => {
    expect(popScale(0).y).toBeLessThan(0.4);
    expect(popScale(POP_SEC)).toEqual({ x: 1, y: 1 });
  });

  it('달려들 때는 앞으로, 맞으면 뒤로 밀린다', () => {
    for (const facing of [1, -1]) {
      expect(enemyPose('charger', 1, 0, facing, { ...still, lunge: LUNGE_SEC / 2 }).x * facing).toBeGreaterThan(0);
      expect(enemyPose('charger', 1, 0, facing, { ...still, hit: HIT_SEC }).x * facing).toBeLessThan(0);
    }
    const rest = enemyPose('tank', 1, 0.3, 1, still);
    expect(rest.x).toBe(0);
    expect(Math.abs(rest.sy - 1)).toBeLessThan(0.05);
  });
});
