/**
 * 개편(docs/GAME_DESIGN.md 0장)에서 끈 규칙. 코드는 남겨 두고 여기서만 끈다.
 * 게임은 항상 이 값을 쓰고, 끈 규칙의 테스트만 켜서 돌린다.
 */
export const FEATURES = {
  /** 전선망의 발전·소비·과부하. 끄면 연결과 상관없이 모든 설비가 돌아간다. */
  power: false,
  oxygen: false,
  /** 포만감 감소와 그에 따른 이동·채굴 증감. */
  hunger: false,
  turretAmmo: false,
};

export const CLASSIC_FEATURES = { power: true, oxygen: true, hunger: true, turretAmmo: true } as const;
