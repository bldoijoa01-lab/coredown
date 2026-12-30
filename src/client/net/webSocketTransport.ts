import type { FocusKind, GatherPick } from '../../core';
import type { AbilityId } from '../../core';
import type { ResearchId } from '../../core';
import type { Forge } from '../../core';
import { MovementPredictor } from '../../core/net/movementPrediction';
import type { MoveAmount } from '../../core/items/inventory';
import type { SlotRef } from '../../core/simulation/playerState';
import {
  CraftResult,
  GameSimulation,
  applyStatePacket,
  deserializeSimulation,
  type ClientToHostMessage,
  type ConnectionState,
  type Difficulty,
  type GameSimulationOptions,
  type HostToClientMessage,
  type IGameTransport,
  type ItemId,
  type PlayerAction,
  type PlayerInputState,
  type SignalMessage,
  type TransportMode,
  type WorldSaveSnapshot,
} from '../../core';
import type { CrewAuth, CrewAvatar, CrewRoomView } from '../../core/net/crew';
import { ROOM_JOURNAL_LIMIT, type RoomJournalEntry, type RoomJournalWelcome } from '../../core/net/roomJournal';
import type { RoomBoardCommand, RoomBoardView } from '../../core/net/roomBoard';

export function defaultWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

// The public player ID is visible to teammates. This separate browser key is not.
function getPlayerKey(url: string, playerId: string): string | undefined {
  try {
    const endpoint = new URL(url, window.location.href);
    const storageKey = `coredown:room-player:${endpoint.host}${endpoint.pathname}:${playerId}`;
    const stored = localStorage.getItem(storageKey);
    if (stored && /^[0-9a-f]{64}$/.test(stored)) return stored;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(storageKey, key);
    return key;
  } catch {
    // Do not create an identity that cannot be resumed after the tab closes.
    return undefined;
  }
}

export interface WsCreateOptions {
  wsUrl?: string;
  playerId: string;
  playerName: string;
  worldName?: string;
  seed?: number;
  difficulty?: Difficulty;
  hardcore?: boolean;
  initialSnapshot?: WorldSaveSnapshot;
}

export interface WsJoinOptions {
  wsUrl?: string;
  roomCode: string;
  playerId: string;
  playerName: string;
}

/** 대기실을 거치는 입장. `ready`는 시작했을 때 이뤄진다. */
export interface WaitingEntry {
  readonly ready: Promise<WebSocketTransport>;
  start(): void;
  move(avatar: CrewAvatar): void;
  cancel(): void;
}

/** 서버가 입장을 거절했다. 같은 요청을 되풀이해도 소용없다. */
export class RoomRefusedError extends Error {}

/** 같은 사람이 다른 창에서 들어와 이 연결이 밀려났을 때 서버가 보내는 이유. */
const REPLACED_REASON = 'Reconnected elsewhere';
/** 서버는 초당 20번 상태를 보낸다. 이만큼 조용하면 닫힘 신호 없이 끊긴 것으로 본다. */
const SILENCE_LIMIT_MS = 8000;

export class WebSocketTransport implements IGameTransport {
  public readonly mode: TransportMode = 'websocket';
  public readonly roomCode: string;
  public readonly localPlayerId: string;
  public connectionState: ConnectionState = 'connected';

  private readonly socket: WebSocket;
  private sim: GameSimulation;
  private sendAccumulator = 0;
  private pendingDiscrete = false;
  private latestInput: PlayerInputState | null = null;
  private onDisconnectCb?: (reason: 'lost' | 'replaced') => void;
  private lastMessageAt = performance.now();
  private lastTickAt = performance.now();
  private onJournalEntry?: (entry: RoomJournalEntry) => void;
  private onBoard?: (board: RoomBoardView) => void;
  private onBoardResult?: (error?: string) => void;

  private constructor(
    socket: WebSocket,
    roomCode: string,
    localPlayerId: string,
    sim: GameSimulation,
    public readonly journal?: RoomJournalWelcome,
    public readonly board?: RoomBoardView,
    /** '열린 방'이면 있다. */
    public readonly crew?: { landing: boolean },
    /** 끊기거나 새로고침한 뒤 같은 방으로 돌아갈 때 쓴다. */
    public readonly wsUrl?: string,
  ) {
    this.socket = socket;
    this.roomCode = roomCode;
    this.localPlayerId = localPlayerId;
    this.sim = sim;

    socket.addEventListener('message', (ev) => {
      this.lastMessageAt = performance.now();
      this.handleServerMessage(String(ev.data));
    });
    // 오류 뒤에는 항상 close가 따라오므로 여기 한 곳에서만 처리한다.
    socket.addEventListener('close', (ev) => this.drop(ev.reason === REPLACED_REASON ? 'replaced' : 'lost'));
  }

  private drop(reason: 'lost' | 'replaced'): void {
    if (this.connectionState === 'disconnected') return;
    this.connectionState = 'disconnected';
    this.onDisconnectCb?.(reason);
  }

  /** 직접 나간 것이 아니라 연결이 끊겼을 때 한 번 부른다. */
  public onDisconnected(cb: (reason: 'lost' | 'replaced') => void): void {
    this.onDisconnectCb = cb;
  }

  public subscribeJournal(callback: (entry: RoomJournalEntry) => void): void {
    this.onJournalEntry = callback;
  }

  public subscribeBoard(update: (board: RoomBoardView) => void, result: (error?: string) => void): void {
    this.onBoard = update;
    this.onBoardResult = result;
    this.socket.addEventListener('close', () => result('연결이 끊겼어요. 다시 연결되면 시도해 주세요.'), { once: true });
  }

  public sendBoardCommand(command: RoomBoardCommand): void {
    if (this.socket.readyState !== WebSocket.OPEN) {
      this.onBoardResult?.('연결이 끊겼어요. 다시 연결되면 시도해 주세요.');
      return;
    }
    this.sendClientMsg({ type: 'board_command', command });
  }

  public static async createRoom(opts: WsCreateOptions): Promise<WebSocketTransport> {
    const url = (opts.wsUrl && opts.wsUrl.trim()) || defaultWsUrl();
    const createMsg: SignalMessage = {
      type: 'ws_create',
      playerKey: getPlayerKey(url, opts.playerId),
      playerId: opts.playerId,
      playerName: opts.playerName,
      worldName: opts.worldName,
      seed: opts.seed,
      difficulty: opts.difficulty,
      hardcore: opts.hardcore,
      initialSnapshot: opts.initialSnapshot,
    };
    return await WebSocketTransport.connectAndAwaitWelcome(url, createMsg, opts.playerName);
  }

  public static async joinRoom(opts: WsJoinOptions): Promise<WebSocketTransport> {
    const url = (opts.wsUrl && opts.wsUrl.trim()) || defaultWsUrl();
    const joinMsg: SignalMessage = {
      type: 'ws_join',
      playerKey: getPlayerKey(url, opts.playerId),
      roomCode: opts.roomCode.trim().toUpperCase(),
      playerId: opts.playerId,
      playerName: opts.playerName,
    };
    return await WebSocketTransport.connectAndAwaitWelcome(url, joinMsg, opts.playerName);
  }

  /** '열린 방' 입장. 아직 시작 전이면 welcome이 올 때까지 대기실에 머문다. */
  public static enterCrew(auth: CrewAuth, roomCode: string, onRoom: (room: CrewRoomView) => void, onMove: (name: string, avatar: CrewAvatar) => void = () => {}): WaitingEntry {
    return WebSocketTransport.wait(defaultWsUrl(), { type: 'crew_enter', auth, roomCode }, auth.name, onRoom, onMove);
  }

  /** 새 방을 만들고 대기실에서 친구를 기다린다. */
  public static gatherRoom(opts: WsCreateOptions, onRoom: (room: CrewRoomView) => void, onMove: (name: string, avatar: CrewAvatar) => void): WaitingEntry {
    const { wsUrl, ...room } = opts, url = wsUrl?.trim() || defaultWsUrl();
    return WebSocketTransport.wait(url, { type: 'ws_create', playerKey: getPlayerKey(url, opts.playerId), ...room, lobby: true }, opts.playerName, onRoom, onMove);
  }

  /** 방 코드로 들어간다. 아직 시작 전이면 대기실에 머문다. */
  public static joinGathering(opts: WsJoinOptions, onRoom: (room: CrewRoomView) => void, onMove: (name: string, avatar: CrewAvatar) => void): WaitingEntry {
    const url = opts.wsUrl?.trim() || defaultWsUrl();
    return WebSocketTransport.wait(url, { type: 'ws_join', playerKey: getPlayerKey(url, opts.playerId), roomCode: opts.roomCode.trim().toUpperCase(), playerId: opts.playerId, playerName: opts.playerName }, opts.playerName, onRoom, onMove);
  }

  private static wait(url: string, handshake: SignalMessage, playerName: string, onRoom: (room: CrewRoomView) => void, onMove: (name: string, avatar: CrewAvatar) => void): WaitingEntry {
    let socket: WebSocket | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    const send = (msg: SignalMessage) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg)); };
    const ready = WebSocketTransport.connectAndAwaitWelcome(url, handshake, playerName, {
      open: (opened) => { socket = opened; },
      room: (room) => {
        // 조용한 연결은 중간에서 끊길 수 있어 주기적으로 신호를 보낸다.
        ping ??= setInterval(() => send({ type: 'crew_ping' }), 30_000);
        onRoom(room);
      },
      move: onMove,
    }).finally(() => clearInterval(ping));
    return { ready, start: () => send({ type: 'crew_start' }), move: (avatar) => send({ type: 'crew_move', avatar }), cancel: () => socket?.close() };
  }

  private static connectAndAwaitWelcome(
    wsUrl: string,
    handshake: SignalMessage,
    playerName: string,
    waiting?: { open(socket: WebSocket): void; room(room: CrewRoomView): void; move(name: string, avatar: CrewAvatar): void },
  ): Promise<WebSocketTransport> {
    const url = new URL(wsUrl);
    if (url.protocol !== 'wss:' && (url.protocol !== 'ws:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
      return Promise.reject(new Error('안전한 wss:// 주소로 연결해 주세요.'));
    }
    return new Promise<WebSocketTransport>((resolve, reject) => {
      let settled = false;
      const socket = new WebSocket(wsUrl);
      waiting?.open(socket);

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            socket.close();
          } catch {
            // ignore
          }
          reject(new Error('WebSocket 서버 응답 시간이 초과되었습니다.'));
        }
      }, 6000);

      socket.addEventListener('open', () => {
        socket.send(JSON.stringify(handshake));
      });

      const onInitialMessage = (ev: MessageEvent): void => {
        if (settled) return;
        let msg: HostToClientMessage;
        try {
          msg = JSON.parse(String(ev.data)) as HostToClientMessage;
        } catch {
          return;
        }
        if (msg.type === 'crew_room') {
          clearTimeout(timer);
          waiting?.room(msg.room);
        } else if (msg.type === 'crew_pos') {
          waiting?.move(msg.name, msg.avatar);
        } else if (msg.type === 'welcome') {
          settled = true;
          clearTimeout(timer);
          socket.removeEventListener('message', onInitialMessage);
          const localId = msg.playerId;
          const sim = deserializeSimulation(msg.snapshot, localId, playerName);
          resolve(new WebSocketTransport(socket, msg.roomCode, localId, sim, msg.journal && {
            after: msg.journal.after, settlementId: msg.journal.settlementId, entries: msg.journal.entries.slice(-ROOM_JOURNAL_LIMIT),
          }, msg.board, msg.crew, wsUrl));
        } else if (msg.type === 'error') {
          settled = true;
          clearTimeout(timer);
          socket.removeEventListener('message', onInitialMessage);
          socket.close();
          reject(new RoomRefusedError(msg.message));
        }
      };

      socket.addEventListener('message', onInitialMessage);
      // 대기실에서 나가거나 서버가 끊으면 기다리던 약속도 끝낸다.
      socket.addEventListener('close', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('연결이 끊겼어요.'));
        }
      });
      socket.addEventListener('error', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`WebSocket 서버(${wsUrl})에 연결할 수 없습니다.`));
        }
      });
    });
  }

  private handleServerMessage(raw: string): void {
    let msg: HostToClientMessage;
    try {
      msg = JSON.parse(raw) as HostToClientMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'room_board':
        this.onBoard?.(msg.board);
        break;
      case 'board_result':
        this.onBoardResult?.(msg.error);
        break;
      case 'room_journal':
        this.onJournalEntry?.(msg.entry);
        break;
      case 'state':
        this.prediction.reconcile(this.sim, () => applyStatePacket(this.sim, msg.packet));
        // 늦게 도착한 상태가 방금 고른 핫바 칸을 되돌리지 않게 한다.
        if (this.hotbar !== null) this.sim.player.selectedHotbarIndex = this.hotbar;
        break;
      case 'tile_deltas':
        this.sim.world.applyModifiedTiles(msg.deltas, true);
        break;
      case 'explored_cells':
        this.sim.applyExploredCells(msg.cells);
        break;
      case 'event':
        this.sim.dispatchRemoteEvent(msg.event);
        break;
      case 'error':
        this.sim.dispatchRemoteEvent({ type: 'toast', message: msg.message });
        break;
      default:
        break;
    }
  }

  private sendClientMsg(msg: ClientToHostMessage): void {
    if (this.socket.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify(msg));
  }

  private sendAction(action: PlayerAction): void {
    this.sendClientMsg({ type: 'action', action });
  }

  public getPlayerCount(): number {
    return this.sim.getConnectedPlayers().length;
  }

  private hotbar: number | null = null;
  private readonly prediction = new MovementPredictor();

  public sendInput(input: PlayerInputState): void {
    this.hotbar = input.selectedHotbarSlot;
    this.latestInput = { ...input };
    if (
      input.dashPressed ||
      input.skillPressed ||
      input.primaryPressed ||
      input.interactPressed ||
      input.toggleHotbarSetPressed ||
      input.skipBleedoutPressed
    ) {
      this.pendingDiscrete = true;
    }
  }

  public tick(dt: number, _isNight = false): void {
    if (!this.latestInput || this.connectionState !== 'connected') return;
    const now = performance.now();
    // 화면을 껐다 켠 직후에는 밀린 상태가 도착할 틈을 준다.
    if (now - this.lastTickAt > 2000) this.lastMessageAt = Math.max(this.lastMessageAt, now - SILENCE_LIMIT_MS + 3000);
    this.lastTickAt = now;
    if (now - this.lastMessageAt > SILENCE_LIMIT_MS) {
      this.drop('lost');
      this.socket.close();
      return;
    }
    this.prediction.predict(this.sim, this.latestInput, dt);
    this.sendAccumulator += dt;
    if (this.pendingDiscrete || this.sendAccumulator >= 0.05) {
      this.sendAccumulator = 0;
      this.pendingDiscrete = false;
      this.sendClientMsg({ type: 'input', input: this.latestInput });
      this.latestInput.dashPressed = false;
      delete this.latestInput.skillPressed;
      this.latestInput.primaryPressed = false;
      this.latestInput.interactPressed = false;
      this.latestInput.toggleHotbarSetPressed = false;
      this.latestInput.skipBleedoutPressed = false;
    }
  }

  public requestAssemble(type: string, mats: readonly ItemId[], lvs: readonly number[], name?: string, extra?: Forge['extra']): void {
    this.sendAction({ type: 'assemble', weapon: type, mats, lvs, name, ...(extra ? { extra } : {}) });
  }
  public requestTraining(): void {
    this.sendAction({ type: 'enter_training' });
  }
  public requestSkipLesson(): void {
    this.sendAction({ type: 'skip_lesson' });
  }
  public requestAbility(act: 'add' | 'reset', id?: AbilityId): void {
    this.sendAction({ type: 'ability', act, ...(id === undefined ? {} : { id }) });
  }

  public requestBook(act: 'learn' | 'forget', id: string): void {
    this.sendAction({ type: 'book', act, id });
  }
  public requestFocus(kind: FocusKind, slot: number): void {
    this.sendAction({ type: 'focus', kind, slot });
  }
  public requestShipBase(choice: 'here' | 'carry'): void {
    this.sendAction({ type: 'ship_base', choice });
  }
  public requestChooseJob(job: string): void {
    this.sendAction({ type: 'choose_job', job });
  }
  public requestProcess(process: string, from: ItemId, lv: number, times: number): void {
    this.sendAction({ type: 'process', process, from, lv, times });
  }
  public requestRepairWeapon(slot: number): void {
    this.sendAction({ type: 'repair_weapon', slot });
  }
  public requestModify(slot: number, mod: string, lv: number): void {
    this.sendAction({ type: 'modify', slot, mod, lv });
  }

  public requestCraft(recipeId: string): CraftResult {
    this.sendAction({ type: 'craft', recipeId });
    return CraftResult.Success;
  }

  public requestTransferToChest(playerSlotIndex: number): number {
    this.sendAction({ type: 'transfer_to_chest', playerSlotIndex });
    return 0;
  }

  public requestTransferToPlayer(chestSlotIndex: number): number {
    this.sendAction({ type: 'transfer_to_player', chestSlotIndex });
    return 0;
  }

  public requestMoveSlot(from: SlotRef, to: SlotRef, amount: MoveAmount): void {
    this.sendAction({ type: 'move_slot', from, to, amount });
  }

  public requestSortBag(): void {
    this.sim.player.inventory.sortBag();
    this.sendAction({ type: 'sort_bag' });
  }
  public requestSwapSlots(indexA: number, indexB: number): void {
    this.sim.player.inventory.swapSlots(indexA, indexB);
    this.sendAction({ type: 'swap_slots', indexA, indexB });
  }

  public requestSelectHotbar(slotIndex: number): void {
    this.hotbar = slotIndex;
    if (this.latestInput) this.latestInput.selectedHotbarSlot = slotIndex;
    this.sim.player.selectedHotbarIndex = slotIndex;
    this.sendAction({ type: 'select_hotbar', slotIndex });
  }

  public requestToggleHotbarSet(): void {
    this.sim.player.toggleHotbarSet();
    this.sendAction({ type: 'toggle_hotbar_set' });
  }

  public requestSkipBleedout(): void {
    this.sendAction({ type: 'skip_bleedout' });
  }

  public requestTriggerWaveSoon(): void {
    this.sendAction({ type: 'trigger_wave_soon' });
  }

  public requestPracticeRaid(): void {
    this.sendAction({ type: 'practice_raid' });
  }

  public requestRecoverFromGameOver(): void {
    this.sendAction({ type: 'recover_game_over' });
  }

  public requestLoadFurnaceFuel(count = 1, coal = false): boolean {
    this.sendAction({ type: 'load_furnace_fuel', woodCount: count, coal });
    return true;
  }

  public requestLoadFurnaceOre(oreId: ItemId, count = 1): boolean {
    this.sendAction({ type: 'load_furnace_ore', oreId, count });
    return true;
  }

  public requestCollectFurnaceOutput(): number {
    this.sendAction({ type: 'collect_furnace_output' });
    return 0;
  }

  public requestCloseChest(): void {
    this.sim.closeChest();
    this.sendAction({ type: 'close_chest' });
  }

  public requestCloseModals(): void {
    this.sim.closeModals();
    this.sendAction({ type: 'close_modals' });
  }

  public requestApproveCoreProposal(): void {
    this.sendAction({ type: 'approve_core_proposal' });
  }

  public requestRejectCoreProposal(): void {
    this.sendAction({ type: 'reject_core_proposal' });
  }

  public requestChat(text: string): void {
    this.sendAction({ type: 'chat', text });
  }
  public requestPing(x: number, y: number, kind?: 'help'): void {
    this.sendAction({ type: 'ping', x, y, kind });
  }

  public requestVoteCard(index: number): void {
    this.sendAction({ type: 'vote_card', index });
  }

  public requestRerollCards(): void {
    this.sendAction({ type: 'reroll_cards' });
  }


  public requestBuild(buildingId: string, x: number, y: number): void {
    this.sendAction({ type: 'build', buildingId, x, y });
  }

  public requestTuneBuilding(x: number, y: number): void {
    this.sendAction({ type: 'tune_building', x, y });
  }

  public requestSpecialize(x: number, y: number, special: string): void {
    this.sendAction({ type: 'specialize_turret', x, y, special });
  }

  public requestRide(): void {
    this.sendAction({ type: 'ride' });
  }

  public requestFortifyCore(): void {
    this.sendAction({ type: 'fortify_core' });
  }

  public requestUpgradeBuilding(x: number, y: number): void {
    this.sendAction({ type: 'upgrade_building', x, y });
  }

  public requestDepositAmmo(x: number, y: number): void {
    this.sendAction({ type: 'deposit_ammo', x, y });
  }

  public requestPickResearch(id: ResearchId | null): void {
    this.sendAction({ type: 'pick_research', id });
  }

  public requestTrade(event: number, index: number): void {
    this.sendAction({ type: 'trade', event, index });
  }

  public requestTakeOff(index: number): void {
    this.sendAction({ type: 'take_off', index });
  }

  public requestRecall(): void {
    this.sendAction({ type: 'recall' });
  }

  public requestTravelOutpost(to: number | null): void {
    this.sendAction({ type: 'travel_outpost', to });
  }

  public requestManageOutpost(x: number, y: number, op: 'mine' | 'fort' | 'link' | 'collect' | 'upgrade'): void {
    this.sendAction({ type: 'manage_outpost', x, y, op });
  }

  public requestCallGreatRaid(): void {
    this.sendAction({ type: 'call_great_raid' });
  }

  public requestDepositStock(): void {
    this.sendAction({ type: 'deposit_stock' });
  }

  public requestWithdrawStock(itemId: ItemId, count: number, lv?: number): void {
    this.sendAction({ type: 'withdraw_stock', itemId, count, lv });
  }

  public requestOrderBuilding(buildingId: string, count: number): void {
    this.sendAction({ type: 'order_building', buildingId, count });
  }

  public requestCancelOrder(buildingId: string): void {
    this.sendAction({ type: 'cancel_order', buildingId });
  }

  public requestPickGather(itemId: ItemId, how?: GatherPick): void {
    this.sendAction({ type: 'pick_gather', itemId, how });
  }

  public requestUpgradeCore(): void {
    this.sendAction({ type: 'upgrade_core' });
  }

  public requestInstallCoreModule(moduleId: 'scanner' | 'barrier' | 'repair_drone'): void {
    this.sendAction({ type: 'install_core_module', moduleId });
  }

  public requestUninstallCoreModule(moduleId: 'scanner' | 'barrier' | 'repair_drone'): void {
    this.sendAction({ type: 'uninstall_core_module', moduleId });
  }

  public requestActivateEmergencyShield(): void {
    this.sendAction({ type: 'activate_emergency_shield' });
  }

  public requestAdvanceRocketStage(): void {
    this.sendAction({ type: 'advance_rocket_stage' });
  }

  public requestStartRocketCharging(): void {
    this.sendAction({ type: 'start_rocket_charging' });
  }

  public requestStartRocketLaunch(): void {
    this.sendAction({ type: 'start_rocket_launch' });
  }

  public requestToggleBoardRocket(): void {
    this.sendAction({ type: 'toggle_board_rocket' });
  }

  public requestSetAssemblerRecipe(recipeId: string | null): void {
    this.sendAction({ type: 'set_assembler_recipe', recipeId });
  }

  public requestCollectAssemblerOutput(): number {
    this.sendAction({ type: 'collect_assembler_output' });
    return 0;
  }

  public requestUnlockTech(techId: 'heavy_ballistics' | 'fortified_defense' | 'industrial_tools'): void {
    this.sendAction({ type: 'unlock_tech', techId });
  }

  public getSimulation(): GameSimulation {
    return this.sim;
  }

  public resetSeed(_seed: number, _options?: GameSimulationOptions): GameSimulation {
    this.sim.dispatchRemoteEvent({
      type: 'toast',
      message: '멀티플레이 방에서는 로비에서 새 방을 생성해 주세요.',
    });
    return this.sim;
  }

  public loadSnapshot(_snapshot: WorldSaveSnapshot): GameSimulation {
    return this.sim;
  }

  public dispose(): void {
    this.connectionState = 'disconnected';
    try {
      this.socket.close();
    } catch {
      // ignore
    }
  }
}
