export interface AchievementState {
  readonly flags: ReadonlySet<string>;
  readonly hasCore: boolean;
  readonly coreLevel: number;
  readonly turrets: number;
  readonly enemiesKilled: number;
  readonly wavesCleared: number;
  readonly structuresBuilt: number;
  readonly nestsDestroyed: number;
  readonly survivedSeconds: number;
  readonly escaped: boolean;
}

export interface Achievement {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly done: (s: AchievementState) => boolean;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'gather', name: '첫 수확', desc: '자원이나 화물을 처음 챙기기', done: (s) => s.flags.has('gather') },
  { id: 'base', name: '새 보금자리', desc: '기지 코어 가동하기', done: (s) => s.hasCore },
  { id: 'turret', name: '첫 방어선', desc: '포탑 세우기', done: (s) => s.turrets > 0 },
  { id: 'builder', name: '건축가', desc: '한 월드에서 구조물 30개 짓기', done: (s) => s.structuresBuilt >= 30 },
  { id: 'kill', name: '첫 사냥', desc: '적 처음 처치하기', done: (s) => s.enemiesKilled >= 1 },
  { id: 'hunter', name: '해충 구제', desc: '한 월드에서 적 50마리 처치하기', done: (s) => s.enemiesKilled >= 50 },
  { id: 'wave', name: '버텨 냈다', desc: '습격 한 번 막아 내기', done: (s) => s.wavesCleared >= 1 },
  { id: 'nest', name: '둥지 토벌', desc: '외계 둥지 파괴하기', done: (s) => s.nestsDestroyed >= 1 },
  { id: 'night', name: '첫날 밤', desc: '기지를 켜고 밤 맞기', done: (s) => s.flags.has('night') },
  { id: 'ruins', name: '고대의 흔적', desc: '유적 발견하기', done: (s) => s.flags.has('found:ruins') },
  { id: 'core2', name: '한 단계 위로', desc: '코어 Lv2 달성하기', done: (s) => s.coreLevel >= 2 },
  { id: 'core3', name: '최고 출력', desc: '코어 Lv3 달성하기', done: (s) => s.coreLevel >= 3 },
  { id: 'hour', name: '장기 체류', desc: '한 월드에서 1시간 생존하기', done: (s) => s.survivedSeconds >= 3600 },
  { id: 'escape', name: '귀환', desc: '로켓으로 행성 탈출하기', done: (s) => s.escaped },
];

/** 이번에 새로 달성한 것만 돌려준다. */
export function newlyUnlocked(state: AchievementState, unlocked: ReadonlySet<string>): Achievement[] {
  return ACHIEVEMENTS.filter((a) => !unlocked.has(a.id) && a.done(state));
}

const KEY = 'coredown-achievements';

/** 도전과제는 월드가 아니라 이 브라우저(플레이어)에 쌓인다. */
export function loadUnlocked(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]); } catch { return new Set(); }
}

export function saveUnlocked(unlocked: ReadonlySet<string>): void {
  try { localStorage.setItem(KEY, JSON.stringify([...unlocked])); } catch { /* 저장 공간이 없으면 이번 접속에만 남는다. */ }
}
