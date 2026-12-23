/**
 * 야생 동물(docs/GAME_DESIGN.md '채집과 사냥'). 순한 초식 동물은 맞으면 달아나고,
 * 사나운 짐승은 가까이 가면 덤빈다. 사람이 잡아야 사체가 남는다. 값은 초안이다.
 */
export const WILD = {
  SPAWN_SECONDS: 6,
  FIRST_SPAWN_SECONDS: 3,
  /** 사람 둘레에 유지하는 수. */
  /** 새로 나타날 때 빛나는 희귀 개체일 확률과 체력 배수. */
  RARE_CHANCE: 0.06,
  RARE_HP: 2.5,
  GRAZERS: 5,
  BEASTS: 2,
  /** 나타나는 거리(사람에게서). */
  NEAR: 11,
  FAR: 20,
  /** 이만큼 멀어지면 사라진다. */
  GONE: 40,
  /** 코어에서 이보다 가까이에는 나타나지 않는다. */
  GRAZER_FROM_CORE: 12,
  BEAST_FROM_CORE: 22,
  GRAZER_HP: 40,
  GRAZER_SPEED: 1.6,
  GRAZER_FLEE: 3.8,
  BEAST_HP: 75,
  BEAST_SPEED: 3.4,
  BEAST_DAMAGE: 9,
  BEAST_SIGHT: 5,
  ANGRY_SECONDS: 6,
} as const;
