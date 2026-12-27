import {
  BALANCE,
  GameSimulation,
  applyClientAction,
  buildStatePacket,
  deserializeSimulation,
  NEW_WORLD_LAYOUT,
  generateRoomCode,
  mergePlayerInput,
  pushSafeBackup,
  serializeSimulation,
  tileKey,
  CREW_LIST_LIMIT,
  CREW_OWNED_LIMIT,
  type CrewRoomView,
  type OpenRoomView,
  type CrewAvatar,
  TileObjectType,
  type ClientToHostMessage,
  type Difficulty,
  type HostToClientMessage,
  type PlayerInputState,
  type SaveReason,
  type SignalMessage,
  type SimEventPacket,
  type TileDelta,
  type WorldSaveSnapshot,
  type WorldSlotRecord,
} from '../core';
import type { SerializedChest } from '../core/persistence/worldSave';
import { RoomJournal, type SavedRoomJournal } from './roomJournal';
import type { JournalChange } from '../core/net/roomJournal';
import type { RoomBoardView } from '../core/net/roomBoard';
import { RoomBoard, type SavedRoomBoard } from './roomBoard';
import { settleIdleProduction } from './idleProduction';
import type { AccountService } from './accounts';

interface Crew {
  owner: string;
  members: string[];
  started: boolean;
  /** 방장이 내보낸 사람. 다시 초대하면 풀린다. */
  banned?: string[];
}

/** 열린 방 목록에 남기는 요약. 목록을 볼 때마다 월드를 통째로 불러오지 않게 한다. */
interface ListedRoom {
  readonly name: string;
  readonly owner: string;
  readonly started: boolean;
  readonly banned: readonly string[];
}

/** 계정 이름으로 정하는 캐릭터. 다른 사람이 흉내 낼 수 없다. */
const crewPlayerId = (name: string): string => `acct:${name.toLowerCase()}`;
const NOT_MEMBER = '그 방에 들어가 있지 않아요.';
const USE_LIST = "이 방은 '함께하기 → 열린 방'에서 들어가요.";
const OPEN_LIST_KEY = 'OPEN-ROOMS';
const COLOR = /^#[0-9a-f]{6}$/i;

/** 다른 사람 화면에 그대로 그려지므로 범위와 색 형식을 확인한다. */
function readAvatar(raw: CrewAvatar | undefined): CrewAvatar | null {
  if (!raw || !Number.isFinite(raw.x) || !Number.isFinite(raw.y) || !COLOR.test(raw.suit) || !COLOR.test(raw.visor)) return null;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return { x: clamp(raw.x), y: clamp(raw.y), suit: raw.suit, visor: raw.visor };
}

const journalStructures = new Set([
  TileObjectType.Core, TileObjectType.Relay, TileObjectType.Turret, TileObjectType.Generator,
  TileObjectType.SolarPanel, TileObjectType.GeothermalGenerator, TileObjectType.RocketPad, TileObjectType.RestoredWreck,
]);

/** 서버가 클라이언트 연결 하나를 다루기 위해 필요한 최소 인터페이스 (Node 소켓, Cloudflare WebSocket 공통). */
export interface HubClient {
  readonly id: string;
  readonly connectionAddress?: string;
  send(text: string): void;
  close(code?: number, reason?: string): void;
}

/** 방 저장소. Node는 파일, Cloudflare는 Durable Object 저장소를 쓴다. */
export interface SaveStore {
  read(roomCode: string): Promise<string | null>;
  write(roomCode: string, text: string): Promise<void>;
}

interface RoomMember {
  readonly playerId: string;
  readonly socket: HubClient;
  latestInput: PlayerInputState;
}

interface GameRoom {
  readonly roomCode: string;
  readonly worldName: string;
  readonly sim: GameSimulation;
  readonly members: Map<string, RoomMember>;
  record: WorldSlotRecord;
  tickCount: number;
  autosaveTimer: number;
  pendingDeltas: TileDelta[];
  readonly journal: RoomJournal;
  readonly board: RoomBoard;
  readonly playerKeys: Map<string, string>;
  boardView?: RoomBoardView;
  boardSignature?: string;
  pendingWrite?: Promise<void>;
  emptySince?: number;
  storageUpgraded?: boolean;
  boardChanged?: boolean;
  crew?: Crew;
  /** 방 코드로 만든 새 방의 대기실. 시작하면 사라지고, 서버가 바뀌어도 남기지 않는다. */
  lobby?: { owner: string; readonly guests: Map<string, Guest> };
  /** 시작 전 대기실에 있는 사람. 이름별로 하나. */
  readonly waiting?: Map<string, HubClient>;
  readonly avatars?: Map<string, CrewAvatar>;
}

const isPlayerKey = (key?: string): key is string => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key);

/** 계정 없이 대기실에 온 사람. 대기실에서는 겹치지 않는 이름으로 구별한다. */
interface Guest {
  readonly playerId: string;
  readonly playerName: string;
  readonly playerKey?: string;
}

interface ClientBinding {
  kind: 'ws_room' | 'crew_wait' | 'rtc_host' | 'rtc_peer';
  roomCode: string;
  playerId: string;
}

interface RtcRoom {
  readonly roomCode: string;
  hostSocket: HubClient;
  hostId: string;
  peers: Map<string, HubClient>;
}

export interface RoomHubOptions {
  store: SaveStore;
  tickRateHz?: number;
  /** 없으면 '열린 방'을 쓸 수 없다. */
  accounts?: AccountService;
}

/** 방, 시뮬레이션, WebRTC 신호 중계를 담당하는 전송 방식 독립 서버 로직. */
export class RoomHub {
  private readonly store: SaveStore;
  private readonly accounts?: AccountService;
  private readonly tickIntervalMs: number;
  private readonly rooms = new Map<string, GameRoom>();
  private readonly rtcRooms = new Map<string, RtcRoom>();
  private readonly bindings = new Map<string, ClientBinding>();
  private readonly joining = new Set<string>();
  private openList?: Promise<Map<string, ListedRoom>>;

  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickTime = Date.now();

  constructor(options: RoomHubOptions) {
    this.store = options.store;
    this.accounts = options.accounts;
    const hz = options.tickRateHz ?? 20;
    this.tickIntervalMs = Math.max(16, Math.round(1000 / hz));
  }

  public stats(): { rooms: number; rtcRooms: number } {
    return { rooms: this.rooms.size, rtcRooms: this.rtcRooms.size };
  }

  public stopLoop(): void {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  /** 루프를 멈추고 모든 방을 저장한 뒤 메모리를 비운다. */
  public async shutdown(): Promise<void> {
    this.stopLoop();
    const saves: Array<Promise<void>> = [];
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.members.size > 0) room.emptySince = now;
      saves.push(this.persistRoom(room, 'exit', false));
    }
    this.joining.clear();
    await Promise.allSettled(saves);
    this.rooms.clear();
    this.rtcRooms.clear();
    this.bindings.clear();
  }

  public startLoop(): void {
    if (this.loopTimer) return;
    this.lastTickTime = Date.now();
    this.loopTimer = setInterval(() => this.tickRooms(), this.tickIntervalMs);
  }

  private tickRooms(): void {
    const now = Date.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;

    for (const room of this.rooms.values()) {
      if (room.members.size === 0) continue;
      try {
        this.tickRoom(room, dt);
      } catch (err) {
        // 한 방의 오류로 다른 방까지 멈추지 않게 한다.
        console.error(`방 ${room.roomCode} 진행 실패:`, err);
      }
    }
  }

  private tickRoom(room: GameRoom, dt: number): void {
    const inputs = new Map<string, PlayerInputState>();
    for (const m of room.members.values()) {
      inputs.set(m.playerId, { ...m.latestInput });
      m.latestInput.dashPressed = false;
      delete m.latestInput.skillPressed;
      m.latestInput.primaryPressed = false;
      m.latestInput.interactPressed = false;
      m.latestInput.toggleHotbarSetPressed = false;
      m.latestInput.skipBleedoutPressed = false;
      delete m.latestInput.claimX;
      delete m.latestInput.claimY;
    }

    room.sim.tickMultiplayer(dt, inputs, false);
    room.tickCount += 1;
    room.autosaveTimer += dt;

    if (room.pendingDeltas.length > 0) {
      const batch = room.pendingDeltas.splice(0, room.pendingDeltas.length);
      this.broadcastRoom(room, { type: 'tile_deltas', deltas: batch });
    }

    const newCells = room.sim.consumeNewExploredCells();
    if (newCells.length > 0) {
      this.broadcastRoom(room, { type: 'explored_cells', cells: newCells });
    }
    const boardChanged = room.boardChanged;
    room.boardChanged = false;
    if (boardChanged || room.tickCount % 10 === 0) {
      if (this.refreshBoard(room) || boardChanged) void this.persistRoom(room, 'auto', false);
    }

    for (const member of room.members.values()) {
      const packet = buildStatePacket(room.sim, room.tickCount, member.playerId);
      this.sendJson(member.socket, { type: 'state', packet });
    }

    if (room.autosaveTimer >= BALANCE.ROOM_AUTOSAVE_INTERVAL_SECONDS) {
      room.autosaveTimer = 0;
      void this.persistRoom(room, 'auto', false);
    }
  }

  /** 잘못된 메시지 하나가 서버 전체를 멈추지 않게 여기서 막는다. */
  public async handleMessage(client: HubClient, raw: string): Promise<void> {
    try {
      await this.dispatchMessage(client, raw);
    } catch (err) {
      console.error('메시지 처리 실패:', err);
      this.joining.delete(client.id);
      this.sendJson(client, { type: 'error', message: '요청을 처리하지 못했어요. 다시 시도해 주세요.' });
    }
  }

  private async dispatchMessage(client: HubClient, raw: string): Promise<void> {
    let msg: SignalMessage | ClientToHostMessage;
    try {
      msg = JSON.parse(raw) as SignalMessage | ClientToHostMessage;
    } catch {
      this.sendJson(client, { type: 'error', message: '잘못된 JSON 메시지입니다.' });
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'ws_create' || msg.type === 'ws_join' || msg.type === 'crew_enter') {
      if (this.bindings.has(client.id) || this.joining.has(client.id)) return;
    }

    switch (msg.type) {
      case 'ws_create':
        await this.handleWsCreate(client, msg);
        return;
      case 'ws_join':
        await this.handleWsJoin(client, msg.roomCode, msg.playerId, msg.playerName, msg.playerKey);
        return;
      case 'crew_list':
      case 'crew_create':
      case 'crew_edit':
      case 'crew_enter': {
        const name = await this.accounts?.verify(msg.auth);
        if (!name) {
          this.sendJson(client, { type: 'error', message: '로그인이 풀렸어요. 다시 로그인해 주세요.' });
          return;
        }
        if (msg.type === 'crew_list') await this.sendCrewRooms(client, name);
        else if (msg.type === 'crew_create') await this.handleCrewCreate(client, name, msg);
        else if (msg.type === 'crew_edit') await this.handleCrewEdit(client, name, msg);
        else await this.handleCrewEnter(client, name, msg.roomCode);
        return;
      }
      case 'crew_start':
        await this.handleCrewStart(client);
        return;
      case 'crew_move': {
        const bind = this.bindings.get(client.id);
        const room = bind?.kind === 'crew_wait' ? this.rooms.get(bind.roomCode) : undefined;
        const avatar = readAvatar(msg.avatar);
        if (!room || !avatar) return;
        room.avatars!.set(bind!.playerId, avatar);
        for (const socket of room.waiting!.values()) {
          if (socket !== client) this.sendJson(socket, { type: 'crew_pos', name: bind!.playerId, avatar });
        }
        return;
      }
      case 'input': {
        const bind = this.bindings.get(client.id);
        if (bind?.kind !== 'ws_room') return;
        const room = this.rooms.get(bind.roomCode);
        const member = room?.members.get(bind.playerId);
        if (member?.socket.id === client.id) {
          member.latestInput = mergePlayerInput(member.latestInput, msg.input);
        }
        return;
      }
      case 'action': {
        const bind = this.bindings.get(client.id);
        if (bind?.kind !== 'ws_room') return;
        const room = this.rooms.get(bind.roomCode);
        if (!room || room.members.get(bind.playerId)?.socket.id !== client.id) return;
        applyClientAction(room.sim, bind.playerId, msg.action);
        return;
      }
      case 'board_command': {
        const bind = this.bindings.get(client.id);
        if (bind?.kind !== 'ws_room') return;
        const room = this.rooms.get(bind.roomCode);
        if (!room || room.members.get(bind.playerId)?.socket.id !== client.id) return;
        const error = room.board.apply(room.sim, bind.playerId, msg.command, change => this.logChange(room, change));
        if (!error) {
          this.refreshBoard(room);
          await this.persistRoom(room, 'auto', false);
        }
        this.sendJson(client, { type: 'board_result', error });
        return;
      }
      case 'signal_host':
        this.handleSignalHost(client, msg.roomCode, msg.playerId);
        return;
      case 'signal_join':
        this.handleSignalJoin(client, msg.roomCode, msg.peerId, msg.peerName);
        return;
      case 'signal_offer':
      case 'signal_answer':
      case 'signal_ice':
        this.relaySignal(msg.roomCode, msg.toId, msg);
        return;
      default:
        return;
    }
  }

  private async handleWsCreate(
    client: HubClient,
    msg: Extract<SignalMessage, { type: 'ws_create' }>,
  ): Promise<void> {
    const roomCode = this.freeRoomCode();
    const difficulty: Difficulty = msg.difficulty ?? 'normal';
    const hardcore = Boolean(msg.hardcore);
    const seed = typeof msg.seed === 'number' && Number.isFinite(msg.seed) ? Math.floor(msg.seed) : (Date.now() & 0x7fffffff) || 2026;
    const worldName = (msg.worldName && msg.worldName.trim()) || `월드 ${roomCode}`;

    let sim: GameSimulation;
    if (msg.initialSnapshot) {
      sim = deserializeSimulation(msg.initialSnapshot, msg.playerId, msg.playerName);
    } else {
      sim = new GameSimulation(seed, 256, {
        difficulty,
        hardcore,
        worldLayout: NEW_WORLD_LAYOUT,
        localPlayerId: msg.playerId,
        localPlayerName: msg.playerName,
      });
    }

    const room = this.openRoom(roomCode, worldName, sim);
    this.reservePlayerKey(room, msg.playerId, msg.playerKey);
    if (msg.lobby && !msg.initialSnapshot) {
      sim.players.get(msg.playerId)!.connected = false;
      room.lobby = { owner: '', guests: new Map() };
      this.enterLobby(room, client, msg);
    } else this.attachMemberToRoom(room, client, msg.playerId, msg.playerName);
    await this.persistRoom(room, 'manual', false);
  }

  private freeRoomCode(): string {
    let roomCode = generateRoomCode();
    while (this.rooms.has(roomCode) || this.rtcRooms.has(roomCode)) roomCode = generateRoomCode();
    return roomCode;
  }

  private openRoom(roomCode: string, worldName: string, sim: GameSimulation, crew?: Crew): GameRoom {
    const initialSnap = serializeSimulation(sim, {
      worldId: roomCode,
      worldName,
      reason: 'manual',
    });
    const room: GameRoom = {
      roomCode,
      worldName,
      sim,
      members: new Map(),
      record: {
        worldId: roomCode,
        worldName,
        updatedAt: initialSnap.savedAt,
        latest: initialSnap,
        backups: [initialSnap],
      },
      tickCount: 0,
      autosaveTimer: 0,
      pendingDeltas: [],
      journal: new RoomJournal(),
      board: new RoomBoard(),
      playerKeys: new Map(),
      crew,
      waiting: new Map(),
      avatars: new Map(),
    };
    this.wireRoomEvents(room);
    this.rooms.set(roomCode, room);
    return room;
  }

  private async findRoom(roomCode: string): Promise<GameRoom | undefined> {
    const current = this.rooms.get(roomCode);
    if (current) return current;
    const loaded = await this.loadRoomFromStore(roomCode);
    // Concurrent joins share the first restored instance and its settlement marker.
    const room = this.rooms.get(roomCode) ?? loaded ?? undefined;
    if (room) this.rooms.set(roomCode, room);
    return room;
  }

  private crewView(room: GameRoom): CrewRoomView {
    if (!room.crew) {
      const present = [...room.waiting!.keys()];
      return { code: room.roomCode, name: room.worldName, owner: room.lobby?.owner ?? '', members: present, present, started: !room.lobby };
    }
    const { owner, members, started } = room.crew;
    const present = members.filter((m) => room.waiting?.has(m) || room.members.has(crewPlayerId(m)));
    return { code: room.roomCode, name: room.worldName, owner, members, present, started };
  }

  private async crewRoomsOf(name: string): Promise<(GameRoom & { crew: Crew })[]> {
    const found: (GameRoom & { crew: Crew })[] = [];
    for (const code of await this.accounts!.crewsOf(name)) {
      const room = await this.findRoom(code);
      if (room?.crew?.members.includes(name)) found.push(room as GameRoom & { crew: Crew });
    }
    return found;
  }

  private async sendCrewRooms(client: HubClient, name: string): Promise<void> {
    const mine = await this.crewRoomsOf(name);
    // 목록이 생기기 전에 만든 방도 방 사람이 접속하면 목록에 오른다.
    for (const room of mine) await this.listRoom(room);
    const own = new Set(mine.map((room) => room.roomCode));
    const open: OpenRoomView[] = [];
    for (const [code, info] of await this.loadOpenList()) {
      if (own.has(code) || info.banned.includes(name)) continue;
      const room = this.rooms.get(code);
      open.push({ code, name: info.name, owner: info.owner, started: info.started, online: (room?.members.size ?? 0) + (room?.waiting?.size ?? 0) });
    }
    open.sort((a, b) => b.online - a.online);
    this.sendJson(client, { type: 'crew_rooms', rooms: mine.map((room) => this.crewView(room)), open });
  }

  private loadOpenList(): Promise<Map<string, ListedRoom>> {
    this.openList ??= this.store.read(OPEN_LIST_KEY)
      .then((text) => new Map(text ? JSON.parse(text) as [string, ListedRoom][] : []))
      .catch((error) => { this.openList = undefined; throw error; });
    return this.openList;
  }

  /** 방 요약이 바뀌었으면 열린 방 목록을 고쳐 저장한다. 사람이 모두 빠진 방은 지운다. */
  private async listRoom(room: GameRoom): Promise<void> {
    const crew = room.crew;
    if (!crew) return;
    const list = await this.loadOpenList();
    const next: ListedRoom | undefined = crew.members.length
      ? { name: room.worldName, owner: crew.owner, started: crew.started, banned: crew.banned ?? [] } : undefined;
    if (JSON.stringify(list.get(room.roomCode)) === JSON.stringify(next)) return;
    if (next) list.set(room.roomCode, next);
    else list.delete(room.roomCode);
    await this.store.write(OPEN_LIST_KEY, JSON.stringify([...list]));
  }

  private async handleCrewCreate(
    client: HubClient,
    name: string,
    msg: Extract<SignalMessage, { type: 'crew_create' }>,
  ): Promise<void> {
    const owned = (await this.crewRoomsOf(name)).filter((room) => room.crew.owner === name);
    const roomCode = this.freeRoomCode();
    if (owned.length >= CREW_OWNED_LIMIT || !await this.accounts!.setCrew(name, roomCode, true, CREW_LIST_LIMIT)) {
      this.sendJson(client, { type: 'error', message: `방은 ${CREW_OWNED_LIMIT}개까지 만들 수 있어요. 안 쓰는 방을 없애 주세요.` });
      return;
    }
    const playerId = crewPlayerId(name);
    const sim = new GameSimulation((Date.now() & 0x7fffffff) || 2026, 256, {
      difficulty: msg.difficulty ?? 'normal',
      hardcore: Boolean(msg.hardcore),
      worldLayout: NEW_WORLD_LAYOUT,
      localPlayerId: playerId,
      localPlayerName: name,
    });
    sim.players.get(playerId)!.connected = false;
    const worldName = (typeof msg.worldName === 'string' && msg.worldName.trim().slice(0, 24)) || `${name}의 방`;
    const room = this.openRoom(roomCode, worldName, sim, { owner: name, members: [name], started: false });
    await this.persistRoom(room, 'manual', false);
    await this.sendCrewRooms(client, name);
  }

  /** 방장은 친구를 초대하고 내보낸다. 누구나 자기 이름을 지워 나갈 수 있고, 방장이 나가면 방이 없어진다. */
  private async handleCrewEdit(
    client: HubClient,
    name: string,
    msg: Extract<SignalMessage, { type: 'crew_edit' }>,
  ): Promise<void> {
    const reject = (message: string) => this.sendJson(client, { type: 'error', message });
    const room = await this.findRoom(String(msg.roomCode));
    const crew = room?.crew;
    if (!room || !crew?.members.includes(name)) return reject(NOT_MEMBER);
    const friend = await this.accounts!.find(msg.friend);
    if (!friend) return reject('그 이름의 계정이 없어요. 친구가 먼저 회원가입해야 해요.');
    if (crew.owner !== name && !(msg.op === 'remove' && friend === name)) return reject('방장만 할 수 있어요.');

    if (msg.op === 'invite') {
      crew.banned = crew.banned?.filter((b) => b !== friend);
      if (!crew.members.includes(friend)) {
        if (!await this.accounts!.setCrew(friend, room.roomCode, true, CREW_LIST_LIMIT)) return reject('친구의 방 목록이 가득 찼어요.');
        // 기다리는 동안 같은 친구를 먼저 초대했을 수 있다.
        if (!crew.members.includes(friend)) crew.members.push(friend);
      }
    } else if (msg.op === 'remove') {
      const leaving = friend === crew.owner ? [...crew.members] : crew.members.filter((m) => m === friend);
      crew.members = crew.members.filter((m) => !leaving.includes(m));
      // 열린 방이라 막아 두지 않으면 내보내도 바로 다시 들어온다.
      if (friend !== name && !crew.banned?.includes(friend)) crew.banned = [...crew.banned ?? [], friend];
      for (const gone of leaving) {
        await this.accounts!.setCrew(gone, room.roomCode, false);
        const socket = room.waiting?.get(gone) ?? room.members.get(crewPlayerId(gone))?.socket;
        if (!socket) continue;
        this.sendJson(socket, { type: 'error', message: '방에서 나왔어요.' });
        this.handleClose(socket);
        socket.close(1000, 'Removed from crew');
      }
    } else return;

    await this.persistRoom(room, 'manual', false);
    await this.listRoom(room);
    this.broadcastWaiting(room);
    await this.sendCrewRooms(client, name);
  }

  private async handleCrewEnter(client: HubClient, name: string, rawCode: string): Promise<void> {
    this.joining.add(client.id);
    const room = await this.findRoom(String(rawCode).trim().toUpperCase());
    const crew = room?.crew;
    const refusal = !crew?.members.length ? '없어진 방이에요.' : crew.banned?.includes(name) ? '방장이 내보낸 방이에요. 다시 초대받으면 들어갈 수 있어요.' : '';
    let joined = false;
    if (crew && !refusal && !crew.members.includes(name)) {
      crew.members.push(name);
      joined = true;
      // 내 목록이 가득 차도 들어갈 수는 있다. 그때는 다른 방 목록에 계속 보인다.
      await this.accounts!.setCrew(name, room!.roomCode, true, CREW_LIST_LIMIT);
    }
    if (!this.joining.delete(client.id) || this.bindings.has(client.id)) return;
    if (!room?.crew || refusal || !room.crew.members.includes(name)) {
      this.sendJson(client, { type: 'error', message: refusal || NOT_MEMBER });
      return;
    }
    if (joined) void this.persistRoom(room, 'manual', false);
    if (room.crew.started) {
      await this.enterRoom(room, client, crewPlayerId(name), name, undefined, { landing: false });
      return;
    }
    this.waitIn(room, client, name);
  }

  /** 방 코드로 온 사람을 대기실에 들인다. 맨 먼저 온 사람이 시작을 맡는다. */
  private enterLobby(room: GameRoom, client: HubClient, who: Guest): void {
    const { guests } = room.lobby!;
    const again = [...guests].find(([, g]) => g.playerId === who.playerId);
    if (again?.[1].playerKey && again[1].playerKey !== who.playerKey) {
      this.sendJson(client, { type: 'error', message: '이미 대기실에 있는 캐릭터예요.' });
      return;
    }
    const base = String(who.playerName ?? '').trim().slice(0, 20) || '개척자';
    let name = again?.[0] ?? base;
    for (let n = 2; !again && guests.has(name); n++) name = `${base} ${n}`;
    guests.set(name, { playerId: who.playerId, playerName: base, playerKey: who.playerKey });
    room.lobby!.owner ||= name;
    this.waitIn(room, client, name);
  }

  private waitIn(room: GameRoom, client: HubClient, name: string): void {
    const before = room.waiting!.get(name);
    if (before) {
      this.bindings.delete(before.id);
      before.close(1000, 'Reconnected elsewhere');
    }
    room.waiting!.set(name, client);
    this.bindings.set(client.id, { kind: 'crew_wait', roomCode: room.roomCode, playerId: name });
    this.broadcastWaiting(room);
    for (const [other, avatar] of room.avatars!) {
      if (other !== name && room.waiting!.has(other)) this.sendJson(client, { type: 'crew_pos', name: other, avatar });
    }
  }

  private async handleCrewStart(client: HubClient): Promise<void> {
    const bind = this.bindings.get(client.id);
    const room = bind?.kind === 'crew_wait' ? this.rooms.get(bind.roomCode) : undefined;
    if (!room || bind!.playerId !== (room.crew ?? room.lobby)?.owner || room.crew?.started) return;
    const { crew, lobby } = room;
    if (crew) crew.started = true;
    room.lobby = undefined;
    const riders = [...room.waiting!].map(([name, socket]) => ({ socket, ...(lobby?.guests.get(name) ?? { playerId: crewPlayerId(name), playerName: name }) }));
    room.waiting!.clear();
    room.avatars!.clear();
    // 함께 출발한 사람은 같은 구조선에 탄다.
    room.sim.boardTogether(riders.map((r) => r.playerId));
    await Promise.all(riders.map(({ socket, playerId, playerName, playerKey }) => {
      this.bindings.delete(socket.id);
      return this.enterRoom(room, socket, playerId, playerName, playerKey, crew && { landing: true });
    }));
    await this.persistRoom(room, 'manual', false);
    await this.listRoom(room);
  }

  private broadcastWaiting(room: GameRoom): void {
    if (!room.waiting?.size) return;
    const view = this.crewView(room);
    for (const [me, socket] of room.waiting) this.sendJson(socket, { type: 'crew_room', room: { ...view, me } });
  }

  private async handleWsJoin(
    client: HubClient,
    rawCode: string,
    playerId: string,
    playerName: string,
    playerKey?: string,
  ): Promise<void> {
    const roomCode = rawCode.trim().toUpperCase();
    let room = this.rooms.get(roomCode);
    if (!room) {
      this.joining.add(client.id);
      room = await this.findRoom(roomCode);
      if (!this.joining.delete(client.id) || this.bindings.has(client.id)) return;
    }
    if (!room) {
      this.sendJson(client, { type: 'error', message: `방 코드 '${roomCode}'을 찾을 수 없습니다.` });
      return;
    }

    // '열린 방'은 계정으로 들어가야 기기가 바뀌어도 캐릭터가 이어진다.
    if (room.crew) {
      this.sendJson(client, { type: 'error', message: USE_LIST });
      return;
    }
    const savedKey = room.playerKeys.get(playerId);
    if (savedKey !== undefined && savedKey !== playerKey) {
      this.sendJson(client, { type: 'error', message: '이 원정대의 저장 기록은 처음 입장한 브라우저에서 이어갈 수 있어요.' });
      return;
    }
    if (room.lobby) { this.enterLobby(room, client, { playerId, playerName, playerKey }); return; }
    await this.enterRoom(room, client, playerId, playerName, playerKey);
  }

  private async enterRoom(
    room: GameRoom,
    client: HubClient,
    playerId: string,
    playerName: string,
    playerKey?: string,
    crew?: { landing: boolean },
  ): Promise<void> {
    const existingMember = room.members.get(playerId);
    if (existingMember) {
      this.bindings.delete(existingMember.socket.id);
      room.members.delete(playerId);
      existingMember.socket.close(1000, 'Reconnected elsewhere');
    }

    room.sim.addOrReconnectPlayer(playerId, playerName);

    const emptySince = room.members.size === 0 ? room.emptySince : undefined;
    let settlementId: number | undefined;
    if (emptySince !== undefined) {
      room.emptySince = undefined;
      const result = settleIdleProduction(room.sim, Date.now() - emptySince);
      if (result) settlementId = room.journal.append(result).id;
    }
    const reserved = this.reservePlayerKey(room, playerId, playerKey);
    this.attachMemberToRoom(room, client, playerId, playerName, settlementId, crew);
    if (emptySince !== undefined || reserved || room.storageUpgraded) await this.persistRoom(room, 'auto', false);
  }

  private reservePlayerKey(room: GameRoom, playerId: string, key?: string): boolean {
    if (room.playerKeys.has(playerId) || !isPlayerKey(key)) return false;
    room.playerKeys.set(playerId, key);
    return true;
  }

  private attachMemberToRoom(
    room: GameRoom,
    client: HubClient,
    playerId: string,
    playerName: string,
    settlementId?: number,
    crew?: { landing: boolean },
  ): void {
    const p = room.sim.players.get(playerId);
    if (p) {
      p.connected = true;
      room.sim.renamePlayer(p, playerName);
    }
    room.sim.threat.setScaling(room.sim.getConnectedPlayers().length, room.sim.difficulty);

    const member: RoomMember = {
      playerId,
      socket: client,
      latestInput: {
        moveX: 0,
        moveY: 0,
        aimWorldX: (p?.x ?? 0.5) + 1,
        aimWorldY: p?.y ?? 0.5,
        dashPressed: false,
        primaryHeld: false,
        primaryPressed: false,
        interactPressed: false,
        interactHeld: false,
        selectedHotbarSlot: p?.selectedHotbarIndex ?? 0,
      },
    };
    if (this.refreshBoard(room)) void this.persistRoom(room, 'auto', false);
    room.members.set(playerId, member);
    this.bindings.set(client.id, { kind: 'ws_room', roomCode: room.roomCode, playerId });

    const snapshot = serializeSimulation(room.sim, {
      worldId: room.roomCode,
      worldName: room.worldName,
      reason: 'auto',
    });
    this.sendJson(client, {
      type: 'welcome',
      roomCode: room.roomCode,
      playerId,
      snapshot,
      serverTick: room.tickCount,
      journal: { ...room.journal.visit(playerId), settlementId },
      board: room.boardView,
      crew,
    });
  }

  private logChange(room: GameRoom, change: JournalChange): void {
    this.broadcastRoom(room, { type: 'room_journal', entry: room.journal.append(change) });
  }

  private refreshBoard(room: GameRoom): boolean {
    let milestone = false;
    const board = room.board.evaluate(room.sim, change => {
      milestone = true;
      this.logChange(room, change);
    });
    const signature = JSON.stringify(board);
    if (room.boardSignature !== signature) {
      room.boardSignature = signature;
      room.boardView = board;
      this.broadcastRoom(room, { type: 'room_board', board });
    }
    return milestone;
  }

  private wireRoomEvents(room: GameRoom): void {
    if (room.crew) room.sim.captainId = crewPlayerId(room.crew.owner);
    const emitEvent = (ev: SimEventPacket): void => {
      this.broadcastRoom(room, { type: 'event', event: ev });
    };
    const structures = new Map<string, TileObjectType>();
    for (const { coord, newTile } of room.sim.world.getModifiedTiles()) {
      if (journalStructures.has(newTile.object)) structures.set(tileKey(coord), newTile.object);
    }
    const log = (change: JournalChange) => this.logChange(room, change);
    room.sim.onNews((text) => log({ kind: 'news', text }));

    room.sim.world.onTileChanged((delta) => {
      room.pendingDeltas.push(delta);
      const key = tileKey(delta.coord);
      const object = delta.newTile.object;
      if (journalStructures.has(object)) {
        if (structures.get(key) !== object) log({ kind: 'built', coord: delta.coord, object });
        structures.set(key, object);
      } else structures.delete(key);
    });
    room.sim.onToast((message, targetPlayerId) => {
      emitEvent({ type: 'toast', message, targetPlayerId });
    });
    room.sim.onTileDamaged((event) => emitEvent({ type: 'tile_damaged', event }));
    room.sim.onTileBroken((event) => {
      emitEvent({ type: 'tile_broken', event });
      if (room.board.recordMining(event, log)) room.boardChanged = true;
    });
    room.sim.onSurveyedTerminalUsed((coord, playerId) => {
      const result = room.board.useExpeditionTerminal(room.sim, coord, playerId, log);
      if (result === 'completed') {
        room.boardChanged = true;
        emitEvent({ type: 'toast', message: '유적 합동 원정을 완료했어요. 협동 보드에서 팀 보상을 받아요.' });
      } else if (result === 'need_partner') {
        emitEvent({ type: 'toast', message: '다른 팀원이 단말기 곁에 도착하면 다시 조사해 주세요.', targetPlayerId: playerId });
      }
    });
    room.sim.onMeleeSwing((event) => emitEvent({ type: 'melee_swing', event }));
    room.sim.onShot((event) => emitEvent({ type: 'shot', event }));
    room.sim.onExplosion((event) => emitEvent({ type: 'explosion', event }));
    room.sim.onCorePulse((event) => emitEvent({ type: 'core_pulse', event }));
    room.sim.onEnemyDamaged((event) => emitEvent({ type: 'enemy_damaged', event }));
    room.sim.onPlayerDamaged((event) => emitEvent({ type: 'player_damaged', event }));
    room.sim.onStructureRepaired((event) => emitEvent({ type: 'structure_repaired', event }));
    room.sim.onPlayerRevived((event) => emitEvent({ type: 'player_revived', event }));
    room.sim.onPing((event) => emitEvent({ type: 'ping', event }));
    room.sim.onChat((event) => emitEvent({ type: 'chat', event }));
    room.sim.onPowerEvent((event) => emitEvent({ type: 'power_event', event }));
    room.sim.onRocketEvent((event) => emitEvent({ type: 'rocket_event', event }));
    room.sim.onCoreDamaged((event) => emitEvent({ type: 'core_damaged', event }));
    room.sim.onCorePlaced(() => {
      void this.persistRoom(room, 'auto', true);
    });
    room.sim.onWorldMilestone(() => { void this.persistRoom(room, 'auto', true); });
    room.sim.onWaveWarningStarted((event) => {
      emitEvent({ type: 'wave_warning', event });
      void this.persistRoom(room, 'pre_wave', true);
    });
    room.sim.onWaveCleared((waveNumber) => {
      emitEvent({ type: 'wave_cleared', waveNumber });
      for (const entry of room.sim.latestRaidReport?.entries.slice(0, 8) ?? []) {
        log({ kind: entry.kind === 'ammo' ? 'ammo_empty' : entry.kind === 'wire' ? 'wire_down' : 'raid_damage', coord: entry.coord });
      }
      log({ kind: 'raid_cleared', wave: waveNumber });
      void this.persistRoom(room, 'wave_clear', true);
    });
  }

  private handleSignalHost(client: HubClient, rawCode: string, playerId: string): void {
    const roomCode = (rawCode || generateRoomCode()).trim().toUpperCase();
    const existing = this.rtcRooms.get(roomCode);
    if (existing && existing.hostSocket.id !== client.id) {
      this.sendJson(client, { type: 'signal_error', message: `방 코드 '${roomCode}'이 이미 사용 중입니다.` });
      return;
    }
    this.rtcRooms.set(roomCode, {
      roomCode,
      hostSocket: client,
      hostId: playerId,
      peers: new Map(),
    });
    this.bindings.set(client.id, { kind: 'rtc_host', roomCode, playerId });
    this.sendJson(client, { type: 'signal_hosted', roomCode });
  }

  private handleSignalJoin(client: HubClient, rawCode: string, peerId: string, peerName: string): void {
    const roomCode = rawCode.trim().toUpperCase();
    const rtc = this.rtcRooms.get(roomCode);
    if (!rtc) {
      this.sendJson(client, { type: 'signal_error', message: `WebRTC 방 '${roomCode}'을 찾을 수 없습니다.` });
      return;
    }
    rtc.peers.set(peerId, client);
    this.bindings.set(client.id, { kind: 'rtc_peer', roomCode, playerId: peerId });
    this.sendJson(rtc.hostSocket, {
      type: 'signal_join',
      roomCode,
      peerId,
      peerName,
    });
  }

  private relaySignal(rawCode: string, toId: string, msg: SignalMessage): void {
    const rtc = this.rtcRooms.get(rawCode.trim().toUpperCase());
    if (!rtc) return;
    if (toId === rtc.hostId) {
      this.sendJson(rtc.hostSocket, msg);
      return;
    }
    const peerSocket = rtc.peers.get(toId);
    if (peerSocket) {
      this.sendJson(peerSocket, msg);
    }
  }

  public handleClose(client: HubClient): void {
    this.joining.delete(client.id);
    const bind = this.bindings.get(client.id);
    if (!bind) return;
    this.bindings.delete(client.id);

    if (bind.kind === 'crew_wait') {
      const room = this.rooms.get(bind.roomCode);
      if (room?.waiting?.get(bind.playerId) === client) {
        room.waiting.delete(bind.playerId);
        room.avatars!.delete(bind.playerId);
        if (room.lobby) {
          room.lobby.guests.delete(bind.playerId);
          if (room.lobby.owner === bind.playerId) room.lobby.owner = [...room.lobby.guests.keys()][0] ?? '';
        }
        this.broadcastWaiting(room);
      }
      return;
    }

    if (bind.kind === 'ws_room') {
      const room = this.rooms.get(bind.roomCode);
      if (!room) return;
      const member = room.members.get(bind.playerId);
      if (member && member.socket.id === client.id) {
        room.members.delete(bind.playerId);
        room.journal.markPresent(bind.playerId);
        room.sim.disconnectPlayer(bind.playerId);
        if (room.members.size === 0) room.emptySince = Date.now();
        void this.persistRoom(room, room.members.size === 0 ? 'exit' : 'auto', false);
      }
      return;
    }

    if (bind.kind === 'rtc_host') {
      const rtc = this.rtcRooms.get(bind.roomCode);
      if (rtc && rtc.hostSocket.id === client.id) {
        for (const peer of rtc.peers.values()) {
          this.sendJson(peer, {
            type: 'signal_peer_left',
            roomCode: rtc.roomCode,
            peerId: rtc.hostId,
          });
        }
        this.rtcRooms.delete(bind.roomCode);
      }
      return;
    }

    if (bind.kind === 'rtc_peer') {
      const rtc = this.rtcRooms.get(bind.roomCode);
      // 다시 들어온 팀원의 옛 연결이 늦게 닫혀도 새 연결은 그대로 둔다.
      if (rtc?.peers.get(bind.playerId) === client) {
        rtc.peers.delete(bind.playerId);
        this.sendJson(rtc.hostSocket, {
          type: 'signal_peer_left',
          roomCode: rtc.roomCode,
          peerId: bind.playerId,
        });
      }
    }
  }

  private broadcastRoom(room: GameRoom, msg: HostToClientMessage): void {
    const raw = JSON.stringify(msg);
    for (const member of room.members.values()) {
      member.socket.send(raw);
    }
  }

  private sendJson(client: HubClient, msg: HostToClientMessage | SignalMessage): void {
    client.send(JSON.stringify(msg));
  }

  private async persistRoom(room: GameRoom, reason: SaveReason, pushBackup: boolean): Promise<void> {
    try {
      const snap: WorldSaveSnapshot = serializeSimulation(room.sim, {
        worldId: room.roomCode,
        worldName: room.worldName,
        reason,
      });
      if (pushBackup) {
        room.record = pushSafeBackup(room.record, snap);
      } else {
        room.record = {
          ...room.record,
          updatedAt: snap.savedAt,
          latest: snap,
        };
      }
      const payload = JSON.stringify({ ...room.record, roomJournal: room.journal.save(), roomBoard: room.board.save(),
        emptySince: room.emptySince, playerKeys: Array.from(room.playerKeys), crew: room.crew });
      // Keep whole-room saves ordered even when two changes land in the same tick.
      const write = (room.pendingWrite ?? Promise.resolve()).then(() => this.store.write(room.roomCode, payload));
      room.pendingWrite = write.catch(() => {});
      await write;
      room.storageUpgraded = false;
    } catch {
      // 일시적인 저장 오류로 서버 루프가 죽지 않게 한다.
    }
  }

  private async loadRoomFromStore(roomCode: string): Promise<GameRoom | null> {
    try {
      const text = await this.store.read(roomCode);
      if (!text) return null;
      const { roomJournal, roomBoard, emptySince, playerKeys, personalLockers, crew, ...record } = JSON.parse(text) as WorldSlotRecord & {
        roomJournal?: SavedRoomJournal; roomBoard?: SavedRoomBoard; emptySince?: number;
        playerKeys?: [string, string][]; personalLockers?: SerializedChest[]; crew?: Crew;
      };
      if (!record?.latest) return null;
      const sim = deserializeSimulation(record.latest, undefined, undefined, personalLockers);
      const keys = new Map((playerKeys ?? []).filter(([, key]) => isPlayerKey(key)));
      for (const p of sim.players.values()) {
        p.connected = false;
      }
      const room: GameRoom = {
        roomCode,
        worldName: record.worldName || `월드 ${roomCode}`,
        sim,
        members: new Map(),
        record,
        tickCount: 0,
        autosaveTimer: 0,
        pendingDeltas: [],
        journal: new RoomJournal(roomJournal),
        board: new RoomBoard(roomBoard),
        playerKeys: keys,
        crew,
        waiting: new Map(),
        avatars: new Map(),
        storageUpgraded: personalLockers !== undefined,
        emptySince: typeof emptySince === 'number' && Number.isFinite(emptySince) ? emptySince : undefined,
      };
      this.wireRoomEvents(room);
      return room;
    } catch {
      return null;
    }
  }
}
