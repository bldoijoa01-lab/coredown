import { describe, expect, it, vi } from 'vitest';
import { GameSimulation, serializeSimulation } from '../src/core';
import { RoomHub } from '../src/server/roomHub';
import { RoomAccess } from '../src/server/roomAccess';

const code = '0713'; // Test fixture only.
const player = { playerId: 'peer', playerName: '팀원' };

function setup(accessCode?: string) {
  const store = { read: vi.fn(async () => null), write: vi.fn(async (_key: string, _value: string) => {}) };
  const hub = new RoomHub({ store, accessCode });
  async function send(message: object) {
    const replies: Record<string, unknown>[] = [];
    await hub.handleMessage({ id: 'socket', connectionAddress: 'test-peer', close: () => {},
      send: raw => replies.push(JSON.parse(raw)) }, JSON.stringify(message));
    return replies[0];
  }
  return { hub, store, send };
}

describe('persistent room access', () => {
  it.each([undefined, 'bad-config'])('keeps persistent rooms closed without a configured code (%s) and leaves signaling accessible', async config => {
    const { send, store, hub } = setup(config);
    expect(await send({ type: 'ws_create', ...player, accessCode: code })).toMatchObject({ type: 'error', code: 'room_access' });
    expect(await send({ type: 'ws_join', ...player, roomCode: 'ABC123' })).toMatchObject({ type: 'error', code: 'room_access' });
    expect(await send({ type: 'signal_host', ...player, roomCode: 'ABC123' })).toMatchObject({ type: 'signal_hosted' });
    expect(hub.stats().rooms).toBe(0);
    expect(store.read).not.toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
  });

  it('checks the code before creating, loading, or looking up a room; a leading zero is preserved', async () => {
    const { send, store, hub } = setup(code);
    const initialSnapshot = serializeSimulation(new GameSimulation(707), { worldId: 'old', worldName: '기지', reason: 'manual' });
    for (const message of [
      { type: 'ws_create' }, { type: 'ws_create', initialSnapshot, accessCode: 713 },
      { type: 'ws_join', roomCode: 'ABC123', accessCode: '8888' },
    ]) expect(await send({ ...message, ...player })).toMatchObject({ type: 'error', code: 'room_access' });
    expect(hub.stats().rooms).toBe(0);
    expect(store.read).not.toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
    const welcome = await send({ type: 'ws_create', ...player, initialSnapshot, accessCode: code });
    expect(welcome).toMatchObject({ type: 'welcome', snapshot: { seed: 707 } });
    expect(welcome).not.toHaveProperty('accessCode');
    expect(JSON.parse(String(store.write.mock.calls[0]?.[1]))).not.toHaveProperty('accessCode');
    expect(await send({ type: 'ws_join', ...player, playerId: 'other', roomCode: welcome?.roomCode })).toMatchObject({ code: 'room_access' });
  });

  it('temporarily limits repeated failures across connections and expires the cooldown', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    try {
      const gate = new RoomAccess(code);
      for (let i = 0; i < 5; i++) expect(gate.check('8888', 'first')).toMatch(/맞지 않아요/);
      expect(gate.check(code, 'first')).toMatch(/다시 시도/);
      expect(gate.check(code, 'second')).toBeUndefined();
      for (let i = 0; i < 25; i++) gate.check('8888', `other-${i}`);
      expect(gate.check(code, 'second')).toMatch(/다시 시도/);
      clock.mockReturnValue(61_000);
      expect(gate.check(code, 'first')).toBeUndefined();
    } finally {
      clock.mockRestore();
    }
  });
});
