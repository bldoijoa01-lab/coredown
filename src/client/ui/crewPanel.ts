import { DIFFICULTY_MODIFIERS, type Difficulty } from '../../core';
import type { CrewAuth, CrewRoomView } from '../../core/net/crew';
import { crewRequest } from '../net/crewRequest';
import { WebSocketTransport } from '../net/webSocketTransport';
import { WaitingDeck } from './waitingDeck';

export interface CrewPanelHooks {
  auth(): CrewAuth | null;
  login(): void;
  colors(): { suit: string; visor: string };
  /** 방 목록을 화면에 보여 줬다. 새 초대 표시를 지운다. */
  seen(rooms: readonly CrewRoomView[]): void;
  entered(transport: WebSocketTransport, roomName: string): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', css = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  if (css) node.className = css;
  return node;
}

/** '우리 방' 목록과 시작 전 대기실. */
export class CrewPanel {
  private readonly dialog = el('dialog', '', 'flight-dialog crew-dialog');
  private readonly status = el('p');
  private waiting: ReturnType<typeof WebSocketTransport.enterCrew> | null = null;
  private rooms: readonly CrewRoomView[] = [];
  private busy = false;
  private readonly deck = new WaitingDeck();

  constructor(host: HTMLElement, private readonly hooks: CrewPanelHooks) {
    this.status.setAttribute('role', 'status');
    this.dialog.addEventListener('close', () => {
      this.waiting?.cancel();
      this.waiting = null;
      this.deck.stop();
    });
    host.append(this.dialog);
  }

  get isOpen(): boolean { return this.dialog.open; }

  /** 목록을 보는 중에 방이 새로 생기면 다시 그린다. 입력 중인 칸은 건드리지 않는다. */
  refresh(rooms: readonly CrewRoomView[]): void {
    const auth = this.hooks.auth();
    if (!auth || !this.dialog.open || this.waiting || this.busy) return;
    const codes = (list: readonly CrewRoomView[]) => list.map((room) => room.code).join();
    if (codes(rooms) === codes(this.rooms) || [...this.dialog.querySelectorAll('input')].some((input) => input.value)) return;
    this.rooms = rooms;
    this.renderList(auth);
  }

  open(): void {
    const auth = this.hooks.auth();
    this.status.textContent = '';
    if (!auth) {
      this.frame('우리 방', el('p', '친구를 이름으로 초대하려면 먼저 로그인해 주세요. 친구도 계정이 있어야 해요.'),
        this.button('로그인 · 회원가입', () => { this.dialog.close(); this.hooks.login(); }));
      return;
    }
    this.rooms = [];
    this.renderList(auth);
    this.run({ type: 'crew_list', auth }, auth);
  }

  private button(text: string, click: () => void): HTMLButtonElement {
    const node = el('button', text, 'btn');
    node.type = 'button';
    node.addEventListener('click', click);
    return node;
  }

  private frame(title: string, ...body: HTMLElement[]): void {
    const close = this.button('닫기', () => this.dialog.close());
    close.classList.add('flight-close');
    this.dialog.setAttribute('aria-label', title);
    this.dialog.replaceChildren(el('h2', title), close, ...body, this.status);
    if (!this.dialog.open) this.dialog.showModal();
  }

  private run(request: Parameters<typeof crewRequest>[0], auth: CrewAuth): void {
    if (this.busy) return;
    this.busy = true;
    this.status.textContent = '연결 중…';
    void crewRequest(request).then((rooms) => {
      this.rooms = rooms;
      this.status.textContent = '';
      if (this.dialog.open && !this.waiting) this.renderList(auth);
    }, (error: Error) => { this.status.textContent = error.message; })
      .finally(() => { this.busy = false; });
  }

  private renderList(auth: CrewAuth): void {
    this.dialog.classList.remove('in-lobby');
    this.deck.stop();
    this.hooks.seen(this.rooms);
    const body: HTMLElement[] = [el('p', '초대한 친구만 들어오는 방이에요. 한번 만들면 계속 남아 있어요.')];
    for (const room of this.rooms) body.push(this.card(auth, room));

    const form = el('form', '', 'crew-form');
    const name = el('input', '', 'lobby-input');
    name.maxLength = 24;
    name.placeholder = `${auth.name}의 방`;
    name.setAttribute('aria-label', '새 방 이름');
    const difficulty = el('select');
    difficulty.setAttribute('aria-label', '난이도');
    for (const [value, spec] of Object.entries(DIFFICULTY_MODIFIERS)) difficulty.add(new Option(spec.label, value));
    difficulty.value = 'normal';
    const make = el('button', '새 방 만들기', 'btn');
    form.append(name, difficulty, make);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.run({ type: 'crew_create', auth, worldName: name.value, difficulty: difficulty.value as Difficulty }, auth);
    });
    body.push(form);
    this.frame('우리 방', ...body);
  }

  private card(auth: CrewAuth, room: CrewRoomView): HTMLElement {
    const owner = room.owner === auth.name;
    const card = el('section', '', 'crew-card');
    card.append(el('h3', room.name), el('small', room.started ? '진행 중' : '시작 전 · 대기실'), this.members(auth, room));
    const actions = el('div');
    actions.append(this.button(room.started ? '들어가기' : '대기실 입장', () => this.enter(auth, room)));
    const leave = this.button(owner ? '방 없애기' : '나가기', () => {
      // 되돌릴 수 없어 한 번 더 누르게 한다.
      if (leave.dataset.sure) this.run({ type: 'crew_edit', auth, roomCode: room.code, op: 'remove', friend: auth.name }, auth);
      else { leave.dataset.sure = '1'; leave.textContent = owner ? '정말 없애기' : '정말 나가기'; }
    });
    actions.append(leave);
    card.append(actions);
    if (owner) card.append(this.inviteForm(auth, room));
    return card;
  }

  private members(auth: CrewAuth, room: CrewRoomView): HTMLElement {
    const list = el('ul', '', 'crew-members');
    for (const member of room.members) {
      const here = room.present.includes(member);
      const item = el('li', `${here ? '●' : '○'} ${member}${member === room.owner ? ' (방장)' : ''}`, here ? 'here' : '');
      if (room.owner === auth.name && member !== auth.name) {
        const kick = this.button('빼기', () => this.run({ type: 'crew_edit', auth, roomCode: room.code, op: 'remove', friend: member }, auth));
        kick.setAttribute('aria-label', `${member} 빼기`);
        item.append(kick);
      }
      list.append(item);
    }
    return list;
  }

  private inviteForm(auth: CrewAuth, room: CrewRoomView): HTMLElement {
    const form = el('form', '', 'crew-form');
    const friend = el('input', '', 'lobby-input');
    friend.maxLength = 12;
    friend.placeholder = '친구 닉네임';
    friend.setAttribute('aria-label', '초대할 친구 닉네임');
    friend.autocomplete = 'off';
    form.append(friend, el('button', '초대', 'btn'));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (friend.value.trim()) this.run({ type: 'crew_edit', auth, roomCode: room.code, op: 'invite', friend: friend.value.trim() }, auth);
    });
    return form;
  }

  private enter(auth: CrewAuth, room: CrewRoomView): void {
    if (this.waiting) return;
    this.status.textContent = '연결 중…';
    const waiting = WebSocketTransport.enterCrew(auth, room.code, (view) => {
      if (this.waiting === waiting) this.renderLobby(auth, view);
    }, (name, avatar) => {
      if (this.waiting === waiting) this.deck.set(name, avatar);
    });
    this.waiting = waiting;
    void waiting.ready.then((transport) => {
      if (this.waiting !== waiting) { transport.dispose(); return; }
      this.waiting = null;
      this.deck.stop();
      this.dialog.close();
      this.hooks.entered(transport, room.name);
    }, (error: Error) => {
      if (this.waiting !== waiting) return;
      this.waiting = null;
      this.renderList(auth);
      this.status.textContent = error.message;
    });
  }

  private renderLobby(auth: CrewAuth, room: CrewRoomView): void {
    if (!this.deck.running) this.deck.start(auth.name, this.hooks.colors(), (avatar) => this.waiting?.move(avatar));
    this.deck.keep(room.present);
    const members = this.members(auth, room);
    // 대기실에서는 내보내기 대신 모인 사람만 보여 준다.
    members.querySelectorAll('button').forEach((node) => node.remove());
    const body: HTMLElement[] = [this.deck.canvas, el('p', `지금 ${room.present.length}명이 기다리고 있어요. WASD·방향키나 바닥을 눌러 돌아다녀요.`), members];
    if (room.owner === auth.name) {
      const start = this.button('다 같이 시작', () => { start.disabled = true; this.waiting?.start(); });
      start.classList.add('crew-start');
      body.push(start, el('p', '아직 안 온 친구는 나중에 들어와도 함께할 수 있어요.'));
    } else body.push(el('p', `${room.owner}님이 시작하면 함께 착륙해요.`));
    this.status.textContent = '';
    this.dialog.classList.add('in-lobby');
    this.frame(`대기실 · ${room.name}`, ...body);
  }
}
