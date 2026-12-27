import { describe, expect, it } from 'vitest';
import { buildCabinFall, buildHike, buildIntroTimeline, INTRO_TOTAL_MS } from '../src/client/ui/introCutscene';

describe('시작 컷신 타임라인', () => {
  const beats = buildIntroTimeline();

  it('6비트가 이어지고 12~14초이다', () => {
    expect(beats.map((b) => b.id)).toEqual(['cruise', 'alarm', 'fall', 'impact', 'wake', 'goal']);
    beats.slice(1).forEach((b, i) => expect(b.start).toBe(beats[i].end));
    expect(beats[0].start).toBe(0);
    expect(INTRO_TOTAL_MS).toBe(beats[5].end);
    expect(INTRO_TOTAL_MS).toBeGreaterThanOrEqual(12000);
    expect(INTRO_TOTAL_MS).toBeLessThanOrEqual(14000);
  });

  it('객실의 추락과 본대로 걸어가는 장면은 끊기지 않고, 동료의 기지가 있으면 다르게 말한다', () => {
    const fall = buildCabinFall();
    fall.slice(1).forEach((b, i) => expect(b.start).toBe(fall[i]!.end));
    expect(fall.map((b) => b.id)).toEqual(['cruise', 'alarm', 'fall', 'impact', 'wake', 'goal']);
    const [alone, crew] = [buildHike(false), buildHike(true)];
    alone.slice(1).forEach((b, i) => expect(b.start).toBe(alone[i]!.end));
    expect(alone.every((b) => b.line)).toBe(true);
    expect(alone.at(-1)!.line).not.toBe(crew.at(-1)!.line);
  });

  it('마지막 대사에 시드별 실제 방향이 들어간다', () => {
    expect(beats[5].line).toBe('');
  });
});
