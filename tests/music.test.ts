import { describe, expect, it } from 'vitest';
import { eveningOf, MoodPicker, type Scene } from '../src/client/audio/mood';
import { melodyNote } from '../src/client/audio/music';
import { PLAYLISTS, songSeconds } from '../src/client/audio/songs';

const calm: Scene = { inSession: true, silent: false, rocket: false, warning: false, foes: 0, boss: false, night: false, timeOfDay: 0.5 };

describe('배경 음악', () => {
  it('한 곡은 1분을 넘고, 자주 듣는 분위기에는 서로 다른 곡이 여럿 있다', () => {
    for (const songs of Object.values(PLAYLISTS)) for (const song of songs) expect(songSeconds(song)).toBeGreaterThan(60);
    for (const mood of ['day', 'combat'] as const) {
      expect(PLAYLISTS[mood].length).toBeGreaterThanOrEqual(3);
      expect(PLAYLISTS[mood].reduce((sum, song) => sum + songSeconds(song), 0)).toBeGreaterThan(300);
    }
  });

  it('구간 이름이 모두 있고, 이어지는 두 구간이 같지 않다', () => {
    for (const song of Object.values(PLAYLISTS).flat()) {
      song.form.forEach((name, i) => {
        const section = song.sections[name];
        expect(section, name).toBeDefined();
        expect(section!.chords.every((chord) => chord.length >= 4)).toBe(true);
        if (i) expect(name).not.toBe(song.form[i - 1]);
      });
      for (const layer of Object.values(song.sections).flatMap((section) => section.layers)) {
        if (layer === 'drums') expect(song.drums.length).toBeGreaterThan(0);
      }
    }
  });

  it('가락은 화음 음에서 시작해 음계를 따라 움직인다', () => {
    const scale = [50, [0, 2, 4, 5, 7, 9, 11]] as const;
    expect(melodyNote(scale, [50, 57, 62, 66], 74, 0)).toBe(74);
    expect(melodyNote(scale, [50, 57, 62, 66], 74, 2)).toBe(78);
    expect(melodyNote(scale, [50, 57, 62, 66], 74, -1)).toBe(73);
  });

  it('상황에 맞는 분위기를 고르고, 적이 잠깐 끊겨도 전투 곡을 잇는다', () => {
    const moods = new MoodPicker();
    expect(moods.pick({ ...calm, inSession: false }, 0.1)).toBe('title');
    expect(moods.pick(calm, 0.1)).toBe('day');
    expect(moods.pick({ ...calm, warning: true }, 0.1)).toBe('dread');
    expect(moods.pick({ ...calm, foes: 3 }, 0.1)).toBe('combat');
    expect(moods.pick(calm, 3)).toBe('combat');
    expect(moods.pick(calm, 5)).toBe('day');
    expect(moods.pick({ ...calm, foes: 3, boss: true }, 0.1)).toBe('boss');
    expect(moods.pick({ ...calm, foes: 2 }, 0.1)).toBe('boss');
  });

  it('해가 기울면 아침까지 음악 없이 둘레의 소리만 남긴다', () => {
    const moods = new MoodPicker(), night = { ...calm, night: true, timeOfDay: 0.9 };
    for (const scene of [{ ...calm, timeOfDay: 0.7 }, night, { ...night, timeOfDay: 0.1 }, { ...night, warning: true }, { ...night, foes: 9 }, { ...night, foes: 9, boss: true }]) expect(moods.pick(scene, 0.1)).toBe('hush');
    expect(moods.pick({ ...night, rocket: true }, 0.1)).toBe('rocket');
    // 낮의 싸움이 저녁까지 이어지면 음악이 그치고, 아침에는 낮 곡으로 시작한다.
    moods.pick({ ...calm, foes: 3 }, 0.1);
    expect(moods.pick({ ...calm, timeOfDay: 0.7 }, 0.1)).toBe('hush');
    expect(moods.pick(calm, 0.1)).toBe('day');
    expect([0.5, 0.74, 0.8].map((t) => eveningOf(t, t >= 0.8))).toEqual([0, expect.closeTo(0.5), 1]);
    expect(eveningOf(0.1, true)).toBe(1);
  });
});
