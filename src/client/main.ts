import { ANIMALS, isAnimal } from '../core/simulation/wildlife';
import { CABIN } from '../core';
import { castOf, Narrator } from './audio/narrator';
import { StoryLine } from './ui/story';
import { DayBanner } from './ui/dayBanner';
import { Presence } from './ui/presence';
import { AccountSync } from './storage/accountSync';
import { TouchControls, isInteractable, isTouchDevice, keyLabel, nearestInteractable } from './input/touchControls';
import { KEY_GATHER_RANGE, keyboardAim } from './input/keyboardAim';
import { GatherWalk, nearestGatherable } from './input/gatherWalk';
import { isGatherable } from '../core/simulation/gathering';
import { buildingForItem, ToolKind, getItemDefinition, ROCKET_STAGE_SPECS } from '../core';
import { ChatBox } from './ui/chat';
import './ui/styles.css';
import {
  BALANCE,
  createEmptyInput,
  stillInput,
  GamePhase,
  MILESTONE_MESSAGES,
  PlaytestRecorder,
  type PlayLog,
  LocalTransport,
  NEW_WORLD_LAYOUT,
  TileObjectType,
  serializeSimulation,
  type Difficulty,
  type GameSimulation,
  type IGameTransport,
  type PlayerInputState,
  ItemCategory,
  type SaveReason,
  type WorldSaveSnapshot,
} from '../core';
import { SoundFx } from './audio/soundFx';
import { DUSK_FROM, eveningOf, MoodPicker } from './audio/mood';
import { footingOf, habitatOf, materialOf } from './audio/material';
import { listenAround, type Nearby } from './audio/nearby';
import { landscape } from './render/landscape';
import { isToolGear } from '../core/simulation/tools';
import type { TurretKind } from '../core/simulation/build';
import { playIntroCutscene, warmBoarding } from './ui/introCutscene';
import { loading, type LoadingCard } from './loading/loadingScreen';
import { BrowserInput } from './input/browserInput';
import { SystemNotice, findNewerBuild, reloadInto, retryBoot, takeResumePoint, type ResumePoint } from './appUpdate';
import { WebRtcClientTransport, WebRtcHostTransport } from './net/webRtcTransport';
import { CrewPanel } from './ui/crewPanel';
import { InviteWatch } from './ui/inviteWatch';
import { crewRequest, type CrewRooms } from './net/crewRequest';
import { RoomRefusedError, WebSocketTransport } from './net/webSocketTransport';
import { PixiRenderer } from './render/pixiRenderer';
import {
  WorldSaveStore,
  getOrCreatePlayerIdentity,
  hasPlayerIdentity,
  savePlayerIdentity,
} from './storage/indexedDbStore';
import { Stage1Hud } from './ui/hud';
import { LobbyModal, type StartMode } from './ui/lobbyModal';
import { QUALITY_LABELS, readFlightProfile, TitleScreen } from './ui/titleScreen';
import { defaultWsUrl } from './net/webSocketTransport';
import { installPixelUiTheme } from './ui/pixelUiSprites';

async function bootstrap(): Promise<void> {
  loading.reach(0.6, '화면을 준비하는 중');
  await loading.painted();
  installPixelUiTheme();
  const gameRoot = document.getElementById('game-root');
  const hudRoot = document.getElementById('hud-root');
  if (!gameRoot || !hudRoot) {
    throw new Error('Missing #game-root or #hud-root containers.');
  }

  const store = new WorldSaveStore();
  const returning = hasPlayerIdentity();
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
  const moods = new MoodPicker();
  renderer.nightWatch.onSound = (kind, at) => {
    if (kind === 'heart') sfx.playHeart(); else if (kind === 'rustle') sfx.playRustle(at); else if (kind === 'call') sfx.playCall(at);
    else { sfx.playCharge(at); renderer.jolt(5); }
  };
  renderer.onDoor = (_x, open) => sfx.playCabin(open ? 'door' : 'shut');
  renderer.onShipTransform = (stage) => sfx.playShipTransform(stage);
  renderer.onLootArrived = (step) => sfx.playCollect(step);
  await renderer.init(gameRoot, transport.getSimulation());

  loading.reach(0.85);

  let simUnsubs: Array<() => void> = [];
  let hud!: Stage1Hud;
  let lobby!: LobbyModal;
  let title!: TitleScreen;
  let accounts: AccountSync | undefined;
  let inSession = false;
  let cinematic = false;
  let containerOpen = false;
  let carriedSim: unknown = null;
  let carriedCount = 0;
  let skySim: unknown = null;
  let nearby: Nearby | null = null;
  let nearbyTimer = 0;
  let wasNight = false;
  let wasUp = true;
  // 브라우저는 첫 입력 전에는 소리를 막는다. 메인 화면에서도 어디를 누르든 바로 켠다.
  for (const type of ['pointerdown', 'keydown'] as const) {
    document.addEventListener(type, () => { sfx.unlock(); }, true);
  }
  const control = (event: Event) => (event.target as HTMLElement | null)?.closest('button, select, summary, [role=button]') ?? null;
  document.addEventListener('click', (event) => { if (control(event)) sfx.playClick(); }, true);
  let hovered: Element | null = null;
  document.addEventListener('pointerover', (event) => {
    const next = control(event);
    if (next && next !== hovered && (event as PointerEvent).pointerType === 'mouse') sfx.playHover();
    hovered = next;
  }, true);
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
  const profile = readFlightProfile();
  const narrator = new Narrator(() => sfx.audio);
  const story = new StoryLine(hudRoot, (text) => narrator.say(text));
  const applySettings = () => {
    renderer.atmosphere.quality = profile.graphics;
    renderer.shakeEnabled = profile.shake;
    sfx.masterVolume = profile.mute ? 0 : profile.master;
    sfx.effectVolume = profile.sfx;
    sfx.ambientVolume = profile.ambient;
    narrator.enabled = profile.voice; narrator.volume = sfx.masterVolume;
    if (!profile.voice) narrator.stop();
  };
  /** 컷신의 대사를 읽는다. 말하는 이가 없으면 나레이션이다. */
  /** 배 안의 무전기에서 마지막 교신이 흐르는 중. */
  let tapeOn = false;
  const tellLine = (text: string, who: string): void => narrator.say(text, castOf(who), true);
  applySettings();
  const session = document.createElement('dialog');
  session.className = 'flight-dialog';
  session.setAttribute('aria-label', '세션 메뉴');
  hudRoot.append(session);
  const chat = new ChatBox(hudRoot, (text) => transport.requestChat(text));
  const presence = new Presence((message) => chat.add(message));
  const notice = new SystemNotice(hudRoot);
  let reconnecting = 0;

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

  const buildInviteLink = (code = transport.roomCode, mode: string = transport.mode): string => {
    const url = new URL(window.location.href);
    if (code) {
      url.searchParams.set('room', code);
      url.searchParams.set('mode', mode);
    }
    return url.toString();
  };

  const isCrew = (): boolean => transport instanceof WebSocketTransport && !!transport.crew;
  const copyInviteLink = async (): Promise<boolean> => {
    if (isCrew()) {
      hud.showToast("이 방은 누구나 메인 화면의 '함께하기 → 열린 방'에서 보고 들어올 수 있어요.", 3.2);
      return false;
    }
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

  // 플레이테스트 기록은 이 브라우저에만 남는다(월드 시드별).
  let recorder: PlaytestRecorder | null = null;
  let recorderSeed: number | null = null;
  const playLogKey = () => `coredown.playlog.${recorderSeed}`;
  const recordPlaytest = (sim: GameSimulation, dt: number): void => {
    if (recorderSeed !== sim.world.seed || !recorder) {
      recorderSeed = sim.world.seed;
      let saved: PlayLog | undefined;
      try { saved = JSON.parse(localStorage.getItem(playLogKey()) ?? 'null') ?? undefined; } catch { saved = undefined; }
      recorder = new PlaytestRecorder(saved);
    }
    const events = recorder.observe(sim, dt);
    for (const e of events) if (e.type === 'milestone') hud.showToast(MILESTONE_MESSAGES[e.id], 4);
    if (events.length) {
      try { localStorage.setItem(playLogKey(), JSON.stringify(recorder.log)); } catch { /* 저장 공간 부족 시 메모리에만 유지 */ }
    }
  };

  const wireSimEvents = (sim: GameSimulation): void => {
    for (const unsub of simUnsubs) unsub();
    syncEdgeTrackers(sim);
    simUnsubs = [
      sim.onWorldMilestone(() => { if (shouldPersistLocally()) void saveCurrentWorld('auto', true); }),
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
      sim.onMeleeSwing((ev) => { if (ev.skill === 'steam') { sfx.playTurret('steam', ev); return; } sfx.playMelee(ev.kind === 'arc', ev); if (ev.skill === 'star') sfx.playExplosion(2, ev); else if (ev.skill === 'slam') sfx.playThud(ev); }),
      sim.onShot((ev) => {
        const at = { x: ev.x, y: ev.y, layer: ev.turretCoord?.layer };
        if (ev.source === 'turret') sfx.playTurret((ev.turretCoord && sim.buildingMod(ev.turretCoord)?.kind as TurretKind | undefined) ?? 'arrow', at);
        else sfx.playBow(at);
      }),
      sim.onExplosion((ev) => sfx.playExplosion(ev.radius, ev)),
      sim.onCorePulse((ev) => {
        if (ev.radius >= BALANCE.CORE_EMERGENCY_SHIELD_RADIUS) {
          sfx.playEmergencyShield(ev.coord);
        } else {
          sfx.playCorePulse(ev.coord);
        }
      }),
      sim.onCoreDamaged((ev) => sfx.playCoreHit(ev.shielded)),
      sim.onPowerEvent((ev) => sfx.playPowerSpark(ev.kind === 'fuse')),
      sim.onTileDamaged((ev) => {
        // 다 고친 벽은 맞은 것이 아니다.
        if (ev.hp > 0 && ev.hp < ev.maxHp) sfx.playMineHit(materialOf(sim.world.getTile(ev.coord).object), 1 - ev.hp / ev.maxHp, ev.coord);
      }),
      sim.onTileBroken((ev) => {
        if (ev.partial) sfx.playMineHit(materialOf(ev.objectType), 1, ev.coord);
        else sfx.playTileBreak(materialOf(ev.objectType), ev.coord);
        if (ev.objectType === TileObjectType.GlitterRock) sfx.playJackpot();
      }),
      sim.onRocketEvent((ev) => {
        if (ev.kind === 'stage_complete') {
          sfx.playRocketStage(ev.stage ?? 1);
          const built = ROCKET_STAGE_SPECS[(ev.stage ?? 1) - 1], next = ROCKET_STAGE_SPECS[ev.stage ?? 1];
          hud.celebrate(`🚀 ${ev.stage}/5 ${built?.displayName ?? ''} 완성!`, next ? `다음 목표: ${next.displayName}` : '이제 발사할 수 있어요');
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
          setTimeout(() => sfx.playVictoryFanfare(), 1600);
          void saveCurrentWorld('manual', true);
        } else if (ev.kind === 'regressed') {
          sfx.playExplosion();
        }
      }),
      sim.onEnemyDamaged((ev) => {
        if (ev.killed) sfx.playKill(ev);
        else if (ev.blocked) sfx.playClang(ev);
        else sfx.playHit(ev);
        if (ev.damage >= 35) sfx.playThud(ev);
      }),
      sim.onPlayerDamaged((ev) => { if (ev.playerId === sim.localPlayerId) sfx.playHurt(ev.damage); else sfx.playHit(ev); }),
      sim.onStructureRepaired((ev) => sfx.playRepair(ev.coord)),
      sim.onPlayerRevived((ev) => sfx.playRevive(ev)),
      sim.onPing((ev) => sfx.playPing(ev.kind === 'help', ev)),
      sim.onChat((ev) => {
        chat.add(ev);
        if (ev.playerId !== sim.localPlayerId) sfx.playPing();
      }),
    ];
  };

  /** 게임 화면이 살짝 확대된 상태에서 내려앉아 앞 화면과 이어진다. */
  const arrive = (): void => {
    gameRoot.classList.remove('arriving');
    void gameRoot.offsetWidth;
    gameRoot.classList.toggle('arriving', profile.shake);
  };

  // 처음 온 사람은 구조선에서 채집을 익히고 직업을 고른 뒤, 본체 곁(먼저 온 팀이 있으면 그 기지 곁)에 떨어진다.
  let training = false, humAt = -Infinity, snarlAt = 0, trainingAskedAt = -Infinity;
  const land = (kind: 'crash' | 'ship'): void => { if (kind === 'crash') playLanding(); else renderer.playArrival(transport.getSimulation().localPlayerId); };
  const welcome = (kind: 'crash' | 'ship'): void => {
    const sim = transport.getSimulation();
    if (sim.player.layer > 0) return;
    if (!sim.needsTraining()) { if (settling && kind === 'crash') settling.story = true; whenSettled(() => land(kind)); return; }
    askTraining();
  };
  const askTraining = (): void => { trainingAskedAt = performance.now(); transport.requestTraining(); };
  const followTraining = (sim: GameSimulation): void => {
    if (sim.player.layer > 0) {
      const cabin = sim.inCabin();
      hudRoot.classList.toggle('in-cabin', cabin);
      if (!training) { training = true; renderer.flight.set(cabin ? 'cruise' : 'over'); arrive();
        // 자리에서 막 깨어난 사람에게만 지난 이야기를 들려준다.
        if (cabin && !sim.jobOf() && CABIN.SEATS.some(([x, dy]) => Math.hypot(sim.player.x - x - 0.5, sim.player.y - CABIN.y - dy - 0.5) < 0.6)) { playBoarding(); return; }
      }
      if (!cabin) return;
      if (sim.cabinFalling()) { if (performance.now() - trainingAskedAt > 2000) playCabinFall(); return; }
      if (performance.now() - humAt > 2300) { humAt = performance.now(); sfx.playIntroBeat('cruise'); }
      return;
    }
    if (training) { training = false; hudRoot.classList.remove('in-cabin'); return; }
    if (sim.needsTraining() && sim.player.isAlive && performance.now() - trainingAskedAt > 2000) askTraining();
  };
  /** 들어간 월드의 땅과 건물이 다 만들어질 때까지. 그동안 로딩 화면이 덮고, 솔로는 멈춰 있다. */
  let settling: { readonly at: number; frames: number; /** 컷신으로 이어진다. */ story?: boolean; readonly after: (() => void)[] } | null = null;
  /** 로딩 화면이 걷힌 뒤에 한다. 이미 걷혔으면 바로 한다. */
  const whenSettled = (act: () => void): void => { if (settling) settling.after.push(act); else act(); };
  const settle = (sim: GameSimulation): void => {
    if (!settling || settling.frames < 0) return;
    const now = performance.now(), waited = (now - settling.at) / 1000, boarding = sim.needsTraining() && sim.player.isAlive && sim.player.layer === 0;
    settling.frames++;
    if (boarding && now - trainingAskedAt > 2000) askTraining();
    // 뉴스 장면에 나올 모양도 이때 만들어, 이야기가 검은 화면에서 멈칫하지 않는다.
    const filming = (boarding || sim.inCabin()) && !sim.jobOf() && warmBoarding(), made = renderer.readiness;
    loading.reach(0.4 + made * 0.45, made < 0.8 ? '땅을 펼치는 중' : made < 1 ? '건물을 세우는 중' : filming || boarding ? '구조선에 오르는 중' : '거의 다 됐어요');
    if (waited < 15 && (made < 1 || filming || boarding && waited < 8 || settling.frames < 4 || waited < 0.8)) return;
    settling.frames = -1;
    const mine = settling;
    // 이야기로 이어질 때는 어두워지고, 땅으로 이어질 때는 섬에 다가가듯 내려앉는다.
    const dark = mine.story || sim.inCabin();
    if (dark) renderer.descend(false);
    void loading.finish(dark ? 'dark' : profile.shake ? 'dive' : 'soft', () => { if (!dark) renderer.descend(profile.shake); }).then(() => {
      if (settling !== mine) return;
      settling = null; renderer.loading = false; hudRoot.classList.remove('hovering');
      if (!dark) { hudRoot.classList.add('landing-in'); setTimeout(() => hudRoot.classList.remove('landing-in'), 900); }
      for (const act of mine.after) act();
    });
  };
  /** 로딩 화면을 먼저 띄우고 일을 시작한다. 실패하면 걷고 원래 화면으로 돌아간다. */
  const enter = async <T>(card: LoadingCard, work: () => Promise<T>): Promise<T> => {
    loading.show(card); loading.reach(0.3);
    await loading.painted();
    try { return await work(); } catch (error) { if (!settling) loading.hide(); throw error; }
  };
  /** 방에 붙는 동안에는 그만둘 수 있다. 그만둔 뒤 늦게 붙으면 바로 나온다. */
  const enterRoom = <T extends IGameTransport>(roomCode: string, join: () => Promise<T>): Promise<T> => {
    let giveUp = (): void => {};
    const stopped = new Promise<never>((_, reject) => { giveUp = () => reject(new Error('참가를 취소했어요.')); });
    stopped.catch(() => {});
    return enter({ scene: 'camp', title: `방 ${roomCode}`, step: '방에 연결하는 중', onCancel: () => giveUp() }, () => {
      const joined = join();
      return Promise.race([joined, stopped]).catch((error: unknown) => { void joined.then((late) => late.dispose(), () => {}); throw error; });
    });
  };
  /** 방 코드로 모이는 방. 아직 시작 전이면 로딩 화면을 걷고 대기실을 보여 주다가, 출발하면 다시 덮는다. 대기실을 거쳤으면 true. */
  const gather = async (card: LoadingCard, open: Parameters<CrewPanel['gather']>[0], use: (ws: WebSocketTransport) => void): Promise<boolean> => {
    let entry: ReturnType<CrewPanel['gather']> | undefined;
    const { ws, waited } = await enter({ ...card, onCancel: () => entry?.cancel() }, () => {
      entry = crewPanel.gather(open, {
        shown: () => loading.hide(),
        invite: (code) => navigator.clipboard.writeText(buildInviteLink(code, 'websocket')).then(() => true, () => false),
      });
      return entry.ready;
    });
    if (waited) await enter({ scene: 'ship', title: card.title, step: '구조선에 오르는 중' }, async () => use(ws));
    else use(ws);
    return waited;
  };
  const switchTransport = (
    nextTransport: IGameTransport,
    worldId: string,
    worldName: string,
  ): void => {
    // 다른 곳으로 옮기면 진행 중이던 재접속은 그만둔다.
    reconnecting = 0;
    notice.hide('connection');
    if (transport !== nextTransport) {
      if (!nextTransport.roomCode || transport.roomCode !== nextTransport.roomCode) chat.clear();
      transport.dispose();
    }
    // 새 방의 입장 열쇠를 계정에도 올린다.
    accounts?.schedule();
    transport = nextTransport;
    currentWorldId = worldId;
    currentWorldName = worldName;
    training = false;
    story.reset(); narrator.stop(); renderer.aftermath.reset();
    hudRoot.classList.remove('in-cabin');
    autosaveTimer = 0;

    const sim = transport.getSimulation();
    // 끊겼다가 다시 이어질 때는 싸우는 중일 수 있어 화면을 덮지 않는다.
    if (loading.visible) { loading.commit(); loading.reach(0.4, '땅을 펼치는 중'); settling = { at: performance.now(), frames: 0, after: [] }; }
    renderer.loading = !!settling;
    hudRoot.classList.toggle('hovering', !!settling);
    if (settling) renderer.hover(); else renderer.descend(false);
    renderer.bindSimulation(sim);
    inSession = true;
    if (title.isOpen && !settling) arrive();
    title.show(false);
    hud.setTransport(transport);
    if (nextTransport instanceof WebSocketTransport) {
      hud.journal.reset(nextTransport.journal);
      nextTransport.subscribeJournal(entry => hud.journal.add(entry));
      hud.board.reset(nextTransport.board, command => nextTransport.sendBoardCommand(command));
      hud.journal.setProject(nextTransport.board?.outpost ?? null);
      nextTransport.subscribeBoard(board => {
        if (transport !== nextTransport) return;
        hud.board.update(board);
        hud.journal.setProject(board.outpost);
      }, error => { if (transport === nextTransport) hud.board.result(error); });
    }
    input.syncHotbarSlot(sim.player.selectedHotbarIndex);
    wireSimEvents(sim);
    hud.forceRefresh();
    if (nextTransport instanceof WebSocketTransport) {
      const { roomCode, wsUrl } = nextTransport;
      const crew = !!nextTransport.crew;
      nextTransport.onDisconnected((reason) => {
        const again = () => void reconnect(nextTransport, () => joinSavedRoom({ kind: 'websocket', roomCode, wsUrl, crew }));
        if (reason === 'replaced') askReconnect('다른 창이나 기기에서 이 방에 들어왔어요.', '여기서 이어 하기', again);
        else again();
      });
    } else if (nextTransport instanceof WebRtcClientTransport) {
      nextTransport.onDisconnected(() => {
        nextTransport.dispose();
        void reconnect(nextTransport, () => joinRtcRoom(nextTransport.roomCode, nextTransport.wsUrl));
      });
    }
  };

  const joinSavedRoom = (room: Extract<ResumePoint, { kind: 'websocket' }>): Promise<IGameTransport> => {
    if (room.crew) {
      const auth = accounts?.credentials;
      if (!auth) return Promise.reject(new RoomRefusedError('로그인이 풀렸어요. 메인 화면에서 다시 로그인해 주세요.'));
      const entry = WebSocketTransport.enterCrew(auth, room.roomCode, () => entry.cancel());
      return entry.ready;
    }
    return WebSocketTransport.joinRoom({
      wsUrl: room.wsUrl, roomCode: room.roomCode,
      playerId: identity.playerId, playerName: identity.playerName,
    });
  };
  const joinRtcRoom = (roomCode: string, wsUrl?: string): Promise<IGameTransport> => WebRtcClientTransport.joinRoom({
    wsUrl, roomCode, playerId: identity.playerId, playerName: identity.playerName,
  });

  const askReconnect = (message: string, label: string, again: () => void): void => {
    if (!settling) loading.hide();
    notice.show('connection', message, [[label, again], ['메인 화면으로', () => void leaveToTitle()]]);
  };

  /** 끊긴 방에 다시 들어간다. 그사이 새 버전이 나왔으면 새로고침한 뒤 같은 방으로 돌아온다. */
  const reconnect = async (lost: IGameTransport, join: () => Promise<IGameTransport>): Promise<void> => {
    const ticket = reconnecting = Date.now() + Math.random();
    const live = () => ticket === reconnecting && transport === lost;
    const again = () => void reconnect(lost, join);
    if (!inSession) loading.show({ scene: 'camp', step: '하던 방으로 돌아가는 중', onCancel: () => void leaveToTitle() });
    notice.show('connection', '연결이 끊겼어요. 다시 연결하는 중이에요…', [['메인 화면으로', () => void leaveToTitle()]]);
    for (let attempt = 0; attempt < 20; attempt++) {
      await whenVisible();
      const build = await findNewerBuild();
      if (!live()) return;
      if (build && reloadInto(build, resumePoint(), true)) return;
      try {
        const next = await join();
        // 확인한 직후에 서버가 바뀌었을 수 있으니, 들어온 뒤에 한 번 더 본다.
        const late = await findNewerBuild();
        if (!live()) { next.dispose(); return; }
        if (late && reloadInto(late, resumePoint(), true)) { next.dispose(); return; }
        const { roomCode } = next;
        switchTransport(next, `room-${roomCode}`, inSession ? currentWorldName : `방 ${roomCode}`);
        whenSettled(() => hud.showToast('다시 연결됐어요.', 2.4));
        // 배포 직후에는 서버가 먼저 바뀌고 화면 파일이 조금 늦게 바뀔 수 있다.
        setTimeout(() => void checkForUpdate(), 15_000);
        return;
      } catch (error) {
        if (!live()) return;
        if (error instanceof RoomRefusedError) { askReconnect(error.message, '다시 연결', again); return; }
      }
      await new Promise((resolve) => setTimeout(resolve, Math.min(5000, 500 * 2 ** attempt)));
      if (!live()) return;
    }
    askReconnect('다시 연결하지 못했어요. 인터넷 연결을 확인해 주세요.', '다시 연결', again);
  };

  const whenVisible = (): Promise<void> => document.hidden
    ? new Promise((resolve) => document.addEventListener('visibilitychange', () => resolve(), { once: true }))
    : Promise.resolve();

  /** 새로고침한 뒤 돌아올 곳. P2P 방은 방장의 창이 닫히면 사라지므로 없다. */
  const resumePoint = (): ResumePoint | null => {
    if (!inSession) return null;
    if (transport instanceof WebSocketTransport) return { kind: 'websocket', roomCode: transport.roomCode, wsUrl: transport.wsUrl, crew: isCrew() };
    return transport.mode === 'local' ? { kind: 'local', worldId: currentWorldId } : null;
  };

  let newBuild: string | null = null;
  let updateDismissed = false;
  /** 메인 화면에서는 바로, 게임 중에는 물어보고 새 버전을 적용한다. 습격 중에는 방해하지 않는다. */
  const offerUpdate = (): void => {
    if (!newBuild || reconnecting || cinematic || loading.visible) return;
    const build = newBuild;
    if (!inSession) {
      notice.hide('update');
      if (title.isOpen && !title.dialogOpen && !lobby.isOpen && !crewPanel.isOpen) reloadInto(build, null, true);
      return;
    }
    const sim = transport.getSimulation();
    if (updateDismissed || sim.threat.isWarningActive || sim.enemies.some((e) => !e.isNestGuard)) { notice.hide('update'); return; }
    const later = ['나중에', () => { updateDismissed = true; notice.hide('update'); }] as const;
    if (transport.mode === 'webrtc') {
      notice.show('update', '새 버전이 나왔어요. 방을 마치고 메인 화면으로 나가면 적용돼요.', [['알겠어요', later[1]]]);
      return;
    }
    notice.show('update', '새 버전이 나왔어요. 저장하고 이 자리에서 바로 이어져요.', [['지금 업데이트', () => {
      void (async () => {
        try {
          if (shouldPersistLocally()) await saveCurrentWorld('manual', true);
          reloadInto(build, resumePoint(), false);
        } catch { hud.showToast('저장하지 못해 업데이트를 미뤘어요. 잠시 후 다시 시도해 주세요.', 4); }
      })();
    }], later]);
  };
  const checkForUpdate = async (): Promise<void> => {
    newBuild = await findNewerBuild() ?? newBuild;
    offerUpdate();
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
      whenSettled(() => hud.showToast(`방을 만들었어요. 코드: ${wsTransport.roomCode}`, 3.5));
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
      whenSettled(() => hud.showToast(`방을 만들었어요. 코드: ${rtcHost.roomCode}`, 3.5));
      return;
    }

    const local = new LocalTransport(opts.seed, 256, {
      difficulty: opts.difficulty,
      hardcore: opts.hardcore,
      worldLayout: NEW_WORLD_LAYOUT,
      localPlayerId: identity.playerId,
      localPlayerName: identity.playerName,
    });
    if (opts.initialSnapshot) {
      const loaded = local.loadSnapshot(opts.initialSnapshot);
      const away = Date.now() - Date.parse(opts.initialSnapshot.savedAt);
      loaded.settleCrops(Math.floor(away / 1000));
    }
    switchTransport(local, opts.worldId, opts.worldName);
    await saveCurrentWorld('manual', true);
    whenSettled(() => hud.showToast(opts.initialSnapshot ? `${opts.worldName} · 이어서 탐사해요.` : `${opts.worldName} · 착륙 준비`, 2.4));
  };

  renderer.onHammer = (mine, at) => sfx.playHammer(mine, at);
  hud = new Stage1Hud(
    hudRoot,
    transport,
    {
      onHotbarPicked: (slot) => input.syncHotbarSlot(slot),
      onOpenLobby: () => {
        if (inSession && !session.open) openSession();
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
      onNewSeed: async () => {
        const completedTransport = transport;
        if (completedTransport.mode !== 'local') return;
        const sim = completedTransport.getSimulation();
        const seed = (sim.world.seed + 1337) & 0x7fffffff;
        try {
          await saveCurrentWorld('manual', false);
          if (transport !== completedTransport) return;
          await enter({ scene: 'ship', title: `행성 ${seed}`, step: '새 행성을 찾는 중' }, () => launchFromSnapshotOrOptions({
            mode: 'local', wsUrl: '', worldId: `w-${Date.now().toString(36)}-${seed}`,
            worldName: `행성 ${seed}`, seed, difficulty: sim.difficulty, hardcore: sim.hardcore,
          }));
        } catch {
          hud.showToast('월드를 저장하지 못했어요. 로비에서 저장 목록을 확인해 주세요.');
        }
      },
      onCraftFeedback: () => sfx.playCraft(),
      onWorkDone: () => sfx.playPlace(),
      onRelicFound: () => sfx.playVictoryFanfare(),
      onRadio: () => sfx.playRadio(),
      onBoss: () => sfx.playRoar(),
      // 소리 내어 읽는 동안에는 글자마다 나는 소리를 뺀다.
      onRadioChar: (char) => { if (!narrator.speaking) sfx.speak(char); },
      onRadioLine: (text, tale) => { if (tale && !transport.getSimulation().needsTraining()) narrator.say(text, 'dodam'); },
      // 막 배에 옮겨 탄 순간에는 눈뜨는 장면이 먼저다.
      onRadioCut: () => { narrator.stop(0.4); story.hush(); },
      voiceOf: () => narrator.voice,
      onRadioLost: () => sfx.playRadioLost(),
      onStory: (cue) => story.tell(cue),
      isStoryTelling: () => story.telling || (!training && transport.getSimulation().player.layer > 0),
      onCabinLine: (text, who) => { if (text) narrator.say(text, who, true); else { narrator.stop(); if (tapeOn) sfx.stopIntro(); tapeOn = false; } },
      onCabin: (id) => {
        if (tapeOn) sfx.stopIntro();
        tapeOn = id === 'radio';
        if (id === 'helm') { renderer.flight.nudge(); sfx.playCabin('groan'); }
        else if (id === 'kettle') sfx.playCabin('sip');
        else if (id === 'radio') sfx.playIntroBeat('tape');
        else if (id === 'supply') sfx.playCabin('rummage');
      },
    },
    {
      getQualityLabel: () => QUALITY_LABELS[profile.graphics],
      cycleQuality: () => {
        profile.graphics = profile.graphics === 'high' ? 'medium' : profile.graphics === 'medium' ? 'low' : 'high';
        title.save();
      },
      isPowerOverlayEnabled: () => renderer.showPowerOverlay,
      togglePowerOverlay: () => {
        renderer.showPowerOverlay = false;
      },
      isBuildOverlayEnabled: () => renderer.showBuildOverlay,
      toggleBuildOverlay: () => {
        renderer.showBuildOverlay = !renderer.showBuildOverlay;
      },
      isOxygenOverlayEnabled: () => renderer.showOxygenOverlay,
      toggleOxygenOverlay: () => {
        renderer.showOxygenOverlay = false;
      },
      isSignalOverlayEnabled: () => renderer.showSignalOverlay,
      toggleSignalOverlay: () => { renderer.showSignalOverlay = !renderer.showSignalOverlay; },
      isSfxEnabled: () => sfx.sfxEnabled,
      toggleSfx: () => {
        sfx.sfxEnabled = !sfx.sfxEnabled;
      },
      isBgmEnabled: () => sfx.bgmEnabled,
      toggleBgm: () => {
        sfx.unlock();
        sfx.bgmEnabled = !sfx.bgmEnabled;
      },
      isVoiceEnabled: () => profile.voice,
      toggleVoice: () => { profile.voice = !profile.voice; title.save(); },
    },
  );

  presence.attach(hudRoot.querySelector('.top-right-stack')!);

  lobby = new LobbyModal(hudRoot, store, {
    getIdentity: () => identity,
    hasSession: () => inSession,
    onSavedWorldsChanged: () => { void refreshRecent(); },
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
      if (opts.mode === 'websocket') {
        const { wsUrl, worldName, seed, difficulty, hardcore } = opts;
        await gather({ scene: 'camp', title: worldName, step: '방을 만드는 중' },
          (onRoom, onMove) => WebSocketTransport.gatherRoom({ wsUrl, ...identity, worldName, seed, difficulty, hardcore }, onRoom, onMove),
          (ws) => switchTransport(ws, `room-${ws.roomCode}`, worldName));
        welcome('crash');
        return;
      }
      await enter({ scene: 'ship', title: opts.worldName, step: opts.mode === 'local' ? '새 행성을 찾는 중' : '방을 만드는 중' }, () => launchFromSnapshotOrOptions({ ...opts, worldId }));
      welcome('crash');
    },
    onLoadWorld: async (worldId, mode, wsUrl) => {
      const snap = await store.loadWorld(worldId);
      if (!snap) throw new Error('저장된 월드를 찾을 수 없습니다.');
      await enter({ scene: 'base', title: snap.worldName, step: '저장한 월드를 여는 중' }, () => launchFromSnapshotOrOptions({
        mode,
        wsUrl,
        worldId: snap.worldId,
        worldName: snap.worldName,
        seed: snap.seed,
        difficulty: snap.difficulty,
        hardcore: snap.hardcore,
        initialSnapshot: snap,
      }));
    },
    onJoinRoom: async ({ roomCode, mode, wsUrl }) => {
      if (mode === 'websocket') {
        const waited = await gather({ scene: 'camp', title: `방 ${roomCode}`, step: '방에 연결하는 중' },
          (onRoom, onMove) => WebSocketTransport.joinGathering({ wsUrl, roomCode, ...identity }, onRoom, onMove),
          (ws) => switchTransport(ws, `room-${ws.roomCode}`, `방 ${ws.roomCode}`));
        welcome(waited ? 'crash' : 'ship');
        whenSettled(() => {
          if (!waited && transport instanceof WebSocketTransport && transport.journal) hud.journal.open();
          hud.showToast(`방 ${transport.roomCode}에 들어왔어요.`, 3.2);
        });
      } else {
        const rtc = await enterRoom(roomCode, () => WebRtcClientTransport.joinRoom({
          wsUrl,
          roomCode,
          playerId: identity.playerId,
          playerName: identity.playerName,
        }));
        switchTransport(rtc, `room-${rtc.roomCode}`, `방 ${rtc.roomCode}`);
        welcome('ship');
        whenSettled(() => hud.showToast(`방 ${rtc.roomCode}에 들어왔어요.`, 3.2));
      }
    },
    onImportSnapshot: async (snap, mode, wsUrl) => {
      await enter({ scene: 'base', title: snap.worldName, step: '저장한 월드를 여는 중' }, () => launchFromSnapshotOrOptions({
        mode,
        wsUrl,
        worldId: snap.worldId,
        worldName: snap.worldName,
        seed: snap.seed,
        difficulty: snap.difficulty,
        hardcore: snap.hardcore,
        initialSnapshot: snap,
      }));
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
    () => inSession && !loading.visible && !lobby.isOpen && !session.open && !title?.dialogOpen && !cinematic && !hud.isRoomDialogOpen,
  );

  const touchControls = isTouchDevice() ? new TouchControls(hudRoot, input) : null;

  wireSimEvents(transport.getSimulation());

  const dayBanner = new DayBanner(hudRoot);
  /** 구조선에서 처음 눈을 뜬다. */
  const playBoarding = () => {
    cinematic = true;
    let seen = '';
    sfx.unlock();
    playIntroCutscene(hudRoot, !profile.shake, {
      onLine: tellLine,
      onScript: (beats) => narrator.prepare(beats.map((b) => ({ text: b.line, who: castOf(b.who ?? '함선 AI') }))),
      onBeat: (id, more, shot) => {
        if (shot === 'pad' || shot === 'depart') { sfx.stopIntro(); sfx.playIntroBeat('launch'); }
        else if (shot === 'space' || shot === 'crew') { sfx.stopIntro(); sfx.playIntroBeat('cruise'); }
        else if (shot === 'tape') { if (seen !== shot) { sfx.stopIntro(); sfx.playIntroBeat('tape'); } }
        else if (!shot && !more) sfx.playIntroBeat('cruise');
        seen = shot ?? '';
        if (id === 'wake') arrive();
      },
      onFinish: () => { cinematic = false; narrator.stop(); sfx.stopIntro(); hud.replayRadio(); },
    }, 'board');
  };
  /** 직업을 고르면 객실 안에 있는 채로 떨어진다. 온 화면이 하얀 동안 본체 곁으로 옮긴다. */
  const playCabinFall = () => {
    cinematic = true;
    let moved = false;
    const move = () => { if (moved) return; moved = true; renderer.aftermath.begin(); askTraining(); };
    sfx.unlock();
    playIntroCutscene(hudRoot, !profile.shake, {
      onLine: tellLine,
      onScript: (beats) => narrator.prepare(beats.map((b) => ({ text: b.line, who: castOf(b.who ?? '함선 AI') }))),
      onBeat: (id, more) => {
        if (more && id !== 'alarm' && id !== 'fall') return;
        if (id === 'break') { sfx.stopIntro(); sfx.playIntroBeat('break'); renderer.flight.set('break'); return; }
        sfx.playIntroBeat(id);
        if (id === 'cruise' || id === 'alarm' || id === 'fall') renderer.flight.set(id);
        // 정신을 잃은 어둠 속에서 땅으로 옮기고, 쓰러진 자리에서 눈을 뜬다.
        else if (id === 'impact') { window.setTimeout(move, 90); sfx.playIntroBeat('daze'); }
        else if (id === 'rise') { story.skip('fell'); renderer.aftermath.rise(); }
      },
      onFinish: () => { move(); renderer.aftermath.rise(true); cinematic = false; narrator.stop(); renderer.flight.set('over'); sfx.stopIntro(); dayBanner.show(transport.getSimulation()); },
    }, 'cabin');
  };
  const playLanding = () => {
    cinematic = true;
    let woke = false;
    sfx.unlock();
    playIntroCutscene(hudRoot, !profile.shake, {
      onLine: tellLine,
      onScript: (beats) => narrator.prepare(beats.map((b) => ({ text: b.line, who: castOf(b.who ?? '함선 AI') }))),
      onBeat: (id) => {
        // 흔들림을 켠 사람은 게임 화면 안에서 함선이 떨어지고, 충돌음은 닿는 순간에 낸다.
        if (id === 'impact' && profile.shake) {
          woke = true;
          renderer.playCrashLanding(() => sfx.playIntroBeat('impact'));
          return;
        }
        sfx.playIntroBeat(id);
        if (id === 'wake' && !woke) { woke = true; arrive(); }
      },
      onFinish: () => {
        cinematic = false;
        narrator.stop();
        renderer.stopCrashLanding();
        sfx.stopIntro();
        if (!woke) arrive();
        hud.showToast('착륙 완료 · 관제사 교신을 확인하세요.', 4);
        dayBanner.show(transport.getSimulation());
      },
    });
  };
  const refreshRecent = async () => {
    const [recent] = await store.listWorlds();
    if (!recent) { title.setRecent(); return; }
    const snap = await store.loadWorld(recent.worldId);
    title.setRecent(recent, `${recent.worldId.startsWith('room-') ? '협동 저장본' : '솔로'} · ${snap?.coreState ? `코어 Lv.${snap.coreState.level}` : '코어 미설치'}`);
  };
  accounts = new AccountSync(store, {
    identity: () => identity,
    setIdentity: (next) => { identity = next; savePlayerIdentity(identity); },
    appearance: () => ({ suit: profile.suit, visor: profile.visor }),
    setAppearance: ({ suit, visor }) => {
      if (suit) profile.suit = suit;
      if (visor) profile.visor = visor;
      title.save();
    },
    changed: () => { void refreshRecent(); void lobby.refreshSaves(); },
  });
  // 폰은 앱을 넘기면 예고 없이 탭을 닫을 수 있어, 화면이 가려질 때마다 저장한다.
  document.addEventListener('visibilitychange', () => {
    if (touchControls) sfx.setBackground(document.hidden);
    if (!document.hidden) { void checkForUpdate(); return; }
    const saved = inSession && shouldPersistLocally() ? saveCurrentWorld('auto', false) : Promise.resolve();
    void saved.catch(() => {}).then(() => accounts?.schedule(0));
  });
  title = new TitleScreen(hudRoot, profile, {
    open: (tab) => { if (tab === 'create') lobby.prefillCreate('local'); void lobby.open(tab); },
    createRoom: () => { lobby.prefillCreate('websocket'); void lobby.open('create'); },
    crew: () => crewPanel.open(),
    name: () => identity.playerName,
    rename: (name) => { identity = { ...identity, playerName: name }; savePlayerIdentity(identity); accounts?.schedule(); },
    account: accounts,
    apply: applySettings,
    load: async (meta) => {
      const snap = await store.loadWorld(meta.worldId);
      if (!snap) throw new Error('저장 월드를 찾지 못했어요.');
      await enter({ scene: 'base', title: snap.worldName, step: '저장한 월드를 여는 중' }, () => launchFromSnapshotOrOptions({ ...snap, mode: 'local', wsUrl: defaultWsUrl(), initialSnapshot: snap }));
    },
  });
  const crewPanel: CrewPanel = new CrewPanel(hudRoot, {
    auth: () => accounts?.credentials ?? null,
    login: () => title.account(),
    colors: () => ({ suit: profile.suit, visor: profile.visor }),
    seen: (rooms) => inviteWatch.markSeen(rooms),
    entered: (ws, roomName) => {
      void enter({ scene: ws.crew?.landing ? 'ship' : 'camp', title: roomName, step: '팀원에게 가는 중' }, async () => {
        switchTransport(ws, `room-${ws.roomCode}`, roomName);
        // 대기실에서 함께 출발하면 착륙 장면을, 나중에 들어오면 합류 수송선을 보여 준다.
        welcome(ws.crew?.landing ? 'crash' : 'ship');
        whenSettled(() => {
          if (!ws.crew?.landing && ws.journal) hud.journal.open();
          hud.showToast(`'${roomName}'에 들어왔어요.`, 3.2);
        });
      });
    },
  });
  let openRooms: CrewRooms['open'] = [];
  const inviteWatch: InviteWatch = new InviteWatch({
    auth: () => accounts?.credentials ?? null,
    list: async (auth) => {
      const found = await crewRequest({ type: 'crew_list', auth });
      openRooms = found.open;
      return found.rooms;
    },
    update: (rooms, unseen, fresh) => {
      title.setInvites(unseen);
      crewPanel.refresh({ rooms, open: openRooms });
      // 게임 중에는 한 번만 짧게 알린다.
      if (inSession && fresh[0]) hud.showToast(`${fresh[0].owner}님이 '${fresh[0].name}'에 초대했어요. 메인 화면의 '함께하기 → 열린 방'에서 확인해요.`, 6);
    },
  });
  inviteWatch.start();
  const sessionAction = (text: string, fn: () => void) => {
    const control = document.createElement('button'); control.className = 'btn'; control.textContent = text;
    control.addEventListener('click', fn); session.append(control); return control;
  };
  const sessionStatus = document.createElement('p'); sessionStatus.setAttribute('role', 'status');
  const sessionHeading = document.createElement('h2');
  const sessionWorld = document.createElement('p');
  session.classList.add('session-menu');
  session.append(sessionHeading, sessionWorld);
  function openSession() {
    hud.closePanels();
    sessionHeading.textContent = transport.mode === 'local' ? '일시정지' : '협동 세션';
    sessionWorld.textContent = `${currentWorldName} · ${transport.mode === 'local' ? '메인 화면으로 나가면 자동 저장돼요.' : '메뉴를 열어도 게임은 계속돼요.'}`;
    // '열린 방'은 코드 대신 타이틀의 목록에서 들어온다.
    invite.hidden = !transport.roomCode || isCrew();
    sessionStatus.textContent = '';
    session.showModal();
  }
  const reportSessionError = () => { sessionStatus.textContent = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'; };
  sessionAction('계속하기', () => session.close());
  sessionAction(keyLabel('몰입 모드 전환 (V)'), () => { session.close(); hud.toggleFocus(); });
  sessionAction('지금 저장', () => { void saveCurrentWorld('manual', true).then(() => { sessionStatus.textContent = '월드를 저장했어요.'; }, reportSessionError); });
  const invite = sessionAction('초대 링크·방 코드 복사', () => {
    if (!transport.roomCode) { sessionStatus.textContent = '솔로 월드에는 초대 링크가 없어요.'; return; }
    void copyInviteLink().then((ok) => { sessionStatus.textContent = ok ? '초대 링크를 복사했어요.' : `방 코드: ${transport.roomCode}`; });
  });
  sessionAction('연습 습격 (약한 적 2마리)', () => { session.close(); transport.requestPracticeRaid(); });
  sessionAction('플레이 기록 내려받기', () => {
    if (!recorder) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(recorder.log, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `coredown-playlog-${recorderSeed}.json`;
    a.click();
    URL.revokeObjectURL(url);
    sessionStatus.textContent = '플레이 기록을 내려받았어요.';
  });
  sessionAction(keyLabel('개척자 안내서 (B)'), () => { session.close(); hud.openHandbook(); });
  sessionAction(keyLabel('도전과제 (L)'), () => { session.close(); hud.toggleAdvancements(); });
  sessionAction('설정', () => { session.close(); title.settings(); });
  const exit = sessionAction('메인 화면으로', () => {
    exit.disabled = true;
    void leaveToTitle().catch(reportSessionError).finally(() => { exit.disabled = false; });
  });
  async function leaveToTitle(): Promise<void> {
    if (inSession && shouldPersistLocally()) await saveCurrentWorld('manual', true);
    reconnecting = 0;
    settling = null; loading.hide(); hudRoot!.classList.remove('hovering');
    updateDismissed = false;
    notice.hide('connection');
    inSession = false; transport.dispose(); hud.closePanels(); session.close(); title.show(true);
    await refreshRecent();
    offerUpdate();
  }
  session.append(hud.settingsElement, sessionStatus);
  void refreshRecent();
  void accounts.sync().catch(() => {});

  // Auto-open lobby on ?room=XXXX invite URL or fresh visit
  const urlParams = new URLSearchParams(window.location.search);
  const inviteCode = urlParams.get('room');
  const inviteMode = urlParams.get('mode');
  const resume = takeResumePoint();
  if (resume?.kind === 'websocket') {
    void reconnect(transport, () => joinSavedRoom(resume));
  } else if (resume) {
    try {
      const snap = await store.loadWorld(resume.worldId);
      if (!snap) throw new Error('저장 월드를 찾지 못했어요.');
      loading.show({ scene: 'base', title: snap.worldName, step: '하던 월드로 돌아가는 중' });
      await launchFromSnapshotOrOptions({ ...snap, mode: 'local', wsUrl: '', initialSnapshot: snap });
      whenSettled(() => hud.showToast('새 버전으로 업데이트했어요. 이어서 플레이해요.', 3));
    } catch {
      title.showNewUpdates(returning);
    }
  } else if (inviteCode) {
    lobby.prefillJoin(inviteCode, inviteMode);
    await lobby.open('join');
  } else {
    title.showNewUpdates(returning);
  }
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && lobby.isOpen) { event.preventDefault(); lobby.close(); }
  });

  window.addEventListener('beforeunload', () => {
    if (inSession && shouldPersistLocally()) {
      void saveCurrentWorld('exit', false);
    }
    transport.dispose();
  });

  void checkForUpdate();
  setInterval(() => { if (!document.hidden) void checkForUpdate(); }, 180_000);
  setInterval(offerUpdate, 3000);

  // 세로로 든 동안에는 안내만 보이므로 입력을 막고 솔로는 멈춘다.
  const portraitTouch = window.matchMedia('(orientation: portrait) and (pointer: coarse)');

  const walk = new GatherWalk();
  /** 가리킨 채집물. 나무는 줄기 위의 잎을 가리켜도 고른다. 표식·낮 사건·사체가 먼저다. */
  const pointedGatherable = (sim: GameSimulation, x: number, y: number): { x: number; y: number } | null => {
    const at = { x: Math.floor(x), y: Math.floor(y), layer: sim.player.layer };
    if (!sim.world.isInBounds(at)) return null;
    const object = sim.world.getTile(at).object;
    if (isGatherable(object)) return at;
    if (object !== TileObjectType.None || sim.carcassNear(sim.player, x, y) || sim.tameTarget(sim.player, x, y)
      || at.layer === 0 && [...sim.siteMarks, ...sim.dayEvents].some((e) => Math.hypot(e.x - x, e.y - y) < 1.2)) return null;
    return renderer.gatherableAt(x, y);
  };
  /** 채집물을 누른 좌클릭은 채집 창을 연다. 놓을 물건·음식을 들었거나 싸우는 중이면 그대로 둔다. */
  let clickedNode = false;
  const clickToGather = (sim: GameSimulation, input: PlayerInputState): PlayerInputState => {
    if (!input.primaryHeld && !input.primaryPressed) clickedNode = false;
    if (input.primaryPressed) {
      const held = getItemDefinition(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id), weapon = held.category === ItemCategory.Weapon;
      const busy = held.category === ItemCategory.Placeable || held.category === ItemCategory.Food || held.toolKind === ToolKind.Wrench || isToolGear(held.id) || hud.hasBlockingPanel()
        || sim.enemies.some((e) => e.layer === sim.player.layer && (Math.hypot(e.x - input.aimWorldX, e.y - input.aimWorldY) < 1.5 || Math.hypot(e.x - sim.player.x, e.y - sim.player.y) < (weapon && !e.wild ? 7 : 2)));
      clickedNode = !busy && !!pointedGatherable(sim, input.aimWorldX, input.aimWorldY);
      if (clickedNode) return { ...input, primaryPressed: false, primaryHeld: false, interactPressed: true };
    }
    return clickedNode ? { ...input, primaryHeld: false } : input;
  };
  const promptTile = (sim: GameSimulation, x: number, y: number) => {
    const at = pointedGatherable(sim, x, y);
    return at ? { x: at.x, y: at.y, layer: sim.player.layer } : sim.getAimedTile(x, y);
  };

  let lastTime = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    const sim = transport.getSimulation();
    const { input: raw, hotkeys, touchInteract } = input.poll(
      dt,
      (cx, cy) => renderer.screenToWorld(cx, cy),
      sim.player.x + 1,
      sim.player.y,
      (facing, kind) => keyboardAim(sim, facing, kind),
    );

    // 손으로 만드는 동안에는 둘러보기만 한다.
    const busy = inSession && !!sim.making(), polled = busy ? stillInput(raw) : raw;
    if (busy) walk.cancel();
    // 렌치는 상호작용이 철거라서, 자동으로 가까운 설비를 고르지 않는다.
    const autoAim = touchInteract && getItemDefinition(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id).toolKind !== ToolKind.Wrench
      ? nearestInteractable(sim) ?? nearestGatherable(sim, KEY_GATHER_RANGE) : null;
    let frameInput = autoAim ? { ...polled, aimWorldX: autoAim.x, aimWorldY: autoAim.y } : polled;
    // 구조선에서 말을 걸고 살펴보고 장비함을 여는 것은 화면이 맡는다. 건네받는 물건과 인사만 규칙으로 보낸다.
    if (inSession && (frameInput.interactPressed || frameInput.primaryPressed) && sim.inCabin() && !cinematic) {
      const gift = hud.hasBlockingPanel() ? null : hud.pressCabin(sim, frameInput.aimWorldX, frameInput.aimWorldY);
      frameInput = { ...frameInput, interactPressed: !!gift, primaryPressed: false, primaryHeld: false, ...(gift ? { aimWorldX: gift.x, aimWorldY: gift.y } : {}) };
    }
    if (inSession && frameInput.interactPressed && !cinematic) hud.pressDodam(sim, frameInput.aimWorldX, frameInput.aimWorldY);
    if (inSession && frameInput.interactPressed && !cinematic && hud.pressShip(sim, frameInput.aimWorldX, frameInput.aimWorldY)) frameInput = { ...frameInput, interactPressed: false };
    if (inSession && !sim.inCabin()) frameInput = clickToGather(sim, frameInput);
    // 건물을 들고 있으면 놓을 자리를 미리 보여 준다.
    const holding = inSession ? buildingForItem(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id) : undefined;
    if (inSession && frameInput.interactPressed) {
      const at = { x: Math.floor(frameInput.aimWorldX), y: Math.floor(frameInput.aimWorldY), layer: sim.player.layer };
      const wrench = getItemDefinition(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id).toolKind === ToolKind.Wrench;
      const object = sim.world.isInBounds(at) ? sim.world.getTile(at).object : TileObjectType.None;
      const near = sim.world.isInBounds(at) && !isInteractable(object) && !isGatherable(object) ? hud.promptBuilding(sim) : null;
      // 우클릭이 따로 쓰이지 않는 자리라면 잎이나 가지를 눌러도 그 채집물을 고르고, 멀면 걸어간다.
      const picked = hud.hasBlockingPanel() || near || wrench ? null : pointedGatherable(sim, frameInput.aimWorldX, frameInput.aimWorldY);
      if (picked) {
        frameInput = { ...frameInput, aimWorldX: picked.x + .5, aimWorldY: picked.y + .5 };
        if (walk.start(sim, { x: picked.x, y: picked.y, layer: sim.player.layer })) frameInput = { ...frameInput, interactPressed: false };
      } else walk.cancel();
      if (near) frameInput = { ...frameInput, aimWorldX: near.x + .5, aimWorldY: near.y + .5 };
      hud.buildingPanel.open(sim, Math.floor(frameInput.aimWorldX), Math.floor(frameInput.aimWorldY));
    }
    const steady = inSession && !hud.hasBlockingPanel() && !hud.showFullMap && !renderer.isArriving(sim.player.id);
    if (!steady) walk.cancel();
    const sent = steady ? walk.apply(sim, frameInput, dt) : frameInput;
    renderer.gatherGoal = walk.goal;
    renderer.showGatherables = !holding && !sim.enemies.some((e) => !e.wild && e.layer === sim.player.layer && Math.hypot(e.x - sim.player.x, e.y - sim.player.y) < 8);
    renderer.buildPreview = holding ? { buildingId: holding.id, x: Math.floor(frameInput.aimWorldX), y: Math.floor(frameInput.aimWorldY) } : null;

    if (loading.visible) { /* 로딩 화면 뒤에서는 단축키를 받지 않는다. */ }
    else if (hotkeys.escape && !title.dialogOpen && !session.open && !cinematic && !hud.isRoomDialogOpen) {
      if (lobby.isOpen) lobby.close();
      else if (inSession && !hud.dismissOverlay()) openSession();
    } else if (inSession && !lobby.isOpen && !session.open && !title.dialogOpen && !cinematic && !hud.isRoomDialogOpen) {
      if (hotkeys.toggleHandbook) hud.toggleHandbook();
      // 안내서를 읽는 동안에는 다른 게임 키를 받지 않는다.
      const playKeys = !hud.isHandbookOpen;
      if (!playKeys) Object.assign(hotkeys, { toggleCrafting: false, toggleInventory: false, toggleFullMap: false, toggleAdvancements: false,
        toggleFocus: false, recallPressed: false, togglePowerOverlay: false, toggleBuildOverlay: false, toggleOxygenOverlay: false, toggleSignalOverlay: false, pingPressed: false, helpPressed: false, ridePressed: false });
      // 설비 창이 열려 있으면 가방 키(E)는 그 창을 닫는다.
      if (hotkeys.toggleInventory && hud.hasOpenFacility()) hud.closePanels();
      else if (hotkeys.toggleCrafting || hotkeys.toggleInventory) hud.toggleMenu();
      if (hotkeys.toggleFullMap) hud.toggleFullMap();
      if (hotkeys.toggleAdvancements) hud.toggleAdvancements();
      if (hotkeys.toggleFocus) hud.toggleFocus();
      if (hotkeys.recallPressed) transport.requestRecall();
      if (hotkeys.togglePowerOverlay) {
        renderer.showPowerOverlay = false;
        hud.forceRefresh();
      }
      if (hotkeys.toggleBuildOverlay) {
        renderer.showBuildOverlay = !renderer.showBuildOverlay;
        hud.forceRefresh();
      }
      if (hotkeys.toggleOxygenOverlay) {
        renderer.showOxygenOverlay = false;
        hud.forceRefresh();
      }
      if (hotkeys.toggleSignalOverlay) { renderer.showSignalOverlay = !renderer.showSignalOverlay; hud.forceRefresh(); }
      // 터치에서는 겨눈 곳이 없으므로 '여기'는 내 자리를 알린다.
      if (hotkeys.pingPressed) { if (touchControls) transport.requestPing(sim.player.x, sim.player.y); else transport.requestPing(frameInput.aimWorldX, frameInput.aimWorldY); }
      if (hotkeys.ridePressed) transport.requestRide();
      if (hotkeys.helpPressed) transport.requestPing(sim.player.x, sim.player.y, 'help');
    }

    const blocked = loading.visible || portraitTouch.matches || lobby.isOpen || session.open || title.dialogOpen || cinematic || hud.isRoomDialogOpen || hud.isHandbookOpen;
    chat.setEnabled(inSession && !blocked && transport.mode !== 'local');
    if (inSession && !cinematic && !settling) followTraining(transport.getSimulation());
    story.update(inSession ? transport.getSimulation() : null, blocked || hud.hasBlockingPanel() || hud.isCabinTalking, narrator.speaking);
    sfx.duck = narrator.speaking ? 0.45 : 1;
    dayBanner.update(inSession && !training ? transport.getSimulation() : null, blocked || hud.hasBlockingPanel());
    presence.update(transport.getSimulation(), inSession && transport.mode !== 'local', !blocked);
    touchControls?.setEnabled(inSession && !blocked && !hud.hasBlockingPanel());
    if (inSession) touchControls?.updateSkills(sim);
    renderer.holdArrivals = hud.isRoomDialogOpen;
    // 수송선에서 내리는 동안에는 내 조작을 잠깐 쉰다.
    if (inSession && renderer.isArriving(sim.player.id)) transport.sendInput(createEmptyInput(sim.player.selectedHotbarIndex));
    else if (inSession && !blocked && !hud.showFullMap) transport.sendInput({ ...sent, suitColor: profile.suit, visorColor: profile.visor });
    // 지도를 펼친 채로 걸을 수 있다. 이동만 보내고 채굴·사용은 막는다.
    else if (inSession && !blocked && hud.showFullMap) transport.sendInput({ ...createEmptyInput(sim.player.selectedHotbarIndex), moveX: frameInput.moveX, moveY: frameInput.moveY, dashPressed: frameInput.dashPressed, suitColor: profile.suit, visorColor: profile.visor });
    else if (inSession && transport.mode !== 'local') transport.sendInput(createEmptyInput(sim.player.selectedHotbarIndex));
    if (inSession && (!blocked || transport.mode !== 'local')) transport.tick(dt, sim.isNight());
    if (inSession && !blocked) {
      if (!wasDashing && sim.player.isDashing) sfx.playDash();
      wasDashing = sim.player.isDashing;
      if (sim.stats.structuresBuilt > lastStructuresBuilt) sfx.playPlace();
      lastStructuresBuilt = sim.stats.structuresBuilt;
      if (sim.mines.length > lastMineCount) sfx.playMinePlace();
      lastMineCount = sim.mines.length;
      if (sim.unlockedTechs.size > lastTechCount) sfx.playResearchUnlock();
      lastTechCount = sim.unlockedTechs.size;
    }

    if (inSession && !blocked) recordPlaytest(sim, dt);

    if (inSession && shouldPersistLocally()) {
      autosaveTimer += dt;
      if (autosaveTimer >= BALANCE.AUTOSAVE_INTERVAL_SECONDS) {
        autosaveTimer = 0;
        void saveCurrentWorld('auto', false);
      }
    }

    // 멀리서 혼자 떠도는 놈이나 둥지 지킴이는 곁에 왔을 때만 싸움으로 친다.
    const near = (e: (typeof sim.enemies)[number]) => e.layer === sim.player.layer && Math.hypot(e.x - sim.player.x, e.y - sim.player.y) < 11;
    const foes = inSession ? sim.enemies.filter((e) => !e.wild && (!training || near(e)) && ((!e.isNestGuard && !e.nightRoamer) || near(e))) : [];
    // 곁에 온 놈은 이따금 쉭쉭거리거나 으르렁댄다. 순한 동물은 조용하다.
    if (inSession && !blocked && now > snarlAt) {
      const close = sim.enemies.filter((e) => near(e) && (!isAnimal(e.kind) || (ANIMALS[e.kind].sight > 0 && Math.hypot(e.x - sim.player.x, e.y - sim.player.y) < 6)));
      const one = close[Math.floor(Math.random() * close.length)];
      if (one && renderer.nightWatch.act !== 'still') sfx.playSnarl(isAnimal(one.kind), one);
      snarlAt = now + (one ? 1200 + Math.random() * 3400 : 600);
    }
    // 첫 밤에는 놈들이 코앞에 올 때까지 음악이 없다.
    const act = inSession ? renderer.nightWatch.act : null, hush = act !== null && act !== 'fight' && act !== 'calm';
    hudRoot.classList.toggle('hushed', hush);
    hudRoot.style.setProperty('--gloom', (inSession ? renderer.nightWatch.gloom : 0).toFixed(2));
    const bgmMode = moods.pick({
      inSession,
      silent: sim.phase === GamePhase.GameOver || sim.phase === GamePhase.Victory || cinematic,
      rocket: sim.rocketState?.status === 'charging' || sim.rocketState?.status === 'launching',
      warning: sim.threat.isWarningActive && sim.threat.timeUntilNextWave <= 25,
      foes: act === 'still' ? 0 : foes.length,
      boss: foes.length > 0 && (!!sim.nights?.great && sim.nights.started || foes.some((e) => e.leader)),
      night: sim.isNight(),
      timeOfDay: sim.timeOfDay,
    }, dt);
    // 상자를 열고 닫는 소리, 가방에 새 물건이 들어오는 소리.
    const opened = inSession && !!sim.player.openChestCoord;
    if (opened !== containerOpen) { containerOpen = opened; sfx.playContainer(opened); }
    const bag = sim.player.inventory;
    let carried = 0;
    for (let i = 0; i < bag.slotCount; i++) carried += bag.getSlot(i).count;
    if (inSession && sim === carriedSim && carried > carriedCount && !opened) sfx.playPickup();
    carriedSim = sim;
    carriedCount = carried;
    const { player } = sim, night = sim.isNight(), up = player.lifeState === 'alive';
    // 해가 뜨고 지는 순간과 쓰러지는 순간. 방금 들어온 월드에서는 울리지 않는다.
    if (inSession && sim === skySim && !cinematic) {
      if (night !== wasNight) { if (night) sfx.playNightfall(); else sfx.playDaybreak(); }
      if (wasUp && !up) sfx.playDowned();
    }
    skySim = inSession ? sim : null;
    wasNight = night;
    wasUp = up;
    sfx.updateListener(inSession ? { x: player.x, y: player.y, layer: player.layer } : null, blocked ? 0 : dt, player.hp / player.maxHp, up);
    const under = sim.world.getTile({ x: Math.floor(player.x), y: Math.floor(player.y), layer: player.layer });
    // 둘레의 나무·불·기계는 천천히 살펴도 충분하다.
    if ((nearbyTimer -= dt) <= 0 && inSession) { nearbyTimer = 0.4; const hubs = sim.connectorHubs(); nearby = listenAround(sim.world, player, (coord) => sim.isLinked(coord, hubs)); }
    // 강까지의 거리(타일). 안쪽이면 양수다.
    const shore = inSession && player.layer === 0 ? landscape()?.flow(player.x, player.y) ?? -99 : -99;
    sfx.updateBgm(bgmMode, inSession ? {
      night, dusk: sim.timeOfDay >= DUSK_FROM && !night, evening: eveningOf(sim.timeOfDay, night), weather: sim.weather, habitat: habitatOf(under.biome, player.layer), hush: hush ? act === 'still' ? 1 : 0.8 : 0,
      water: Math.max(0, Math.min(1, 1 + shore / 9)) ** 1.6,
      ...nearby,
    } : null, Math.min(1, 0.25 + foes.length / 16));
    const wading = shore > 0 && !!landscape()?.isWater(player.x, player.y);
    sfx.updateSteps(dt, inSession && !blocked && sim.player.isMoving && !sim.player.isDashing && up, footingOf(under.ground, wading));

    if (inSession) { renderer.lookAt = hud.jobView(sim); renderer.render(dt, frameInput.aimWorldX, frameInput.aimWorldY); settle(sim); }
    // 로딩 화면 뒤에서 도담이 먼저 말하거나 알림이 지나가지 않게 한다.
    if (!loading.visible) hud.update(dt, false, inSession && !blocked && renderer.showSignalOverlay
      ? sim.getAimedTile(frameInput.aimWorldX, frameInput.aimWorldY) : undefined,
      inSession ? promptTile(sim, frameInput.aimWorldX, frameInput.aimWorldY) : undefined);
    hud.placePrompt(inSession && !blocked ? (x, y) => renderer.screenAbove(x, y) : null);

    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
  loading.reach(0.95, '메인 화면을 여는 중');
  await titleArt();
  // 새 버전으로 바꾼 뒤 하던 곳으로 돌아가는 중이면 그쪽에서 걷는다.
  if (!settling && (inSession || !reconnecting)) await loading.finish('soft');
}

/** 메인 화면 그림이 다 그려질 때까지 기다린다. 그림이 늦어도 오래 붙잡지 않는다. */
async function titleArt(): Promise<void> {
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const art = [...document.querySelectorAll('.flight-land i')].map((layer) => {
    const image = new Image();
    image.src = /url\("?([^")]+)/.exec(getComputedStyle(layer).backgroundImage)?.[1] ?? '';
    return image.decode().catch(() => {});
  });
  // 빠른 기기에서도 번쩍이고 사라지지 않게 잠깐은 보여 준다.
  await Promise.all([Promise.race([Promise.all(art), wait(4000)]), wait(900 - performance.now())]);
}

bootstrap().catch((err) => {
  console.error('Coredown bootstrap failed:', err);
  if (retryBoot()) return;
  loading.hide();
  const message = document.createElement('div');
  message.className = 'boot-error';
  message.setAttribute('role', 'alert');
  const again = document.createElement('button');
  again.className = 'btn';
  again.textContent = '다시 불러오기';
  again.onclick = () => window.location.reload();
  message.append('게임을 불러오지 못했어요.', again);
  document.body.append(message);
});
