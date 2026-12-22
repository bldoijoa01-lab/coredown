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
  const space = document.createElement('div');
  space.className = 'intro-space';
  space.setAttribute('aria-hidden', 'true');
  space.innerHTML = '<i class="intro-stars"></i><i class="intro-planet"></i><div class="intro-ship"><i></i></div>';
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
  skip.focus();

  const timers: number[] = [];
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    timers.forEach((id) => clearTimeout(id));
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
