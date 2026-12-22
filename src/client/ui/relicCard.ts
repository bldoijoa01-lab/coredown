import { ITEM_REGISTRY, RELICS, relicFoundFlag, type Relic } from '../../core';
import { getItemIconUrl } from './pixelUiSprites';

const SHOW_SEC = 5;

/** 팀이 전설 장비를 처음 찾은 순간 모두에게 보여 주는 화면. */
export class RelicCard {
  private readonly root = document.createElement('section');
  private readonly queue: Relic[] = [];
  private known: Set<string> | null = null;
  private world: unknown = null;
  private left = 0;

  constructor(parent: HTMLElement, private readonly onFound: () => void) {
    this.root.className = 'relic-card';
    this.root.setAttribute('role', 'status');
    this.root.hidden = true;
    parent.append(this.root);
  }

  public update(dt: number, world: unknown, flags: ReadonlySet<string>, busy: boolean): void {
    const found = RELICS.filter((r) => flags.has(relicFoundFlag(r.id)));
    if (this.world !== world || !this.known) {
      // 들어오기 전에 찾은 것은 다시 알리지 않는다.
      this.world = world;
      this.known = new Set(found.map((r) => String(r.id)));
      this.queue.length = 0;
      this.left = 0;
      this.root.hidden = true;
      return;
    }
    for (const relic of found) {
      if (this.known.has(String(relic.id))) continue;
      this.known.add(String(relic.id));
      this.queue.push(relic);
    }
    // 창을 보는 동안은 가려 두고 시간을 세지 않는다.
    this.root.hidden = busy || this.left <= 0;
    if (busy) return;
    if (this.left > 0 && (this.left -= dt) > 0) return;
    const next = this.queue.shift();
    this.root.hidden = !next;
    if (next) this.show(next, found.length);
  }

  private show(relic: Relic, count: number): void {
    this.left = SHOW_SEC;
    const el = (tag: string, text: string): HTMLElement => Object.assign(document.createElement(tag), { textContent: text });
    const icon = document.createElement('img');
    icon.src = getItemIconUrl(relic.id);
    icon.alt = '';
    this.root.replaceChildren(el('small', `전설 장비 발견 · ${count}/${RELICS.length}`), icon, el('b', ITEM_REGISTRY[relic.id].displayName), el('p', relic.effect));
    this.root.style.animation = 'none';
    void this.root.offsetWidth;
    this.root.style.animation = '';
    this.onFound();
  }
}
