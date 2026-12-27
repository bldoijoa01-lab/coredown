import { describe, expect, it } from 'vitest';
import type { HostToClientMessage } from '../src/core';
import { AccountService } from '../src/server/accounts';
import { RoomHub, type HubClient } from '../src/server/roomHub';

async function setup() {
  const storage = new Map<string, string>();
  const store = { read: async (key: string) => storage.get(key) ?? null,
    write: async (key: string, value: string) => { storage.set(key, value); } };
  const accounts = new AccountService(store);
  const auth = async (name: string) => {
    const reply = await accounts.handle({ op: 'register', name, pin: '1234', profile: {} }, name);
    return { name, token: reply.body.token as string };
  };
  let count = 0;
  const client = (hub: RoomHub) => {
    const messages: HostToClientMessage[] = [];
    const socket: HubClient = { id: `c${++count}`, close: () => {}, send: (raw) => messages.push(JSON.parse(raw)) };
    return {
      socket, messages,
      send: (message: object) => hub.handleMessage(socket, JSON.stringify(message)),
      last: <T extends HostToClientMessage['type']>(type: T) =>
        messages.filter((m): m is Extract<HostToClientMessage, { type: T }> => m.type === type).at(-1),
    };
  };
  const hub = () => new RoomHub({ store, accounts });
  return { hub, client, register: auth, host: await auth('방장'), friend: await auth('친구'), stranger: await auth('남남') };
}

describe('열린 방', () => {
  it('waits in the lobby, starts together and stays open', async () => {
    const { hub: makeHub, client, host, friend, stranger } = await setup();
    const hub = makeHub();
    const owner = client(hub);
    await owner.send({ type: 'crew_create', auth: host });
    const code = owner.last('crew_rooms')!.rooms[0]!.code;
    await owner.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'invite', friend: '친구' });
    expect(owner.last('crew_rooms')!.rooms[0]!.members).toEqual(['방장', '친구']);

    const guest = client(hub);
    await guest.send({ type: 'crew_list', auth: friend });
    expect(guest.last('crew_rooms')!.rooms.map((room) => room.code)).toEqual([code]);
    await guest.send({ type: 'crew_enter', auth: friend, roomCode: code });
    expect(guest.last('crew_room')!.room).toMatchObject({ started: false, present: ['친구'] });
    await guest.send({ type: 'crew_start' });
    expect(guest.last('welcome')).toBeUndefined();

    // 대기실 위치는 다른 사람과, 나중에 온 사람에게도 전해진다.
    const avatar = { x: 2, y: 0.5, suit: '#112233', visor: '#445566' };
    await guest.send({ type: 'crew_move', avatar });
    await guest.send({ type: 'crew_move', avatar: { ...avatar, suit: 'url(x)' } });
    const late = client(hub);
    await late.send({ type: 'crew_enter', auth: host, roomCode: code });
    expect(late.last('crew_pos')).toEqual({ type: 'crew_pos', name: '친구', avatar: { ...avatar, x: 1 } });
    hub.handleClose(late.socket);

    const outsider = client(hub);
    await outsider.send({ type: 'ws_join', roomCode: code, playerId: 'x', playerName: 'x' });
    await outsider.send({ type: 'crew_enter', auth: { name: '친구', token: stranger.token }, roomCode: code });
    expect(outsider.messages.every((m) => m.type === 'error')).toBe(true);

    await owner.send({ type: 'crew_enter', auth: host, roomCode: code });
    await owner.send({ type: 'crew_start' });
    expect(owner.last('welcome')).toMatchObject({ playerId: 'acct:방장', crew: { landing: true } });
    expect(guest.last('welcome')).toMatchObject({ playerId: 'acct:친구', crew: { landing: true } });
    await hub.shutdown();

    const later = makeHub();
    const back = client(later);
    await back.send({ type: 'crew_enter', auth: friend, roomCode: code });
    expect(back.last('welcome')).toMatchObject({ crew: { landing: false } });

    const boss = client(later);
    await boss.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'remove', friend: '친구' });
    expect(back.last('error')!.message).toBe('방에서 나왔어요.');
    await back.send({ type: 'crew_list', auth: friend });
    expect(back.last('crew_rooms')!.rooms).toEqual([]);
    await later.shutdown();
  });

  it('인원 제한 없이 초대하고 모두 함께 들어온다', async () => {
    const { hub: makeHub, client, host, register } = await setup();
    const hub = makeHub();
    const owner = client(hub);
    await owner.send({ type: 'crew_create', auth: host });
    const code = owner.last('crew_rooms')!.rooms[0]!.code;
    await owner.send({ type: 'crew_enter', auth: host, roomCode: code });
    const guests = [];
    for (let i = 0; i < 11; i++) {
      const auth = await register(`손님${i}`);
      await owner.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'invite', friend: auth.name });
      const guest = client(hub);
      await guest.send({ type: 'crew_enter', auth, roomCode: code });
      guests.push(guest);
    }
    expect(owner.last('error')).toBeUndefined();
    await owner.send({ type: 'crew_start' });
    expect(guests.every((g) => g.last('welcome'))).toBe(true);
    const snap = guests.at(-1)!.last('welcome')!.snapshot;
    expect(new Set(snap.players.map((p) => p.color)).size).toBe(12);
    await hub.shutdown();
  });

  it('초대 없이 목록에서 보고 들어가고, 내보낸 사람만 막는다', async () => {
    const { hub: makeHub, client, host, stranger } = await setup();
    const hub = makeHub();
    const owner = client(hub);
    await owner.send({ type: 'crew_create', auth: host });
    const code = owner.last('crew_rooms')!.rooms[0]!.code;
    await owner.send({ type: 'crew_enter', auth: host, roomCode: code });
    await owner.send({ type: 'crew_start' });

    const guest = client(hub);
    await guest.send({ type: 'crew_list', auth: stranger });
    expect(guest.last('crew_rooms')).toMatchObject({ rooms: [], open: [{ code, owner: '방장', started: true, online: 1 }] });
    await guest.send({ type: 'crew_enter', auth: stranger, roomCode: code });
    expect(guest.last('welcome')).toMatchObject({ playerId: 'acct:남남' });
    const again = client(hub);
    await again.send({ type: 'crew_list', auth: stranger });
    expect(again.last('crew_rooms')).toMatchObject({ rooms: [{ code, members: ['방장', '남남'] }], open: [] });
    await hub.shutdown();

    // 서버가 다시 떠도 월드를 불러오지 않고 목록에 보인다.
    const later = makeHub();
    const boss = client(later);
    await boss.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'remove', friend: '남남' });
    const back = client(later);
    await back.send({ type: 'crew_list', auth: stranger });
    expect(back.last('crew_rooms')).toMatchObject({ rooms: [], open: [] });
    await back.send({ type: 'crew_enter', auth: stranger, roomCode: code });
    expect(back.last('error')!.message).toContain('내보낸');
    await boss.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'invite', friend: '남남' });
    await back.send({ type: 'crew_enter', auth: stranger, roomCode: code });
    expect(back.last('welcome')).toBeDefined();
    await boss.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'remove', friend: '방장' });
    await later.shutdown();
    const last = client(makeHub());
    await last.send({ type: 'crew_list', auth: stranger });
    expect(last.last('crew_rooms')).toMatchObject({ rooms: [], open: [] });
  });

  it('refuses unknown friends and lets only the owner invite', async () => {
    const { hub: makeHub, client, host, friend } = await setup();
    const hub = makeHub();
    const owner = client(hub);
    await owner.send({ type: 'crew_create', auth: host });
    const code = owner.last('crew_rooms')!.rooms[0]!.code;
    await owner.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'invite', friend: '없는사람' });
    expect(owner.last('error')!.message).toContain('계정이 없어요');
    await owner.send({ type: 'crew_edit', auth: host, roomCode: code, op: 'invite', friend: '친구' });
    const guest = client(hub);
    await guest.send({ type: 'crew_edit', auth: friend, roomCode: code, op: 'invite', friend: '남남' });
    expect(guest.last('error')!.message).toBe('방장만 할 수 있어요.');
    await guest.send({ type: 'crew_edit', auth: friend, roomCode: code, op: 'remove', friend: '친구' });
    expect(guest.last('crew_rooms')!.rooms).toEqual([]);
    await hub.shutdown();
  });

  it('방 코드로 만든 방도 대기실에서 모여 함께 출발하고, 늦게 온 사람은 따로 배운다', async () => {
    const { hub: makeHub, client } = await setup();
    const hub = makeHub(), [a, b, c, late] = [client(hub), client(hub), client(hub), client(hub)] as const;
    await a.send({ type: 'ws_create', playerId: 'a', playerName: '민수', lobby: true });
    const { code, me, started } = a.last('crew_room')!.room;
    expect([me, started]).toEqual(['민수', false]);
    expect(a.last('welcome')).toBeUndefined();
    await b.send({ type: 'ws_join', roomCode: code, playerId: 'b', playerName: '민수' });
    await c.send({ type: 'ws_join', roomCode: code, playerId: 'c', playerName: '지우' });
    expect(b.last('crew_room')!.room).toMatchObject({ me: '민수 2', owner: '민수', present: ['민수', '민수 2', '지우'] });
    await b.send({ type: 'crew_start' });
    expect(b.last('welcome')).toBeUndefined();
    // 만든 사람이 나가면 다음 사람이 이어받는다.
    hub.handleClose(a.socket);
    expect(c.last('crew_room')!.room).toMatchObject({ owner: '민수 2', present: ['민수 2', '지우'] });
    await b.send({ type: 'crew_start' });
    expect(c.last('welcome')).toMatchObject({ playerId: 'c' });
    expect(b.last('welcome')!.crew).toBeUndefined();
    await late.send({ type: 'ws_join', roomCode: code, playerId: 'd', playerName: '하나' });
    expect(late.last('welcome')).toMatchObject({ playerId: 'd' });
    for (const who of [b, c, late]) await who.send({ type: 'action', action: { type: 'enter_training' } });
    hub['tickRooms']();
    const layer = (id: string) => b.last('state')!.packet.players.find((p) => p.id === id)!.layer;
    expect(layer('b')).toBe(layer('c'));
    expect(layer('b')).toBeGreaterThan(0);
    expect(layer('d')).toBeGreaterThan(0);
    expect(layer('d')).not.toBe(layer('b'));
    await hub.shutdown();
  });
});
