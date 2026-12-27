/** 스킬 창(듀랑고식): 왼쪽에서 분류를 고르면 오른쪽에 레벨별 칸이 있고, 아래에서 설명을 보고 배운다. */
import { isTouchDevice, touchWording } from '../input/touchControls';
import {
  ABILITIES, ABILITY, ABILITY_IDS, abilityWait, BOOK, CATS, CAT_IDS, CAT_TOP, ItemId, ROWS, catXpFor, forgetLeft, isLearned, leans, nodesOf, skillNode,
  type AbilityId, type CatId, type GameSimulation, type LearnBlock, type SkillNode,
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

/** 해금 칸의 그림(분류의 해금 순서대로). */
const ART: Record<CatId, readonly (ItemId | HudIconKind)[]> = {
  melee: [ItemId.Club, ItemId.BattleAxe, ItemId.IronSword, 'slam', ItemId.GreatSword, 'rush', ItemId.TwinBlades, ItemId.Halberd, 'whirl', 'star'],
  ranged: [ItemId.Bow, ItemId.Arrow, ItemId.Arrow, ItemId.Arrow, ItemId.Crossbow],
  defense: ['dash', 'hp', 'hp', 'parry', 'hp'],
  survival: ['hp', ItemId.SpikeTrapItem, ItemId.OutpostItem, ItemId.Meat, 'ride'],
  gather: [ItemId.StonePickaxe, ItemId.CopperOre, ItemId.ChestItem, ItemId.BlackIron, ItemId.FrostIron, ItemId.HeartStone],
  butcher: [ItemId.Hide, ItemId.DarkHide, ItemId.Claw, ItemId.NestCrystal, ItemId.BossHeart, ItemId.Meat],
  farm: [ItemId.Berry, ItemId.Berry, ItemId.Berry, ItemId.Berry, ItemId.Berry],
  smith: [ItemId.StonePickaxe, ItemId.VenomSac, ItemId.GuardianHeart, ItemId.BeastBlade, 'master'],
  process: [ItemId.Plank, ItemId.SharpStone, ItemId.SteelPlate, ItemId.BlackPlate],
  tailor: [ItemId.Hide, ItemId.Backpack, ItemId.IronArmor, ItemId.CoreArmor, ItemId.Hat, ItemId.Shoes, ItemId.Coat],
  build: [ItemId.StoneWrench, ItemId.IronWrench, ItemId.SpikeTrapItem, ItemId.StoneWallItem, ItemId.Wood, ItemId.CannonItem, ItemId.CoreKit, ItemId.StoneThrowerItem, ItemId.SteelWallItem, ItemId.SteamTurretItem, ItemId.OutpostItem, ItemId.TurretItem, ItemId.GreatWallItem],
  cook: [ItemId.Meat, ItemId.DriedMeat, ItemId.Meat, ItemId.Meat, ItemId.Meat],
};

type Tab = CatId | 'able';
export interface SkillActions { act(act: 'learn' | 'cancel' | 'forget', node: string): void; ability(act: 'add' | 'reset', id?: AbilityId): void; chooseJob(): void; beforeOpen(): void }

export class SkillPanel {
  private readonly root = document.createElement('section');
  private world: unknown = null;
  private sig = '';
  private at: string | null = null;
  private tab: Tab | null = null;
  private asking = false;

  constructor(parent: HTMLElement, private readonly on: SkillActions) {
    this.root.className = 'job-panel skill-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '스킬');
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
    if (this.world !== sim.world) { this.world = sim.world; this.at = null; this.tab = null; this.close(); }
    if (!this.isOpen) return;
    if (!sim.nights) { this.close(); return; }
    const book = sim.bookOf(), now = sim.wallNow();
    const sig = JSON.stringify([book, CAT_IDS.map((id) => Math.floor(sim.catXp(id))), sim.playerLevel(), sim.jobOf(), this.at, this.tab, this.asking, forgetLeft(book, now), sim.abilitiesOf(), sim.abilityPoints(), abilityWait(sim.abilitiesOf(), now) > 0]);
    if (sig !== this.sig) { this.sig = sig; this.draw(sim, now); }
    for (const t of this.root.querySelectorAll<HTMLElement>('[data-end]')) {
      const text = spanText(Number(t.dataset.end) - now);
      if (t.textContent !== text) t.textContent = text;
    }
    const first = book.queue[0], full = first ? skillNode(first[0])!.minutes * 60_000 : 1;
    this.root.querySelector<HTMLElement>('.skill-cell.now')?.style.setProperty('--done', `${first ? Math.round(Math.max(0, 1 - (first[1] - now) / full) * 100) : 0}%`);
  }

  private go(tab: Tab): void {
    this.tab = tab; this.at = null; this.asking = false;
  }

  private draw(sim: GameSimulation, now: number): void {
    const book = sim.bookOf(), job = sim.jobOf(), tab = (this.tab ??= job ?? 'melee');
    const same = this.root.querySelector<HTMLElement>('.skill-view')?.dataset.tab === tab;
    const scroll = same ? this.root.querySelector('.skill-view')!.scrollTop : 0, side = this.root.querySelector('.skill-tabs')?.scrollTop ?? 0;
    const focus = this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const box = el('div', 'job-box'), top = el('header'), close = button('skill-close', '×', () => this.close()), queue = el('small');
    close.setAttribute('aria-label', '닫기');
    const first = book.queue[0];
    if (first) {
      const left = el('i');
      left.dataset.end = String(first[1]);
      queue.append(`연구 중: ${skillNode(first[0])!.name} `, left, book.queue.length > 1 ? ` · 다음 ${book.queue.length - 1}개` : '');
    }
    top.append(el('h2', '', '스킬'), el('b', 'skill-points', `남은 스킬 포인트 ${sim.skillPoints()}`), queue, close);
    const main = el('div', 'skill-main'), tabs = el('nav', 'skill-tabs'), view = el('div', 'skill-view');
    view.dataset.tab = tab;
    for (const id of CAT_IDS) {
      const level = sim.catLevel(id), from = catXpFor(level), next = catXpFor(level + 1), bar = el('div', 'skill-xp'), fill = el('i');
      const can = nodesOf(id).some((x) => !sim.bookBlock(x.id));
      const b = button(`${id === tab ? 'on' : ''}${job === id ? ' mine' : ''}${can ? ' can' : ''}`, '', () => { this.go(id); this.update(sim); });
      fill.style.width = `${level >= CAT_TOP ? 100 : Math.floor(((sim.catXp(id) - from) / (next - from)) * 100)}%`;
      bar.append(fill);
      b.append(el('span', '', `${CATS[id].icon} ${CATS[id].name}`), el('b', '', String(level)), bar);
      b.title = CATS[id].how;
      b.dataset.key = id;
      b.setAttribute('aria-pressed', String(id === tab));
      tabs.append(b);
    }
    const free = sim.abilityPoints(), able = button(tab === 'able' ? 'on' : '', '', () => { this.go('able'); this.update(sim); });
    able.append(el('span', '', '💪 능력치'), el('b', '', free ? `+${free}` : ''));
    able.title = '플레이어 레벨이 오를 때 받는 점수를 나눠 찍어요';
    able.dataset.key = 'able';
    able.setAttribute('aria-pressed', String(tab === 'able'));
    tabs.append(able);
    if (tab === 'able') view.append(this.abilities(sim));
    else view.append(el('p', 'skill-how', `${CATS[tab].name} 레벨은 이렇게 올라요: ${CATS[tab].how}`), ...this.rows(sim, tab));
    main.append(tabs, view);
    box.append(top, main, tab === 'able' ? this.abilityFoot(sim, now) : this.foot(sim, tab, now));
    this.root.replaceChildren(box);
    view.scrollTop = scroll;
    tabs.scrollTop = side;
    if (!same && tab !== 'able') tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    if (focus) this.root.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** 레벨마다 한 줄: 왼쪽 네모가 해금, 오른쪽 동그라미가 강화. */
  private rows(sim: GameSimulation, cat: CatId): HTMLElement[] {
    const nodes = nodesOf(cat), unlocks = nodes.filter((x) => x.kind === 'unlock'), level = sim.catLevel(cat);
    return [1, ...ROWS].flatMap((at) => {
      const unlock = unlocks.find((x) => x.level === at), step = nodes.find((x) => x.kind !== 'unlock' && x.level === at);
      if (!unlock && !step) return [];
      const row = el('div', `skill-row${level >= at ? ' reach' : ''}`);
      row.append(el('b', '', String(at)), unlock ? this.cell(sim, unlock, ART[cat][unlocks.indexOf(unlock)]!) : el('span'), el('i', unlock && step ? 'skill-link' : ''), step ? this.cell(sim, step) : el('span'));
      return [row];
    });
  }

  private cell(sim: GameSimulation, x: SkillNode, art?: ItemId | HudIconKind): HTMLElement {
    const book = sim.bookOf(), open = x.cost === 0 || isLearned(book, x.id), queued = book.queue.findIndex(([n]) => n === x.id);
    const state = open ? 'open' : queued === 0 ? 'now' : queued > 0 ? 'wait' : sim.bookBlock(x.id) ? '' : 'can';
    const cell = button(`skill-cell ${x.kind === 'unlock' ? '' : 'step'} ${state}${this.at === x.id ? ' on' : ''}`, '', () => { this.at = x.id; this.asking = false; this.update(sim); });
    const icon = el('i'), text = el('span'), under = el('small');
    if (art === undefined) icon.textContent = `${x.step}`;
    else {
      const img = el('img');
      img.src = typeof art === 'number' ? getItemIconUrl(art) : getHudIconUrl(art);
      img.alt = '';
      img.draggable = false;
      icon.append(img);
    }
    text.append(x.kind === 'unlock' ? x.name : x.name.replace(/ \d+$/, ''));
    if (queued === 0) { const left = el('i'); left.dataset.end = String(book.queue[0]![1]); under.append(left); }
    else under.textContent = open ? (x.cost ? '배움' : '누구나') : queued > 0 ? `${queued + 1}번째` : x.soon ? '곧 열려요' : `${x.cost}점`;
    text.append(under);
    cell.append(icon, text);
    cell.dataset.key = x.id;
    cell.setAttribute('aria-label', `${x.level} ${x.name} ${under.textContent}`);
    cell.setAttribute('aria-pressed', String(this.at === x.id));
    return cell;
  }

  /** 아래: 고른 칸의 설명과 필요한 것, ‘배우기’. */
  private foot(sim: GameSimulation, cat: CatId, now: number): HTMLElement {
    const foot = el('footer'), line = el('div', 'skill-line'), text = el('div'), x = this.at === null ? undefined : skillNode(this.at);
    const word = (t: string): string => (isTouchDevice() ? touchWording(t) : t);
    if (!x) {
      const level = sim.catLevel(cat), title = el('b', '', `${CATS[cat].name} ${level}`);
      if (level < CAT_TOP) title.append(el('small', '', `다음 레벨까지 ${Math.ceil(catXpFor(level + 1) - sim.catXp(cat))}`));
      text.append(title, el('span', '', sim.skillReady() ? '빛나는 칸을 눌러 배워요.' : `스킬 포인트는 플레이어 레벨이 오를 때마다 ${BOOK.POINTS}점을 받아요.`));
      line.append(text);
      if (!sim.jobOf()) line.append(button('go', '직업 고르기', () => { this.close(); this.on.chooseJob(); }));
    } else {
      const book = sim.bookOf(), queued = book.queue.find(([n]) => n === x.id), open = x.cost === 0 || isLearned(book, x.id), block = sim.bookBlock(x.id);
      const title = el('b', '', x.name);
      if (!open && !queued && !x.soon) title.append(el('small', '', `${CATS[x.cat].name} ${x.level} · ${x.cost}점 · ${(book.gift ?? 0) >= x.cost || !x.minutes ? '바로 열려요' : `연구 ${spanText(x.minutes * 60_000)}`}`));
      text.append(title, el('span', '', word(x.desc)));
      line.append(text);
      if (queued) line.append(button('', '연구 취소', () => this.on.act('cancel', x.id)));
      else if (open && x.cost) {
        const left = forgetLeft(book, now), held = leans(book, x.id);
        const drop = button(this.asking ? 'sure' : '', this.asking ? '정말 지우기' : `지우기 (오늘 ${left}번)`, () => {
          if (this.asking) this.on.act('forget', x.id);
          this.asking = !this.asking;
          this.update(sim);
        });
        drop.disabled = held || !left;
        drop.dataset.key = 'drop';
        if (held) text.append(el('span', 'why', '뒤의 칸을 먼저 지워야 해요'));
        line.append(drop);
      } else if (open) line.append(el('em', 'done', '누구나 해요'));
      else {
        const prev = skillNode(x.prev);
        const why: Record<LearnBlock, string> = {
          done: '', soon: '아직 만드는 중이에요', level: `${CATS[x.cat].name} 레벨 ${x.level}이 필요해요 (지금 ${sim.catLevel(x.cat)})`, order: `앞의 ‘${prev?.name ?? ''}’을(를) 먼저 배워요`,
          points: `스킬 포인트 ${x.cost}점이 필요해요 (남은 ${sim.skillPoints()})`, full: `연구는 ${BOOK.QUEUE}개까지 줄 세워요`,
        };
        if (block) text.append(el('span', 'why', why[block]));
        const learn = button('go', '배우기', () => this.on.act('learn', x.id));
        learn.disabled = !!block;
        learn.dataset.key = 'go';
        line.append(learn);
      }
    }
    foot.append(line);
    return foot;
  }

  /** 여섯 능력치: 이름, 지금 덤, 찍은 칸, 하나 넣기. */
  private abilities(sim: GameSimulation): HTMLElement {
    const list = el('div', 'able-list'), free = sim.abilityPoints();
    for (const id of ABILITY_IDS) {
      const spec = ABILITIES[id], n = sim.ability(id), row = el('div', 'able-row'), name = el('div', 'able-name'), bar = el('div', 'skill-xp'), fill = el('i');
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
    const foot = el('footer'), line = el('div', 'skill-line'), text = el('div'), under = el('div', 'able-under');
    const mine = sim.abilitiesOf(), free = sim.abilityPoints(), wait = abilityWait(mine, now);
    text.append(el('b', '', `남은 점수 ${free}`), el('span', '', `플레이어 레벨 ${sim.playerLevel()}. 레벨이 오를 때마다 ${ABILITY.PER_LEVEL}점을 받아요. 바로 적용돼요.`));
    line.append(text);
    if (wait) { const later = el('small', '', '다시 찍기까지 '), left = el('i'); left.dataset.end = String(now + wait); later.append(left); under.append(later); }
    else if (Object.values(mine?.points ?? {}).some(Boolean)) under.append(button(this.asking ? 'sure' : '', this.asking ? '정말 모두 돌려받기 (하루 한 번)' : '다시 찍기', () => {
      if (this.asking) this.on.ability('reset');
      this.asking = !this.asking;
      this.update(sim);
    }));
    line.append(under);
    foot.append(line);
    return foot;
  }
}
