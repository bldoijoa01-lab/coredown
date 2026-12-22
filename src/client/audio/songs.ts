/** Coredown 오리지널 곡. 음높이는 MIDI 번호, 위치는 16분음표(한 마디 = 16칸)다. */
export type SongId = 'title' | 'day' | 'night' | 'combat' | 'rocket';
/** [마디 안 위치, 음높이, 길이] */
export type Note = readonly [number, number, number];

export interface Song {
  readonly bpm: number;
  readonly level: number;
  /** 마디마다 하나씩 돌아가는 화음. 첫 음이 베이스의 근음이다. */
  readonly chords: readonly (readonly number[])[];
  /** 마디 단위 선율. 빈 배열은 쉼표. */
  readonly melody: readonly (readonly Note[])[];
  /** 화음 음을 순서대로 뜯는 위치. */
  readonly arp: readonly number[];
  readonly bass: readonly Note[];
  readonly padLevel: number;
  readonly drums?: { readonly kick: readonly number[]; readonly snare: readonly number[]; readonly hat: readonly number[] };
}

const rest: readonly Note[] = [];

// 낮: 라장조. 낯선 행성이지만 아직은 평온한 아침.
const DAY: Song = {
  bpm: 76, level: 0.9, padLevel: 1,
  chords: [[50, 57, 61, 66], [47, 57, 62, 66], [43, 55, 59, 66], [45, 57, 61, 64],
    [50, 57, 61, 66], [42, 57, 61, 64], [43, 55, 59, 62], [45, 55, 59, 64]],
  melody: [rest, rest, rest, rest,
    [[0, 78, 6], [6, 76, 2], [8, 73, 8]], [[0, 74, 4], [4, 73, 4], [8, 69, 8]],
    [[0, 71, 6], [8, 74, 4], [12, 78, 4]], [[0, 76, 12]],
    rest, rest,
    [[4, 69, 4], [8, 74, 4], [12, 76, 4]], [[0, 78, 8], [8, 81, 8]],
    [[0, 79, 6], [6, 78, 2], [8, 74, 8]], [[0, 73, 4], [4, 74, 4], [8, 76, 8]], rest, rest],
  arp: [0, 6, 10, 12],
  bass: [[0, 0, 10], [12, 7, 4]],
};

// 밤: 나단조. 드문 음과 긴 여운.
const NIGHT: Song = {
  bpm: 58, level: 0.85, padLevel: 1.15,
  chords: [[47, 54, 57, 62], [43, 54, 59, 62], [40, 55, 59, 62], [42, 54, 58, 61]],
  melody: [rest, [[8, 78, 8]], rest, [[0, 73, 6], [8, 70, 8]], rest, [[4, 74, 4], [8, 71, 8]], [[0, 76, 12]], rest],
  arp: [2, 11],
  bass: [[0, 0, 14]],
};

// 메인 화면: 라장조. 첫 마디부터 선율이 나오고 뜯는 음이 계속 흐른다.
const TITLE: Song = {
  bpm: 72, level: 1.15, padLevel: 1.25,
  chords: [[50, 57, 61, 66], [42, 57, 61, 64], [43, 55, 59, 66], [45, 57, 61, 64],
    [47, 57, 62, 66], [43, 55, 59, 62], [40, 55, 59, 62], [45, 55, 59, 64]],
  melody: [
    [[0, 74, 4], [4, 78, 4], [8, 81, 8]], [[0, 80, 4], [4, 76, 4], [8, 73, 8]],
    [[0, 74, 6], [6, 71, 2], [8, 79, 8]], [[0, 78, 4], [4, 76, 12]],
    [[0, 83, 6], [6, 81, 2], [8, 78, 8]], [[0, 79, 4], [4, 78, 4], [8, 74, 8]],
    [[0, 76, 4], [4, 79, 4], [8, 83, 8]], [[0, 81, 16]]],
  arp: [0, 2, 4, 6, 8, 10, 12, 14],
  bass: [[0, 0, 8], [8, 12, 4], [12, 7, 4]],
};

// 전투: 라단조. 낮게 몰아치는 반복과 북.
const COMBAT: Song = {
  bpm: 132, level: 0.95, padLevel: 0.6,
  chords: [[38, 57, 62, 65], [38, 57, 62, 65], [34, 58, 62, 65], [36, 55, 60, 64]],
  melody: [rest, rest, rest, rest, [[0, 74, 3], [3, 77, 3], [6, 76, 2], [8, 69, 6]], rest,
    [[0, 77, 3], [3, 74, 3], [6, 72, 2], [8, 70, 6]], [[0, 72, 4], [4, 76, 4], [8, 79, 6]]],
  arp: [2, 6, 10, 14],
  bass: [[0, 0, 2], [2, 0, 1], [4, 12, 2], [6, 0, 1], [8, 0, 2], [10, 0, 1], [12, 10, 2], [14, 7, 2]],
  drums: { kick: [0, 7, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14, 15] },
};

// 발사: 마단조에서 올라가며 긴장을 쌓는다.
const ROCKET: Song = {
  bpm: 140, level: 0.95, padLevel: 0.8,
  chords: [[40, 59, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [47, 63, 66, 71]],
  melody: [[[0, 76, 8], [8, 79, 8]], [[0, 83, 16]], [[0, 81, 8], [8, 84, 8]], [[0, 87, 16]]],
  arp: [0, 2, 4, 6, 8, 10, 12, 14],
  bass: [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 0, 2], [14, 12, 2]],
  drums: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
};

export const SONGS: Readonly<Record<SongId, Song>> = { title: TITLE, day: DAY, night: NIGHT, combat: COMBAT, rocket: ROCKET };
