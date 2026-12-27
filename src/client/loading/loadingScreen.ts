import { PileView, type Scene } from './pile';
import { creep, LOADING_TIPS } from './progress';

export interface LoadingCard {
  readonly scene: Scene;
  /** 어디로 가는지. 비우면 게임 이름만 나온다. */
  readonly title?: string;
  readonly step: string;
  /** 있으면 '취소' 단추가 나온다. */
  readonly onCancel?: () => void;
}

const steady = matchMedia('(prefers-reduced-motion: reduce)');

/** 첫 접속과 월드·방에 들어갈 때 함께 쓰는 로딩 화면. 틀과 모양은 `index.html`에 있어 파일을 받기 전부터 보인다. */
export class LoadingScreen {
  private readonly view = new PileView();
  private readonly title: HTMLElement;
  private readonly step: HTMLElement;
  private readonly tip: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly percent: HTMLElement;
  private readonly cancel: HTMLButtonElement;
  private onCancel: (() => void) | undefined;
  private goal = 0;
  private shown = 0;
  private frame = 0;
  private last = 0;
  private turn = 0.6;
  private tipAt = 0;
  private closing = 0;
  private open = true;

  constructor(private readonly root: HTMLElement) {
    const find = <T extends HTMLElement>(name: string): T => root.querySelector<T>(`.load-${name}`)!;
    this.title = find('title'); this.step = find('step'); this.tip = find('tip'); this.bar = find('bar'); this.percent = find('percent'); this.cancel = find('cancel');
    find('art').append(this.view.canvas);
    this.cancel.addEventListener('click', () => this.onCancel?.());
    this.show({ scene: 'ship', step: '게임 파일을 받는 중' });
  }

  public get visible(): boolean { return this.open; }

  /** 새로 띄운다. 이미 떠 있으면 하던 진행은 두고 말과 그림만 바꾼다. */
  public show(card: LoadingCard): void {
    clearTimeout(this.closing);
    if (!this.open || this.root.hidden || this.root.classList.contains('done')) { this.shown = this.goal = 0; this.tipAt = 0; }
    this.open = true;
    this.root.hidden = false; this.root.classList.remove('done');
    this.view.show(card.scene);
    this.title.textContent = card.title ?? ''; this.title.hidden = !card.title;
    this.step.textContent = card.step;
    this.onCancel = card.onCancel; this.cancel.hidden = !card.onCancel;
    if (!this.frame) { this.last = performance.now(); this.frame = requestAnimationFrame(this.tick); }
  }

  /** 얼마나 됐는지(0~1). 뒤로 가지 않는다. */
  public reach(goal: number, step?: string): void {
    this.goal = Math.max(this.goal, Math.min(1, goal));
    if (step) this.step.textContent = step;
  }

  /** 더는 그만둘 수 없는 단계. */
  public commit(): void { this.onCancel = undefined; this.cancel.hidden = true; }

  /** 화면에 한 번 그려질 때까지 기다린다. 이어서 오래 걸리는 일을 해도 로딩 화면이 먼저 보인다. */
  public painted(): Promise<void> {
    return new Promise((resolve) => { const late = setTimeout(resolve, 150); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(late); resolve(); })); });
  }

  /** 끝까지 채워 불이 켜진 모습을 잠깐 보인 뒤 걷는다. 걷히기 시작할 때 끝난다. */
  public finish(): Promise<void> {
    if (!this.open) return Promise.resolve();
    this.commit(); this.goal = 1;
    clearTimeout(this.closing);
    return new Promise((resolve) => { this.closing = window.setTimeout(() => { this.hide(); resolve(); }, 620); });
  }

  /** 실패했거나 그만뒀을 때 바로 걷는다. */
  public hide(): void {
    clearTimeout(this.closing);
    this.open = false;
    this.commit();
    this.root.classList.add('done');
    this.closing = window.setTimeout(() => { this.root.hidden = true; cancelAnimationFrame(this.frame); this.frame = 0; }, 400);
  }

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.shown = creep(this.shown, this.goal, dt);
    if (!steady.matches) this.turn += dt * 0.42;
    this.view.draw(this.turn, steady.matches ? 1 : this.shown);
    const whole = Math.floor(this.shown * 100);
    this.bar.style.setProperty('--load', `${whole}%`);
    this.bar.setAttribute('aria-valuenow', String(whole));
    this.percent.textContent = `${whole}%`;
    if (now > this.tipAt) { this.tipAt = now + 6000; this.tip.textContent = LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)]!; }
  };
}

export const loading = new LoadingScreen(document.getElementById('loading-screen')!);
