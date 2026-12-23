import type { CrewAuth, CrewRoomView } from '../../core/net/crew';

/** 남이 만든 방 가운데 아직 확인하지 않은 것. 빠졌다가 다시 초대되면 새 초대로 친다. */
export function newInvites(rooms: readonly CrewRoomView[], me: string, seen: readonly string[]): CrewRoomView[] {
  return rooms.filter((room) => room.owner !== me && !seen.includes(room.code));
}

export interface InviteWatchHooks {
  auth(): CrewAuth | null;
  list(auth: CrewAuth): Promise<readonly CrewRoomView[]>;
  /** 확인하지 않은 초대가 바뀔 때마다. fresh는 이번 접속에서 처음 알리는 것. */
  update(rooms: readonly CrewRoomView[], unseen: readonly CrewRoomView[], fresh: readonly CrewRoomView[]): void;
}

const INTERVAL_MS = 15_000;

/** 로그인한 동안 방 목록을 주기적으로 확인해 새 초대를 알린다. */
export class InviteWatch {
  private readonly announced = new Set<string>();
  private rooms: readonly CrewRoomView[] = [];
  private busy = false;

  constructor(private readonly hooks: InviteWatchHooks, private readonly storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {}

  start(): void {
    void this.check();
    setInterval(() => { if (!document.hidden) void this.check(); }, INTERVAL_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.check(); });
  }

  async check(): Promise<void> {
    const auth = this.hooks.auth();
    if (!auth) {
      this.hooks.update([], [], []);
      return;
    }
    if (this.busy) return;
    this.busy = true;
    try {
      this.rooms = await this.hooks.list(auth);
      // 목록에서 사라진 방은 잊는다.
      const codes = this.rooms.map((room) => room.code);
      this.write(auth.name, this.read(auth.name).filter((code) => codes.includes(code)));
      for (const code of this.announced) if (!codes.includes(code)) this.announced.delete(code);
      this.publish(auth.name);
    } catch {
      // 연결이 안 되면 다음 차례에 다시 확인한다.
    } finally {
      this.busy = false;
    }
  }

  markSeen(rooms: readonly { readonly code: string }[]): void {
    const auth = this.hooks.auth();
    if (!auth || !rooms.length) return;
    this.write(auth.name, [...new Set([...this.read(auth.name), ...rooms.map((room) => room.code)])]);
    this.publish(auth.name);
  }

  private publish(me: string): void {
    const unseen = newInvites(this.rooms, me, this.read(me));
    const fresh = unseen.filter((room) => !this.announced.has(room.code));
    for (const room of fresh) this.announced.add(room.code);
    this.hooks.update(this.rooms, unseen, fresh);
  }

  private read(name: string): string[] {
    try { return JSON.parse(this.storage.getItem(`coredown-invites:${name}`) ?? '[]') as string[]; } catch { return []; }
  }

  private write(name: string, codes: readonly string[]): void {
    try { this.storage.setItem(`coredown-invites:${name}`, JSON.stringify(codes)); } catch { /* 다음 접속에 다시 알린다. */ }
  }
}
