export type IntroBeatId = 'alarm' | 'fall' | 'impact' | 'wake' | 'goal';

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

/** 시작 컷신의 5비트 타임라인(약 13초). 순수 데이터라 테스트할 수 있다. */
export function buildIntroTimeline(info: IntroInfo): IntroBeat[] {
  return [
    { id: 'alarm', start: 0, end: 2000, line: '주 추진기 이상. 궤도 이탈.' },
    { id: 'fall', start: 2000, end: 5000, line: '비상 착륙을 시도합니다.' },
    { id: 'impact', start: 5000, end: 7000, line: '' },
    { id: 'wake', start: 7000, end: 10000, line: '' },
    {
      id: 'goal',
      start: 10000,
      end: 13000,
      line: `잔해 신호 ${info.wreckDirection}. 구리 광맥 ${info.copperDirection}. 나무와 돌부터 모으세요.`,
    },
  ];
}

export const INTRO_TOTAL_MS = 13000;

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
  scene: HTMLElement,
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
  const fx = document.createElement('div');
  fx.className = 'intro-fx';
  fx.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('p');
  caption.className = 'intro-line';
  caption.setAttribute('aria-live', 'polite');
  const skip = document.createElement('button');
  skip.className = 'btn intro-skip';
  skip.textContent = '건너뛰기 (Space)';
  card.append(scene, fx, caption, skip);
  root.append(card);
  // 메인 화면과 같은 밝기를 한 번 계산해 둬야 첫 비트가 부드럽게 어두워진다.
  void scene.offsetWidth;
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
