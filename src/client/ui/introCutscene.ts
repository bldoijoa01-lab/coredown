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
  /** 말하는 이. 없으면 함선 AI, 빈 문자열이면 지문이다. */
  who?: string;
}

/** 밖에서 본 불시착 6비트 타임라인(약 14초). 구조선 객실을 거치지 않고 함선에서 시작하는 사람이 본다. 순수 데이터라 테스트할 수 있다. */
export function buildIntroTimeline(): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 2800, line: '착륙 지점까지 3분. 드디어 도착이군.' },
    { id: 'alarm', start: 2800, end: 4800, line: '지상에서 강한 신호. 모든 전원이 꺼집니다.' },
    { id: 'fall', start: 4800, end: 7600, line: '안 돼, 첫 개척단 배도 이렇게 꺼졌는데! 꽉 잡아!', who: '관제사 도담' },
    { id: 'impact', start: 7600, end: 9000, line: '' },
    { id: 'wake', start: 9000, end: 11000, line: '들려? 제발 대답해!', who: '관제사 도담' },
    { id: 'goal', start: 11000, end: 14000, line: '' },
  ];
}

/** 직업을 고른 뒤 객실 안에서 겪는 추락(약 17초). 그림 없이 게임 화면이 그대로 흔들리고 꺼진다. */
export function buildCabinFall(): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 3200, line: '좋아, 그게 네 일이야. 이제 내려간다. 꽉 잡아.', who: '관제사 도담' },
    { id: 'alarm', start: 3200, end: 6200, line: '……잠깐, 지상에서 신호가 올라와. 전원이 왜 꺼져?!', who: '관제사 도담' },
    { id: 'fall', start: 6200, end: 9800, line: '첫 개척단도 이렇게……! 객실이 떨어져 나간다, 엎드려!', who: '관제사 도담' },
    { id: 'impact', start: 9800, end: 12000, line: '' },
    { id: 'wake', start: 12000, end: 15200, line: '치직…… 들려? 제발, 대답해.', who: '관제사 도담' },
    { id: 'goal', start: 15200, end: 17000, line: '' },
  ];
}

/** 다 배운 뒤 밤새 걸어 본대에 닿는다(약 9초). 캄캄한 채 걷고, 아침에 눈앞이 열린다. `base`면 동료의 기지가 이미 켜져 있다. */
export function buildHike(base: boolean): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 3600, line: '연기가 오르는 쪽으로, 밤새 걸었다.', who: '' },
    { id: 'wake', start: 3600, end: 8200, line: base ? '저 불빛 보여? 먼저 온 동료들 기지야. 이제 혼자가 아니야.' : '아침이야. 저기 보여? 네 구조선 본체야!', who: '관제사 도담' },
  ];
}

/** 밖에서 본 불시착, 객실 안에서 겪는 추락, 본대까지 걷기. */
export type IntroKind = 'crash' | 'cabin' | 'walk' | 'walk-base';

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
  steady: boolean,
  hooks: IntroHooks,
  kind: IntroKind = 'crash',
): void {
  const beats = kind === 'crash' ? buildIntroTimeline() : kind === 'cabin' ? buildCabinFall() : buildHike(kind === 'walk-base'), total = beats[beats.length - 1]!.end;
  const drawn = kind === 'crash', handoff = drawn ? beats.find((beat) => beat.id === HANDOFF)!.start : 0;
  const card = document.createElement('section');
  card.className = 'intro-cut';
  if (steady) card.classList.add('steady');
  // 게임 화면 위에서 눈을 감았다 뜬다.
  if (!drawn) card.classList.add('inside', ...(kind === 'cabin' ? [] : ['dark']));
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', kind === 'crash' ? '불시착 컷신' : kind === 'cabin' ? '객실이 떨어지는 장면' : '본대를 찾아가는 장면');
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
  card.append(...(drawn ? [space] : []), fx, caption, skip);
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
    const at = (steady ? Math.min(beat.start, handoff - 1200) + 1000 : Math.min(t, handoff - 1));
    if (ship.complete) drawIntroScene(painter, art, space.width, space.height, at, steady);
    frame = requestAnimationFrame(paint);
  };
  if (drawn) frame = requestAnimationFrame(paint);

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
        caption.textContent = beat.line ? `${beat.who === '' ? '' : `${beat.who ?? '함선 AI'} · `}${beat.line}` : '';
        caption.classList.toggle('on', Boolean(beat.line));
        hooks.onBeat?.(beat.id);
      }, beat.start),
    );
  }
  timers.push(window.setTimeout(finish, total));
}
