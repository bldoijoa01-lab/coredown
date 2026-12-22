import { describe, expect, it } from 'vitest';
import type { CrewRoomView } from '../src/core';
import { InviteWatch } from '../src/client/ui/inviteWatch';

const room = (code: string, owner: string): CrewRoomView => ({ code, name: `${owner}의 방`, owner, members: [owner, '나'], present: [], started: false });

describe('초대 알림', () => {
  it('announces each invite once, stays until seen and returns after a re-invite', async () => {
    const storage = new Map<string, string>();
    let rooms = [room('AAAAAA', '나'), room('BBBBBB', '친구')];
    const log: [number, number][] = [];
    const watch = new InviteWatch({
      auth: () => ({ name: '나', token: 't' }),
      list: async () => rooms,
      update: (_, unseen, fresh) => log.push([unseen.length, fresh.length]),
    }, { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => { storage.set(key, value); } });

    await watch.check();
    await watch.check();
    watch.markSeen(rooms);
    rooms = [];
    await watch.check();
    rooms = [room('BBBBBB', '친구')];
    await watch.check();
    expect(log).toEqual([[1, 1], [1, 0], [0, 0], [0, 0], [1, 1]]);
  });
});
