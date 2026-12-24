import { ItemId } from '../items/itemTypes';

/** 새 월드의 첫날: 창을 만들 때까지 해가 멈춰 있고, 첫 밤은 창으로 직접 막는다. */
export const FIRST_DAY = {
  /** 여기서 해가 멈춘다. 준비를 마치면 해질녘까지 2분 반이 남는다. */
  HOLD_AT: 0.55,
  /** 아침이 오지 않으므로 쓰러지면 이만큼 뒤에 기지에서 일어난다. */
  WAKE_SECONDS: 15,
  /** 이 가운데 하나를 가지면 준비가 끝난 것이다. */
  WEAPONS: [ItemId.WoodSpear, ItemId.CopperSword, ItemId.IronSword, ItemId.BattleAxe, ItemId.Club, ItemId.Bow],
} as const;

export const FIRST_DAY_START = 'first-day:start';
export const FIRST_DAY_DONE = 'first-day:done';

/** 첫날 준비가 아직 끝나지 않았는지. 이 규칙이 생기기 전의 월드는 해당 없다. */
export const isFirstDay = (flags: ReadonlySet<string>): boolean => flags.has(FIRST_DAY_START) && !flags.has(FIRST_DAY_DONE);
