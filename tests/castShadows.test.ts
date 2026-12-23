import { describe, expect, it } from 'vitest';
import { lampCast, sunCast } from '../src/client/render/castShadows';

const lamp = { worldX: 10, worldY: 10, radiusTiles: 5, colorHex: '#ffffff', bloomHex: 0xffffff, intensity: 1, flickerSeed: 0 };

describe('그림자', () => {
  it('아침에는 왼쪽, 저녁에는 오른쪽으로 길고 한낮에는 짧다', () => {
    const morning = sunCast(0.28), noon = sunCast(0.5), evening = sunCast(0.74);
    expect(morning.x).toBeLessThan(0);
    expect(evening.x).toBeGreaterThan(0);
    expect(Math.abs(noon.x)).toBeLessThan(Math.abs(evening.x));
    expect(Math.abs(noon.x)).toBeLessThan(Math.abs(morning.x));
  });

  it('해가 없으면 그림자도 없다', () => {
    expect(sunCast(0.1).alpha).toBe(0);
    expect(sunCast(0.95).alpha).toBe(0);
  });

  it('불빛에서 멀어지는 쪽으로 지고, 불빛 밖과 불 자신에는 지지 않는다', () => {
    expect(lampCast(12, 10, [lamp])!.x).toBeGreaterThan(0);
    expect(lampCast(10, 8, [lamp])!.y).toBeLessThan(0);
    expect(lampCast(16, 10, [lamp])).toBeNull();
    expect(lampCast(10, 10, [lamp])).toBeNull();
    expect(lampCast(11, 10, [lamp])!.alpha).toBeGreaterThanOrEqual(lampCast(14, 10, [lamp])!.alpha);
  });
});
