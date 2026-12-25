import { getHudIconUrl } from './pixelUiSprites';

/** 미니맵 왼쪽의 둥근 시계. 낮(또는 밤)이 얼마나 지났는지를 게이지로 보여 준다. */
const RADIUS = 27;
const ROUND = 2 * Math.PI * RADIUS;
const COLORS: Record<string, string> = { 새벽: '#ffb38a', 낮: '#ffd94a', 노을: '#ff9a4a', 밤: '#8fa8ff' };

/** 낮은 0.2부터 0.8까지, 밤은 나머지. 그 안에서 지난 몫(0~1). */
export function phaseProgress(timeOfDay: number): { night: boolean; done: number } {
  const night = timeOfDay < 0.2 || timeOfDay >= 0.8;
  const done = night ? ((timeOfDay + 0.2) % 1) / 0.4 : (timeOfDay - 0.2) / 0.6;
  return { night, done: Math.max(0, Math.min(1, done)) };
}

export class SkyClock {
  public readonly el = document.createElement('div');
  private readonly arc: SVGCircleElement;
  private readonly icon: HTMLImageElement;
  private readonly day: HTMLElement;
  private readonly label: HTMLElement;
  private last = '';

  public constructor() {
    this.el.className = 'sky-clock';
    this.el.setAttribute('role', 'img');
    this.el.innerHTML =
      `<div class="sky-dial"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="sky-track" cx="32" cy="32" r="${RADIUS}"/>` +
      `<circle class="sky-arc" cx="32" cy="32" r="${RADIUS}" transform="rotate(-90 32 32)"/><circle class="sky-ticks" cx="32" cy="32" r="${RADIUS}"/></svg>` +
      `<img class="hud-px-icon" alt="" /><b></b></div><span></span>`;
    this.arc = this.el.querySelector('.sky-arc')!;
    this.icon = this.el.querySelector('img')!;
    this.day = this.el.querySelector('b')!;
    this.label = this.el.querySelector('span')!;
  }

  public update(timeOfDay: number, day: number, phase: string, weather: string): void {
    const { night, done } = phaseProgress(timeOfDay);
    const step = Math.round(done * 200);
    const sig = `${step}|${day}|${phase}|${weather}`;
    if (sig === this.last) return;
    this.last = sig;
    this.arc.style.stroke = COLORS[phase] ?? '#ffd94a';
    this.arc.style.strokeDasharray = `${(step / 200) * ROUND} ${ROUND}`;
    this.icon.src = getHudIconUrl(night ? 'moon' : 'sun');
    this.day.textContent = `${day}일`;
    this.label.textContent = `${phase} · ${weather}`;
    this.el.setAttribute('aria-label', `${day}일차 ${phase}, ${weather}`);
  }
}
