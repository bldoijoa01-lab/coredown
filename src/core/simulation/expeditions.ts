/**
 * 반복 원정지(docs/GAME_DESIGN.md '반복 원정지'). 비워도 며칠 뒤 다시 생긴다.
 * 지금은 괴수 굴뿐이다. 값은 초안이다.
 */
export type SiteKind = 'den';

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
}

export const SITE_NAMES: Record<SiteKind, string> = { den: '괴수 굴' };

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
