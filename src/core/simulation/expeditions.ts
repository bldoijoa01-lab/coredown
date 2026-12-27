/**
 * 반복 원정지(docs/GAME_DESIGN.md '반복 원정지'). 비워도 며칠 뒤 다시 생긴다.
 * 괴수 굴(괴수 핵), 추락선(고대 칩), 결정 동굴(결정), 거대 둥지(보스의 심장)가 있다. 값은 초안이다.
 */
export type SiteKind = 'den' | 'wreck' | 'cave' | 'hive';

export interface ExpeditionSite {
  readonly kind: SiteKind;
  /** 한가운데 칸(지상). */
  readonly x: number;
  readonly y: number;
  /** 이번 주인이 자리 잡은 날. 오래 두면 커진다. */
  born: number;
  /** 몇 번째 생긴 것인지. 입구와 안의 바위, 적이 달라진다. */
  visit: number;
  /** 비운 날. 비어 있지 않으면 없다. */
  cleared?: number;
  /** 추락선: 연 문의 수, 파수꾼을 쓰러뜨린 방, 연 상자(둘은 비트). */
  opened?: number;
  quiet?: number;
  taken?: number;
  /** 결정 동굴: 광맥마다 캔 횟수. */
  mined?: readonly number[];
  /** 가는 길의 버려진 짐 자리, 챙겼는지, 지키던 놈들을 쓰러뜨렸는지. */
  road?: { readonly x: number; readonly y: number };
  stash?: boolean;
  roadQuiet?: boolean;
  /** 다시 생긴 원정지: 밟은 함정(비트)과 숨겨진 짐을 챙겼는지. */
  sprung?: number;
  cache?: boolean;
}

export const SITE_NAMES: Record<SiteKind, string> = { den: '괴수 굴', wreck: '추락선', cave: '결정 동굴', hive: '거대 둥지' };
export const SITE_COLORS: Record<SiteKind, string> = { den: '#c58aff', wreck: '#6fd6ff', cave: '#f4f0ff', hive: '#ff6ad5' };

/** 추락선의 문·상자와 동굴의 광맥, 도담의 흔적(trace)·관제실 문(door)·도담. 타일이 아니라 우클릭하는 표식이다. */
export interface SiteMark {
  /** stash: index 0은 길목의 짐, 1은 다시 생긴 곳의 숨긴 짐. trap은 밟으면 터지고 우클릭할 수 없다. */
  readonly kind: 'hatch' | 'crate' | 'vein' | 'stash' | 'trap' | 'trace' | 'door' | 'dodam';
  readonly index: number;
  readonly x: number;
  readonly y: number;
  /** 그 방의 파수꾼이 살아 있다. */
  readonly locked: boolean;
  /** 광맥을 몇 번 더 쳐야 하는지. */
  readonly left?: number;
}

export const DEN = {
  /** 처음 생기는 날. */
  DAY: 2,
  NEAR: 38,
  FAR: 60,
  /** 이보다 멀면 괴수 핵을 하나 더 준다. */
  FAR_BONUS_AT: 50,
  RADIUS: 5,
  WAKE: 14,
  RESPAWN_DAYS: 3,
  /** 이 날수만큼 두면 주인이 한 단계 커진다. */
  GROW_DAYS: 3,
  MAX_STAGE: 3,
  BOSS_HP: 5,
  BOSS_HP_PER_STAGE: 0.3,
  HP_PER_PLAYER: 0.35,
  BOSS_DAMAGE: 1.3,
  GUARDS: 3,
  CORES: 2,
} as const;

export const siteStage = (site: ExpeditionSite, day: number): number =>
  Math.max(0, Math.min(DEN.MAX_STAGE, Math.floor((day - site.born) / DEN.GROW_DAYS)));

/** 주인을 잡으면 받는 괴수 핵. 멀고 오래 큰 것일수록 많다. */
export const denReward = (site: ExpeditionSite, day: number, distance: number): number =>
  DEN.CORES + (distance >= DEN.FAR_BONUS_AT ? 1 : 0) + siteStage(site, day);

/**
 * 굴의 모양: 둘레 바위와 안의 바위 몇 덩이. 입구 두 곳은 올 때마다 다른 쪽이다.
 * 가운데 3×3은 주인의 자리라 비운다.
 */
export function denLayout(roll: (i: number) => number): { readonly dx: number; readonly dy: number; readonly wall: boolean }[] {
  const r = DEN.RADIUS;
  const gate = roll(1) * Math.PI * 2;
  const near = (a: number, b: number): boolean => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.4;
  const tiles: { dx: number; dy: number; wall: boolean }[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dy);
    if (d > r + 0.5) continue;
    const a = Math.atan2(dy, dx);
    const ring = d > r - 0.5 && !near(a, gate) && !near(a, gate + Math.PI * (0.6 + roll(2) * 0.8));
    const pillar = d >= 2 && d <= r - 1.5 && roll(100 + (dy + r) * 11 + dx + r) < 0.09;
    tiles.push({ dx, dy, wall: ring || pillar });
  }
  return tiles;
}

/** 길목의 짐(코어에서 원정지까지의 이 지점), 다시 생긴 곳의 함정. 값은 초안이다. */
export const ROAD = { AT: 0.55, WAKE: 12, GUARDS: 3 } as const;
export const TRAP = { DAMAGE: 18, REACH: 0.8, MAX: 5 } as const;

/** 올 때마다 다른 자리의 함정. 첫 번째 원정에는 없다. */
export function trapSpots(site: ExpeditionSite, roll: (i: number) => number): { dx: number; dy: number }[] {
  if (site.visit < 1) return [];
  const reach = site.kind === 'hive' ? 6 : site.kind === 'den' ? 3.6 : site.kind === 'cave' ? 3.8 : 3;
  return Array.from({ length: Math.min(TRAP.MAX, 1 + site.visit) }, (_, i) => {
    const a = roll(700 + i * 3) * Math.PI * 2, r = 2 + roll(701 + i * 3) * (reach - 2);
    return { dx: Math.round(Math.cos(a) * r), dy: Math.round(Math.sin(a) * r) };
  });
}

export const WRECK = {
  DAY: 3,
  NEAR: 38,
  FAR: 60,
  FAR_BONUS_AT: 50,
  HALF_W: 7,
  HALF_H: 4,
  WAKE: 12,
  RESPAWN_DAYS: 3,
  HP_PER_PLAYER: 0.35,
  /** 마지막 방의 큰 파수꾼. */
  KEEPER_HP: 2,
  ROOMS: 3,
} as const;

export interface WreckLayout {
  readonly tiles: readonly { readonly dx: number; readonly dy: number; readonly wall: boolean }[];
  readonly hatches: readonly { readonly dx: number; readonly dy: number }[];
  readonly crates: readonly { readonly dx: number; readonly dy: number }[];
  readonly rooms: readonly { readonly dx: number; readonly dy: number }[];
}

/**
 * 긴 선체에 방 셋. 한쪽 끝이 찢어져 들어갈 수 있고, 방 사이 문을 차례로 연다.
 * 올 때마다 들어가는 쪽과 문·상자 자리가 달라진다.
 */
export function wreckLayout(roll: (i: number) => number): WreckLayout {
  const { HALF_W: w, HALF_H: h } = WRECK;
  const side = roll(1) < 0.5 ? -1 : 1;
  const hatches = [-2, 3].map((x, i) => ({ dx: x * side, dy: Math.floor(roll(2 + i) * 5) - 2 }));
  const tiles: { dx: number; dy: number; wall: boolean }[] = [];
  for (let dy = -h; dy <= h; dy++) for (let dx = -w; dx <= w; dx++) {
    const entry = dx === -w * side && (dy === 0 || dy === 1);
    const hull = Math.abs(dx) === w || Math.abs(dy) === h;
    const divider = dx === -2 * side || dx === 3 * side;
    tiles.push({ dx, dy, wall: !entry && (hull || divider) });
  }
  const corner = (i: number): number => (roll(i) < 0.5 ? -2 : 2);
  return {
    tiles,
    hatches,
    crates: [{ dx: -4 * side, dy: corner(5) }, { dx: 0, dy: corner(6) }, { dx: 5 * side, dy: 0 }],
    rooms: [{ dx: -4 * side, dy: 0 }, { dx: 0, dy: 0 }, { dx: 5 * side, dy: 0 }],
  };
}

export const CAVE = {
  /** 열리는 시대. */
  ERA: 2,
  NEAR: 40,
  FAR: 62,
  FAR_BONUS_AT: 50,
  RADIUS: 6,
  RESPAWN_DAYS: 4,
  VEINS: 4,
  /** 광맥 하나를 쳐야 하는 횟수와 다음에 칠 때까지의 초. */
  HITS: 3,
  HIT_SECONDS: 1,
  /** 칠 때마다 몰려오는 수와 한꺼번에 있을 수 있는 수. */
  SWARM: 2,
  SWARM_MAX: 12,
} as const;

/**
 * 두꺼운 바위 둔덕 속의 빈 굴. 좁은 입구가 하나 있고 안쪽에 결정 광맥이 있다.
 * 올 때마다 입구의 방향과 광맥 자리가 달라진다.
 */
export function caveLayout(roll: (i: number) => number): {
  readonly tiles: readonly { readonly dx: number; readonly dy: number; readonly wall: boolean }[];
  readonly veins: readonly { readonly dx: number; readonly dy: number }[];
} {
  const r = CAVE.RADIUS;
  const gate = roll(1) * Math.PI * 2;
  const tiles: { dx: number; dy: number; wall: boolean }[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dy);
    if (d > r + 0.5) continue;
    // 입구는 폭 두 칸 남짓의 통로다.
    const along = dx * Math.cos(gate) + dy * Math.sin(gate), off = Math.abs(dy * Math.cos(gate) - dx * Math.sin(gate));
    tiles.push({ dx, dy, wall: d > r - 1.6 && !(along > 0 && off <= 1.2) });
  }
  const veins = [0.45, 0.8, 1.2, 1.55].map((turn, i) => {
    const a = gate + Math.PI * turn, far = 2.6 + roll(2 + i) * 0.8;
    return { dx: Math.round(Math.cos(a) * far), dy: Math.round(Math.sin(a) * far) };
  });
  return { tiles, veins };
}

export const HIVE = {
  /** 열리는 시대. */
  ERA: 3,
  NEAR: 44,
  FAR: 66,
  FAR_BONUS_AT: 55,
  RADIUS: 8,
  WAKE: 16,
  /** 여왕이 쫓아 나오는 거리. */
  LEASH: 16,
  RESPAWN_DAYS: 7,
  /** 이 날수마다 주인이 한 단계 커진다. */
  GROW_DAYS: 4,
  MAX_STAGE: 3,
  /** 공성 대장 체력에 모체 보스 배수를 곱한 뒤 더 곱한다. */
  BOSS_HP: 1.6,
  BOSS_HP_PER_STAGE: 0.25,
  GUARDS: 6,
} as const;

export const HIVE_NAME = '둥지 여왕';

export function hiveStage(site: ExpeditionSite, day: number): number {
  return Math.min(HIVE.MAX_STAGE, Math.floor(Math.max(0, day - site.born) / HIVE.GROW_DAYS));
}

/** 먼 둥지와 두 단계 넘게 큰 여왕은 심장을 하나씩 더 준다. */
export function hiveReward(distance: number, stage: number): number {
  return 1 + (distance >= HIVE.FAR_BONUS_AT ? 1 : 0) + (stage >= 2 ? 1 : 0);
}

/** 넓은 바위 고리. 입구가 셋이라 여럿이 나눠 들어갈 수 있다. */
export function hiveLayout(roll: (i: number) => number): readonly { readonly dx: number; readonly dy: number; readonly wall: boolean }[] {
  const r = HIVE.RADIUS;
  const gate = roll(1) * Math.PI * 2;
  const tiles: { dx: number; dy: number; wall: boolean }[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dy);
    if (d > r + 0.5) continue;
    const a = Math.atan2(dy, dx);
    const open = [0, 1, 2].some((i) => Math.abs(Math.atan2(Math.sin(a - gate - (i * Math.PI * 2) / 3), Math.cos(a - gate - (i * Math.PI * 2) / 3))) < 0.22);
    tiles.push({ dx, dy, wall: d > r - 0.7 && !open });
  }
  return tiles;
}
