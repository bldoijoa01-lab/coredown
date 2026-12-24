/** 소리가 난 자리(타일). 층이 다르면 들리지 않는다. */
export interface Spot { readonly x: number; readonly y: number; readonly layer?: number }

export interface Placed {
  /** 0~1. 멀수록 작다. */
  readonly level: number;
  /** -1(왼쪽)~1(오른쪽). */
  readonly pan: number;
  /** 먼 소리는 높은 음이 먼저 사라진다(Hz). */
  readonly cutoff: number;
  /** 먼 소리일수록 울림이 많이 섞인다. */
  readonly wet: number;
}

/** 이 안(타일)은 바로 곁처럼 들린다. */
const CLOSE = 3;
/** 이보다 멀면 들리지 않는다. */
const EARSHOT = 34;

/** 듣는 사람의 자리에서 그 소리가 어떻게 들리는지. 들리지 않으면 null. */
export function placeSound(ear: Spot, at: Spot): Placed | null {
  if (at.layer !== undefined && ear.layer !== undefined && at.layer !== ear.layer) return null;
  const dx = at.x - ear.x, away = Math.hypot(dx, at.y - ear.y);
  if (away >= EARSHOT) return null;
  const far = Math.max(0, away - CLOSE) / (EARSHOT - CLOSE);
  return {
    level: (1 - far) ** 2.2,
    // 한쪽 귀로만 들리면 어지러우므로 끝까지 보내지 않는다.
    pan: Math.max(-0.75, Math.min(0.75, dx / 14)),
    cutoff: 16000 * (900 / 16000) ** far,
    wet: 0.16 + far * 0.5,
  };
}

/** 같은 소리가 한꺼번에 몰리면 솎아 낸다. 포탑 스무 대가 쏴도 귀가 아프지 않다. */
export class SoundGate {
  private readonly recent = new Map<string, number[]>();

  /**
   * 지금 낼 크기(0~1). 0이면 내지 않는다.
   * `gap`초 안에 같은 소리가 있었으면 막고, 0.25초 안에 겹친 수만큼 작게 낸다.
   */
  public pass(key: string, now: number, gap: number): number {
    const times = (this.recent.get(key) ?? []).filter((t) => now - t < 0.25);
    this.recent.set(key, times);
    if (times.length && now - times[times.length - 1]! < gap) return 0;
    times.push(now);
    return 1 / Math.sqrt(times.length);
  }
}
