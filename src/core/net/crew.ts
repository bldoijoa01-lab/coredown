/** 로그인한 누구나 목록에서 보고 들어오는 '열린 방'. */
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
  /** 대기실에서 나를 부르는 이름. 방 코드로 모인 방에서는 겹치면 번호가 붙는다. */
  readonly me?: string;
}

/** 아직 들어가 보지 않은 방. 들어가기 전에는 방장과 인원만 보여 준다. */
export interface OpenRoomView {
  readonly code: string;
  readonly name: string;
  readonly owner: string;
  readonly started: boolean;
  readonly online: number;
}

/** 한 사람이 만들 수 있는 방. */
export const CREW_OWNED_LIMIT = 3;
/** 한 사람의 목록에 담기는 방. */
export const CREW_LIST_LIMIT = 10;

/** 대기실 안의 위치(0~1)와 옷·머리 색. */
export interface CrewAvatar {
  readonly x: number;
  readonly y: number;
  readonly suit: string;
  readonly visor: string;
}
