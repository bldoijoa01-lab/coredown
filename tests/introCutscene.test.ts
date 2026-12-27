import { describe, expect, it } from 'vitest';
import { buildBoarding, buildCabinFall, buildHike, buildIntroTimeline, INTRO_TOTAL_MS } from '../src/client/ui/introCutscene';
import { koreanVoices, spoken } from '../src/client/audio/narrator';
import { STORY } from '../src/client/ui/story';

describe('나레이션', () => {
  it('조작을 시키는 문장과 기호는 읽지 않는다', () => {
    expect(spoken('일어났어? 난 도담이야. “밤마다 온다”, 그 한마디였어. WASD로 움직여.')).toBe('일어났어? 난 도담이야. 밤마다 온다 , 그 한마디였어.');
    expect(spoken('치직…… 들려? 제발, 대답해.')).toBe('들려? 제발, 대답해.');
    expect(spoken('C를 눌러 봐.')).toBe('');
    for (const text of Object.values(STORY)) expect(spoken(text)).toBe(text);
  });
  it('한국어 음성만 좋은 것부터 고른다', () => {
    const v = (name: string, lang: string) => ({ name, lang });
    expect(koreanVoices([v('Heami', 'ko-KR'), v('Samantha', 'en-US'), v('Google 한국의', 'ko_KR'), v('SunHi Online (Natural)', 'ko-KR')]).map((x) => x.name)).toEqual(['SunHi Online (Natural)', 'Google 한국의', 'Heami']);
  });
});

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
    expect(fall.filter((b) => !b.more).map((b) => b.id)).toEqual(['cruise', 'alarm', 'fall', 'impact', 'wake', 'goal']);
    const board = buildBoarding();
    board.slice(1).forEach((b, i) => expect(b.start).toBe(board[i]!.end));
    // 읽을 틈이 넉넉하다(1초에 여섯 글자쯤).
    for (const b of [...board, ...fall, ...buildHike(false), ...buildHike(true)]) expect(b.end - b.start, b.line).toBeGreaterThan(spoken(b.line).length * 120);
    const [alone, crew] = [buildHike(false), buildHike(true)];
    alone.slice(1).forEach((b, i) => expect(b.start).toBe(alone[i]!.end));
    expect(alone.every((b) => b.line)).toBe(true);
    expect(alone.at(-1)!.line).not.toBe(crew.at(-1)!.line);
  });

  it('마지막 대사에 시드별 실제 방향이 들어간다', () => {
    expect(beats[5].line).toBe('');
  });
});
