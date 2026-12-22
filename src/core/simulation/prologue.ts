/** 새 함선 월드의 첫 두 번의 습격. 둥지 신호와 상관없이 한 번만 온다. */
export const PROLOGUE = {
  /** [예고 초, 혼자 보통 난이도의 적 수] */
  WAVES: [[30, 2], [60, 4]],
  /** 금방 닿도록 평소(22타일)보다 가까이에서 온다. */
  SPAWN_DISTANCE: 15,
  /** 처음 배우는 습격이라 약하다. 아무것도 안 해도 기지가 버틴다. */
  ENEMY_HP: 30,
  ENEMY_DAMAGE: 3,
  /** 적이 어딘가에 남아 있어도 이 시간이 지나면 다음으로 넘어간다. */
  MAX_FIGHT_SECONDS: 90,
} as const;

export const PROLOGUE_START = 'prologue:start';
export const prologueWaveFlag = (index: number): string => `prologue:wave${index + 1}`;

/** 다음에 올 첫 습격의 번호. 두 번 다 왔거나 해당 없는 월드면 null. */
export function nextPrologueWave(flags: ReadonlySet<string>): number | null {
  if (!flags.has(PROLOGUE_START)) return null;
  const index = PROLOGUE.WAVES.findIndex((_, i) => !flags.has(prologueWaveFlag(i)));
  return index < 0 ? null : index;
}
