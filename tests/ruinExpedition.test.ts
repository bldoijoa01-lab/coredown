import { expect, it } from 'vitest';
import { BiomeType, GameSimulation, GroundType, ItemId, TileObjectType, createEmptyInput,
  createTileWithObject, serializeSimulation, tileKey, type HostToClientMessage } from '../src/core';
import type { RoomBoardCommand } from '../src/core/net/roomBoard';
import { RoomHub, type HubClient } from '../src/server/roomHub';

it('resumes an optional ruin expedition, requires an alive teammate at the terminal, and pays once', async () => {
  const accessCode = '0713'; // Test fixture only.
  const disk = new Map<string, string>();
  const store = { read: async (key: string) => disk.get(key) ?? null,
    write: async (key: string, text: string) => { disk.set(key, text); } };
  const fixture = new GameSimulation(707, 256, { localPlayerId: 'host' });
  const point = (x: number, y: number) => ({ x, y, layer: 0 });
  function place(item: ItemId, x: number, y: number) {
    fixture.world.setTile(point(x, y), createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
    fixture.player.inventory.setSlot(0, { id: item, count: 1 });
    fixture.tick(0, { ...createEmptyInput(), primaryPressed: true, aimWorldX: x + .5, aimWorldY: y + .5 });
  }
  place(ItemId.CoreKit, 1, 0);
  fixture.player.x = -.75;
  place(ItemId.RelayItem, 0, 0);
  place(ItemId.TurretItem, 0, 1);
  place(ItemId.TorchItem, -1, 1);
  fixture.turrets.get(tileKey(point(0, 1)))!.ammo = 5;
  fixture.player.x = .5;
  fixture.player.y = .5;
  const ruins = fixture.landmarkSites.find(site => site.kind === 'ruins')!;
  const coord = point(ruins.x, ruins.y);
  const initialSnapshot = serializeSimulation(fixture, { worldId: 'fixture', worldName: '원정 시험', reason: 'manual' });
  function client(id: string) {
    const messages: HostToClientMessage[] = [];
    const socket: HubClient = { id, close: () => {}, send: raw => messages.push(JSON.parse(raw)) };
    const send = (hub: RoomHub, msg: object) => hub.handleMessage(socket,
      JSON.stringify({ ...msg, accessCode, playerId: id, playerName: id }));
    const latest = <T extends HostToClientMessage['type']>(type: T) => messages.filter(m => m.type === type).at(-1) as Extract<HostToClientMessage, { type: T }>;
    const command = (hub: RoomHub, command: RoomBoardCommand) => send(hub, { type: 'board_command', command });
    const join = (hub: RoomHub, roomCode: string) => send(hub, { type: 'ws_join', roomCode });
    return { send, latest, command, join };
  }
  const host = client('host'), peer = client('peer');
  const open = new RoomHub({ store, accessCode });
  await host.send(open, { type: 'ws_create', initialSnapshot });
  const roomCode = host.latest('welcome').roomCode;
  const simulation = (hub: RoomHub) => hub['rooms'].get(roomCode)!.sim;
  const move = (hub: RoomHub, id: string, x: number, y: number) => Object.assign(simulation(hub).players.get(id)!, { x: x + .5, y: y + .5 });
  const inspect = async (hub: RoomHub) => {
    await host.send(hub, { type: 'input', input: { ...createEmptyInput(), interactPressed: true, aimWorldX: coord.x + .5, aimWorldY: coord.y + .5 } });
    hub['tickRooms']();
  };

  expect(host.latest('welcome').board?.expedition).toMatchObject({ stage: 'locked', site: null });
  await host.command(open, { kind: 'start_outpost' });
  expect(host.latest('room_board').board.outpost?.current).toHaveLength(4);
  await host.command(open, { kind: 'start_expedition' });
  expect(host.latest('board_result').error).toMatch(/조사/);
  move(open, 'host', coord.x - 1, coord.y);
  await inspect(open);
  expect(simulation(open).world.getTile(coord).object).toBe(TileObjectType.SurveyedTerminal);
  expect(simulation(open).player.inventory.countOf(ItemId.RareIngot)).toBe(2);
  const turret = simulation(open).turrets.get(tileKey(point(0, 1)))!;
  turret.ammo = 0;
  await host.command(open, { kind: 'start_expedition' });
  expect(host.latest('board_result').error).toMatch(/전초기지/);
  turret.ammo = 5;
  await host.command(open, { kind: 'start_expedition' });
  expect(host.latest('room_board').board.expedition).toMatchObject({ stage: 'active', site: coord });
  await inspect(open);
  expect(host.latest('event').event).toMatchObject({ type: 'toast', message: expect.stringContaining('다른 팀원') });
  turret.ammo = 0; // Once accepted, the team doesn't lose its expedition if the outpost needs repair.
  await open.shutdown();

  const restored = new RoomHub({ store, accessCode });
  await host.join(restored, roomCode);
  expect(host.latest('welcome').board?.expedition).toEqual({ stage: 'active', site: coord, outpostReady: false });
  await peer.join(restored, roomCode);
  await peer.command(restored, { kind: 'claim_expedition' });
  expect(peer.latest('board_result').error).toMatch(/먼저/);
  await inspect(restored); // Peer is still at the base.
  move(restored, 'peer', coord.x + 1, coord.y);
  const assistant = simulation(restored).players.get('peer')!;
  assistant.lifeState = 'downed';
  assistant.downedTimer = 10;
  await inspect(restored);
  expect(peer.latest('welcome').board?.expedition?.stage).toBe('active');
  expect(host.latest('event').event).toMatchObject({ type: 'toast', message: expect.stringContaining('다른 팀원') });
  assistant.lifeState = 'alive';
  await inspect(restored);
  expect(peer.latest('room_board').board.expedition?.stage).toBe('ready');
  expect(peer.latest('room_journal').entry).toMatchObject({ kind: 'expedition_completed', coord });
  expect(simulation(restored).player.inventory.countOf(ItemId.RareIngot)).toBe(2);
  await restored.shutdown();

  const complete = new RoomHub({ store, accessCode });
  await host.join(complete, roomCode);
  await peer.join(complete, roomCode);
  expect(peer.latest('welcome').board?.expedition?.stage).toBe('ready');
  const bag = simulation(complete).player.inventory;
  for (let i = 0; i < bag.slotCount; i++) bag.setSlot(i, { id: ItemId.Stone, count: 1 });
  await host.command(complete, { kind: 'claim_expedition' });
  expect(host.latest('board_result').error).toMatch(/가방/);
  await Promise.all([peer.command(complete, { kind: 'claim_expedition' }), host.command(complete, { kind: 'claim_expedition' })]);
  expect(peer.latest('board_result').error).toBeUndefined();
  expect(host.latest('board_result').error).toMatch(/이미/);
  await complete.shutdown();
  const saved = JSON.parse(disk.get(roomCode)!);
  expect(saved.roomBoard.expedition).toBe('claimed');
  expect(saved.latest.players.find((p: { id: string }) => p.id === 'peer').inventorySlots)
    .toContainEqual({ id: ItemId.MechanicalPart, count: 2 });
  expect(saved.roomJournal.entries.filter((entry: { kind: string }) => entry.kind.startsWith('expedition_')).map((entry: { kind: string }) => entry.kind))
    .toEqual(['expedition_started', 'expedition_completed', 'expedition_claimed']);
});
