import { describe, expect, it } from 'vitest';
import { ARRIVAL, ARRIVAL_TOTAL, arrivalPose } from '../src/client/render/arrivalShip';

describe('합류 수송선', () => {
  it('내려앉고, 내려 준 뒤, 다시 올라가 사라진다', () => {
    expect(arrivalPose(0).lift).toBeGreaterThan(0);
    const landed = arrivalPose(ARRIVAL.DESCEND);
    expect(landed.lift).toBe(0);
    expect(landed.riding).toBe(true);
    const out = arrivalPose(ARRIVAL.DESCEND + ARRIVAL.OPEN + ARRIVAL.WALK);
    expect(out.walk).toBeCloseTo(1);
    expect(out.riding).toBe(false);
    const gone = arrivalPose(ARRIVAL_TOTAL);
    expect(gone.lift).toBeGreaterThan(0);
    expect(gone.alpha).toBe(0);
  });
});
