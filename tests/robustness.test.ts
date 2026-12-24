import { describe, expect, it, vi } from 'vitest';
import { GameSimulation, ItemId, Inventory, adoptSoloSave, applyClientAction, createEmptyInput, deserializeSimulation, NEW_WORLD_LAYOUT, isParkedItem,
  mergePlayerInput, serializeSimulation, type PlayerAction, type PlayerInputState } from '../src/core';
import { RoomHub, type HubClient } from '../src/server/roomHub';

function connect(id: string): HubClient & { sent: string[] } {
  const sent: string[] = [];
  return { id, sent, send: (text: string) => { sent.push(text); }, close: () => {} };
}

describe('malformed co-op messages', () => {
  it('answers with an error and keeps serving other clients', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const hub = new RoomHub({ store: { read: async () => null, write: async () => {} } });
    const bad = connect('bad');
    for (const raw of ['null', '{', '{"type":"signal_join"}', '{"type":"signal_offer"}',
      '{"type":"ws_join"}', '{"type":"ws_create","initialSnapshot":{}}']) {
      await expect(hub.handleMessage(bad, raw)).resolves.toBeUndefined();
    }
    const good = connect('good');
    await hub.handleMessage(good, JSON.stringify({ type: 'ws_create', playerId: 'p', playerName: '팀원' }));
    for (const raw of ['{"type":"action"}', '{"type":"input"}']) {
      await expect(hub.handleMessage(good, raw)).resolves.toBeUndefined();
    }
    expect(good.sent.some(text => text.includes('"welcome"'))).toBe(true);
    await hub.shutdown();
    log.mockRestore();
  });

  it('ignores input and actions with impossible values', () => {
    const previous = { ...createEmptyInput(3), interactPressed: true };
    expect(mergePlayerInput(previous, undefined as unknown as PlayerInputState)).toBe(previous);
    expect(mergePlayerInput(previous, { ...createEmptyInput(1.5) })).toBe(previous);
    expect(mergePlayerInput(previous, createEmptyInput(4))).toMatchObject({ selectedHotbarSlot: 4, interactPressed: true });

    const sim = new GameSimulation(5, 256, { localPlayerId: 'p' });
    const before = sim.player.inventory.getSlotsSnapshot();
    for (const action of [undefined, { type: 'select_hotbar', slotIndex: 'x' }, { type: 'select_hotbar', slotIndex: 99 },
      { type: 'swap_slots', indexA: 0, indexB: 1.5 }, { type: 'swap_slots', indexA: 0, indexB: '__proto__' }, { type: 'swap_slots', indexA: 'constructor', indexB: 0 },
      { type: 'take_off', index: 'constructor' }, { type: 'travel_outpost', to: 'constructor' }, { type: 'set_ammo', ammo: 'constructor' }, { type: 'withdraw_stock', itemId: '__proto__', count: NaN }]) applyClientAction(sim, 'p', action as unknown as PlayerAction);
    expect(sim.player.selectedHotbarSlot).toBe(0);
    expect(sim.player.inventory.getSlotsSnapshot()).toEqual(before);
    sim.furnaces.set('1,0,0', { coord: { x: 1, y: 0, layer: 0 }, fuel: 0, inputOre: ItemId.None, inputCount: 0,
      outputIngot: ItemId.None, outputCount: 0, progress: 0 });
    sim.player.openFurnaceCoord = { x: 1, y: 0, layer: 0 };
    expect(sim.tryLoadFurnaceFuel(-5)).toBe(false);
    expect(sim.furnaces.get('1,0,0')!.fuel).toBe(0);
  });

  it('지금 쓰는 물건은 저장했다 열어도 가방과 상자에 그대로 있다', () => {
    const sim = new GameSimulation(5, 256, { localPlayerId: 'p', localPlayerName: '점검', worldLayout: NEW_WORLD_LAYOUT });
    const ids = Object.values(ItemId).filter((id): id is ItemId => typeof id === 'number' && id !== ItemId.None && !isParkedItem(id));
    const changed: string[] = [];
    for (const id of ids) {
      sim.player.inventory.replaceAllSlots([{ id, count: 1 }]);
      const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'auto' }))), 'p');
      const got = loaded.player.inventory.getSlot(0).id;
      if (got !== id) changed.push(`${ItemId[id]}→${ItemId[got]}`);
    }
    expect(changed).toEqual([]);
  });

  it('moves only whole positive amounts between bag and chest', () => {
    const sim = new GameSimulation(5, 256, { localPlayerId: 'p' });
    const chest = new Inventory(16);
    sim.chests.set('1,0,0', chest);
    sim.player.openChestCoord = { x: 1, y: 0, layer: 0 };
    sim.player.inventory.setSlot(4, { id: ItemId.Wood, count: 10 });
    for (const amount of [0, -3, 1.5, NaN]) expect(sim.tryMoveSlot({ box: 'bag', index: 4 }, { box: 'chest', index: 0 }, amount)).toBe(0);
    expect(sim.tryMoveSlot({ box: 'bag', index: 4 }, { box: 'chest', index: 0 }, 4)).toBe(4);
    expect(sim.player.inventory.getSlot(4).count).toBe(6);
  });
});

describe('solo save opened in another browser', () => {
  const saved = (sim: GameSimulation) => serializeSimulation(sim, { worldId: 'w', worldName: '솔로', reason: 'manual' });
  it('keeps the bag and position', () => {
    const sim = new GameSimulation(5, 256, { localPlayerId: 'old' });
    sim.player.inventory.setSlot(4, { id: ItemId.Wood, count: 10 });
    sim.player.x = 7.5;
    const loaded = deserializeSimulation(adoptSoloSave(saved(sim), 'new', '새 이름'), 'new');
    expect([...loaded.players.keys()]).toEqual(['new']);
    expect(loaded.player).toMatchObject({ x: 7.5, name: '새 이름' });
    expect(loaded.player.inventory.countOf(ItemId.Wood)).toBe(10);
  });
  it('leaves co-op saves alone', () => {
    const sim = new GameSimulation(5, 256, { localPlayerId: 'old' });
    sim.addOrReconnectPlayer('mate', '팀원');
    const snapshot = saved(sim);
    expect(adoptSoloSave(snapshot, 'new', '새 이름')).toBe(snapshot);
  });
});
