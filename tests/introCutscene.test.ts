import { describe, expect, it } from 'vitest';
import { buildBoarding, buildCabinFall, buildIntroTimeline, INTRO_TOTAL_MS } from '../src/client/ui/introCutscene';
import { readdirSync } from 'node:fs';
import { castOf, spoken, voiceId } from '../src/client/audio/narrator';
import { voiceLines } from '../src/client/audio/voiceScript';
import { BREAK_SEC, slowed } from '../src/client/three/cabinTear';
import { STORY } from '../src/client/ui/story';

describe('나레이션', () => {
  it('조작을 시키는 문장과 기호는 읽지 않는다', () => {
    expect(spoken('일어났어? 난 도담이야. “밤마다 온다”, 그 한마디였어. WASD로 움직여.')).toBe('일어났어? 난 도담이야. 밤마다 온다, 그 한마디였어.');
    expect(spoken('치직…… 들려? 제발, 대답해.')).toBe('들려? 제발, 대답해.');
    expect(spoken('C를 눌러 봐.')).toBe('');
    for (const text of Object.values(STORY)) expect(spoken(text)).toBe(text);
  });
  it('실종된 대원의 교신은 나레이션과 다른 목소리다', () => {
    expect(buildBoarding().map((b) => castOf(b.who ?? '함선 AI'))).toContain('lost');
    expect(castOf('조종사 나래')).toBe('narae');
    expect(voiceId('lost', '밤마다 온다')).not.toBe(voiceId('story', '밤마다 온다'));
  });
  it('남은 녹음 파일은 모두 지금 쓰는 대사다(글을 바꿨으면 scripts/record-voices.mjs로 다시 녹음하고 옛 파일은 지운다)', () => {
    const ids = new Set(voiceLines().map((line) => `${line.id}.mp3`));
    expect(readdirSync('src/client/audio/voices').filter((file) => !ids.has(file))).toEqual([]);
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

  it('눈뜨기와 추락 장면은 끊기지 않고, 읽을 틈이 있다', () => {
    const fall = buildCabinFall();
    fall.slice(1).forEach((b, i) => expect(b.start).toBe(fall[i]!.end));
    expect(fall.filter((b) => !b.more).map((b) => b.id)).toEqual(['cruise', 'alarm', 'fall', 'break', 'impact', 'wake', 'rise']);
    const board = buildBoarding();
    board.slice(1).forEach((b, i) => expect(b.start).toBe(board[i]!.end));
    // 부서지는 장면은 땅에 닿는 순간 끝난다.
    expect(fall.find((b) => b.id === 'impact')!.start - fall.find((b) => b.id === 'break')!.start).toBe(BREAK_SEC * 1000);
    // 읽을 틈이 넉넉하다(1초에 여섯 글자쯤).
    for (const b of [...board, ...fall]) expect(b.end - b.start, b.line).toBeGreaterThan(spoken(b.line).length * 120);
  });

  it('마지막 대사에 시드별 실제 방향이 들어간다', () => {
    expect(beats[5].line).toBe('');
  });

  it('부서지는 동안은 느리게, 땅에 닿기 직전에는 제 빠르기로 흐른다', () => {
    const pace = (t: number) => (slowed(t + 0.05) - slowed(t)) / 0.05;
    expect(pace(2.5)).toBeLessThan(0.3);
    expect(pace(0.1)).toBeGreaterThan(1);
    expect(pace(6.4)).toBeGreaterThan(1);
  });
});
