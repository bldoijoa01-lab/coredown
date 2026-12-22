import './classicRules';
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

  it('밤 대비 다음에는 전기를 직접 만들도록 이끈다', () => {
    const ready = { ...later, flags: new Set(['turret-supply', 'light-built']) };
    const power = { making: false, generatorBuilt: false, count: () => 0 };
    const build = laterRadio({ ...ready, power });
    expect(build?.title).toBe('전기 직접 만들기');
    expect(build?.materials.length).toBeGreaterThan(0);
    expect(laterRadio({ ...ready, power: { ...power, generatorBuilt: true } })?.title).toBe('발전기에 연료 넣기');
    expect(laterRadio({ ...ready, power: { ...power, making: true } })?.title).toBe('코어 Lv2');
  });
});
