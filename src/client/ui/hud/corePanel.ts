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
} from '../../../core';
import { HudStatus } from './status';

/** 코어 창: 업그레이드·강화·쓴 기록·대습격. */
export abstract class HudCorePanel extends HudStatus {
  protected renderCoreUpgrade(sim: GameSimulation, panel: HTMLElement, level: number): void {
    const label = this.createEl('div', 'inv-section-label');
    label.textContent = `기지 업그레이드 · 코어 Lv.${level}`;
    if (level >= 3) { panel.append(label); this.renderFocus(sim, panel); this.renderFortify(sim, panel); return; }
    const next = (level + 1) as 2 | 3;
    const cost = CORE_UPGRADE_COSTS[next];
    const guide = this.createEl('p', 'core-upgrade-guide');
    guide.textContent = `새로 열려요: ${openedByCore(next).join('·')}. 건설 반경이 ${CORE_LEVELS[next].buildRadius}타일이 돼요. ${cost.map(({ id, count }) => `${getItemDefinition(id).displayName} ${Math.min(count, sim.teamCount(id))}/${count}`).join(' · ')}`;
    const button = document.createElement('button');
    const ready = cost.every(({ id, count }) => sim.teamCount(id) >= count);
    button.className = `btn ${ready ? 'btn-primary' : 'btn-disabled'}`;
    button.style.width = '100%';
    button.disabled = !ready;
    button.textContent = ready ? `코어 Lv.${next}로 올리기` : '재료가 더 필요해요';
    button.onclick = () => { this.askFocus = next; this.transport.requestUpgradeCore(); this.forceRefresh(); };
    panel.append(label);
    this.renderFocus(sim, panel);
    panel.append(guide, button);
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
    const more = `최대 체력 +${Math.round((BUILD_FX.CORE - 1) * 100)}%`, guide = this.createEl('p', 'core-upgrade-guide');
    if (sim.nights?.fortified) { guide.textContent = `강화한 코어 · ${more}`; panel.append(guide); return; }
    if (!sim.hasUnlock('build', BUILD_FX.FORTIFY)) return;
    guide.textContent = `코어 강화: ${more}. ${CORE_FORTIFY_COST.map(({ id, count }) => `${getItemDefinition(id).displayName} ${Math.min(count, sim.teamCount(id))}/${count}`).join(' · ')}`;
    const ready = CORE_FORTIFY_COST.every(({ id, count }) => sim.teamCount(id) >= count), button = document.createElement('button');
    button.className = `btn ${ready ? 'btn-primary' : 'btn-disabled'}`;
    button.style.width = '100%';
    button.disabled = !ready;
    button.textContent = ready ? '코어 강화하기' : '강화할 재료가 더 필요해요';
    button.onclick = () => { this.transport.requestFortifyCore(); this.forceRefresh(); };
    panel.append(guide, button);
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
    const label = this.createEl('div', 'inv-section-label');
    label.textContent = '창고 사용 기록';
    const list = this.createEl('ul', 'stock-ledger');
    list.append(...[...rows].slice(0, 6).map(([who, what]) => { const li = document.createElement('li'); li.textContent = `${who} · ${what.join(', ')}`; return li; }));
    panel.append(label, list);
  }

  protected renderGreatRaid(sim: GameSimulation, panel: HTMLElement): void {
    this.renderTravel(sim, panel);
    const n = sim.nights;
    const core = sim.coreState;
    if (!n || !core) return;
    this.renderCoreUpgrade(sim, panel, core.level);
    const label = this.createEl('div', 'inv-section-label');
    label.textContent = `대습격 · ${n.tier ?? 0}/${MAX_TIER} 승`;
    const done = sim.greatRaidDone;
    const guide = this.createEl('p', 'core-upgrade-guide');
    guide.textContent = '훨씬 센 습격을 그날 밤에 불러요. 막아 내면 코어 특화를 하나 더 고르고, 다음 시대가 가까워지고, 보스의 심장을 얻어요. 지면 코어가 깨질 수 있어요.';
    const players = sim.getConnectedPlayers().length;
    const votes = n.greatVotes?.length ?? 0;
    const mine = n.greatVotes?.includes(sim.player.id);
    const button = document.createElement('button');
    const ready = !done && !n.great && !n.started && !sim.isNight() && !sim.practicing;
    button.className = `btn ${ready ? 'btn-danger' : 'btn-disabled'}`;
    button.style.width = '100%';
    button.disabled = !ready;
    button.textContent = done ? '대습격을 모두 막았어요' : n.great ? '오늘 밤 대습격이 와요' : sim.practicing ? '첫 밤 준비를 먼저 마쳐 주세요' : !ready ? '대습격은 낮에 부를 수 있어요'
      : players > 1 ? `${mine ? '동의 취소' : '대습격 호출 동의'} (${votes}/${Math.floor(players / 2) + 1})` : '대습격 호출';
    button.onclick = () => { this.transport.requestCallGreatRaid(); this.forceRefresh(); };
    panel.append(label, guide, button);
    if (!done && !n.great && n.greatDue !== undefined && (n.tier ?? 0) < MAX_TIER) {
      const due = this.createEl('p', 'core-upgrade-guide');
      due.textContent = `${n.greatDue}번째 밤까지 부르지 않으면 저절로 와요. (지금 ${n.night}번째 밤)`;
      panel.append(due);
    }
  }
}
