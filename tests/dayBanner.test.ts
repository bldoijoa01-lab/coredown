import { describe, expect, it } from 'vitest';
import { DayWatcher, dayBannerText } from '../src/client/ui/dayBanner';

const clock = (night = false) => ({ day: 1, night, isNight() { return this.night; } });

describe('아침·저녁 알림', () => {
  it('며칠째인지 적는다', () => {
    expect(dayBannerText(1, false).title).toBe('첫째 날');
    expect(dayBannerText(2, true).title).toBe('둘째 날 밤');
    expect(dayBannerText(10, false).title).toBe('열째 날');
    expect(dayBannerText(11, true).title).toBe('11일차 밤');
  });
  it('해가 지고 뜰 때 한 번씩만 알린다', () => {
    const watcher = new DayWatcher();
    const c = clock();
    expect(watcher.update(c, 0, false)).toBe(false);
    expect(watcher.update(c, 5000, false)).toBe(false);
    c.night = true;
    expect(watcher.update(c, 5100, false)).toBe(true);
    expect(watcher.update(c, 5100, false)).toBe(false);
    c.night = false;
    expect(watcher.update(c, 5100, false)).toBe(true);
  });
  it('접속 직후 맞춰지는 시각과 다른 월드로 옮긴 것은 알리지 않는다', () => {
    const watcher = new DayWatcher();
    const c = clock();
    watcher.update(c, 0, false);
    c.night = true;
    expect(watcher.update(c, 100, false)).toBe(false);
    expect(watcher.update(clock(false), 5000, false)).toBe(false);
  });
  it('창이 열려 있으면 닫은 뒤에 알린다', () => {
    const watcher = new DayWatcher();
    const c = clock();
    watcher.update(c, 0, false);
    watcher.update(c, 5000, false);
    c.night = true;
    expect(watcher.update(c, 5100, true)).toBe(false);
    expect(watcher.update(c, 5100, false)).toBe(true);
  });
});
