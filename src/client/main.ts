import './ui/styles.css';
import {
  BALANCE,
  GamePhase,
  LocalTransport,
  TileObjectType,
  serializeSimulation,
  type Difficulty,
  type GameSimulation,
  type IGameTransport,
  type SaveReason,
  type WorldSaveSnapshot,
} from '../core';
import { SoundFx, type BgmMode } from './audio/soundFx';
import { BrowserInput } from './input/browserInput';
import { WebRtcClientTransport, WebRtcHostTransport } from './net/webRtcTransport';
import { WebSocketTransport } from './net/webSocketTransport';
import { PixiRenderer } from './render/pixiRenderer';
import {
  WorldSaveStore,
  getOrCreatePlayerIdentity,
  savePlayerIdentity,
} from './storage/indexedDbStore';
import { Stage1Hud } from './ui/hud';
import { LobbyModal, type StartMode } from './ui/lobbyModal';
import { installPixelUiTheme } from './ui/pixelUiSprites';

async function bootstrap(): Promise<void> {
  installPixelUiTheme();
  const gameRoot = document.getElementById('game-root');
  const hudRoot = document.getElementById('hud-root');
  if (!gameRoot || !hudRoot) {
    throw new Error('Missing #game-root or #hud-root containers.');
  }

  const store = new WorldSaveStore();
  let identity = getOrCreatePlayerIdentity();
  let currentWorldId = `local-${Date.now().toString(36)}`;
  let currentWorldName = '새 개척 기지';
  let autosaveTimer = 0;

  const initialSeed = (Date.now() & 0x7fffffff) || 2026;
  let transport: IGameTransport = new LocalTransport(initialSeed, 256, {
    localPlayerId: identity.playerId,
    localPlayerName: identity.playerName,
  });

  const renderer = new PixiRenderer();
  const sfx = new SoundFx();
  await renderer.init(gameRoot, transport.getSimulation());

  let simUnsubs: Array<() => void> = [];
  let hud!: Stage1Hud;
  let lobby!: LobbyModal;
  let wasDashing = false;
  let lastStructuresBuilt = 0;
  let lastMineCount = 0;
  let lastTechCount = 0;

  const syncEdgeTrackers = (sim: GameSimulation): void => {
    wasDashing = sim.player.isDashing;
    lastStructuresBuilt = sim.stats.structuresBuilt;
    lastMineCount = sim.mines.length;
    lastTechCount = sim.unlockedTechs.size;
  };

  const shouldPersistLocally = (): boolean =>
    transport.mode === 'local' || transport instanceof WebRtcHostTransport;

  const saveCurrentWorld = async (reason: SaveReason, pushBackup: boolean): Promise<WorldSaveSnapshot | null> => {
    const sim = transport.getSimulation();
    const worldId = transport.roomCode ? `room-${transport.roomCode}` : currentWorldId;
    const snap = serializeSimulation(sim, {
      worldId,
      worldName: currentWorldName,
      reason,
    });
    if (shouldPersistLocally() || reason === 'manual') {
      await store.saveWorld(snap, pushBackup);
    }
    return snap;
  };

  const buildInviteLink = (): string => {
    const url = new URL(window.location.href);
    if (transport.roomCode) {
      url.searchParams.set('room', transport.roomCode);
      url.searchParams.set('mode', transport.mode);
    }
    return url.toString();
  };

  const copyInviteLink = async (): Promise<boolean> => {
    const link = buildInviteLink();
    try {
      await navigator.clipboard.writeText(link);
      hud.showToast(`초대 링크 복사 완료! (방 코드: ${transport.roomCode ?? '-'})`, 3.0);
      return true;
    } catch {
      hud.showToast(`방 코드: ${transport.roomCode ?? '-'}`, 3.2);
      return false;
    }
  };

  const wireSimEvents = (sim: GameSimulation): void => {
    for (const unsub of simUnsubs) unsub();
    syncEdgeTrackers(sim);
    simUnsubs = [
      sim.onToast((msg, targetId) => {
        if (!targetId || targetId === sim.localPlayerId) {
          hud.showToast(msg);
        }
      }),
      sim.onWaveWarningStarted(() => {
        sfx.playWarningSiren();
        void saveCurrentWorld('pre_wave', true);
      }),
      sim.onWaveCleared(() => {
        void saveCurrentWorld('wave_clear', true);
      }),
      sim.onCorePlaced(() => {
        void saveCurrentWorld('auto', true);
      }),
      sim.onMeleeSwing(() => sfx.playMelee()),
      sim.onShot((ev) => {
        if (ev.weaponId === 'shotgun') sfx.playShotgun();
        else sfx.playShot(ev.source === 'turret');
      }),
      sim.onExplosion(() => sfx.playExplosion()),
      sim.onCorePulse((ev) => {
        if (ev.radius >= BALANCE.CORE_EMERGENCY_SHIELD_RADIUS) {
          sfx.playEmergencyShield();
        } else {
          sfx.playCorePulse();
        }
      }),
      sim.onCoreDamaged((ev) => sfx.playCoreHit(ev.shielded)),
      sim.onPowerEvent((ev) => sfx.playPowerSpark(ev.kind === 'fuse')),
      sim.onTileDamaged((ev) => {
        const t = sim.world.getTile(ev.coord).object;
        const isWood =
          t === TileObjectType.AlienTree ||
          t === TileObjectType.GlowTree ||
          t === TileObjectType.CrystalTree ||
          t === TileObjectType.AlienGrass ||
          t === TileObjectType.WoodWall;
        if (ev.hp > 0) sfx.playMineHit(isWood);
      }),
      sim.onTileBroken((ev) => {
        const t = ev.objectType;
        const isWood =
          t === TileObjectType.AlienTree ||
          t === TileObjectType.GlowTree ||
          t === TileObjectType.CrystalTree ||
          t === TileObjectType.AlienGrass ||
          t === TileObjectType.WoodWall;
        sfx.playTileBreak(isWood);
      }),
      sim.onRocketEvent((ev) => {
        if (ev.kind === 'stage_complete') {
          sfx.playRocketStage(ev.stage ?? 1);
          void saveCurrentWorld('auto', true);
        } else if (ev.kind === 'charge_start') {
          sfx.playWarningSiren();
        } else if (ev.kind === 'charge_complete') {
          sfx.playRocketStage(6);
        } else if (ev.kind === 'launch_start') {
          sfx.playWarningSiren();
        } else if (ev.kind === 'countdown_tick') {
          sfx.playRocketCountdown(ev.countdownSec ?? 10);
        } else if (ev.kind === 'launched') {
          sfx.playRocketLaunch();
          setTimeout(() => sfx.playVictoryFanfare(), 450);
          void saveCurrentWorld('manual', true);
        } else if (ev.kind === 'regressed') {
          sfx.playExplosion();
        }
      }),
      sim.onEnemyDamaged((ev) => {
        if (ev.killed) sfx.playKill();
        else sfx.playHit();
      }),
      sim.onStructureRepaired(() => sfx.playRepair()),
      sim.onPlayerRevived(() => sfx.playRevive()),
      sim.onPing(() => sfx.playPing()),
    ];
  };

  const switchTransport = (
    nextTransport: IGameTransport,
    worldId: string,
    worldName: string,
  ): void => {
    if (transport !== nextTransport) {
      transport.dispose();
    }
    transport = nextTransport;
    currentWorldId = worldId;
    currentWorldName = worldName;
    autosaveTimer = 0;

    const sim = transport.getSimulation();
    renderer.bindSimulation(sim);
    hud.setTransport(transport);
    input.syncHotbarSlot(sim.player.selectedHotbarIndex);
    wireSimEvents(sim);
    hud.forceRefresh();
  };

  const launchFromSnapshotOrOptions = async (opts: {
    mode: StartMode;
    wsUrl: string;
    worldId: string;
    worldName: string;
    seed: number;
    difficulty: Difficulty;
    hardcore: boolean;
    initialSnapshot?: WorldSaveSnapshot;
  }): Promise<void> => {
    if (opts.mode === 'websocket') {
      const wsTransport = await WebSocketTransport.createRoom({
        wsUrl: opts.wsUrl,
        playerId: identity.playerId,
        playerName: identity.playerName,
        worldName: opts.worldName,
        seed: opts.seed,
        difficulty: opts.difficulty,
        hardcore: opts.hardcore,
        initialSnapshot: opts.initialSnapshot,
      });
      switchTransport(wsTransport, `room-${wsTransport.roomCode}`, opts.worldName);
      hud.showToast(`WebSocket 방 개설 완료! 코드: ${wsTransport.roomCode}`, 3.5);
      return;
    }

    if (opts.mode === 'webrtc') {
      const rtcHost = new WebRtcHostTransport({
        seed: opts.seed,
        worldId: opts.worldId,
        worldName: opts.worldName,
        wsUrl: opts.wsUrl,
        playerId: identity.playerId,
        playerName: identity.playerName,
        simOptions: { difficulty: opts.difficulty, hardcore: opts.hardcore },
        initialSnapshot: opts.initialSnapshot,
        onFinalSave: (snap) => {
          void store.saveWorld(snap, true);
        },
      });
      switchTransport(rtcHost, opts.worldId, opts.worldName);
      await saveCurrentWorld('manual', true);
      hud.showToast(`WebRTC P2P 방장 모드 시작! 코드: ${rtcHost.roomCode}`, 3.5);
      return;
    }

    const local = new LocalTransport(opts.seed, 256, {
      difficulty: opts.difficulty,
      hardcore: opts.hardcore,
      localPlayerId: identity.playerId,
      localPlayerName: identity.playerName,
    });
    if (opts.initialSnapshot) {
      local.loadSnapshot(opts.initialSnapshot);
    }
    switchTransport(local, opts.worldId, opts.worldName);
    await saveCurrentWorld('manual', true);
    hud.showToast(`솔로 월드 '${opts.worldName}' (시드 ${opts.seed}) 시작!`, 3.2);
  };

  hud = new Stage1Hud(
    hudRoot,
    transport,
    {
      onOpenLobby: () => {
        void lobby.open();
      },
      onCopyInviteLink: () => {
        void copyInviteLink();
      },
      onRecoverFromBackup: () => {
        void (async () => {
          if (transport.mode === 'local' || transport instanceof WebRtcHostTransport) {
            const worldId = transport.roomCode ? `room-${transport.roomCode}` : currentWorldId;
            const backup = await store.loadLatestSafeBackup(worldId);
            if (backup && backup.coreState && backup.coreState.hp > 0) {
              const sim = transport.loadSnapshot(backup);
              renderer.bindSimulation(sim);
              wireSimEvents(sim);
              hud.forceRefresh();
              hud.showToast('직전 안전 백업으로 복구했습니다!');
              return;
            }
          }
          transport.requestRecoverFromGameOver();
          hud.forceRefresh();
        })();
      },
      onNewSeed: () => {
        const nextSeed = (transport.getSimulation().world.seed + 1337) & 0x7fffffff;
        const nextSim = transport.resetSeed(nextSeed);
        renderer.bindSimulation(nextSim);
        input.syncHotbarSlot(0);
        wireSimEvents(nextSim);
        hud.forceRefresh();
        hud.showToast(`새 행성 시드 ${nextSeed} 착륙!`, 3.0);
      },
      onCraftFeedback: () => sfx.playCraft(),
    },
    {
      isEffectsEnabled: () => renderer.atmosphere.effectsEnabled,
      toggleEffects: () => {
        renderer.atmosphere.effectsEnabled = !renderer.atmosphere.effectsEnabled;
      },
      getTimeModeLabel: () => renderer.atmosphere.getTimeModeLabel(),
      getTimeShortLabel: () => renderer.atmosphere.getTimeLabel(),
      cycleTimeMode: () => {
        renderer.atmosphere.cycleTimeMode();
      },
      isRainEnabled: () => renderer.atmosphere.rainEnabled,
      toggleRain: () => {
        renderer.atmosphere.rainEnabled = !renderer.atmosphere.rainEnabled;
      },
      isPowerOverlayEnabled: () => renderer.showPowerOverlay,
      togglePowerOverlay: () => {
        renderer.showPowerOverlay = !renderer.showPowerOverlay;
      },
      isBuildOverlayEnabled: () => renderer.showBuildOverlay,
      toggleBuildOverlay: () => {
        renderer.showBuildOverlay = !renderer.showBuildOverlay;
      },
      isOxygenOverlayEnabled: () => renderer.showOxygenOverlay,
      toggleOxygenOverlay: () => {
        renderer.showOxygenOverlay = !renderer.showOxygenOverlay;
      },
      isSfxEnabled: () => sfx.sfxEnabled,
      toggleSfx: () => {
        sfx.sfxEnabled = !sfx.sfxEnabled;
      },
      isBgmEnabled: () => sfx.bgmEnabled,
      toggleBgm: () => {
        sfx.unlock();
        sfx.bgmEnabled = !sfx.bgmEnabled;
      },
    },
  );

  lobby = new LobbyModal(hudRoot, store, {
    getIdentity: () => identity,
    onIdentityChange: (next) => {
      identity = next;
      savePlayerIdentity(identity);
      const localP = transport.getSimulation().players.get(transport.localPlayerId);
      if (localP) localP.name = identity.playerName;
    },
    getCurrentSession: () => {
      const sim = transport.getSimulation();
      return {
        mode: transport.mode,
        roomCode: transport.roomCode,
        playerCount: transport.getPlayerCount(),
        worldName: currentWorldName,
        difficulty: sim.difficulty,
        hardcore: sim.hardcore,
      };
    },
    onCreateWorld: async (opts) => {
      const worldId = `w-${Date.now().toString(36)}-${opts.seed}`;
      await launchFromSnapshotOrOptions({
        ...opts,
        worldId,
      });
    },
    onLoadWorld: async (worldId, mode, wsUrl) => {
      const snap = await store.loadWorld(worldId);
      if (!snap) throw new Error('저장된 월드를 찾을 수 없습니다.');
      await launchFromSnapshotOrOptions({
        mode,
        wsUrl,
        worldId: snap.worldId,
        worldName: snap.worldName,
        seed: snap.seed,
        difficulty: snap.difficulty,
        hardcore: snap.hardcore,
        initialSnapshot: snap,
      });
    },
    onJoinRoom: async ({ roomCode, mode, wsUrl }) => {
      if (mode === 'websocket') {
        const ws = await WebSocketTransport.joinRoom({
          wsUrl,
          roomCode,
          playerId: identity.playerId,
          playerName: identity.playerName,
        });
        switchTransport(ws, `room-${ws.roomCode}`, `방 ${ws.roomCode}`);
        hud.showToast(`WebSocket 방 '${ws.roomCode}' 합류 완료!`, 3.2);
      } else {
        const rtc = await WebRtcClientTransport.joinRoom({
          wsUrl,
          roomCode,
          playerId: identity.playerId,
          playerName: identity.playerName,
        });
        switchTransport(rtc, `room-${rtc.roomCode}`, `방 ${rtc.roomCode}`);
        hud.showToast(`WebRTC P2P 방 '${rtc.roomCode}' 합류 완료!`, 3.2);
      }
    },
    onImportSnapshot: async (snap, mode, wsUrl) => {
      await launchFromSnapshotOrOptions({
        mode,
        wsUrl,
        worldId: snap.worldId,
        worldName: snap.worldName,
        seed: snap.seed,
        difficulty: snap.difficulty,
        hardcore: snap.hardcore,
        initialSnapshot: snap,
      });
    },
    onSaveNow: async () => {
      await saveCurrentWorld('manual', true);
    },
    onExportNow: () => {
      const sim = transport.getSimulation();
      const worldId = transport.roomCode ? `room-${transport.roomCode}` : currentWorldId;
      const snap = serializeSimulation(sim, {
        worldId,
        worldName: currentWorldName,
        reason: 'manual',
      });
      store.triggerJsonDownload(snap);
    },
    onCopyInviteLink: () => copyInviteLink(),
  });

  const input = new BrowserInput(
    renderer.canvas,
    (delta) => renderer.adjustZoom(delta),
    (slot) => transport.requestSelectHotbar(slot),
    () => sfx.unlock(),
  );

  wireSimEvents(transport.getSimulation());

  // Auto-open lobby on ?room=XXXX invite URL or fresh visit
  const urlParams = new URLSearchParams(window.location.search);
  const inviteCode = urlParams.get('room');
  const inviteMode = urlParams.get('mode');
  if (inviteCode) {
    lobby.prefillJoin(inviteCode, inviteMode);
    await lobby.open('join');
  } else {
    await lobby.open('create');
  }

  window.addEventListener('beforeunload', () => {
    if (shouldPersistLocally()) {
      void saveCurrentWorld('exit', false);
    }
    transport.dispose();
  });

  let lastTime = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    const sim = transport.getSimulation();
    const { input: frameInput, hotkeys } = input.poll(
      dt,
      (cx, cy) => renderer.screenToWorld(cx, cy),
      sim.player.x + 1,
      sim.player.y,
    );

    if (hotkeys.escape) {
      if (lobby.isOpen) lobby.close();
      else hud.closePanels();
    } else if (!lobby.isOpen) {
      if (hotkeys.toggleCrafting || hotkeys.toggleInventory) hud.toggleMenu();
      if (hotkeys.toggleFullMap) hud.toggleFullMap();
      if (hotkeys.toggleHelp) hud.toggleHelp();
      if (hotkeys.togglePowerOverlay) {
        renderer.showPowerOverlay = !renderer.showPowerOverlay;
        hud.forceRefresh();
      }
      if (hotkeys.toggleBuildOverlay) {
        renderer.showBuildOverlay = !renderer.showBuildOverlay;
        hud.forceRefresh();
      }
      if (hotkeys.toggleOxygenOverlay) {
        renderer.showOxygenOverlay = !renderer.showOxygenOverlay;
        hud.forceRefresh();
      }
      if (hotkeys.pingPressed) {
        transport.requestPing(frameInput.aimWorldX, frameInput.aimWorldY);
      }
    }

    if (!lobby.isOpen) {
      transport.sendInput(frameInput);
    }
    transport.tick(dt, renderer.atmosphere.isNight());

    if (!wasDashing && sim.player.isDashing) {
      sfx.playDash();
    }
    wasDashing = sim.player.isDashing;
    if (sim.stats.structuresBuilt > lastStructuresBuilt) {
      sfx.playPlace();
    }
    lastStructuresBuilt = sim.stats.structuresBuilt;
    if (sim.mines.length > lastMineCount) {
      sfx.playMinePlace();
    }
    lastMineCount = sim.mines.length;
    if (sim.unlockedTechs.size > lastTechCount) {
      sfx.playResearchUnlock();
    }
    lastTechCount = sim.unlockedTechs.size;

    if (shouldPersistLocally()) {
      autosaveTimer += dt;
      if (autosaveTimer >= BALANCE.AUTOSAVE_INTERVAL_SECONDS) {
        autosaveTimer = 0;
        void saveCurrentWorld('auto', false);
      }
    }

    const bgmMode: BgmMode =
      lobby.isOpen || sim.phase === GamePhase.GameOver || sim.phase === GamePhase.Victory
        ? 'silent'
        : sim.rocketState && (sim.rocketState.status === 'charging' || sim.rocketState.status === 'launching')
          ? 'rocket'
          : sim.threat.isWarningActive || sim.enemies.some((e) => !e.isNestGuard)
            ? 'combat'
            : renderer.atmosphere.isNight()
              ? 'night'
              : 'day';
    sfx.updateBgm(dt, bgmMode);

    renderer.render(dt, frameInput.aimWorldX, frameInput.aimWorldY);
    hud.update(dt);

    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

bootstrap().catch((err) => {
  console.error('Coredown bootstrap failed:', err);
});
