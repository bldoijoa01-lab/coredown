/** 스탯 트리 창: 왼쪽에서 스탯을 고르면 뿌리에서 가지가 뻗은 트리가 보인다. 칸을 골라 찍고 남은 연구 시간을 본다. */
import { isTouchDevice, touchWording } from '../input/touchControls';
import {
  ABILITIES, ABILITY, ABILITY_IDS, abilityWait, COOK, ItemId, SMALLS, STATS, STAT_IDS, STAT_TOP, TREE, TREE_TABLE, isOpen, ownPicks, treeNode, resetWait, statXpFor, stepsOf, unlocked, type AbilityId, type GameSimulation, type PickBlock, type StatId, type TreeNode,
} from '../../core';
import { getHudIconUrl, getItemIconUrl, type HudIconKind } from './pixelUiSprites';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });
const button = (className: string, text: string, onclick: () => void): HTMLButtonElement => Object.assign(el('button', className, text), { type: 'button' as const, onclick });

/** 남은 시간을 두 단위까지 적는다. */
export function spanText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}시간${m ? ` ${m}분` : ''}` : m ? `${m}분${m < 10 && s % 60 ? ` ${s % 60}초` : ''}` : `${s}초`;
}

/** 칸의 그림: 작은 칸 세 갈래, 그다음 큰 칸 열둘. */
const ART: Record<StatId, readonly (ItemId | HudIconKind)[]> = {
  combat: [ItemId.Club, 'hp', 'dash', ItemId.BattleAxe, ItemId.RocketBoots, ItemId.IronSword, 'slam', ItemId.GreatSword, 'rush', ItemId.TwinBlades, 'parry', ItemId.Halberd, 'whirl', ItemId.Crossbow, 'star'],
  craft: [ItemId.SharpStone, ItemId.SteelPlate, ItemId.SwiftGloves, ItemId.Plank, ItemId.Backpack, ItemId.IronArmor, ItemId.VenomSac, ItemId.CoreArmor, ItemId.GuardianHeart, ItemId.Hat, ItemId.Shoes, ItemId.BlackPlate, ItemId.Coat, ItemId.BeastBlade, 'master'],
  build: [ItemId.StoneWrench, ItemId.Stone, ItemId.WorkbenchItem, ItemId.IronWrench, ItemId.SpikeTrapItem, ItemId.StoneWallItem, ItemId.Wood, ItemId.CannonItem, ItemId.CoreKit, ItemId.StoneThrowerItem, ItemId.SteelWallItem, ItemId.SteamTurretItem, ItemId.OutpostItem, ItemId.TurretItem, ItemId.GreatWallItem],
  gather: [ItemId.StonePickaxe, ItemId.Berry, ItemId.CopperOre, ItemId.Hide, ItemId.IronOre, ItemId.Claw, ItemId.NestCrystal, ItemId.BossHeart, ItemId.ChestItem, ItemId.DarkHide, ItemId.BlackIron, ItemId.Meat, ItemId.FrostIron, 'ride', ItemId.HeartStone],
};
/** 트리 그림판의 크기와 칸의 한가운데 자리. 줄기는 물결치며 오른쪽으로 자란다. */
const BOARD = { W: 1358, H: 236 } as const;
const trunk = (band: number): number => 106 + (band < 0 ? 0 : band % 2 ? 24 : -24);
export function nodeSpot(band: number, slot: number): readonly [number, number] {
  const x = 78 + band * 107;
  if (slot === 3) return [x + 51, trunk(band)];
  return [x + (slot === 1 ? 4 : -3), slot === 0 ? 30 : slot === 2 ? 188 : Math.round((trunk(band - 1) + trunk(band)) / 2)];
}
const ROOT = [22, trunk(-1)] as const;

export interface TreeActions { act(act: 'pick' | 'cancel' | 'reset' | 'fill', node?: number): void; ability(act: 'add' | 'reset', id?: AbilityId): void; chooseJob(): void; beforeOpen(): void }

export class TreePanel {
  private readonly root = document.createElement('section');
  private world: unknown = null;
  private sig = '';
  private at: number | null = null;
  private stat: StatId | 'able' | null = null;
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
    if (this.world !== sim.world) { this.world = sim.world; this.at = null; this.stat = null; this.close(); }
    if (!this.isOpen) return;
    if (!sim.nights) { this.close(); return; }
    const tree = sim.treeOf(), now = sim.wallNow();
    const sig = JSON.stringify([tree, STAT_IDS.map((id) => Math.floor(sim.statXp(id))), sim.jobOf(), sim.cookLevel(), this.at, this.stat, this.asking, resetWait(tree, now) > 0, sim.abilitiesOf(), sim.abilityPoints(), abilityWait(sim.abilitiesOf(), now) > 0]);
    if (sig !== this.sig) { this.sig = sig; this.draw(sim, now); }
    for (const t of this.root.querySelectorAll<HTMLElement>('[data-end]')) {
      const text = spanText(Number(t.dataset.end) - now);
      if (t.textContent !== text) t.textContent = text;
    }
    const first = tree.queue[0], full = first ? treeNode(first[0])!.minutes * 60_000 : 1;
    this.root.querySelector<HTMLElement>('.tree-node.now')?.style.setProperty('--done', `${first ? Math.round(Math.max(0, 1 - (first[1] - now) / full) * 100) : 0}%`);
  }

  private draw(sim: GameSimulation, now: number): void {
    const tree = sim.treeOf(), job = sim.jobOf(), points = sim.treePoints();
    const scroll = this.root.querySelector('.tree-view')?.scrollLeft ?? 0, focus = this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const box = el('div', 'job-box'), top = el('header'), close = button('tree-close', '×', () => this.close());
    close.setAttribute('aria-label', '닫기');
    top.append(el('h2', '', '스탯'), el('b', 'tree-points', `포인트 ${points}`), el('small', '', `${COOK.icon} 요리 숙련 ${sim.cookLevel()}단계`), close);
    box.append(top);
    if (tree.keep) {
      const note = el('div', 'tree-note');
      note.append(el('span', '', '전에 열린 것은 첫 칸을 찍기 전까지 그대로예요. 받은 포인트로 찍는 칸은 기다리지 않아요.'), button('', '지금처럼 채우기', () => this.on.act('fill')));
      box.append(note);
    }
    const stat = (this.stat ??= job ?? 'combat'), list = el('div', 'tree-main'), tabs = el('nav', 'tree-tabs'), view = el('div', 'tree-view');
    for (const id of STAT_IDS) {
      const level = sim.statLevel(id), from = statXpFor(level), next = statXpFor(level + 1), bar = el('div', 'tree-xp'), fill = el('i');
      const tab = button(`${id === stat ? 'on' : ''}${job === id ? ' mine' : ''}`, '', () => { this.stat = id; this.at = null; this.asking = false; this.update(sim); });
      fill.style.width = `${level >= STAT_TOP ? 100 : Math.floor(((sim.statXp(id) - from) / (next - from)) * 100)}%`;
      bar.append(fill);
      tab.append(el('span', '', `${STATS[id].icon} ${STATS[id].name}`), el('b', '', String(level)), bar);
      tab.classList.toggle('busy', tree.queue.some(([n]) => treeNode(n)!.stat === id));
      tab.title = STATS[id].how;
      tab.dataset.key = id;
      tab.setAttribute('aria-pressed', String(id === stat));
      tabs.append(tab);
    }
    const free = sim.abilityPoints(), able = button(stat === 'able' ? 'on' : '', '', () => { this.stat = 'able'; this.at = null; this.asking = false; this.update(sim); });
    able.append(el('span', '', '💪 능력치'), el('b', '', free ? `+${free}` : ''));
    able.title = '플레이어 레벨이 오를 때 받는 점수를 나눠 찍어요';
    able.dataset.key = 'able';
    able.setAttribute('aria-pressed', String(stat === 'able'));
    tabs.append(able);
    view.append(stat === 'able' ? this.abilities(sim) : this.board(sim, stat));
    list.append(tabs, view);
    box.append(list, stat === 'able' ? this.abilityFoot(sim, now) : this.foot(sim, now));
    this.root.replaceChildren(box);
    view.scrollLeft = scroll;
    if (focus) this.root.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** 여섯 능력치: 이름, 지금 덤, 찍은 칸, 하나 넣기. */
  private abilities(sim: GameSimulation): HTMLElement {
    const list = el('div', 'able-list'), free = sim.abilityPoints();
    for (const id of ABILITY_IDS) {
      const spec = ABILITIES[id], n = sim.ability(id), row = el('div', 'able-row'), name = el('div', 'able-name'), bar = el('div', 'tree-xp'), fill = el('i');
      fill.style.width = `${(n / ABILITY.TOP) * 100}%`;
      bar.append(fill);
      name.append(el('span', '', `${spec.icon} ${spec.name}`), el('b', '', `${n}/${ABILITY.TOP}`), bar);
      const add = button('able-add', '+', () => this.on.ability('add', id));
      add.disabled = !free || n >= ABILITY.TOP;
      add.dataset.key = `able-${id}`;
      add.setAttribute('aria-label', `${spec.name} 올리기`);
      row.append(name, el('span', 'able-gain', n ? spec.gains(n) : `1점마다 ${spec.gains(1)}`), add);
      list.append(row);
    }
    return list;
  }

  private abilityFoot(sim: GameSimulation, now: number): HTMLElement {
    const foot = el('footer'), line = el('div', 'tree-line'), text = el('div'), under = el('div', 'tree-under');
    const mine = sim.abilitiesOf(), free = sim.abilityPoints(), wait = abilityWait(mine, now);
    text.append(el('b', '', `남은 점수 ${free}`), el('span', '', `플레이어 레벨 ${sim.playerLevel()}. 레벨이 오를 때마다 ${ABILITY.PER_LEVEL}점을 받아요. 바로 적용돼요.`));
    line.append(text);
    if (wait) { const later = el('small', '', '다시 찍기까지 '), left = el('i'); left.dataset.end = String(now + wait); later.append(left); under.append(later); }
    else if (Object.values(mine?.points ?? {}).some(Boolean)) under.append(button(this.asking ? 'sure' : '', this.asking ? '정말 모두 돌려받기 (하루 한 번)' : '다시 찍기', () => {
      if (this.asking) this.on.ability('reset');
      this.asking = !this.asking;
      this.update(sim);
    }));
    foot.append(line, under);
    return foot;
  }

  /** 뿌리에서 가지가 갈라졌다가 큰 칸에서 다시 모이는 트리. */
  private board(sim: GameSimulation, stat: StatId): HTMLElement {
    const board = el('div', 'tree-board'), tree = sim.treeOf(), nodes = TREE_TABLE.filter((x) => x.stat === stat), root = el('div', 'tree-root', STATS[stat].icon);
    const paths: Record<'far' | 'can' | 'busy' | 'lit', string[]> = { far: [], can: [], busy: [], lit: [] };
    const branch = ([x, y]: readonly [number, number], [tx, ty]: readonly [number, number], to: TreeNode, from?: TreeNode): void => {
      const has = (n: TreeNode | undefined): boolean => !n || isOpen(tree, n.n), queued = tree.queue.some(([n]) => n === to.n), bend = Math.round((tx - x) * 0.55);
      const kind = has(from) && has(to) ? 'lit' : has(from) && queued ? 'busy' : has(from) && !sim.treeBlock(to.n) ? 'can' : 'far';
      paths[kind].push(`M${x} ${y}C${x + bend} ${y} ${tx - bend} ${ty} ${tx} ${ty}`);
    };
    for (const x of nodes) {
      const here = nodeSpot(x.band, x.slot);
      if (x.big) for (const small of nodes.filter((o) => o.band === x.band && !o.big)) branch(nodeSpot(small.band, small.slot), here, x, small);
      else { const from = nodes.find((o) => o.big && o.band === x.band - 1); branch(from ? nodeSpot(from.band, 3) : ROOT, here, x, from); }
    }
    root.style.left = `${ROOT[0]}px`; root.style.top = `${ROOT[1]}px`;
    board.innerHTML = `<svg width="${BOARD.W}" height="${BOARD.H}" viewBox="0 0 ${BOARD.W} ${BOARD.H}" aria-hidden="true">${Object.entries(paths).map(([kind, d]) => `<path class="under" d="${d.join('')}"/><path class="${kind}" d="${d.join('')}"/>`).join('')}</svg>`;
    board.append(root, ...nodes.map((x) => this.cell(sim, x)));
    return board;
  }

  private cell(sim: GameSimulation, x: TreeNode): HTMLElement {
    const tree = sim.treeOf(), open = isOpen(tree, x.n), queued = tree.queue.findIndex(([n]) => n === x.n);
    const was = !open && x.big && !!tree.keep && unlocked(tree, x.stat, x.level);
    const state = open ? 'open' : was ? 'was' : queued === 0 ? 'now' : queued > 0 ? 'wait' : sim.treeBlock(x.n) ? '' : 'can';
    const cell = button(`tree-node ${x.big ? `big${x.band % 2 ? '' : ' up'}` : 'dot'} ${state}${this.at === x.n ? ' on' : ''}`, '', () => { this.at = x.n; this.asking = false; this.update(sim); });
    const plate = el('i', 'plate'), img = el('img'), art = ART[x.stat][x.big ? 3 + x.band : x.slot]!, [left, top] = nodeSpot(x.band, x.slot);
    img.src = typeof art === 'number' ? getItemIconUrl(art) : getHudIconUrl(art);
    img.alt = '';
    img.draggable = false;
    plate.append(img);
    cell.append(plate);
    cell.style.left = `${left}px`; cell.style.top = `${top}px`;
    cell.dataset.key = String(x.n);
    cell.title = x.name;
    cell.setAttribute('aria-label', `${STATS[x.stat].name} ${x.level} ${x.name}${open ? ' 열림' : queued >= 0 ? ' 연구 중' : ''}`);
    cell.setAttribute('aria-pressed', String(this.at === x.n));
    if (queued === 0) { const time = el('em'); time.dataset.end = String(tree.queue[0]![1]); cell.append(time); }
    else if (queued > 0) cell.append(el('em', '', `${queued + 1}번째`));
    else if (x.big) cell.append(el('span', '', x.name));
    if (x.big && !open && !was) cell.append(el('b', '', String(x.level)));
    return cell;
  }

  /** 아래 한 줄: 고른 칸의 설명과 '찍기', 그 밑에 연구 줄과 '다시 찍기'. */
  private foot(sim: GameSimulation, now: number): HTMLElement {
    const foot = el('footer'), line = el('div', 'tree-line'), text = el('div'), tree = sim.treeOf(), x = this.at === null ? undefined : treeNode(this.at);
    const word = (t: string): string => (isTouchDevice() ? touchWording(t) : t);
    if (!x) {
      const id = this.stat && this.stat !== 'able' ? this.stat : 'combat', level = sim.statLevel(id), title = el('b', '', `${STATS[id].name} ${level}`);
      if (level < STAT_TOP) title.append(el('small', '', `다음 레벨까지 ${Math.ceil(statXpFor(level + 1) - sim.statXp(id))}`));
      text.append(title, el('span', '', `${STATS[id].how}. ${sim.treeReady() ? '빛나는 칸을 눌러 찍어요.' : '레벨이 오르면 포인트를 받아요.'}`));
    }
    else {
      const queued = tree.queue.find(([n]) => n === x.n), open = isOpen(tree, x.n), title = el('b', '', x.name), block = sim.treeBlock(x.n);
      if (!open && !queued) title.append(el('small', '', `${x.big ? `${STATS[x.stat].name} ${x.level} · ` : ''}${x.cost}점 · ${(tree.gift ?? 0) >= x.cost || !x.minutes ? '바로 열려요' : `연구 ${spanText(x.minutes * 60_000)}`}`));
      text.append(title, el('span', '', word(x.desc)));
      if (!x.big && !tree.keep) {
        const steps = stepsOf(tree, x.stat, x.slot);
        if (steps > (open ? 1 : 0)) text.append(el('span', 'sum', `지금 ${steps}칸: ${SMALLS[x.stat][x.slot]![1](steps).replace(/\. .*/, '')}`));
      } else if (x.big && tree.keep && !open && unlocked(tree, x.stat, x.level)) text.append(el('span', 'sum', '지금은 전처럼 쓸 수 있어요'));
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
      const left = el('i'), now1 = el('span', '', `연구 중 · ${treeNode(first[0])!.name} `);
      left.dataset.end = String(first[1]);
      now1.append(left, ...(tree.queue.length > 1 ? [` · 다음 ${tree.queue.slice(1).map(([n]) => treeNode(n)!.name).join(', ')}`] : []));
      under.append(now1);
    } else under.append(el('span', '', '연구는 게임을 꺼 둬도 흘러요.'));
    if (!sim.jobOf()) under.append(button('', '직업 고르기', () => { this.close(); this.on.chooseJob(); }));
    const wait = resetWait(tree, now), used = tree.queue.length > 0 || ownPicks(tree, sim.jobOf());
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
