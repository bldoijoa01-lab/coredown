import { isTouchDevice } from '../input/touchControls';
import { UPDATE_NOTES, unseenNotes, type UpdateNote } from '../updateNotes';
import { DIFFICULTY_MODIFIERS, type WorldSlotMeta } from '../../core';
import type { LobbyTab } from './lobbyModal';
import { HAIRS, hairOf } from '../hair';
import { personShot } from '../three/portrait';
import type { GraphicsQuality } from '../render/atmosphereLayer';

export const SUITS = ['#e8eef6', '#e39965', '#e96f79', '#dfc66e', '#77bb94', '#78bcd7', '#a797d8', '#9ba6ba'];
export interface FlightProfile { suit: string; visor: string; master: number; sfx: number; ambient: number; mute: boolean; graphics: GraphicsQuality; shake: boolean; /** 나레이션과 교신을 소리 내어 읽을지. */ voice: boolean }
export const QUALITY_LABELS: Record<GraphicsQuality, string> = { low: '낮음', medium: '보통', high: '높음' };
export function readFlightProfile(): FlightProfile {
  const defaults = { suit: SUITS[0]!, visor: HAIRS[0].color, master: 1, sfx: 1, ambient: 1, mute: false, graphics: 'high' as GraphicsQuality, shake: true, voice: true };
  try {
    const saved = JSON.parse(localStorage.getItem('coredown-flight') ?? '{}');
    // 예전 설정에서 동적 조명을 끈 사람은 낮음으로 옮긴다.
    if (!saved.graphics && saved.lights === false) saved.graphics = 'low';
    const profile = { ...defaults, ...saved };
    profile.visor = hairOf(profile.visor).color;
    return profile;
  } catch { return defaults; }
}

export interface AccountControls {
  readonly name: string | null;
  register(name: string, pin: string): Promise<void>;
  login(name: string, pin: string): Promise<void>;
  logout(): Promise<void>;
  sync(): Promise<void>;
}

function button(text: string, click: () => void, css = 'btn'): HTMLButtonElement {
  const node = document.createElement('button'); node.type = 'button'; node.className = css; node.textContent = text;
  node.addEventListener('click', click); return node;
}

export class TitleScreen {
  readonly root = document.createElement('section');
  private readonly recent = document.createElement('section');
  private readonly pilot = document.createElement('strong');
  private readonly avatar = document.createElement('div');
  private readonly panel = document.createElement('dialog');
  private leaveTimer = 0;
  private invites = 0;
  private readonly inviteNotice = document.createElement('section');
  private readonly accountButton = button('계정', () => this.account());
  constructor(host: HTMLElement, readonly profile: FlightProfile, private readonly callbacks: {
    account: AccountControls; open(tab: LobbyTab): void; createRoom(): void; crew(): void; load(meta: WorldSlotMeta): Promise<void>; name(): string; rename(name: string): void; apply(): void;
  }) {
    this.root.className = 'flight-title';
    this.root.innerHTML = `<div class="flight-land" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="flight-shell"><header class="flight-wordmark"><span>개척 원정대 / 07</span><h1>COREDOWN<span>.</span></h1><p>외계 행성 협동 생존 디펜스</p><nav aria-label="메인 메뉴"></nav></header><aside class="flight-side"></aside></div><footer>비상 주파수 01 <span>●</span> 지표면 통신 대기 중 <b>v0.7</b></footer>`;
    const nav = this.root.querySelector('nav')!;
    const menus: [string, () => void][] = [
      ['새 게임 시작', () => callbacks.open('create')],
      ['이어하기', () => callbacks.open('continue')],
      ['함께하기', () => this.together()],
      ['설정', () => this.settings()],
    ];
    menus.forEach(([label, action], i) => {
      const control = button(label, action, 'flight-menu');
      control.dataset.index = String(i + 1).padStart(2, '0');
      control.setAttribute('aria-label', label);
      nav.append(control);
    });
    this.root.querySelector('footer')!.append(button('업데이트 내역', () => this.updates(UPDATE_NOTES), 'flight-footlink'), Object.assign(document.createElement('small'), { textContent: '음성·효과음 elevenlabs.io' }));
    const profileCard = document.createElement('section'); profileCard.className = 'flight-card flight-pilot';
    this.avatar.className = 'flight-avatar'; this.avatar.setAttribute('aria-hidden', 'true');
    const detail = document.createElement('div'); detail.append(this.pilot, button('외형 변경', () => this.appearance()), this.accountButton);
    profileCard.append(this.avatar, detail);
    this.recent.className = 'flight-card flight-recent';
    this.root.querySelector('.flight-side')!.append(profileCard, this.recent);
    this.panel.className = 'flight-dialog';
    this.inviteNotice.className = 'flight-card flight-invite';
    this.inviteNotice.setAttribute('role', 'status');
    this.inviteNotice.hidden = true;
    this.root.append(this.inviteNotice);
    host.append(this.root, this.panel);
    const hint = document.createElement('p'); hint.className = 'flight-sound-hint'; hint.textContent = '아무 곳이나 누르면 소리가 켜져요';
    this.root.append(hint);
    for (const type of ['pointerdown', 'keydown'] as const) document.addEventListener(type, () => hint.remove(), { once: true, capture: true });
    this.root.addEventListener('pointermove', (event) => {
      this.root.style.setProperty('--fx', `${(event.clientX / window.innerWidth - .5) * 24}px`);
      this.root.style.setProperty('--fy', `${(event.clientY / window.innerHeight - .5) * 16}px`);
    });
    this.sync(); this.setRecent();
  }
  get isOpen(): boolean { return !this.root.hidden; }
  /** 확인하지 않은 초대를 메뉴 숫자와 알림 카드로 보여 준다. */
  setInvites(invites: readonly { owner: string; name: string }[]): void {
    this.invites = invites.length;
    const menu = this.root.querySelector<HTMLButtonElement>('.flight-menu[aria-label^="함께하기"]')!;
    menu.textContent = invites.length ? `함께하기 · 새 초대 ${invites.length}` : '함께하기';
    menu.setAttribute('aria-label', menu.textContent);
    menu.classList.toggle('has-invite', invites.length > 0);
    const [first] = invites;
    this.inviteNotice.hidden = !first;
    if (!first) { this.inviteNotice.replaceChildren(); return; }
    const text = document.createElement('p');
    text.textContent = `${first.owner}님이 '${first.name}'에 초대했어요.`;
    this.inviteNotice.replaceChildren(text, button('보러 가기', () => this.callbacks.crew()));
  }
  get dialogOpen(): boolean { return this.panel.open; }
  /** 닫을 때는 메뉴가 먼저 빠지고 풍경이 게임 화면으로 녹아든다. */
  show(open: boolean): void {
    clearTimeout(this.leaveTimer);
    const leaving = !open && !this.root.hidden;
    this.root.classList.toggle('leaving', leaving);
    if (leaving) this.leaveTimer = window.setTimeout(() => { this.root.hidden = true; this.root.classList.remove('leaving'); }, 900);
    else this.root.hidden = !open;
    if (!open) this.panel.close();
    this.sync();
  }
  setRecent(meta?: WorldSlotMeta, subline?: string): void {
    const label = document.createElement('small'); label.textContent = '최근 출격 기록';
    const title = document.createElement('h2'); title.textContent = meta?.worldName ?? '아직 착륙 기록이 없어요';
    const detail = document.createElement('p'); detail.setAttribute('role', 'status'); detail.textContent = meta ? `${subline ?? '저장 월드'} · ${DIFFICULTY_MODIFIERS[meta.difficulty].label}\n${new Date(meta.updatedAt).toLocaleString('ko-KR', {dateStyle:'medium',timeStyle:'short'})}` : '코어를 설치하기 전까지는 습격이 없어요. 먼저 주변을 둘러보세요.';
    this.recent.replaceChildren(label, title, detail);
    if (meta) {
      const load = button('바로 이어하기', () => {
        load.disabled = true;
        void this.callbacks.load(meta).catch(() => { detail.textContent = '바로 이어가지 못했어요. 이어하기에서 이 월드를 다시 선택해 주세요.'; }).finally(() => { load.disabled = false; });
      }); this.recent.append(load);
    }
  }
  /** 친구와 하는 세 가지 길을 한곳에 모은다. */
  private together(): void {
    this.open('함께하기');
    const choices: [string, string, () => void][] = [
      [this.invites ? `열린 방 · 새 초대 ${this.invites}` : '열린 방', '지금 있는 방을 보고 바로 들어가요. 새로 만들 수도 있어요.', () => this.callbacks.crew()],
      ['방 만들기', '방 코드나 초대 링크를 보내 바로 같이 해요.', () => this.callbacks.createRoom()],
      ['코드로 참가', '친구에게 받은 방 코드로 들어가요.', () => this.callbacks.open('join')],
    ];
    for (const [label, note, action] of choices) {
      const choice = button(label, () => { this.panel.close(); action(); }, 'btn flight-choice');
      const detail = document.createElement('small'); detail.textContent = note;
      choice.append(detail);
      this.panel.append(choice);
    }
  }
  account(): void {
    const account = this.callbacks.account;
    this.open('계정');
    const status = document.createElement('p'); status.setAttribute('role', 'status');
    const run = (control: HTMLButtonElement, action: () => Promise<void>, done: () => void) => {
      control.disabled = true; status.textContent = '연결 중…';
      void action().then(done, (error: unknown) => { status.textContent = error instanceof Error ? error.message : '다시 시도해 주세요.'; })
        .finally(() => { control.disabled = false; this.sync(); });
    };
    if (account.name) {
      const info = document.createElement('p'); info.textContent = `'${account.name}'(으)로 로그인 중이에요. 저장한 월드는 다른 기기에서도 이어져요.`;
      const sync = button('지금 동기화', () => run(sync, () => account.sync(), () => { status.textContent = '동기화했어요.'; }));
      const out = button('로그아웃', () => run(out, () => account.logout(), () => this.account()));
      this.panel.append(info, sync, out, status);
      return;
    }
    const info = document.createElement('p'); info.textContent = '이름과 숫자 4자리만 있으면 돼요. 다른 기기에서 로그인하면 이어서 할 수 있어요. 다른 곳에서 쓰는 비밀번호는 넣지 마세요.';
    const field = (text: string, type: string, max: number, auto: AutoFill) => {
      const label = document.createElement('label'); label.textContent = text;
      const input = document.createElement('input'); input.className = 'lobby-input'; input.type = type; input.maxLength = max; input.autocomplete = auto; input.spellcheck = false;
      label.append(input); return { label, input };
    };
    const name = field('이름', 'text', 12, 'username');
    const pin = field('비밀번호 (숫자 4자리)', 'password', 4, 'current-password'); pin.input.inputMode = 'numeric';
    const submit = (control: HTMLButtonElement, action: (name: string, pin: string) => Promise<void>) =>
      run(control, () => action(name.input.value.trim(), pin.input.value), () => this.account());
    const login = button('로그인', () => submit(login, (n, p) => account.login(n, p)));
    const register = button('회원가입', () => submit(register, (n, p) => account.register(n, p)));
    pin.input.addEventListener('keydown', (event) => { if (event.key === 'Enter') submit(login, (n, p) => account.login(n, p)); });
    this.panel.append(info, name.label, pin.label, login, register, status);
  }
  private shot(): HTMLCanvasElement { return personShot(this.profile.suit, this.profile.visor, {}, 0.35, 96, 120); }
  private sync(): void {
    this.accountButton.textContent = this.callbacks.account.name ? '계정 · 로그인됨' : '로그인 · 회원가입';
    this.pilot.textContent = this.callbacks.name();
    this.avatar.replaceChildren(this.shot());
  }
  save(): void { localStorage.setItem('coredown-flight', JSON.stringify(this.profile)); this.callbacks.apply(); this.sync(); }
  /** 마지막으로 본 뒤에 나온 내역이 있으면 한 번만 띄운다. 처음 온 플레이어에게는 다음 업데이트부터 보여 준다. */
  showNewUpdates(returning: boolean): void {
    if (!returning) { this.markUpdatesSeen(); return; }
    let seen = 0;
    try { seen = Number(localStorage.getItem('coredown-seen-update')) || 0; } catch { /* 저장소를 못 쓰면 매번 보여 준다. */ }
    const notes = unseenNotes(seen);
    if (notes.length > 0) this.updates(notes);
  }
  private updates(notes: readonly UpdateNote[]): void {
    this.open('업데이트 내역');
    for (const note of notes) {
      const heading = document.createElement('h3'); heading.textContent = `${note.title} · ${note.date}`;
      const list = document.createElement('ul');
      for (const text of note.items) { const item = document.createElement('li'); item.textContent = text; list.append(item); }
      this.panel.append(heading, list);
    }
    this.markUpdatesSeen();
  }
  private markUpdatesSeen(): void {
    try { localStorage.setItem('coredown-seen-update', String(UPDATE_NOTES[0].id)); } catch { /* 다음에 다시 보여 준다. */ }
  }
  private open(label: string): void {
    const heading = document.createElement('h2'); heading.id = 'flight-dialog-title'; heading.textContent = label;
    this.panel.setAttribute('aria-labelledby', heading.id);
    this.panel.replaceChildren(heading, button('닫기', () => this.panel.close(), 'btn flight-close'));
    if (!this.panel.open) this.panel.showModal();
  }
  appearance(): void {
    this.open('개척자 외형');
    const preview = this.avatar.cloneNode() as HTMLElement; preview.append(this.shot());
    const label = document.createElement('label'); label.textContent = '닉네임';
    const nick = document.createElement('input'); nick.className = 'lobby-input'; nick.value = this.callbacks.name(); nick.maxLength = 20; nick.name = 'callsign'; nick.autocomplete = 'off'; nick.spellcheck = false;
    nick.addEventListener('change', () => { this.callbacks.rename(nick.value.trim() || this.callbacks.name()); this.sync(); });
    label.append(nick); this.panel.append(preview, label);
    for (const [key, colors, name] of [['suit', SUITS, '옷'], ['visor', HAIRS.map((hair) => hair.color), '머리']] as const) {
      const field = document.createElement('fieldset'); const legend = document.createElement('legend'); legend.textContent = name; field.append(legend);
      colors.forEach((color, i) => {
        const control = button(`${name} 색상 ${i + 1}`, () => {
          this.profile[key] = color; this.save(); preview.replaceChildren(this.shot());
          field.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === control)));
        }, 'flight-swatch');
        control.setAttribute('aria-label', control.textContent!); control.setAttribute('aria-pressed', String(this.profile[key] === color)); control.style.background = color; control.textContent = ''; field.append(control);
      }); this.panel.append(field);
    }
  }
  settings(): void {
    this.open('비행 환경 설정');
    for (const [key, name] of [['master', '전체 음량'], ['sfx', '효과음'], ['ambient', '배경음']] as const) {
      const label = document.createElement('label'); label.textContent = name;
      const control = document.createElement('input'); control.type = 'range'; control.min = '0'; control.max = '1'; control.step = '.05'; control.value = String(this.profile[key]);
      control.addEventListener('input', () => { this.profile[key] = Number(control.value); this.save(); }); label.append(control); this.panel.append(label);
    }
    for (const [key, name] of [['mute', '음소거'], ['voice', '나레이션 음성 (elevenlabs.io)'], ['shake', '화면 흔들림']] as const) {
      const label = document.createElement('label'); const control = document.createElement('input'); control.type = 'checkbox'; control.checked = this.profile[key];
      control.addEventListener('change', () => { this.profile[key] = control.checked; this.save(); }); label.append(control, name); this.panel.append(label);
    }
    const quality = document.createElement('label'); quality.textContent = '그래픽 품질';
    const select = document.createElement('select');
    for (const [value, text] of Object.entries(QUALITY_LABELS)) select.add(new Option(text, value));
    select.value = this.profile.graphics;
    select.addEventListener('change', () => { this.profile.graphics = select.value as GraphicsQuality; this.save(); });
    quality.append(select); this.panel.append(quality);
    const help = document.createElement('p'); help.textContent = isTouchDevice() ? '왼쪽 조이스틱으로 이동 · 화면을 눌러 채집·공격 · 오른쪽 버튼으로 상호작용·구르기' : '이동 WASD · 구르기 Shift · 채집·공격 좌클릭(F) · 상호작용 우클릭(G) · 가방 E · 지도 M · 안내서 B · 오버레이 F1~F4 · 메뉴 Esc'; this.panel.append(help);
  }
}
