import { describe, expect, it } from 'vitest';
import { laterRadio, type LaterState } from '../src/client/ui/laterRadio';

const later: LaterState = { flags: new Set(), coreLevel: 1, lamps: 0, rocketBuilt: false, growth: { title: '코어 Lv2', how: '모아' } };

describe('laterRadio', () => {
  it('walks from turret supply to lights to core growth', () => {
    expect(laterRadio(later)?.title).toBe('포탑에 탄약 상자 붙이기');
    expect(laterRadio({ ...later, flags: new Set(['turret-supply']) })?.title).toBe('밤 대비하기');
    expect(laterRadio({ ...later, flags: new Set(['turret-supply']), lamps: 1 })?.title).toBe('코어 Lv2');
    expect(laterRadio({ ...later, coreLevel: 2 })?.title).toBe('코어 Lv2');
  });
});
