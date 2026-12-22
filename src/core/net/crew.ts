/** 초대받은 계정만 들어오는 '우리 방'. */
export interface CrewAuth {
  readonly name: string;
  readonly token: string;
}

export interface CrewRoomView {
  readonly code: string;
  readonly name: string;
  readonly owner: string;
  readonly members: readonly string[];
  /** 지금 대기실이나 게임 안에 있는 사람. */
  readonly present: readonly string[];
  readonly started: boolean;
}

/** 한 사람이 만들 수 있는 방. */
export const CREW_OWNED_LIMIT = 3;
/** 한 사람의 목록에 담기는 방. */
export const CREW_LIST_LIMIT = 10;

/** 대기실 안의 위치(0~1)와 우주복 색. */
export interface CrewAvatar {
  readonly x: number;
  readonly y: number;
  readonly suit: string;
  readonly visor: string;
}
