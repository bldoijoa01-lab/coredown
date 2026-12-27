import { DIFFICULTY_MODIFIERS, type Difficulty } from '../../core';
import type { CrewAuth, CrewAvatar, CrewRoomView, OpenRoomView } from '../../core/net/crew';
import { crewRequest, type CrewRooms } from '../net/crewRequest';
import { WebSocketTransport, type WaitingEntry } from '../net/webSocketTransport';
import { WaitingDeck } from './waitingDeck';

export interface CrewPanelHooks {
  auth(): CrewAuth | null;
  login(): void;
  colors(): { suit: string; visor: string };
  /** 방 목록을 화면에 보여 줬다. 새 초대 표시를 지운다. */
  seen(rooms: readonly { readonly code: string }[]): void;
  entered(transport: WebSocketTransport, roomName: string): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', css = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  if (css) node.className = css;
  return node;
}

/** '열린 방' 목록과 시작 전 대기실. */
export class CrewPanel {
  private readonly dialog = el('dialog', '', 'flight-dialog crew-dialog');
  private readonly status = el('p');
  private waiting: WaitingEntry | null = null;
  private rooms: readonly CrewRoomView[] = [];
  private others: readonly OpenRoomView[] = [];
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
  refresh({ rooms, open }: CrewRooms): void {
    const auth = this.hooks.auth();
    if (!auth || !this.dialog.open || this.waiting || this.busy) return;
    const sign = (mine: readonly CrewRoomView[], others: readonly OpenRoomView[]) =>
      JSON.stringify([mine.map((room) => [room.code, room.started, room.present]), others]);
    if (sign(rooms, open) === sign(this.rooms, this.others) || this.dialog.querySelector('[data-sure]') || [...this.dialog.querySelectorAll('input')].some((input) => input.value)) return;
    this.rooms = rooms;
    this.others = open;
    this.renderList(auth);
  }

  open(): void {
    const auth = this.hooks.auth();
    this.status.textContent = '';
    if (!auth) {
      this.frame('열린 방', el('p', '방을 보고 들어가려면 먼저 로그인해 주세요.'),
        this.button('로그인 · 회원가입', () => { this.dialog.close(); this.hooks.login(); }));
      return;
    }
    this.rooms = [];
    this.others = [];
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
    void crewRequest(request).then(({ rooms, open }) => {
      this.rooms = rooms;
      this.others = open;
      this.status.textContent = '';
      if (this.dialog.open && !this.waiting) this.renderList(auth);
    }, (error: Error) => { this.status.textContent = error.message; })
      .finally(() => { this.busy = false; });
  }

  private renderList(auth: CrewAuth): void {
    this.dialog.classList.remove('in-lobby');
    this.deck.stop();
    this.hooks.seen(this.rooms);
    const body: HTMLElement[] = [el('p', '누구나 보고 들어올 수 있는 방이에요. 한번 만들면 계속 남아 있어요.')];
    if (this.rooms.length) body.push(el('h3', '내가 하던 방'));
    for (const room of this.rooms) body.push(this.card(auth, room));
    if (this.others.length) body.push(el('h3', '들어갈 수 있는 방'));
    for (const room of this.others) body.push(this.openCard(auth, room));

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
    this.frame('열린 방', ...body);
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

  private openCard(auth: CrewAuth, room: OpenRoomView): HTMLElement {
    const card = el('section', '', 'crew-card');
    const state = `${room.started ? '진행 중' : '시작 전 · 대기실'} · 방장 ${room.owner} · ${room.online ? `${room.online}명 접속 중` : '지금은 비어 있음'}`;
    card.append(el('h3', room.name), el('small', state), el('div'));
    card.lastElementChild!.append(this.button(room.started ? '들어가기' : '대기실 입장', () => this.enter(auth, room)));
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

  private enter(auth: CrewAuth, room: CrewRoomView | OpenRoomView): void {
    if (this.waiting) return;
    this.status.textContent = '연결 중…';
    const waiting = WebSocketTransport.enterCrew(auth, room.code, (view) => {
      if (this.waiting === waiting) this.renderLobby(auth.name, view);
    }, (name, avatar) => {
      if (this.waiting === waiting) this.deck.set(name, avatar);
    });
    this.waiting = waiting;
    void waiting.ready.then((transport) => {
      if (this.waiting !== waiting) { transport.dispose(); return; }
      this.waiting = null;
      this.deck.stop();
      this.dialog.close();
      this.hooks.seen([room]);
      this.hooks.entered(transport, room.name);
    }, (error: Error) => {
      if (this.waiting !== waiting) return;
      this.waiting = null;
      this.renderList(auth);
      this.status.textContent = error.message;
    });
  }

  /** 방 코드로 모이는 방의 대기실. 이미 시작한 방이면 대기실 없이 바로 이어진다. `invite`는 초대 링크를 복사하고 됐는지 알려 준다. */
  gather(open: (onRoom: (room: CrewRoomView) => void, onMove: (name: string, avatar: CrewAvatar) => void) => WaitingEntry, on: { shown(): void; invite(code: string): Promise<boolean> }): { ready: Promise<{ ws: WebSocketTransport; waited: boolean }>; cancel(): void } {
    let waited = false;
    const entry = open((room) => {
      if (this.waiting !== entry) return;
      if (!waited) { waited = true; on.shown(); }
      this.renderLobby(room.me ?? room.owner, room, on.invite);
    }, (name, avatar) => { if (this.waiting === entry) this.deck.set(name, avatar); });
    this.waiting = entry;
    const ready = entry.ready.then((ws) => {
      if (this.waiting !== entry) { ws.dispose(); throw new Error('대기실에서 나왔어요.'); }
      this.waiting = null;
      this.dialog.close();
      return { ws, waited };
    }, (error: Error) => {
      const left = this.waiting !== entry;
      if (!left) { this.waiting = null; this.dialog.close(); }
      throw left ? new Error('대기실에서 나왔어요.') : error;
    });
    return { ready, cancel: () => { if (this.waiting === entry) this.waiting = null; entry.cancel(); } };
  }

  private renderLobby(me: string, room: CrewRoomView, invite?: (code: string) => Promise<boolean>): void {
    if (!invite) this.hooks.seen([room]);
    if (!this.deck.running) this.deck.start(me, this.hooks.colors(), (avatar) => this.waiting?.move(avatar));
    this.deck.keep(room.present);
    const members = el('ul', '', 'crew-members');
    for (const name of room.members) members.append(el('li', `${room.present.includes(name) ? '●' : '○'} ${name}${name === room.owner ? ' (방장)' : ''}`, room.present.includes(name) ? 'here' : ''));
    const body: HTMLElement[] = [this.deck.canvas, el('p', `지금 ${room.present.length}명이 기다리고 있어요. WASD·방향키나 바닥을 눌러 돌아다녀요.`), members];
    if (invite) {
      const line = el('div', '', 'crew-code'), copy = this.button('초대 링크 복사', () => { void invite(room.code).then((ok) => { copy.textContent = ok ? '복사했어요' : '코드를 알려 주세요'; }); });
      line.append(el('span', '방 코드'), el('b', room.code), copy);
      body.push(line);
    }
    if (room.owner === me) {
      const start = this.button(room.present.length > 1 ? `${room.present.length}명이 함께 출발` : '혼자 출발', () => { start.disabled = true; this.waiting?.start(); });
      start.classList.add('crew-start');
      body.push(start, el('p', '지금 모인 사람은 한 구조선을 타고 처음부터 함께해요. 나중에 온 친구는 혼자 배운 뒤 합류해요.'));
    } else body.push(el('p', `${room.owner}님이 출발하면 한 구조선을 타고 함께 시작해요.`));
    this.status.textContent = '';
    this.dialog.classList.add('in-lobby');
    this.frame(`대기실 · ${room.name}`, ...body);
  }
}
