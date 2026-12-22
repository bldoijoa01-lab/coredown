import { SIGNAL_DIRECTIONS, type SignalDirection } from '../../core/simulation/antenna';

/** 안테나를 우클릭하면 뜨는 방향 선택 창. */
export class AntennaPanel {
  private readonly root = document.createElement('div');

  constructor(parent: HTMLElement, pick: (direction: SignalDirection) => void, close: () => void) {
    this.root.className = 'panel antenna-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '신호 방향 선택');
    const title = document.createElement('div');
    title.className = 'antenna-title';
    title.textContent = '어느 쪽 신호를 찾을까?';
    this.root.append(title);
    const button = (label: string, className: string, onClick: () => void): void => {
      const el = document.createElement('button');
      el.className = `btn ${className}`;
      el.textContent = label;
      el.addEventListener('click', onClick);
      this.root.append(el);
    };
    for (const [id, dir] of Object.entries(SIGNAL_DIRECTIONS)) button(dir.label, `antenna-${id}`, () => pick(id as SignalDirection));
    button('닫기', 'antenna-close', close);
    parent.append(this.root);
  }

  public show(open: boolean): void {
    this.root.hidden = !open;
  }
}
