import { loreFlag } from '../../core';
import { isTouchDevice } from '../input/touchControls';
import { CHAPTERS, findEntry, searchEntries, type Entry, type Line } from './handbookData';
import { getItemIconUrl } from './pixelUiSprites';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
};

/** 『개척자 안내서』. 왼쪽 목차, 오른쪽 본문. 가방 칸을 쓰지 않고 누구나 갖는다. */
export class Handbook {
  private readonly panel = el('div', 'handbook');
  private readonly search = el('input', 'hb-search');
  private readonly list = el('nav', 'hb-list');
  private readonly page = el('article', 'hb-page');
  private current = 'start';
  private flags: ReadonlySet<string> = new Set();
  private readerName = '';

  constructor(root: HTMLElement) {
    this.panel.hidden = true;
    const book = el('div', 'panel hb-book');
    book.setAttribute('role', 'dialog');
    book.setAttribute('aria-label', '개척자 안내서');
    const header = el('div', 'panel-header');
    const close = el('button', 'btn', 'X');
    close.type = 'button';
    close.setAttribute('aria-label', '닫기');
    close.onclick = () => this.close();
    this.search.type = 'search';
    this.search.placeholder = '찾기 (예: 크리스탈, 포탑)';
    this.search.setAttribute('aria-label', '안내서 검색');
    this.search.oninput = () => this.renderList();
    header.append(el('span', '', '개척자 안내서'), this.search, close);
    const body = el('div', 'hb-body');
    body.append(this.list, this.page);
    book.append(header, body);
    this.panel.append(book);
    root.append(this.panel);
  }

  public get isOpen(): boolean { return !this.panel.hidden; }

  public open(flags: ReadonlySet<string>, readerName: string, entryId?: string): void {
    this.flags = flags;
    this.readerName = readerName;
    if (entryId && findEntry(entryId)) this.current = entryId;
    this.search.value = '';
    this.panel.hidden = false;
    this.renderList();
    this.renderPage();
    this.list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    // 폰에서는 화면 키보드가 바로 뜨지 않게 검색창에 초점을 두지 않는다.
    if (!isTouchDevice()) this.page.focus();
  }

  public close(): void {
    this.panel.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
  }

  private show(id: string): void {
    this.current = id;
    this.renderList();
    this.renderPage();
    this.page.scrollTop = 0;
  }

  private renderList(): void {
    const found = searchEntries(this.search.value);
    const nodes: HTMLElement[] = [];
    for (const chapter of CHAPTERS) {
      const entries = found.filter((e) => e.chapter === chapter);
      if (!entries.length) continue;
      nodes.push(el('h4', '', chapter));
      for (const entry of entries) {
        const button = el('button', entry.id === this.current ? 'active' : '');
        button.type = 'button';
        if (entry.icon !== undefined) button.append(this.icon(entry));
        button.append(entry.title);
        button.onclick = () => this.show(entry.id);
        nodes.push(button);
      }
    }
    if (!nodes.length) nodes.push(el('p', 'muted', '찾는 항목이 없어요.'));
    this.list.replaceChildren(...nodes);
  }

  private icon(entry: Entry): HTMLImageElement {
    const img = el('img');
    img.src = getItemIconUrl(entry.icon!);
    img.alt = '';
    return img;
  }

  private line(line: Line): HTMLElement {
    const p = el('p');
    for (const segment of line) {
      if (typeof segment === 'string') { p.append(segment); continue; }
      const link = el('button', 'hb-link', segment.text);
      link.type = 'button';
      link.onclick = () => this.show(segment.to);
      p.append(link);
    }
    return p;
  }

  private renderPage(): void {
    const entry = findEntry(this.current);
    if (!entry) return;
    this.page.tabIndex = -1;
    const title = el('h3');
    if (entry.icon !== undefined) title.append(this.icon(entry));
    title.append(entry.title);
    const nodes: HTMLElement[] = [title];
    const section = (name: string, lines: readonly Line[]): void => {
      if (lines.length) nodes.push(el('h5', '', name), ...lines.map((l) => this.line(l)));
    };
    section('무엇인가', entry.what);
    section('어디서 얻나', entry.from);
    section('어디에 쓰나', entry.uses);
    section('팁', entry.tips);
    if (entry.legend) {
      const open = this.flags.has(loreFlag(entry.legend.lore));
      const name = entry.legend.lore === 'page-13' && open ? ` — ${this.readerName}` : '';
      nodes.push(el('h5', '', '전해지는 이야기'),
        el('p', open ? 'hb-legend' : 'hb-legend locked', open ? `${entry.legend.text}${name}` : '??? 직접 겪으면 열려요.'));
    }
    this.page.replaceChildren(...nodes);
  }
}
