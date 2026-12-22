import { createPlanet, drawIntroScene, SCENE_WIDTH } from './introScene';

export type IntroBeatId = 'cruise' | 'alarm' | 'fall' | 'impact' | 'wake' | 'goal';

export interface IntroBeat {
  id: IntroBeatId;
  /** 시작·끝 시각(ms) */
  start: number;
  end: number;
  /** 함선 AI 대사. 없으면 빈 문자열 */
  line: string;
}

export interface IntroInfo {
  wreckDirection: string;
  copperDirection: string;
}

/** 시작 컷신의 6비트 타임라인(약 14초). 순수 데이터라 테스트할 수 있다. */
export function buildIntroTimeline(info: IntroInfo): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 2800, line: '목표 행성 접근 중.' },
    { id: 'alarm', start: 2800, end: 4800, line: '주 추진기 이상. 궤도 이탈.' },
    { id: 'fall', start: 4800, end: 7600, line: '비상 착륙을 시도합니다.' },
    { id: 'impact', start: 7600, end: 9000, line: '' },
    { id: 'wake', start: 9000, end: 11000, line: '' },
    {
      id: 'goal',
      start: 11000,
      end: 14000,
      line: `잔해 신호 ${info.wreckDirection}. 구리 광맥 ${info.copperDirection}. 함선 화물부터 챙기세요.`,
    },
  ];
}

export const INTRO_TOTAL_MS = 14000;

export interface IntroHooks {
  onBeat?: (id: IntroBeatId) => void;
  onFinish: () => void;
}

/** 컷신 그림은 이 비트에서 걷히고, 이후는 게임 화면이 이어받는다. */
const HANDOFF: IntroBeatId = 'impact';

/**
 * 새 월드 생성자에게만 보이는 불시착 컷신. Space·클릭·버튼으로 건너뛸 수 있고
 * 건너뛰어도 onFinish가 한 번 호출되어 착륙 후 상태(통신·목표)가 적용된다.
 */
export function playIntroCutscene(
  root: HTMLElement,
  info: IntroInfo,
  steady: boolean,
  hooks: IntroHooks,
): void {
  const beats = buildIntroTimeline(info);
  const card = document.createElement('section');
  card.className = 'intro-cut';
  if (steady) card.classList.add('steady');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', '불시착 컷신');
  const space = document.createElement('canvas');
  space.className = 'intro-space';
  space.setAttribute('aria-hidden', 'true');
  const fx = document.createElement('div');
  fx.className = 'intro-fx';
  fx.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('p');
  caption.className = 'intro-line';
  caption.setAttribute('aria-live', 'polite');
  const skip = document.createElement('button');
  skip.className = 'btn intro-skip';
  skip.textContent = '건너뛰기 (Space)';
  card.append(space, fx, caption, skip);
  root.append(card);
  // 컷신 동안 게임 화면의 상태창은 숨겼다가 천천히 드러낸다.
  root.classList.add('intro-playing');
  skip.focus();

  const ship = new Image();
  ship.src = new URL('./ship.svg', import.meta.url).href;
  const art = { ship, planet: createPlanet() };
  const painter = space.getContext('2d')!;
  const started = performance.now();
  let frame = 0;
  const paint = () => {
    const t = performance.now() - started;
    const handoff = beats.find((beat) => beat.id === HANDOFF)!.start;
    // 걷히는 동안에도 마지막 장면을 잠깐 더 그린다.
    if (t >= handoff + 700) return;
    const height = Math.round(SCENE_WIDTH * (window.innerHeight / Math.max(1, window.innerWidth)));
    if (space.width !== SCENE_WIDTH || space.height !== height) { space.width = SCENE_WIDTH; space.height = height; }
    // 흔들림을 끈 사람에게는 장면마다 한 컷만 보여 준다.
    const beat = beats.find((item) => t >= item.start && t < item.end) ?? beats[0]!;
    const at = steady ? Math.min(beat.start, handoff - 1200) + 1000 : Math.min(t, handoff - 1);
    if (ship.complete) drawIntroScene(painter, art, space.width, space.height, at, steady);
    frame = requestAnimationFrame(paint);
  };
  frame = requestAnimationFrame(paint);

  const timers: number[] = [];
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    timers.forEach((id) => clearTimeout(id));
    cancelAnimationFrame(frame);
    root.classList.remove('intro-playing');
    root.classList.add('intro-done');
    window.setTimeout(() => root.classList.remove('intro-done'), 900);
    window.removeEventListener('keydown', onKey, true);
    card.classList.add('out');
    window.setTimeout(() => card.remove(), 900);
    hooks.onFinish();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    finish();
  };
  window.addEventListener('keydown', onKey, true);
  skip.addEventListener('click', finish, { once: true });

  for (const beat of beats) {
    timers.push(
      window.setTimeout(() => {
        if (done) return;
        card.dataset.beat = beat.id;
        caption.textContent = beat.line ? `함선 AI · ${beat.line}` : '';
        caption.classList.toggle('on', Boolean(beat.line));
        hooks.onBeat?.(beat.id);
      }, beat.start),
    );
  }
  timers.push(window.setTimeout(finish, INTRO_TOTAL_MS));
}
