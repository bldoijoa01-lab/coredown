/** 스탯 트리 창: 네 줄기에서 칸을 골라 찍고, 연구가 끝나기까지 남은 시간을 본다. */
import { isTouchDevice, touchWording } from '../input/touchControls';
import {
  COOK, STATS, STAT_IDS, STAT_TOP, TREE, TREE_BANDS, TREE_TABLE, isOpen, resetWait, statXpFor, unlocked, type GameSimulation, type PickBlock, type TreeNode,
} from '../../core';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });
const button = (className: string, text: string, onclick: () => void): HTMLButtonElement => Object.assign(el('button', className, text), { type: 'button' as const, onclick });

/** 남은 시간을 두 단위까지 적는다. */
export function spanText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}시간${m ? ` ${m}분` : ''}` : m ? `${m}분${m < 10 && s % 60 ? ` ${s % 60}초` : ''}` : `${s}초`;
}

export interface TreeActions { act(act: 'pick' | 'cancel' | 'reset' | 'fill', node?: number): void; chooseJob(): void; beforeOpen(): void }

export class TreePanel {
  private readonly root = document.createElement('section');
  private world: unknown = null;
  private sig = '';
  private at: number | null = null;
  private asking = false;

  constructor(parent: HTMLElement, private readonly on: TreeActions) {
    this.root.className = 'job-panel tree-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '스탯 트리');
    parent.append(this.root);
  }

  public get isOpen(): boolean { return !this.root.hidden; }
  public close(): void { this.root.hidden = true; }
  public open(sim: GameSimulation): void {
    this.on.beforeOpen();
    this.sig = '';
    this.asking = false;
    this.root.hidden = false;
    this.update(sim);
  }

  public update(sim: GameSimulation): void {
    if (this.world !== sim.world) { this.world = sim.world; this.at = null; this.close(); }
    if (!this.isOpen) return;
    if (!sim.nights) { this.close(); return; }
    const tree = sim.treeOf(), now = sim.wallNow();
    const sig = JSON.stringify([tree, STAT_IDS.map((id) => Math.floor(sim.statXp(id))), sim.jobOf(), sim.cookLevel(), this.at, this.asking, resetWait(tree, now) > 0]);
    if (sig !== this.sig) { this.sig = sig; this.draw(sim, now); }
    for (const t of this.root.querySelectorAll<HTMLElement>('[data-end]')) {
      const text = spanText(Number(t.dataset.end) - now);
      if (t.textContent !== text) t.textContent = text;
    }
  }

  private draw(sim: GameSimulation, now: number): void {
    const tree = sim.treeOf(), job = sim.jobOf(), points = sim.treePoints();
    const held = this.root.querySelector('.tree-list'), scroll = held?.scrollTop ?? 0, focus = this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const box = el('div', 'job-box'), top = el('header'), close = button('tree-close', '×', () => this.close());
    close.setAttribute('aria-label', '닫기');
    top.append(el('h2', '', '스탯'), el('b', 'tree-points', `포인트 ${points}`), el('small', '', `${COOK.icon} 요리 숙련 ${sim.cookLevel()}단계`), close);
    box.append(top);
    if (tree.keep) {
      const note = el('div', 'tree-note');
      note.append(el('span', '', '전에 열린 것은 첫 칸을 찍기 전까지 그대로예요. 받은 포인트로 찍는 칸은 기다리지 않아요.'), button('', '지금처럼 채우기', () => this.on.act('fill')));
      box.append(note);
    }
    const list = el('div', 'tree-list');
    for (const id of STAT_IDS) {
      const level = sim.statLevel(id), from = statXpFor(level), next = statXpFor(level + 1), column = el('div', `tree-stat${job === id ? ' mine' : ''}`), head = el('div', 'tree-head'), bar = el('div', 'tree-xp'), fill = el('i');
      fill.style.width = `${level >= STAT_TOP ? 100 : Math.floor(((sim.statXp(id) - from) / (next - from)) * 100)}%`;
      bar.append(fill);
      head.append(el('b', '', `${STATS[id].icon} ${STATS[id].name}`), el('b', 'level', String(level)), bar);
      head.title = STATS[id].how;
      column.append(head);
      for (let band = 0; band < TREE_BANDS.length; band++) {
        const nodes = TREE_TABLE.filter((x) => x.stat === id && x.band === band), row = el('div', 'tree-band'), dots = el('div', 'tree-dots');
        row.classList.toggle('lit', isOpen(tree, nodes[3]!.n));
        dots.append(...nodes.slice(0, 3).map((x) => this.cell(sim, x)));
        row.append(el('small', '', String(nodes[3]!.level)), dots, this.cell(sim, nodes[3]!));
        column.append(row);
      }
      list.append(column);
    }
    box.append(list, this.foot(sim, now));
    this.root.replaceChildren(box);
    list.scrollTop = scroll;
    if (focus) this.root.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }

  private cell(sim: GameSimulation, x: TreeNode): HTMLElement {
    const tree = sim.treeOf(), open = isOpen(tree, x.n), queued = tree.queue.findIndex(([n]) => n === x.n);
    const was = !open && x.big && !!tree.keep && unlocked(tree, x.stat, x.level);
    const state = open ? 'open' : was ? 'was' : queued === 0 ? 'now' : queued > 0 ? 'wait' : sim.treeBlock(x.n) ? '' : 'can';
    const cell = button(`tree-node ${x.big ? 'big' : 'dot'} ${state}${this.at === x.n ? ' on' : ''}`, x.big ? x.name : '', () => { this.at = x.n; this.asking = false; this.update(sim); });
    cell.dataset.key = String(x.n);
    cell.setAttribute('aria-label', `${STATS[x.stat].name} ${x.level} ${x.name}${open ? ' 열림' : queued >= 0 ? ' 연구 중' : ''}`);
    cell.setAttribute('aria-pressed', String(this.at === x.n));
    if (queued === 0 && x.big) { const left = el('em'); left.dataset.end = String(tree.queue[0]![1]); cell.append(left); }
    return cell;
  }

  /** 아래 한 줄: 고른 칸의 설명과 '찍기', 그 밑에 연구 줄과 '다시 찍기'. */
  private foot(sim: GameSimulation, now: number): HTMLElement {
    const foot = el('footer'), line = el('div', 'tree-line'), text = el('div'), tree = sim.treeOf(), x = this.at === null ? undefined : TREE_TABLE[this.at];
    const word = (t: string): string => (isTouchDevice() ? touchWording(t) : t);
    if (!x) text.append(el('b', '', '칸을 눌러 보세요'), el('span', '', '레벨이 오르면 포인트를 받아요. 빛나는 칸을 찍을 수 있어요.'));
    else {
      const queued = tree.queue.find(([n]) => n === x.n), open = isOpen(tree, x.n), title = el('b', '', x.name), block = sim.treeBlock(x.n);
      if (!open && !queued) title.append(el('small', '', `${x.cost}점 · ${(tree.gift ?? 0) >= x.cost || !x.minutes ? '바로 열려요' : `연구 ${spanText(x.minutes * 60_000)}`}`));
      text.append(title, el('span', '', word(x.desc)));
      if (queued) {
        const left = el('span', 'left'), time = el('i');
        time.dataset.end = String(queued[1]);
        left.append(time, ' 뒤에 열려요');
        text.append(left);
        line.append(text, button('', '연구 취소', () => this.on.act('cancel', x.n)));
      } else if (open) line.append(text, el('em', 'done', '열렸어요'));
      else {
        const why: Record<PickBlock, string> = { done: '', level: `${STATS[x.stat].name} ${x.level} 필요`, order: '앞의 큰 칸부터', small: `작은 칸 ${TREE.NEED_SMALL}개 먼저`, points: '포인트 부족', full: `연구는 ${TREE.QUEUE}개까지` };
        const go = button('go', block ? why[block] : '찍기', () => this.on.act('pick', x.n));
        go.disabled = !!block;
        go.dataset.key = 'go';
        line.append(text, go);
      }
    }
    if (!line.childElementCount) line.append(text);
    const under = el('div', 'tree-under'), first = tree.queue[0];
    if (first) {
      const left = el('i'), now1 = el('span', '', `연구 중 · ${TREE_TABLE[first[0]]!.name} `);
      left.dataset.end = String(first[1]);
      now1.append(left, ...(tree.queue.length > 1 ? [` · 다음 ${tree.queue.slice(1).map(([n]) => TREE_TABLE[n]!.name).join(', ')}`] : []));
      under.append(now1);
    } else under.append(el('span', '', '연구는 게임을 꺼 둬도 흘러요.'));
    if (!sim.jobOf()) under.append(button('', '직업 고르기', () => { this.close(); this.on.chooseJob(); }));
    const wait = resetWait(tree, now), used = tree.queue.length > 0 || tree.open.some((bits, i) => (STAT_IDS[i] === sim.jobOf() ? bits >>> 12 : bits) !== 0);
    if (wait) { const later = el('small', '', '다시 찍기까지 '), left = el('i'); left.dataset.end = String(now + wait); later.append(left); under.append(later); }
    else if (used && !tree.keep) under.append(button(this.asking ? 'sure' : '', this.asking ? '정말 모두 돌려받기 (하루 한 번)' : '다시 찍기', () => {
      if (this.asking) this.on.act('reset');
      this.asking = !this.asking;
      this.update(sim);
    }));
    foot.append(line, under);
    return foot;
  }
}
