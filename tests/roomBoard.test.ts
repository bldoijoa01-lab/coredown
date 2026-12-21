import { describe, expect, it } from 'vitest';
import { BiomeType, GameSimulation, GroundType, ItemId, TileObjectType, createEmptyInput,
  createTileWithObject, serializeSimulation, tileKey, type HostToClientMessage } from '../src/core';
import type { JournalChange } from '../src/core/net/roomJournal';
import type { RoomBoardCommand } from '../src/core/net/roomBoard';
import { RoomBoard } from '../src/server/roomBoard';
import { RoomHub, type HubClient } from '../src/server/roomHub';

const point = (x: number, y = 0) => ({ x, y, layer: 0 });
function place(sim: GameSimulation, item: ItemId, x: number, y = 0) {
  sim.world.setTile(point(x, y), createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
  sim.player.inventory.setSlot(0, { id: item, count: 1 });
  sim.tick(0, { ...createEmptyInput(), primaryPressed: true, aimWorldX: x + .5, aimWorldY: y + .5 });
}

describe('SMP cooperative board', () => {
  it('counts real outpost structures, power, lighting and ammo; damage never erases earned steps', () => {
    const sim = new GameSimulation(707);
    const board = new RoomBoard();
    const entries: JournalChange[] = [];
    const log = (entry: JournalChange) => { entries.push(entry); };
    const mark = () => board.apply(sim, sim.player.id, { kind: 'start_outpost' }, log);
    expect(mark()).toMatch(/코어/);
    place(sim, ItemId.CoreKit, 1);
    expect(mark()).toBeUndefined();
    expect(mark()).toMatch(/이미/);
    const site = sim.player.currentTileCoord;
    sim.player.x = -.75;
    place(sim, ItemId.RelayItem, site.x, site.y);
    place(sim, ItemId.TurretItem, 0, 1);
    place(sim, ItemId.TorchItem, -1, 1);
    const turret = sim.turrets.get(tileKey(point(0, 1)))!;
    expect(turret).toBeDefined();
    turret.ammo = 5;
    expect(board.evaluate(sim, log).outpost?.current).toEqual(['built', 'wired', 'lit', 'stocked']);
    expect(entries.filter(entry => entry.kind === 'outpost_step')).toHaveLength(4);

    const link = [...sim.power.links.values()].find(l => [l.a, l.b].includes(tileKey(site)))!;
    sim.power.removeLink(link.id);
    sim.power.tick(0);
    turret.ammo = 0;
    const restored = new RoomBoard(JSON.parse(JSON.stringify(board.save())));
    expect(restored.evaluate(sim, log).outpost).toEqual({ site, earned: ['built', 'wired', 'lit', 'stocked'], current: ['built', 'lit'] });
    expect(entries.filter(entry => entry.kind === 'outpost_step')).toHaveLength(4);
  });

  it('shares a project and a chest request across clients and new room instances without consuming stock', async () => {
    const accessCode = '0713'; // Test fixture only.
    const disk = new Map<string, string>();
    const store = { read: async (key: string) => disk.get(key) ?? null,
      write: async (key: string, text: string) => { disk.set(key, text); } };
    const hub = new RoomHub({ store, accessCode });
    const fixture = new GameSimulation(707, 256, { localPlayerId: 'host' });
    place(fixture, ItemId.CoreKit, 1);
    place(fixture, ItemId.ChestItem, 2);
    fixture.player.inventory.setSlot(1, { id: ItemId.Wood, count: 4 });
    fixture.player.inventory.setSlot(2, { id: ItemId.Wood, count: 6 });
    const initialSnapshot = serializeSimulation(fixture, { worldId: 'fixture', worldName: '검증 기지', reason: 'manual' });
    function client(id: string) {
      const messages: HostToClientMessage[] = [];
      const socket: HubClient = { id, close: () => {}, send: raw => messages.push(JSON.parse(raw)) };
      const send = (h: RoomHub, msg: object) => h.handleMessage(socket, JSON.stringify(msg));
      const command = (h: RoomHub, cmd: RoomBoardCommand) => send(h, { type: 'board_command', command: cmd });
      const latest = <T extends HostToClientMessage['type']>(type: T) => messages.filter(m => m.type === type).at(-1) as Extract<HostToClientMessage, { type: T }>;
      return { messages, send, command, latest };
    }
    const host = client('host');
    const peer = client('peer');
    await host.send(hub, { type: 'ws_create', accessCode, initialSnapshot, playerId: 'host', playerName: '방장' });
    const roomCode = host.latest('welcome').roomCode;
    const join = { type: 'ws_join', roomCode, accessCode, playerId: 'peer', playerName: '정찰대' };
    await peer.command(hub, { kind: 'start_outpost' });
    expect(peer.messages).toHaveLength(0);
    await peer.send(hub, join);
    await peer.command(hub, { kind: 'start_outpost' });
    expect(host.latest('room_board').board.outpost?.site).toEqual(point(1, 1));
    const order = { kind: 'request_supply', item: ItemId.Wood, target: 10 } as const;
    await peer.command(hub, { ...order, target: 1.5 });
    expect(peer.latest('board_result').error).toMatch(/수량/);
    await peer.command(hub, order);
    await peer.command(hub, order);
    expect(peer.latest('board_result').error).toMatch(/이미|요청 중/);
    expect(host.latest('room_board').board.orders).toEqual([expect.objectContaining({ chest: point(2), quantity: 0, target: 10 })]);
    await host.command(hub, { kind: 'close_order', id: 1 });
    expect(host.latest('board_result').error).toMatch(/채운 뒤/);
    await host.send(hub, { type: 'input', input: { ...createEmptyInput(), interactPressed: true, aimWorldX: 2.5, aimWorldY: .5 } });
    hub['tickRooms']();
    await host.send(hub, { type: 'action', action: { type: 'transfer_to_chest', playerSlotIndex: 1 } });
    for (let i = 0; i < 10; i++) hub['tickRooms']();
    expect(peer.latest('room_board').board.orders[0]?.quantity).toBe(4);
    await hub.shutdown();

    const restored = new RoomHub({ store, accessCode });
    await peer.send(restored, join);
    expect(peer.latest('welcome').board).toMatchObject({ outpost: { site: point(1, 1) }, orders: [{ quantity: 4 }] });
    await host.send(restored, { ...join, playerId: 'host', playerName: '방장' });
    await host.send(restored, { type: 'input', input: { ...createEmptyInput(), interactPressed: true, aimWorldX: 2.5, aimWorldY: .5 } });
    restored['tickRooms']();
    await host.send(restored, { type: 'action', action: { type: 'transfer_to_chest', playerSlotIndex: 2 } });
    await peer.command(restored, { kind: 'close_order', id: 1 });
    expect(peer.latest('board_result').error).toBeUndefined();
    expect(host.latest('room_board').board.orders).toEqual([]);
    expect(host.latest('room_journal').entry).toMatchObject({ kind: 'supply_closed', item: ItemId.Wood, quantity: 10 });
    await restored.shutdown();
    const saved = JSON.parse(disk.get(roomCode)!);
    expect(JSON.stringify(saved.latest.chests)).toContain('"count":10');
  });
});
