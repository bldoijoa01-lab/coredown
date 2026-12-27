import { keyLabel } from '../input/touchControls';
import { BREAK_SEC } from '../three/cabinTear';
import { CABIN_THINGS } from '../../core/world/cabin';
import { Cinema, isOld, type Shot } from '../three/cinema';
import { personShot } from '../three/portrait';
import { createPlanet, drawIntroScene, SCENE_WIDTH } from './introScene';

export type IntroBeatId = 'cruise' | 'alarm' | 'fall' | 'break' | 'impact' | 'wake' | 'goal';

export interface IntroBeat {
  id: IntroBeatId;
  /** 시작·끝 시각(ms) */
  start: number;
  end: number;
  /** 대사. 없으면 빈 문자열 */
  line: string;
  /** 말하는 이. 없으면 함선 AI, 빈 문자열이면 지문이다. */
  who?: string;
  /** 앞 장면이 이어지는 동안 대사만 바뀐다. */
  more?: boolean;
  /** 이 대사부터 화면을 채우는 장면. 없으면 게임 화면(또는 어둠)이다. */
  shot?: Shot;
  /** TV 뉴스의 자막. 있으면 뉴스 화면으로 보인다. */
  news?: string;
}

/** 실종된 첫 개척단의 녹음. 지직거리는 다른 목소리로 들린다. */
const LAST_RADIO = '마지막 교신', ANCHOR = '뉴스 앵커';

/** 밖에서 본 불시착 6비트 타임라인(약 14초). 구조선 객실을 거치지 않고 함선에서 시작하는 사람이 본다. 순수 데이터라 테스트할 수 있다. */
export function buildIntroTimeline(): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 2800, line: '착륙까지 3분 남았습니다.' },
    { id: 'alarm', start: 2800, end: 4800, line: '모든 전원이 꺼집니다.' },
    { id: 'fall', start: 4800, end: 7600, line: '안 돼, 또 꺼졌어! 꽉 잡아!', who: '관제사 도담' },
    { id: 'impact', start: 7600, end: 9000, line: '' },
    { id: 'wake', start: 9000, end: 11000, line: '들려? 대답해!', who: '관제사 도담' },
    { id: 'goal', start: 11000, end: 14000, line: '' },
  ];
}

/**
 * 구조선에서 눈을 뜨기까지(약 45초). 첫 개척단이 떠나고 사라지던 날의 흑백 뉴스와 마지막으로 잡힌 영상을 떠올리고,
 * 컬러로 바뀐 오늘의 뉴스가 그들을 찾으러 떠나는 배를 비춘다. 그 배 안에서 눈을 뜬다.
 */
export function buildBoarding(): IntroBeat[] {
  return [
    { id: 'cruise', start: 600, end: 4000, line: '그날의 뉴스를, 아직도 기억한다.', who: '' },
    { id: 'cruise', start: 4000, end: 10000, line: '속보입니다. 첫 개척단 다섯 명이, 방금 새로운 별로 떠났습니다.', who: ANCHOR, shot: 'pad', news: '첫 개척단 다섯 명, 새로운 별로 출발' },
    { id: 'cruise', more: true, start: 10000, end: 13800, line: '모두가 손을 흔들었다. 나도 그랬다.', who: '', shot: 'climb', news: '발사 성공 · 모든 장치 정상' },
    { id: 'alarm', start: 13800, end: 20000, line: '개척단과의 교신이 끊겼습니다. 마지막으로 잡힌, 목소리입니다.', who: ANCHOR, shot: 'space', news: '첫 개척단 다섯 명 전원 교신 두절' },
    { id: 'alarm', more: true, start: 20000, end: 26000, line: '치직…… 밤마다…… 온다……', who: LAST_RADIO, shot: 'tape' },
    { id: 'goal', start: 26000, end: 33000, line: '실종 백 일째인 오늘. 첫 개척단을 찾아 나설 구조선이, 같은 별로 떠납니다.', who: ANCHOR, shot: 'depart', news: '구조선 출발 · 첫 개척단을 찾으러 간다' },
    { id: 'goal', more: true, start: 33000, end: 39200, line: '구조대는, 다섯 명을 모두 데리고 돌아오겠다고 말했습니다.', who: ANCHOR, shot: 'crew', news: '구조대 “다섯 명 모두, 함께 돌아오겠다”' },
    { id: 'goal', more: true, start: 39200, end: 43200, line: '그 배에, 나도 타고 있었다.', who: '', shot: 'rescue' },
    { id: 'wake', start: 43200, end: 45800, line: '' },
  ];
}

/** 직업을 고른 뒤 구조선 안에서 겪는 추락(약 28초). 타고 있는 객실이 느린 화면으로 뜯겨 나가다가, 부딪히면 바로 게임 화면이다. */
export function buildCabinFall(): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 4400, line: '좋아, 그게 네 일이야. 이제 내려간다. 꽉 잡아.', who: '관제사 도담' },
    { id: 'alarm', start: 4400, end: 8200, line: '……잠깐, 지상에서 신호가 올라와. 전원이 왜 꺼져?!', who: '관제사 도담' },
    { id: 'alarm', more: true, start: 8200, end: 11000, line: '조종간이 안 들어! 다들 벽 잡아!', who: '조종사 나래' },
    { id: 'fall', start: 11000, end: 14400, line: '첫 개척단도 이렇게……! 배가 쪼개진다, 엎드려!', who: '관제사 도담' },
    { id: 'fall', more: true, start: 14400, end: 16800, line: '내 손 잡아! 놓지 마!', who: '옆자리 하린' },
    { id: 'break', start: 16800, end: 18300, line: '' },
    { id: 'break', more: true, start: 18300, end: 16800 + BREAK_SEC * 1000, line: '그리고, 아무 소리도 들리지 않았다.', who: '' },
    { id: 'impact', start: 16800 + BREAK_SEC * 1000, end: 24600, line: '' },
    { id: 'wake', start: 24600, end: 27800, line: '치직…… 들려? 제발, 대답해.', who: '관제사 도담' },
  ];
}

/** 회상 뉴스에 나올 모양을 하나 미리 만든다. 다 만들었으면 false. 로딩 화면이 떠 있을 때 부른다. */
export function warmBoarding(): boolean {
  return Cinema.warm(buildBoarding().flatMap((beat) => beat.shot ? [beat.shot] : []));
}

/** 다 배운 뒤 밤새 걸어 본대에 닿는다(약 15초). 캄캄한 채 걷고, 아침에 눈앞이 열린다. `base`면 동료의 기지가 이미 켜져 있다. */
export function buildHike(base: boolean): IntroBeat[] {
  return [
    { id: 'cruise', start: 0, end: 4400, line: '연기가 오르는 쪽으로, 밤새 걸었다.', who: '' },
    { id: 'cruise', more: true, start: 4400, end: 9600, line: '몇 번이나 뒤를 돌아봤다. 발소리는, 내 것만이 아니었다.', who: '' },
    { id: 'wake', start: 9600, end: 14800, line: base ? '저 불빛 보여? 먼저 온 동료들 기지야. 이제 혼자가 아니야.' : '아침이야. 저기 보여? 네 구조선 본체야!', who: '관제사 도담' },
  ];
}

/** 밖에서 본 불시착, 객실 안에서 겪는 추락, 본대까지 걷기. */
export type IntroKind = 'board' | 'crash' | 'cabin' | 'walk' | 'walk-base';

export const INTRO_TOTAL_MS = 14000;

export interface IntroHooks {
  /** `more`면 앞 장면이 이어지는 중이다. */
  onBeat?: (id: IntroBeatId, more: boolean, shot?: IntroBeat['shot']) => void;
  /** 대사를 소리 내어 읽는다. `who`가 비면 나레이션이다. */
  onLine?: (text: string, who: string) => void;
  /** 장면이 시작될 때, 앞으로 할 말을 모두 알려 준다. */
  onScript?: (beats: readonly IntroBeat[]) => void;
  onFinish: () => void;
}

/** 컷신 그림은 이 비트에서 걷히고, 이후는 게임 화면이 이어받는다. */
const HANDOFF: IntroBeatId = 'impact';

const el = (tag: string, className: string, text = ''): HTMLElement => { const one = document.createElement(tag); one.className = className; one.textContent = text; return one; };
const faces = (className: string, people: readonly (readonly [shirt: string, hair: string, label: string])[]): HTMLElement => {
  const row = el('div', className);
  for (const [k, [shirt, hair, label]] of people.entries()) { const one = el('figure', ''); one.style.setProperty('--k', String(k)); one.append(personShot(shirt, hair, {}, 0.2, 80, 100), el('figcaption', '', label)); row.append(one); }
  return row;
};
const run = (text: string, className: string): HTMLElement => el('span', className, text.repeat(3));
/** 뉴스 화면의 틀: 속보 표시, 큰 자막, 흐르는 줄, 교신이 끊긴 다섯 사람과 그들을 찾으러 가는 구조대. */
function newsFrame(headline: HTMLElement): HTMLElement {
  const frame = el('div', 'news'), bar = el('div', 'news-bar'), ticker = el('div', 'news-ticker');
  ticker.append(run('첫 개척단 다섯 명, 인류가 가 보지 않은 별로 · 도착 신호를 기다리는 관제소 · 가족들 “무사히 돌아오길” · ', 'then'), run('첫 개척단 실종 100일 · 구조선, 같은 별로 출발 · 관제소 “마지막 교신이 올라온 곳부터 찾는다” · 가족들 “꼭 데려와 주세요” · ', 'now'));
  bar.append(el('i', '', '속보'), headline);
  frame.append(el('span', 'news-live', '● 생방송'), el('span', 'news-name', '우주 뉴스'), el('span', 'news-day', '실종 100일째'),
    faces('news-crew', [['#c25b4a', '#3a2a26'], ['#4a7f9c', '#e2b04e'], ['#c9a24a', '#2c2b38'], ['#5c8a5a', '#b9bfc9'], ['#8a6aa8', '#c4492f']].map(([shirt, hair]) => [shirt!, hair!, '연락 두절'] as const)),
    faces('news-crew team', CABIN_THINGS.flatMap((one) => one.person ? [[one.person.shirt, one.person.hair, one.name.split(' ').at(-1)!] as const] : [])), bar, ticker);
  return frame;
}
/** 첫 개척단의 카메라에 찍히던 정보. */
function tapeFrame(clock: HTMLElement): HTMLElement {
  const frame = el('div', 'film-tape'), rec = el('span', 'rec', 'REC');
  frame.append(rec, el('span', 'cam', '첫 개척단 · 5번 카메라'), clock, el('span', 'end', '신호 없음'));
  return frame;
}
/** 영상이 끊기는 때(초). */
const TAPE_CUT = 4.85;
/** 지직거리는 화면. 가끔 굵은 줄이 훑고 지나간다. */
function drawSnow(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d')!, image = g.createImageData(canvas.width, canvas.height), band = (performance.now() / 9) % (canvas.height * 1.6);
  for (let k = 0; k < image.data.length; k += 4) { const y = Math.floor(k / 4 / canvas.width), v = Math.random() ** 2 * (Math.abs(y - band) < 7 ? 190 : 96); image.data[k] = v * 0.86; image.data[k + 1] = v; image.data[k + 2] = v * 0.95; image.data[k + 3] = 255; }
  g.putImageData(image, 0, 0);
}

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
  const beats = kind === 'crash' ? buildIntroTimeline() : kind === 'cabin' ? buildCabinFall() : kind === 'board' ? buildBoarding() : buildHike(kind === 'walk-base'), total = beats[beats.length - 1]!.end;
  const drawn = kind === 'crash', handoff = drawn ? beats.find((beat) => beat.id === HANDOFF)!.start : 0;
  hooks.onScript?.(beats.filter((beat) => beat.line));
  const card = document.createElement('section');
  card.className = 'intro-cut';
  if (steady) card.classList.add('steady');
  // 게임 화면 위에서 눈을 감았다 뜬다.
  if (!drawn) card.classList.add('inside', ...(kind === 'cabin' ? ['cut'] : ['dark']), ...(kind === 'board' ? ['board'] : []));
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', kind === 'crash' ? '불시착 컷신' : kind === 'cabin' ? '객실이 떨어지는 장면' : kind === 'board' ? '구조선에서 눈을 뜨는 장면' : '본대를 찾아가는 장면');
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
  const shots = beats.flatMap((beat) => beat.shot ? [beat.shot] : []), film = shots.length ? Cinema.open() : null;
  let shot: IntroBeat['shot'], shotAt = 0;
  const screen = document.createElement('div'), headline = document.createElement('b'), snow = document.createElement('canvas'), clock = el('span', 'clock');
  if (film) {
    screen.className = 'intro-film'; screen.setAttribute('aria-hidden', 'true');
    snow.className = 'film-snow'; snow.width = 160; snow.height = 90;
    screen.append(film.canvas, ...(kind === 'board' ? [snow, newsFrame(headline), tapeFrame(clock)] : []));
  }
  card.append(...(drawn ? [space] : []), fx, ...(film ? [screen] : []), caption, skip);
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
  const roll = () => {
    frame = requestAnimationFrame(roll);
    // 모양은 장면이 나오기 전에 하나씩 만들어 두어 화면이 멈칫하지 않는다.
    if (!shot) { Cinema.warm(shots); return; }
    const t = (performance.now() - shotAt) / 1000, tape = shot === 'tape', cut = tape && t > TAPE_CUT;
    if (!cut) film!.draw(shot, t, screen.clientWidth || window.innerWidth, screen.clientHeight || window.innerHeight, steady);
    screen.classList.toggle('cut', cut);
    if (tape) clock.textContent = `03:13:${String(26 + Math.floor(Math.min(t, TAPE_CUT))).padStart(2, '0')}`;
    // 낡은 화면에는 늘 잡음이 끼고, 영상이 잡히거나 끊기는 순간에는 화면을 덮는다.
    const burst = steady ? 0 : tape ? Math.max(1 - t / 0.5, t > TAPE_CUT - 0.35 ? 1 - Math.max(0, t - TAPE_CUT) / 0.45 : 0) : shot === 'depart' || shot === 'pad' ? 1 - t / 0.45 : 0;
    const noise = Math.max(burst, isOld(shot) ? 0.2 : tape ? 0.14 : 0);
    snow.style.opacity = noise.toFixed(2);
    if (noise > 0) drawSnow(snow);
  };
  if (film) frame = requestAnimationFrame(roll);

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
    window.setTimeout(() => { card.remove(); film?.dispose(); }, 900);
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
        caption.classList.toggle('tale', beat.who === '');
        caption.classList.toggle('lost', beat.who === LAST_RADIO);
        if (beat.line) hooks.onLine?.(beat.line, beat.who ?? '함선 AI');
        caption.textContent = beat.line ? `${!beat.who && beat.who !== undefined || beat.who === LAST_RADIO ? '' : `${beat.who ?? '함선 AI'} · `}${beat.line}` : '';
        caption.classList.toggle('on', Boolean(beat.line));
        if (film) { shotAt = beat.shot === shot ? shotAt : performance.now(); shot = beat.shot; card.dataset.shot = shot ?? ''; card.classList.toggle('old', isOld(shot)); }
        if (beat.news) { headline.textContent = beat.news; }
        card.classList.toggle('on-air', !!film && !!beat.news);
        hooks.onBeat?.(beat.id, !!beat.more, beat.shot);
      }, beat.start),
    );
  }
  timers.push(window.setTimeout(finish, total));
}
