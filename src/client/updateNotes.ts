/** 플레이어에게 보이는 변경을 추가할 때는 맨 위에 새 항목을 넣고 id를 1 올린다. */
export interface UpdateNote {
  readonly id: number;
  readonly date: string;
  readonly title: string;
  readonly items: readonly string[];
}

export const UPDATE_NOTES: readonly UpdateNote[] = [
  { id: 3, date: '2026-12-22', title: '상자 아이템 옮기기', items: [
    '클릭으로 아이템을 집어 원하는 칸에 놓아요.',
    '우클릭은 반만 집고, 집은 상태에서는 1개씩 놓아요. Shift+클릭은 바로 옮겨요.',
  ] },
  { id: 2, date: '2026-12-22', title: '함선 복원 1단계', items: [
    '조사한 함선 잔해에 목재·돌·구리 광석을 손에 들고 E를 눌러 조금씩 복원해요.',
    '비상 전원이 돌아오면 함선에 불이 켜지고 함선 창고로 쓸 수 있어요.',
    '업데이트 내역을 메인 메뉴에서 다시 볼 수 있어요.',
  ] },
  { id: 1, date: '2026-12-21', title: '날씨와 화면 정리', items: [
    '비가 오면 태양광 출력과 둥지 자극이 줄고, 안개가 끼면 먼 곳이 가려져요.',
    '게임 화면의 표시를 줄이고, 화면·소리 설정을 Esc 메뉴로 옮겼어요.',
  ] },
];

export function unseenNotes(seenId: number, notes: readonly UpdateNote[] = UPDATE_NOTES): UpdateNote[] {
  return notes.filter((note) => note.id > seenId);
}
