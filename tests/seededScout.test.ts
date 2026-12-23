import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, LocalTransport, NEW_WORLD_LAYOUT, TileObjectType, ToolTier, createEmptyInput,
  decodeSaveFile, deserializeSimulation, encodeSaveFile, getObjectDefinition, serializeSimulation,
  type HostToClientMessage, type SignalMessage, type WorldSaveSnapshot,
} from '../src/core';
import { RoomHub } from '../src/server/roomHub';

const point = ([x, y]: readonly [number, number]) => ({ x, y, layer: 0 });
const save = (sim: GameSimulation) => serializeSimulation(sim, { worldId: 'scout', worldName: '정찰', reason: 'manual' });
const readTile = (sim: GameSimulation, xy: readonly [number, number]) => sim.world.getTile(point(xy)).object;
const surveyInput = (x: number, y: number) => ({ ...createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
function withoutLayout(snapshot: WorldSaveSnapshot): WorldSaveSnapshot {
  const { worldLayout: _, ...old } = snapshot;
  return decodeSaveFile(encodeSaveFile(old));
}

describe('early scout layouts', () => {
  it('varies each follow-up site and the bonus but keeps all six starter copper tiles', () => {
    const sites = { wreck: new Set(), copper: new Set(), iron: new Set() };
    const bonuses = new Set<ItemId>();
    for (let seed = 0; seed < 32; seed++) {
      const sim = new GameSimulation(seed);
      const route = sim.world.generator.scoutRoute;
      expect(route).toEqual(new GameSimulation(seed).world.generator.scoutRoute);
      for (const [kind, object] of [
        ['wreck', TileObjectType.ShipWreck], ['copper', TileObjectType.CopperOreWall], ['iron', TileObjectType.IronOreWall],
      ] as const) {
        sites[kind].add(route[kind].join(','));
        expect(readTile(sim, route[kind])).toBe(object);
      }
      expect(getObjectDefinition(readTile(sim, route.iron)).requiredToolTier).toBe(ToolTier.Stone);
      for (const x of [12, 13, 14]) for (const y of [-7, -6]) {
        expect(readTile(sim, [x, y])).toBe(TileObjectType.CopperOreWall);
      }
      bonuses.add(route.bonus.id);
    }
    expect(Object.values(sites).map(site => site.size)).toEqual([4, 4, 4]);
    expect(bonuses).toEqual(new Set([ItemId.CopperOre, ItemId.BasicAmmo, ItemId.Glass]));
  });

  it('reopens an unmarked old save with the old terrain, reward and surveyed state', () => {
    const sim = new GameSimulation(707, 256, { worldLayout: 'legacy' });
    const restored = deserializeSimulation(withoutLayout(save(sim)));
    const [x, y] = [-10, -5];
    expect(restored.world.generator.layout).toBe('legacy');
    expect(restored.landmarkSites[0]).toMatchObject({ kind: 'wreck', x, y });
    expect(readTile(restored, [x, y])).toBe(TileObjectType.ShipWreck);
    expect(readTile(restored, [29, -6])).toBe(TileObjectType.CopperOreWall);
    expect(readTile(restored, [52, -5])).toBe(TileObjectType.IronOreWall);
    restored.player.x = x + 1.5;
    restored.player.y = y + .5;
    restored.tick(0, surveyInput(x, y));
    expect(restored.player.inventory.countOf(ItemId.CopperOre)).toBe(5);
    expect(save(restored).worldLayout).toBe('legacy');
    const surveyed = deserializeSimulation(withoutLayout(save(restored)));
    surveyed.tick(0, surveyInput(x, y));
    expect(readTile(surveyed, [x, y])).toBe(TileObjectType.SurveyedWreck);
    // 보상을 또 주지 않고, 가진 크리스탈 5개를 함선 복원에 넣는다.
    expect([surveyed.player.inventory.countOf(ItemId.CopperOre), surveyed.shipContributions.get(ItemId.CopperOre)]).toEqual([0, 5]);
  });

  it('only awards the seeded bonus once when two teammates survey on the same tick', () => {
    const sim = new GameSimulation(707);
    const peer = sim.addOrReconnectPlayer('peer')!;
    const { wreck: [x, y], bonus } = sim.world.generator.scoutRoute;
    const players = [sim.player, peer];
    const before = players.map(p => p.inventory.countOf(bonus.id));
    for (const p of players) { p.x = x + 1.5; p.y = y + .5; }
    sim.tickMultiplayer(0, new Map(players.map(p => [p.id, surveyInput(x, y)])));
    expect(players.map((p, i) => p.inventory.countOf(bonus.id) - before[i]!).sort((a, b) => a - b)).toEqual([0, bonus.count]);
    expect(readTile(sim, [x, y])).toBe(TileObjectType.SurveyedWreck);
  });

  it.each(['legacy', 'seeded_scout', 'crash_site'] as const)('matches solo in a %s room, including joining saved rooms', async layout => {
    const seed = 707;
    const solo = new LocalTransport(seed, 256, { worldLayout: layout }).getSimulation();
    const records = new Map<string, string>();
    const store = {
      read: async (code: string) => records.get(code) ?? null,
      write: async (code: string, text: string) => { records.set(code, text); },
    };
    const send = async (hub: RoomHub, message: SignalMessage & { playerId: string }) => {
      const received: HostToClientMessage[] = [];
      await hub.handleMessage({ id: message.playerId, send: raw => received.push(JSON.parse(raw)), close: () => {} }, JSON.stringify({ ...message }));
      const welcome = received.find(packet => packet.type === 'welcome');
      expect(welcome).toBeDefined();
      return welcome!;
    };
    const opened = await send(new RoomHub({ store }), {
      type: 'ws_create', seed, playerId: 'host', playerName: '방장',
      initialSnapshot: layout === 'legacy' ? withoutLayout(save(solo)) : layout === 'seeded_scout' ? save(solo) : undefined,
    });
    const joined = await send(new RoomHub({ store }), {
      type: 'ws_join', roomCode: opened.roomCode, playerId: 'peer', playerName: '팀원',
    });
    for (const welcome of [opened, joined]) {
      expect(welcome.snapshot.worldLayout).toBe(layout === 'crash_site' ? NEW_WORLD_LAYOUT : layout);
      const mirror = deserializeSimulation(welcome.snapshot, welcome.playerId);
      expect(mirror.landmarkSites).toEqual(solo.landmarkSites);
      expect(mirror.world.generator.scoutRoute).toEqual(solo.world.generator.scoutRoute);
      for (const site of ['wreck', 'copper', 'iron'] as const) {
        const xy = solo.world.generator.scoutRoute[site];
        expect(readTile(mirror, xy)).toBe(readTile(solo, xy));
      }
    }
  });
});
