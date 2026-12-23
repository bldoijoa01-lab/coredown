import { getItemDefinition, type TileCoord } from '../../core';
import { MINING_CONTRACT, OUTPOST_RADIUS, OUTPOST_STEPS, RUIN_EXPEDITION, SUPPLY_ITEMS, SUPPLY_ORDER_LIMIT, SUPPLY_ORDER_MAX,
  type ExpeditionView, type RoomBoardCommand, type RoomBoardView, type SupplyOrderView } from '../../core/net/roomBoard';

function control(text: string, action?: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hud-control';
  button.textContent = text;
  if (action) button.onclick = action;
  return button;
}

function heading(tag: 'h2' | 'h3', text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

export class RoomBoardPanel {
  public readonly button = control('협동 보드', () => this.open());
  private readonly dialog = document.createElement('dialog');
  private readonly close = control('닫기', () => this.dialog.close());
  private readonly siteSection = document.createElement('div');
  private readonly miningSection = document.createElement('section');
  private readonly miningProgress = document.createElement('progress');
  private readonly miningStatus = document.createElement('p');
  private readonly miningButton = control('의뢰 수락');
  private readonly expeditionSection = document.createElement('section');
  private readonly expeditionStatus = document.createElement('p');
  private readonly expeditionAction = control('원정 수락');
  private readonly expeditionMap = control('유적을 지도에서 보기');
  private readonly ordersList = document.createElement('ul');
  private readonly orderRows = new Map<number, HTMLLIElement>();
  private readonly empty = document.createElement('p');
  private readonly status = document.createElement('p');
  private readonly item = document.createElement('select');
  private readonly quantity = document.createElement('input');
  private readonly request = control('보급 요청');
  private view?: RoomBoardView;
  private send?: (command: RoomBoardCommand) => void;
  private siteKey = '';
  private pending = false;

  constructor(root: HTMLElement, private readonly jump: (coord: TileCoord, label: string) => void,
    private readonly explored: (coord: TileCoord) => boolean, private readonly currentTile: () => TileCoord) {
    this.button.classList.add('panel', 'journal-button');
    this.button.hidden = true;
    this.button.setAttribute('aria-haspopup', 'dialog');
    this.dialog.className = 'panel journal-dialog room-board';
    const title = heading('h2', '협동 보드');
    title.id = 'room-board-heading';
    this.dialog.setAttribute('aria-labelledby', title.id);
    const header = document.createElement('header');
    header.append(title, this.close);
    this.dialog.addEventListener('close', () => {
      if (!this.button.hidden && document.activeElement === document.body) this.button.focus();
    });

    this.miningSection.className = 'board-contract';
    this.miningSection.hidden = true;
    const objective = document.createElement('p');
    objective.textContent = `수락한 뒤 팀이 철광석 ${MINING_CONTRACT.target}개를 캐면 달성해요. 캔 광석은 가방에 그대로 남아요.`;
    const reward = document.createElement('p');
    reward.className = 'board-contract-reward';
    reward.textContent = `팀 보상: ${getItemDefinition(MINING_CONTRACT.reward).displayName} ${MINING_CONTRACT.rewardCount}개`;
    this.miningProgress.max = MINING_CONTRACT.target;
    this.miningProgress.setAttribute('aria-label', '철광석 채굴 진행도');
    this.miningStatus.setAttribute('role', 'status');
    this.miningButton.dataset.boardSend = '';
    this.miningSection.append(heading('h3', '함선 AI 의뢰'), objective, this.miningProgress, this.miningStatus, reward, this.miningButton);

    this.expeditionSection.className = 'board-expedition';
    this.expeditionSection.hidden = true;
    const expeditionReward = document.createElement('p');
    expeditionReward.className = 'expedition-reward';
    expeditionReward.textContent = `팀 보상 · ${getItemDefinition(RUIN_EXPEDITION.reward).displayName} ${RUIN_EXPEDITION.rewardCount}개`;
    const expeditionActions = document.createElement('div');
    expeditionActions.className = 'board-order-actions';
    expeditionActions.append(this.expeditionAction, this.expeditionMap);
    this.expeditionAction.dataset.boardSend = '';
    this.expeditionStatus.setAttribute('role', 'status');
    this.expeditionSection.append(heading('h3', '유적 합동 원정 · 선택'), this.expeditionStatus, expeditionReward, expeditionActions);

    const supply = document.createElement('section');
    const intro = document.createElement('p');
    intro.textContent = '상자 곁에서 목표 재고를 정해요. 열어 둔 상자가 있으면 그 상자를, 없으면 가장 가까운 상자를 사용해요.';
    const form = document.createElement('form');
    this.item.id = 'supply-item';
    this.item.name = 'item';
    for (const id of SUPPLY_ITEMS) this.item.add(new Option(getItemDefinition(id).displayName, String(id)));
    this.quantity.id = 'supply-target';
    this.quantity.name = 'target';
    this.quantity.type = 'number';
    this.quantity.min = '1';
    this.quantity.max = String(SUPPLY_ORDER_MAX);
    this.quantity.value = '10';
    this.quantity.required = true;
    this.request.type = 'submit';
    form.onsubmit = event => {
      event.preventDefault();
      this.submit({ kind: 'request_supply', item: Number(this.item.value), target: this.quantity.valueAsNumber });
    };
    const field = (controlEl: HTMLElement, text: string) => {
      const label = document.createElement('label');
      label.htmlFor = controlEl.id;
      label.append(text, controlEl);
      return label;
    };
    form.append(field(this.item, '품목'), field(this.quantity, '목표 수량'), this.request);
    this.empty.textContent = '열린 보급 요청이 없어요.';
    supply.append(heading('h3', '공용 보급 주문판'), intro, form, this.empty, this.ordersList);
    this.status.setAttribute('role', 'status');
    this.status.className = 'board-status';
    this.dialog.append(header, this.expeditionSection, this.miningSection, this.siteSection, supply, this.status);
    root.append(this.dialog);
  }

  public get isOpen(): boolean { return this.dialog.open; }

  public reset(view?: RoomBoardView, send?: (command: RoomBoardCommand) => void): void {
    this.button.hidden = !view;
    this.dialog.close();
    this.view = view;
    this.send = send;
    this.pending = false;
    this.status.textContent = '';
    this.siteKey = '';
    this.ordersList.replaceChildren();
    this.orderRows.clear();
  }

  public update(view: RoomBoardView): void {
    this.view = view;
    if (this.isOpen) this.render();
  }

  public result(error?: string): void {
    this.pending = false;
    this.status.textContent = error || '협동 보드에 반영했어요.';
    this.syncButtons();
  }

  private open(): void {
    if (!this.view || this.isOpen) return;
    this.siteKey = '';
    this.render();
    this.dialog.showModal();
    this.close.focus();
  }

  private submit(command: RoomBoardCommand): void {
    if (this.pending || !this.send) return;
    this.pending = true;
    this.status.textContent = '반영하는 중…';
    this.syncButtons();
    this.send(command);
  }

  private syncButtons(): void {
    this.request.disabled = this.pending || (this.view?.orders.length ?? 0) >= SUPPLY_ORDER_LIMIT;
    for (const el of this.dialog.querySelectorAll<HTMLButtonElement>('[data-board-send]')) el.disabled = this.pending;
  }

  private render(): void {
    if (!this.view) return;
    const { outpost, orders, mining, expedition } = this.view;
    this.expeditionSection.hidden = !expedition;
    if (expedition) this.renderExpedition(expedition);
    this.miningSection.hidden = !mining;
    if (mining) this.renderMining(mining);
    const here = this.currentTile();
    const key = outpost ? JSON.stringify(outpost) : `empty:${here.x},${here.y},${here.layer}`;
    if (key !== this.siteKey) {
      const title = heading('h3', '정찰 전초기지');
      const progress = document.createElement('p');
      this.siteSection.replaceChildren(title, progress);
      if (!outpost) {
        progress.textContent = `코어 건설 범위 안에서 연결기를 놓을 칸을 골라요. 현재 위치: (${here.x}, ${here.y})`;
        const start = control('현재 위치 지정', () => this.submit({ kind: 'start_outpost' }));
        start.dataset.boardSend = '';
        this.siteSection.append(start);
      } else {
        const complete = outpost.current.length === OUTPOST_STEPS.length;
        progress.textContent = `(${outpost.site.x}, ${outpost.site.y}) · ${complete ? '가동 중' : `${outpost.current.length}/${OUTPOST_STEPS.length} 충족`} · 반경 ${OUTPOST_RADIUS}타일`;
        const steps = document.createElement('ol');
        steps.className = 'board-steps';
        for (const step of OUTPOST_STEPS) {
          const li = document.createElement('li');
          const tag = document.createElement('strong');
          const active = outpost.current.includes(step.id);
          const maintenance = !active && outpost.earned.includes(step.id);
          tag.textContent = active ? '충족' : maintenance ? '정비 필요' : '미완료';
          tag.className = active ? 'board-ready' : maintenance ? 'board-maintenance' : '';
          li.append(step.label, tag);
          steps.append(li);
        }
        this.siteSection.append(steps);
        if (this.explored(outpost.site)) this.siteSection.append(this.mapButton(outpost.site, '정찰 전초기지'));
      }
      this.siteKey = key;
    }
    const ids = new Set(orders.map(order => order.id));
    for (const [id, row] of this.orderRows) {
      if (!ids.has(id)) { row.remove(); this.orderRows.delete(id); }
    }
    for (const order of orders) this.renderOrder(order);
    this.empty.hidden = orders.length > 0;
    this.syncButtons();
  }

  private renderExpedition({ stage, site, outpostReady }: ExpeditionView): void {
    const status = {
      locked: !site ? outpostReady ? '고대 유적 단말기를 먼저 조사해 주세요.' : '고대 유적 단말기를 조사하고 정찰 전초기지를 가동해 주세요.'
        : '단서를 확보했어요. 정찰 전초기지를 가동하면 원정을 열 수 있어요.',
      available: '단서와 전초기지가 준비됐어요. 수락한 뒤 원하는 때에 출발할 수 있어요.',
      active: `살아 있는 팀원 ${RUIN_EXPEDITION.partySize}명이 단말기 곁에 모여 한 명이 다시 조사해 주세요. 시간 제한은 없어요.`,
      ready: '원정 완료 · 팀원 한 명이 보상을 받을 수 있어요.',
      claimed: '유적 합동 원정 완료 · 팀에서 보상을 받았어요.',
    }[stage];
    if (this.expeditionStatus.textContent !== status) this.expeditionStatus.textContent = status;
    this.expeditionMap.hidden = !site || !this.explored(site);
    this.expeditionMap.onclick = site ? () => { this.dialog.close(); this.jump(site, '고대 유적 단말기'); } : null;
    const canAct = stage === 'available' || stage === 'ready';
    if (!canAct && this.expeditionAction === document.activeElement) {
      (this.expeditionMap.hidden ? this.close : this.expeditionMap).focus();
    }
    this.expeditionAction.hidden = !canAct;
    const label = stage === 'ready' ? '원정 보상 받기' : '원정 수락';
    if (this.expeditionAction.textContent !== label) this.expeditionAction.textContent = label;
    this.expeditionAction.onclick = canAct ? () => this.submit({ kind: stage === 'ready' ? 'claim_expedition' : 'start_expedition' }) : null;
  }

  private renderMining({ stage, quantity }: NonNullable<RoomBoardView['mining']>): void {
    this.miningProgress.value = quantity;
    const status = stage === 'claimed' ? '팀에서 보상을 받았어요.' : stage === 'ready' ? '채굴 완료 · 보상 수령 가능'
      : stage === 'available' ? '수락하면 채굴 기록을 시작해요.' : `${quantity}/${MINING_CONTRACT.target}개 채굴`;
    if (this.miningStatus.textContent !== status) this.miningStatus.textContent = status;
    const canAct = stage === 'available' || stage === 'ready';
    if (!canAct && this.miningButton === document.activeElement) this.close.focus();
    this.miningButton.hidden = !canAct;
    if (canAct) {
      const text = stage === 'ready' ? '팀 보상 받기' : '의뢰 수락';
      if (this.miningButton.textContent !== text) this.miningButton.textContent = text;
      this.miningButton.onclick = () => this.submit({ kind: stage === 'ready' ? 'claim_mining' : 'start_mining' });
    }
  }

  private renderOrder(order: SupplyOrderView): void {
    const item = getItemDefinition(order.item).displayName;
    let row = this.orderRows.get(order.id);
    if (!row) {
      row = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = `${item} · 상자 (${order.chest.x}, ${order.chest.y})`;
      row.append(title, document.createElement('p'));
      this.ordersList.append(row);
      this.orderRows.set(order.id, row);
    }
    const complete = order.quantity >= order.target;
    const text = row.querySelector('p')!;
    text.textContent = order.chestPresent
      ? `${order.quantity}/${order.target}개 · ${complete ? '마감 가능' : `${order.target - order.quantity}개 부족`}`
      : '지정한 위치에 상자가 없어요.';
    const mode = `${complete}:${this.explored(order.chest)}`;
    if (row.dataset.mode === mode) return;
    row.dataset.mode = mode;
    row.querySelector('.board-order-actions')?.remove();
    const actions = document.createElement('div');
    actions.className = 'board-order-actions';
    if (this.explored(order.chest)) actions.append(this.mapButton(order.chest, `${item} 보급 상자`));
    const finish = control(complete ? '요청 마감' : '요청 취소', () => {
      if (complete || window.confirm(`${item} 보급 요청을 취소할까요? 상자 속 물품은 그대로 남아요.`)) {
        this.submit({ kind: complete ? 'close_order' : 'cancel_order', id: order.id });
      }
    });
    finish.dataset.boardSend = '';
    actions.append(finish);
    row.append(actions);
  }

  private mapButton(coord: TileCoord, label: string): HTMLButtonElement {
    const button = control('지도에서 보기', () => { this.dialog.close(); this.jump(coord, label); });
    button.setAttribute('aria-label', `${label} — 지도에서 보기`);
    return button;
  }
}
