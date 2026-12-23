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
  /** 2단계: 건물 목록에서 바로 짓기, 팀 창고, 연결기, 마르지 않는 광맥. */
  teamBuild: true,
  /** 3단계: 게임 오버 없는 코어 파괴, 직접 수리, 아침 부활, 대습격. */
  twoNights: true,
  /** 4단계: 자동 용광로·조립기, 1번째와 5의 배수 밤의 보상 카드. */
  tech: true,
};

export const CLASSIC_FEATURES = { power: true, oxygen: true, hunger: true, turretAmmo: true, teamBuild: false, twoNights: false, tech: false } as const;
