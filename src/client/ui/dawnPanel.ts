import { CARDS, LASTING_CARDS, directionLabel, type CardGroup, type CardId, type CardRarity, type GameSimulation } from '../../core';
import { CARD_ART_H, CARD_ART_W, cardArtUrl } from './cardArt';

const GROUPS: Record<CardGroup, { readonly color: string; readonly mark: string }> = {
  화력: { color: '#ff9c54', mark: '✦' }, 기지: { color: '#62d88a', mark: '■' }, 개척자: { color: '#5ecbff', mark: '●' }, 도박: { color: '#d98aff', mark: '◆' },
};
const RARITIES: Record<CardRarity, string> = { common: '일반', rare: '희귀', legend: '전설' };
/** 카드가 다 펼쳐지기 전의 클릭은 받지 않는다. 채굴하던 손이 카드를 고르지 않게 한다. */
const ARM_MS = 700;
const PICKED_MS = 1500;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });

/** 효과 문장에서 숫자를 강조해 카드끼리 한눈에 견준다. */
function effectText(text: string): HTMLElement {
  const p = el('p', 'card-effect');
  for (const [i, part] of text.split(/(\d+(?:\.\d+)?(?:배|%|마리|개|칸|초|분|장|W)?)/).entries()) p.append(i % 2 ? el('em', '', part) : part);
  return p;
}

function cardFace(id: CardId, tag: 'button' | 'article'): HTMLElement {
  const { name, group, rarity, effect } = CARDS[id];
  const { color, mark } = GROUPS[group];
  const card = el(tag, `dawn-card ${rarity}`);
  card.style.setProperty('--card', color);
  const art = el('img', 'card-art');
  Object.assign(art, { src: cardArtUrl(id), alt: '', width: CARD_ART_W, height: CARD_ART_H, draggable: false });
  const face = el('span', 'card-face');
  const label = el('span', 'card-group', `${mark} ${group}`);
  label.append(el('b', 'card-rarity', RARITIES[rarity]));
  face.append(label, art, el('b', 'card-name', name), effectText(effect));
  card.append(face);
  return card;
}

/** 새벽 결산과 보상 카드 고르기. 고른 뒤에는 모은 카드를 다시 보는 창이다. */
export class DawnPanel {
  public readonly button = document.createElement('button');
  private readonly root = document.createElement('section');
  private seenNight: number | null = null;
  private world: unknown = null;
  /** 지금 펼쳐 둔 카드. 표만 바뀌면 카드를 다시 나눠 주지 않는다. */
  private layoutSig = '';
  private stateSig = '';
  private armedAt = 0;
  private cards: HTMLElement[] = [];
  private footer: HTMLElement | null = null;
  /** 방금 정해진 카드를 보여 주는 시간의 끝. */
  private pickedUntil = 0;

  constructor(
    parent: HTMLElement,
    private readonly on: { vote(index: number): void; reroll(): void; beforeOpen(): void },
  ) {
    this.root.className = 'dawn-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '보상 카드');
    this.button.className = 'panel hud-control dawn-button';
    this.button.hidden = true;
    this.button.onclick = () => { if (this.isOpen) this.close(); else { this.on.beforeOpen(); this.open(); } };
    parent.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
  }

  public get isOpen(): boolean { return !this.root.hidden; }
  public open(): void { this.root.hidden = false; this.layoutSig = ''; }
  public close(): void { this.root.hidden = true; this.pickedUntil = 0; }

  /** 숫자 키는 카드를 가리키기만 하고, 같은 숫자를 한 번 더 누르면 고른다. */
  private readonly onKey = (event: KeyboardEvent): void => {
    if (!this.isOpen || (event.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    const card = this.cards[Number(/^(?:Digit|Numpad)([1-4])$/.exec(event.code)?.[1] ?? 0) - 1];
    if (!(card instanceof HTMLButtonElement)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (document.activeElement === card) card.click(); else card.focus();
  };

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
    if (!dawn && this.seenNight !== null) {
      this.seenNight = null;
      if (this.isOpen) this.celebrate(n.lastPick ?? null);
    }
    if (!this.isOpen) return;
    if (this.pickedUntil) { if (performance.now() >= this.pickedUntil) this.close(); return; }

    const layout = JSON.stringify([dawn?.night ?? null, dawn?.options ?? n.cards]);
    if (layout !== this.layoutSig) { this.layoutSig = layout; this.stateSig = ''; this.deal(sim); }
    if (!dawn) return;
    const team = sim.getConnectedPlayers();
    const state = JSON.stringify([dawn.votes, dawn.rerolled, dawn.voteTimer === null ? null : Math.ceil(dawn.voteTimer), team.map((p) => [p.id, p.name, p.color])]);
    if (state !== this.stateSig) { this.stateSig = state; this.renderVotes(sim, team); }
  }

  private deal(sim: GameSimulation): void {
    const n = sim.nights!;
    const dawn = n.dawn;
    const again = this.root.childElementCount > 0 && dawn?.rerolled;
    this.root.className = `dawn-panel ${dawn ? 'choosing' : 'collection'}`;
    this.armedAt = performance.now() + ARM_MS;
    const header = el('header');
    header.append(
      el('small', '', dawn ? '새벽이 밝았어요' : '이 월드에서 계속되는 효과'),
      el('h2', '', dawn ? `${dawn.night}번째 밤을 버텼어요` : `모은 카드 ${n.cards.filter((id) => !CARDS[id].once).length}/${LASTING_CARDS.length}`),
    );
    if (dawn) {
      const chips = el('div', 'dawn-chips');
      const byHand = dawn.killsBy ?? [];
      const byBase = dawn.kills - byHand.reduce((sum, [, count]) => sum + count, 0);
      chips.append(el('span', '', `처치 ${dawn.kills}`), ...byHand.map(([name, count], i) => el('span', i === 0 && byHand.length > 1 ? 'good' : '', `${i === 0 && byHand.length > 1 ? '★ ' : ''}${name} ${count}`)),
        ...(byHand.length && byBase > 0 ? [el('span', '', `포탑·함정 ${byBase}`)] : []),
        dawn.clean ? el('span', 'good', '기지 피해 없음 · 카드 1장 더!')
          : dawn.lost ? el('span', 'bad', `부서진 구조물 ${dawn.lost}개 · 위치는 피해 보고에서`) : el('span', 'bad', '기지가 다쳤어요 · 렌치로 고쳐요'));
      if ((dawn.picks ?? 1) > 1) chips.append(el('span', 'good', `카드 ${dawn.picks}장을 골라요`));
      header.append(chips);
    }
    const list = el('div', 'dawn-cards');
    const ids = dawn ? dawn.options : n.cards;
    this.cards = ids.map((id, i) => {
      const card = cardFace(id, dawn ? 'button' : 'article');
      card.style.setProperty('--i', String(i));
      if (dawn) {
        card.append(el('span', 'dawn-votes'), el('kbd', '', String(i + 1)));
        card.onclick = () => { if (performance.now() >= this.armedAt) this.on.vote(i); };
      } else if (id === 'oneleg' && typeof n.stance === 'number') card.querySelector('.card-effect')!.append(` (지금: ${directionLabel(n.stance)})`);
      else if (CARDS[id].once) card.querySelector('.card-effect')!.append(' (다음 밤까지)');
      return card;
    });
    list.append(...this.cards);
    this.footer = el('footer');
    if (!dawn) {
      const close = el('button', 'btn', '닫기');
      close.onclick = () => this.close();
      this.footer.append(close);
    }
    this.root.replaceChildren(header, list, this.footer);
    this.root.classList.toggle('redeal', !!again);
  }

  private renderVotes(sim: GameSimulation, team: readonly { id: string; name: string; color: string }[]): void {
    const n = sim.nights!;
    const dawn = n.dawn!;
    this.cards.forEach((card, i) => {
      const mine = dawn.votes[sim.localPlayerId] === i;
      card.classList.toggle('mine', mine);
      card.setAttribute('aria-pressed', String(mine));
      if (team.length < 2) return;
      card.querySelector('.dawn-votes')!.replaceChildren(...team.filter((p) => dawn.votes[p.id] === i).map((p) => {
        const tag = el('i', '', p.name);
        tag.style.setProperty('--who', p.color);
        return tag;
      }));
    });
    const voted = team.filter((p) => dawn.votes[p.id] !== undefined).length;
    const info = el('span', '', team.length > 1
      ? `투표 ${voted}/${team.length}${dawn.voteTimer === null ? '' : ` · ${Math.max(0, Math.ceil(dawn.voteTimer))}초`} · 동점이면 방장이 고른 카드`
      : n.cards.length ? `가진 카드: ${n.cards.map((id) => CARDS[id].name).join(', ')}` : '고른 카드는 이 월드에서 계속돼요');
    const reroll = el('button', 'btn', dawn.rerolled ? '다시 뽑기 끝' : '다시 뽑기 1번');
    reroll.disabled = dawn.rerolled;
    reroll.onclick = () => this.on.reroll();
    const later = el('button', 'btn', '나중에');
    later.onclick = () => this.close();
    const focused = this.footer!.contains(document.activeElement) ? [...this.footer!.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
    this.footer!.replaceChildren(info, reroll, later);
    if (focused >= 0) [reroll, later][focused]?.focus();
  }

  /** 정해진 카드만 남겨 잠깐 보여 준 뒤 닫는다. */
  private celebrate(pick: { readonly id: CardId; readonly note: string } | null): void {
    if (!pick) { this.close(); return; }
    const { id, note } = pick;
    const index = this.cards.findIndex((card) => card.querySelector('.card-name')?.textContent === CARDS[id].name);
    if (index < 0) { this.close(); return; }
    this.pickedUntil = performance.now() + (note ? PICKED_MS * 2 : PICKED_MS);
    this.root.classList.add('picked');
    this.cards.forEach((card, i) => {
      card.classList.toggle('won', i === index);
      if (card instanceof HTMLButtonElement) { card.disabled = true; card.blur(); }
    });
    this.root.querySelector('h2')!.textContent = note ? `${CARDS[id].name}: ${note}` : `${CARDS[id].name} 획득!`;
  }
}
