import { readFile, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BiomeType,
  GamePhase,
  GameSimulation,
  GroundType,
  Inventory,
  ItemId,
  TileObjectType,
  createEmptyInput,
  createTileWithObject,
  decodeSaveFile,
  deserializeSimulation,
  encodeSaveFile,
  pushSafeBackup,
  serializeSimulation,
  tileKey,
  type HostToClientMessage,
  type SignalMessage,
  type WorldSlotRecord,
} from '../src/core';
import { CoredownServer } from '../src/server/coredownServer';

const freePlacementSave = () => serializeSimulation(new GameSimulation(777, 256, { localPlayerId: 'host-1' }), { worldId: 'free', worldName: '자유 배치', reason: 'manual' });

function waitForJsonMessage<T>(
  ws: WebSocket,
  predicate: (msg: T) => boolean,
  timeoutMs = 5000,
): Promise<T> {
  return new Promise<T>((resolveMsg, reject) => {
    const timer = setTimeout(() => {
      ws.removeEventListener('message', onMsg);
      reject(new Error('Timed out waiting for WebSocket message'));
    }, timeoutMs);

    const onMsg = (ev: MessageEvent): void => {
      const parsed = JSON.parse(String(ev.data)) as T;
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.removeEventListener('message', onMsg);
        resolveMsg(parsed);
      }
    };
    ws.addEventListener('message', onMsg);
  });
}

function openWs(url: string): Promise<WebSocket> {
  return new Promise<WebSocket>((resolveWs, reject) => {
    const ws = new WebSocket(url);
    ws.addEventListener('open', () => resolveWs(ws), { once: true });
    ws.addEventListener('error', () => reject(new Error(`WS failed: ${url}`)), { once: true });
  });
}

function closeWs(ws: WebSocket): Promise<void> {
  if (ws.readyState === WebSocket.CLOSED) return Promise.resolve();
  return new Promise<void>((resolveClose) => {
    ws.addEventListener('close', () => resolveClose(), { once: true });
    ws.close();
  });
}

describe('Coredown Stage 3 (Multiplayer, Co-op Consensus & Persistence)', () => {
  it('scales enemy count, damage, threat rate, and wave intervals by difficulty and player count', () => {
    const easy = new GameSimulation(42, 256, { difficulty: 'easy' });
    const normal = new GameSimulation(42, 256, { difficulty: 'normal' });
    const hard = new GameSimulation(42, 256, { difficulty: 'hard' });

    expect(easy.threat.getIntervalForWave(1)).toBe(375);
    expect(normal.threat.getIntervalForWave(1)).toBe(300);
    expect(hard.threat.getIntervalForWave(1)).toBe(255);

    expect(normal.threat.getEnemyCountForWave(1)).toBe(3);
    expect(hard.threat.getEnemyCountForWave(1)).toBe(4);
    expect(easy.threat.getEnemyCountForWave(1)).toBe(2);

    normal.threat.setScaling(4, 'normal');
    expect(normal.threat.getEnemyCountMultiplier()).toBeCloseTo(2.35, 2);
    expect(normal.threat.getThreatRateMultiplier()).toBeCloseTo(1.75, 2);
    expect(normal.threat.getEnemyCountForWave(1)).toBe(Math.round(3 * 2.35));

    normal.threat.setScaling(2, 'hard');
    expect(normal.threat.getEnemyCountMultiplier()).toBeCloseTo(1.45 * 1.35, 3);
    expect(normal.threat.getThreatRateMultiplier()).toBeCloseTo(1.25 * 1.30, 3);
    expect(normal.threat.getEnemyDamageMultiplier()).toBeCloseTo(1.35, 3);
  });

  it('requires all connected players within 10 tiles to OK a Core proposal before starting defense', () => {
    const sim = new GameSimulation(42, 256, { localPlayerId: 'p1', localPlayerName: '호스트' });
    const p2 = sim.addOrReconnectPlayer('p2', '동료')!;
    expect(sim.getConnectedPlayers().length).toBe(2);

    // P1 proposes Core at (2, 0)
    sim.tick(0.02, {
      ...createEmptyInput(0),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.phase).toBe(GamePhase.BaseSelection);
    expect(sim.coreCoord).toBeNull();
    expect(sim.coreProposal).not.toBeNull();
    expect(sim.coreProposal?.approvals).toEqual(['p1']);

    // P2 too far (> 10 tiles) cannot approve
    p2.x = 20;
    p2.y = 0.5;
    expect(sim.approveCoreProposal('p2')).toEqual({ ok: false, reason: 'too_far' });
    expect(sim.phase).toBe(GamePhase.BaseSelection);

    // Reject clears proposal cleanly
    sim.rejectCoreProposal('p2');
    expect(sim.coreProposal).toBeNull();

    // Re-propose and move P2 within 10 tiles to commit
    sim.tick(0.02, {
      ...createEmptyInput(0),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    p2.x = 9.5;
    p2.y = 0.5;
    expect(sim.approveCoreProposal('p2')).toEqual({ ok: true });
    expect(sim.phase).toBe(GamePhase.ActiveDefense);
    expect(sim.coreCoord).toEqual({ x: 2, y: 0, layer: 0 });
    expect(sim.coreProposal).toBeNull();
  });

  it('supports 3s hold teammate revive (pausing bleedout), grenade friendly fire, and no direct-hit teamkill', () => {
    const sim = new GameSimulation(42, 256, { localPlayerId: 'p1', localPlayerName: 'P1' });
    const p2 = sim.addOrReconnectPlayer('p2', 'P2')!;
    p2.x = 1.5;
    p2.y = 0.5;

    // Direct rifle shot does not hurt teammate
    sim.player.inventory.addItem(ItemId.BoltRifle, 1);
    sim.player.inventory.addItem(ItemId.BasicAmmo, 2);
    const rifleSlot = 1;
    const p2HpBefore = p2.hp;
    sim.tick(0.02, { ...createEmptyInput(rifleSlot), aimWorldX: 5, aimWorldY: 0.5, primaryPressed: true });
    for (let i = 0; i < 8; i++) sim.tick(0.02, createEmptyInput(rifleSlot));
    expect(p2.hp).toBe(p2HpBefore);

    // FragGrenade hurts BOTH players inside blast radius
    sim.player.inventory.addItem(ItemId.FragGrenade, 1);
    const grenSlot = 3;
    sim.player.invulnTimer = 0;
    p2.invulnTimer = 0;
    sim.tick(0.6, createEmptyInput(grenSlot));
    sim.tick(0.02, { ...createEmptyInput(grenSlot), aimWorldX: 1.2, aimWorldY: 0.5, primaryPressed: true });
    sim.tick(1.05, createEmptyInput(grenSlot));
    expect(sim.player.hp).toBe(100 - Math.round(65 * 0.45));
    expect(p2.hp).toBe(100 - Math.round(65 * 0.45));

    // Down P2 and verify E hold pauses bleedout and revives after 3.0s to 40% HP
    p2.invulnTimer = 0;
    sim.damagePlayer(200, 'p2');
    expect(p2.lifeState).toBe('downed');
    const downedStart = p2.downedTimer;

    let revived = false;
    sim.onPlayerRevived((ev) => {
      if (ev.targetId === 'p2' && ev.reviverId === 'p1') revived = true;
    });

    const inputs = new Map([
      ['p1', { ...createEmptyInput(0), interactHeld: true }],
      ['p2', createEmptyInput(0)],
    ]);
    sim.tickMultiplayer(1.5, inputs);
    expect(p2.downedTimer).toBe(downedStart);
    expect(p2.reviveProgress).toBeCloseTo(1.5, 2);

    sim.tickMultiplayer(1.6, inputs);
    expect(revived).toBe(true);
    expect(p2.lifeState).toBe('alive');
    expect(p2.hp).toBe(Math.round(p2.maxHp * BALANCE.REVIVE_HP_RATIO));
  });

  it('preserves world-bound character inventory on disconnect/reconnect and updates scaling', () => {
    const sim = new GameSimulation(42, 256, { localPlayerId: 'host' });
    const guest = sim.addOrReconnectPlayer('guest-1', '게스트')!;
    expect(sim.threat.playerCount).toBe(2);

    guest.inventory.addItem(ItemId.CopperIngot, 12);
    guest.x = 7.5;
    guest.y = -3.5;

    sim.disconnectPlayer('guest-1');
    expect(guest.connected).toBe(false);
    expect(sim.getConnectedPlayers().length).toBe(1);
    expect(sim.threat.playerCount).toBe(1);

    const back = sim.addOrReconnectPlayer('guest-1', '게스트')!;
    expect(back.connected).toBe(true);
    expect(back.x).toBe(7.5);
    expect(back.y).toBe(-3.5);
    expect(back.inventory.countOf(ItemId.CopperIngot)).toBe(12);
    expect(sim.threat.playerCount).toBe(2);
  });

  it('round-trips world delta saves, caps rolling safe backups at 3, and enforces hardcore mode', () => {
    const sim = new GameSimulation(2026, 128, {
      difficulty: 'hard',
      hardcore: true,
      localPlayerId: 'p1',
      localPlayerName: '호스트',
    });
    const wallCoord = { x: 4, y: 2, layer: 0 };
    sim.world.setTile(
      wallCoord,
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.StoneWallBuilt),
    );
    const chestCoord = { x: 3, y: 2, layer: 0 };
    sim.world.setTile(
      chestCoord,
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.Chest),
    );
    const inv = new Inventory(16);
    inv.addItem(ItemId.BasicAmmo, 25);
    sim.chests.set(tileKey(chestCoord), inv);

    sim.furnaces.set(tileKey({ x: 2, y: 2, layer: 0 }), {
      coord: { x: 2, y: 2, layer: 0 },
      fuel: 4,
      inputOre: ItemId.CopperOre,
      inputCount: 3,
      outputIngot: ItemId.CopperIngot,
      outputCount: 1,
      progress: 0.5,
    });
    sim.turrets.set(tileKey({ x: 1, y: 2, layer: 0 }), {
      coord: { x: 1, y: 2, layer: 0 },
      ammo: 12,
      maxAmmo: 20,
      fireTimer: 0,
      aimAngleRad: 1.2,
      targetEnemyId: null,
    });

    const p2 = sim.addOrReconnectPlayer('p2', 'P2')!;
    p2.inventory.addItem(ItemId.IronOre, 7);
    sim.disconnectPlayer('p2');

    // Hardcore blocks recovery
    sim.phase = GamePhase.GameOver;
    expect(sim.recoverFromGameOver()).toBe(false);
    expect(sim.phase).toBe(GamePhase.GameOver);

    sim.phase = GamePhase.ActiveDefense;
    const snap = serializeSimulation(sim, { worldId: 'test-w', worldName: '테스트 기지', reason: 'manual' });
    const raw = encodeSaveFile(snap);
    const decoded = decodeSaveFile(raw);
    const restored = deserializeSimulation(decoded, 'p1');

    expect(restored.world.seed).toBe(2026);
    expect(restored.difficulty).toBe('hard');
    expect(restored.hardcore).toBe(true);
    expect(restored.world.getTile(wallCoord).object).toBe(TileObjectType.StoneWallBuilt);
    expect(restored.chests.get(tileKey(chestCoord))?.countOf(ItemId.BasicAmmo)).toBe(25);
    expect(restored.furnaces.get(tileKey({ x: 2, y: 2, layer: 0 }))?.fuel).toBe(4);
    expect(restored.turrets.get(tileKey({ x: 1, y: 2, layer: 0 }))?.ammo).toBe(12);
    expect(restored.players.get('p2')?.inventory.countOf(ItemId.IronOre)).toBe(7);
    expect(restored.players.get('p2')?.connected).toBe(false);

    // Safe backup ring caps at MAX_SAFE_BACKUPS (3)
    let rec: WorldSlotRecord = {
      worldId: 'test-w',
      worldName: '테스트 기지',
      updatedAt: snap.savedAt,
      latest: snap,
      backups: [],
    };
    for (let i = 0; i < 5; i++) {
      rec = pushSafeBackup(rec, { ...snap, worldName: `b-${i}` });
    }
    expect(rec.backups.length).toBe(BALANCE.MAX_SAFE_BACKUPS);
    expect(rec.backups[0].worldName).toBe('b-4');
  });

  it('syncs 2 real WebSocket clients through CoredownServer, enforces proposal OK, and persists across restart', async () => {
    const tmpDir = `/tmp/coredown-ws-test-${Date.now()}`;
    const accessCode = '0713'; // Test fixture, not a server default.
    const server = new CoredownServer({ dataDir: tmpDir, tickRateHz: 30, accessCode });
    const port = await server.listen(0, '127.0.0.1');
    const url = `ws://127.0.0.1:${port}/ws`;

    const ws1 = await openWs(url);
    const ws2 = await openWs(url);
    try {
      const w1Promise = waitForJsonMessage<Extract<HostToClientMessage, { type: 'welcome' }>>(
        ws1,
        (m) => m.type === 'welcome',
      );
      ws1.send(JSON.stringify({
        type: 'ws_create',
        // 코어 위치 동의는 자유 설치 배치의 저장 월드에서 쓴다.
        initialSnapshot: freePlacementSave(),
        accessCode,
        playerId: 'host-1',
        playerName: '방장',
        seed: 777,
        difficulty: 'normal',
      }));
      const w1 = await w1Promise;
      expect(w1.roomCode.length).toBe(6);

      const w2Promise = waitForJsonMessage<Extract<HostToClientMessage, { type: 'welcome' }>>(
        ws2,
        (m) => m.type === 'welcome',
      );
      ws2.send(JSON.stringify({
        type: 'ws_join',
        accessCode,
        roomCode: w1.roomCode,
        playerId: 'peer-2',
        playerName: '동료',
      }));
      const w2 = await w2Promise;
      expect(w2.roomCode).toBe(w1.roomCode);

      // Host proposes Core
      const propPromise = waitForJsonMessage<Extract<HostToClientMessage, { type: 'state' }>>(
        ws2,
        (m) => m.type === 'state' && m.packet.coreProposal !== null,
      );
      ws1.send(JSON.stringify({
        type: 'input',
        input: { ...createEmptyInput(0), aimWorldX: 2.5, aimWorldY: 0.5, primaryPressed: true },
      }));
      const propState = await propPromise;
      expect(propState.packet.coreProposal?.coord).toEqual({ x: 2, y: 0, layer: 0 });

      // Peer approves -> Core committed & tile delta broadcasted
      const deltaPromise = waitForJsonMessage<Extract<HostToClientMessage, { type: 'tile_deltas' }>>(
        ws2,
        (m) => m.type === 'tile_deltas' && m.deltas.some((d) => d.newTile.object === TileObjectType.Core),
      );
      ws2.send(JSON.stringify({ type: 'action', action: { type: 'approve_core_proposal' } }));
      const deltaMsg = await deltaPromise;
      expect(deltaMsg.deltas.some((d) => d.newTile.object === TileObjectType.Core)).toBe(true);

      // Host disconnects while peer stays connected (dedicated server persistence rule)
      const soloPromise = waitForJsonMessage<Extract<HostToClientMessage, { type: 'state' }>>(
        ws2,
        (m) =>
          m.type === 'state' &&
          m.packet.phase === GamePhase.ActiveDefense &&
          m.packet.players.filter((p) => p.connected).length === 1,
      );
      await closeWs(ws1);
      await soloPromise;
      await closeWs(ws2);
      await server.close();

      // Restart fresh server pointing at same disk folder and rejoin saved room
      const server2 = new CoredownServer({ dataDir: tmpDir, tickRateHz: 30, accessCode });
      const port2 = await server2.listen(0, '127.0.0.1');
      const ws3 = await openWs(`ws://127.0.0.1:${port2}/ws`);
      try {
        const w3Promise = waitForJsonMessage<Extract<HostToClientMessage, { type: 'welcome' }>>(
          ws3,
          (m) => m.type === 'welcome',
        );
        ws3.send(JSON.stringify({
          type: 'ws_join',
          accessCode,
          roomCode: w1.roomCode,
          playerId: 'peer-2',
          playerName: '동료',
        }));
        const w3 = await w3Promise;
        expect(w3.snapshot.phase).toBe(GamePhase.ActiveDefense);
        expect(w3.snapshot.coreCoord).toEqual({ x: 2, y: 0, layer: 0 });
      } finally {
        await closeWs(ws3);
        await server2.close();
      }
    } finally {
      await closeWs(ws1);
      await closeWs(ws2);
      await server.close().catch(() => {});
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('relays WebRTC P2P signaling messages (host/join/offer/answer/ice)', async () => {
    const tmpDir = `/tmp/coredown-rtc-test-${Date.now()}`;
    const server = new CoredownServer({ dataDir: tmpDir });
    const port = await server.listen(0, '127.0.0.1');
    const url = `ws://127.0.0.1:${port}/ws`;

    const host = await openWs(url);
    const peer = await openWs(url);
    try {
      const hostedPromise = waitForJsonMessage<SignalMessage>(host, (m) => m.type === 'signal_hosted');
      host.send(JSON.stringify({ type: 'signal_host', roomCode: 'RTC123', playerId: 'h1' }));
      await hostedPromise;

      const joinSeen = waitForJsonMessage<Extract<SignalMessage, { type: 'signal_join' }>>(
        host,
        (m) => m.type === 'signal_join',
      );
      peer.send(JSON.stringify({ type: 'signal_join', roomCode: 'RTC123', peerId: 'p1', peerName: '피어' }));
      const joined = await joinSeen;
      expect(joined.peerId).toBe('p1');

      const offerSeen = waitForJsonMessage<Extract<SignalMessage, { type: 'signal_offer' }>>(
        peer,
        (m) => m.type === 'signal_offer',
      );
      host.send(JSON.stringify({ type: 'signal_offer', roomCode: 'RTC123', fromId: 'h1', toId: 'p1', sdp: { type: 'offer' } }));
      expect((await offerSeen).fromId).toBe('h1');

      const ansSeen = waitForJsonMessage<Extract<SignalMessage, { type: 'signal_answer' }>>(
        host,
        (m) => m.type === 'signal_answer',
      );
      peer.send(JSON.stringify({ type: 'signal_answer', roomCode: 'RTC123', fromId: 'p1', toId: 'h1', sdp: { type: 'answer' } }));
      expect((await ansSeen).fromId).toBe('p1');

      const iceSeen = waitForJsonMessage<Extract<SignalMessage, { type: 'signal_ice' }>>(
        peer,
        (m) => m.type === 'signal_ice',
      );
      host.send(JSON.stringify({ type: 'signal_ice', roomCode: 'RTC123', fromId: 'h1', toId: 'p1', candidate: { candidate: 'c1' } }));
      expect((await iceSeen).fromId).toBe('h1');
    } finally {
      await closeWs(host);
      await closeWs(peer);
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('keeps src/core free of DOM and Node.js dependencies', async () => {
    const coreDir = resolve('src/core');
    const files: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      for (const entry of await readdir(dir)) {
        const full = join(dir, entry);
        if (entry.endsWith('.ts')) {
          files.push(full);
        } else if (!entry.includes('.')) {
          await walk(full);
        }
      }
    };
    await walk(coreDir);
    expect(files.length).toBeGreaterThan(5);

    const forbidden = [/\bnode:/, /\bwindow\b/, /\bdocument\b/, /\bindexedDB\b/, /\bRTCPeerConnection\b/, /\bWebSocket\b/];
    for (const file of files) {
      const content = await readFile(file, 'utf8');
      for (const pattern of forbidden) {
        expect(pattern.test(content), `${file} should not match ${pattern}`).toBe(false);
      }
    }
  });
});
