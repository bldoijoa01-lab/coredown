import {
  openedByCore,
  CORE_LEVELS,
  CORE_UPGRADE_COSTS,
  CORE_FORTIFY_COST,
  BUILD_FX,
  ItemId,
  getItemDefinition,
  FOCUSES,
  FOCUS_KINDS,
  type GameSimulation,
  MAX_TIER,
  type CoreState,
} from '../../../core';
import { levelTag } from '../assembleBench';
import { getHudIconUrl, getItemIconUrl } from '../pixelUiSprites';
import { HudStatus } from './status';

/** 코어 창: 업그레이드·강화·쓴 기록·대습격. */
export abstract class HudCorePanel extends HudStatus {
  /** 코어 창: 위에는 코어의 상태와 방어막, 아래에는 갈래 하나만 보여 작게 둔다. */
  protected renderCoreConsole(sim: GameSimulation, core: CoreState): void {
    const upgradable = core.level < 3 && CORE_UPGRADE_COSTS[(core.level + 1) as 2 | 3].every(({ id, count }) => sim.teamCount(id) >= count);
    const grow = upgradable || sim.focusLeft > 0;
    const tabs = ([['stock', '창고'], ['grow', '성장'], ['raid', '대습격'], ['travel', '이동']] as const).filter(([id]) => id !== 'travel' || sim.outposts.length > 0);
    if (!this.coreTab || !tabs.some(([id]) => id === this.coreTab)) this.coreTab = grow ? 'grow' : 'stock';

    const panel = this.createPanel('panel core-console');
    const header = this.createPanel('panel-header');
    header.innerHTML = `<span>기지 코어 <b class="core-level">Lv.${core.level}</b></span>`;
    const close = this.coreButton('X', '', () => this.transport.requestCloseModals());
    close.setAttribute('aria-label', '코어 콘솔 닫기');
    header.append(close);

    const vitals = this.createPanel('core-vitals');
    const hp = Math.max(0, Math.min(100, (core.hp / core.maxHp) * 100));
    vitals.innerHTML = `<div class="core-meter"><i style="width:${hp}%"></i><span>체력 ${Math.round(core.hp)} / ${core.maxHp}</span></div>`
      + (core.barrierMaxHp > 0 ? `<div class="core-meter barrier"><i style="width:${Math.min(100, (core.barrierHp / core.barrierMaxHp) * 100)}%"></i><span>방벽 ${Math.round(core.barrierHp)} / ${core.barrierMaxHp}</span></div>` : '')
      + `<small>건설 반경 ${sim.coreBuildRadius}칸</small>`;
    const active = core.emergencyShieldActiveTimer > 0, cooling = !active && core.emergencyShieldCooldown > 0;
    const cd = Math.ceil(core.emergencyShieldCooldown);
    const shield = this.coreButton(active ? `무적 ${Math.ceil(core.emergencyShieldActiveTimer)}초` : cooling ? `충전 ${Math.floor(cd / 60)}:${String(cd % 60).padStart(2, '0')}` : '방어막', `core-shield${active ? ' on' : ''}`,
      () => this.transport.requestActivateEmergencyShield());
    shield.title = '비상 방어막: 10초 동안 코어가 다치지 않아요';
    shield.disabled = active || cooling;
    shield.insertAdjacentHTML('afterbegin', `<img src="${getHudIconUrl('shield')}" alt="" />`);
    vitals.append(shield);

    const bar = this.createPanel('core-tabs');
    bar.setAttribute('role', 'tablist');
    for (const [id, name] of tabs) {
      const tab = this.coreButton(name, id === this.coreTab ? 'on' : '', () => { this.coreTab = id; });
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(id === this.coreTab));
      if (id === 'grow' && grow) tab.classList.add('dot');
      bar.append(tab);
    }

    const body = this.createPanel('core-body');
    if (this.coreTab === 'stock') { this.renderStock(sim, body); this.renderLedger(sim, body); }
    else if (this.coreTab === 'grow') this.renderCoreUpgrade(sim, body, core.level);
    else if (this.coreTab === 'raid') this.renderGreatRaid(sim, body);
    else this.renderTravel(sim, body);
    panel.append(header, vitals, bar, body);
    this.sideModalEl.append(panel);
  }

  private createPanel(className: string): HTMLDivElement {
    const el = document.createElement('div');
    el.className = className;
    return el;
  }

  private coreButton(text: string, className: string, act: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    button.onclick = () => { act(); this.forceRefresh(); };
    return button;
  }

  /** 팀 창고: 칸을 누르면 가방으로 꺼낸다. */
  private renderStock(sim: GameSimulation, body: HTMLElement): void {
    const lots = Array.from(sim.stock).filter(([, count]) => count > 0)
      .flatMap(([id]) => sim.stock.levels(id).map((count, i) => ({ id, lv: i + 1, count })).filter((lot) => lot.count > 0));
    const grid = this.createPanel('stock-grid');
    for (const { id, lv, count } of lots) {
      const { displayName } = getItemDefinition(id);
      const take = this.coreButton('', 'stock-item', () => {});
      take.title = `${displayName}${lv > 1 ? ` Lv.${lv}` : ''} 꺼내기 (Shift+클릭: 50개)`;
      take.setAttribute('aria-label', `${displayName} ${count}개 꺼내기`);
      take.innerHTML = `<img src="${getItemIconUrl(id)}" alt="" /><b>${count}</b><span>${displayName}</span>`;
      if (lv > 1) take.append(levelTag(lv));
      take.onclick = (e) => { this.transport.requestWithdrawStock(id, e.shiftKey ? 50 : 10, lv); this.forceRefresh(); };
      grid.append(take);
    }
    const hint = document.createElement('p');
    hint.className = 'core-note';
    hint.textContent = lots.length ? '칸을 누르면 10개씩 가방으로 꺼내요.' : '창고가 비어 있어요.';
    const deposit = this.coreButton('가방 재료 창고에 넣기', 'core-go', () => this.transport.requestDepositStock());
    body.append(grid, hint, deposit);
  }

  /** 재료마다 가진 만큼과 필요한 만큼. */
  private costRow(sim: GameSimulation, cost: readonly { id: ItemId; count: number }[]): HTMLElement {
    const row = this.createPanel('core-cost');
    for (const { id, count } of cost) {
      const { displayName } = getItemDefinition(id), have = Math.min(count, sim.teamCount(id));
      const cell = this.createPanel(`core-need${have < count ? ' lack' : ''}`);
      cell.innerHTML = `<img src="${getItemIconUrl(id)}" alt="" /><b>${have}/${count}</b><span>${displayName}</span>`;
      row.append(cell);
    }
    return row;
  }

  protected renderCoreUpgrade(sim: GameSimulation, panel: HTMLElement, level: number): void {
    this.renderFocus(sim, panel);
    if (level >= 3) {
      const top = document.createElement('p');
      top.className = 'core-note';
      top.textContent = '코어를 끝까지 올렸어요.';
      panel.append(top);
      this.renderFortify(sim, panel);
      return;
    }
    const next = (level + 1) as 2 | 3;
    const cost = CORE_UPGRADE_COSTS[next];
    const title = this.createPanel('core-title');
    title.textContent = `Lv.${next}에서 새로 열려요 · 건설 반경 ${CORE_LEVELS[next].buildRadius}칸`;
    const opens = this.createPanel('core-opens');
    opens.append(...openedByCore(next).map((name) => Object.assign(document.createElement('span'), { textContent: name })));
    const ready = cost.every(({ id, count }) => sim.teamCount(id) >= count);
    const button = this.coreButton(ready ? `코어 Lv.${next}로 올리기` : '재료가 더 필요해요', 'core-go', () => { this.askFocus = next; this.transport.requestUpgradeCore(); });
    button.disabled = !ready;
    panel.append(title, opens, this.costRow(sim, cost), button);
    this.renderFortify(sim, panel);
  }

  /** 고른 코어 특화와, 아직 고르지 않은 칸. */
  protected renderFocus(sim: GameSimulation, panel: HTMLElement): void {
    const picks = sim.focusPicks;
    for (const kind of FOCUS_KINDS) {
      const rank = sim.focusRank(kind), { name, icon, ranks } = FOCUSES[kind];
      if (!rank) continue;
      const row = this.createEl('div', 'focus-row'), words = document.createElement('span'), change = document.createElement('button');
      words.append(Object.assign(document.createElement('b'), { textContent: `${icon} ${name} ${rank}단계` }), ...ranks.slice(0, rank).map((line) => Object.assign(document.createElement('small'), { textContent: line })));
      change.className = 'btn';
      change.textContent = '바꾸기';
      change.title = `${name} ${rank}단계를 다른 갈래로 바꿔요`;
      change.onclick = () => this.focusPanel.open(sim, picks.lastIndexOf(kind));
      row.append(words, change);
      panel.append(row);
    }
    if (!sim.focusLeft) return;
    const button = document.createElement('button');
    button.className = 'btn btn-primary focus-go';
    button.textContent = `코어 특화 고르기${sim.focusLeft > 1 ? ` (${sim.focusLeft}개)` : ''}`;
    button.onclick = () => this.focusPanel.open(sim, picks.length);
    panel.append(button);
  }

  /** 건설 30: 코어 강화. 할 수 있는 사람에게만 보인다. */
  protected renderFortify(sim: GameSimulation, panel: HTMLElement): void {
    const more = `최대 체력 +${Math.round((BUILD_FX.CORE - 1) * 100)}%`, title = this.createPanel('core-title');
    if (sim.nights?.fortified) { title.textContent = `강화한 코어 · ${more}`; panel.append(title); return; }
    if (!sim.hasUnlock('build', BUILD_FX.FORTIFY)) return;
    title.textContent = `코어 강화 · ${more}`;
    const ready = CORE_FORTIFY_COST.every(({ id, count }) => sim.teamCount(id) >= count);
    const button = this.coreButton(ready ? '코어 강화하기' : '강화할 재료가 더 필요해요', 'core-go', () => this.transport.requestFortifyCore());
    button.disabled = !ready;
    panel.append(title, this.costRow(sim, CORE_FORTIFY_COST), button);
  }

  /** 누가 창고를 얼마나 썼는지. 가장 최근 것부터 보여 준다. */
  protected renderLedger(sim: GameSimulation, panel: HTMLElement): void {
    const ledger = sim.nights?.ledger;
    if (!ledger?.length) return;
    const rows = new Map<string, string[]>();
    for (const l of [...ledger].reverse()) {
      const key = `${l.day}일차 ${l.name}`;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key)!.push(`${getItemDefinition(l.id as ItemId).displayName} ${l.count}`);
    }
    const label = this.createPanel('core-title');
    label.textContent = '최근 사용';
    const list = document.createElement('ul');
    list.className = 'stock-ledger';
    list.append(...[...rows].slice(0, 3).map(([who, what]) => { const li = document.createElement('li'); li.textContent = `${who} · ${what.join(', ')}`; return li; }));
    panel.append(label, list);
  }

  protected renderGreatRaid(sim: GameSimulation, panel: HTMLElement): void {
    const n = sim.nights;
    if (!n) return;
    const wins = n.tier ?? 0;
    const pips = this.createPanel('core-pips');
    pips.setAttribute('aria-label', `대습격 ${wins}/${MAX_TIER} 승`);
    for (let i = 0; i < MAX_TIER; i++) pips.append(this.createPanel(i < wins ? 'won' : ''));
    const done = sim.greatRaidDone;
    const guide = document.createElement('p');
    guide.className = 'core-note';
    guide.textContent = '훨씬 센 습격을 그날 밤에 불러요. 막아 내면 코어 특화를 하나 더 고르고, 다음 시대가 가까워지고, 보스의 심장을 얻어요. 지면 코어가 깨질 수 있어요.';
    const players = sim.getConnectedPlayers().length;
    const votes = n.greatVotes?.length ?? 0;
    const mine = n.greatVotes?.includes(sim.player.id);
    const ready = !done && !n.great && !n.started && !sim.isNight() && !sim.practicing;
    const button = this.coreButton(done ? '대습격을 모두 막았어요' : n.great ? '오늘 밤 대습격이 와요' : sim.practicing ? '첫 밤 준비를 먼저 마쳐 주세요' : !ready ? '대습격은 낮에 부를 수 있어요'
      : players > 1 ? `${mine ? '동의 취소' : '대습격 호출 동의'} (${votes}/${Math.floor(players / 2) + 1})` : '대습격 호출', 'core-go danger', () => this.transport.requestCallGreatRaid());
    button.disabled = !ready;
    panel.append(pips, guide, button);
    if (!done && !n.great && n.greatDue !== undefined && wins < MAX_TIER) {
      const due = document.createElement('p');
      due.className = 'core-note';
      due.textContent = `${n.greatDue}번째 밤까지 부르지 않으면 저절로 와요. (지금 ${n.night}번째 밤)`;
      panel.append(due);
    }
  }
}
