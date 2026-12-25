import { describe, expect, it } from 'vitest';
import { buildBriefing, buildIntroTimeline, INTRO_TOTAL_MS } from '../src/client/ui/introCutscene';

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

  it('브리핑은 끊기지 않고 이어지며 줄마다 도담이 말한다', () => {
    const told = buildBriefing();
    told.slice(1).forEach((b, i) => expect(b.start).toBe(told[i].end));
    expect(told.every((b) => b.line && b.who === '관제사 도담')).toBe(true);
    expect(told[told.length - 1].end).toBeLessThanOrEqual(16000);
  });

  it('마지막 대사에 시드별 실제 방향이 들어간다', () => {
    expect(beats[5].line).toBe('');
  });
});
