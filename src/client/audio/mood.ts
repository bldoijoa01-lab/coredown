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
  /** 첫 밤의 숨죽이는 때. 음악 없이 둘레의 소리만 남긴다. */
  readonly hush?: boolean;
  /** 0~1. 0.8에 해가 진다. */
  readonly timeOfDay: number;
}

const DUSK_FROM = 0.72;
/** 적이 다 사라진 뒤에도 전투 곡을 잇는 시간(초). 한두 마리 때문에 곡이 들락날락하지 않는다. */
const COMBAT_TAIL = 7;

export class MoodPicker {
  private tail = 0;
  private fight: 'combat' | 'boss' = 'combat';

  public pick(scene: Scene, dt: number): BgmMode {
    if (!scene.inSession || scene.silent) { this.tail = 0; return scene.inSession ? 'silent' : 'title'; }
    if (scene.rocket) return 'rocket';
    if (scene.foes > 0) {
      // 대장이 나온 싸움은 끝날 때까지 대장 곡이다.
      this.fight = scene.boss || (this.tail > 0 && this.fight === 'boss') ? 'boss' : 'combat';
      this.tail = COMBAT_TAIL;
    } else this.tail = Math.max(0, this.tail - dt);
    if (this.tail > 0) return this.fight;
    if (scene.hush) return 'hush';
    if (scene.warning) return 'dread';
    if (scene.night) return 'night';
    return scene.timeOfDay >= DUSK_FROM ? 'dusk' : 'day';
  }
}
