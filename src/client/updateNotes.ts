/** 플레이어에게 보이는 변경을 추가할 때는 맨 위에 새 항목을 넣고 id를 1 올린다. */
export interface UpdateNote {
  readonly id: number;
  readonly date: string;
  readonly title: string;
  readonly items: readonly string[];
}

export const UPDATE_NOTES: readonly UpdateNote[] = [
  { id: 8, date: '2026-12-22', title: '팀 채팅', items: [
    '협동 중 Enter를 누르거나 왼쪽 아래 ‘채팅’ 버튼으로 팀에게 말할 수 있어요.',
  ] },
  { id: 7, date: '2026-12-22', title: '가로 화면 전용', items: [
    '폰과 태블릿에서는 가로로 돌려야 플레이할 수 있어요.',
    '협동에서 무전 안내가 개인 장비는 각자, 작업대·용광로는 팀 기준으로 나와요.',
    '늦게 합류해도 팀 현황을 알려 주고 창·곡괭이를 챙기도록 안내해요.',
  ] },
  { id: 6, date: '2026-12-22', title: '처음 시작 안내', items: [
    '관제사 도담이 무전으로 지금 할 일을 하나씩 알려 주고, 필요한 재료를 세어 줘요.',
    '임무의 기초 제작 목록을 8개에서 4개로 줄였어요.',
  ] },
  { id: 5, date: '2026-12-22', title: '큰 지도', items: [
    'M으로 연 큰 지도를 보면서 걸을 수 있고, 휠로 확대·축소해요.',
    '지도를 클릭하면 핀을 찍거나 지워요. 핀은 내 브라우저에만 남아요.',
    '화면 밖의 코어·함선·핀은 가장자리에 방향과 거리로 표시돼요.',
  ] },
  { id: 4, date: '2026-12-22', title: '상자와 저장 보완', items: [
    '반만 집은 아이템을 1개씩 놓으면 손에 남은 수량이 맞게 줄어요.',
    '상자에서 Shift+클릭할 때 캐릭터가 구르지 않아요.',
    '다른 브라우저에서 내보낸 솔로 월드를 불러와도 가방과 위치가 그대로예요.',
    '긴 안내 문구를 더 오래 보여 줘요.',
  ] },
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
