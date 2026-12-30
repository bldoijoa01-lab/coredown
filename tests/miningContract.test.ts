import { describe, expect, it } from 'vitest';
import { BiomeType, GameSimulation, GroundType, ItemId, TileObjectType, createEmptyInput,
  createTileWithObject, serializeSimulation, tileKey, type HostToClientMessage } from '../src/core';
import type { RoomBoardCommand } from '../src/core/net/roomBoard';
import { RoomHub, type HubClient } from '../src/server/roomHub';

const point = (x: number, y = 0) => ({ x, y, layer: 0 });
const ground = (object = TileObjectType.None) => createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, object);
function fixture() {
  const sim = new GameSimulation(707, 256, { localPlayerId: 'host' });
  for (const coord of [point(0), point(1), point(2), point(0, -1), point(0, 1), point(-1)]) sim.world.setTile(coord, ground());
  sim.player.x = .5;
  sim.player.y = .5;
  sim.player.inventory.setSlot(0, { id: ItemId.CopperPickaxe, count: 1 });
  sim.player.inventory.setSlot(3, { id: ItemId.IronOre, count: 12 });
  return sim;
}
const snapshot = (sim: GameSimulation) => serializeSimulation(sim, { worldId: 'fixture', worldName: '채굴 시험', reason: 'manual' });
function storeFixture() {
  const records = new Map<string, string>();
  return { records, store: { read: async (key: string) => records.get(key) ?? null,
    write: async (key: string, text: string) => { records.set(key, text); } } };
}
function client(id: string, key?: string) {
  const messages: HostToClientMessage[] = [];
  const socket: HubClient = { id, close: () => {}, send: raw => messages.push(JSON.parse(raw)) };
  const send = (hub: RoomHub, msg: object) => hub.handleMessage(socket, JSON.stringify({ ...msg, playerId: id, playerName: id, playerKey: key }));
  const latest = <T extends HostToClientMessage['type']>(type: T) => messages.filter(m => m.type === type).at(-1) as Extract<HostToClientMessage, { type: T }>;
  const command = (hub: RoomHub, command: RoomBoardCommand) => send(hub, { type: 'board_command', command });
  const join = (hub: RoomHub, roomCode: string) => send(hub, { type: 'ws_join', roomCode });
  return { socket, send, latest, command, join };
}

describe('shared storage migration', () => {
  it('keeps legacy locker tile contents and kits and lets any admitted player withdraw them', async () => {
    const { store, records } = storeFixture();
    const sim = fixture();
    sim.player.x = 1.5; // The previous non-solid locker could be stood on.
    sim.player.inventory.setSlot(4, { id: 64 as ItemId, count: 2 });
    sim.world.setTile(point(1), { ...ground(), object: 38 as TileObjectType });
    const latest = snapshot(sim);
    const roomCode = 'OLD777';
    const oldKey = 'c'.repeat(64);
    records.set(roomCode, JSON.stringify({ latest, backups: [], worldId: roomCode, worldName: latest.worldName,
      updatedAt: latest.savedAt, playerKeys: [['host', oldKey]],
      personalLockers: [{ key: tileKey(point(1)), ownerId: 'host', slots: [{ id: ItemId.IronOre, count: 9 }] }] }));
    const hub = new RoomHub({ store });
    const peer = client('peer');
    await peer.join(hub, roomCode);
    const welcome = peer.latest('welcome').snapshot;
    expect(welcome.modifiedTiles.find(d => tileKey(d.coord) === tileKey(point(1)))?.newTile.object).toBe(TileObjectType.Chest);
    expect(welcome.chests).toEqual([expect.objectContaining({ key: tileKey(point(1)), slots: expect.arrayContaining([{ id: ItemId.IronOre, count: 9 }]) })]);
    expect(welcome.players.find(p => p.id === 'host')).toMatchObject({ x: 2.5, inventorySlots: expect.arrayContaining([{ id: ItemId.ChestItem, count: 2 }]) });
    await peer.send(hub, { type: 'input', input: { ...createEmptyInput(), interactPressed: true, aimWorldX: 1.5, aimWorldY: .5 } });
    hub['tickRooms']();
    expect(peer.latest('state').packet.openChestSlots?.[0]).toEqual({ id: ItemId.IronOre, count: 9 });
    await peer.send(hub, { type: 'action', action: { type: 'transfer_to_player', chestSlotIndex: 0 } });
    await hub.shutdown();
    expect(JSON.parse(records.get(roomCode)!).personalLockers).toBeUndefined();
    const reloaded = new RoomHub({ store });
    await peer.join(reloaded, roomCode);
    const after = peer.latest('welcome').snapshot;
    expect(after.chests[0]?.slots[0]?.count).toBe(0);
    expect(after.players.find(p => p.id === 'peer')?.inventorySlots.filter(s => s.id === ItemId.IronOre && s.count === 1)).toHaveLength(9);
    await reloaded.shutdown();
  });
});

describe('mining contract', () => {
  it('counts only newly collected ore, resumes across a room reload, and grants one shared reward', async () => {
    const { store, records } = storeFixture();
    const host = client('host'), peer = client('peer');
    const sim = fixture();
    const miner = sim.addOrReconnectPlayer('peer')!;
    miner.x = .5;
    miner.y = .5;
    miner.inventory.setSlot(0, { id: ItemId.CopperPickaxe, count: 1 });
    sim.disconnectPlayer('peer');
    const veins = [point(-1), point(1), point(2), point(0, -1)];
    // One gather round per fixture vein; use the actual simulation gathering path.
    for (const coord of veins) sim.world.setTile(coord, { ...ground(TileObjectType.IronOreWall), objectHp: 1 });
    const open = new RoomHub({ store });
    await host.send(open, { type: 'ws_create', initialSnapshot: snapshot(sim) });
    const roomCode = host.latest('welcome').roomCode;
    const mine = async (hub: RoomHub, coord: ReturnType<typeof point>, player = host) => {
      await player.send(hub, { type: 'input', input: { ...createEmptyInput(), aimWorldX: coord.x + .5, aimWorldY: coord.y + .5, interactPressed: true } });
      hub['tickRooms']();
      await player.send(hub, { type: 'input', input: { ...createEmptyInput(), aimWorldX: coord.x + .5, aimWorldY: coord.y + .5, interactPressed: true } });
      // Use controlled elapsed simulation time rather than waiting on UI timing.
      for (let i = 0; i < 80; i++) {
        hub['lastTickTime'] = Date.now() - 100;
        hub['tickRooms']();
      }
    };
    await mine(open, veins[0]!);
    await host.command(open, { kind: 'start_mining' });
    expect(host.latest('room_board').board.mining).toEqual({ stage: 'active', quantity: 0 });
    await host.command(open, { kind: 'claim_mining' });
    expect(host.latest('board_result').error).toMatch(/먼저/);
    await mine(open, veins[1]!);
    expect(host.latest('room_board').board.mining).toEqual({ stage: 'active', quantity: 2 });
    await open.shutdown();

    const restored = new RoomHub({ store });
    await host.join(restored, roomCode);
    expect(host.latest('welcome').board?.mining).toEqual({ stage: 'active', quantity: 2 });
    await peer.join(restored, roomCode);
    await mine(restored, veins[2]!);
    await mine(restored, veins[3]!, peer);
    expect(peer.latest('room_board').board.mining).toEqual({ stage: 'ready', quantity: 6 });
    expect(peer.latest('room_journal').entry.kind).toBe('mining_completed');
    await Promise.all([peer.command(restored, { kind: 'claim_mining' }), host.command(restored, { kind: 'claim_mining' })]);
    expect(peer.latest('board_result').error).toBeUndefined();
    expect(host.latest('board_result').error).toMatch(/이미/);
    await restored.shutdown();
    const saved = JSON.parse(records.get(roomCode)!);
    expect(saved.roomBoard.mining).toEqual({ quantity: 6, claimed: true });
    expect(saved.latest.players.find((p: { id: string }) => p.id === 'host').inventorySlots
      .reduce((n: number, s: { id: number; count: number }) => n + (s.id === ItemId.IronOre ? s.count : 0), 0)).toBe(18);
    const peerSlots: { id: number; count: number }[] = saved.latest.players.find((p: { id: string }) => p.id === 'peer').inventorySlots;
    expect([ItemId.IronOre, ItemId.MechanicalPart].map(id => peerSlots.filter(s => s.id === id).reduce((n, s) => n + s.count, 0))).toEqual([2, 1]);
    const again = new RoomHub({ store });
    await host.join(again, roomCode);
    expect(host.latest('welcome').board?.mining?.stage).toBe('claimed');
    await host.command(again, { kind: 'claim_mining' });
    expect(host.latest('board_result').error).toMatch(/이미/);
    await again.shutdown();
  });
});
