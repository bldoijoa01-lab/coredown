/**
 * 처음 온 사람의 배우기(docs/GAME_DESIGN.md '튜토리얼'): 구조선 실습대에서 채집 → 직업 → 추락 → 본체 곁에서 창 → 작은 적.
 * 사람마다 따로 가고 다른 사람을 멈추지 않는다. 진도는 `nights.lessons`에 이름별 숫자로 남는다.
 */
export type LessonStep = 'gather' | 'job' | 'spear' | 'foe';

/** 나무(1)와 돌(2)은 따로 세고, 둘 다 캐면 3이 된다. 5면 다 배웠다. 직업은 이 수와 따로, 채집을 익힌 뒤에 고른다. */
export const LESSON = { WOOD: 1, STONE: 2, SPEAR: 3, FOE: 4, DONE: 5 } as const;

/** 연습 상대. 배우는 사람만 쫓고, 쓰러뜨리지는 못한다. 값은 초안이다. */
export const LESSON_FOE = { HP: 34, SPEED: 1.7, DAMAGE: 4, NEAR: 5, FAR: 9, GONE: 22, SPARE_HP: 0.5, RETRY_SECONDS: 1 } as const;

/** 함께 시작할 때. 반 넘게 직업을 골랐으면 남은 사람을 이만큼만 기다린다. 실습대의 재료는 익히는 사람이 있는 동안 다시 찬다. 값은 초안이다. */
export const START_PARTY = { WAIT_SECONDS: 60, REGROW_SECONDS: 10 } as const;

export const lessonKey = (name: string): string => `lesson:${name}`;
/** 다 배웠으면 null. */
export const lessonStep = (progress: number): LessonStep | null =>
  progress >= LESSON.DONE ? null : progress === LESSON.FOE ? 'foe' : progress === LESSON.SPEAR ? 'spear' : 'gather';
