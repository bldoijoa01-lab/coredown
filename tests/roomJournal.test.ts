import { describe, expect, it } from 'vitest';
import { GameSimulation, createEmptyInput, serializeSimulation, type HostToClientMessage } from '../src/core';
import { RoomHub, type HubClient } from '../src/server/roomHub';
import { RoomJournal } from '../src/server/roomJournal';

describe('persistent room journal', () => {
  it('retains only the latest 40 changes and keeps independent visit cursors across reload', () => {
    const journal = new RoomJournal();
    expect(journal.visit('one').after).toBeNull();
    for (let wave = 1; wave <= 44; wave++) journal.append({ kind: 'raid_cleared', wave });
    journal.visit('two');
    const restored = new RoomJournal(JSON.parse(JSON.stringify(journal.save())));
    expect(restored.visit('one')).toMatchObject({ after: 0 });
    const two = restored.visit('two');
    expect(two.after).toBe(44);
    expect(two.entries).toHaveLength(40);
    expect(two.entries[0]?.id).toBe(5);
    expect(restored.append({ kind: 'raid_cleared', wave: 45 }).id).toBe(45);
  });

  it('sends an actual teammate build on return, preserves it on room reload, and opens legacy saves', async () => {
    const code = '0713'; // Test fixture only.
    const storage = new Map<string, string>();
    const store = { read: async (key: string) => storage.get(key) ?? null,
      write: async (key: string, value: string) => { storage.set(key, value); } };
    const hub = new RoomHub({ store, accessCode: code });
    function client(id: string) {
      const messages: HostToClientMessage[] = [];
      const socket: HubClient = { id, close: () => {}, send: raw => messages.push(JSON.parse(raw)) };
      const send = (target: RoomHub, message: object) => target.handleMessage(socket, JSON.stringify(message));
      const welcome = () => messages.filter(message => message.type === 'welcome').at(-1)!;
      return { socket, messages, send, welcome };
    }
    const host = client('host');
    const scout = client('scout');
    await host.send(hub, { type: 'ws_create', accessCode: code, seed: 707, playerId: 'host', playerName: '방장',
      initialSnapshot: serializeSimulation(new GameSimulation(707, 256, { localPlayerId: 'host' }), { worldId: 'w', worldName: 'w', reason: 'manual' }) });
    const roomCode = host.welcome().roomCode;
    const join = { type: 'ws_join', accessCode: code, roomCode, playerId: 'scout', playerName: '정찰대' };
    await scout.send(hub, join);
    expect(scout.welcome().journal).toEqual({ after: null, entries: [] });
    hub.handleClose(scout.socket);

    await host.send(hub, { type: 'input', input: { ...createEmptyInput(), aimWorldX: 1.5, aimWorldY: .5, primaryPressed: true } });
    hub['tickRooms']();
    const entry = host.messages.find(message => message.type === 'room_journal')?.entry;
    expect(entry).toMatchObject({ id: 1, kind: 'built', coord: { x: 1, y: 0, layer: 0 } });
    await hub.shutdown();

    const restored = new RoomHub({ store, accessCode: code });
    await scout.send(restored, join);
    expect(scout.welcome().journal).toEqual({ after: 0, entries: [entry] });
    expect(scout.welcome().snapshot.coreCoord).toEqual({ x: 1, y: 0, layer: 0 });
    expect(scout.welcome().snapshot).not.toHaveProperty('roomJournal');
    await restored.shutdown();

    const { roomJournal: _, ...oldRecord } = JSON.parse(storage.get(roomCode)!);
    storage.set(roomCode, JSON.stringify(oldRecord));
    await scout.send(new RoomHub({ store, accessCode: code }), join);
    expect(scout.welcome().journal).toEqual({ after: null, entries: [] });
    expect(scout.welcome().snapshot.coreCoord).toEqual({ x: 1, y: 0, layer: 0 });
  });
});
