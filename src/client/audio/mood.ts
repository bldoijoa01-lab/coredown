import type { BgmMode } from './soundFx';

/** 음악을 고르는 데 필요한 지금 상황. */
export interface Scene {
  readonly inSession: boolean;
  readonly silent: boolean;
  readonly rocket: boolean;
  readonly warning: boolean;
  /** 나를 위협하는 적의 수. */
  readonly foes: number;
  readonly boss: boolean;
  readonly night: boolean;
  /** 0~1. 0.8에 해가 진다. */
  readonly timeOfDay: number;
}

/** 해가 기우는 때와 지는 때(`timeOfDay`). */
export const DUSK_FROM = 0.68;
const SUNSET = 0.8;

/** 저녁이 얼마나 깊었는지(0~1). 해가 기울며 차오르고 밤에는 1이다. */
export const eveningOf = (timeOfDay: number, night: boolean): number => night ? 1 : Math.max(0, Math.min(1, (timeOfDay - DUSK_FROM) / (SUNSET - DUSK_FROM)));

/** 적이 다 사라진 뒤에도 전투 곡을 잇는 시간(초). 한두 마리 때문에 곡이 들락날락하지 않는다. */
const COMBAT_TAIL = 7;

export class MoodPicker {
  private tail = 0;
  private fight: 'combat' | 'boss' = 'combat';

  public pick(scene: Scene, dt: number): BgmMode {
    if (!scene.inSession || scene.silent) { this.tail = 0; return scene.inSession ? 'silent' : 'title'; }
    if (scene.rocket) return 'rocket';
    // 해가 기울면 아침까지 음악이 없다. 싸우는 동안에도 둘레의 소리만 남긴다.
    if (scene.night || scene.timeOfDay >= DUSK_FROM) { this.tail = 0; return 'hush'; }
    if (scene.foes > 0) {
      // 대장이 나온 싸움은 끝날 때까지 대장 곡이다.
      this.fight = scene.boss || (this.tail > 0 && this.fight === 'boss') ? 'boss' : 'combat';
      this.tail = COMBAT_TAIL;
    } else this.tail = Math.max(0, this.tail - dt);
    if (this.tail > 0) return this.fight;
    return scene.warning ? 'dread' : 'day';
  }
}
