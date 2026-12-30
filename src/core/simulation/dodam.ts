/**
 * 도담 찾기(docs/GAME_DESIGN.md '배경 이야기' 5). 교신이 끊긴 뒤 '셋, 하나, 셋' 신호를 따라 흔적 셋을 찾고,
 * 숲에 서 있는 관제실에서 도담을 데려온다. 월드마다 한 번이고 값은 초안이다.
 */
export interface DodamState {
  /** 찾을 흔적의 번호(0~2). 3이면 관제실이다. */
  step: number;
  /** 지금 찾는 곳의 한가운데 칸(지상). */
  x: number;
  y: number;
  /** 흔적을 지키던 놈들을 쓰러뜨렸다. */
  quiet?: boolean;
  /** 관제실을 눈으로 보았다. */
  seen?: boolean;
  /** 문을 두드린 뒤 막아 낸 무리의 수. */
  knock?: number;
  /** 문이 열린 뒤 도담이 서 있는 자리. */
  body?: { x: number; y: number };
  /** 도담이 따라가는 팀원. */
  follow?: string;
  /** 기지에 온 날. */
  home?: number;
}

export const DODAM = {
  /** 이날 낮부터 신호가 잡힌다(2026-12-30 사용자 요청: '100일차쯤 살아남았을 때'). */
  DAY: 100,
  TRACES: 3,
  /** 흔적마다, 마지막은 관제실까지의 거리(코어에서). */
  NEAR: [20, 28, 36, 40],
  FAR: [28, 36, 46, 56],
  WAKE: 11,
  GUARDS: 2,
  /** 문을 두드리면 이 수만큼 차례로 온다. */
  WAVES: [3, 1, 3],
  /** 혼자 오는 큰 놈의 체력 배수. */
  LONE_HP: 2,
  HALF_W: 4,
  HALF_H: 3,
  SPEED: 4.2,
  /** 이만큼 멀어지거나 이 초만큼 길이 막히면 곁으로 온다. */
  LOST_AT: 14,
  STUCK_SEC: 1.5,
  HOME: 6,
  CHIPS: 2,
  /** 기지에 온 뒤: 낮마다 이 초에 한 번, 가까운 다친 건물 하나를 이만큼 고친다. */
  REPAIR_SEC: 3,
  REPAIR: 20,
  REPAIR_REACH: 16,
} as const;

/** 지금 이야기의 어디인지. */
export type DodamPhase = 'trace' | 'room' | 'siege' | 'meet' | 'walk' | 'home';
export const dodamPhase = (d: DodamState): DodamPhase =>
  d.home !== undefined ? 'home' : d.body ? (d.follow ? 'walk' : 'meet') : d.step < DODAM.TRACES ? 'trace' : d.knock === undefined ? 'room' : 'siege';

/** 관제실의 벽. 문은 아랫줄 한가운데다. */
export function dodamRoom(): readonly { readonly dx: number; readonly dy: number; readonly wall: boolean }[] {
  const tiles: { dx: number; dy: number; wall: boolean }[] = [];
  for (let dy = -DODAM.HALF_H; dy <= DODAM.HALF_H; dy++) for (let dx = -DODAM.HALF_W; dx <= DODAM.HALF_W; dx++) tiles.push({ dx, dy, wall: Math.abs(dx) === DODAM.HALF_W || Math.abs(dy) === DODAM.HALF_H });
  return tiles;
}
