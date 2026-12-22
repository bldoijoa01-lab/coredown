import { nextTip, type Tip, type TipState } from './tips';

const SHOW_SEC = 14;
const GAP_SEC = 12;
const KEY = 'coredown.tips';

/** 팁 한 장. 본 팁은 이 브라우저에 남겨 다시 띄우지 않는다. */
export class TipCard {
  private readonly root = document.createElement('aside');
  private readonly seen = new Set<string>();
  private tip: Tip | null = null;
  private left = 0;
  private wait = 6;

  constructor(parent: HTMLElement, private readonly onRead: (entry: string) => void) {
    this.root.className = 'tip-card';
    this.root.setAttribute('role', 'status');
    this.root.hidden = true;
    parent.append(this.root);
    try {
      for (const id of JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]) this.seen.add(id);
    } catch { /* 읽지 못하면 이번 접속에만 기억한다. */ }
  }

  /** busy면 가려 두고 시간을 세지 않는다. */
  public update(dt: number, state: TipState, busy: boolean): void {
    this.root.hidden = busy || !this.tip;
    if (busy) return;
    if (this.tip) {
      if ((this.left -= dt) <= 0) this.dismiss();
      return;
    }
    if ((this.wait -= dt) > 0) return;
    const tip = nextTip(state, this.seen);
    if (tip) this.show(tip);
  }

  private show(tip: Tip): void {
    this.tip = tip;
    this.left = SHOW_SEC;
    this.seen.add(tip.id);
    try { localStorage.setItem(KEY, JSON.stringify([...this.seen])); } catch { /* 저장 공간이 없으면 넘어간다. */ }
    const title = document.createElement('b');
    title.textContent = `도담의 팁 · ${tip.title}`;
    const text = document.createElement('p');
    text.textContent = tip.text;
    const button = (label: string, run: () => void): HTMLButtonElement => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'hud-control';
      el.textContent = label;
      el.onclick = run;
      return el;
    };
    this.root.replaceChildren(title, text,
      button('안내서 보기', () => { this.onRead(tip.entry); this.dismiss(); }),
      button('알겠어', () => this.dismiss()));
    this.root.hidden = false;
  }

  private dismiss(): void {
    // 이미 여러 재료를 가진 월드에서 팁이 연달아 쏟아지지 않게 한다.
    this.wait = this.tip?.id.startsWith('material:') ? GAP_SEC * 4 : GAP_SEC;
    this.tip = null;
    this.root.hidden = true;
  }
}
