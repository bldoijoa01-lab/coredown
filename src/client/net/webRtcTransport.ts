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
  applyClientAction,
  mergePlayerInput,
  applyStatePacket,
  buildStatePacket,
  createEmptyInput,
  deserializeSimulation,
  NEW_WORLD_LAYOUT,
  generateRoomCode,
  serializeSimulation,
  type ClientToHostMessage,
  type ConnectionState,
  type GameSimulationOptions,
  type HostToClientMessage,
  type IGameTransport,
  type ItemId,
  type PlayerAction,
  type PlayerInputState,
  type SignalMessage,
  type SimEventPacket,
  type TileDelta,
  type TransportMode,
  type WorldSaveSnapshot,
} from '../../core';
import { defaultWsUrl } from './webSocketTransport';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

/**
 * Dual signaling adapter: uses WebSocket /ws when available AND same-origin BroadcastChannel
 * fallback so two browser tabs can connect via WebRTC P2P even without a relay server.
 */
class SignalingChannel {
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private readonly roomCode: string;
  private readonly onMsg: (msg: SignalMessage) => void;
  private readonly pendingWs: string[] = [];
  private closed = false;
  private retryMs = 3000;

  /** onReopen을 주면 중계 서버와 끊겼을 때 다시 연결하고 알려 준다. */
  constructor(roomCode: string, wsUrl: string | undefined, onMsg: (msg: SignalMessage) => void, private readonly onReopen?: () => void) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.onMsg = onMsg;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`coredown-rtc-${this.roomCode}`);
        this.bc.onmessage = (ev) => {
          if (ev.data && typeof ev.data === 'object') {
            this.onMsg(ev.data as SignalMessage);
          }
        };
      } catch {
        this.bc = null;
      }
    }

    this.connect((wsUrl && wsUrl.trim()) || defaultWsUrl());
  }

  private connect(url: string, again = false): void {
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.addEventListener('open', () => {
        this.retryMs = 3000;
        if (again) this.onReopen?.();
        for (const raw of this.pendingWs.splice(0, this.pendingWs.length)) {
          ws.send(raw);
        }
      });
      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as SignalMessage;
          if (msg.type.startsWith('signal_')) {
            this.onMsg(msg);
          }
        } catch {
          // ignore
        }
      });
      ws.addEventListener('close', () => {
        if (this.closed || !this.onReopen) return;
        setTimeout(() => { if (!this.closed) this.connect(url, true); }, this.retryMs);
        this.retryMs = Math.min(30_000, this.retryMs * 2);
      });
      ws.addEventListener('error', () => {
        // Silently fall back to BroadcastChannel when no signaling server exists.
      });
    } catch {
      this.ws = null;
    }
  }

  public send(msg: SignalMessage): void {
    const raw = JSON.stringify(msg);
    if (this.ws) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(raw);
      } else if (this.ws.readyState === WebSocket.CONNECTING) {
        this.pendingWs.push(raw);
      }
    }
    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // ignore
      }
    }
  }

  public close(): void {
    this.closed = true;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
  }
}

interface HostPeer {
  readonly peerId: string;
  readonly peerName: string;
  readonly pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  latestInput: PlayerInputState;
}

export interface WebRtcHostOptions {
  seed: number;
  worldId: string;
  worldName: string;
  roomCode?: string;
  wsUrl?: string;
  playerId: string;
  playerName: string;
  simOptions?: GameSimulationOptions;
  initialSnapshot?: WorldSaveSnapshot;
  onFinalSave?: (snapshot: WorldSaveSnapshot) => void;
}

export class WebRtcHostTransport implements IGameTransport {
  public readonly mode: TransportMode = 'webrtc';
  public readonly roomCode: string;
  public readonly localPlayerId: string;
  public connectionState: ConnectionState = 'connected';

  private readonly worldId: string;
  private readonly worldName: string;
  private readonly signaling: SignalingChannel;
  private readonly peers = new Map<string, HostPeer>();
  private readonly pendingDeltas: TileDelta[] = [];
  private readonly onFinalSave?: (snapshot: WorldSaveSnapshot) => void;

  private sim: GameSimulation;
  private simUnsubs: Array<() => void> = [];
  private localInput: PlayerInputState = createEmptyInput(0);
  private tickCount = 0;
  private syncTimer = 0;

  constructor(opts: WebRtcHostOptions) {
    this.roomCode = (opts.roomCode || generateRoomCode()).trim().toUpperCase();
    this.worldId = opts.worldId;
    this.worldName = opts.worldName;
    this.localPlayerId = opts.playerId;
    this.onFinalSave = opts.onFinalSave;

    if (opts.initialSnapshot) {
      this.sim = deserializeSimulation(opts.initialSnapshot, opts.playerId, opts.playerName);
    } else {
      this.sim = new GameSimulation(opts.seed, 256, {
        ...opts.simOptions,
        worldLayout: NEW_WORLD_LAYOUT,
        localPlayerId: opts.playerId,
        localPlayerName: opts.playerName,
      });
    }
    this.bindSimEvents();

    this.signaling = new SignalingChannel(this.roomCode, opts.wsUrl, (msg) => {
      void this.handleSignal(msg);
    }, () => this.announceRoom());
    this.announceRoom();
  }

  /** 중계 서버에 방을 올린다. 서버가 바뀌면 다시 올려야 새 팀원이 들어올 수 있다. */
  private announceRoom(): void {
    this.signaling.send({
      type: 'signal_host',
      roomCode: this.roomCode,
      playerId: this.localPlayerId,
    });
  }

  private bindSimEvents(): void {
    for (const u of this.simUnsubs) u();
    this.sim.captainId = this.localPlayerId;
    const broadcastEv = (event: SimEventPacket): void => {
      this.broadcastMsg({ type: 'event', event });
    };
    this.simUnsubs = [
      this.sim.world.onTileChanged((delta) => this.pendingDeltas.push(delta)),
      this.sim.onToast((message, targetPlayerId) => broadcastEv({ type: 'toast', message, targetPlayerId })),
      this.sim.onTileDamaged((event) => broadcastEv({ type: 'tile_damaged', event })),
      this.sim.onTileBroken((event) => broadcastEv({ type: 'tile_broken', event })),
      this.sim.onMeleeSwing((event) => broadcastEv({ type: 'melee_swing', event })),
      this.sim.onShot((event) => broadcastEv({ type: 'shot', event })),
      this.sim.onExplosion((event) => broadcastEv({ type: 'explosion', event })),
      this.sim.onCorePulse((event) => broadcastEv({ type: 'core_pulse', event })),
      this.sim.onWaveWarningStarted((event) => broadcastEv({ type: 'wave_warning', event })),
      this.sim.onWaveCleared((waveNumber) => broadcastEv({ type: 'wave_cleared', waveNumber })),
      this.sim.onEnemyDamaged((event) => broadcastEv({ type: 'enemy_damaged', event })),
      this.sim.onPlayerDamaged((event) => broadcastEv({ type: 'player_damaged', event })),
      this.sim.onStructureRepaired((event) => broadcastEv({ type: 'structure_repaired', event })),
      this.sim.onPlayerRevived((event) => broadcastEv({ type: 'player_revived', event })),
      this.sim.onPing((event) => broadcastEv({ type: 'ping', event })),
      this.sim.onChat((event) => broadcastEv({ type: 'chat', event })),
      this.sim.onPowerEvent((event) => broadcastEv({ type: 'power_event', event })),
      this.sim.onRocketEvent((event) => broadcastEv({ type: 'rocket_event', event })),
      this.sim.onCoreDamaged((event) => broadcastEv({ type: 'core_damaged', event })),
    ];
  }

  private async handleSignal(msg: SignalMessage): Promise<void> {
    if (msg.type === 'signal_join') {
      if (msg.peerId === this.localPlayerId) return;
      await this.acceptPeer(msg.peerId, msg.peerName);
    } else if (msg.type === 'signal_answer' && msg.toId === this.localPlayerId) {
      const peer = this.peers.get(msg.fromId);
      if (peer) {
        try {
          await peer.pc.setRemoteDescription(msg.sdp as RTCSessionDescriptionInit);
        } catch {
          // ignore duplicate answer
        }
      }
    } else if (msg.type === 'signal_ice' && msg.toId === this.localPlayerId) {
      const peer = this.peers.get(msg.fromId);
      if (peer && msg.candidate) {
        try {
          await peer.pc.addIceCandidate(msg.candidate as RTCIceCandidateInit);
        } catch {
          // ignore ICE candidate timing errors
        }
      }
    } else if (msg.type === 'signal_peer_left') {
      // 중계 서버와만 끊긴 팀원은 P2P로 계속 플레이한다.
      if (this.peers.get(msg.peerId)?.dc?.readyState !== 'open') this.removePeer(msg.peerId);
    } else if (msg.type === 'signal_error') {
      // 옛 연결이 서버에 남아 있으면 정리된 뒤 다시 올린다.
      setTimeout(() => { if (this.connectionState === 'connected') this.announceRoom(); }, 5000);
    }
  }

  private async acceptPeer(peerId: string, peerName: string): Promise<void> {
    this.removePeer(peerId);
    const joined = this.sim.addOrReconnectPlayer(peerId, peerName);

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const dc = pc.createDataChannel('coredown', { ordered: true });
    const peer: HostPeer = {
      peerId,
      peerName,
      pc,
      dc,
      latestInput: createEmptyInput(joined.selectedHotbarIndex),
    };
    this.peers.set(peerId, peer);

    dc.onopen = () => {
      const snapshot = serializeSimulation(this.sim, {
        worldId: this.worldId,
        worldName: this.worldName,
        reason: 'auto',
      });
      this.sendToPeer(peer, {
        type: 'welcome',
        roomCode: this.roomCode,
        playerId: peerId,
        snapshot,
        serverTick: this.tickCount,
      });
    };
    dc.onmessage = (ev) => this.handlePeerMessage(peer, String(ev.data));
    // 다시 들어온 팀원의 옛 연결이 늦게 닫혀도 새 연결은 그대로 둔다.
    const drop = (): void => { if (this.peers.get(peerId) === peer) this.removePeer(peerId); };
    dc.onclose = drop;

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.signaling.send({
          type: 'signal_ice',
          roomCode: this.roomCode,
          fromId: this.localPlayerId,
          toId: peerId,
          candidate: ev.candidate.toJSON(),
        });
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        drop();
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.signaling.send({
        type: 'signal_offer',
        roomCode: this.roomCode,
        fromId: this.localPlayerId,
        toId: peerId,
        sdp: offer,
      });
    } catch {
      this.removePeer(peerId);
    }
  }

  private handlePeerMessage(peer: HostPeer, raw: string): void {
    let msg: ClientToHostMessage;
    try {
      msg = JSON.parse(raw) as ClientToHostMessage;
    } catch {
      return;
    }
    if (msg.type === 'input') {
      peer.latestInput = mergePlayerInput(peer.latestInput, msg.input);
    } else if (msg.type === 'action') {
      applyClientAction(this.sim, peer.peerId, msg.action);
    }
  }

  private removePeer(peerId: string): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    this.peers.delete(peerId);
    try {
      peer.dc?.close();
      peer.pc.close();
    } catch {
      // ignore
    }
    this.sim.disconnectPlayer(peerId);
  }

  private sendToPeer(peer: HostPeer, msg: HostToClientMessage): void {
    if (peer.dc && peer.dc.readyState === 'open') {
      peer.dc.send(JSON.stringify(msg));
    }
  }

  private broadcastMsg(msg: HostToClientMessage): void {
    if (this.peers.size === 0) return;
    const raw = JSON.stringify(msg);
    for (const peer of this.peers.values()) {
      if (peer.dc && peer.dc.readyState === 'open') {
        peer.dc.send(raw);
      }
    }
  }

  public getPlayerCount(): number {
    return this.sim.getConnectedPlayers().length;
  }

  public sendInput(input: PlayerInputState): void {
    this.localInput = { ...input };
  }

  public tick(dt: number, isNight = false): void {
    const inputs = new Map<string, PlayerInputState>();
    inputs.set(this.localPlayerId, { ...this.localInput });
    this.localInput.dashPressed = false;
    delete this.localInput.skillPressed;
    this.localInput.primaryPressed = false;
    this.localInput.interactPressed = false;
    this.localInput.toggleHotbarSetPressed = false;
    this.localInput.skipBleedoutPressed = false;

    for (const peer of this.peers.values()) {
      inputs.set(peer.peerId, { ...peer.latestInput });
      peer.latestInput.dashPressed = false;
      delete peer.latestInput.skillPressed;
      peer.latestInput.primaryPressed = false;
      peer.latestInput.interactPressed = false;
      peer.latestInput.toggleHotbarSetPressed = false;
      peer.latestInput.skipBleedoutPressed = false;
      // 받은 위치는 한 번만 쓴다. 남겨 두면 다음 입력이 올 때까지 팀원이 제자리로 되돌려진다.
      delete peer.latestInput.claimX;
      delete peer.latestInput.claimY;
    }

    this.sim.tickMultiplayer(dt, inputs, isNight);
    this.tickCount += 1;

    if (this.pendingDeltas.length > 0) {
      const batch = this.pendingDeltas.splice(0, this.pendingDeltas.length);
      this.broadcastMsg({ type: 'tile_deltas', deltas: batch });
    }
    const newCells = this.sim.consumeNewExploredCells();
    if (newCells.length > 0) {
      this.broadcastMsg({ type: 'explored_cells', cells: newCells });
    }

    this.syncTimer += dt;
    if (this.syncTimer >= 0.05 && this.peers.size > 0) {
      this.syncTimer = 0;
      for (const peer of this.peers.values()) {
        this.sendToPeer(peer, {
          type: 'state',
          packet: buildStatePacket(this.sim, this.tickCount, peer.peerId),
        });
      }
    }
  }

  public requestAssemble(type: string, mats: readonly ItemId[], lvs: readonly number[], name?: string, extra?: Forge['extra']): void {
    this.sim.tryAssemble(type, mats, lvs, undefined, name, extra);
  }
  public requestTraining(): void {
    this.sim.enterTraining();
  }
  public requestSkipLesson(): void {
    this.sim.skipLesson();
  }
  public requestAbility(act: 'add' | 'reset', id?: AbilityId): void {
    this.sim.tryAbility(act, id);
  }

  public requestBook(act: 'learn' | 'forget', id: string): void {
    this.sim.tryBook(act, id);
  }
  public requestFocus(kind: FocusKind, slot: number): void {
    this.sim.tryFocus(kind, slot);
  }
  public requestShipBase(choice: 'here' | 'carry'): void {
    this.sim.tryShipBase(choice);
  }
  public requestChooseJob(job: string): void {
    this.sim.tryChooseJob(job);
  }
  public requestProcess(process: string, from: ItemId, lv: number, times: number): void {
    this.sim.tryProcess(process, from, lv, times);
  }
  public requestRepairWeapon(slot: number): void {
    this.sim.tryRepairWeapon(slot);
  }
  public requestModify(slot: number, mod: string, lv: number): void {
    this.sim.tryModify(slot, mod, lv);
  }

  public requestCraft(recipeId: string): CraftResult {
    return this.sim.tryCraft(recipeId);
  }
  public requestTransferToChest(playerSlotIndex: number): number {
    return this.sim.tryTransferPlayerToChest(playerSlotIndex);
  }
  public requestTransferToPlayer(chestSlotIndex: number): number {
    return this.sim.tryTransferChestToPlayer(chestSlotIndex);
  }
  public requestMoveSlot(from: SlotRef, to: SlotRef, amount: MoveAmount): void {
    this.sim.tryMoveSlot(from, to, amount);
  }

  public requestSortBag(): void {
    this.sim.player.inventory.sortBag();
  }
  public requestSwapSlots(indexA: number, indexB: number): void {
    this.sim.player.inventory.swapSlots(indexA, indexB);
  }
  public requestSelectHotbar(slotIndex: number): void {
    this.sim.player.selectedHotbarIndex = slotIndex;
    this.localInput.selectedHotbarSlot = slotIndex;
  }
  public requestToggleHotbarSet(): void {
    this.sim.player.toggleHotbarSet();
  }
  public requestSkipBleedout(): void {
    this.sim.skipBleedout();
  }
  public requestTriggerWaveSoon(): void {
    this.sim.threat.triggerWaveSoon(3);
  }

  public requestPracticeRaid(): void {
    this.sim.startPracticeRaid();
  }
  public requestRecoverFromGameOver(): void {
    this.sim.recoverFromGameOver();
  }
  public requestLoadFurnaceFuel(count = 1, coal = false): boolean {
    return this.sim.tryLoadFurnaceFuel(count, undefined, coal);
  }
  public requestLoadFurnaceOre(oreId: ItemId, count = 1): boolean {
    return this.sim.tryLoadFurnaceOre(oreId, count);
  }
  public requestCollectFurnaceOutput(): number {
    return this.sim.tryCollectFurnaceOutput();
  }
  public requestCloseChest(): void {
    this.sim.closeChest();
  }
  public requestCloseModals(): void {
    this.sim.closeModals();
  }
  public requestApproveCoreProposal(): void {
    this.sim.approveCoreProposal();
  }
  public requestRejectCoreProposal(): void {
    this.sim.rejectCoreProposal();
  }
  public requestChat(text: string): void {
    this.sim.sendChat(text);
  }
  public requestPing(x: number, y: number, kind?: 'help'): void {
    this.sim.emitPing(x, y, undefined, kind);
  }
  public requestVoteCard(index: number): void {
    this.sim.voteCard(index);
  }
  public requestRerollCards(): void {
    this.sim.rerollCards();
  }
  public requestBuild(buildingId: string, x: number, y: number): void {
    this.sim.tryBuild(buildingId, x, y);
  }

  public requestTuneBuilding(x: number, y: number): void {
    this.sim.tryTune(x, y);
  }

  public requestSpecialize(x: number, y: number, special: string): void {
    this.sim.trySpecialize(x, y, special);
  }

  public requestRide(): void {
    this.sim.tryRide();
  }

  public requestFortifyCore(): void {
    this.sim.tryFortifyCore();
  }

  public requestUpgradeBuilding(x: number, y: number): void {
    this.sim.upgradeBuilding(x, y);
  }

  public requestDepositAmmo(x: number, y: number): void {
    this.sim.depositAmmo(x, y);
  }

  public requestPickResearch(id: ResearchId | null): void {
    this.sim.pickResearch(id);
  }

  public requestTrade(event: number, index: number): void {
    this.sim.trade(event, index);
  }

  public requestTakeOff(index: number): void {
    this.sim.takeOffTool(index);
  }

  public requestRecall(): void {
    this.sim.recallBase();
  }

  public requestTravelOutpost(to: number | null): void {
    this.sim.travelOutpost(to);
  }

  public requestManageOutpost(x: number, y: number, op: 'mine' | 'fort' | 'link' | 'collect' | 'upgrade'): void {
    this.sim.manageOutpost(x, y, op);
  }

  public requestCallGreatRaid(): void {
    this.sim.callGreatRaid();
  }

  public requestDepositStock(): void {
    this.sim.depositStock();
  }

  public requestWithdrawStock(itemId: ItemId, count: number, lv?: number): void {
    this.sim.withdrawStock(itemId, count, undefined, lv);
  }

  public requestOrderBuilding(buildingId: string, count: number): void {
    this.sim.orderBuilding(buildingId, count);
  }

  public requestCancelOrder(buildingId: string): void {
    this.sim.cancelOrder(buildingId);
  }

  public requestPickGather(itemId: ItemId, how?: GatherPick): void {
    this.sim.pickGather(itemId, undefined, how);
  }

  public requestUpgradeCore(): void {
    this.sim.tryUpgradeCore();
  }
  public requestInstallCoreModule(moduleId: 'scanner' | 'barrier' | 'repair_drone'): void {
    this.sim.tryInstallCoreModule(moduleId);
  }
  public requestUninstallCoreModule(moduleId: 'scanner' | 'barrier' | 'repair_drone'): void {
    this.sim.tryUninstallCoreModule(moduleId);
  }
  public requestActivateEmergencyShield(): void {
    this.sim.tryActivateEmergencyShield();
  }
  public requestAdvanceRocketStage(): void {
    this.sim.tryAdvanceRocketStage();
  }
  public requestStartRocketCharging(): void {
    this.sim.tryStartRocketCharging();
  }
  public requestStartRocketLaunch(): void {
    this.sim.tryStartRocketLaunch();
  }
  public requestToggleBoardRocket(): void {
    this.sim.tryToggleBoardRocket();
  }  public requestSetAssemblerRecipe(recipeId: string | null): void {
    this.sim.trySetAssemblerRecipe(recipeId);
  }
  public requestCollectAssemblerOutput(): number {
    return this.sim.tryCollectAssemblerOutput();
  }
  public requestUnlockTech(techId: 'heavy_ballistics' | 'fortified_defense' | 'industrial_tools'): void {
    this.sim.tryUnlockTech(techId);
  }
  public getSimulation(): GameSimulation {
    return this.sim;
  }
  public resetSeed(seed: number, options?: GameSimulationOptions): GameSimulation {
    this.sim = new GameSimulation(seed, this.sim.world.worldRadius, {
      ...options,
      worldLayout: NEW_WORLD_LAYOUT,
      localPlayerId: this.localPlayerId,
      localPlayerName: this.sim.player.name,
    });
    this.bindSimEvents();
    return this.sim;
  }
  public loadSnapshot(snapshot: WorldSaveSnapshot): GameSimulation {
    this.sim = deserializeSimulation(snapshot, this.localPlayerId, this.sim.player.name);
    this.bindSimEvents();
    return this.sim;
  }

  public dispose(): void {
    this.connectionState = 'disconnected';
    if (this.onFinalSave) {
      this.onFinalSave(
        serializeSimulation(this.sim, {
          worldId: this.worldId,
          worldName: this.worldName,
          reason: 'exit',
        }),
      );
    }
    for (const u of this.simUnsubs) u();
    this.simUnsubs = [];
    for (const peerId of Array.from(this.peers.keys())) {
      this.removePeer(peerId);
    }
    this.signaling.close();
  }
}

export interface WebRtcJoinOptions {
  roomCode: string;
  wsUrl?: string;
  playerId: string;
  playerName: string;
}

export class WebRtcClientTransport implements IGameTransport {
  public readonly mode: TransportMode = 'webrtc';
  public readonly roomCode: string;
  public readonly localPlayerId: string;
  public connectionState: ConnectionState = 'connected';

  private readonly signaling: SignalingChannel;
  private readonly pc: RTCPeerConnection;
  private dc: RTCDataChannel | null = null;
  private sim: GameSimulation;
  private latestInput: PlayerInputState | null = null;
  private sendAccumulator = 0;
  private pendingDiscrete = false;

  private constructor(
    roomCode: string,
    localPlayerId: string,
    signaling: SignalingChannel,
    pc: RTCPeerConnection,
    dc: RTCDataChannel,
    sim: GameSimulation,
    public readonly wsUrl?: string,
  ) {
    this.roomCode = roomCode;
    this.localPlayerId = localPlayerId;
    this.signaling = signaling;
    this.pc = pc;
    this.dc = dc;
    this.sim = sim;

    dc.onmessage = (ev) => this.handleHostMessage(String(ev.data));
    const lost = (): void => {
      if (this.connectionState === 'disconnected') return;
      this.connectionState = 'disconnected';
      this.onDisconnectCb?.();
    };
    dc.onclose = lost;
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') lost(); };
  }

  private onDisconnectCb?: () => void;

  /** 직접 나간 것이 아니라 방장과 끊겼을 때 한 번 부른다. */
  public onDisconnected(cb: () => void): void {
    this.onDisconnectCb = cb;
  }

  public static joinRoom(opts: WebRtcJoinOptions): Promise<WebRtcClientTransport> {
    const roomCode = opts.roomCode.trim().toUpperCase();
    return new Promise<WebRtcClientTransport>((resolve, reject) => {
      let settled = false;
      let hostId = '';
      const pc = new RTCPeerConnection(RTC_CONFIG);

      const signaling = new SignalingChannel(roomCode, opts.wsUrl, (msg) => {
        if (settled && msg.type === 'signal_ice' && msg.toId === opts.playerId && msg.candidate) {
          void pc.addIceCandidate(msg.candidate as RTCIceCandidateInit).catch(() => {});
          return;
        }
        if (settled) return;

        if (msg.type === 'signal_error') {
          settled = true;
          clearTimeout(timer);
          signaling.close();
          pc.close();
          reject(new Error(msg.message));
        } else if (msg.type === 'signal_offer' && msg.toId === opts.playerId) {
          hostId = msg.fromId;
          void (async () => {
            try {
              await pc.setRemoteDescription(msg.sdp as RTCSessionDescriptionInit);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              signaling.send({
                type: 'signal_answer',
                roomCode,
                fromId: opts.playerId,
                toId: hostId,
                sdp: answer,
              });
            } catch (err) {
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(err instanceof Error ? err : new Error('WebRTC 협상 실패'));
              }
            }
          })();
        } else if (msg.type === 'signal_ice' && msg.toId === opts.playerId && msg.candidate) {
          void pc.addIceCandidate(msg.candidate as RTCIceCandidateInit).catch(() => {});
        }
      });

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          signaling.close();
          pc.close();
          reject(new Error(`WebRTC 방 '${roomCode}' 연결 시간이 초과되었습니다.`));
        }
      }, 8000);

      pc.onicecandidate = (ev) => {
        if (ev.candidate && hostId) {
          signaling.send({
            type: 'signal_ice',
            roomCode,
            fromId: opts.playerId,
            toId: hostId,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.ondatachannel = (ev) => {
        const dc = ev.channel;
        dc.onmessage = (msgEv) => {
          if (settled) return;
          let msg: HostToClientMessage;
          try {
            msg = JSON.parse(String(msgEv.data)) as HostToClientMessage;
          } catch {
            return;
          }
          if (msg.type === 'welcome') {
            settled = true;
            clearTimeout(timer);
            const sim = deserializeSimulation(msg.snapshot, opts.playerId, opts.playerName);
            resolve(new WebRtcClientTransport(roomCode, opts.playerId, signaling, pc, dc, sim, opts.wsUrl));
          }
        };
      };

      // Slight delay so WS signaling connects before sending signal_join
      setTimeout(() => {
        if (!settled) {
          signaling.send({
            type: 'signal_join',
            roomCode,
            peerId: opts.playerId,
            peerName: opts.playerName,
          });
        }
      }, 150);
    });
  }

  private handleHostMessage(raw: string): void {
    let msg: HostToClientMessage;
    try {
      msg = JSON.parse(raw) as HostToClientMessage;
    } catch {
      return;
    }
    switch (msg.type) {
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
      default:
        break;
    }
  }

  private sendAction(action: PlayerAction): void {
    if (this.dc && this.dc.readyState === 'open') {
      this.dc.send(JSON.stringify({ type: 'action', action } satisfies ClientToHostMessage));
    }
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
    if (!this.latestInput || !this.dc || this.dc.readyState !== 'open') return;
    this.prediction.predict(this.sim, this.latestInput, dt);
    this.sendAccumulator += dt;
    if (this.pendingDiscrete || this.sendAccumulator >= 0.05) {
      this.sendAccumulator = 0;
      this.pendingDiscrete = false;
      this.dc.send(JSON.stringify({ type: 'input', input: this.latestInput } satisfies ClientToHostMessage));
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
  }  public requestSetAssemblerRecipe(recipeId: string | null): void {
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
    this.sim.dispatchRemoteEvent({ type: 'toast', message: '참가 중에는 방장이 월드를 관리합니다.' });
    return this.sim;
  }
  public loadSnapshot(_snapshot: WorldSaveSnapshot): GameSimulation {
    return this.sim;
  }
  public dispose(): void {
    this.connectionState = 'disconnected';
    try {
      this.dc?.close();
      this.pc.close();
    } catch {
      // ignore
    }
    this.signaling.close();
  }
}
