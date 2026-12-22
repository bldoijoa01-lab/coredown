import { CARDS, ItemId, type CardId, type GameSimulation } from '../../core';
import { getItemIconUrl } from './pixelUiSprites';

const ICONS: Record<CardId, ItemId> = {
  pierce: ItemId.BasicAmmo, twin: ItemId.TurretItem, tower: ItemId.RelayItem, thorns: ItemId.StoneWallItem, mend: ItemId.WoodWallItem,
  mines: ItemId.ShockMine, mechanic: ItemId.StoneWrench, marksman: ItemId.BoltRifle, overcharge: ItemId.BatteryItem,
};
const GROUP_COLOR = { 화력: '#ff9c54', 기지: '#62f58a', 개척자: '#5ee0ff', 도박: '#e08aff' } as const;

/** 새벽 결산과 보상 카드 고르기. 고른 뒤에는 모은 카드를 다시 보는 창이다. */
export class DawnPanel {
  public readonly button = document.createElement('button');
  private readonly root = document.createElement('section');
  private seenNight: number | null = null;
  private sig = '';
  private world: unknown = null;

  constructor(
    parent: HTMLElement,
    private readonly on: { vote(index: number): void; reroll(): void; beforeOpen(): void },
  ) {
    this.root.className = 'panel dawn-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '보상 카드');
    this.button.className = 'panel hud-control dawn-button';
    this.button.hidden = true;
    this.button.onclick = () => { if (this.isOpen) this.close(); else { this.on.beforeOpen(); this.open(); } };
    parent.append(this.root);
  }

  public get isOpen(): boolean { return !this.root.hidden; }
  public open(): void { this.root.hidden = false; this.sig = ''; }
  public close(): void { this.root.hidden = true; }

  public update(sim: GameSimulation, busy: boolean): void {
    const n = sim.nights;
    const dawn = n?.dawn ?? null;
    if (this.world !== sim.world) { this.world = sim.world; this.seenNight = null; this.close(); }
    this.button.hidden = !n || (!dawn && !n.cards.length);
    const label = dawn ? '★ 보상 카드 고르기' : `보상 카드 ${n?.cards.length ?? 0}`;
    if (this.button.textContent !== label) this.button.textContent = label;
    this.button.classList.toggle('pending', !!dawn);
    if (!n || (!dawn && !n.cards.length)) { this.close(); return; }
    // 다른 창을 보고 있거나 싸우는 중이면 끝난 뒤에 한 번 띄운다.
    if (dawn && this.seenNight !== dawn.night && !busy) { this.seenNight = dawn.night; this.open(); }
    if (!dawn && this.seenNight !== null) { this.seenNight = null; this.close(); }
    if (!this.isOpen) return;
    const team = sim.getConnectedPlayers();
    const sig = JSON.stringify([dawn && { ...dawn, voteTimer: dawn.voteTimer === null ? null : Math.ceil(dawn.voteTimer) }, n.cards, team.length]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.render(sim, team);
  }

  private render(sim: GameSimulation, team: readonly { id: string; name: string; color: string }[]): void {
    const n = sim.nights!;
    const dawn = n.dawn;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] =>
      Object.assign(document.createElement(tag), { className, textContent: text });
    const header = el('header', '');
    header.append(el('h2', '', dawn ? `${dawn.night}번째 밤을 버텼어요` : `모은 카드 ${n.cards.length}장`));
    const close = el('button', 'hud-control', dawn ? '나중에' : '닫기');
    close.onclick = () => this.close();
    header.append(close);
    const parts: HTMLElement[] = [header];
    if (dawn) {
      parts.push(el('p', 'dawn-summary', `처치 ${dawn.kills} · ${dawn.clean ? '기지 피해 없음, 카드 1장 더!' : dawn.lost ? `부서진 구조물 ${dawn.lost}개 · 피해 보고에서 위치를 볼 수 있어요` : '기지가 다쳤어요 · 렌치로 고쳐요'}`));
    }
    const list = el('div', 'dawn-cards');
    const card = (id: CardId, index: number | null): HTMLElement => {
      const { name, group, effect } = CARDS[id];
      const box = el(index === null ? 'div' : 'button', 'dawn-card');
      box.style.setProperty('--card', GROUP_COLOR[group]);
      const icon = el('img', '');
      icon.src = getItemIconUrl(ICONS[id]);
      icon.alt = '';
      box.append(el('small', '', group), icon, el('b', '', name), el('p', '', effect));
      if (index !== null && dawn) {
        box.onclick = () => this.on.vote(index);
        const mine = dawn.votes[sim.localPlayerId] === index;
        box.classList.toggle('mine', mine);
        box.setAttribute('aria-pressed', String(mine));
        if (team.length > 1) {
          const votes = el('span', 'dawn-votes');
          for (const p of team) if (dawn.votes[p.id] === index) { const dot = el('i', '', p.name); dot.style.color = p.color; votes.append(dot); }
          box.append(votes);
        }
      }
      return box;
    };
    list.append(...(dawn ? dawn.options.map((id, i) => card(id, i)) : n.cards.map((id) => card(id, null))));
    parts.push(list);
    if (dawn) {
      const footer = el('footer', '');
      const voted = team.filter((p) => dawn.votes[p.id] !== undefined).length;
      footer.append(el('span', '', team.length > 1
        ? `투표 ${voted}/${team.length}${dawn.voteTimer === null ? '' : ` · ${Math.max(0, Math.ceil(dawn.voteTimer))}초`} · 동점이면 방장이 고른 카드`
        : n.cards.length ? `가진 카드: ${n.cards.map((id) => CARDS[id].name).join(', ')}` : '효과는 이 월드에서 계속돼요'));
      const reroll = el('button', 'hud-control', dawn.rerolled ? '다시 뽑기 끝' : '다시 뽑기 1번');
      reroll.disabled = dawn.rerolled;
      reroll.onclick = () => this.on.reroll();
      footer.append(reroll);
      parts.push(footer);
    }
    this.root.replaceChildren(...parts);
  }
}
