import { keyLabel } from '../input/touchControls';
import { createPlanet, drawIntroScene, SCENE_WIDTH } from './introScene';

export type IntroBeatId = 'cruise' | 'alarm' | 'fall' | 'impact' | 'wake' | 'goal';

export interface IntroBeat {
  id: IntroBeatId;
  /** 시작·끝 시각(ms) */
  start: number;
  end: number;
  /** 대사. 없으면 빈 문자열 */
  line: string;
  /** 말하는 이. 없으면 함선 AI */
  who?: string;
}

/** 시작 컷신의 6비트 타임라인(약 14초). 순수 데이터라 테스트할 수 있다. */
export function buildIntroTimeline(): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 2800, line: '목표 행성 접근 중.' },
    { id: 'alarm', start: 2800, end: 4800, line: '지상에서 정체 모를 신호. 주 추진기 정지.' },
    { id: 'fall', start: 4800, end: 7600, line: '비상 착륙을 시도합니다.' },
    { id: 'impact', start: 7600, end: 9000, line: '' },
    { id: 'wake', start: 9000, end: 11000, line: '들려? 제발 대답해!', who: '관제사 도담' },
    { id: 'goal', start: 11000, end: 14000, line: '' },
  ];
}

/** 훈련장에 들어가기 전의 브리핑(약 15초). 행성을 내려다보며 도담이 왜 가는지 들려준다. */
export function buildBriefing(): IntroBeat[] {
  const lines = ['여기는 궤도 정거장. 난 관제사 도담이야.', '첫 개척단 다섯이 저 행성에 내려갔어. 그리고 소식이 끊겼어.', '마지막 교신은 딱 한마디였어. “밤마다 온다.”', '이번엔 네 차례야. 그들을 찾고, 꼭 살아서 돌아와.'];
  return lines.map((line, k) => ({ id: 'cruise', start: k * 3800, end: (k + 1) * 3800, line, who: '관제사 도담' }));
}

export const INTRO_TOTAL_MS = 14000;

export interface IntroHooks {
  onBeat?: (id: IntroBeatId) => void;
  onFinish: () => void;
}

/** 컷신 그림은 이 비트에서 걷히고, 이후는 게임 화면이 이어받는다. */
const HANDOFF: IntroBeatId = 'impact';
/** 고장 나기 전, 행성으로 다가가는 장면의 길이. */
const CRUISE_MS = 2700;

/**
 * 새 월드 생성자에게만 보이는 불시착 컷신. Space·클릭·버튼으로 건너뛸 수 있고
 * 건너뛰어도 onFinish가 한 번 호출되어 착륙 후 상태(통신·목표)가 적용된다.
 */
export function playIntroCutscene(
  root: HTMLElement,
  steady: boolean,
  hooks: IntroHooks,
  briefing = false,
): void {
  const beats = briefing ? buildBriefing() : buildIntroTimeline(), total = beats[beats.length - 1]!.end;
  // 브리핑은 행성으로 다가가는 첫 장면을 천천히 늘여 쓴다.
  const handoff = briefing ? total : beats.find((beat) => beat.id === HANDOFF)!.start, pace = briefing ? CRUISE_MS / total : 1;
  const card = document.createElement('section');
  card.className = 'intro-cut';
  if (steady) card.classList.add('steady');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', briefing ? '정거장 브리핑' : '불시착 컷신');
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
  skip.textContent = keyLabel('건너뛰기 (Space)');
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
    // 걷히는 동안에도 마지막 장면을 잠깐 더 그린다.
    if (t >= handoff + 700) return;
    const height = Math.round(SCENE_WIDTH * (window.innerHeight / Math.max(1, window.innerWidth)));
    if (space.width !== SCENE_WIDTH || space.height !== height) { space.width = SCENE_WIDTH; space.height = height; }
    // 흔들림을 끈 사람에게는 장면마다 한 컷만 보여 준다.
    const beat = beats.find((item) => t >= item.start && t < item.end) ?? beats[0]!;
    const at = pace * (steady ? Math.min(beat.start, handoff - 1200) + 1000 : Math.min(t, handoff - 1));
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
        caption.textContent = beat.line ? `${beat.who ?? '함선 AI'} · ${beat.line}` : '';
        caption.classList.toggle('on', Boolean(beat.line));
        hooks.onBeat?.(beat.id);
      }, beat.start),
    );
  }
  timers.push(window.setTimeout(finish, total));
}
