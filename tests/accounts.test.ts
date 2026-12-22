import { describe, expect, it } from 'vitest';
import { AccountService } from '../src/server/accounts';
import { AccountSync, type AccountPost } from '../src/client/storage/accountSync';
import { WorldSaveStore } from '../src/client/storage/indexedDbStore';
import { GameSimulation, serializeSimulation } from '../src/core';

function memory(map = new Map<string, string>()) {
  return {
    map,
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

function service(now = () => Date.now()) {
  const data = new Map<string, string>();
  return new AccountService({ read: async (k) => data.get(k) ?? null, write: async (k, v) => { data.set(k, v); } }, now);
}

describe('계정', () => {
  it('가입·로그인하고 여러 번 틀리면 잠근다', async () => {
    let time = 0;
    const accounts = service(() => time);
    expect((await accounts.handle({ op: 'register', name: '도담', pin: '1234' })).status).toBe(200);
    expect((await accounts.handle({ op: 'register', name: '도담', pin: '9999' })).status).toBe(409);
    expect((await accounts.handle({ op: 'register', name: '둘', pin: '12a4' })).status).toBe(400);
    expect((await accounts.handle({ op: 'index', name: '도담', token: 'x' })).status).toBe(401);
    for (let i = 0; i < 5; i++) expect((await accounts.handle({ op: 'login', name: '도담', pin: '0000' })).status).toBe(401);
    expect((await accounts.handle({ op: 'login', name: '도담', pin: '1234' })).status).toBe(429);
    time += 11 * 60_000;
    expect((await accounts.handle({ op: 'login', name: '도담', pin: '1234' })).status).toBe(200);
  });

  it('다른 기기에서 로그인하면 캐릭터와 월드를 이어받고 삭제도 따라온다', async () => {
    const accounts = service();
    const send: AccountPost = async (body) => {
      const reply = await accounts.handle(JSON.parse(JSON.stringify(body)));
      if (reply.status !== 200) throw new Error(String(reply.body.error));
      return reply.body;
    };
    const device = (playerId: string) => {
      let identity = { playerId, playerName: '손님' };
      const store = new WorldSaveStore();
      const sync = new AccountSync(store, {
        identity: () => identity, setIdentity: (next) => { identity = next; },
        appearance: () => ({ suit: 's', visor: 'v' }), setAppearance: () => {}, changed: () => {},
      }, send, memory());
      return { store, sync, identity: () => identity };
    };
    const a = device('p-a');
    const sim = new GameSimulation(3, 256, { worldLayout: 'crash_site', localPlayerId: 'p-guest', localPlayerName: '손님' });
    await a.store.saveWorld(serializeSimulation(sim, { worldId: 'w-1', worldName: '첫 기지', reason: 'manual' }));
    await a.sync.register('도담', '1234');

    const b = device('p-b');
    await b.sync.login('도담', '1234');
    expect(b.identity()).toEqual({ playerId: 'p-a', playerName: '도담' });
    expect((await b.store.loadWorld('w-1'))?.players[0]?.id).toBe('p-a');

    await b.store.deleteWorld('w-1');
    await b.sync.sync();
    await a.sync.sync();
    expect(await a.store.listWorlds()).toEqual([]);
  });
});
