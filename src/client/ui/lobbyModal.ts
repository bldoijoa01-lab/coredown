import {
  DIFFICULTY_MODIFIERS,
  GamePhase,
  type Difficulty,
  type TransportMode,
  type WorldSaveSnapshot,
  type WorldSlotMeta,
} from '../../core';
import { defaultWsUrl, RoomAccessError } from '../net/webSocketTransport';
import type { PlayerIdentity, WorldSaveStore } from '../storage/indexedDbStore';
import { getHudIconUrl } from './pixelUiSprites';

export type LobbyTab = 'create' | 'continue' | 'join' | 'import' | 'manage';
export type StartMode = 'local' | 'webrtc' | 'websocket';

export interface LobbySessionInfo {
  readonly mode: TransportMode;
  readonly roomCode: string | null;
  readonly playerCount: number;
  readonly worldName: string;
  readonly difficulty: Difficulty;
  readonly hardcore: boolean;
}

export interface LobbyCallbacks {
  hasSession?(): boolean;
  onSavedWorldsChanged?(): void;
  getIdentity(): PlayerIdentity;
  onIdentityChange(identity: PlayerIdentity): void;
  getCurrentSession(): LobbySessionInfo;
  onCreateWorld(opts: {
    worldName: string;
    seed: number;
    difficulty: Difficulty;
    hardcore: boolean;
    mode: StartMode;
    wsUrl: string;
    accessCode?: string;
  }): Promise<void>;
  onLoadWorld(worldId: string, mode: StartMode, wsUrl: string, accessCode?: string): Promise<void>;
  onJoinRoom(opts: {
    roomCode: string;
    mode: 'websocket' | 'webrtc';
    wsUrl: string;
    accessCode?: string;
  }): Promise<void>;
  onImportSnapshot(snapshot: WorldSaveSnapshot, mode: StartMode, wsUrl: string): Promise<void>;
  onSaveNow(): Promise<void>;
  onExportNow(): void;
  onCopyInviteLink(): Promise<boolean>;
}

export class LobbyModal {
  private readonly backdrop: HTMLElement;
  private readonly card: HTMLElement;
  private readonly store: WorldSaveStore;
  private readonly callbacks: LobbyCallbacks;

  public isOpen = false;
  private invited = false;
  private previousFocus: HTMLElement | null = null;
  private activeTab: LobbyTab = 'create';
  private savedWorlds: WorldSlotMeta[] = [];
  private statusText = '';
  private statusError = false;
  private accessError = '';
  private busy = false;

  private draftWorldName = '새 개척 기지';
  private draftSeed = String((Date.now() & 0x7fffffff) || 2026);
  private draftDifficulty: Difficulty = 'normal';
  private draftHardcore = false;
  private draftMode: StartMode = 'local';
  private draftWsUrl = defaultWsUrl();
  private draftJoinCode = '';
  private draftJoinMode: 'websocket' | 'webrtc' = 'websocket';

  constructor(root: HTMLElement, store: WorldSaveStore, callbacks: LobbyCallbacks) {
    this.store = store;
    this.callbacks = callbacks;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'lobby-backdrop';
    this.backdrop.setAttribute('role', 'dialog');
    this.backdrop.setAttribute('aria-modal', 'true');
    this.backdrop.setAttribute('aria-label', '월드 메뉴');
    this.backdrop.style.display = 'none';

    this.card = document.createElement('div');
    this.card.className = 'panel lobby-card';
    this.backdrop.appendChild(this.card);
    root.appendChild(this.backdrop);
  }

  public prefillJoin(roomCode: string, mode?: string | null): void {
    this.invited = true;
    this.draftJoinCode = roomCode.trim().toUpperCase().slice(0, 6);
    if (mode === 'webrtc' || mode === 'websocket') {
      this.draftJoinMode = mode;
    }
  }

  /** 첫 화면의 '친구와 방 만들기'에서 상시 서버 방 생성을 미리 고른다. */
  public prefillCreate(mode: StartMode): void {
    this.draftMode = mode;
  }

  public async open(tab?: LobbyTab): Promise<void> {
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (tab) this.activeTab = tab;
    this.isOpen = true;
    this.backdrop.style.display = 'flex';
    this.statusText = '';
    this.statusError = false;
    this.accessError = '';
    await this.refreshSaves();
    this.render();
    this.card.querySelector<HTMLElement>('button')?.focus();
  }

  public close(): void {
    this.isOpen = false;
    this.invited = false;
    this.accessError = '';
    const access = this.card.querySelector<HTMLInputElement>('#lobby-access-code');
    if (access) access.value = '';
    this.backdrop.style.display = 'none';
    if (this.previousFocus?.getClientRects().length) this.previousFocus.focus();
  }

  public async refreshSaves(): Promise<void> {
    this.savedWorlds = await this.store.listWorlds();
    if (this.isOpen && (this.activeTab === 'continue' || this.activeTab === 'manage')) {
      this.render();
    }
  }

  private setStatus(msg: string, isError = false): void {
    this.statusText = msg;
    this.statusError = isError;
    this.render();
  }

  private render(): void {
    const session = this.callbacks.getCurrentSession();
    const identity = this.callbacks.getIdentity();
    this.card.innerHTML = '';

    // Header
    const header = document.createElement('div');
    header.className = 'panel-header lobby-header';
    const titleWrap = document.createElement('div');
    titleWrap.innerHTML = this.invited
      ? '<span class="lobby-title">초대받은 방 합류</span>'
      : `<img class="hud-px-icon" src="${getHudIconUrl('core')}" alt="" style="vertical-align:middle;margin-right:6px" />` +
        `<span class="lobby-title">Coredown</span>` +
        `<span class="muted" style="margin-left:8px">멀티 로비 · 월드 저장</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-primary';
    closeBtn.textContent = this.callbacks.hasSession?.() === false ? '메인으로 (Esc)' : '계속 플레이 (Esc)';
    closeBtn.addEventListener('click', () => this.close());
    header.append(titleWrap, closeBtn);
    this.card.appendChild(header);

    // Current session bar
    const sessionBar = document.createElement('div');
    sessionBar.className = 'lobby-session-bar';
    const modeLabel =
      session.mode === 'websocket' ? 'WS 상시 서버' : session.mode === 'webrtc' ? 'WebRTC P2P' : '솔로';
    const roomPart = session.roomCode
      ? `<span class="room-code-pill">${session.roomCode}</span>`
      : '';
    const hcPart = session.hardcore ? ' · <span class="ing-missing">하드코어</span>' : '';
    const infoSpan = document.createElement('div');
    infoSpan.className = 'lobby-session-info';
    const worldLabel = document.createElement('strong'); worldLabel.textContent = session.worldName;
    infoSpan.innerHTML = ` · ${modeLabel}${roomPart} · ${DIFFICULTY_MODIFIERS[session.difficulty].label}${hcPart} · 인원 ${session.playerCount}/4`;
    infoSpan.prepend(worldLabel);

    const actionWrap = document.createElement('div');
    actionWrap.className = 'lobby-session-actions';
    if (session.roomCode) {
      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn btn-active';
      copyBtn.textContent = '초대 링크 복사';
      copyBtn.addEventListener('click', async () => {
        const ok = await this.callbacks.onCopyInviteLink();
        this.setStatus(ok ? `초대 링크가 복사되었습니다! (코드: ${session.roomCode})` : `방 코드: ${session.roomCode}`, !ok);
      });
      actionWrap.appendChild(copyBtn);
    }
    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn';
    saveBtn.textContent = '지금 저장';
    saveBtn.addEventListener('click', async () => {
      await this.callbacks.onSaveNow();
      await this.refreshSaves();
      this.setStatus('현재 월드를 IndexedDB에 저장했습니다.');
    });
    const exportBtn = document.createElement('button');
    exportBtn.className = 'btn';
    exportBtn.textContent = 'JSON 내보내기';
    exportBtn.addEventListener('click', () => {
      this.callbacks.onExportNow();
      this.setStatus('세이브 파일을 내려받았습니다.');
    });
    actionWrap.append(saveBtn, exportBtn);
    sessionBar.append(infoSpan, actionWrap);
    if (this.callbacks.hasSession?.() !== false) this.card.appendChild(sessionBar);

    // Tabs
    const tabRow = document.createElement('div');
    tabRow.className = 'lobby-tabs';
    const tabs: Array<[LobbyTab, string]> = [
      ['create', '새 월드 생성'],
      ['continue', `이어하기 (${this.savedWorlds.length})`],
      ['join', '코드 참가'],
      ['manage', '월드 관리'],
      ['import', '세이브 파일 불러오기'],
    ];
    for (const [id, label] of tabs) {
      const btn = document.createElement('button');
      btn.className = `btn ${this.activeTab === id ? 'btn-active' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.activeTab = id;
        this.statusText = '';
        this.accessError = '';
        if (id === 'continue' || id === 'manage') {
          void this.refreshSaves();
        }
        this.render();
      });
      tabRow.appendChild(btn);
    }
    if (!this.invited) this.card.appendChild(tabRow);

    // Status message
    if (this.statusText) {
      const status = document.createElement('div');
      status.className = `lobby-status ${this.statusError ? 'error' : 'ok'}`;
      status.textContent = this.statusText;
      this.card.appendChild(status);
    }

    // Tab body
    const body = document.createElement('div');
    body.className = 'lobby-body';
    if (this.activeTab === 'create') this.renderCreateTab(body, identity);
    else if (this.activeTab === 'continue' || this.activeTab === 'manage') this.renderContinueTab(body);
    else if (this.activeTab === 'join') this.renderJoinTab(body, identity);
    else this.renderImportTab(body);
    this.card.appendChild(body);
  }

  private renderCreateTab(container: HTMLElement, identity: PlayerIdentity): void {
    const grid = document.createElement('div');
    grid.className = 'lobby-form-grid';

    // World Name
    const nameInput = this.makeInput(this.draftWorldName, '월드 이름');
    nameInput.addEventListener('input', () => {
      this.draftWorldName = nameInput.value;
    });
    grid.appendChild(this.makeField('월드 이름', nameInput));

    // Nickname
    const nickInput = this.makeInput(identity.playerName, '닉네임');
    nickInput.maxLength = 20;
    nickInput.addEventListener('input', () => {
      this.callbacks.onIdentityChange({ ...identity, playerName: nickInput.value.trim() || identity.playerName });
    });
    grid.appendChild(this.makeField('내 닉네임', nickInput));

    // Seed + random button
    const seedWrap = document.createElement('div');
    seedWrap.className = 'lobby-inline';
    const seedInput = this.makeInput(this.draftSeed, '숫자 시드');
    seedInput.addEventListener('input', () => {
      this.draftSeed = seedInput.value;
    });
    const rndBtn = document.createElement('button');
    rndBtn.className = 'btn';
    rndBtn.textContent = '랜덤';
    rndBtn.addEventListener('click', () => {
      this.draftSeed = String(Math.floor(Math.random() * 9999999) + 1);
      seedInput.value = this.draftSeed;
    });
    seedWrap.append(seedInput, rndBtn);
    grid.appendChild(this.makeField('행성 시드', seedWrap));

    // Difficulty
    const diffSelect = document.createElement('select');
    diffSelect.className = 'lobby-input';
    (['easy', 'normal', 'hard'] as Difficulty[]).forEach((d) => {
      const opt = document.createElement('option');
      opt.value = d;
      const m = DIFFICULTY_MODIFIERS[d];
      opt.textContent = `${m.label} (적 ${m.enemyScale.toFixed(2)}x · 위협 ${m.threatScale.toFixed(2)}x · 주기 ${m.waveIntervalScale.toFixed(2)}x)`;
      if (this.draftDifficulty === d) opt.selected = true;
      diffSelect.appendChild(opt);
    });
    diffSelect.addEventListener('change', () => {
      this.draftDifficulty = diffSelect.value as Difficulty;
    });
    grid.appendChild(this.makeField('난이도 (인원 보정 자동 곱연산)', diffSelect));

    // Mode
    const modeSelect = document.createElement('select');
    modeSelect.className = 'lobby-input';
    const modes: Array<[StartMode, string]> = [
      ['local', '솔로 (로컬 즉시 시작)'],
      ['webrtc', 'WebRTC P2P 방장 호스트 (6자리 코드)'],
      ['websocket', '친구와 방 만들기 (상시 서버)'],
    ];
    for (const [val, text] of modes) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text;
      if (this.draftMode === val) opt.selected = true;
      modeSelect.appendChild(opt);
    }
    modeSelect.addEventListener('change', () => {
      this.draftMode = modeSelect.value as StartMode;
      this.accessError = '';
      this.render();
    });
    grid.appendChild(this.makeField('플레이 모드', modeSelect));

    // WS URL
    const wsInput = this.makeInput(this.draftWsUrl, 'ws://.../ws');
    wsInput.disabled = this.draftMode === 'local';
    wsInput.addEventListener('input', () => {
      this.draftWsUrl = wsInput.value;
    });
    grid.appendChild(this.makeField('시그널링 / WebSocket 주소', wsInput));
    const access = this.draftMode === 'websocket' ? this.addAccessField(grid) : undefined;

    container.appendChild(grid);

    // Hardcore toggle
    const hcLabel = document.createElement('label');
    hcLabel.className = 'lobby-checkbox';
    const hcCheck = document.createElement('input');
    hcCheck.type = 'checkbox';
    hcCheck.checked = this.draftHardcore;
    hcCheck.addEventListener('change', () => {
      this.draftHardcore = hcCheck.checked;
    });
    hcLabel.append(hcCheck, document.createTextNode(' 하드코어 모드 (코어 파괴 시 백업 복구 불가 · 영구 종료)'));
    container.appendChild(hcLabel);

    const startBtn = document.createElement('button');
    startBtn.className = `btn btn-primary lobby-cta ${this.busy ? 'btn-disabled' : ''}`;
    startBtn.textContent = this.busy ? '연결 중...' : '월드 생성 및 시작';
    startBtn.disabled = this.busy;
    startBtn.addEventListener('click', () => {
      void this.runConnection(access, accessCode => this.callbacks.onCreateWorld({
          worldName: this.draftWorldName.trim() || '새 개척 기지',
          seed: Math.abs(parseInt(this.draftSeed, 10) || (Date.now() & 0x7fffffff) || 2026),
          difficulty: this.draftDifficulty,
          hardcore: this.draftHardcore,
          mode: this.draftMode,
          wsUrl: this.draftWsUrl.trim() || defaultWsUrl(),
          accessCode,
      }), '월드 생성 실패');
    });
    container.appendChild(startBtn);
  }

  private renderContinueTab(container: HTMLElement): void {
    if (this.savedWorlds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.style.padding = '18px 8px';
      empty.textContent = '아직 저장된 월드가 없습니다. 상단의 [지금 저장] 또는 플레이 중 자동 저장(5분/웨이브 직후)을 기다려 보세요.';
      container.appendChild(empty);
      return;
    }

    const access = this.addAccessField(container);
    for (const meta of this.savedWorlds) {
      const row = document.createElement('div');
      row.className = 'save-row';
      const info = document.createElement('div');
      const phaseTxt =
        meta.phase === GamePhase.BaseSelection
          ? '기지 선정'
          : meta.phase === GamePhase.Victory
            ? '탈출 성공'
            : meta.phase === GamePhase.GameOver
              ? '게임 오버'
              : `웨이브 ${meta.waveNumber}`;
      const timeStr = meta.updatedAt ? new Date(meta.updatedAt).toLocaleString('ko-KR') : '';
      const rowName = document.createElement('div'); rowName.className = 'recipe-name'; rowName.textContent = `${meta.worldName}${meta.hardcore ? ' [하드코어]' : ''}`;
      const rowMeta = document.createElement('div'); rowMeta.className = 'recipe-ings'; rowMeta.textContent = `시드 ${meta.seed} · ${DIFFICULTY_MODIFIERS[meta.difficulty].label} · ${phaseTxt} · 백업 ${meta.backupCount}/3 · ${timeStr}`;
      info.append(rowName, rowMeta);

      const btns = document.createElement('div');
      btns.className = 'lobby-inline';
      const launch = (label: string, mode: StartMode, primary = false): HTMLButtonElement => {
        const b = document.createElement('button');
        b.className = `btn ${primary ? 'btn-primary' : ''}`;
        b.textContent = label;
        b.disabled = this.busy;
        b.addEventListener('click', () => {
          void this.runConnection(mode === 'websocket' ? access : undefined, accessCode =>
            this.callbacks.onLoadWorld(meta.worldId, mode, this.draftWsUrl.trim() || defaultWsUrl(), accessCode), '월드 불러오기 실패');
        });
        return b;
      };
      const expBtn = document.createElement('button');
      expBtn.className = 'btn';
      expBtn.textContent = '내보내기';
      expBtn.addEventListener('click', async () => {
        const snap = await this.store.loadWorld(meta.worldId);
        if (snap) {
          this.store.triggerJsonDownload(snap);
          this.setStatus(`'${meta.worldName}' 세이브 파일 내보내기 완료.`);
        }
      });
      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger';
      delBtn.textContent = '삭제';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`“${meta.worldName}”의 이 브라우저 저장본을 삭제할까요?`)) return;
        await this.store.deleteWorld(meta.worldId);
        await this.refreshSaves();
        this.callbacks.onSavedWorldsChanged?.();
        this.setStatus(`'${meta.worldName}' 저장 슬롯을 삭제했습니다.`);
      });

      btns.append(launch('솔로', 'local', true), launch('WebRTC', 'webrtc'), launch('WS', 'websocket'), expBtn, delBtn);
      row.append(info, btns);
      container.appendChild(row);
    }
  }

  private renderJoinTab(container: HTMLElement, identity: PlayerIdentity): void {
    const grid = document.createElement('div');
    grid.className = 'lobby-form-grid';

    const codeInput = this.makeInput(this.draftJoinCode, '예: A7K9P2');
    codeInput.maxLength = 6;
    codeInput.style.textTransform = 'uppercase';
    codeInput.style.letterSpacing = '3px';
    codeInput.style.fontWeight = '800';
    codeInput.addEventListener('input', () => {
      this.draftJoinCode = codeInput.value.toUpperCase();
    });
    grid.appendChild(this.makeField('6자리 방 코드', codeInput));

    const nickInput = this.makeInput(identity.playerName, '닉네임');
    nickInput.maxLength = 20;
    nickInput.addEventListener('input', () => {
      this.callbacks.onIdentityChange({ ...identity, playerName: nickInput.value.trim() || identity.playerName });
    });
    grid.appendChild(this.makeField('내 닉네임', nickInput));

    const modeSelect = document.createElement('select');
    modeSelect.className = 'lobby-input';
    const optWs = document.createElement('option');
    optWs.value = 'websocket';
    optWs.textContent = 'WebSocket 상시 서버 방 참가';
    optWs.selected = this.draftJoinMode === 'websocket';
    const optRtc = document.createElement('option');
    optRtc.value = 'webrtc';
    optRtc.textContent = 'WebRTC P2P 방 참가';
    optRtc.selected = this.draftJoinMode === 'webrtc';
    modeSelect.append(optWs, optRtc);
    modeSelect.addEventListener('change', () => {
      this.draftJoinMode = modeSelect.value as 'websocket' | 'webrtc';
      this.accessError = '';
      this.render();
    });
    if (!this.invited) grid.appendChild(this.makeField('접속 방식', modeSelect));

    const wsInput = this.makeInput(this.draftWsUrl, 'ws://.../ws');
    wsInput.addEventListener('input', () => {
      this.draftWsUrl = wsInput.value;
    });
    if (!this.invited) grid.appendChild(this.makeField('서버 / 시그널링 주소', wsInput));
    const access = this.draftJoinMode === 'websocket' ? this.addAccessField(grid) : undefined;

    container.appendChild(grid);

    const joinBtn = document.createElement('button');
    joinBtn.className = `btn btn-primary lobby-cta ${this.busy ? 'btn-disabled' : ''}`;
    joinBtn.textContent = this.busy ? '참가 중...' : '방 참가';
    joinBtn.disabled = this.busy;
    joinBtn.addEventListener('click', () => {
      const code = this.draftJoinCode.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        this.setStatus('6자리 방 코드를 입력해 주세요.', true);
        return;
      }
      void this.runConnection(access, accessCode => this.callbacks.onJoinRoom({
          roomCode: code,
          mode: this.draftJoinMode,
          wsUrl: this.draftWsUrl.trim() || defaultWsUrl(),
          accessCode,
      }), '방 참가 실패');
    });
    container.appendChild(joinBtn);
  }

  private renderImportTab(container: HTMLElement): void {
    const desc = document.createElement('div');
    desc.className = 'muted';
    desc.style.marginBottom = '10px';
    desc.textContent = '내보낸 JSON 세이브 파일을 선택해 검증 후 IndexedDB에 복원하고 바로 시작합니다.';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.className = 'lobby-input';
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const snap = await this.store.importSaveFile(text, this.callbacks.getIdentity());
        await this.callbacks.onImportSnapshot(snap, 'local', this.draftWsUrl.trim() || defaultWsUrl());
        this.close();
      } catch (err) {
        this.setStatus(err instanceof Error ? err.message : '세이브 파일 불러오기 실패', true);
      }
    });

    container.append(desc, fileInput);
  }

  private addAccessField(parent: HTMLElement): HTMLInputElement {
    const input = this.makeInput('', '숫자 4자리');
    input.id = 'lobby-access-code';
    input.type = 'password';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.maxLength = 4;
    input.disabled = this.busy;
    const field = this.makeField('공용 접속 코드', input);
    field.classList.add('lobby-access-field');
    const help = document.createElement('small');
    help.id = 'lobby-access-help';
    help.textContent = this.accessError || '운영자가 알려 준 코드예요. 상시 협동에서만 필요해요.';
    if (this.accessError) {
      help.setAttribute('role', 'alert');
      input.setAttribute('aria-invalid', 'true');
    }
    input.setAttribute('aria-describedby', help.id);
    field.appendChild(help);
    parent.appendChild(field);
    return input;
  }

  private async runConnection(
    field: HTMLInputElement | undefined,
    action: (accessCode?: string) => Promise<void>,
    fallback: string,
  ): Promise<void> {
    if (this.busy) return;
    const accessCode = field?.value;
    this.accessError = '';
    this.statusText = '';
    if (field && !/^[0-9]{4}$/.test(accessCode ?? '')) {
      this.accessError = '공용 접속 코드 4자리를 입력해 주세요.';
      this.render();
      this.card.querySelector<HTMLInputElement>('#lobby-access-code')?.focus();
      return;
    }
    if (field) field.value = '';
    this.busy = true;
    this.render();
    try {
      await action(accessCode);
      this.close();
    } catch (err) {
      if (err instanceof RoomAccessError) this.accessError = err.message;
      else {
        this.statusText = err instanceof Error ? err.message : fallback;
        this.statusError = true;
      }
    } finally {
      this.busy = false;
      if (this.isOpen) {
        this.render();
        if (this.accessError) this.card.querySelector<HTMLInputElement>('#lobby-access-code')?.focus();
      }
    }
  }

  private makeField(label: string, control: HTMLElement): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'lobby-field';
    const lbl = document.createElement('label');
    if (!control.id) control.id = `lobby-control-${label}`.replace(/\s/g, '-');
    lbl.htmlFor = control.id;
    lbl.className = 'inv-section-label';
    lbl.style.margin = '0 0 3px';
    lbl.style.display = 'block';
    lbl.textContent = label;
    wrap.append(lbl, control);
    return wrap;
  }

  private makeInput(value: string, placeholder: string): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'lobby-input';
    input.value = value;
    input.placeholder = placeholder;
    return input;
  }
}
