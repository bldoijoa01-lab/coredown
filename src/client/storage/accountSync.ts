import { adoptSoloSave, type WorldSaveSnapshot } from '../../core';
import type { PlayerIdentity, WorldSaveStore } from './indexedDbStore';

const SESSION_KEY = 'coredown-account';
const OWNERS_KEY = 'coredown-account-worlds';
const DELETES_KEY = 'coredown-account-deletes';
const ROOM_KEY_PREFIX = 'coredown:room-player:';

export interface AccountHooks {
  identity(): PlayerIdentity;
  setIdentity(identity: PlayerIdentity): void;
  appearance(): { suit: string; visor: string };
  setAppearance(appearance: { suit?: string; visor?: string }): void;
  /** 서버에서 받은 월드로 목록이 바뀌었을 때. */
  changed(): void;
}

interface Session { name: string; token: string }
interface Profile { playerId?: string; playerName?: string; roomKeys?: Record<string, string>; suit?: string; visor?: string }
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export type AccountPost = (body: Record<string, unknown>) => Promise<Record<string, unknown>>;

const post: AccountPost = async (body) => {
  const response = await fetch('/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => null);
  const data = await response?.json().catch(() => null) as Record<string, unknown> | null;
  if (!response?.ok || !data) throw new Error(typeof data?.error === 'string' ? data.error : '계정 서버에 연결하지 못했어요.');
  return data;
};

/** 계정에 로그인하면 캐릭터·저장 월드·협동방 입장 기록을 기기 사이에 맞춘다. */
export class AccountSync {
  private queue: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly store: WorldSaveStore,
    private readonly hooks: AccountHooks,
    private readonly send: AccountPost = post,
    private readonly local: Storage = localStorage,
  ) {
    store.onSaved = () => this.schedule();
    store.onDeleted = (worldId) => this.forget(worldId);
  }

  private read<T>(key: string, fallback: T): T {
    try { return JSON.parse(this.local.getItem(key) ?? 'null') as T ?? fallback; } catch { return fallback; }
  }

  private write(key: string, value: unknown): void {
    try { this.local.setItem(key, JSON.stringify(value)); } catch { /* 저장소가 막히면 이번 접속에만 유지된다. */ }
  }

  private get session(): Session | null { return this.read<Session | null>(SESSION_KEY, null); }
  public get name(): string | null { return this.session?.name ?? null; }
  /** '열린 방'에 들어갈 때 서버에 보여 줄 로그인 정보. */
  public get credentials(): { name: string; token: string } | null { return this.session; }

  private roomKeys(playerId: string): Record<string, string> {
    const keys: Record<string, string> = {};
    for (let i = 0; i < this.local.length; i++) {
      const key = this.local.key(i);
      if (key?.startsWith(ROOM_KEY_PREFIX) && key.endsWith(`:${playerId}`)) keys[key] = this.local.getItem(key)!;
    }
    return keys;
  }

  private profile(): Profile {
    const identity = this.hooks.identity();
    return { ...identity, ...this.hooks.appearance(), roomKeys: this.roomKeys(identity.playerId) };
  }

  public async register(name: string, pin: string): Promise<void> {
    const profile = { ...this.profile(), playerName: name.trim() };
    const reply = await this.send({ op: 'register', name, pin, profile });
    this.write(SESSION_KEY, { name: reply.name, token: reply.token });
    this.hooks.setIdentity({ playerId: profile.playerId!, playerName: profile.playerName });
    await this.sync();
  }

  public async login(name: string, pin: string): Promise<void> {
    const reply = await this.send({ op: 'login', name, pin });
    const profile = reply.profile as Profile;
    this.write(SESSION_KEY, { name: reply.name, token: reply.token });
    for (const [key, value] of Object.entries(profile.roomKeys ?? {})) {
      if (key.startsWith(ROOM_KEY_PREFIX) && typeof value === 'string') this.local.setItem(key, value);
    }
    if (profile.playerId) this.hooks.setIdentity({ playerId: profile.playerId, playerName: profile.playerName || String(reply.name) });
    this.hooks.setAppearance(profile);
    await this.sync();
  }

  /** 마지막 저장을 올린 뒤 나간다. 다른 계정과 섞이지 않게 새 캐릭터가 된다. */
  public async logout(): Promise<void> {
    await this.sync();
    const session = this.session;
    if (session) await this.send({ op: 'logout', ...session }).catch(() => {});
    this.local.removeItem(SESSION_KEY);
    const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    this.hooks.setIdentity({ playerId: `p-${Date.now().toString(36)}-${suffix}`, playerName: `개척자-${suffix.slice(0, 3)}` });
  }

  public schedule(delayMs = 4000): void {
    if (!this.session) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.sync().catch(() => {}); }, delayMs);
  }

  private forget(worldId: string): void {
    const session = this.session;
    if (!session || this.read<Record<string, string>>(OWNERS_KEY, {})[worldId] !== session.name) return;
    this.write(DELETES_KEY, { ...this.read(DELETES_KEY, {}), [worldId]: new Date().toISOString() });
    this.schedule(0);
  }

  public sync(): Promise<void> {
    const run = this.queue.then(() => this.syncNow());
    this.queue = run.catch(() => {});
    return run;
  }

  private async syncNow(): Promise<void> {
    const session = this.session;
    if (!session) return;
    const auth = { name: session.name, token: session.token };
    for (const [worldId, updatedAt] of Object.entries(this.read<Record<string, string>>(DELETES_KEY, {}))) {
      await this.send({ op: 'delete', ...auth, worldId, updatedAt });
      const rest = this.read<Record<string, string>>(DELETES_KEY, {});
      delete rest[worldId];
      this.write(DELETES_KEY, rest);
    }
    await this.send({ op: 'profile', ...auth, profile: this.profile() });

    const remote = (await this.send({ op: 'index', ...auth })).worlds as Record<string, { updatedAt: string; deleted?: boolean }>;
    const owners = this.read<Record<string, string>>(OWNERS_KEY, {});
    const mine = new Map((await this.store.listWorlds()).map((w) => [w.worldId, w.updatedAt]));
    let changed = false;

    for (const [worldId, entry] of Object.entries(remote)) {
      const updatedAt = mine.get(worldId);
      if (entry.deleted) {
        if (updatedAt !== undefined && owners[worldId] === session.name && updatedAt <= entry.updatedAt) {
          delete owners[worldId];
          this.write(OWNERS_KEY, owners);
          await this.store.deleteWorld(worldId);
          mine.delete(worldId);
          changed = true;
        }
        continue;
      }
      if (updatedAt !== undefined && updatedAt >= entry.updatedAt) continue;
      const snapshot = (await this.send({ op: 'get', ...auth, worldId })).snapshot as WorldSaveSnapshot;
      await this.store.saveWorld(snapshot, true);
      owners[worldId] = session.name;
      mine.set(worldId, snapshot.savedAt);
      changed = true;
    }

    for (const [worldId, updatedAt] of mine) {
      // 이 브라우저의 다른 계정 월드는 건드리지 않는다.
      if (owners[worldId] && owners[worldId] !== session.name) continue;
      const entry = remote[worldId];
      if (entry && entry.updatedAt >= updatedAt) { owners[worldId] = session.name; continue; }
      let snapshot = await this.store.loadWorld(worldId);
      if (!snapshot) continue;
      // 로그인 전에 만든 솔로 월드는 계정 캐릭터가 가방과 위치를 이어받는다.
      if (!owners[worldId] && !worldId.startsWith('room-')) {
        const identity = this.hooks.identity();
        const adopted = adoptSoloSave(snapshot, identity.playerId, identity.playerName);
        if (adopted !== snapshot) await this.store.saveWorld(snapshot = adopted, false);
      }
      await this.send({ op: 'put', ...auth, worldId, updatedAt, snapshot });
      owners[worldId] = session.name;
    }
    this.write(OWNERS_KEY, owners);
    if (changed) this.hooks.changed();
  }
}
