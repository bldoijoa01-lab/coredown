/** Coredown 오리지널 곡. 음높이는 MIDI 번호, 위치는 16분음표(한 마디 = 16칸)다. */
export type Mood = 'title' | 'day' | 'dusk' | 'night' | 'dread' | 'combat' | 'boss' | 'rocket';
/** [마디 안 위치, 음높이(또는 음계 칸), 길이] */
export type Note = readonly [number, number, number];
export type Layer = 'pad' | 'choir' | 'tremolo' | 'arp' | 'box' | 'lead' | 'bell' | 'bass' | 'grind' | 'drone' | 'heart' | 'drums' | 'toms' | 'tick';
export type Scare = 'bell' | 'screech' | 'whisper' | 'swell' | 'drop' | 'knock';

export interface Section {
  /** 마디마다 하나씩 돌아가는 화음. 첫 음이 베이스의 근음이다. */
  readonly chords: readonly (readonly number[])[];
  readonly bars: number;
  readonly layers: readonly Layer[];
  /** 손으로 쓴 마디별 선율. 없으면 곡의 짧은 가락을 화음에 맞춰 이어 붙인다. */
  readonly melody?: readonly (readonly Note[])[];
}

export interface Drums { readonly kick: readonly number[]; readonly snare: readonly number[]; readonly hat: readonly number[] }

export interface Song {
  readonly bpm: number;
  readonly level: number;
  /** 깔리는 화음의 밝기(Hz). 낮을수록 어둡다. */
  readonly tone: number;
  /** 음계의 으뜸음과 칸. */
  readonly scale: readonly [number, readonly number[]];
  /** 화음 음에서 시작해 음계를 오르내리는 짧은 가락. */
  readonly motifs: readonly (readonly Note[])[];
  /** 가락이 머무는 높이. */
  readonly register: number;
  /** 구간마다 하나를 골라 쓴다. */
  readonly arps: readonly (readonly number[])[];
  readonly basses: readonly (readonly Note[])[];
  readonly drums: readonly Drums[];
  readonly sections: Readonly<Record<string, Section>>;
  /** 구간을 연주하는 순서. 한 곡의 처음부터 끝까지다. */
  readonly form: readonly string[];
  /** 가끔 끼어드는 불길한 소리와 마디마다 나올 확률. */
  readonly scares?: { readonly kinds: readonly Scare[]; readonly chance: number };
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11], LYDIAN = [0, 2, 4, 6, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MINOR = [0, 2, 3, 5, 7, 8, 10], HARMONIC = [0, 2, 3, 5, 7, 8, 11], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], LOCRIAN = [0, 1, 3, 5, 6, 8, 10];
const NONE: readonly Drums[] = [];

const CALM_MOTIFS: readonly (readonly Note[])[] = [
  [[0, 0, 6], [6, -1, 2], [8, 1, 8]], [[0, 0, 4], [4, 1, 4], [8, 2, 8]], [[4, 0, 4], [8, 2, 4], [12, 1, 4]],
  [[0, 2, 6], [6, 1, 2], [8, 0, 8]], [[0, 0, 12]], [[2, 0, 2], [4, 2, 4], [8, 4, 8]], [[0, 0, 3], [3, -2, 3], [6, -1, 10]],
];
const EERIE_MOTIFS: readonly (readonly Note[])[] = [
  [[8, 0, 8]], [[0, 0, 6], [6, 1, 10]], [[4, 0, 2], [6, -1, 2], [8, 0, 8]], [[0, 0, 3], [8, -1, 8]], [[0, 3, 4], [4, 0, 12]], [[6, 1, 4], [10, 0, 6]],
];
const FIGHT_MOTIFS: readonly (readonly Note[])[] = [
  [[0, 0, 3], [3, 2, 3], [6, 1, 2], [8, -2, 6]], [[0, 0, 2], [2, 0, 2], [6, 1, 2], [8, 0, 2], [10, -1, 6]],
  [[0, 0, 6], [6, 1, 6], [12, 2, 4]], [[0, 4, 4], [4, 3, 4], [8, 1, 4], [12, 0, 4]], [[4, 0, 2], [6, 1, 2], [8, 3, 8]], [[0, 0, 14]],
];

// ── 메인 화면: 라장조. 손으로 쓴 주제에서 시작해 중간에 그늘이 졌다가 돌아온다.
const TITLE: Song = {
  bpm: 72, level: 1.1, tone: 1000, scale: [50, MAJOR], motifs: CALM_MOTIFS, register: 76,
  arps: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14], [0, 4, 6, 10, 12]],
  basses: [[[0, 0, 8], [8, 12, 4], [12, 7, 4]], [[0, 0, 14]]], drums: NONE,
  sections: {
    theme: {
      bars: 8, layers: ['pad', 'arp', 'bass', 'lead'],
      chords: [[50, 57, 61, 66], [42, 57, 61, 64], [43, 55, 59, 66], [45, 57, 61, 64], [47, 57, 62, 66], [43, 55, 59, 62], [40, 55, 59, 62], [45, 55, 59, 64]],
      melody: [[[0, 74, 4], [4, 78, 4], [8, 81, 8]], [[0, 80, 4], [4, 76, 4], [8, 73, 8]], [[0, 74, 6], [6, 71, 2], [8, 79, 8]], [[0, 78, 4], [4, 76, 12]],
        [[0, 83, 6], [6, 81, 2], [8, 78, 8]], [[0, 79, 4], [4, 78, 4], [8, 74, 8]], [[0, 76, 4], [4, 79, 4], [8, 83, 8]], [[0, 81, 16]]],
    },
    shade: { bars: 8, layers: ['pad', 'choir', 'bass', 'bell'], chords: [[47, 54, 59, 62], [43, 55, 58, 62], [40, 55, 59, 64], [42, 54, 58, 64]] },
    float: { bars: 8, layers: ['pad', 'arp', 'lead'], chords: [[43, 55, 59, 66], [45, 57, 61, 64], [42, 57, 61, 64], [47, 57, 62, 66]] },
    quiet: { bars: 4, layers: ['pad', 'bell'], chords: [[50, 57, 61, 66], [48, 55, 60, 64]] },
  },
  form: ['theme', 'float', 'shade', 'quiet', 'theme', 'shade', 'float', 'quiet'],
};

// ── 낮: 평온하지만 어딘가 낯설다. 곡 사이에는 바람과 새소리만 남는다.
const DAYBREAK: Song = {
  bpm: 76, level: 0.9, tone: 900, scale: [50, MAJOR], motifs: CALM_MOTIFS, register: 74,
  arps: [[0, 6, 10, 12], [0, 4, 10], [2, 6, 8, 14], [0, 3, 6, 11, 14]], basses: [[[0, 0, 10], [12, 7, 4]], [[0, 0, 14]]], drums: NONE,
  sections: {
    open: { bars: 4, layers: ['pad', 'arp'], chords: [[50, 57, 61, 66], [47, 57, 62, 66], [43, 55, 59, 66], [45, 57, 61, 64]] },
    walk: { bars: 8, layers: ['pad', 'arp', 'bass', 'lead'], chords: [[50, 57, 61, 66], [42, 57, 61, 64], [43, 55, 59, 62], [45, 55, 59, 64]] },
    drift: { bars: 8, layers: ['pad', 'bass', 'bell'], chords: [[47, 57, 62, 66], [40, 55, 59, 62], [43, 55, 58, 62], [45, 57, 61, 64]] },
    bright: { bars: 8, layers: ['pad', 'arp', 'bass', 'lead', 'bell'], chords: [[43, 55, 59, 66], [45, 57, 61, 64], [47, 57, 62, 66], [42, 57, 61, 64]] },
  },
  form: ['open', 'walk', 'drift', 'walk', 'open', 'bright', 'drift', 'open'],
};
const WANDER: Song = {
  bpm: 88, level: 0.85, tone: 760, scale: [52, DORIAN], motifs: CALM_MOTIFS, register: 72,
  arps: [[0, 3, 6, 10, 12], [0, 2, 6, 8, 12], [4, 7, 10, 14], [0, 3, 8, 11]], basses: [[[0, 0, 5], [6, 7, 3], [10, 12, 5]], [[0, 0, 6], [8, 7, 6]]],
  drums: [{ kick: [0, 10], snare: [], hat: [4, 12] }, { kick: [0], snare: [], hat: [2, 6, 10, 14] }],
  sections: {
    alone: { bars: 4, layers: ['arp', 'bass'], chords: [[40, 55, 59, 66], [45, 57, 61, 64]] },
    path: { bars: 8, layers: ['pad', 'arp', 'bass', 'drums'], chords: [[40, 55, 59, 66], [45, 57, 61, 64], [38, 57, 62, 66], [47, 57, 62, 66]] },
    song: { bars: 8, layers: ['pad', 'arp', 'bass', 'drums', 'lead'], chords: [[48, 55, 59, 64], [50, 57, 62, 66], [40, 55, 59, 64], [45, 57, 61, 67]] },
    haze: { bars: 8, layers: ['pad', 'bell'], chords: [[48, 55, 59, 66], [47, 54, 57, 62], [45, 55, 60, 64], [47, 54, 59, 63]] },
  },
  form: ['alone', 'path', 'song', 'haze', 'path', 'alone', 'song', 'path', 'haze'],
};
const HORIZON: Song = {
  bpm: 62, level: 0.95, tone: 640, scale: [53, LYDIAN], motifs: EERIE_MOTIFS, register: 77,
  arps: [[2, 11], [0, 7], [4, 12, 14]], basses: [[[0, 0, 15]]], drums: NONE,
  sections: {
    sky: { bars: 8, layers: ['pad', 'arp', 'bell'], chords: [[41, 57, 60, 64], [43, 59, 62, 65], [41, 57, 60, 67], [40, 55, 59, 64]] },
    far: { bars: 8, layers: ['pad', 'choir', 'bass'], chords: [[45, 57, 60, 64], [41, 57, 60, 64], [38, 57, 60, 65], [40, 56, 59, 64]] },
    glow: { bars: 8, layers: ['pad', 'bass', 'lead', 'arp'], chords: [[41, 57, 60, 64], [43, 59, 62, 67], [45, 60, 64, 67], [43, 59, 62, 65]] },
  },
  form: ['sky', 'glow', 'far', 'sky', 'glow', 'far'],
};

// ── 해 질 녘: 시계가 째깍거리고 화음이 반음씩 내려앉는다.
const DUSK: Song = {
  bpm: 66, level: 1, tone: 520, scale: [49, PHRYGIAN], motifs: EERIE_MOTIFS, register: 73,
  arps: [[0, 8], [3, 11]], basses: [[[0, 0, 14]]], drums: NONE, scares: { kinds: ['bell', 'swell'], chance: 0.12 },
  sections: {
    fall: { bars: 8, layers: ['pad', 'tick', 'bass', 'bell'], chords: [[37, 56, 61, 64], [36, 55, 60, 64], [35, 54, 59, 62], [38, 57, 62, 66]] },
    lower: { bars: 8, layers: ['pad', 'choir', 'tick', 'drone'], chords: [[37, 56, 61, 64], [38, 57, 62, 65], [37, 55, 61, 64], [36, 54, 60, 63]] },
    last: { bars: 8, layers: ['tremolo', 'tick', 'drone', 'heart'], chords: [[37, 56, 61, 62], [37, 55, 61, 64]] },
  },
  form: ['fall', 'lower', 'last', 'lower', 'last'],
};

// ── 밤: 화음보다 어둠. 반음으로 부딪히는 음, 고장 난 오르골, 멀리서 들리는 숨소리.
const HOLLOW: Song = {
  bpm: 50, level: 1.15, tone: 420, scale: [47, LOCRIAN], motifs: EERIE_MOTIFS, register: 71,
  arps: [[3], [9]], basses: [[[0, 0, 15]]], drums: NONE, scares: { kinds: ['bell', 'screech', 'whisper', 'drop', 'swell', 'knock'], chance: 0.3 },
  sections: {
    void: { bars: 6, layers: ['drone'], chords: [[35, 54, 59, 60]] },
    cluster: { bars: 8, layers: ['drone', 'pad', 'bell'], chords: [[35, 53, 54, 59], [36, 54, 55, 60], [35, 53, 57, 59], [34, 52, 53, 58]] },
    voices: { bars: 8, layers: ['drone', 'choir'], chords: [[35, 54, 59, 62], [36, 55, 58, 63], [35, 53, 59, 62], [41, 53, 56, 59]] },
    near: { bars: 8, layers: ['drone', 'tremolo', 'heart'], chords: [[35, 59, 60, 65], [35, 58, 59, 64]] },
  },
  form: ['void', 'cluster', 'voices', 'void', 'near', 'cluster', 'void', 'voices', 'near'],
};
const MUSIC_BOX: Song = {
  bpm: 84, level: 1.05, tone: 480, scale: [57, HARMONIC], motifs: CALM_MOTIFS, register: 81,
  arps: [[0, 4, 8, 12], [0, 6, 12], [0, 4, 10]], basses: [[[0, 0, 15]]], drums: NONE, scares: { kinds: ['whisper', 'knock', 'screech', 'swell'], chance: 0.14 },
  sections: {
    lullaby: { bars: 8, layers: ['box'], chords: [[45, 57, 60, 64], [44, 56, 59, 64], [41, 57, 60, 65], [40, 56, 59, 62]] },
    wrong: { bars: 8, layers: ['box', 'drone'], chords: [[45, 57, 60, 63], [44, 56, 59, 65], [41, 56, 60, 65], [40, 56, 58, 64]] },
    empty: { bars: 6, layers: ['drone', 'tick'], chords: [[33, 57, 58, 64]] },
    under: { bars: 8, layers: ['box', 'pad', 'choir', 'drone'], chords: [[45, 57, 60, 64], [46, 58, 62, 65], [41, 57, 60, 65], [40, 56, 59, 65]] },
    pulse: { bars: 8, layers: ['tremolo', 'heart', 'drone'], chords: [[33, 57, 60, 63], [34, 58, 61, 64]] },
  },
  form: ['lullaby', 'empty', 'wrong', 'under', 'empty', 'pulse', 'wrong', 'lullaby', 'pulse'],
};
const BREATH: Song = {
  bpm: 58, level: 1.1, tone: 460, scale: [52, PHRYGIAN], motifs: EERIE_MOTIFS, register: 76,
  arps: [[2, 11], [6]], basses: [[[0, 0, 14]], [[0, 0, 6], [10, 1, 5]]], drums: NONE, scares: { kinds: ['whisper', 'bell', 'drop', 'screech', 'knock'], chance: 0.24 },
  sections: {
    still: { bars: 6, layers: ['drone', 'tick'], chords: [[40, 52, 59, 65]] },
    chant: { bars: 8, layers: ['choir', 'bass', 'drone'], chords: [[40, 52, 59, 64], [41, 53, 60, 65], [40, 52, 58, 64], [38, 53, 57, 62]] },
    lament: { bars: 8, layers: ['pad', 'lead', 'bass'], chords: [[40, 55, 59, 64], [41, 57, 60, 65], [43, 55, 58, 62], [41, 53, 57, 64]] },
    chase: { bars: 8, layers: ['heart', 'tremolo', 'bass', 'bell'], chords: [[40, 55, 59, 65], [41, 56, 60, 65], [40, 55, 58, 64], [46, 58, 62, 64]] },
  },
  form: ['still', 'chant', 'lament', 'still', 'chase', 'chant', 'still', 'lament', 'chase'],
};

// ── 습격 예고: 심장 소리와 조여 오는 현.
const DREAD: Song = {
  bpm: 92, level: 1.1, tone: 560, scale: [50, LOCRIAN], motifs: EERIE_MOTIFS, register: 74,
  arps: [[0, 8]], basses: [[[0, 0, 3], [8, 0, 3]], [[0, 0, 3], [6, 1, 3], [12, 0, 3]]], drums: NONE, scares: { kinds: ['swell', 'screech', 'drop'], chance: 0.2 },
  sections: {
    wake: { bars: 6, layers: ['heart', 'drone', 'tick'], chords: [[38, 57, 62, 63]] },
    close: { bars: 8, layers: ['heart', 'drone', 'tremolo'], chords: [[38, 57, 62, 63], [39, 58, 63, 64]] },
    here: { bars: 8, layers: ['heart', 'tremolo', 'toms', 'bass', 'choir'], chords: [[38, 56, 62, 65], [39, 57, 63, 66], [38, 56, 62, 65], [37, 55, 61, 64]] },
  },
  form: ['wake', 'close', 'here', 'close', 'here'],
};

const DRIVE: readonly Drums[] = [
  { kick: [0, 7, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14, 15] }, { kick: [0, 3, 8, 11], snare: [4, 12], hat: [2, 6, 10, 14] },
  { kick: [0, 6, 10], snare: [4, 12, 15], hat: [0, 4, 8, 12] }, { kick: [0, 2, 8, 10], snare: [12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
];
const HEAVY: readonly Drums[] = [
  { kick: [0, 3, 10], snare: [8], hat: [0, 4, 8, 12] }, { kick: [0, 6, 7], snare: [8, 14], hat: [2, 6, 10, 14] }, { kick: [0, 10, 12], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
];

// ── 전투: 세 곡이 번갈아 나오고, 적이 많을수록 북이 두꺼워진다.
const ONSLAUGHT: Song = {
  bpm: 132, level: 0.9, tone: 900, scale: [50, MINOR], motifs: FIGHT_MOTIFS, register: 74, drums: DRIVE,
  arps: [[2, 6, 10, 14], [0, 3, 6, 9, 12], [0, 2, 6, 8, 12, 14]], scares: { kinds: ['swell'], chance: 0.06 },
  basses: [[[0, 0, 2], [2, 0, 1], [4, 12, 2], [6, 0, 1], [8, 0, 2], [10, 0, 1], [12, 10, 2], [14, 7, 2]], [[0, 0, 3], [3, 0, 3], [6, 0, 2], [8, 0, 3], [11, 1, 3], [14, 0, 2]]],
  sections: {
    hit: { bars: 4, layers: ['grind', 'drums'], chords: [[38, 57, 62, 65]] },
    push: { bars: 8, layers: ['grind', 'drums', 'arp', 'pad'], chords: [[38, 57, 62, 65], [38, 57, 62, 65], [34, 58, 62, 65], [36, 55, 60, 64]] },
    cry: { bars: 8, layers: ['grind', 'drums', 'pad', 'lead'], chords: [[34, 58, 62, 65], [36, 55, 60, 64], [38, 57, 62, 65], [33, 57, 61, 64]] },
    hold: { bars: 8, layers: ['toms', 'choir', 'bass'], chords: [[31, 55, 58, 62], [38, 57, 62, 65], [39, 55, 58, 63], [33, 57, 61, 64]] },
    rush: { bars: 8, layers: ['grind', 'drums', 'toms', 'tremolo', 'arp'], chords: [[38, 57, 62, 65], [39, 58, 63, 67], [38, 57, 62, 65], [32, 56, 59, 62]] },
  },
  form: ['hit', 'push', 'cry', 'hold', 'hit', 'rush', 'cry', 'push', 'hold', 'rush'],
};
const SWARM: Song = {
  bpm: 146, level: 0.85, tone: 820, scale: [48, PHRYGIAN], motifs: FIGHT_MOTIFS, register: 72, drums: DRIVE,
  arps: [[0, 2, 3, 6, 8, 10, 11, 14], [0, 3, 6, 8, 11, 14], [0, 4, 8, 12]], scares: { kinds: ['screech', 'swell'], chance: 0.08 },
  basses: [[[0, 0, 1], [2, 0, 1], [3, 0, 1], [6, 1, 2], [8, 0, 1], [10, 0, 1], [11, 0, 1], [14, -2, 2]], [[0, 0, 2], [4, 0, 2], [6, 1, 2], [8, 0, 2], [12, 3, 2], [14, 1, 2]]],
  sections: {
    crawl: { bars: 4, layers: ['toms', 'tremolo'], chords: [[36, 55, 60, 61]] },
    bite: { bars: 8, layers: ['grind', 'drums', 'tremolo'], chords: [[36, 55, 60, 63], [36, 55, 60, 63], [37, 56, 61, 65], [36, 55, 60, 63]] },
    flood: { bars: 8, layers: ['grind', 'drums', 'arp', 'lead', 'pad'], chords: [[36, 55, 60, 63], [37, 56, 61, 65], [34, 58, 61, 65], [37, 56, 61, 65]] },
    gap: { bars: 6, layers: ['heart', 'choir', 'drone'], chords: [[36, 54, 60, 63], [37, 56, 61, 65]] },
  },
  form: ['crawl', 'bite', 'flood', 'gap', 'crawl', 'flood', 'bite', 'gap', 'flood', 'bite'],
};
const IRON: Song = {
  bpm: 112, level: 0.95, tone: 700, scale: [54, HARMONIC], motifs: FIGHT_MOTIFS, register: 73, drums: HEAVY,
  arps: [[0, 6, 12], [2, 5, 8, 11, 14]], scares: { kinds: ['drop', 'swell'], chance: 0.08 },
  basses: [[[0, 0, 5], [6, 0, 2], [8, 1, 4], [12, 0, 4]], [[0, 0, 2], [3, 0, 2], [6, 0, 2], [10, 6, 2], [12, 5, 4]]],
  sections: {
    march: { bars: 8, layers: ['grind', 'drums', 'toms'], chords: [[30, 54, 57, 61], [30, 54, 57, 61], [38, 57, 62, 66], [37, 56, 61, 65]] },
    grief: { bars: 8, layers: ['grind', 'drums', 'choir', 'lead'], chords: [[30, 54, 57, 61], [38, 54, 57, 62], [35, 54, 59, 62], [37, 53, 56, 61]] },
    strain: { bars: 8, layers: ['bass', 'tremolo', 'toms', 'pad'], chords: [[35, 54, 59, 62], [36, 54, 57, 60], [37, 53, 56, 61], [37, 53, 56, 59]] },
    crush: { bars: 8, layers: ['grind', 'drums', 'toms', 'arp', 'tremolo'], chords: [[30, 54, 57, 61], [31, 55, 58, 62]] },
  },
  form: ['march', 'grief', 'strain', 'crush', 'march', 'strain', 'grief', 'crush'],
};

// ── 대장·대습격: 합창과 무거운 북.
const COLOSSUS: Song = {
  bpm: 104, level: 1, tone: 780, scale: [47, LOCRIAN], motifs: FIGHT_MOTIFS, register: 71, drums: HEAVY,
  arps: [[0, 3, 6, 9, 12], [0, 2, 4, 8, 10, 12]], scares: { kinds: ['drop', 'screech', 'bell'], chance: 0.16 },
  basses: [[[0, 0, 6], [6, 1, 2], [8, 0, 6], [14, 6, 2]], [[0, 0, 3], [3, 0, 3], [6, 0, 2], [8, 6, 4], [12, 1, 4]]],
  sections: {
    rise: { bars: 4, layers: ['drone', 'toms', 'choir'], chords: [[35, 53, 59, 62]] },
    judge: { bars: 8, layers: ['grind', 'drums', 'choir', 'toms'], chords: [[35, 54, 59, 62], [36, 55, 60, 64], [35, 53, 59, 62], [41, 53, 57, 60]] },
    scream: { bars: 8, layers: ['grind', 'drums', 'tremolo', 'lead'], chords: [[35, 54, 59, 62], [38, 57, 62, 65], [36, 55, 60, 64], [41, 56, 59, 65]] },
    abyss: { bars: 6, layers: ['drone', 'heart', 'choir', 'bell'], chords: [[35, 53, 54, 59], [36, 54, 55, 60]] },
    final: { bars: 8, layers: ['grind', 'drums', 'toms', 'choir', 'arp', 'lead'], chords: [[31, 55, 59, 62], [33, 57, 60, 64], [35, 54, 59, 62], [36, 55, 60, 64]] },
  },
  form: ['rise', 'judge', 'scream', 'abyss', 'judge', 'final', 'rise', 'scream', 'final', 'abyss'],
};
const DEVOURER: Song = {
  bpm: 152, level: 0.85, tone: 860, scale: [52, PHRYGIAN], motifs: FIGHT_MOTIFS, register: 76, drums: DRIVE,
  arps: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14]], scares: { kinds: ['screech', 'drop'], chance: 0.12 },
  basses: [[[0, 0, 1], [1, 0, 1], [3, 0, 1], [6, 0, 2], [8, 1, 1], [9, 1, 1], [11, 0, 1], [14, 6, 2]], [[0, 0, 3], [4, 0, 2], [7, 1, 3], [12, 0, 4]]],
  sections: {
    omen: { bars: 4, layers: ['toms', 'choir', 'drone'], chords: [[40, 52, 58, 64]] },
    maw: { bars: 8, layers: ['grind', 'drums', 'choir'], chords: [[28, 55, 59, 64], [29, 53, 57, 60], [28, 55, 59, 64], [34, 53, 58, 62]] },
    hunt: { bars: 8, layers: ['grind', 'drums', 'toms', 'tremolo', 'lead'], chords: [[28, 55, 59, 64], [31, 55, 58, 62], [29, 53, 57, 60], [35, 54, 57, 63]] },
    fever: { bars: 8, layers: ['grind', 'drums', 'arp', 'choir', 'toms'], chords: [[33, 57, 60, 64], [29, 57, 60, 65], [28, 56, 59, 64], [29, 56, 59, 65]] },
    gasp: { bars: 6, layers: ['heart', 'drone', 'bell'], chords: [[28, 52, 53, 59]] },
  },
  form: ['omen', 'maw', 'hunt', 'fever', 'gasp', 'maw', 'fever', 'omen', 'hunt', 'fever', 'gasp'],
};

// ── 발사: 마단조에서 올라가며 긴장을 쌓는다.
const ROCKET: Song = {
  bpm: 140, level: 0.9, tone: 1000, scale: [52, MINOR], motifs: FIGHT_MOTIFS, register: 78,
  arps: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14]],
  basses: [[[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 0, 2], [14, 12, 2]], [[0, 0, 3], [3, 0, 3], [6, 12, 2], [8, 0, 3], [11, 7, 3], [14, 12, 2]]],
  drums: [{ kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] }, ...DRIVE.slice(0, 2)],
  sections: {
    count: { bars: 8, layers: ['bass', 'arp', 'tick'], chords: [[40, 59, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [47, 63, 66, 71]] },
    ignite: {
      bars: 8, layers: ['bass', 'arp', 'drums', 'pad', 'lead'], chords: [[40, 59, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [47, 63, 66, 71]],
      melody: [[[0, 76, 8], [8, 79, 8]], [[0, 83, 16]], [[0, 81, 8], [8, 84, 8]], [[0, 87, 16]]],
    },
    climb: { bars: 8, layers: ['grind', 'drums', 'arp', 'choir', 'toms'], chords: [[36, 60, 64, 67], [38, 57, 62, 66], [40, 59, 64, 67], [47, 59, 63, 66]] },
    hope: { bars: 8, layers: ['bass', 'pad', 'drums', 'lead', 'arp'], chords: [[45, 57, 60, 64], [36, 55, 60, 64], [43, 59, 62, 67], [47, 59, 63, 66]] },
    hush: { bars: 4, layers: ['tremolo', 'heart'], chords: [[45, 57, 60, 64], [47, 59, 63, 66]] },
  },
  form: ['count', 'ignite', 'hope', 'climb', 'hush', 'ignite', 'climb', 'hope'],
};

export const PLAYLISTS: Readonly<Record<Mood, readonly Song[]>> = {
  title: [TITLE], day: [DAYBREAK, WANDER, HORIZON], dusk: [DUSK], night: [HOLLOW, MUSIC_BOX, BREATH],
  dread: [DREAD], combat: [ONSLAUGHT, SWARM, IRON], boss: [COLOSSUS, DEVOURER], rocket: [ROCKET],
};

/** 곡이 끝난 뒤 자연의 소리만 남기는 시간(초). 쉬는 틈이 있어야 덜 질린다. */
export const PAUSES: Readonly<Partial<Record<Mood, readonly [number, number]>>> = { title: [3, 6], day: [18, 40], night: [6, 14] };

export const songSeconds = (song: Song): number => song.form.reduce((sum, name) => sum + song.sections[name]!.bars, 0) * 240 / song.bpm;
