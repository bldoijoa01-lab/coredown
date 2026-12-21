import {
  BALANCE,
  CHEST_INVENTORY_SLOTS,
  GameSimulation,
  applyClientAction,
  buildStatePacket,
  deserializeSimulation,
  generateRoomCode,
  pushSafeBackup,
  serializeSimulation,
  tileKey,
  TileObjectType,
  type ClientToHostMessage,
  type Difficulty,
  type HostToClientMessage,
  type ItemStack,
  type PlayerInputState,
  type SaveReason,
  type SignalMessage,
  type SimEventPacket,
  type TileDelta,
  type WorldSaveSnapshot,
  type WorldSlotRecord,
} from '../core';
import { Inventory } from '../core/items/inventory';
import { RoomAccess } from './roomAccess';
import { RoomJournal, type SavedRoomJournal } from './roomJournal';
import type { JournalChange } from '../core/net/roomJournal';
import type { RoomBoardView } from '../core/net/roomBoard';
import { RoomBoard, type SavedRoomBoard } from './roomBoard';
import { settleIdleProduction } from './idleProduction';

const journalStructures = new Set([
  TileObjectType.Core, TileObjectType.Relay, TileObjectType.Turret, TileObjectType.Generator,
  TileObjectType.SolarPanel, TileObjectType.GeothermalGenerator, TileObjectType.RocketPad,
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
}

interface SavedLocker {
  key: string;
  ownerId: string;
  slots: readonly ItemStack[];
}

const isPlayerKey = (key?: string): key is string => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key);

interface ClientBinding {
  kind: 'ws_room' | 'rtc_host' | 'rtc_peer';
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
  accessCode?: string;
}

/** 방, 시뮬레이션, WebRTC 신호 중계를 담당하는 전송 방식 독립 서버 로직. */
export class RoomHub {
  private readonly store: SaveStore;
  private readonly access: RoomAccess;
  private readonly tickIntervalMs: number;
  private readonly rooms = new Map<string, GameRoom>();
  private readonly rtcRooms = new Map<string, RtcRoom>();
  private readonly bindings = new Map<string, ClientBinding>();
  private readonly joining = new Set<string>();

  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickTime = Date.now();

  constructor(options: RoomHubOptions) {
    this.store = options.store;
    this.access = new RoomAccess(options.accessCode);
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

      const inputs = new Map<string, PlayerInputState>();
      for (const m of room.members.values()) {
        inputs.set(m.playerId, { ...m.latestInput });
        m.latestInput.dashPressed = false;
        m.latestInput.primaryPressed = false;
        m.latestInput.interactPressed = false;
        m.latestInput.toggleHotbarSetPressed = false;
        m.latestInput.skipBleedoutPressed = false;
      }

      const lockerRevision = room.sim.lockerRevision;
      room.sim.tickMultiplayer(dt, inputs, false);
      if (room.sim.lockerRevision !== lockerRevision) void this.persistRoom(room, 'auto', false);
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
      if (room.tickCount % 10 === 0 && this.refreshBoard(room)) void this.persistRoom(room, 'auto', false);

      for (const member of room.members.values()) {
        const packet = buildStatePacket(room.sim, room.tickCount, member.playerId);
        this.sendJson(member.socket, { type: 'state', packet });
      }

      if (room.autosaveTimer >= BALANCE.AUTOSAVE_INTERVAL_SECONDS) {
        room.autosaveTimer = 0;
        void this.persistRoom(room, 'auto', false);
      }
    }
  }

  public async handleMessage(client: HubClient, raw: string): Promise<void> {
    let msg: SignalMessage | ClientToHostMessage;
    try {
      msg = JSON.parse(raw) as SignalMessage | ClientToHostMessage;
    } catch {
      this.sendJson(client, { type: 'error', message: '잘못된 JSON 메시지입니다.' });
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'ws_create' || msg.type === 'ws_join') {
      const message = this.access.check(msg.accessCode, client.connectionAddress);
      if (message) {
        this.sendJson(client, { type: 'error', code: 'room_access', message });
        return;
      }
      if (this.bindings.has(client.id) || this.joining.has(client.id)) return;
    }

    switch (msg.type) {
      case 'ws_create':
        await this.handleWsCreate(client, msg);
        return;
      case 'ws_join':
        await this.handleWsJoin(client, msg.roomCode, msg.playerId, msg.playerName, msg.playerKey);
        return;
      case 'input': {
        const bind = this.bindings.get(client.id);
        if (bind?.kind !== 'ws_room') return;
        const room = this.rooms.get(bind.roomCode);
        const member = room?.members.get(bind.playerId);
        if (member?.socket.id === client.id) {
          member.latestInput = {
            ...msg.input,
            dashPressed: member.latestInput.dashPressed || msg.input.dashPressed,
            primaryPressed: member.latestInput.primaryPressed || msg.input.primaryPressed,
            interactPressed: member.latestInput.interactPressed || msg.input.interactPressed,
            toggleHotbarSetPressed:
              Boolean(member.latestInput.toggleHotbarSetPressed || msg.input.toggleHotbarSetPressed),
            skipBleedoutPressed:
              Boolean(member.latestInput.skipBleedoutPressed || msg.input.skipBleedoutPressed),
          };
        }
        return;
      }
      case 'action': {
        const bind = this.bindings.get(client.id);
        if (bind?.kind !== 'ws_room') return;
        const room = this.rooms.get(bind.roomCode);
        if (!room || room.members.get(bind.playerId)?.socket.id !== client.id) return;
        const lockerRevision = room.sim.lockerRevision;
        applyClientAction(room.sim, bind.playerId, msg.action);
        if (room.sim.lockerRevision !== lockerRevision) await this.persistRoom(room, 'auto', false);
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
          void this.persistRoom(room, 'auto', false);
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
    let roomCode = generateRoomCode();
    while (this.rooms.has(roomCode) || this.rtcRooms.has(roomCode)) {
      roomCode = generateRoomCode();
    }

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
        localPlayerId: msg.playerId,
        localPlayerName: msg.playerName,
      });
    }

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
    };
    this.reservePlayerKey(room, msg.playerId, msg.playerKey);
    this.wireRoomEvents(room);
    this.rooms.set(roomCode, room);

    this.attachMemberToRoom(room, client, msg.playerId, msg.playerName);
    await this.persistRoom(room, 'manual', false);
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
      const loaded = await this.loadRoomFromStore(roomCode);
      if (!this.joining.delete(client.id) || this.bindings.has(client.id)) return;
      // Concurrent joins share the first restored instance and its settlement marker.
      room = this.rooms.get(roomCode) ?? loaded ?? undefined;
      if (room) this.rooms.set(roomCode, room);
    }
    if (!room) {
      this.sendJson(client, { type: 'error', message: `방 코드 '${roomCode}'을 찾을 수 없습니다.` });
      return;
    }

    const savedKey = room.playerKeys.get(playerId);
    if (savedKey !== undefined && savedKey !== playerKey) {
      this.sendJson(client, { type: 'error', message: '이 원정대의 저장 기록은 처음 입장한 브라우저에서 이어갈 수 있어요.' });
      return;
    }
    const existingMember = room.members.get(playerId);
    if (existingMember) {
      this.bindings.delete(existingMember.socket.id);
      room.members.delete(playerId);
      existingMember.socket.close(1000, 'Reconnected elsewhere');
    }

    const p = room.sim.addOrReconnectPlayer(playerId, playerName);
    if (!p) {
      this.sendJson(client, { type: 'error', message: `방이 가득 찼습니다 (${BALANCE.MAX_PLAYERS}/${BALANCE.MAX_PLAYERS}).` });
      return;
    }

    const emptySince = room.members.size === 0 ? room.emptySince : undefined;
    let settlementId: number | undefined;
    if (emptySince !== undefined) {
      room.emptySince = undefined;
      const result = settleIdleProduction(room.sim, Date.now() - emptySince);
      if (result) settlementId = room.journal.append(result).id;
    }
    const reserved = this.reservePlayerKey(room, playerId, playerKey);
    this.attachMemberToRoom(room, client, playerId, playerName, settlementId);
    if (emptySince !== undefined || reserved) await this.persistRoom(room, 'auto', false);
  }

  private reservePlayerKey(room: GameRoom, playerId: string, key?: string): boolean {
    if (room.playerKeys.has(playerId) || !isPlayerKey(key)) return false;
    room.playerKeys.set(playerId, key);
    room.sim.lockerPlayers.add(playerId);
    return true;
  }

  private attachMemberToRoom(
    room: GameRoom,
    client: HubClient,
    playerId: string,
    playerName: string,
    settlementId?: number,
  ): void {
    const p = room.sim.players.get(playerId);
    if (p) {
      p.connected = true;
      if (playerName.trim()) p.name = playerName.trim().slice(0, 20);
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
      includeLockerFixtures: true,
    });
    this.sendJson(client, {
      type: 'welcome',
      roomCode: room.roomCode,
      playerId,
      snapshot,
      serverTick: room.tickCount,
      journal: { ...room.journal.visit(playerId), settlementId },
      board: room.boardView,
      personalLockerEnabled: room.playerKeys.has(playerId),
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
    const emitEvent = (ev: SimEventPacket): void => {
      this.broadcastRoom(room, { type: 'event', event: ev });
    };
    const structures = new Map<string, TileObjectType>();
    for (const { coord, newTile } of room.sim.world.getModifiedTiles()) {
      if (journalStructures.has(newTile.object)) structures.set(tileKey(coord), newTile.object);
    }
    const log = (change: JournalChange) => this.logChange(room, change);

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
    room.sim.onTileBroken((event) => emitEvent({ type: 'tile_broken', event }));
    room.sim.onMeleeSwing((event) => emitEvent({ type: 'melee_swing', event }));
    room.sim.onShot((event) => emitEvent({ type: 'shot', event }));
    room.sim.onExplosion((event) => emitEvent({ type: 'explosion', event }));
    room.sim.onCorePulse((event) => emitEvent({ type: 'core_pulse', event }));
    room.sim.onEnemyDamaged((event) => emitEvent({ type: 'enemy_damaged', event }));
    room.sim.onPlayerDamaged((event) => emitEvent({ type: 'player_damaged', event }));
    room.sim.onStructureRepaired((event) => emitEvent({ type: 'structure_repaired', event }));
    room.sim.onPlayerRevived((event) => emitEvent({ type: 'player_revived', event }));
    room.sim.onPing((event) => emitEvent({ type: 'ping', event }));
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
      if (rtc) {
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
        includeLockerFixtures: true,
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
      const personalLockers: SavedLocker[] = Array.from(room.sim.personalLockers, ([key, locker]) => ({
        key, ownerId: locker.ownerId, slots: locker.inventory.getSlotsSnapshot(),
      }));
      const payload = JSON.stringify({ ...room.record, roomJournal: room.journal.save(), roomBoard: room.board.save(),
        emptySince: room.emptySince, personalLockers, playerKeys: Array.from(room.playerKeys) });
      // Keep whole-room saves ordered even when two changes land in the same tick.
      const write = (room.pendingWrite ?? Promise.resolve()).then(() => this.store.write(room.roomCode, payload));
      room.pendingWrite = write.catch(() => {});
      await write;
    } catch {
      // 일시적인 저장 오류로 서버 루프가 죽지 않게 한다.
    }
  }

  private async loadRoomFromStore(roomCode: string): Promise<GameRoom | null> {
    try {
      const text = await this.store.read(roomCode);
      if (!text) return null;
      const { roomJournal, roomBoard, emptySince, playerKeys, personalLockers, ...record } = JSON.parse(text) as WorldSlotRecord & {
        roomJournal?: SavedRoomJournal; roomBoard?: SavedRoomBoard; emptySince?: number;
        playerKeys?: [string, string][]; personalLockers?: SavedLocker[];
      };
      if (!record?.latest) return null;
      const sim = deserializeSimulation(record.latest, undefined, undefined, true);
      const keys = new Map((playerKeys ?? []).filter(([, key]) => isPlayerKey(key)));
      for (const id of keys.keys()) sim.lockerPlayers.add(id);
      const fixtures = new Set(record.latest.modifiedTiles.filter(delta => delta.newTile.object === TileObjectType.PersonalLocker)
        .map(delta => tileKey(delta.coord)));
      for (const locker of personalLockers ?? []) {
        if (!keys.has(locker.ownerId) || !fixtures.has(locker.key)) continue;
        const inventory = new Inventory(CHEST_INVENTORY_SLOTS);
        inventory.replaceAllSlots(locker.slots);
        sim.personalLockers.set(locker.key, { ownerId: locker.ownerId, inventory });
      }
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
        emptySince: typeof emptySince === 'number' && Number.isFinite(emptySince) ? emptySince : undefined,
      };
      this.wireRoomEvents(room);
      return room;
    } catch {
      return null;
    }
  }
}
