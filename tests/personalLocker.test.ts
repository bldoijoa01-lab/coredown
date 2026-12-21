import { describe, expect, it } from 'vitest';
import { BiomeType, CraftResult, GameSimulation, GroundType, ItemId, TileObjectType,
  applyStatePacket, buildStatePacket, createEmptyInput, createTileWithObject, deserializeSimulation, isObjectSolid,
  serializeSimulation, tileKey, type HostToClientMessage, type PlayerInputState } from '../src/core';
import { RoomHub, type HubClient } from '../src/server/roomHub';
import { RoomBoard } from '../src/server/roomBoard';

const point = (x: number) => ({ x, y: 0, layer: 0 });
const at = (x: number, input: Partial<PlayerInputState> = {}) => ({
  ...createEmptyInput(), aimWorldX: x + .5, aimWorldY: .5, ...input,
});
const save = (sim: GameSimulation, includeLockerFixtures = false) => serializeSimulation(sim, {
  worldName: '락커 검증', worldId: 'fixture', reason: 'manual', includeLockerFixtures,
});

function fixture() {
  const sim = new GameSimulation(707, 256, { localPlayerId: 'owner' });
  sim.player.x = .5;
  sim.player.y = .5;
  for (const x of [0, 1, 2, -1]) {
    sim.world.setTile(point(x), createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
  }
  const place = (item: ItemId, x: number) => {
    sim.player.inventory.setSlot(0, { id: item, count: 1 });
    sim.tick(0, at(x, { primaryPressed: true }));
  };
  place(ItemId.CoreKit, 1);
  place(ItemId.WorkbenchItem, -1);
  sim.player.inventory.setSlot(1, { id: ItemId.IronIngot, count: 4 });
  sim.player.inventory.setSlot(2, { id: ItemId.Wood, count: 4 });
  sim.player.inventory.setSlot(3, { id: ItemId.BasicAmmo, count: 13 });
  sim.player.inventory.setSlot(4, { id: ItemId.StoneWrench, count: 1 });
  return { sim, place };
}

describe('personal locker', () => {
  it('requires an eligible owner, lives apart from public storage and can be recovered only when empty', () => {
    const { sim, place } = fixture();
    expect(sim.tryCraft('personal_locker')).toBe(CraftResult.UnknownRecipe);
    place(ItemId.PersonalLockerItem, 2);
    expect(sim.world.getTile(point(2)).object).toBe(TileObjectType.None);
    sim.player.inventory.removeAt(0, 1);
    sim.lockerPlayers.add('owner');
    expect(sim.tryCraft('personal_locker')).toBe(CraftResult.Success);
    expect(sim.player.inventory.countOf(ItemId.IronIngot)).toBe(0);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(0);
    sim.tick(0, at(2, { primaryPressed: true }));
    const key = tileKey(point(2));
    expect(sim.world.getTile(point(2)).object).toBe(TileObjectType.PersonalLocker);
    expect(isObjectSolid(TileObjectType.PersonalLocker)).toBe(false);
    sim.tick(0, at(2, { interactPressed: true }));
    expect(sim.tryTransferPlayerToChest(3)).toBe(13);
    expect(sim.chests.has(key)).toBe(false);
    expect(new RoomBoard().apply(sim, 'owner', { kind: 'request_supply', item: ItemId.BasicAmmo, target: 25 }, () => {})).toMatch(/상자/);

    const peer = sim.addOrReconnectPlayer('peer')!;
    sim.lockerPlayers.add('peer');
    peer.x = .5;
    peer.y = .5;
    const peerTick = (input: PlayerInputState) => sim.tickMultiplayer(0, new Map([['peer', input]]), false);
    peerTick(at(2, { interactPressed: true }));
    expect(peer.openChestCoord).toBeNull();
    expect(sim.tryTransferChestToPlayer(0, 'peer')).toBe(0);
    peer.inventory.setSlot(0, { id: ItemId.StoneWrench, count: 1 });
    peerTick(at(2, { interactPressed: true }));
    sim['enemyAttackStructure'](point(2), 999);
    expect(sim.personalLockers.get(key)?.inventory.countOf(ItemId.BasicAmmo)).toBe(13);
    expect(sim.tryTransferChestToPlayer(0)).toBe(13);
    const ammoSlot = sim.player.inventory.getSlotsSnapshot().findIndex(s => s.id === ItemId.BasicAmmo);
    expect(sim.tryTransferPlayerToChest(ammoSlot)).toBe(13);
    sim.tick(0, at(2, { interactPressed: true, selectedHotbarSlot: 4 }));
    expect(sim.personalLockers.has(key)).toBe(true);
    expect(sim.tryTransferChestToPlayer(0)).toBe(13);
    expect(deserializeSimulation(save(sim)).world.getTile(point(2)).object).toBe(TileObjectType.None);
    sim.tick(0, at(2, { interactPressed: true, selectedHotbarSlot: 4 }));
    expect(sim.personalLockers.has(key)).toBe(false);
    expect(sim.player.inventory.countOf(ItemId.PersonalLockerItem)).toBe(1);
  });

  it('sends private slots only to the owner while open and clears the client mirror on close', () => {
    const { sim, place } = fixture();
    sim.lockerPlayers.add('owner');
    place(ItemId.PersonalLockerItem, 2);
    sim.tick(0, at(2, { interactPressed: true }));
    sim.tryTransferPlayerToChest(3);
    sim.addOrReconnectPlayer('peer');
    const peer = buildStatePacket(sim, 1, 'peer');
    expect(peer.openChestSlots).toBeNull();
    expect(peer.players.find(p => p.id === 'owner')?.openChestCoord).toBeNull();
    const client = deserializeSimulation(save(sim, true), 'owner', undefined, true);
    applyStatePacket(client, buildStatePacket(sim, 1, 'owner'));
    expect(client.getOpenChestInventory()?.countOf(ItemId.BasicAmmo)).toBe(13);
    expect(client.chests.size).toBe(0);
    sim.player.x += 6;
    expect(sim.tryTransferChestToPlayer(0)).toBe(0);
    sim.closeChest();
    applyStatePacket(client, buildStatePacket(sim, 2, 'owner'));
    expect(client.getOpenChestInventory()).toBeNull();
    expect(client.mirroredLocker).toBeNull();
  });

  it('restores a room and its private contents without including them or the browser key in welcomes', async () => {
    const accessCode = '0713'; // Test fixture only.
    const key = 'a'.repeat(64);
    const records = new Map<string, string>();
    const store = { read: async (id: string) => records.get(id) ?? null,
      write: async (id: string, text: string) => { records.set(id, text); } };
    const client = (id: string, playerId: string, playerKey?: string) => {
      const messages: HostToClientMessage[] = [];
      const socket: HubClient = { id, close: () => {}, send: text => messages.push(JSON.parse(text)) };
      const send = (hub: RoomHub, msg: object) => hub.handleMessage(socket, JSON.stringify({
        ...msg, playerId, playerName: playerId, playerKey, accessCode,
      }));
      const welcome = () => messages.filter(m => m.type === 'welcome').at(-1)!;
      const state = () => messages.filter(m => m.type === 'state').at(-1)!.packet;
      return { socket, send, welcome, state, messages };
    };
    const host = client('first-owner', 'owner', key);
    const hub = new RoomHub({ store, accessCode });
    await host.send(hub, { type: 'ws_create', initialSnapshot: save(fixture().sim) });
    const { roomCode, personalLockerEnabled } = host.welcome();
    expect(personalLockerEnabled).toBe(true);
    await host.send(hub, { type: 'action', action: { type: 'craft', recipeId: 'personal_locker' } });
    const input = async (c: typeof host, h: RoomHub, opts: Partial<PlayerInputState>) => {
      await c.send(h, { type: 'input', input: at(2, opts) });
      h['tickRooms']();
    };
    const slot = host.welcome().snapshot.players.find(p => p.id === 'owner')!.inventorySlots.findIndex(s =>
      s.id === ItemId.None);
    await input(host, hub, { primaryPressed: true, selectedHotbarSlot: slot });
    await input(host, hub, { interactPressed: true, selectedHotbarSlot: slot });
    await host.send(hub, { type: 'action', action: { type: 'transfer_to_chest', playerSlotIndex: 3 } });
    hub.handleClose(host.socket);
    await hub.shutdown();

    const restored = new RoomHub({ store, accessCode });
    const join = { type: 'ws_join', roomCode };
    const legacy = client('legacy-peer', 'other');
    await legacy.send(restored, join);
    expect(legacy.welcome().personalLockerEnabled).toBe(false);
    expect(legacy.welcome().snapshot.chests).toEqual([]);
    expect(JSON.stringify(legacy.welcome())).not.toContain(key);
    expect(legacy.welcome().snapshot).not.toHaveProperty('personalLockers');
    const unverified = client('unverified-owner', 'owner');
    await unverified.send(restored, join);
    expect(unverified.messages.at(-1)).toMatchObject({ type: 'error' });

    const back = client('returning-owner', 'owner', key);
    await back.send(restored, join);
    await input(back, restored, { interactPressed: true });
    expect(back.state().openChestSlots?.[0]).toEqual({ id: ItemId.BasicAmmo, count: 13 });
    expect(legacy.state().openChestSlots).toBeNull();
    await back.send(restored, { type: 'action', action: { type: 'transfer_to_player', chestSlotIndex: 0 } });
    await restored.shutdown();
    expect(JSON.parse(records.get(roomCode)!).personalLockers[0].slots[0].count).toBe(0);
  });
});
