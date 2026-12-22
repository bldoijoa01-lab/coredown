import { describe, expect, it } from 'vitest';
import { buildIntroTimeline, INTRO_TOTAL_MS } from '../src/client/ui/introCutscene';

describe('시작 컷신 타임라인', () => {
  const beats = buildIntroTimeline({ wreckDirection: '북동', copperDirection: '동' });

  it('6비트가 이어지고 12~14초이다', () => {
    expect(beats.map((b) => b.id)).toEqual(['cruise', 'alarm', 'fall', 'impact', 'wake', 'goal']);
    beats.slice(1).forEach((b, i) => expect(b.start).toBe(beats[i].end));
    expect(beats[0].start).toBe(0);
    expect(INTRO_TOTAL_MS).toBe(beats[5].end);
    expect(INTRO_TOTAL_MS).toBeGreaterThanOrEqual(12000);
    expect(INTRO_TOTAL_MS).toBeLessThanOrEqual(14000);
  });

  it('마지막 대사에 시드별 실제 방향이 들어간다', () => {
    expect(beats[5].line).toContain('잔해 신호 북동');
    expect(beats[5].line).toContain('구리 광맥 동');
    const other = buildIntroTimeline({ wreckDirection: '남서', copperDirection: '북' });
    expect(other[5].line).not.toBe(beats[5].line);
  });
});
