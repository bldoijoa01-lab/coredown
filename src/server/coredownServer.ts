import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type HttpServer } from 'node:http';
import { join } from 'node:path';
import {
  BALANCE,
  GameSimulation,
  applyClientAction,
  buildStatePacket,
  deserializeSimulation,
  generateRoomCode,
  pushSafeBackup,
  serializeSimulation,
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
import { MinimalWsServer, type MinimalWsClient } from './wsServer';

interface RoomMember {
  readonly playerId: string;
  readonly socket: MinimalWsClient;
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
}

interface ClientBinding {
  kind: 'ws_room' | 'rtc_host' | 'rtc_peer';
  roomCode: string;
  playerId: string;
}

interface RtcRoom {
  readonly roomCode: string;
  hostSocket: MinimalWsClient;
  hostId: string;
  peers: Map<string, MinimalWsClient>;
}

export interface CoredownServerOptions {
  dataDir?: string;
  tickRateHz?: number;
}

export class CoredownServer {
  private readonly dataDir: string;
  private readonly tickIntervalMs: number;
  private readonly wsServer: MinimalWsServer;
  private readonly rooms = new Map<string, GameRoom>();
  private readonly rtcRooms = new Map<string, RtcRoom>();
  private readonly bindings = new Map<string, ClientBinding>();

  private ownedHttpServer: HttpServer | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickTime = Date.now();

  constructor(options: CoredownServerOptions = {}) {
    this.dataDir = options.dataDir ?? '.coredown-saves';
    const hz = options.tickRateHz ?? 20;
    this.tickIntervalMs = Math.max(16, Math.round(1000 / hz));
    this.wsServer = new MinimalWsServer({
      onMessage: (client, text) => {
        void this.handleMessage(client, text);
      },
      onClose: (client) => this.handleClose(client),
    });
  }

  public attachToHttpServer(httpServer: HttpServer, pathPrefix = '/ws'): void {
    this.wsServer.attach(httpServer, pathPrefix);
    this.startLoop();
  }

  public async listen(port = 8787, host = '0.0.0.0'): Promise<number> {
    await mkdir(this.dataDir, { recursive: true });
    const httpServer = createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, rooms: this.rooms.size, rtcRooms: this.rtcRooms.size }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Coredown WebSocket & WebRTC Signaling Server');
    });

    this.ownedHttpServer = httpServer;
    this.attachToHttpServer(httpServer, '/ws');

    return await new Promise<number>((resolve) => {
      httpServer.listen(port, host, () => {
        const addr = httpServer.address();
        const boundPort = typeof addr === 'object' && addr ? addr.port : port;
        resolve(boundPort);
      });
    });
  }

  public async close(): Promise<void> {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }

    const saves: Array<Promise<void>> = [];
    for (const room of this.rooms.values()) {
      saves.push(this.persistRoom(room, 'exit', false));
    }
    await Promise.allSettled(saves);

    this.wsServer.closeAll();
    this.rooms.clear();
    this.rtcRooms.clear();
    this.bindings.clear();

    if (this.ownedHttpServer) {
      const server = this.ownedHttpServer;
      this.ownedHttpServer = null;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  private startLoop(): void {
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

  private async handleMessage(client: MinimalWsClient, raw: string): Promise<void> {
    let msg: SignalMessage | ClientToHostMessage;
    try {
      msg = JSON.parse(raw) as SignalMessage | ClientToHostMessage;
    } catch {
      this.sendJson(client, { type: 'error', message: '잘못된 JSON 메시지입니다.' });
      return;
    }

    switch (msg.type) {
      case 'ws_create':
        await this.handleWsCreate(client, msg);
        return;
      case 'ws_join':
        await this.handleWsJoin(client, msg.roomCode, msg.playerId, msg.playerName);
        return;
      case 'input': {
        const bind = this.bindings.get(client.id);
        if (bind?.kind !== 'ws_room') return;
        const room = this.rooms.get(bind.roomCode);
        const member = room?.members.get(bind.playerId);
        if (member) {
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
        if (!room) return;
        applyClientAction(room.sim, bind.playerId, msg.action);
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
    client: MinimalWsClient,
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
    };
    this.wireRoomEvents(room);
    this.rooms.set(roomCode, room);

    this.attachMemberToRoom(room, client, msg.playerId, msg.playerName);
    await this.persistRoom(room, 'manual', false);
  }

  private async handleWsJoin(
    client: MinimalWsClient,
    rawCode: string,
    playerId: string,
    playerName: string,
  ): Promise<void> {
    const roomCode = rawCode.trim().toUpperCase();
    let room = this.rooms.get(roomCode);
    if (!room) {
      const loaded = await this.loadRoomFromDisk(roomCode);
      if (loaded) {
        room = loaded;
        this.rooms.set(roomCode, room);
      }
    }
    if (!room) {
      this.sendJson(client, { type: 'error', message: `방 코드 '${roomCode}'을 찾을 수 없습니다.` });
      return;
    }

    const existingMember = room.members.get(playerId);
    if (existingMember) {
      existingMember.socket.close(1000, 'Reconnected elsewhere');
      room.members.delete(playerId);
    }

    const p = room.sim.addOrReconnectPlayer(playerId, playerName);
    if (!p) {
      this.sendJson(client, { type: 'error', message: `방이 가득 찼습니다 (${BALANCE.MAX_PLAYERS}/${BALANCE.MAX_PLAYERS}).` });
      return;
    }

    this.attachMemberToRoom(room, client, playerId, playerName);
  }

  private attachMemberToRoom(
    room: GameRoom,
    client: MinimalWsClient,
    playerId: string,
    playerName: string,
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
    });
  }

  private wireRoomEvents(room: GameRoom): void {
    const emitEvent = (ev: SimEventPacket): void => {
      this.broadcastRoom(room, { type: 'event', event: ev });
    };

    room.sim.world.onTileChanged((delta) => {
      room.pendingDeltas.push(delta);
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
    room.sim.onCorePlaced(() => {
      void this.persistRoom(room, 'auto', true);
    });
    room.sim.onWaveWarningStarted((event) => {
      emitEvent({ type: 'wave_warning', event });
      void this.persistRoom(room, 'pre_wave', true);
    });
    room.sim.onWaveCleared((waveNumber) => {
      emitEvent({ type: 'wave_cleared', waveNumber });
      void this.persistRoom(room, 'wave_clear', true);
    });
  }

  private handleSignalHost(client: MinimalWsClient, rawCode: string, playerId: string): void {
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

  private handleSignalJoin(client: MinimalWsClient, rawCode: string, peerId: string, peerName: string): void {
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

  private handleClose(client: MinimalWsClient): void {
    const bind = this.bindings.get(client.id);
    if (!bind) return;
    this.bindings.delete(client.id);

    if (bind.kind === 'ws_room') {
      const room = this.rooms.get(bind.roomCode);
      if (!room) return;
      const member = room.members.get(bind.playerId);
      if (member && member.socket.id === client.id) {
        room.members.delete(bind.playerId);
        room.sim.disconnectPlayer(bind.playerId);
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

  private sendJson(client: MinimalWsClient, msg: HostToClientMessage | SignalMessage): void {
    client.send(JSON.stringify(msg));
  }

  private async persistRoom(room: GameRoom, reason: SaveReason, pushBackup: boolean): Promise<void> {
    try {
      await mkdir(this.dataDir, { recursive: true });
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
      const filePath = join(this.dataDir, `${room.roomCode}.json`);
      await writeFile(filePath, JSON.stringify(room.record), 'utf8');
    } catch {
      // Avoid crashing server loop on transient FS error.
    }
  }

  private async loadRoomFromDisk(roomCode: string): Promise<GameRoom | null> {
    try {
      const filePath = join(this.dataDir, `${roomCode}.json`);
      const text = await readFile(filePath, 'utf8');
      const record = JSON.parse(text) as WorldSlotRecord;
      if (!record?.latest) return null;
      const sim = deserializeSimulation(record.latest);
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
      };
      this.wireRoomEvents(room);
      return room;
    } catch {
      return null;
    }
  }
}
