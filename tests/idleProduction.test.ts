import { describe, expect, it, vi } from 'vitest';
import { BALANCE, BiomeType, GameSimulation, GroundType, ItemId, TileObjectType, createEmptyInput,
  createTileWithObject, serializeSimulation, tileKey, type HostToClientMessage } from '../src/core';
import { IDLE_PRODUCTION_LIMIT_SECONDS, settleIdleProduction } from '../src/server/idleProduction';
import { RoomHub, type HubClient } from '../src/server/roomHub';

const point = (x: number, y = 0) => ({ x, y, layer: 0 });
function place(sim: GameSimulation, item: ItemId, x: number, y = 0) {
  sim.world.setTile(point(x, y), createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
  sim.player.inventory.setSlot(0, { id: item, count: 1 });
  sim.tick(0, { ...createEmptyInput(), primaryPressed: true, aimWorldX: x + .5, aimWorldY: y + .5 });
}
function fixture() {
  const sim = new GameSimulation(707, 256, { localPlayerId: 'host' });
  place(sim, ItemId.CoreKit, 1);
  place(sim, ItemId.FurnaceItem, 2);
  place(sim, ItemId.BatteryItem, 2, 1);
  const furnace = sim.furnaces.get(tileKey(point(2)))!;
  Object.assign(furnace, { inputOre: ItemId.CopperOre, inputCount: 20, fuel: 20 });
  return { sim, furnace };
}
const save = (sim: GameSimulation) => serializeSimulation(sim, { worldName: '정산 검증', worldId: 'idle-test', reason: 'manual' });

describe('idle production', () => {
  it('caps furnace time at eight hours, uses existing progress and never runs the world sim', () => {
    const { sim, furnace } = fixture();
    furnace.progress = 1.25;
    furnace.fuel = furnace.inputCount = 20_000;
    sim.threat.isWarningActive = true;
    sim.spawnEnemy('charger', 8, 2);
    const before = save(sim);
    const linkBefore = sim.power.exportSnapshot().links;
    const enemiesBefore = structuredClone(sim.enemies);
    const result = settleIdleProduction(sim, 60 * 60 * 1000 * 48);
    const expected = Math.floor((IDLE_PRODUCTION_LIMIT_SECONDS + 1.25) / BALANCE.FURNACE_SMELT_SECONDS);
    expect(result).toMatchObject({ seconds: IDLE_PRODUCTION_LIMIT_SECONDS, ingots: expected, batteries: 1, chargedWs: 6000 });
    expect(furnace).toMatchObject({ outputIngot: ItemId.CopperIngot, outputCount: expected, inputCount: 20_000 - expected, fuel: 20_000 - expected, progress: 1.25 });
    const after = save(sim);
    expect(after.threat).toEqual(before.threat);
    expect(after.timeOfDay).toBe(before.timeOfDay);
    expect(after.players).toEqual(before.players);
    expect(after.modifiedTiles).toEqual(before.modifiedTiles);
    expect(sim.enemies).toEqual(enemiesBefore);
    expect(sim.power.exportSnapshot().links).toEqual(linkBefore);
  });

  it('stops at the loaded fuel and ore, never mixes output, and does not bank unusable time', () => {
    const { sim, furnace } = fixture();
    Object.assign(furnace, { inputCount: 3, fuel: 2, progress: 1 });
    expect(settleIdleProduction(sim, 10_000)?.ingots).toBe(2);
    expect(furnace).toMatchObject({ inputCount: 1, fuel: 0, progress: 0, outputCount: 2 });
    furnace.fuel = 10;
    expect(settleIdleProduction(sim, 30_000)?.ingots).toBe(1);
    expect(furnace).toMatchObject({ inputOre: ItemId.None, inputCount: 0, fuel: 9, progress: 0, outputCount: 3 });
    Object.assign(furnace, { inputOre: ItemId.IronOre, inputCount: 2 });
    settleIdleProduction(sim, 30_000);
    expect(furnace).toMatchObject({ inputCount: 2, inputOre: ItemId.IronOre, outputCount: 3, outputIngot: ItemId.CopperIngot });
    expect(settleIdleProduction(sim, -1000)).toBeUndefined();
  });

  it('does not drain, use solar or fuel, charge switched branches, or trip overloaded wires', () => {
    const sim = new GameSimulation(707);
    const grid = sim.power;
    const node = (id: string, kind: 'core' | 'battery' | 'generator' | 'consumer' | 'switch', x: number, options = {}) =>
      grid.addNode({ id, kind, x, y: 0, ...options });
    sim.coreCoord = point(0);
    node('0,0,0', 'core', 0, { supplyWatts: 180 });
    node('heavy', 'consumer', 1, { demandWatts: 150 });
    const unsafe = node('unsafe', 'battery', 2);
    grid.addLink('0,0,0', 'heavy'); grid.addLink('heavy', 'unsafe');
    node('switch', 'switch', 1, { switchOff: true });
    const isolated = node('isolated', 'battery', 2);
    grid.addLink('0,0,0', 'switch'); grid.addLink('switch', 'isolated');
    node('fuel', 'generator', 10, { supplyWatts: 100 });
    node('solar', 'generator', 11, { supplyWatts: 50 });
    const partial = node('partial', 'battery', 12, { storedWs: 1000 });
    node('demand', 'consumer', 12, { demandWatts: 25 });
    grid.addLink('fuel', 'solar'); grid.addLink('solar', 'partial'); grid.addLink('partial', 'demand');
    const wires = grid.exportSnapshot().links;
    expect(settleIdleProduction(sim, 120_000)).toBeUndefined();
    expect([unsafe.storedWs, isolated.storedWs, partial.storedWs]).toEqual([0, 0, 1000]);
    expect(grid.exportSnapshot().links).toEqual(wires);
  });

  it('settles once across competing first joins after reopening a saved room, but never for legacy timestamps', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    try {
      const accessCode = '0713'; // Test fixture only.
      const records = new Map<string, string>();
      const store = { read: async (key: string) => records.get(key) ?? null,
        write: async (key: string, text: string) => { records.set(key, text); } };
      const hub = new RoomHub({ store, accessCode });
      function client(id: string) {
        const messages: HostToClientMessage[] = [];
        const socket: HubClient = { id, close: () => {}, send: text => messages.push(JSON.parse(text)) };
        const send = (target: RoomHub, msg: object) => target.handleMessage(socket, JSON.stringify({ ...msg, accessCode, playerId: id, playerName: id }));
        const welcome = () => messages.filter(m => m.type === 'welcome').at(-1)!;
        return { socket, send, welcome };
      }
      const host = client('host'), peer = client('peer');
      await host.send(hub, { type: 'ws_create', initialSnapshot: save(fixture().sim) });
      const roomCode = host.welcome().roomCode;
      const join = { type: 'ws_join', roomCode };
      await peer.send(hub, join);
      hub.handleClose(host.socket);
      clock.mockReturnValue(17_000);
      const late = client('late');
      await late.send(hub, join);
      expect(late.welcome().snapshot.furnaces[0]?.outputCount).toBe(0);
      hub.handleClose(late.socket);
      hub.handleClose(peer.socket);
      for (let i = 0; i < 3; i++) hub['tickRooms']();
      await hub.shutdown();
      expect(JSON.parse(records.get(roomCode)!).emptySince).toBe(17_000);
      const oldWorld = JSON.parse(records.get(roomCode)!);
      delete oldWorld.emptySince;

      const restored = new RoomHub({ store, accessCode });
      clock.mockReturnValue(22_000);
      await Promise.all([host.send(restored, join), peer.send(restored, join)]);
      for (const client of [host, peer]) {
        const { snapshot, journal } = client.welcome();
        expect(snapshot.furnaces[0]?.outputCount).toBe(2);
        expect(journal?.entries.filter(e => e.kind === 'idle_production')).toEqual([expect.objectContaining({ seconds: 5, ingots: 2 })]);
      }
      expect([host, peer].filter(client => client.welcome().journal?.settlementId !== undefined)).toHaveLength(1);
      expect(JSON.parse(records.get(roomCode)!).emptySince).toBeUndefined();
      expect(JSON.parse(records.get(roomCode)!).latest.furnaces[0].outputCount).toBe(2);
      await restored.shutdown();

      records.set(roomCode, JSON.stringify(oldWorld));
      await host.send(new RoomHub({ store, accessCode }), join);
      expect(host.welcome().snapshot.furnaces[0]?.outputCount).toBe(0);
      expect(host.welcome().journal?.settlementId).toBeUndefined();
    } finally { clock.mockRestore(); }
  });
});
