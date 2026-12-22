import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newlyUnlocked, type AchievementState } from '../src/client/ui/achievements';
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

describe('achievements', () => {
  const none: AchievementState = { flags: new Set(), hasCore: false, coreLevel: 1, turrets: 0, enemiesKilled: 0,
    wavesCleared: 0, structuresBuilt: 0, nestsDestroyed: 0, survivedSeconds: 0, escaped: false };

  it('unlocks once', () => {
    expect(newlyUnlocked(none, new Set())).toEqual([]);
    const s = { ...none, hasCore: true };
    expect(newlyUnlocked(s, new Set()).map((a) => a.id)).toEqual(['base']);
    expect(newlyUnlocked(s, new Set(['base']))).toEqual([]);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});
