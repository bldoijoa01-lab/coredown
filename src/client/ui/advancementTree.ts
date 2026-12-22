import { isTouchDevice } from '../input/touchControls';
import { ADVANCEMENTS, advancementFlag, type Advancement } from '../../core';
import { getItemIconUrl } from './pixelUiSprites';

const STEP_X = 92, STEP_Y = 86, BOX = 46;
const SVG = 'http://www.w3.org/2000/svg';

/** 마인크래프트식 도전과제 나무와, 달성 순간 뜨는 알림. */
export class AdvancementTree {
  private readonly panel = document.createElement('div');
  private readonly body = document.createElement('div');
  private readonly detail = document.createElement('p');
  private readonly tabs = document.createElement('div');
  private tab = ADVANCEMENTS[0]!.tab;
  private flags: ReadonlySet<string> = new Set();
  private readonly count = document.createElement('span');
  private readonly popup = document.createElement('div');
  private readonly queue: { title: string; name: string; icon: string }[] = [];
  private popupLeft = 0;
  private seen: Set<string> | null = null;
  private world: unknown = null;
  private sig = '';

  constructor(root: HTMLElement) {
    this.panel.className = 'panel adv-panel';
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', '월드 도전과제');
    this.panel.hidden = true;
    const header = document.createElement('div');
    header.className = 'panel-header';
    const title = document.createElement('span'); title.textContent = '월드 도전과제';
    const close = document.createElement('button'); close.className = 'btn'; close.textContent = 'X';
    close.setAttribute('aria-label', '닫기');
    close.onclick = () => this.close();
    header.append(title, this.count, close);
    this.body.className = 'adv-scroll';
    this.tabs.className = 'adv-tabs';
    for (const name of new Set(ADVANCEMENTS.map((a) => a.tab))) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.tab = name;
      button.onclick = () => { this.tab = name; this.detail.textContent = ''; this.render(this.flags); };
      this.tabs.append(button);
    }
    this.detail.className = 'adv-detail';
    this.panel.append(header, this.tabs, this.body, this.detail);
    this.popup.className = 'adv-popup';
    this.popup.setAttribute('role', 'status');
    this.popup.hidden = true;
    root.append(this.panel, this.popup);
  }

  public get isOpen(): boolean { return !this.panel.hidden; }
  public open(): void { this.panel.hidden = false; this.render(this.flags); }
  public close(): void { this.panel.hidden = true; }

  /** 새로 생긴 달성 기록을 알리고, 열려 있으면 나무를 다시 그린다. */
  public update(world: unknown, flags: ReadonlySet<string>): void {
    if (world !== this.world) { this.world = world; this.seen = null; this.queue.length = 0; this.popupLeft = 0; this.popup.hidden = true; this.sig = ''; }
    this.flags = flags;
    const done = ADVANCEMENTS.filter((a) => flags.has(advancementFlag(a.id)));
    // 이미 저장돼 있던 기록은 다시 알리지 않는다.
    this.seen ??= new Set(done.map((a) => a.id));
    const fresh = done.filter((a) => !this.seen!.has(a.id));
    for (const a of fresh) this.seen.add(a.id);
    const shown = fresh.filter((a) => a.id !== 'start');
    if (shown.length > 2) this.queue.push({ title: '도전 과제 달성!', name: `${shown.length}개를 한 번에${isTouchDevice() ? '' : ' · L로 확인'}`, icon: getItemIconUrl(shown[0]!.icon) });
    else for (const a of shown) this.queue.push({ title: '도전 과제 달성!', name: a.name, icon: getItemIconUrl(a.icon) });
    if (!this.panel.hidden) this.render(flags);
  }

  public tick(dt: number): void {
    if (this.popupLeft > 0) {
      this.popupLeft -= dt;
      if (this.popupLeft <= 0) this.popup.hidden = true;
      return;
    }
    const next = this.queue.shift();
    if (!next) return;
    const icon = document.createElement('img'); icon.src = next.icon; icon.alt = '';
    const text = document.createElement('div');
    const title = document.createElement('b'); title.textContent = next.title;
    const name = document.createElement('span'); name.textContent = next.name;
    text.append(title, name);
    this.popup.replaceChildren(icon, text);
    this.popup.hidden = false;
    this.popupLeft = 3.5;
  }

  private render(flags: ReadonlySet<string>): void {
    const has = (id: string | null): boolean => id === null || flags.has(advancementFlag(id));
    const sig = this.tab + ADVANCEMENTS.map((a) => (has(a.id) ? 1 : 0)).join('');
    if (sig === this.sig) return;
    this.sig = sig;
    this.count.textContent = `${ADVANCEMENTS.filter((a) => has(a.id)).length} / ${ADVANCEMENTS.length}`;
    for (const button of this.tabs.querySelectorAll('button')) {
      const list = ADVANCEMENTS.filter((a) => a.tab === button.dataset.tab);
      button.textContent = `${button.dataset.tab} ${list.filter((a) => has(a.id)).length}/${list.length}`;
      button.classList.toggle('active', button.dataset.tab === this.tab);
    }
    const nodes = ADVANCEMENTS.filter((a) => a.tab === this.tab);
    const width = (Math.max(...nodes.map((a) => a.col)) + 1) * STEP_X;
    const height = (Math.max(...nodes.map((a) => a.row)) + 1) * STEP_Y;
    const canvas = document.createElement('div');
    canvas.className = 'adv-canvas';
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const lines = document.createElementNS(SVG, 'svg');
    lines.setAttribute('width', String(width));
    lines.setAttribute('height', String(height));
    const at = (a: Advancement) => ({ x: a.col * STEP_X + STEP_X / 2, y: a.row * STEP_Y + BOX / 2 + 4 });
    for (const a of nodes) {
      const parent = ADVANCEMENTS.find((p) => p.id === a.parent);
      if (!parent) continue;
      const from = at(parent), to = at(a), mid = from.x + STEP_X / 2;
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', from.y === to.y ? `M${from.x} ${from.y}H${to.x}` : `M${from.x} ${from.y}H${mid}V${to.y}H${to.x}`);
      path.setAttribute('class', has(a.id) ? 'done' : '');
      lines.append(path);
    }
    canvas.append(lines);
    for (const a of nodes) {
      const state = has(a.id) ? 'done' : has(a.parent) ? 'next' : 'locked';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `adv-node ${state}${a.id === 'escape' ? ' goal' : ''}`;
      button.style.left = `${a.col * STEP_X}px`;
      button.style.top = `${a.row * STEP_Y}px`;
      button.style.width = `${STEP_X}px`;
      const frame = document.createElement('i');
      const icon = document.createElement('img'); icon.src = getItemIconUrl(a.icon); icon.alt = '';
      frame.append(icon);
      const name = document.createElement('span'); name.textContent = a.name;
      button.append(frame, name);
      const explain = () => { this.detail.textContent = `${a.name} — ${a.desc}${has(a.id) ? ' (달성)' : ''}`; };
      button.onmouseenter = explain;
      button.onfocus = explain;
      button.onclick = explain;
      canvas.append(button);
    }
    this.body.replaceChildren(canvas);
    if (!this.detail.textContent) this.detail.textContent = '노란 테두리가 지금 노릴 수 있는 과제예요. 눌러서 방법을 확인하세요.';
  }
}
