import type { NightState } from './nightRaids';
import { NIGHT } from './nightRaids';
import { BALANCE } from '../config/balance';

/**
 * 첫 밤의 장면. 규칙은 바꾸지 않고 지금 어디쯤인지만 말한다.
 * hush 벌레가 그친다 → eyes 어둠 속에 눈이 켜진다 → still 눈이 다 꺼지고 다가온다 → fight → lull 다음 무리까지 → calm 아침까지
 */
export type FirstNightAct = 'hush' | 'eyes' | 'still' | 'fight' | 'lull' | 'calm';

export const FIRST_NIGHT = {
  /** 해 지기 전 이 시각부터 숲이 조용해진다. */
  HUSH_AT: NIGHT.DUSK - 32 / BALANCE.DAY_CYCLE_SECONDS,
  /** 적이 사람이나 코어에 이만큼(칸) 다가오면 싸움이 시작된 것이다. */
  CONTACT: 9,
} as const;

interface Watched {
  readonly timeOfDay: number;
  readonly nights: NightState | null;
  readonly coreCoord: { readonly x: number; readonly y: number; readonly layer: number } | null;
  readonly player: { readonly x: number; readonly y: number; readonly layer: number };
  readonly enemies: readonly { readonly x: number; readonly y: number; readonly layer: number; readonly isNestGuard?: boolean; readonly nightRoamer?: boolean }[];
  isNight(): boolean;
}

/** 이 월드의 첫 밤이면 지금 장면을, 아니면 null. 코어를 잃고 다시 맞는 첫 밤은 이미 겪은 밤이다. */
export function firstNightAct(sim: Watched): FirstNightAct | null {
  const n = sim.nights, core = sim.coreCoord;
  if (!n || !core || n.night !== 1 || n.great || (n.losses ?? 0) > 0 || sim.player.layer !== core.layer) return null;
  if (!sim.isNight()) return n.planned && !n.started && n.attacks.length && sim.timeOfDay >= FIRST_NIGHT.HUSH_AT ? 'hush' : null;
  if (!n.started) return null;
  const raiders = sim.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer && e.layer === core.layer);
  if (raiders.length) {
    const near = (e: { x: number; y: number }): number => Math.min(Math.hypot(e.x - sim.player.x, e.y - sim.player.y), Math.hypot(e.x - core.x - 0.5, e.y - core.y - 0.5));
    return raiders.some((e) => near(e) < FIRST_NIGHT.CONTACT) ? 'fight' : 'still';
  }
  if (!n.attacks.length || n.sent >= n.waves) return 'calm';
  return n.sent > 0 ? 'lull' : 'eyes';
}
